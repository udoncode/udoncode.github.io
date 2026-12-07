---
title: "[SQL 튜닝] 10. 쓰기 성능 튜닝"
subtitle: 대량 INSERT·UPDATE·DELETE 성능을 높이는 배치 전략과 내부 원리
date: 2026-12-07
category: 개발
sub: 데이터베이스
tags: [DB, SQL, TUNING]
---

## SQL문 한 건이 커밋되기까지

```
애플리케이션                       MySQL 서버
    │ ① SQL 전송 (네트워크 왕복) ──▶   │ ② 파싱, 권한 확인
    │                              │ ③ 트랜잭션 시작
    │                              │ ④ Undo 기록 (되돌리기용)
    │                              │ ⑤ Buffer Pool의 Page 수정
    │                              │    + 모든 보조 인덱스 Page 수정
    │                              │ ⑥ Redo Log 기록 (메모리 버퍼)
    │                              │ ⑦ Binlog 기록 (복제·복구용)
    │                              │ ⑧ COMMIT: Redo Log, Binlog를 디스크에 강제 기록 (fsync)
    │ ◀────────────── 응답 ───────  │
```

- **① SQL 전송 (네트워크 왕복):** 앱이 MySQL에 데이터 관련 요청을 보낸다.
- **② 파싱, 권한 확인:** MySQL이 문법에 맞는지 검사하고, 이 요청을 할 권한이 있는지 확인한다.
- **③ 트랜잭션 시작:** 작업 단위를 시작한다. (중간에 실패하면 전부 없던 일로 만들기 위함)
- **④ Undo 기록 (되돌리기용):** 혹시 롤백(취소)하거나 다른 트랜잭션이 옛날 값을 봐야 할 때를 대비해 **변경 전 원본 데이터**를 적어둔다.
- **⑤ Buffer Pool의 Page 수정 + 모든 보조 인덱스 Page 수정:** 디스크 대신 빠른 메모리(Buffer Pool)에 있는 데이터 블록(Page)을 먼저 고친다. 연결된 보조 인덱스도 함께 수정한다.
- **⑥ Redo Log 기록 (메모리 버퍼):** 메모리에서 고친 내용은 전원이 꺼지면 날아갈 수 있으므로, 복구용 로그(Redo Log)를 메모리 버퍼에 먼저 남긴다.
- **⑦ Binlog 기록 (복제·복구용):** 다른 서버로 데이터를 복제(Replication)하거나 특정 시점으로 복구할 때 쓸 바이너리 로그(Binlog)를 기록한다.
- **⑧ COMMIT & 디스크 강제 기록 (`fsync`):** 메모리에만 있던 Redo Log와 Binlog를 실제 **디스크에 완전히 저장**한다. 이 과정이 디스크 I/O를 일으켜 가장 시간이 오래 걸린다.

## 1. WAL / Redo Log

**상황 예시:** 은행에서 10만 원을 송금한다.

MySQL은 다음과 같이 데이터를 처리한다.

1. **메모리(Buffer Pool)에서 데이터 변경:** 잔액을 10만원 차감
2. **변경 기록(Redo Log)을 먼저 디스크에 저장:** 어떤 데이터를 어떻게 변경했는지 기록
3. **나중에 실제 데이터 파일(디스크의 데이터 Page)에 반영**: 변경된 내용을 실제 파일에 기록

데이터 파일을 직접 수정하려면 디스크 여기저기에 접근해야 한다.

반면, Redo Log는 변경 기록을 파일 끝에 차례대로 추가하면 된다.

- **데이터 Page 수정:** 여기저기 찾아다니며 쓰기 (랜덤 I/O)
- **Redo Log 기록:** 한 방향으로 이어서 쓰기 (순차 I/O)

**→ 실제 데이터보다 변경 기록을 먼저 저장해서 빠르고 안전하게 처리하는 방식이 WAL이다.**

### fsync

파일에 데이터를 썼다고 해서 실제 디스크에 저장된 것은 아니다.

운영체제가 일단 메모리(OS 페이지 캐시)에만 보관하고 나중에 디스크에 기록하기 때문이다.

`fsync`는 **운영체제에 메모리에만 두지 말고 실제 저장 장치에 기록하라고 요청**하는 것이다.

