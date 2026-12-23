# 🎉 만천초 전직원 모임 참석 조사 웹앱

만천초등학교 전직원(80명)이 **이름을 찾아 ⭕ 참석 / ❌ 불참만 누르면 끝나는** 모임 참석 조사 앱입니다.
교직원 명단은 **비공개 Google 시트에만** 있고, 공개 저장소(GitHub Pages)에는 이름·전화번호가 들어가지 않습니다.

- 앱(배포 후): `https://hong3256.github.io/mancheon-rsvp/`
- DB 시트: `만천초_모임_참석여부_DB` — https://docs.google.com/spreadsheets/d/1UT6eOzKjvMvKxo3sRcPi6_t0zy0wdqTSoCeTgKrPWk4/edit
- 관리자 비밀번호: `2557766` (Code.gs의 스크립트 속성 `ADMIN_PIN`으로 바꿀 수 있음)

## 파일

```
work/mancheon-rsvp/
├── index.html                     # 앱 화면(단일 파일, QR 생성 라이브러리 내장)
├── README.md                      # 이 문서
├── seed.json                      # 시트에 넣은 초기 데이터(헤더·80명·기본 모임 1건)
├── apps-script/Code.gs            # Apps Script 백엔드 (시트 ID 연결됨)
└── test/
    ├── mock_server.py             # 앱 검증용 모의 서버(Code.gs와 같은 응답 모양)
    ├── verify_ui_v14.py           # Playwright 화면 검증, 최신 v1.4.0 (일시 달력·시간 선택기 50항목)
    ├── verify_ui_v13.py           # v1.3.0 응답 초기화 회귀 (115항목)
    ├── verify_ui.py / verify_ui_v12.py  # 이전 버전 화면 검증
    ├── verify_backend.py          # Code.gs 로직 검증 (157항목)
    ├── backend_harness.html       # 위 검증이 만드는 실행 파일
    ├── verify_ui_v14.log / verify_ui_v13.log / verify_backend.log
    └── shots_v14/ · shots_v13/    # 최신 검증 스크린샷·CSV
```

## 배포 순서 (진홍님 작업)

1. **시트 확인** — 위 `만천초_모임_참석여부_DB` 링크를 열어 `Staff`(80명) · `Events`(송별회 1건) · `Responses` 탭을 봅니다.
2. **Apps Script 붙이기** — 시트에서 `확장 프로그램 → Apps Script` 를 열고 `apps-script/Code.gs` 내용을 전부 붙여 넣습니다.
   (시트에 붙인 스크립트라면 `SPREADSHEET_ID`는 그대로 두어도 됩니다. 이미 들어 있습니다.)
3. **웹 앱 배포** — `배포 → 새 배포 → 유형 '웹 앱'`
   - 다음 사용자로 실행: **나**
   - 액세스 권한: **모든 사용자**
   - 배포 후 나오는 `https://script.google.com/macros/s/.../exec` 주소를 복사합니다.
4. **(권장) 관리자 비밀번호 바꾸기** — `프로젝트 설정 → 스크립트 속성` 에 `ADMIN_PIN` 이름으로 새 비밀번호를 넣습니다.
   넣지 않으면 기본값 `0629`로 동작합니다.
5. **GitHub 저장소 만들기** — `mancheon-rsvp` 라는 **새 저장소**를 만들어 `index.html` 을 올리고
   `Settings → Pages` 에서 `main / (root)` 로 배포합니다. (저장소 생성·Pages 켜기는 직접 하셔야 합니다.)
6. **서버 주소 연결** — 앱을 열고 오른쪽 위 `⚙️ → 서버 주소` 에 3번의 `/exec` 주소를 넣습니다.
   - 모두에게 같은 주소를 쓰게 하려면 `index.html` 의 `var DEFAULT_SCRIPT_URL = '';` 안에 주소를 넣어 두면 됩니다.
   - 이미 연결된 기기에서 만든 **QR·링크에는 주소가 함께 들어가므로**, 단톡방에 받은 링크로 들어온 사람은 주소를 넣지 않아도 됩니다.
