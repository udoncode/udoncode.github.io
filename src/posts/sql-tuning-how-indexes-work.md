---
title: "[SQL 튜닝] 04. 인덱스 원리"
subtitle: 인덱스의 원리와 이해
date: 2026-11-26
category: 개발
sub: 데이터베이스
tags: [DB, SQL, TUNING]
---

## 1. B+Tree의 원리와 비용

### 찾기

100만 건의 주문 중 `id = 537291`을 찾는다고 가정해보자.

| 단계 | 하는 일 | 남은 후보 |
| --- | --- | --- |
| 시작 | 전체 데이터 | 100만 건 |
| Root | 해당 범위 선택 | 약 1,000건 |
| Branch | 해당 범위 선택 | 약 80건 |
| Leaf | 실제 데이터 검색 | 1건 |

매번 모든 데이터를 검색하지 않고, **내가 찾는 값이 어느 구간에 속하는지 보고** 자식 노드로 타고 내려간다.

- Root: 어느 가지로 갈지 결정
- Branch: 어느 리프로 갈지 결정
- Leaf: 실제 데이터 찾기

**로그 시간(Logarithmic Time)**

이처럼 범위를 기준으로 탐색하므로 데이터가 1,000배 늘어나더라도 탐색 단계는 1단계만 늘어나는 밑이 1000인 로그 시간을 가지게 된다.

### 넣기

B+Tree의 중요한 규칙은 **항상 정렬 상태를 유지해야 한다**는 것이다.

```sql
10 | 20 | 30 | 40 | 50 | 60 | 70 | 80
```

해당 데이터에서 `35`를 넣으려면, 정렬 순서를 유지하기 위해 30과 40 사이에 넣어야 한다.

그런데, 페이지에 빈 공간이 없다면 **페이지 분할(Page Split)**을 해야 한다.

**Page Split (페이지 분할)**

1. 새로운 Page를 만든다.
2. 기존 데이터를 나눠서 옮긴다.
3. 부모 Page에 새로운 Page의 위치를 알려준다.
4. 부모 Page도 꽉 차 있다면 부모까지 분할한다.

즉, 단순히 데이터 하나 넣는 작업이 여러 페이지를 수정하는 작업으로 커질 수 있다.

따라서 삽입 순서가 매우 중요하다.

삽입 순서에는 두 가지가 있다.

1. **순차 삽입 (AUTO_INCREMENT)** : 항상 오른쪽에 추가되므로 기존 데이터 사이에 끼워 넣는 일이 적다.
2. **무작위 삽입 (랜덤 UUID)** : 트리 곳곳에 데이터를 끼워 넣어서 Page Split이 여러 곳에서 발생할 수 있다.

### 지우기와 수정

**DELETE (삭제)**

데이터를 삭제하면 해당 인덱스 항목도 정리해야 한다.

그런데 InnoDB는 삭제했다고 즉시 공간을 완전히 정리하지 않는다.

- 먼저 삭제 표시를 한다.
- 나중에 실제 정리 작업을 한다.
- Page 공간이 비효율적으로 남을 수 있다.

이렇게 공간이 흩어지고 낭비되는 현상을 **단편화**(Fragmentation)라고 부른다.

**UPDATE (수정)**

인덱스에 포함된 컬럼의 값이 바뀔 수 있다.

예를 들어 `ordered_at`이 바뀌었다고 가정해보자.

- 수정 전: 2026-11-10
- 수정 후: 2026-11-20

날짜가 바뀌면 정렬상 위치도 달라진다.

따라서 인덱스에서는 **기존 위치에서 삭제 후 새로운 위치에 삽입**하는 작업을 한다.

> **결론적으로 인덱스는 공짜가 아니다.** 읽기 성능은 향상 되지만, 쓰기 성능은 저하된다.
> 

## 2. **Clustered Index / Non-clustered Index**

사전에 비유하면 이 둘의 차이를 쉽게 알 수 있다.

- Clustered Index: 사전 자체. 단어 순서대로 뜻이 정리되어 있음.
- Non-clustered Index: 책 뒤의 색인. 단어가 몇 페이지에 있는지 알려줌.

### **Clustered Index (클러스터형 인덱스)**

리프 노드에 실제 테이블 행 전체가 들어 있다.