그래서 DB는 커밋 때 `fsync`를 호출해서 디스크에 당장 기록하고 끝나면 알려달라고 요청한다.

**바로 여기서 디스크 기록을 완료하는 데 기다리는 시간이 오래 걸린다.**

### innodb_flush_log_at_trx_commit

Redo Log가 최종 디스크에 저장되기까지 3개의 공간을 순서대로 지나간다.

1. **MySQL 메모리** (Redo Log Buffer): MySQL이 죽으면 이 공간의 데이터는 날아간다.
2. **OS 캐시** (OS Page Cache): MySQL이 죽어도 OS가 살아있으면 전원이 켜져 있는 한 데이터는 남아 있다.
3. **실제 디스크** (Disk): 전원이 꺼져도 영구적으로 안전하다.

→ **여기서 `fsync`는 OS 캐시에 있는 내용을 실제 디스크로 옮기는 명령이다.**

그런데 커밋할 때마다 `fsync`를 기다리면 커밋 횟수가 성능의 병목이 될 수 있다.

MySQL은 매번 `fsync`할지, 조금 미뤄서 할지 설정할 수 있다.

| 설정값 | 커밋 시점 동작 | 1초마다 백그라운드 동작 | 데이터 유실 위험 |
| --- | --- | --- | --- |
| **1** | Redo Log를 디스크(`fsync`)까지 기록 | 없음 | 가장 안전 |
| **2** | Redo Log를 **OS 캐시**까지만 기록 | 디스크로 `fsync` | OS 장애·전원 차단 시 약 1초분 |
| **0** | Redo Log를 **MySQL 메모리(버퍼)**에만 유지 | OS 캐시 기록 + 디스크로 `fsync` | MySQL 프로세스 장애 시에도 약 1초분 |

### Group Commit

여러 트랜잭션의 커밋(fsync)을 한 번에 묶어서 처리해 디스크 저장 비용을 아끼는 기법이다.

**상황 예시:** 여러 사용자가 거의 동시에 커밋한다.

- **개별 커밋:** 트랜잭션 A, B, C가 거의 동시에 커밋해도 각자 `fsync`를 기다린다.
- **그룹 커밋:** A, B, C의 커밋 요청이 겹칠 때 MySQL이 이를 모아 **단 1번의 `fsync`로 함께 디스크에 기록**한다.

이론상 총 3번의 `fsync`를 1번의 `fsync`로 처리할 수 있는 것이다.

**동시에 요청하는 사용자가 많으면 Group Commit 효과를 얻기 쉽다.**

## 2. Checkpoint

### Redo Log는 원형으로 돌려 쓴다

Redo Log는 크기가 정해진 파일을 빙글빙글 돌려 쓴다.

제한된 크기에 계속 기록하면 언젠가 공간이 꽉 차게 된다.

이때 이미 디스크에 반영된 기록 위에 새로운 기록을 덮어 쓴다.

이를 **원형 버퍼 구조**라고 부른다.

**용어 정리:**

**① LSN (Log Sequence Number)**

Redo Log에 기록된 누적 위치이다.

번호로 지금까지 어디까지 썼는지 나타낸다.

기록할수록 계속 증가하고, 현재 Redo Log가 얼마나 진행됐는지 알 수 있다.

**② Checkpoint**

여기까지의 변경 사항은 실제 데이터 Page에도 디스크에 반영됐다는 표시이다.

따라서 그 이전의 Redo Log는 복구할 때 필요하지 않다.

즉, 해당 공간을 재사용할 수 있다.

**③ Checkpoint Age**

(Checkpoint Age = 현재 LSN - 마지막 Checkpoint)이다.

쉽게 말하면 아직 데이터 Page에 반영되지 않은 변경 기록의 양이다.

- Checkpoint Age가 작다 → 아직 처리할 로그가 적다.
- Checkpoint Age가 크다 → 아직 처리할 로그가 많다.

### Checkpoint가 밀리면 쓰기가 멈춘다

Redo Log에 기록은 계속 쌓이는데 Checkpoint가 따라오지 못하면 새로운 기록을 쓸 공간이 부족해진다.

Checkpoint가 따라오지 못하는 이유는 아직 디스크에 반영되지 않은 Dirty Page가 많기 때문이다.

