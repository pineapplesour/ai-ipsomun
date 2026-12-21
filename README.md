# AI 입소문 점검표

동네 소아과 원장님이나 미용실 사장님이 매주 월요일 아침, 손님이 AI에게 "마포 소아과 추천해 줘"라고 물었을 때 AI 6곳이 우리 가게를 꼽는지, 뭐라고 소개하는지, 무엇을 읽고 답했는지 5분 안에 확인하는 웹 서비스입니다.

- 배포 주소: https://ai-ipsomun.pages.dev
- 자료 출처: [GenRank.com](https://www.genrank.com/ko-kr) 지역 지수 API (화면마다 측정 주와 "출처: GenRank.com"을 적습니다)

## 왜 만들었나

손님들이 가게를 고를 때 검색창 대신 AI에게 묻기 시작했습니다. 그런데 사장님이 이걸 확인하려면 지금은 ChatGPT, 네이버 AI 브리핑, 구글 AI 개요 같은 서비스를 하나씩 열어 직접 물어봐야 합니다. 그렇게 해도 매번 답이 다르고, 지난주와 비교할 방법이 없고, AI가 어떤 사이트를 보고 답했는지도 알기 어렵습니다.

이 서비스는 GenRank.com이 매주 AI 6곳에 같은 질문을 해서 모은 답을 가져와 다음을 한 화면에 보여 줍니다.

| 지금 사장님이 하는 일 | 이 서비스로 바뀌는 것 |
| --- | --- |
| AI 앱을 하나씩 열어 직접 물어봄 | AI 6곳의 이번 주 답을 한 번에 봄 |
| 우리 가게가 나왔는지만 겨우 확인 | 꼽아 준 AI와 빠뜨린 AI, AI가 우리 가게를 소개한 실제 문장 |
| 지난주와 비교 불가 | GenRank.com이 기록한 모든 주(측정이 쌓일수록 늘어남, 12월 20일 주 기준 9주) 동안 우리 가게를 꼽은 AI 수의 변화 |
| AI가 우리 가게 정보를 틀리게 말해도 모름 | AI마다 다르게 말한 전화번호·주소·요일별 시간을 짚어 줌 (예: 일요일 진료시간을 한 AI는 13시, 다른 AI는 14시까지라고 말함) |
| 무엇을 고쳐야 할지 모름 | 우리 가게를 빠뜨린 AI가 읽은 사이트(네이버 플레이스, 블로그, 업종 정보 사이트 등)와 그 페이지 링크로 "이번 주 할 일" |

## 쓰는 법

1. 첫 화면에서 지역(예: 마포)과 업종(예: 소아과)을 고릅니다. 예시 버튼으로 바로 볼 수도 있습니다.
2. AI마다 꼽은 가게, 여러 AI가 함께 꼽은 가게, AI가 읽은 사이트가 나옵니다.
3. "우리 가게를 골라 주세요"에서 가게를 누르면 우리 가게 점검표가 나옵니다. 목록에 없으면 "목록에 없어요"를 누릅니다.
4. 할 일을 체크하면 이 기기에 저장됩니다. "매주 월요일 알림 받기"로 캘린더에 넣거나 링크를 복사해 다음 주에 다시 엽니다.

로그인은 필요 없습니다.

## 쓰는 GenRank.com 자료

| API | 쓰는 곳 | 저장 시간 |
| --- | --- | --- |
| `GET /regions` | 고를 수 있는 지역과 업종(공개된 조합만) | 24시간 |
| `GET /categories` | 업종 이름과 묶음 | 24시간 |
| `GET /questions/{업종}--{지역}/results` | AI별 답변 원문, 꼽힌 가게와 순서, 인용 출처, 4주 언급 횟수 | 6시간 |
| `GET /questions/{업종}--{지역}/history` | 주별로 AI마다 가게를 꼽았는지(측정 시작부터 지금까지 주별 변화, 상위 10곳) | 6시간 |
| `GET /questions/{업종}--{지역}/history?entity=` | 우리 가게를 골랐을 때 그 가게의 주별 기록 | 6시간 |

엮는 방법(`functions/_lib/insight.js`)

- **AI 서비스별 차이**: 답마다 꼽힌 가게를 모아 "AI 몇 곳이 함께 꼽았나"와 AI 사이 겹침 정도를 셉니다.
- **지역**: 지역 지수의 질문(예: `services-health-pediatrics--seoul-mapo`)만 씁니다.
- **출처**: 답에 달린 인용 주소를 네이버 플레이스, 블로그, 업종 정보 사이트처럼 사장님이 손댈 수 있는 단위(`functions/_lib/sources.js`)로 묶고, 우리 가게를 빠뜨린 AI가 읽은 곳부터 할 일로 보여 줍니다.
- **순위 변화**: 기록 API로 지난주 대비 새로 꼽힌 가게, 빠진 가게, 꼽은 AI 수가 늘거나 준 가게를 표시합니다. 지금 측정하지 않는 AI의 옛 기록은 비교에서 뺍니다.
- **소개 문장**: 답변 원문에서 그 가게 이름이 나온 표의 줄, 제목 아래 문단, 문장을 찾아 그대로 인용합니다(`functions/_lib/quotes.js`). "메세나연세소아과" 속의 "연세소아과"처럼 더 긴 이름 속에 든 이름은 같은 가게로 보지 않습니다.
- **엇갈린 영업 정보**: 소개 문단에서 전화번호, 도로명 주소, 요일별 시간·휴무를 뽑아 AI끼리 다르게 말한 항목을 찾습니다(`functions/_lib/facts.js`). 엇갈림이 있으면 어느 AI가 어떤 값을 말했는지와 우리 가게를 다룬 페이지를 "이번 주 할 일" 맨 위에 둡니다(`functions/_lib/me.js`). 값마다 AI가 실제로 쓴 문장을 함께 보여 줘 사장님이 바로 대조할 수 있습니다. 실제 응답 4개 조합으로 두 주(2026년 12월 13일, 20일)에 뽑은 값 124개를 근거 문장과 하나씩 대조해 모두 맞았습니다. 판정은 "그 가게가 연다고 단정한 문장만 맞음"으로 엄격하게 했습니다. 이 기준을 세우기 전 판은 "토요일 오전에 진료받을 곳을 찾는다면" 같은 조건문 14개를 '연다'로 읽고 있었고, 첫 주 자료로 고친 규칙을 다음 주 새 자료에 돌렸을 때도 54개 중 8개가 틀렸습니다(가짜 주소, "확인 필요"를 연다로 읽음). 둘 다 고쳤고, 매주 새 측정분으로 다시 점검합니다. 값 목록과 고친 내용은 [docs/fact-audit.md](docs/fact-audit.md)에 있습니다.
- **특징 말**: 다른 가게 소개에는 자주 나왔는데 우리 가게 소개에는 없는 말(일요일, 주차, 야간 등)을 세고, 근거 문장을 함께 보여 줍니다(`functions/_lib/traits.js`).
- **소개 글에 채울 칸**: 엇갈린 영업 정보, AI 답에 빠진 영업시간·전화, 특징 말을 사장님이 사실대로 채울 빈칸 목록으로 만들어 복사할 수 있게 합니다. 값을 지어내 채우지 않고 빈칸으로만 둡니다.
- **목록에 없는 가게**: 가게 이름을 적으면 그 주 AI 답 원문 전체와, AI가 답하기 전에 읽은 페이지 제목에서 찾습니다. 제목에 이름이 든 페이지가 있으면 "AI가 읽었지만 꼽지 않은 우리 가게 페이지"로 보여 줍니다. 이름을 이 기기에 기억해 다음 주에도 자동으로 다시 찾습니다. 체크한 할 일과 그 주 AI 수는 "내 점검 기록"으로 이 기기에 쌓입니다.
- 예약 앱·정보 사이트(똑닥, 클레 등)가 답에 나오면 가게 목록과 경쟁 가게에서 따로 두고, 영업 정보도 비교하지 않습니다(그 문단의 시간은 다른 병원 이야기라서).

AI가 꼽은 횟수는 가게의 실력이나 매출 순위가 아니므로 화면에도 그렇게 적었습니다.

## 구조

```
public/            정적 화면 (HTML, CSS, ES 모듈)
  js/app.js        주소(?r=지역&c=업종&me=가게)와 화면 전환, 서버 호출
  js/home.js       지역·업종 고르기
  js/market.js     결과 화면(우리 가게 고르기, 동네 전체 결과는 접어 둠)
  js/mycheck.js    우리 가게 점검표: 위에는 꼽은 AI·지난주 변화·할 일 3개, 나머지는 접힌 묶음
  js/myfacts.js    AI가 말한 우리 가게 정보(근거 문장), 소개 글에 채울 칸, 특징 말
  js/mylog.js      이 기기에 남기는 할 일 체크·주별 점검 기록, 주별 막대
  js/ui.js         HTML 이스케이프, 날짜, 토스트
  js/ics.js        매주 월요일 캘린더 알림 파일
functions/         Cloudflare Pages Functions (서버)
  api/catalog.js   GET /api/catalog
  api/market.js    GET /api/market?region=&leaf=&me=
  _lib/genrank.js  GenRank.com 호출, KV 저장, 실패하면 저장본으로 응답
  _lib/data.js     지역·업종 목록 불러오기(두 라우트가 함께 씀)
  _lib/insight.js  응답 → 점검표 계산 (외부 호출 없는 순수 함수)
  _lib/me.js       우리 가게 기준 점검(빠뜨린 AI, 경쟁 가게, 할 일), 목록에 없는 가게 찾기
  _lib/quotes.js   답변 원문에서 가게 소개 문장 찾기
  _lib/facts.js    소개 문장에서 전화·주소·요일별 시간 뽑기, AI끼리 엇갈림 찾기
  _lib/traits.js   소개 문장의 특징 말 세기
  _lib/sources.js  인용 사이트 → 길목 종류와 할 일 문장
  _lib/catalog.js  지역·업종 목록 만들기, 업종 사전으로 줄여 보내기
  _lib/http.js     JSON 응답 도우미
test/              node:test 단위 테스트 (지어낸 시험 자료 사용)
e2e/smoke.py       Playwright 화면 점검(데스크톱, 휴대폰)
scripts/local-server.mjs  로컬 실행 서버
scripts/fact-audit.mjs    뽑은 영업 정보를 근거 문장과 함께 출력(정확도 점검용)
docs/fact-audit.md        영업 정보 뽑기 점검 결과
```

- API 키는 서버의 비밀값(`GENRANK_API_KEY`)으로만 읽습니다. 저장소와 브라우저에는 키가 없습니다. GenRank.com API는 브라우저에서 직접 부를 수 없게 되어 있어 서버가 대신 부릅니다.
- 호출 한도를 지키기 위해 응답을 Cloudflare KV에 저장해 두고(지역·업종 목록 24시간, 질문 결과 6시간) 그동안 다시 부르지 않습니다. 지수가 일주일에 한 번 바뀌므로 충분합니다. 서버는 목록에 있는 지역·업종 조합만 GenRank.com에 묻습니다. 결과 화면 하나에 GenRank.com 호출은 많아야 3번(결과, 기록, 우리 가게 기록)이고, 저장해 둔 동안은 0번입니다.
- 지역·업종 목록(지역 75개, 지역별 업종 3,327개)은 업종 이름을 지역마다 되풀이하지 않게 업종 사전을 한 번만 싣고 지역에는 업종 번호만 둡니다. 첫 방문 때 받는 목록이 357KB에서 32KB(gzip 약 6KB)로 줄었습니다.
- GenRank.com이 늦거나 한도에 걸리면 저장해 둔 응답을 보여 주고 화면에 "저장해 둔 결과"라고 알립니다. 저장본도 없으면 다시 불러오기 버튼과 함께 이유를 보여 줍니다.

## 내려받아 실행하기

Node.js 20 이상이 필요합니다.

```bash
git clone https://github.com/pineapplesour/ai-ipsomun.git
cd ai-ipsomun
cp .dev.vars.example .dev.vars   # GENRANK_API_KEY 에 https://www.genrank.com/api-key 에서 받은 키를 넣기
npm start                        # http://localhost:8788
npm test                         # 단위 테스트 (키 없이 돌아감)
```

`npm start`는 설치할 것이 없는 작은 Node 서버로 `public/`과 `functions/`를 그대로 띄웁니다. Cloudflare 환경 그대로 띄우려면 `npx wrangler pages dev`를 씁니다.

Cloudflare Pages에 배포:

```bash
npx wrangler kv namespace create ai-ipsomun-cache   # 나온 id를 wrangler.toml 에 넣기
npx wrangler pages project create ai-ipsomun --production-branch main
npx wrangler pages secret put GENRANK_API_KEY --project-name ai-ipsomun
npm run deploy
```

## 만든 사람과 도구

- 박형빈 (연세대학교)
- AI 코딩 도구: Claude Code(Anthropic Claude)로 코드 초안, 테스트, 화면 점검 스크립트를 함께 작성했고, 자료 해석 규칙과 문구는 실제 GenRank.com 응답을 보며 직접 정하고 고쳤습니다.
- 글꼴: [Pretendard](https://github.com/orioncactus/pretendard) (SIL OFL 1.1)
- 데이터: GenRank.com API, [이용약관 3조](https://www.genrank.com/terms#data-license)에 따라 출처를 밝혀 씁니다. 지수 전체를 다시 배포하지 않고, 사용자가 고른 지역·업종의 결과만 그때그때 보여 줍니다.

## 라이선스

MIT