예를 들어 PK가 `id`라면 `id` 순서대로 실제 데이터가 정리된다.

PK를 찾으면 실제 데이터까지 바로 접근할 수 있다.

### Non-clustered Index (보조 인덱스)

리프 노드에 실제 행 전체가 아니라 다음 정보가 들어 있다.

- 인덱스 컬럼 값
- 실제 행을 찾기 위한 PK 값

실제 데이터가 필요하면 PK를 가지고 Clustered Index를 다시 찾아가야 한다.

**차이 비교**

| 구분 | Clustered | Non-clustered |
| --- | --- | --- |
| 리프에 있는 것 | 실제 행 전체 | 인덱스 값 + PK |
| 역할 | 실제 데이터 저장 | 데이터 위치 검색 |
| 테이블당 개수 | 1개 | 여러 개 |
| InnoDB 기준 | PK 인덱스 | 보조 인덱스 |

**데이터베이스마다 구현 방식이 다르다.**

| 데이터베이스 | 동작 방식 |
| --- | --- |
| MySQL InnoDB | PK가 Clustered Index |
| SQL Server | 원하는 컬럼을 Clustered Index로 지정 가능 |
| PostgreSQL | 기본적으로 Heap 구조 |
| Oracle | 기본 Heap, IOT를 선택하면 유사한 구조 |

InnoDB에서는 PK가 곧 Clustered Index이다.

InnoDB는 실제 데이터 저장을 위한 Clustered Index가 반드시 필요하다.

그래서 다음 순서로 선택한다.

1. PK가 있으면 PK 사용
2. PK가 없으면 모든 컬럼이 NOT NULL인 UNIQUE 인덱스 중 첫 번째 사용
3. 둘 다 없으면 내부적으로 6바이트 숨은 행 ID 생성

여기서 숨은 행 ID는 사용자가 직접 조회하는 일반적인 PK가 아니다.

따라서 **InnoDB 테이블에는 명시적인 PK를 만드는 것이 원칙**이다.

**InnoDB에서 PK 설계는 매우 중요하다.**

- 보조 인덱스마다 PK를 저장하므로 PK가 커질수록 모든 보조 인덱스도 함께 커진다.
- PK 순서가 실제 데이터의 저장 순서이므로 순차 증가 PK가 유리하다.

## 3. Index Lookup

다음 SQL을 실행한다고 가정해보자.

```sql
SELECT *
FROM orders
WHERE ordered_at >= '2026-03-01'
  AND ordered_at < '2026-03-02';
```

`ordered_at`에 보조 인덱스가 있다고 가정한다.

모든 컬럼을 가져와야 하는데(`SELECT *`) 보조 인덱스에는 날짜와 PK만 들어 있다.

따라서 다음 두 단계 과정을 거친다.

1. **보조 인덱스에서 찾기** : 날짜 조건에 맞는 데이터를 찾는다.
2. **PK로 실제 행 찾기** : 얻은 PK를 가지고 Clustered Index를 다시 탐색한다.

이처럼 보조 인덱스에서 찾은 후 실제 테이블로 돌아가는 과정을 Index Lookup이라고 한다.

### 실행 속도

Index Lookup은 **PK들이 얼마나 흩어져 있는가에 따라** 속도가 달라진다.

**① PK가 무작위인 경우**

실제 데이터가 PK 순서로 저장되어 있으므로 각각 다른 위치에 있는 Page를 찾아간다.

- 여기저기 다른 Page에 접근
- 디스크 접근이 분산됨
- 랜덤 I/O 증가
- 조회 비용 증가

이처럼 실제 데이터가 흩어져 있어 여기저기 접근하는 것을 **Random I/O**라고 부른다.

**② PK가 순서대로 모여 있는 경우**

실제 데이터도 PK 순서대로 저장되어 있으므로 인접한 Page를 읽을 가능성이 높다.

- 인접한 Page에 접근
- 데이터 읽기가 연속적으로 이루어짐
- 순차 I/O에 가까워짐
- 조회 비용 감소

이처럼 인접한 데이터 페이지를 연속적으로 읽는 것을 **Sequential I/O**라고 부른다.

DB는 인덱스 순서와 실제 데이터 저장 순서가 얼마나 비슷한지 통계로 관리한다.