MySQL은 백그라운드에서 Dirty Page를 디스크에 기록해서 Checkpoint를 앞으로 이동시킨다.

이 작업을 **Flush**라고 부른다.

**따라서 Redo Log가 가득 차면 단순히 느려지는 것이 아니라 새로운 쓰기 작업이 멈춰 기다릴 수 있다.**

### 관련 설정

| 설정 | 의미 | 언제 조절할까? |
| --- | --- | --- |
| `innodb_redo_log_capacity` | Redo Log의 크기 | 대량 쓰기가 많을 때 |
| `innodb_io_capacity` | 평소 Flush 작업량의 기준 | 디스크 성능에 맞출 때 |
| `innodb_io_capacity_max` | Flush 작업량의 최대 기준 | 순간적으로 많은 Flush가 필요할 때 |
| `innodb_log_buffer_size` | Redo Log를 디스크에 보내기 전 임시 메모리 | 큰 트랜잭션이 많을 때 |

**① innodb_redo_log_capacity**

Redo Log 전체 크기이다.

- 크게 설정하면 더 많은 변경 기록을 담을 수 있다.
- 작게 설정하면 빨리 가득 찰 수 있다.

너무 크게 설정하면 서버 장애 후 복구할 때 처리해야 할 로그가 많아져서 복구 시작이 길어질 수 있다.

**② innodb_io_capacity / max**

백그라운드에서 Dirty Page를 얼마나 적극적으로 Flush할지 정하는 기준이다.

디스크가 감당할 수 있는 성능에 맞춰야 한다.

**③ innodb_log_buffer_size**

Redo Log를 디스크에 기록하기 전에 임시로 보관하는 메모리 공간이다.

큰 트랜잭션이 많으면 이 공간이 부족할 수 있다.

### 관찰

**① Redo Log 상태 확인**

```sql
SHOW ENGINE INNODB STATUS;
```

여기서 LOG 섹션을 확인한다.

| 항목 | 의미 |
| --- | --- |
| `Log sequence number` | 현재 LSN |
| `Log flushed up to` | 디스크에 Flush된 로그 위치 |
| `Last checkpoint at` | 마지막 Checkpoint 위치 |

`Log sequence number` - `Last checkpoint at`가 바로 Checkpoint Age이다.

**② Dirty Page 수 확인**

```sql
SHOW GLOBAL STATUS
LIKE 'Innodb_buffer_pool_pages_dirty';
```

아직 디스크에 반영되지 않은 Dirty Page가 얼마나 있는지 확인한다.

수가 많다면 Flush해야 할 Page가 많다는 의미이다.

**③ 로그 버퍼 대기 횟수 확인**

```sql
SHOW GLOBAL STATUS
LIKE 'Innodb_log_waits';
```

로그 버퍼가 부족해서 기다린 횟수이다.

값이 계속 증가한다면 `innodb_log_buffer_size`를 점검할 필요가 있다.

### 흐름

1. **Redo Log에 변경 기록이 쌓인다.**
    
    현재 위치는 LSN
    
2. **Dirty Page를 디스크에 기록한다.**
    
    이 작업이 Flush
    
3. **Checkpoint가 앞으로 이동한다.**
    
    이전 로그 공간을 재사용할 수 있게 됨
    
4. **Flush가 늦으면 Redo Log 공간이 부족해진다.**
    
    심하면 새로운 쓰기가 멈추고 기다림
    

## 3. Write Amplification (쓰기 증폭)

쓰기 증폭은 **실제로 변경한 데이터보다 디스크에 기록되는 데이터가 훨씬 많아지는 현상**이다.

**상황 예시:** 사용자가 주문 테이블의 상품 가격 100바이트짜리 데이터를 UPDATE했다.

MySQL은 다음 작업을 수행한다.

- 변경 전 데이터를 Undo Log에 보관
- 변경 내용을 Redo Log에 기록
- Binlog에 변경 내용 기록
- 실제 데이터 Page 수정
- 관련 인덱스 Page 수정
- Doublewrite를 통한 안전한 기록

결과적으로 실제 디스크에는 100바이트가 아니라 수십 KB 이상이 기록될 수도 있다.

