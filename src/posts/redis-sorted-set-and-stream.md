---
title: "[레디스] 04. SortedSet과 Stream"
subtitle: 레디스 자료구조 SortedSet, Stream
date: 2026-11-23
category: 개발
sub: 데이터베이스
tags: [DB, NOSQL, REDIS]
---

## 1. Score와 Rank

### 기본 명령어

**넣기: ZADD**

```
ZADD game:score 100 alice 250 bob 180 carol
→ (integer) 3                  ← 새로 추가된 멤버 수

ZADD game:score 300 alice
→ (integer) 0                  ← 이미 있는 멤버라 "추가"는 0, 점수만 300으로 갱신
```

- 순서: `점수 멤버`

**점수 확인 / 증가: ZSCORE, ZINCRBY**

```
ZSCORE game:score bob          → "250"
ZINCRBY game:score 50 bob      → "300"    ← 원자적 증가! (INCR의 ZSet 버전)
ZINCRBY game:score 10 dave     → "10"     ← 없는 멤버는 0에서 시작
```

**순위 확인: ZRANK, ZREVRANK**

```
현재 점수: dave 10, carol 180, alice 300, bob 300

ZRANK game:score carol         → (integer) 1    ← 점수 "낮은" 순으로 몇 번째?
ZREVRANK game:score carol      → (integer) 2    ← 점수 "높은" 순으로 몇 번째?
```

- 순위는 0부터 시작한다.
- 점수가 같으면 멤버 이름의 사전순으로 정렬된다.

|  | ZRANK | ZREVRANK |
| --- | --- | --- |
| 정렬 기준 | 점수 **오름차순** (낮은 게 0등) | 점수 **내림차순** (높은 게 0등) |
| 용도 | 최저가 순위, 빠른 기록 순위 | **일반적인 랭킹 (높은 점수 = 1등)** |

### 범위 조회

**① 순위로 자르기 (가장 많이 씀)**

```
ZRANGE game:score 0 2 WITHSCORES          ← 낮은 점수부터 3명
ZRANGE game:score 0 2 REV WITHSCORES      ← 높은 점수부터 3명 = TOP 3
1) "bob"
2) "300"
3) "alice"
4) "300"
5) "carol"
6) "180"
```

- `REV`: "뒤집어서(높은 순으로)"라는 의미
- `WITHSCORES`를 붙이면 점수와 함께 나온다.

**② 점수로 자르기: BYSCORE**

```
ZRANGE game:score 100 200 BYSCORE WITHSCORES     ← 100점 이상 200점 이하
ZRANGE game:score (100 200 BYSCORE               ← 100 "초과" ( 괄호 = 미포함
ZRANGE game:score 200 +inf BYSCORE               ← 200점 이상 전부
ZRANGE game:score +inf 200 BYSCORE REV           ← 200점 이상, 높은 순
                   ↑ REV를 쓰면 min/max 자리가 바뀜!
```

- `REV`를 사용하면 시작 점수와 끝 점수의 위치가 서로 바뀐다.
    - 일반 조회:  200점부터 양의 무한대까지 낮은 점수부터 높은 점수 순으로 조회
    - 역순 조회: 양의 무한대부터 200점까지 높은 점수부터 낮은 점수 순으로 조회

**③ 페이지네이션: LIMIT**

```
ZRANGE game:score +inf -inf BYSCORE REV LIMIT 0 10    ← 1페이지 (10개)
ZRANGE game:score +inf -inf BYSCORE REV LIMIT 10 10   ← 2페이지
```

- `+inf` : 가장 높은 점수부터
- `inf` : 가장 낮은 점수까지
- `REV` : 높은 점수부터 내림차순 조회
- `LIMIT offset count`

**개수 세기 / 범위 삭제**

```
ZCOUNT game:score 100 200              ← 100~200점 사이 몇 명?
ZREMRANGEBYRANK game:score 0 -101      ← 하위 몇 명 삭제 (상위 100명만 남기기)
ZREMRANGEBYSCORE game:score -inf (50   ← 50점 미만 삭제
```