옵티마이저가 다음 중 어떤 방법이 더 빠를지 판단해야 하기 때문이다.

- 인덱스 사용해서 필요한 행만 읽기
- 테이블 전체 읽기

### Index Condition Pushdown (ICP)

ICP는 테이블로 돌아가기 전에 인덱스에서 먼저 조건을 검사하는 것이다.

예를 들어 다음과 같은 인덱스가 있다고 가정해보자.

```sql
CREATE INDEX idx_orders_date_status
ON orders (ordered_at, status);
```

그리고 다음 쿼리를 실행한다.

```sql
SELECT *
FROM orders
WHERE ordered_at >= '2026-03-01'
  AND ordered_at < '2026-03-02'
  AND status = 'PAID';
```

인덱스에는 `ordered_at`과 `status`가 모두 있다.

따라서 실제 테이블로 돌아가기 전에 `status = 'PAID'`인지 먼저 확인할 수 있다.

예를 들어 날짜에 해당하는 주문이 1,500건이고, 그중 `PAID`가 300건이라면

- ICP 미적용: 최대 1,500건의 테이블 조회
- ICP 적용: 약 300건의 테이블 조회

불필요한 Index Lookup을 줄일 수 있다.

### **Covering Index**

원래는 보조 인덱스로 검색한 뒤 실제 테이블을 다시 찾아간다.

그런데 처음부터 필요한 데이터가 모두 인덱스 안에 있다면 실제 테이블로 돌아갈 필요가 없다.

이를 **Covering Index**라고 한다.

예를 들어 다음 인덱스가 있다고 가정해보자.

```sql
CREATE INDEX idx_orders_date_price
ON orders (ordered_at, total_price);
```

그리고 다음 쿼리를 실행한다.

```sql
SELECT ordered_at, total_price
FROM orders
WHERE ordered_at >= '2026-03-01'
  AND ordered_at < '2026-03-02';
```

필요한 컬럼이 모두 인덱스에 들어 있으므로 실제 테이블을 찾는 Index Lookup 과정이 필요 없다.

**실행 계획에서 `EXPLAIN`의 `Extra` 항목을 살펴보면 다음을 확인할 수 있다.**

| Extra | 의미 |
| --- | --- |
| `Using index` | 필요한 컬럼이 인덱스에 모두 있음 (Covering Index) |
| `Using index condition` | ICP를 사용해 인덱스 단계에서 조건을 먼저 검사 |

`Using index condition`은 불필요한 테이블 조회를 줄이도록 인덱스 단계에서 조건을 검사하는 것이므로 반드시 Covering Index인 것은 아니다.

**인덱스에 컬럼을 무조건 많이 넣으면 안 된다.**

인덱스에 컬럼을 추가할수록 다음 비용이 발생하기 때문이다.

- 인덱스 크기가 커진다.
- INSERT할 때 인덱스도 갱신해야 한다.
- UPDATE로 인덱스 컬럼이 변경되면 인덱스 갱신 비용이 발생한다.
- 메모리에 적재할 수 있는 인덱스 페이지 수가 줄어들 수 있다.

## 4. Index Seek / Index Scan / Full Table Scan

인덱스를 얼마나 읽느냐에 따라 3가지 방식으로 나뉜다.

- **Index Seek** : 필요한 위치만 찾아서 읽기
- **Index Full Scan** : 인덱스 전체 읽기
- **Full Table Scan** : 테이블 전체 읽기

### Index Seek

B+Tree에서 원하는 위치까지 빠르게 내려간 다음, 필요한 부분만 읽는 방식이다.

예를 들어 다음과 같은 경우이다.

```sql
SELECT * FROM orders WHERE id = 100;
```

PK 인덱스를 이용하면 다음과 같이 동작한다.

1. Root에서 시작
2. Branch를 거쳐 이동
3. 원하는 값이 있는 Leaf 도착
4. 필요한 데이터만 읽기

범위 검색도 마찬가지이다.

```sql
SELECT * FROM orders WHERE id BETWEEN 100 AND 200;
```

100을 찾은 다음 200까지 해당 리프들을 순서대로 읽는다.

### Index Full Scan

인덱스의 리프 페이지를 처음부터 끝까지 읽는 방식이다.