**작은 데이터 하나를 수정해도 DB 내부에서는 여러 종류의 기록과 Page 쓰기가 발생한다.**

### MySQL 내부에서 발생하는 기록

**① Redo Log**

어떤 데이터를 어떻게 변경했는지 기록한다.

**② Undo Log**

변경하기 전의 데이터를 보관한다.

나중에 ROLLBACK하거나 다른 트랜잭션이 이전 데이터를 읽을 때 필요하다.

**③ Binlog**

복제 서버에 변경 내용을 전달하거나 시점 복구를 할 때 사용하는 로그이다.

ROW 형식에서는 기본 FULL 설정일 때 변경 전후 행 이미지를 기록한다.

**④ 데이터 Page**

InnoDB는 데이터를 16KB Page 단위로 관리한다.

100바이트만 바뀌어도 해당 Page를 디스크에 기록할 때는 Page 단위의 쓰기가 발생할 수 있다.

**⑤ Doublewrite Buffer**

디스크에 Page를 쓰다가 전원이 끊기면 Page가 절반만 기록되는 문제가 발생할 수 있다.

이를 방지하기 위해 Page를 Doublewrite 영역에 먼저 기록한 뒤 실제 데이터 파일에 기록하는 방식이다.

즉, **안전성을 위해 Page를 한 번 더 쓰는 것**이다.

**⑥ 보조 인덱스 Page**

UPDATE한 컬럼이 인덱스에 포함되어 있다면 인덱스도 수정해야 한다.

인덱스가 3개라면 관련 인덱스 Page도 추가로 변경될 수 있다.

### 쓰기 증폭 줄이기

**불필요하게 많은 Page를 건드리지 않고, 같은 Page에 발생하는 변경을 모은다.**

**① 묶어서 쓰기 (배치, 큰 트랜잭션)**

변경을 모아서 처리하면 같은 Page에 대한 작업을 모아 효율적으로 Flush할 수 있다.

```sql
START TRANSACTION;

UPDATE users SET status = 'ACTIVE' WHERE id = 1;
UPDATE users SET status = 'ACTIVE' WHERE id = 2;
UPDATE users SET status = 'ACTIVE' WHERE id = 3;

COMMIT;
```

**② 순차 PK 사용**

UUID처럼 무작위 PK를 사용하면 인덱스의 여러 위치를 건드리게 된다.

반면 PK가 `AUTO_INCREMENT`라면 대체로 마지막 Page로 쓰기 위치가 모인다.

**③ 보조 인덱스 최소화**

인덱스는 조회 속도는 높이지만 쓰기 작업에서는 추가 비용이 발생한다.

따라서 사용하지 않는 인덱스는 제가하는 것이 좋다.

**④ 인덱스 컬럼 UPDATE 피하기**

인덱스에 포함된 컬럼을 수정하면 인덱스도 수정해야 한다.

인덱스를 수정하려면 기존 인덱스 항목을 제거하고 새로운 위치에 추가해야 한다.

**⑤ 바뀌지 않는 값은 UPDATE하지 않기**

값이 바뀌지 않은 컬럼에 대해서는 불필요한 변경을 건너뛸 수 있다.

따라서 불필요하게 모든 컬럼을 덮어쓰는 습관은 피하는 것이 좋다.

**⑥ 작은 행 사용**

Page 크기는 정해져 있다.

같은 Page에 작은 행이 많이 들어가면 여러 행을 같은 Page 안에서 관리할 수 있다.

**⑦ binlog_row_image = MINIMAL**

Binlog에 변경 전후 행 전체를 기록하는 대신 필요한 정보만 기록하도록 설정한다.

```sql
SET GLOBAL binlog_row_image = 'MINIMAL';
```

- FULL: 기본값. 변경 전후 행 이미지 전체 기록
- MINIMAL: 변경된 컬럼과 식별에 필요한 컬럼 위주로 기록

## 4. Bulk Insert

### 대량 INSERT 방법 4가지

**① 한 건씩 INSERT:** 데이터 한 건마다 SQL 실행 및 네트워크 왕복

**② 다중 행 INSERT:** 여러 행을 SQL 한 문장으로 한꺼번에 전송

```sql
INSERT INTO products (name, price)
VALUES
  ('사과', 1000),
  ('바나나', 2000),
  ('포도', 3000);
```