- `ZREMRANGEBYRANK`: 특정 순위 기준 범위 삭제
- `ZREMRANGEBYSCORE`: 특정 점수 기준 범위 삭제
- `0 -101`: 0번부터 마지막에서 101번째까지 삭제 (인덱스 0부터 끝에서 101번째까지 삭제)
- `-inf (50`: 음의 무한대부터 50점 미만까지

## 2. Stream

### **List Queue의 문제점**

List를 작업 큐(Queue)로 사용할 때 두 가지 문제가 발생할 수 있다.

**첫째는 Worker가 처리 도중 비정상적으로 종료된 경우 작업이 유실된다.**

```
LPUSH order:queue "주문번호: 1001"
BLPOP order:queue 0
```

`BLPOP`은 List에서 데이터를 꺼내는 순간 데이터가 삭제되기 때문이다.

**둘째는 여러 서비스가 같은 이벤트를 받지 못한다.**

예를 들어 주문 완료 이벤트 발생 시 다음 서비스들을 실행한다고 가정해보자.

1. 주문 확인 메일 발송
2. 포인트 적립
3. 매출 집계 서비스

List에서는 `BLPOP`으로 이 세 가지 서비스 중 하나를 가져간다면, 다른 서비스는 이미 삭제되어 가져올 수 없다.

### **Stream의 등장**

Redis Stream은 List와 달리 메시지를 로그처럼 저장한다.

메시지를 읽었다고 해서 바로 삭제를 하지 않는다.

여기서 **ACK (Acknowledgment)** 개념이 등장한다.

**ACK (Acknowledgment): 작업 완료 확인**

Stream에서는 Consumer Group을 사용하면 메시지를 읽은 후에도 메시지 자체는 남아 있다.

그리고 처리 중인 메시지를 별도로 관리하는데 이것을 Pending Entries List(PEL)라고 한다.

**Stream의 메시지 처리 과정**

1. **메시지 등록:** Stream에 주문 이벤트 저장
2. **Worker가 메시지 읽기:** `XREADGROUP` 실행
3. **처리 중 목록(PEL)에 등록:** 메시지 자체는 삭제되지 않고, 처리 중이라는 기록이 남음
4. **Worker가 작업 완료:** `XACK` 실행
5. **처리 완료 표시:** PEL에서 해당 메시지가 제거됨. 단, Stream 원본 메시지는 여전히 남아 있음

```
# 1. 주문 이벤트 등록
XADD order:stream * order_id 1001

# 2. Consumer Group 생성
XGROUP CREATE order:stream email-group 0

# 3. Worker가 메시지 읽기
XREADGROUP GROUP email-group worker-1
  COUNT 1 STREAMS order:stream >

# 4. 작업 완료 확인(ACK)
XACK order:stream email-group <message-id>
```

여기서 `XACK`가 해당 Consumer Group에서 이 메시지를 처리 완료했다고 표시하는 명령어이다.

**ACK를 받지 못한 경우**

만약 Worker가 메시지를 읽고 처리하던 중 죽었다고 가정해 보자.

- 메시지는 Stream에 그대로 남아 있음
- PEL에도 처리 중인 메시지로 남아 있음
- 다른 Worker가 일정 시간이 지난 미처리 메시지를 `XAUTOCLAIM` 등으로 가져와 재처리할 수 있음

즉, List와 달리 작업 유실을 복구할 수 있게 된다.

### Stream의 구조

크게 흐름은 다음과 같다.

1. `XADD` : 메시지를 추가한다.
2. `XLEN`, `XRANGE` : 메시지를 조회한다.
3. `MAXLEN` : 메시지가 무한정 쌓이지 않도록 개수를 제한한다.
4. `XREAD BLOCK` : 새로운 메시지가 들어올 때까지 기다린다.

**메시지 추가: XADD**

```
XADD stream:orders * orderId 1001 userId 7 amount 35000
```

| 부분 | 의미 |
| --- | --- |
| `XADD` | Stream에 메시지 추가 |
| `stream:orders` | Stream 이름 |
| `*` | Redis가 메시지 ID 자동 생성 |
| `orderId 1001` | 주문 번호 |
| `userId 7` | 사용자 번호 |
| `amount 35000` | 주문 금액 |