전체를 읽는데 굳이 인덱스를 사용하는 이유는 다음과 같다.

**① 인덱스가 테이블보다 작을 때**

예를 들어 `orders` 테이블의 구성은 다음과 같다.

```sql
id | user_id | ordered_at | total_price | address | ...
```

그런데 `user_id`만 필요하다면, 전체 행이 저장된 테이블을 읽는 것보다 `user_id`만 저장된 인덱스를 읽는 게 유리할 수 있다.

특히 필요한 컬럼이 인덱스에 모두 있다면 커버링 인덱스가 된다.

**② 이미 정렬되어 있을 때**

인덱스는 정렬된 자료구조이므로, 인덱스를 순서대로 읽으면 별도의 정렬 작업을 줄일 수 있다.

```sql
SELECT user_id, COUNT(*)
FROM orders
GROUP BY user_id;
```

`user_id` 인덱스를 순서대로 읽으면 같은 사용자끼리 모여 있다.

그래서 그룹을 계산하기 유리하다.

### **Full Table Scan**

테이블의 전체 데이터를 읽는 방식이다.

InnoDB에서는 Clustered Index의 리프 페이지 전체를 읽는다.

```sql
SELECT * FROM orders WHERE total_price > 1000;
```

100만 건 중 80만 건이 조건에 해당한다고 가정해보자.

이때 인덱스를 사용한다면, 보조 인덱스마다 80만 개의 PK를 찾아 실제 테이블을 찾아가므로 오히려 비용이 커진다.

따라서 조회해야 하는 데이터가 많으면 인덱스보다 Full Table Scan이 유리하다.

**비교**

| 구분 | 읽는 범위 | 대표적인 상황 |
| --- | --- | --- |
| Index Seek | 필요한 일부 | 특정 ID, 날짜 범위 검색 |
| Index Full Scan | 인덱스 전체 | Covering Index, 정렬된 데이터 활용 |
| Full Table Scan | 테이블 전체 | 조건에 맞는 행이 매우 많을 때 |

MySQL 실행 계획에서는 `EXPLAIN`의 `type`에서 다음과 같이 구분한다.

| 방식 | type | 의미 |
| --- | --- | --- |
| Index Seek (한 건) | `const`, `eq_ref` | 한 건 조회 |
| Index Seek (여러 건) | `ref` | 동일 값 조회 |
| Index Seek (범위) | `range` | 범위 조회 |
| Index Full Scan | `index` | 인덱스 전체 조회 |
| Full Table Scan | `ALL` | 테이블 전체 조회 |

## 5. Cardinality / Selectivity

### Cardinality

Cardinality는 컬럼 안에 중복을 제외한 값이 몇 종류 있는지를 의미한다.

예를 들어 주문 데이터가 100만 건이라고 가정해보자.

| 컬럼 | 서로 다른 값 | Cardinality |
| --- | --- | --- |
| `id` | 100만 개 | 매우 높음 |
| `user_id` | 10만 개 | 높음 |
| `product_id` | 5개 | 낮음 |
| `status` | 3개 | 매우 낮음 |
- `id`: 거의 모든 행의 값이 다름.
- `status`: 대부분의 행이 몇 가지 값 중 하나를 공유함.

### Selectivity

Selectivity는 검색 결과가 얼마나 적게 남는지를 의미한다.

문맥에 따라 두 가지 의미로 사용되므로 제대로 구분할 필요가 있다.

**① 인덱스 선택도**

Cardinality를 전체 행 수로 나눈 값이다.

예를 들어 전체 주문이 100만 건이라면,

| 컬럼 | 계산 | 인덱스 선택도 |
| --- | --- | --- |
| `user_id` | 10만 / 100만 | 0.1 |
| `status` | 3 / 100만 | 0.000003 |

여기서는 **1에 가까울수록 값이 다양하다**는 의미이다.

**② 조건 선택도(필터 비율)**

실제 검색 조건에 맞는 행을 전체 행 수로 나눈 값이다.

| SQL 조건 | 검색 결과 비율 |
| --- | --- |
| `status = 'PAID'` | 70% |
| `user_id = 777` | 0.001% |

여기서는 반대로 **0에 가까울수록 적은 데이터만 반환하므로 인덱스에 유리한 경우가 많다.**