**③ INSERT ... SELECT:** 이미 DB에 있는 데이터를 다른 테이블로 복사

```sql
INSERT INTO new_products
SELECT * FROM old_products;
```

**④ LOAD DATA INFILE:** CSV 파일을 테이블에 직접 대량 적재

```sql
LOAD DATA INFILE '/data/products.csv'
INTO TABLE products;
```

**일반적인 대량 적재에서는 LOAD DATA가 가장 효율적인 선택이다.**

### LOAD DATA: CSV 파일을 바로 넣기

**예시 파일:** product.csv

| sku | name | price |
| --- | --- | --- |
| A001 | 사과 | 1000 |
| A002 | 바나나 | 2000 |
| A003 | 포도 | 3000 |

이 파일을 MySQL에 바로 넣을 수 있다.

CSV 파일을 어떤 규칙으로 읽어서 어떤 컬럼에 넣을지 알려주는 것이다.

```sql
LOAD DATA LOCAL INFILE '/path/to/products.csv'
INTO TABLE bulk_products
CHARACTER SET utf8mb4
FIELDS TERMINATED BY ','
ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(sku, name, category, price, stock);
```

| 옵션 | 의미 |
| --- | --- |
| `LOCAL INFILE` | 클라이언트 컴퓨터에 있는 파일 사용 |
| `CHARACTER SET` | 파일 문자 인코딩 |
| `FIELDS TERMINATED BY` | 컬럼 구분 문자 |
| `ENCLOSED BY` | 데이터 감싸는 문자 |
| `LINES TERMINATED BY` | 줄 구분 문자 |
| `IGNORE 1 LINES` | 첫 번째 줄 건너뛰기 |
| `(sku, name, ...)` | 데이터를 넣을 컬럼 순서 |

### 대량 적재 속도를 높이는 4가지 방법

**① PK 순서로 정렬해서 넣기**

순서대로 넣으면 인덱스의 마지막 부분에 데이터가 추가되어 Page를 효율적으로 사용할 수 있다.

**② 보조 인덱스는 적재 후에 만들기**

보조 인덱스를 만들고 데이터를 넣으면, 넣을 때마다 인덱스도 계속 수정해야 한다.

반대로 처음에는 인덱스 없이 데이터를 넣고 나중에 인덱스를 만들면 데이터를 정렬해서 효율적으로 생성할 수 있다.

**③ 검사 기능 끄기**

중복이나 외래 키 관계를 확인하는 기능을 생략하면 적재 속도를 높일 수 있다.

단, 데이터가 확실히 깨끗하다는 것을 전제로 사용해야 한다.

```sql
SET SESSION unique_checks = 0;
SET SESSION foreign_key_checks = 0;
```

적재 후에는 반드시 다시 켜야 한다.

```sql
SET SESSION unique_checks = 1;
SET SESSION foreign_key_checks = 1;
```

이 설정들은 세션 단위이므로 해당 연결에서만 적용된다.

**④ 적절한 크기로 나눠서 커밋**

100만 건을 하나의 거대한 트랜잭션으로 처리하면 문제가 생길 수 있다.

- Undo Log가 커짐
- 락을 오래 유지함
- 롤백에 오랜 시간이 걸림
- Redo Log 사용량이 급격히 증가할 수 있음

따라서 적당한 크기로 나눠 커밋하는 것이 좋다.

```
1~1,000건      → COMMIT

1,001~2,000건  → COMMIT

2,001~3,000건  → COMMIT

...
```

## 5. Batch Insert / Update

### 여러 행을 한 번에 UPDATE

**예시 상황:** 상품 1만 개의 가격을 각각 다르게 변경한다.

**방법 1. UPDATE를 한 건씩 실행**

```sql
UPDATE bulk_products
SET price = 15000
WHERE sku = 'SKU-00000010';

UPDATE bulk_products
SET price = 23000
WHERE sku = 'SKU-00000020';
```

- SQL을 1만 번 보내야 한다.
- DB가 SQL을 1만 번 처리해야 한다.
- 네트워크 통신과 실행 준비 비용이 반복된다.

**방법 2. CASE로 여러 행 묶기**

