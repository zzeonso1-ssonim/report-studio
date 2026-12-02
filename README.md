# 경제데이터 통합조회 (econ-cockpit)

한국·미국 공공 경제데이터 API를 한곳에 모아 **자연어로 조회**하는 개인용 웹앱.
메인 입력창에 "한국이랑 미국 CPI 전년동기대비 5년치 비교해줘"라고 치면 챗봇(OpenAI function calling)이 지표를 찾아 차트로 보여준다.

**배포: <https://econ-cockpit.vercel.app>** (비밀번호 로그인 필요 — 아래 [접근 보호](#접근-보호))

상세 스펙: [docs/PRD.md](docs/PRD.md) · 구조: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · 경제전망 보고서 규격: [docs/outlook-report-contract.md](docs/outlook-report-contract.md)

## 기능

- **자연어 조회** — gpt-4o 플래너(`OPENAI_MODEL`로 전환)가 등록 지표·전체 카탈로그를 도구 호출로 검색해 조회 계획 수립 (숫자 창작 금지, API 결과만 차트화). 도구는 `list_indicators` · `search_catalog` · `list_table_items`(통계표 안의 세부 항목 열기) · `finalize_plan`
- **전체 통계 검색** — ECOS 834개 통계표·KOSIS 통합검색·FRED를 실시간 검색, 미등록 지표도 바로 차트에.
  질의 원문 검색은 항상 그대로 돌고, 여기에 **LLM이 소스별 검색어를 추가**한다(예: "한국 대출금리랑 미국 모기지금리" → ecos:"예금은행 대출금리" / fred:"mortgage rate"). 후보는 질의 관련도 순으로 재정렬한다.
  **LLM은 넓히는 데만 쓰고 후보를 지우지 못한다** — ON 결과는 언제나 OFF의 상위집합이며, `scripts/search-ab-check.py`가 이 불변조건을 측정한다 ([docs/query-semantics.md](docs/query-semantics.md))
- **비교 차트** — 최대 8개 지표(+파생 2), 꺾은선·막대·영역 전환, 변환(전년동기대비·전기대비·재기준화), 단위별 좌·우축 자동 분리, PNG 다운로드
- **발표 캘린더** (`/calendar`) — 미국 FRED 자동 + 한국(금통위·CPI·GDP)·FOMC 공식 일정 시드 (시드는 연 1회 수동 갱신)
- **공시 검색** (`/disclosures`) — DART 회사명 검색(corp_code 캐시), 기간·유형 필터
- **내 모델 바로가기** (`/models`) — 직접 만든 경제모델·앱 링크 레지스트리(`lib/models.ts`, 현재 웹앱 5 · 저장소 2)
- **미 유동성 프리셋** (`/liquidity`) — 지준·ON RRP·TGA 수준(기본 3년), 지준 주간 증감(기본 1년), SOFR−IORB 스프레드(기본 1년). 계열·문안은 노션 유동성 워치와 같은 `scripts/liquidity/config.json`에서 파생 ([docs/liquidity-watch.md](docs/liquidity-watch.md) '웹앱 연결')
- **경제전망 워크벤치** (`/outlook`) — 섹터별 독립 갱신. 보고서 출력은 GitHub 보고서 규격을 단일 기준으로 사용 ([출력 계약](docs/outlook-report-contract.md))
- **AI 보고서 작성 규칙** — 보고서 출력 양식은 Report Studio의 세로형 편집기(A4 세로, `issue`/`outlook`/`weekly`, `econ-cockpit-report-draft` payload) 또는 가로형 편집기(`report-studio/public/bond-landscape-editor.html`)만 사용한다. 옛 독립 HTML 양식(Notion 이슈리포트·Weekly Strategy·분기세미나 양식, `seminar-editor-template`, `bond-landscape-design.html`), Word/docx ISSUE REPORT, PCE EVENT 덱, `cpi-estimation-engine` `us/reports/studio` HTML, 자체 레이아웃은 금지한다.