> 결론적으로 **검색 결과로 남는 행의 비율이 작을수록 인덱스가 유리할 가능성이 높다.**
> 

### 분포에 따른 인덱스 활용

`status` 컬럼은 값이 몇 종류 없으므로 Cardinality가 낮다.

그런데 실제 데이터 분포가 다음과 같은 경우 검색하는 값에 따라 결과가 달라진다.

| status | 데이터 비율 |
| --- | --- |
| PAID | 70% |
| SHIPPED | 20% |
| CANCELLED | 9.9% |
| REFUNDED | 0.1% |

```sql
SELECT * FROM orders WHERE status = 'PAID';
```

많은 행을 가져와야 하므로 Full Table Scan이 유리할 수 있다.

```sql
SELECT * FROM orders WHERE status = 'REFUNDED';
```

적은 행만 찾으면 되므로 인덱스가 매우 유용할 수 있다.

> Cardinality가 낮은 컬럼이라도 특정 값이 매우 드물다면 인덱스가 효과적일 수 있다.
> 

## 6. **Unique Index**

Unique Index는 **같은 값을 두 번 저장할 수 없도록 제한하는 인덱스**이다.

예를 들어 아래와 같은 사용자 테이블이 있다.

| id | email | name |
| --- | --- | --- |
| 1 | a@example.com | 철수 |
| 2 | b@example.com | 영희 |
| 3 | c@example.com | 철수 |

여기서 `email`은 중복되면 안 되지만, `name`은 중복되어도 상관없다.

```sql
CREATE TABLE users (
    id BIGINT PRIMARY KEY,
    email VARCHAR(255) UNIQUE,
    name VARCHAR(100),
    INDEX idx_name (name)
);
```

- `PRIMARY KEY`: 기본적으로 Unique Index가 생성
- `UNIQUE`: 중복을 허용하지 않는 인덱스가 생성
- `INDEX`: 중복을 허용하는 일반 인덱스

### 장점

유니크 인덱스의 장점은 최대 1건을 보장해주는 데에 있다.

다음 두 쿼리를 비교해보자.

**① email: Unique Index**

```sql
EXPLAIN
SELECT *
FROM users
WHERE email = 'bulk777@ex.com';
```

인덱스를 검색하여 하나를 찾으면 더 이상 같은 키를 찾을 필요가 없다.

**② name: 일반 Index**

```sql
EXPLAIN
SELECT *
FROM users
WHERE name = '사용자777';
```

같은 이름이 더 있을 수 있으므로 일치하는 범위를 확인해야 한다.

### 단점

Unique Index는 데이터를 추가할 때 중복 확인이 필요하다.

예를 들어 다음 INSERT를 실행한다고 가정해보자.

```sql
INSERT INTO users (id, email, name)
VALUES (4, 'a@example.com', '민수');
```

이미 `a@example.com`이 존재하기 때문에 실패해야 한다.

DB는 데이터를 저장하기 전에 Unique Index를 확인해서 중복 여부를 검사한다.

따라서 일반 인덱스와 비교하면 중복 검증이라는 추가 작업이 필요하다.

## 7. 정리

인덱스가 빠르다고 말하는 이유는 **데이터를 정렬된 트리 구조로 관리하여 필요한 데이터만 적은 횟수로 읽기 때문이다.**

- B+Tree는 한 페이지에서 많은 갈래로 나뉘기 때문에 탐색 단계가 적다.
- Root와 Branch 페이지는 자주 사용해서 메모리(Buffer Pool)에 남아 있는 경우가 많다.
- 리프 페이지끼리 연결되어 있어 범위 검색은 시작 위치만 찾으면 옆으로 이동하며 데이터를 읽을 수 있다.
- 인덱스는 테이블보다 필요한 정보만 담아 크기가 작다.
- 데이터가 이미 정렬되어 있어 조건에 따라 `ORDER BY`나 `GROUP BY`에서 별도의 정렬 작업을 줄일 수 있다.

다만, 다음과 같은 단점도 분명히 존재하므로 신중하게 사용한다.

- 디스크 저장 공간 필요
- 메모리 경쟁
- 페이지 단편화
- 인덱스 추가/삭제 작업 비용