```sql
UPDATE bulk_products
SET price = CASE sku
    WHEN 'SKU-00000010' THEN 15000
    WHEN 'SKU-00000020' THEN 23000
END
WHERE sku IN ('SKU-00000010', 'SKU-00000020');
```

`CASE`가 각 상품의 SKU를 확인하고 알맞은 가격을 지정한다.

- SKU-00000010이면 15,000원
- SKU-00000020이면 23,000원

다만 SQL 문장이 너무 길어지면 파싱 비용과 처리 부담이 커진다.

따라서 **수백 건 정도씩 나눠서 처리**하는 방식이 적절하다.

**방법 3. 스테이징 테이블 + JOIN UPDATE**

스테이징 테이블은 **변경할 데이터를 미리 담아두는 임시 작업 공간**이다.

```sql
CREATE TABLE price_staging (
    sku       VARCHAR(30) PRIMARY KEY,
    new_price INT NOT NULL
);
```

| sku | new_price |
| --- | --- |
| SKU-00000010 | 15,000 |
| SKU-00000020 | 23,000 |
| SKU-00000030 | 18,000 |

그다음 JOIN UPDATE로 실제 상품 테이블에 반영한다.

```sql
UPDATE bulk_products b
JOIN price_staging s ON s.sku = b.sku
SET b.price = s.new_price;
```

이 방식은 대량 처리에 유리하다.

1. `LOAD DATA`나 다중 행 INSERT로 변경 데이터를 빠르게 적재할 수 있다.
2. 반영하기 전에 잘못된 가격이나 존재하지 않는 SKU를 검사할 수 있다.
3. 검증이 끝나면 JOIN으로 실제 데이터를 한 번에 변경할 수 있다.

### Upsert

Upsert는 UPDATE와 INSERT를 합친 개념이다.

- 이미 존재하는 상품이면 → UPDATE
- 존재하지 않는 상품이면 → INSERT

```sql
INSERT INTO bulk_products
    (sku, name, category, price, stock)
VALUES
    ('SKU-00000010', '상품 10', '도서', 15000, 50),
    ('SKU-99999999', '신상품', '도서', 30000, 10)
AS new
ON DUPLICATE KEY UPDATE
    price = new.price,
    stock = new.stock;
```

이 SQL은 두 가지 상황을 처리한다.

- **이미 존재하는 SKU:** `SKU-00000010`이 이미 있다면 가격과 재고를 새 값으로 변경한다.
- **존재하지 않는 SKU:** `SKU-99999999`가 없다면 새로운 상품을 삽입한다.

```sql
AS new
ON DUPLICATE KEY UPDATE
    price = new.price,
    stock = new.stock;
```

여기서 `new`는 이번에 삽입하려는 새로운 데이터의 별칭이다.

새로 들어오려던 데이터의 가격과 재고를 기존 행에 덮어쓴다.

## 6. Transaction Batching

### 커밋 단위 나누기

대량 데이터를 변경할 때에는 적당한 크기로 나눠서 커밋하는 것이 중요하다.

**예시 상황:** 상품 10만 개의 가격을 변경한다.

**방법 1. 1건마다 COMMIT**

```sql
UPDATE products SET price = 15000 WHERE id = 1;
COMMIT;

UPDATE products SET price = 23000 WHERE id = 2;
COMMIT;
```

이런 식으로 10만 번을 반복하면 커밋할 때마다 `fsync`가 반복되어 처리 속도가 느려진다.

**방법 2. 적당한 단위로 COMMIT**

```sql
START TRANSACTION;

UPDATE products SET price = 15000 WHERE id = 1;
UPDATE products SET price = 23000 WHERE id = 2;
-- ... 1,000건 변경

COMMIT;
```

1,000건을 변경한 뒤 한 번에 COMMIT하는 방식이다.

방법 1에 비해 가지는 장점은 다음과 같다.

- COMMIT 횟수가 줄어든다.
- `fsync` 부담이 줄어든다.
- 트랜잭션이 지나치게 커지지 않는다.

따라서 보통 **1,000~10,000건 정도**를 출발점으로 삼을 수 있다.

**방법 3. 10만 건을 한 번에 COMMIT**

```sql
START TRANSACTION;

-- 10만 건 변경

COMMIT;
```

COMMIT 횟수는 한 번뿐이지만 너무 큰 트랜잭션은 다른 문제를 일으킨다.