7. **모임 준비** — `⚙️ → 모임 관리` 에서 첫 모임(현재 예시 `송별회`)의 이름·일시·장소·안내를 실제 일정으로 고치고 `저장` 합니다.
   저장하면 QR 창이 떠서 바로 단톡방에 올릴 수 있습니다.

## 직원 화면

- 위쪽에 모임 이름·일시·장소·안내와 **실시간 카운트**(참석 · 불참 · 미응답 / 전체)가 보입니다.
- **이름 검색**: 이름 일부, 성 한 글자, 초성(`ㅇㅈㅎ`), 직위(`3학년`)로 찾을 수 있습니다.
- 찾은 카드에서 **⭕ 참석 / ❌ 불참** 을 누르면 바로 저장되고 카운트가 즉시 바뀝니다.
  같은 사람이 다시 누르면 **덮어쓰기(변경)** 되고, 한 줄 메모(예: `2차만 참석`)도 함께 저장됩니다.
- 한 번 응답하면 위에 **‘내 응답’ 카드**가 생겨 상태를 다시 확인·변경할 수 있습니다.
- 참석 명단이 공개된 모임이면 **참석/불참/미응답 명단**이 칩으로 보입니다(미응답은 접혀 있음).
- `📱 QR·링크 공유` 로 모임 링크·QR을 카톡에 올릴 수 있고, `?event=모임ID` 링크로 바로 그 모임이 열립니다.
- 다른 일을 하다 앱으로 돌아오면 인원수를 조용히 새로 받아 옵니다(시트 호출을 아끼려 30초 간격).

## 관리자 화면 (⚙️ → PIN)

| 탭 | 기능 |
|---|---|
| 모임 관리 | 모임 만들기·수정·마감(진행중/마감)·삭제, 명단 공개 여부, 링크 복사, QR, 모임별 현황 보기 |

- **일시 입력(v1.4.0)**: 자유 텍스트 대신 **달력(`<input type="date">`) + 시/분 선택 상자**로 고릅니다. 고르는 즉시 `2027년 1월 4일 (월) 17:30` 같은 미리보기가 나오고, 저장은 시트가 날짜 셀로 자동 변환하지 않는 한국어 형식으로 보냅니다. 기존에 저장된 `Sun Jan 04 2026 17:30:00 GMT+0900 …`(시트가 날짜로 바꾼 값), `12월 30일 (수) 17시 30분`, `2027. 1. 4. (월) 17:30`, `2026-12-23T18:00:00` 같은 값도 수정할 때 달력·시간에 자동으로 채워지고, 읽지 못한 옛 글자는 안내와 함께 원문 그대로 유지됩니다. **Code.gs 변경·재배포 없이 `index.html`만 바꾸면 됩니다.**
| 참석 현황 | 전체/참석/불참/미응답 탭, 이름·직위 검색, **엑셀(CSV) 내려받기**, **A4 세로 인쇄**, 응답한 사람의 **초기화**(미응답으로 되돌리기), 상단 **전체 초기화** |
| 직원 명단 | 직원 추가·수정·비활성/활성·삭제 (인사발령 대비) |

- 응답 기록이 남아 있는 직원은 삭제되지 않고 안내가 나옵니다 → **비활성**으로 바꾸면 전체 인원과 검색에서 빠집니다.
- 모임을 삭제하면 그 모임의 응답도 함께 지워집니다(되돌릴 수 없음, 확인 창 있음).
- **초기화**(v1.3.0): 현황표에서 참석/불참인 행의 `초기화` 를 누르면 확인 창 뒤 그 사람 응답만 지워 **미응답**으로 되돌립니다.
  현황 상단 `전체 초기화` 는 그 모임의 응답을 모두 지워 전원 미응답으로 되돌립니다(모임·직원 명단은 그대로 남음, 되돌릴 수 없음).
  둘 다 관리자 PIN을 확인하며, 시트에서는 `Responses` 탭의 해당 행만 지웁니다(같은 사람 행이 중복이면 모두 삭제).