등록 지표는 `lib/indicators.ts`에 46개(한국 23 · 미국 23 — 이 중 미 유동성 12계열은 config 파생),
전부 포털 실응답으로 코드 검증됨(2026-08-02 기준). 목록은 [docs/PRD.md 6절](docs/PRD.md) 참조.

## 데이터 소스 (어댑터)

| 소스 | 기관 | 비고 |
|---|---|---|
| ECOS | 한국은행 | 기준금리·환율·GDP 등 |
| KOSIS | 통계청 | CPI 등 (키 base64 `=` 패딩 자동 보정) |
| KRX | 한국거래소 | 국고채 수익률·지수. 일별 확정치 영구 캐시(`<DATA_DIR>/krx`), 3y/10y 캐시 공유, 400영업일 단위 백필 |
| R-ONE | 한국부동산원 | 카탈로그 기반 범용 (통계표 738개) |
| DART | 금감원 | 공시검색 |
| FISIS | 금감원 | ⚠️ **미가동** — 어댑터는 구현(월 분할 호출·일 28/30회 안전한도·증분 적재 `<DATA_DIR>/fisis`)했으나 발급 키가 서버에서 `010 미등록 인증키`로 거부됨(2026-07-25 재확인). 등록 지표 없음, 정상 응답 파싱 경로 미검증 |
| FRED / BLS | 미 연준·노동통계국 | 미국 지표 + 발표 캘린더 |
| BEA | 미 경제분석국 | 자리표시자 (당분간 FRED 대체) |

KRX는 채권지수 서비스(`idx/bon_dd_trd`)가 미승인 상태지만 불필요 판단으로 추가 신청하지 않았다.

## 설계 원칙

- **원천기관 우선** — 중복 수록 지표는 작성기관 API, 재수록본은 fallback
- **지표 레지스트리 단일 소스** (`lib/indicators.ts`) — 하드코딩 금지, 지표·코드는 여기서만
- **검색 상한 단일 소스** (`lib/search-config.ts`) — 표당 항목·조합·모델 전달 건수의 상한을 전부 여기에 모은다. 상수마다 "무엇을 자르는지"를 주석으로 적는다.
  ECOS 검색가능 **608표 전수** 실측(2026-08-05): 착수 전에는 표의 **88.7%**에서 세부 항목이 잘렸고 전체 조합 1,056,975개 중 노출은 5,008개(**0.47%**)였다. 상한을 올린 뒤 69.1% / 11,234개(**1.06%**)다.
  **상한을 올리는 것으로는 해결되지 않는다** — 표당 상한 × 표 수가 산술 천장이다. 실질 해법은 아래 둘이다
- **항목명 색인** (`data/ecos-item-names.json`, `scripts/build-ecos-item-index.mjs`) — 표 이름에 없고 **항목 이름에만** 있는 계열에 닿는 경로. ECOS에서 국고채가 든 표의 이름은 "시장금리(일별)"이라, 색인이 없으면 "국고채 커브"는 ECOS 0건이 된다(실측). 런타임 생성은 ECOS 3분 300회 한도를 넘기므로 빌드 산출물로 커밋한다(608표, 약 780KB).
  갱신은 `.github/workflows/ecos-item-index.yml`(월 1회, **매월 1일 19:00 UTC = 2일 04:00 KST**)이 맡는다 — **`ECOS_API_KEY` 시크릿을 저장소에 등록해야 동작한다.** 미등록이면 워크플로만 실패하고 앱은 마지막 커밋본으로 계속 돈다.
  종전 `0 19 1-7 * 0`은 "1~7일 중 일요일"을 의도했으나 cron이 날짜·요일을 **OR**로 보므로 월 11회쯤 돌았다(2026-08-07 수정)