### 거대한 트랜잭션의 문제점

**① Undo 폭증**

데이터를 변경하기 전의 값을 Undo Log에 보관해야 한다.

10만 건을 변경하면 그만큼 되돌리기 위한 정보도 많이 필요하다.

**② 긴 락 유지**

변경한 행의 X Lock을 COMMIT할 때까지 유지한다.

다른 서비스가 같은 행을 수정하려고 하면 기다려야 한다.

**③ 롤백 비용 증가**

99%까지 작업했더라도 실패하면 변경한 내용을 되돌려야 한다.

변경량이 많을수록 롤백도 오래 걸릴 수 있다.

**④ 복제 지연**

거대한 트랜잭션이 Binlog에 기록되면 Replica도 해당 변경 작업을 적용해야 한다.

큰 트랜잭션을 처리하는 동안 Replica가 원본 DB보다 뒤처질 수 있다.

**⑤ 재시작 부담**

중간에 실패하면 마지막으로 성공한 COMMIT 지점부터 다시 시작할 수 있도록 별도의 진행 기록이 필요하다.

그 기록이 없다면 처음부터 다시 처리해야 할 수도 있다.

### 실무 처리 방식

**① 1,000~10,000건씩 나누기**

행의 크기, 인덱스 개수, 디스크 성능에 따라 적절한 크기가 달라지므로 측정을 통해 적절히 나눈다.

**② 마지막으로 처리한 PK 기록하기**

예를 들어 10,000번까지 성공적으로 COMMIT했다면 진행 위치를 기록한다.

**③ 멱등하게 만들기**

실패 후 재실행할 가능성이 있다면 같은 작업을 반복해도 안전한 SQL인지 확인해야 한다.

```sql
-- 같은 작업을 여러 번 실행해도 결과가 달라지지 않는 쿼리
UPDATE products
SET price = 15000
WHERE id = 10;

-- 같은 작업을 실행할 때마다 결과가 달라지는 쿼리
UPDATE products
SET stock = stock - 1
WHERE id = 10;
```

**④ 청크 사이에 잠깐 쉬기**

운영 중인 DB라면 계속 쉬지 않고 작업하는 것보다 중간에 잠깐 쉬는 편이 좋다.

```
10,000건 변경 → COMMIT
       ↓
   100ms 대기
       ↓
10,000건 변경 → COMMIT
       ↓
   100ms 대기
       ↓
      반복
```

이렇게 하면 다른 서비스의 쿼리, Replica의 변경 적용, InnoDB의 Purge 작업 등이 처리할 여유를 얻는다.

## 7. 대량 DELETE

### 대량 DELETE의 위험성

DELETE 작업은 DB가 단순히 해당 데이터를 지우고 끝나는 것이 아니다.

대량으로 지울 때 다음과 같은 부담이 생긴다.

**① 행마다 삭제 처리**

삭제 대상 행을 하나씩 처리하고, 해당 행이 들어 있는 보조 인덱스에서도 삭제 작업을 해야 한다.

**② Undo Log 증가**

삭제를 되돌릴 수 있도록 삭제 전 데이터를 보관해야 한다.

삭제 대상이 많을수록 Undo 부담도 커진다.

**③ 락 범위 증가**

다른 트랜잭션이 삭제 대상 행이나 잠긴 범위에 접근하면 기다릴 수 있다.

특히 REPEATABLE READ에서는 인덱스 검색 방식에 따라 Next-Key Lock이 발생할 수 있다.

**④ Purge 부하**

COMMIT했다고 삭제 작업이 완전히 끝나는 것이 아니다.

InnoDB의 Purge가 더 이상 필요 없는 삭제 표시 레코드와 오래된 Undo Log를 정리해야 한다.

**⑤ 복제 지연**

ROW 형식 Binlog에서는 삭제된 행에 대한 변경 정보가 기록된다.

Replica도 이 변경을 적용해야 하므로 대량 삭제는 복제 지연을 일으킬 수 있다.

**⑥ 디스크 공간이 바로 줄어들지 않음**

삭제한 공간은 대부분 테이블 내부에서 재사용할 수 있는 공간이 된다.

하지만 테이블 파일 크기가 자동으로 줄어드는 것은 아니다.