- 명단 공개를 끄면 직원 화면에는 **인원수만** 보이고 이름 명단은 관리자만 볼 수 있습니다.

## 시트 구조

| 탭 | 열 |
|---|---|
| Staff | `staffId`(S001~) · `name` · `role`(직위·담당) · `active`(TRUE/FALSE) · `phoneLast4`(본인 확인용 휴대폰 뒷 4자리) |
| Events | `eventId` · `title` · `dateText` · `location` · `note` · `status`(open/closed) · `showListToAll` · `createdAt` |
| Responses | `eventId` · `staffId` · `name` · `status`(attend/absent) · `memo` · `updatedAt`(Asia/Seoul `yyyy-MM-dd HH:mm:ss`) |

- 시트 시간대는 `Asia/Seoul` 입니다.
- 전체 전화번호는 시트에도 앱에도 저장하지 않습니다. 본인 확인용으로 **휴대폰 뒷 4자리(`phoneLast4`)** 만 시트에 두고, 앱·관리자 응답에는 숫자를 내보내지 않습니다(등록 여부 `hasPhone4`만 전달).
- 직원을 추가할 때는 휴대폰 뒷 4자리(숫자 4자리)가 꼭 필요합니다. 수정할 때는 비워 두면 지금 값을 그대로 둡니다.

## API (Code.gs)

| 요청 | 설명 |
|---|---|
| `GET ?action=ping` | 버전 확인 (`1.3.0`) |
| `GET ?action=get&eventId=` | 모임 목록·현재 모임·집계·명단·응답(명단 공개 모임만) |
| `POST {action:'submit', eventId, staffId, status, memo, phoneLast4}` | 참석/불참 저장(같은 사람은 덮어쓰기, `phoneLast4` 본인 확인) |
| `POST {action:'adminCheck', pin}` | PIN 확인 |
| `POST {action:'adminGet', pin, eventId}` | 관리자용 전체 현황(참석/불참/미응답 목록 포함) |
| `POST {action:'adminSaveEvent', pin, eventId?, title, dateText, location, note, status, showListToAll}` | 모임 만들기/수정 |
| `POST {action:'adminDeleteEvent', pin, eventId}` | 모임+응답 삭제 |
| `POST {action:'adminSaveStaff', pin, staffId?, name, role, active, phoneLast4}` | 직원 추가/수정/비활성 (새 직원은 `phoneLast4` 숫자 4자리 필수, 수정 시 비우면 기존 값 유지) |
| `POST {action:'adminDeleteStaff', pin, staffId}` | 직원 삭제(응답 없을 때만) |
| `POST {action:'adminResetResponse', pin, eventId, staffId}` | 직원 한 명 응답 초기화(미응답으로). `Responses` 에서 두 값이 맞는 행을 모두 삭제, 응답 `{ok, eventId, staffId, removed}` |
| `POST {action:'adminResetAllResponses', pin, eventId}` | 모임 전체 응답 초기화(전원 미응답으로). 모임·직원 명단은 보존, 응답 `{ok, eventId, removedCount}` |

응답은 항상 `{ok:true|false, version, serverTime, ...}` 이고, 실패하면 `error`(예: `EVENT_CLOSED`, `PIN_MISMATCH`)와 `message`가 옵니다.

## 검증 결과 (2026-12-23, v1.4.0 · 일시 선택기)

- `verify_ui_v14.py` — **50항목 전부 통과**. 모바일(390×844)·데스크톱(1280×900) 콘솔 오류 0건.
  `type=date` 달력 + 시 24개·분 60개 선택, 선택 즉시 한국어 미리보기, 날짜·시간 누락 시 저장 차단,
  기존 형식 5가지(JavaScript Date 문자열·한국어·점·ISO·파싱 불가) 자동 채움/원문 유지,
  새 모임·기존 모임 수정 payload의 `dateText`가 `2027년 1월 4일 (월) 17:30` 형식인지 확인,
  직원·관리자 화면에서 GMT 문자열이 읽기 쉬운 일시로 표시되는지 확인.