- **탈출구** (`list_table_items` · `list_kosis_table_items`) — 검색은 언제나 일부만 보여주므로, 통계표를 직접 열어 모든 항목에 도달하는 경로를 둔다. 잘린 표는 검색 응답의 `truncated`로 드러내 모델이 "더 있다"는 사실을 알게 한다
- **조회 능력과 검색 상한은 한 상수에서 파생** — KOSIS 분류 차수는 `KOSIS_OBJ_LEVELS` 하나가 정하고 어댑터·검색이 함께 쓴다. 두 곳에 따로 적었다가 검색만 8단으로 열려 **조회하면 100% 실패하는 결과가 상위에 노출**됐다(2026-08-05)
- **조용한 품질 저하를 드러낸다** — 항목명 색인이 빠지면 검색이 수정 전으로 회귀하는데 겉으로는 "결과가 좀 적네"로만 보인다. `/api/health`가 `available`과 색인 **기준일(`builtAt`)**을 돌려주고, `/api/search` 응답의 `errors`·`indexStatus`에도 같은 신호가 실린다
- **차트 조합 단일 소스** (`lib/chart-config.ts`) — 계열 수 상한·색 토큰·파선을 서버(계획 검증)와 클라이언트(선택 UI)가 공유. 종전에는 `MAX_SERIES`가 두 파일에 따로 박혀 한쪽만 올리면 다른 쪽이 막았다
- **어댑터 계층** (`lib/sources/*`) — 인증·포맷·날짜표기 차이 흡수, 공통 `SeriesPoint[]` 반환
- **키는 서버 전용** — `.env.local` 환경변수만, 클라이언트 미노출 ([.env.example](.env.example) 참고 — 공공데이터포털 키는 Decoding 사용)
- **개정치 정책** — 소급 수정되는 지표는 매번 원천에서 새로 조회(10분 캐시), 확정치(KRX)·저한도(FISIS)만 영구 적재
- **저장 루트 단일 소스** (`lib/data-dir.ts`) — 파일 캐시 위치는 `DATA_DIR` → (서버리스 감지 시) `/tmp/econ-cockpit-data` → `.data` 순으로 결정. 캐시 읽기/쓰기 실패는 요청을 깨뜨리지 않고 경고 후 진행(캐시 없이 동작)

### 배포 시 주의 (Vercel 등 서버리스)

프로젝트 디렉터리가 읽기전용이라 파일 캐시는 자동으로 `/tmp`로 폴백한다. `/tmp`는 인스턴스별·콜드스타트마다 초기화되므로:

- **KRX** — 재수집해도 값은 동일(정확성 영향 없음). 느려지고 속도제한(403) 위험만 증가
- **FISIS** — 일 30회 한도 카운터가 인스턴스 간 공유되지 않아 한도 추적이 느슨해짐(초과 가능). 쓰기 자체가 실패하면 프로세스 메모리 카운터로 폴백
- **DART corp_code** — 8MB대 카탈로그를 콜드스타트마다 재다운로드(첫 검색 지연). 다운로드 실패 시 만료 캐시로라도 응답

정확한 한도 관리·성능이 필요하면 `DATA_DIR`을 영속 볼륨으로 지정하거나 저장소를 외부 DB로 교체할 것.

## 접근 보호

공개 URL이므로 앱 전체에 접근 게이트를 둔다. Vercel 플랫폼 보호(프로덕션 Vercel Authentication, Advanced
Deployment Protection의 비밀번호 보호)는 **현재 요금제에서 사용 불가**여서(설정 API가 428 응답) 앱 레벨로 구현했다.

로그인은 **이름 선택 + 전화번호 뒤 4자리**다 — DAAI(`mp-scoring-app`)와 같은 개인 인증이다.
공용 비밀번호(`APP_PASSWORD`) 방식은 2026-09-07에 폐지했다(누가 들어왔는지 알 수 없고, 한 명에게 알려주면 회수가 안 된다).