### 안전하게 삭제하는 방법

**방법 1. 작은 단위로 나눠 삭제하기**

```sql
DELETE FROM orders
WHERE ordered_at < '2025-07-01'
ORDER BY ordered_at
LIMIT 5000;
```

이 SQL은 조건에 맞는 행을 최대 5,000개 삭제한다.

영향받은 행이 0개가 될 때까지 반복하면 된다.

이 방법의 장점은 다음과 같다.

- 한 번에 잡는 락이 줄어든다.
- Undo Log가 한꺼번에 폭증하는 것을 방지한다.
- Replica가 큰 트랜잭션 하나를 처리해야 하는 부담이 줄어든다.
- 실패해도 이미 커밋한 청크는 유지되고, 남은 작업부터 이어갈 수 있다.

단, `ordered_at`에 인덱스가 있어야 효율적으로 대상 행을 찾을 수 있다.

**PK 범위로 나누기**

때로는 PK 범위를 나누는 게 더 안정적이다.

```sql
DELETE FROM orders
WHERE id >= 100000 AND id < 110000
  AND ordered_at < '2025-07-01';
```

앞부분부터 계속 삭제하는 작업은 아직 Purge되지 않은 삭제 표시 레코드를 매번 훑어서 성능이 떨어질 수 있다.

반면, PK 범위를 나누면 작업 구간을 명확하게 분리할 수 있다.

**방법 2. 파티션 통째로 삭제하기**

이 방법은 데이터가 시간 단위로 쌓이고, 오래된 데이터를 주기적으로 삭제할 때 유리하다.

다음은 월별 파티션으로 나눈 주문 데이터를 삭제하는 SQL이다.

```sql
ALTER TABLE orders
DROP PARTITION p202501;
```

따라서 매월 오래된 데이터를 삭제해야 한다면 **처음부터 파티셔닝을 고려하는 것**이 좋다.

**방법 3. 남길 데이터만 복사하고 테이블 교체하기**

이 방법은 데이터 대부분을 삭제해야 할 때 유리하다.

100만 건의 데이터 중 90만 건의 데이터를 삭제하고 10만 건만 남겨야 한다면, 남길 10만 건만 복사한다.

```sql
-- ① 새 테이블 생성
CREATE TABLE orders_new LIKE orders;

-- ② 남길 데이터만 복사
INSERT INTO orders_new
SELECT *
FROM orders
WHERE ordered_at >= '2025-07-01';

-- ③ 테이블 교체
RENAME TABLE
    orders TO orders_old,
    orders_new TO orders;

-- ④ 기존 테이블 삭제
DROP TABLE orders_old;
```

삭제할 데이터가 압도적으로 많다면 남길 데이터만 복사하는 편이 유리할 수 있다.

주의할 사항은 복사하는 동안 새로운 데이터가 들어오면 새 테이블에 반영되지 않을 수 있다.

따라서 실제 운영 중에는 작업 중 쓰기를 잠시 중단하거나 변경된 데이터를 별도로 추적해야 한다.

### DELETE한 공간을 돌려받기

DELETE를 실행해도 테이블 파일 크기는 보통 그대로이다.

데이터를 지우면 테이블 파일(`.ibd`) 안에 빈 공간이 생긴다.

MySQL은 나중에 새 데이터가 들어올 때 이 빈자리를 다시 쓰려고 남겨둔다.

그래서 운영체제에서 보기에는 테이블 파일의 크기가 줄어들지 않은 채 유지된다.

**운영체제로 재사용 가능한 공간 돌려주기**

이 공간을 운영체제로 반환하려면 다음 명령을 사용한다.

```sql
OPTIMIZE TABLE orders;
```

`OPTIMIZE TABLE`은 다음과 같이 동작한다.

1. 새 테이블을 만든다.
2. 살아남은 데이터만 새 테이블에 옮겨 담는다. (삭제된 데이터와 빈 공간은 제외)
3. 기존 테이블을 지우고 새 테이블로 교체한다.

**주의 사항**

- 테이블 전체를 다시 쓰기 때문에 I/O 부담이 커진다.
- 작업 중 추가 디스크 공간이 필요할 수 있다.
- 한가한 시간에 실행하는 것이 좋다.