**메시지 ID**

추가에 성공하면 다음과 같은 ID를 반환한다.

```
"1732345678901-0"
```

- `1732345678901` : 메시지가 생성된 시각을 밀리초 단위로 표현
- `0` : 같은 밀리초에 생성된 메시지를 구분하는 순번

따라서 메시지 ID를 기준으로 시간순 정렬이 가능하다.

**메시지 조회: XLEN, XRANGE**

```
XADD stream:orders * orderId 1002 userId 8 amount 12000
XADD stream:orders * orderId 1003 userId 7 amount 9000

XLEN stream:orders                    → (integer) 3
XRANGE stream:orders - +              ← 처음(-)부터 끝(+)까지
XRANGE stream:orders - + COUNT 2      ← 앞에서 2개만
XREVRANGE stream:orders + - COUNT 1   ← 가장 최근 1개
```

- `XLEN`: 메시지 개수 확인
- `XRANGE`: 메시지 조회
    - `-` : 가장 오래된 ID부터
    - `+` : 가장 최신 ID까지
    - `COUNT`: 조회 개수 제한
- `XREVRANGE`: 최신 메시지부터 조회

**길이 제한: MAXLEN**

메시지를 읽어도 삭제하지 않는 Stream의 특성상 최대 메시지 수를 제한할 수 있다.

```
XADD stream:orders MAXLEN ~ 10000 * orderId 1004 userId 9 amount 25000
```

| 부분 | 의미 |
| --- | --- |
| `MAXLEN` | Stream의 최대 길이 제한 |
| `~` | 대략적인 길이 제한 |
| `10000` | 약 10,000개 유지 |
| `*` | 메시지 ID 자동 생성 |
| 나머지 | 메시지 필드와 값 |

**새로운 메시지 기다리기: XREAD BLOCK**

새로운 메시지가 발생하면 즉시 가져와서 처리할 수 있다.

```
XREAD COUNT 10 BLOCK 0 STREAMS stream:orders $
```

| 부분 | 의미 |
| --- | --- |
| `XREAD` | Stream 메시지 읽기 |
| `COUNT 10` | 최대 10개 읽기 |
| `BLOCK 0` | 새 메시지가 올 때까지 무기한 대기 |
| `STREAMS` | 읽을 Stream 지정 |
| `stream:orders` | Stream 이름 |
| `$` | 현재 마지막 메시지 이후부터 읽기 |
- `BLOCK`은 메시지가 없을 때 기다리는 시간(milliseconds)을 의미한다.
    - `BLOCK 1000` : 최대 1초 기다림
    - `BLOCK 5000` : 최대 5초 기다림
    - `BLOCK 0` : 무기한 기다림
- `$`는 명령어를 실행하는 시점에 Stream의 마지막 메시지 ID를 기준점으로 삼겠다는 의미이다.

### Consumer Group

Consumer Group은 하나의 Stream을 여러 소비자 그룹이 독립적으로 읽고, 각 그룹 내부에서는 여러 Worker가 작업을 분담하도록 만드는 기능이다.

예를 들어 주문 이벤트가 발생하면 처리해야 하는 서비스 두 가지가 있다고 가정해보자.

- 이메일 서비스: 주문 확인 이메일 발송
- 포인트 서비스: 주문 금액에 따른 포인트 적립

```
[ stream:orders ]
       (msg1 · msg2 · msg3 · msg4 · msg5 · msg6)
               │                       │
               ▼                       ▼
     ┌───────────────────┐   ┌───────────────────┐
     │   email-service   │   │   point-service   │
     │  (Consumer Group) │   │  (Consumer Group) │
     └─────────┬─────────┘   └─────────┬─────────┘
         ┌─────┴─────┐                 │
         ▼           ▼                 ▼
   ┌──────────┐ ┌──────────┐     ┌──────────┐
   │ worker-A │ │ worker-B │     │ worker-X │
   ├──────────┤ ├──────────┤     ├──────────┤
   │ msg1     │ │ msg2     │     │ msg1~6   │
   │ msg3     │ │ msg4     │     │ (ALL)    │
   │ msg5     │ │ msg6     │     └──────────┘
   └──────────┘ └──────────┘
```