- `proxy.ts` (Next 16에서 `middleware.ts`가 개명된 파일) — matcher 없이 **모든 요청**이 게이트를 통과하고, 예외 경로는 `lib/auth-config.ts`의 명명 상수로 판정한다
- 세션 쿠키 `report_studio_session` = `v2.<만료ms>.<base64url(id|역할|이름)>.<HMAC-SHA256>` — 전화번호도 뒤 4자리도 쿠키에 넣지 않는다. 유효기간 30일, httpOnly·secure·SameSite=Lax, 비교는 `timingSafeEqual`
- 서명이 유효해도 **명단에 없으면 거부**한다(`verifySessionToken`이 매 요청 명단을 재조회) — 명단에서 뺀 사람의 쿠키는 즉시 죽는다. 역할·이름도 쿠키가 아니라 명단이 정본이다
- **명단 단일 소스는 환경변수 `APP_ROSTER`** (`lib/roster.ts`). 엔트리를 `;`로 이은 한 줄. 역할 `A`=관리자 / `S`=팀원
  - `이름:역할:salt:해시` — 번호 등록됨 (로그인 가능)
  - `이름:역할` — **번호 미등록** (명단에는 보이되 로그인 불가). 이름을 먼저 등록해 두고 번호는 나중에 채우기 위한 형식이다
- **번호 미등록 항목으로 인증이 성공하는 경로는 없다.** 빈 입력·`0000`·타인의 뒤 4자리·폼을 건너뛴 `/api/login` 직접 호출 모두 401이고 세션 쿠키가 발급되지 않는다. 방어는 세 겹이다 — `verifyCredential`이 해시 비교 전에 `no_phone`으로 거부, `createSessionToken`이 토큰 발급 거부, `verifySessionToken`이 그 id의 쿠키 거부(위조 토큰·번호가 지워진 뒤 남은 쿠키까지)
  - `APP_ROSTER`를 손으로 고치다 salt·해시 중 한쪽만 남기거나 hex가 아니게 만들면 그 엔트리는 **통째로 버려진다** — "해시만 지운 명단"이 통과 경로가 되지 않게 하기 위해서다. 4필드인데 둘 다 빈 경우만 번호 미등록으로 읽는다
  - 이 불변조건은 `node scripts/roster-selftest.mjs`가 항목별로 시험한다(뒤 4자리 전수 10,000건 실호출 포함)
- **전화번호는 저장하지 않는다.** 뒤 4자리를 엔트리별 salt + `scrypt`로 해시해 보관한다. 이 저장소는 PUBLIC이므로 명단 값이 코드·문서에 들어가면 안 된다
- 클라이언트로는 `{id, name, hasPhone}`만 내려간다(`publicRoster`) — 전화번호·해시·salt는 어떤 경로로도 브라우저에 가지 않는다. `hasPhone`이 `false`면 드롭다운에 `(번호 미등록)`으로 표시되고, 고르면 4자리 입력칸이 잠기며 DAAI와 같은 안내가 뜬다(`{이름} 계정은 전화번호가 등록되지 않았습니다. 관리자에게 등록을 요청하세요.`)
- 로그인 실패는 이름이 틀렸는지 4자리가 틀렸는지 구분하지 않고, 항상 같은 지연(`FAIL_DELAY_MS` 700ms)을 거친다 — 뒤 4자리는 경우의 수 1만뿐이라 시간 비용만 올릴 수 있다
- 환경변수 `APP_ROSTER`(필수) / `APP_SECRET`(선택 — 미설정 시 `APP_ROSTER`에서 서명키 파생. 미설정이면 명단을 고칠 때마다 전원이 다시 로그인해야 한다)
- **프로덕션에서 `APP_ROSTER`가 없으면 전면 차단**(페이지는 안내 화면, API는 503). 로컬 개발에서만 미설정 시 무인증 통과
- 차단 시 페이지는 `/login?from=…`으로 리다이렉트(오픈 리다이렉트 방지 검증), API는 401 JSON
- `/admin/roster`·`/api/admin/*`는 **ADMIN 역할만** 통과한다(`proxy.ts`에서 1차, 라우트에서 `isAdminRequest()`로 2차)

### 명단 등록

이 앱에는 DB가 없다(보고서 초안도 브라우저 `localStorage`에만 있다). 그래서 명단은 환경변수에만 있고,
등록 화면은 저장 대신 **붙여넣을 `APP_ROSTER` 값**을 만들어 준다.