- `verify_ui_v13.py` — **115항목 전부 통과**(기존 응답 초기화·직원 뒷4자리 회귀, 새 선택기로 갱신).
- `Code.gs`는 v1.3.0 그대로이며 백엔드 재배포가 필요 없습니다.

## 검증 결과 (2026-12-23, v1.3.0)

- `verify_ui_v13.py` — **115항목 전부 통과**. 모바일(390×844)·데스크톱(1280×900) 콘솔 오류 0건.
  사람별 초기화(확인 취소 시 요청 없음·수락 시 `adminResetResponse` payload와 미응답 전환·해당 행만 사라짐),
  전체 초기화(확인 취소·수락 시 `adminResetAllResponses`, 전원 미응답·모임/직원 보존·직원 화면 반영),
  잘못된 PIN이면 거절 안내 후 응답 유지, 미응답 행에는 초기화 버튼 없음,
  기존 휴대폰 뒷 4자리 등록·수정·본인 확인과 현황표·CSV·인쇄·모임 생성 회귀 확인.
- `verify_backend.py` — **157항목 전부 통과**. Code.gs v1.3.0을 Apps Script 전역 흉내 환경에서 실행해 확인.
  버전 `1.3.0`, 사람별 초기화(응답 1건·미응답 직원 0건·중복 행 3건 모두 삭제), 전체 초기화(그 모임만·다른 모임 보존·모임/직원 유지),
  틀린 PIN·PIN 없음·필수값 누락·없는 모임/직원 거절, 기존 v1.2.0 기능 회귀 전부 확인.

## 검증 결과 (2026-12-23, v1.2.0)

- `verify_ui_v12.py` — **78항목 전부 통과**. 모바일(390×844)·데스크톱(1280×900) 콘솔 오류 0건.
  직원 추가 시 휴대폰 뒷 4자리 필수(빈칸·2자리·문자 입력 차단), 등록한 뒷 4자리로 새 직원이 바로 참석 저장,
  수정 시 빈칸이면 기존 값 유지·새 값(앞자리 0 포함) 저장, 비활성 전환에도 유지, 뒷4자리 미등록 배지,
  참석/불참 저장·현황표·CSV·인쇄·모임 생성 회귀 확인.
- `verify_backend.py` — **105항목 전부 통과**. Code.gs v1.2.0을 Apps Script 전역 흉내 환경에서 실행해 확인.

## 검증 결과 (2026-12-17, v1.0.0)

- `verify_ui.py` — **53항목 전부 통과**. 모바일(390×844)·데스크톱(1280×900) 콘솔 오류 0건.
  이름/초성 검색 → 참석 → 카운트 즉시 반영 → 불참 변경 → 메모 유지, 관리자 PIN(오답 거절/정답 진입),
  모임 생성·QR 자동 표시, 필터 탭(전체 80 / 참석 1 / 불참 1 / 미응답 78), CSV(81행) 내려받기, A4 인쇄 내용,
  직원 추가·비활성, 모임 2개일 때 선택 상자, 서버 주소 없는 첫 접속 안내.
- `verify_backend.py` — **79항목 전부 통과**. Code.gs를 Apps Script 전역을 흉내 낸 환경에서 실제로 실행해
  덮어쓰기·집계·PIN·모임/직원 CRUD·마감 거절·삭제 시 응답 정리·전화번호 미노출·서울 시간 저장을 확인.

다시 돌려 보려면:

```bash
LD_LIBRARY_PATH=/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu \
  python3 work/mancheon-rsvp/test/verify_ui_v14.py
LD_LIBRARY_PATH=/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu \
  python3 work/mancheon-rsvp/test/verify_ui_v13.py
LD_LIBRARY_PATH=/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu \
  python3 work/mancheon-rsvp/test/verify_backend.py
```

## 남은 일

- GitHub `mancheon-rsvp` 저장소 생성 + `index.html` 업로드 + Pages 켜기 (직접)
- Apps Script 웹 앱 배포 후 `/exec` 주소를 앱에 연결 (직접)
- 배포 후 실제 폰에서 QR 링크 한 번 열어 확인