Consumer Group는 다음 두 가지 규칙을 따른다.

**규칙 1. 서로 다른 그룹은 같은 메시지를 각각 받는다.**

msg1이 들어오면,

- email-service가 msg1을 받는다.
- point-service도 msg1을 받는다.

**규칙 2. 같은 그룹 안에서는 메시지를 나눠 처리한다.**

email-service에 Worker가 2개 있다면,

- worker-A가 msg1을 처리한다.
- worker-B가 msg2를 처리한다.

작업 흐름은 다음과 같다.

1. **XREADGROUP**: Worker가 메시지를 가져옴
2. **PEL 등록**: 메시지가 전달됐지만 아직 완료되지 않음
3. **실제 작업 처리**: 이메일 발송, 포인트 적립
4. **XACK**: 처리 완료 사실을 Redis에 알림

**Consumer Group 만들기: XGROUP CREATE**

```
XGROUP CREATE stream:orders email-service 0 MKSTREAM
```

| 부분 | 의미 |
| --- | --- |
| `XGROUP CREATE` | Consumer Group 생성 |
| `stream:orders` | 대상 Stream |
| `email-service` | 그룹 이름 |
| `0` | Stream의 처음부터 읽도록 설정 |
| `MKSTREAM` | Stream이 없으면 새로 생성 |
- `0` : 기존에 저장된 메시지도 처음부터 읽을 수 있도록 설정
- `$` : 그룹 생성 시점의 마지막 메시지 ID를 기준으로 설정하여 그 이후의 새 메시지만 읽음

**Consumer Group으로 읽기: XREADGROUP**

```
XREADGROUP GROUP email-service worker-A COUNT 1 STREAMS stream:orders >
```

| 부분 | 의미 |
| --- | --- |
| `XREADGROUP` | Consumer Group 방식으로 읽기 |
| `GROUP email-service` | 사용할 그룹 |
| `worker-A` | 메시지를 읽는 Consumer 이름 |
| `COUNT 1` | 최대 1개 읽기 |
| `STREAMS` | 대상 Stream 지정 |
| `stream:orders` | Stream 이름 |
| `>` | 아직 해당 그룹에 전달되지 않은 새 메시지 |

**처리 완료 알리기: XACK**

```
XACK stream:orders email-service 1732345678901-0
→ (integer) 1
```

- `stream:orders` : 대상 Stream
- `email-service` : Consumer Group
- `1732345678901-0` : 처리 완료한 메시지 ID

**처리 중인 메시지 확인: XPENDING**

```
XPENDING stream:orders email-service
1) (integer) 2              ← 처리 중인 메시지 수
2) "1732...-1"              ← 가장 오래된 ID
3) "1732...-2"              ← 가장 최근 ID
4) 1) 1) "worker-B"         ← 컨슈머별 개수
      2) "2"
```

해당 Consumer Group의 PEL 상태를 확인한다.

**죽은 Worker의 메시지 회수: XAUTOCLAIM**

worker-B가 msg1, msg2를 가져갔는데 갑자기 서버가 죽었다고 가정해 보자.

```
email-service
    |
    ├── worker-A
    |
    └── worker-B
           |
           ├── msg1
           └── msg2
```

msg1, msg2는 PEL에도 남아 있고, ACK를 받지 못하여 처리 완료 상태가 아니다.

이때 worker-A가 이 작업들을 대신 처리하도록 만들 수 있다.

```
XAUTOCLAIM stream:orders email-service worker-A 60000 0-0 COUNT 10
```

| 부분 | 의미 |
| --- | --- |
| `XAUTOCLAIM` | 미처리 메시지 자동 회수 |
| `stream:orders` | 대상 Stream |
| `email-service` | Consumer Group |
| `worker-A` | 메시지를 가져갈 Consumer |
| `60000` | 최소 대기 시간 60,000ms |
| `0-0` | 회수 검색을 시작할 ID |
| `COUNT 10` | 최대 10개를 대상으로 처리 |

여기서 `60000`은 60초 이상 ACK되지 않은 채 방치된 메시지를 worker-A가 회수하겠다는 의미이다.