```bash
# 최초 관리자 1명 (닭과 달걀 — 명단이 비면 아무도 로그인할 수 없다)
# 전화번호는 인자가 아니라 프롬프트로 받는다. 셸 히스토리에 남지 않는다.
node scripts/roster.mjs add "홍길동" admin

# 이름만 여러 명 한 번에 — 전화번호를 받지 않는다(명단 먼저, 번호는 나중에).
# 이름 뒤 :admin 을 붙이면 관리자. 이미 있는 사람은 건너뛴다(등록된 번호를 덮어쓰지 않는다).
node scripts/roster.mjs names "가나다" "라마바" "사아자:admin"

node scripts/roster.mjs list        # 이름·역할·번호 등록 여부
node scripts/roster-selftest.mjs    # 번호 미등록으로 뚫리지 않는지 항목별 시험

# 기존 명단에 이어 붙이려면 APP_ROSTER를 환경에 둔 채로 실행한다.
# (미설정 상태로 돌리면 새로 추가되는 부분만 나오므로 경고가 뜬다.)
APP_ROSTER="$(cat)" node scripts/roster.mjs names "홍길동"
```

안내는 stderr로, **명단 값 한 줄만 stdout**으로 나온다 — `2>/dev/null | pbcopy` 로 바로 복사된다.
출력된 한 줄을 Vercel → Settings → Environment Variables의 `APP_ROSTER`에 넣고 재배포한다.
그 뒤로는 앱에 로그인해 **`/admin/roster`** 화면에서 추가·삭제하고, 생성된 값을 같은 자리에 덮어쓴다.
그 화면에서 전화번호는 **선택 입력**이다 — 비우고 추가하면 "미등록"으로 명단에만 오르고, 표의 그 줄에
번호를 넣으면 채워진다. 등록된 번호는 해시로만 남아 다시 볼 수 없으므로 "등록/미등록"만 표시된다.

## 실행

```bash
npm install
cp .env.example .env.local   # APP_ROSTER + 기관 키 입력
npm run dev
```

`.env.example`에는 두 가지 누락·구식 표기가 있으니 주의:

- **`OPENAI_API_KEY`(자연어 조회 필수)·`OPENAI_MODEL`(선택, 기본 `gpt-4o`)이 빠져 있다** — `.env.local`에 직접 추가할 것.
  검색 보조 LLM은 `OPENAI_SEARCH_MODEL`(**프로덕션 전용** 선택 변수)·`SEARCH_LLM=off`(끄기)·`NEXT_PUBLIC_SEARCH_LLM_TIMEOUT_MS`(선택, 기본 4000)·`SEARCH_LLM_CACHE_TTL_MS`(선택, 기본 30분)로 조절한다. 같은 `OPENAI_API_KEY`를 쓰며, 질의 1건당 최대 2회 호출(캐시 적중 시 0회). `/api/search?q=…&llm=off`로 한 요청만 끌 수도 있다(A/B 대조용).
  **개발·검증 경로에서는 검색 보조 모델이 `gpt-4o-mini`로 고정된다**(`lib/search-config.ts`) — 개발 루프에서 상위 모델이 조용히 반복 호출되는 것을 막는다. `NODE_ENV=production`에서만 `OPENAI_SEARCH_MODEL`이 먹는다
- **비용 계측** — `/api/chat` 요청이 끝날 때 `[usage] chat rounds=… calls=… elapsed=…ms <모델>(호출수) p=… c=… cached=…` 한 줄이 서버 로그에 남는다(`lib/llm-usage.ts`). 질의 원문·키는 남기지 않는다. 끄려면 `LLM_USAGE_LOG=off`. 같은 숫자가 `/api/chat` 응답의 `usage`에도 실려 배터리가 비용·라운드를 집계한다
- KRX·R-ONE·FISIS에 붙은 "미구현" 주석은 어댑터 구현 이전 시점 표기다. 현재 상태는 위 소스 표 기준

## 배포

Vercel 프로젝트 `econ-cockpit` — **Git 자동배포가 아니라 수동 배포**다.

```bash
vercel deploy --prod
```

`APP_ROSTER`·`OPENAI_API_KEY`·기관 키는 Vercel 환경변수(Production)에 등록되어 있어야 한다.

UI는 AI OS 민트 팔레트, 차트 시리즈 색은 색약 검증(validate_palette) 통과 팔레트(그린·블루·오렌지·슬레이트) 사용.
계열이 5개를 넘으면 색만으로는 구분이 어려워 5번째부터 파선(`SERIES_DASH`)을 함께 입힌다 — 색 확장분(`--series-5~10`)은 색약 검증을 다시 돌리지 않았으므로, 색 단독 구분에 의존하지 말 것.
색·파선 배열 길이는 `MAX_SERIES + MAX_DERIVED`(=10) 이상이어야 하며, `lib/chart-config.ts`가 모듈 로드 시 이를 대조해 어긋나면 throw한다(주석으로만 지키던 불변조건을 코드로 옮겼다).

### 로컬 dev 주의 — 한글 경로에서 Turbopack이 죽는다

이 저장소는 경로에 한글이 있다(`01_금융_리서치`). Next 16.2.11의 Turbopack이 청크 이름을
바이트 단위로 자르다가 한글 중간에서 패닉한다(`start byte index N is not a char boundary`).
`npm run dev`는 페이지는 뜨지만 **API 라우트 컴파일에서 500**이 난다.
**코드 문제가 아니라 경로 문제다** — ASCII 경로에서는 Turbopack dev·build 모두 정상이다.

우회 두 가지 (2026-08-05 확인):

```bash
# (a) ASCII 경로 복제본 — 권장. dev·build 모두 Turbopack 그대로 쓴다
rsync -a --exclude .git --exclude .next --exclude .vercel "$PWD/" /tmp/econ-verify/
cd /tmp/econ-verify && npm run dev -- -p 3500

# (b) webpack 폴백 — 저장소에서 바로 띄울 때
npx next dev --webpack -p 3500
```

### 검증 스크립트 — 기본은 무과금, 실호출은 `--live`에서만

`scripts/korean-query-battery.py`·`e2e-query-check.py`·`search-ab-check.py`·`index-missing-check.py`는
**플래그 없이 돌리면 네트워크를 한 번도 쓰지 않는다.** 저장된 응답 픽스처(`scripts/fixtures/`)를
호출 순서대로 재생할 뿐이다(공통 뼈대 `scripts/verify_common.py`). 서버도 필요 없고 대기 시간도 없다.

```bash
python3 scripts/search-ab-check.py            # 무과금 재생 — 실행 끝에 "실제 네트워크 호출 0건"을 찍는다
python3 scripts/korean-query-battery.py       # 〃
```

실제 서버·OpenAI를 부르는 것은 `--live`뿐이고, **그 실행이 통과해야** 픽스처가 갱신된다(썩지 않는 이유).
픽스처가 없거나 요청 순서가 어긋나면 조용히 통과시키지 않고 실패한다.

```bash
npx next dev --webpack -p 3500                                   # 위 (b) 방식
python3 scripts/e2e-query-check.py --live                        # 실호출·과금, 픽스처 갱신
python3 scripts/korean-query-battery.py --live --label after --out /tmp/after.json
OPENAI_MODEL=gpt-5 npx next dev --webpack -p 3500                # 모델 A/B는 서버 환경변수로
```

로컬에서 `APP_ROSTER`를 빈 값으로 띄우면 게이트가 열린다(`APP_ROSTER= npm run dev -- -p 3500`).

색인 부재 테스트만 별도 서버가 필요하다.

```bash
APP_ROSTER= ECOS_ITEM_INDEX_PATH=/tmp/econ-idx-test.json npx next dev --webpack -p 3501
APP_ROSTER= python3 scripts/index-missing-check.py --live --index-path /tmp/econ-idx-test.json
```

배터리는 실행마다 눈금 4개를 함께 낸다 — **정답률 / 라운드 평균·최대 / 질의당 비용 USD / 응답시간**
(`scripts/battery_metrics.py`, 요금표는 `scripts/verify-config.json`에 출처·확인일과 함께 있다).
라운드 수는 검색 결손의 대리지표이자 비용의 직접 원인이라 정답률과 함께 본다.
