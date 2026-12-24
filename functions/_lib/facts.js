// AI 답에서 가게의 영업 정보(전화, 주소, 요일별 시간)를 뽑아 AI끼리 다르게 말한 곳을 찾는다.
// 정해 둔 모양(전화번호, "○○로 12", "토 09:00~13:00", "일요일 휴진")만 읽는다.

const DAYS = [
  ["평일", /평일|월\s?~\s?[금토]|주중/],
  ["월요일", /월요일|(?:^|[\s,(·])월(?=\s?\d{1,2}:\d{2})/],
  ["화요일", /화요일|(?:^|[\s,(·])화(?=\s?\d{1,2}:\d{2})/],
  ["수요일", /수요일|(?:^|[\s,(·])수(?=\s?\d{1,2}:\d{2})/],
  ["목요일", /목요일|(?:^|[\s,(·])목(?=\s?\d{1,2}:\d{2})/],
  ["금요일", /금요일|(?:^|[\s,(·])금(?=\s?\d{1,2}:\d{2})/],
  ["토요일", /토요일|월\s?~\s?토|(?:^|[\s,(·])토(?=\s?\d)/],
  ["일요일", /일요일|(?:^|[\s,(·])일(?=\s?\d)/],
  ["공휴일", /공휴일/],
  ["매일", /매일|연중무휴|365일|월\s?~\s?일/],
];
// 요일 없이 "영업시간이 11:00 ~ 01:00"처럼 말한 시간
const NO_DAY = "영업시간";
const HOURS_WORD = /(?:영업|운영|진료)\s?시간|운영(?:합|한|하|해)|영업(?:합|한|하|해)|엽니다|문을 엽/;
const WEEK = "월화수목금토일";
// "주말"은 토요일과 일요일 둘 다로 센다
const WEEKEND = /주말/;
const RANGE = /(\d{1,2})(?::(\d{2}))?\s?시?\s?(?:부터\s?)?[~\-–]\s?(\d{1,2})(?::(\d{2}))?/;
// "오전 9시부터 오후 6시까지", "오후 1시 30분까지", "밤 10시까지" 같은 말로 쓴 시간
const KTIME = "(오전|오후|아침|낮|저녁|밤|새벽)?\\s?(\\d{1,2})\\s?시(?:\\s?(\\d{1,2})\\s?분|\\s?(반))?";
const KRANGE = new RegExp(`${KTIME}\\s?(?:부터|~|-)\\s?${KTIME}`);
const KUNTIL = new RegExp(`${KTIME}\\s?까지`);
// "18:30까지"처럼 시계 모양으로 쓴 끝 시각
// "09:00부터 22:00까지"처럼 시계 모양 시각을 '부터'로 이은 범위
const CRANGE = /(\d{1,2}):(\d{2})\s?부터\s?(\d{1,2}):(\d{2})/;
const CUNTIL = /(?<![\d:~\-–])(\d{1,2}):(\d{2})\s?까지/;
// "주말 진료 정보 확인 필요"처럼 연다고 말한 게 아닌 문장
const UNSURE = /확인\s?(?:이\s?)?필요|확인해\s?(?:보|주)|여부|불확실|알\s?수\s?없/;
// "토요일 오전에 진료받을 곳을 찾는다면", "주말 진료를 염두에 둘 때", "평일 진료 시"처럼
// 조건·가정·추천으로 말한 문장은 그 가게가 연다고 단정한 게 아니라서 '문 엶'으로 읽지 않는다(시간 값은 그대로 읽는다)
const IFSAY = /찾는다면|찾으면|찾을\s?때|둘\s?때|두고\s?있다면|(?:진료|영업|운영|방문)\s?시(?![간각])|원하면|원한다면|원할\s?때|필요하면|필요할\s?때|필요한\s?경우|가야\s?한다면|급할\s?때|(?:이)?라면(?=\s|$)|싶다면|경우에는?|후보/;
const START = /(\d{1,2}):(\d{2})\s?(?:시작|오픈)/;
// "오후 1시 ~ 2시가 휴게시간", "점심 13:00~14:00", "1시 30분부터 2시 30분까지 쉬는 시간"은 영업시간이 아니다
const BREAK_AFTER = /^\s?(?:[이가에은는]|까지)?\s?(?:휴게|쉬는\s?시간|점심|브레이크|쉬어요|쉽니다|쉼)/;
const BREAK_BEFORE = /(?:휴게\s?시간|점심(?:\s?시간)?|브레이크\s?타임|쉬는\s?시간)\s?(?:은|는|이|:)?\s?$/;
// "12월 25일 금요일도 휴무", "12월 24일 목요일은 오후 1시까지"는 그날 하루 이야기라 매주 요일 정보로 읽지 않는다
const DATED = /\d{1,2}\s?월\s?\d{1,2}\s?일\s?\(?[월화수목금토일](?:요일)?/;
// "단독 이비인후과 의원은 일요일 휴무인 경우가 많아"처럼 가게 하나가 아니라 일반론으로 말한 문장
const GENERIC = /경우가\s?(?:많|있|대부분|흔)|대부분의?\s|일반적으로|보통\s(?:은|의)?/;
// "서울시 '우리아이 안심의원'으로 평일 밤 9시까지 운영"처럼 제도·사업 이름에 묶어 말한 시간은
// 그 제도가 정한 기준이라 가게의 영업 종료 시각으로 읽지 않는다(실제 진료가 더 늦게까지일 수 있다)
const PROGRAM = /[‘'"“「][^’'"”」]{2,20}[’'"”」]\s?(?:으로|로)(?=\s)|(?:으로|로)\s?(?:지정|선정)(?:되|돼|된)/;
const CLOSED = /휴진(?!\s?없)|휴무(?!\s?없)|쉽니다|쉬어요|문을 닫/;
const OPEN = /진료|영업|운영|문을 열/;

const hhmm = (h, m) => `${String(h).padStart(2, "0")}:${m || "00"}`;
function k24(ampm, h, min, half) {
  let hour = Number(h);
  if (/오후|저녁|밤/.test(ampm || "") && hour < 12) hour += 12;
  if (/낮/.test(ampm || "") && hour < 6) hour += 12;
  return hhmm(hour, half ? "30" : min ? String(min).padStart(2, "0") : "00");
}
// 문장 조각에서 첫 시간 표현을 찾는다 → { value, end } (end: 시간 표현이 끝난 자리)
function timeOf(raw) {
  // "자정"은 24시, "정오"는 12시로 읽는다(글자 수가 같아 자리값이 바뀌지 않는다)
  const clause = raw.replace(/자정/g, "24시").replace(/정오/g, "12시");
  const found = [];
  const r = clause.match(RANGE);
  if (r && Number(r[1]) <= 24 && Number(r[3]) <= 24) {
    // "평일 오후 6~11시"처럼 범위 앞에 오전·오후가 붙으면 두 시각 모두에 적용한다(시계 모양 "18:00~23:00"은 그대로)
    const ampm = r[2] || r[4] ? null : clause.slice(Math.max(0, r.index - 4), r.index).match(/(오전|오후|아침|낮|저녁|밤|새벽)\s?$/)?.[1];
    let value = `${hhmm(r[1], r[2])}~${hhmm(r[3], r[4])}`;
    if (ampm) {
      const from = k24(ampm, r[1]);
      let to = k24(ampm, r[3]);
      if (to < from && Number(r[3]) < 12) to = k24("오후", r[3]);
      value = `${from}~${to}`;
    }
    found.push({ value, at: r.index, end: r.index + r[0].length });
  }
  const k = clause.match(KRANGE);
  if (k) {
    const from = k24(k[1], k[2], k[3], k[4]);
    let to = k24(k[5], k[6], k[7], k[8]);
    // "오후 2시부터 9시"처럼 뒤에 오전·오후가 없고 시작보다 이르면 오후로 본다
    if (!k[5] && to < from && Number(k[6]) < 12) to = k24("오후", k[6], k[7], k[8]);
    found.push({ value: `${from}~${to}`, at: k.index, end: k.index + k[0].length });
  }
  const u = clause.match(KUNTIL);
  if (u && !found.some((f) => f.at <= u.index && u.index < f.end)) found.push({ value: `~${k24(u[1], u[2], u[3], u[4])}`, at: u.index, end: u.index + u[0].length });
  const cr = clause.match(CRANGE);
  if (cr && !found.some((f) => f.at <= cr.index && cr.index < f.end)) found.push({ value: `${hhmm(cr[1], cr[2])}~${hhmm(cr[3], cr[4])}`, at: cr.index, end: cr.index + cr[0].length });
  const c = clause.match(CUNTIL);
  if (c && !found.some((f) => f.at <= c.index && c.index < f.end)) found.push({ value: `~${hhmm(c[1], c[2])}`, at: c.index, end: c.index + c[0].length });
  found.sort((x, y) => x.at - y.at);
  return found[0] || null; // { value, at, end }
}

function daysIn(text) {
  const days = DAYS.filter(([, re]) => re.test(text)).map(([d]) => d);
  if (WEEKEND.test(text)) for (const d of ["토요일", "일요일"]) if (!days.includes(d)) days.push(d);
  return days;
}

// "월·수요일은 저녁 9시까지 진료하고 일요일에도 진료합니다"처럼 한 조각에 요일이 여럿이면
// 시간 앞에 나온 요일에만 그 시간을 붙이고, 뒤에 나온 요일은 남은 말로 다시 읽는다
function readClause(clause, out) {
  if (DATED.test(clause) || GENERIC.test(clause) || PROGRAM.test(clause)) return;
  let t = timeOf(clause);
  // 휴게시간은 건너뛰고 그 뒤 말을 다시 읽는다
  while (t && (BREAK_AFTER.test(clause.slice(t.end)) || BREAK_BEFORE.test(clause.slice(Math.max(0, t.at - 12), t.at)))) {
    const rest = clause.slice(t.end);
    const n = timeOf(rest);
    if (!n) return;
    clause = rest;
    t = n;
  }
  if (t) {
    const before = daysIn(clause.slice(0, t.end));
    if (!before.length && !daysIn(clause).length && HOURS_WORD.test(clause) && /\d:\d{2}|시/.test(t.value) && t.value.includes("~") && !t.value.startsWith("~")) {
      out.push({ key: NO_DAY, value: t.value });
      return;
    }
    for (const d of before) out.push({ key: d, value: t.value });
    const rest = clause.slice(t.end);
    // "토·일 10:00~19:30(일요일 10:30 시작)": 뒤에 붙은 요일의 시작 시각만 바꾼다
    const start = rest.match(START);
    const later = daysIn(rest);
    if (start && later.length && t.value.includes("~") && !timeOf(rest)) {
      const value = `${hhmm(start[1], start[2])}~${t.value.split("~")[1]}`;
      for (const d of later) {
        const i = out.findIndex((f) => f.key === d && f.value === t.value);
        if (i >= 0) out.splice(i, 1);
        out.push({ key: d, value });
      }
      return;
    }
    if (later.length) readClause(rest, out);
    return;
  }
  // "밤이나 주말에 아플 때"처럼 '~에 ~때' 조건 구절 속 요일은 연다는 말이 아니라서 빼고 읽는다
  const said = clause.replace(/[가-힣]+에\s?(?:[가-힣]+\s?){0,3}?때(?=\s|$)/g, " ");
  const days = daysIn(said);
  if (!days.length || UNSURE.test(clause)) return;
  if (IFSAY.test(clause) && !CLOSED.test(clause) && !/연중무휴|365일/.test(clause)) return;
  let value = null;
  if (/연중무휴|365일/.test(clause)) value = "문 엶";
  else if (CLOSED.test(clause)) value = "쉼";
  else if (OPEN.test(clause)) value = "문 엶";
  if (value) for (const d of days) out.push({ key: d, value });
}

// 시간 이야기가 한마디라도 있나. 값을 뽑는 규칙보다 일부러 넓게 본다:
// "24시간 응급진료", "야간 진료", 요일 없는 "09:00~18:30"은 비교할 값으로는 못 쓰지만 '영업시간을 말하지 않았다'고 할 수도 없다.
const HOURS_HINT = /24시|\d{1,2}:\d{2}|\d{1,2}\s?시(?![가-힣]*술)|[월화수목금토일]요일|평일|주말|공휴일|야간|심야|새벽|연중무휴|365일|휴무|휴진|(?:영업|운영|진료)\s?시간/;
export function mentionsHours(text) {
  return HOURS_HINT.test(String(text || ""));
}

// withSrc: 값마다 찾은 자리의 원문 조각(src)도 함께 돌려준다
export function factsOf(text, { withSrc = false } = {}) {
  const out = [];
  if (!text) return out;
  // 전화번호는 "02.704.7575", "02 704 7575"도 같은 모양(02-704-7575)으로 맞춰 비교한다
  for (const m of text.matchAll(/(?<!\d)(0\d{1,2})[-.\s](\d{3,4})[-.\s](\d{4})(?!\d)/g)) out.push({ key: "전화", value: `${m[1]}-${m[2]}-${m[3]}`, src: around(text, m.index, m[0].length) });
  // 도로명 + 건물번호. "예약으로 24시간"처럼 조사 "으로"로 끝나는 말과 뒤에 시간·단위가 붙은 숫자는 주소가 아니다.
  for (const m of text.matchAll(/([가-힣]+\d*(?<!으)(?:대로|로|길))\s?(\d+(?:번길\s?\d+)?(?:-\d+)?)(?!\d|:|\s?(?:시|분|개|곳|명|년|월|일|위|층|번째|%|km|m\b|대|살|세|회|건|원|만|천))/g)) {
    // "해양로195번길 180"처럼 번길 주소는 도로명에 번길을 붙여 쓴다
    const [road, num] = [m[1], m[2].replace(/\s+/g, "")];
    // "대체로 09", "주로 3" 같은 부사는 도로명이 아니다
    if (/^(?:대체|주|새|바|따|별도|실제|정기적으|추가|무료|우선|최대|최소|기본)로$/.test(road)) continue;
    const value = /번길/.test(num) ? num.replace(/^(\d+번길)(\d.*)$/, `${road}$1 $2`) : `${road} ${num}`;
    out.push({ key: "주소", value, src: around(text, m.index, m[0].length) });
  }
  // "토·일 10:00", "월·수요일"처럼 가운뎃점으로 묶은 요일은 가운뎃점에서 끊기지 않게 "토요일 일 10:00"으로 편다
  // "수~일 10:00"처럼 월요일로 시작하지 않는 요일 범위도 요일 하나하나로 편다(월~금, 월~토, 월~일은 DAYS가 읽는다)
  const joined = text
    // "평일(수·일 변동 확인 필요)"처럼 괄호 속 '확인 필요' 말은 요일 정보로 읽지 않는다
    .replace(/\([^)]*(?:확인|변동|문의)[^)]*\)/g, "")
    // "토·일·공휴일 오전 9시~오후 6시": 공휴일 앞 요일 한 글자도 요일로 읽게 "일요일 공휴일"로 편다
    .replace(/(?<![가-힣])([월화수목금토일])·(?=공휴일)/g, "$1요일\u200b ")
    // "월요일부터 목요일까지"는 "월~목"으로 줄여 아래 요일 범위 규칙으로 읽는다
    .replace(/(?<![가-힣])([월화수목금토일])요일\s?부터\s?([월화수목금토일])요일\s?까지/g, "$1~$2")
    // "월~목", "월~수"처럼 금요일 앞에서 끝나는 월요일 시작 범위는 요일 하나하나로 편다(월~금·월~토·월~일은 DAYS가 읽는다)
    .replace(/(?<![가-힣])월(?:요일)?\s?~\s?([화수목])(?:요일)?(?=[\s\d(은는에도]|$)/g, (all, b) => WEEK.slice(0, WEEK.indexOf(b) + 1).split("").map((d) => `${d}요일\u200b `).join(""))
    .replace(/(?<![가-힣])([화수목금토])(?:요일)?\s?~\s?([수목금토일])(?:요일)?(?=[\s\d(]|$)/g, (all, a, b) => {
      const [i, j] = [WEEK.indexOf(a), WEEK.indexOf(b)];
      return j > i ? WEEK.slice(i, j + 1).split("").map((d) => `${d}요일\u200b `).join("") : all;
    })
    .replace(/(?<![가-힣])([월화수목금토일])(?:요일)?(?:·|\/|,\s?)(?=[월화수목금토일](?:요일)?(?:[은는에도과및,·/\s\d(~)\u200b]|$))/g, "$1요일\u200b ");
  for (const clause of joined.split(/[,.;·]|\s및\s/)) {
    const before = out.length;
    readClause(clause, out);
    // 근거로 보여 줄 때는 편 요일을 원문의 가운뎃점으로 되돌린다
    for (let i = before; i < out.length; i++) out[i].src = unjoin(clause);
  }

  // 같은 답 안의 중복 제거
  const seen = new Set();
  return out
    .filter((f) => {
      const k = `${f.key}|${f.value}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((f) => (withSrc ? f : { key: f.key, value: f.value }));
}

// 근거로 보여 줄 때는 편 요일을 원문에 가까운 모양(토·일, 수~일)으로 되돌린다
function unjoin(clause) {
  return clause
    .replace(/((?:[월화수목금토일]요일\u200b )+)([월화수목금토일])(?:요일\u200b ?|(요일))?/g, (all, head, last, suffix, at, str) => {
      const ds = [...(head.match(/[월화수목금토일](?=요일)/g) || []), last];
      const run = ds.length > 2 && ds.every((d, k) => k === 0 || WEEK.indexOf(d) === WEEK.indexOf(ds[k - 1]) + 1);
      // "토·일·공휴일"처럼 바로 뒤에 말이 붙으면 가운뎃점을 되살린다
      const glue = !suffix && /[가-힣]/.test(str[at + all.length] || "") ? "·" : "";
      return `${run ? `${ds[0]}~${last}` : ds.join("·")}${suffix || ""}${glue}`;
    })
    .replace(/\s{2,}/g, " ")
    .trim();
}

// 값을 찾은 자리 앞뒤 문장 조각(근거로 화면에 보여 준다)
function around(text, at, len) {
  const from = Math.max(0, at - 30);
  const to = Math.min(text.length, at + len + 20);
  return `${from > 0 ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}`;
}

function clash(a, b) {
  if (a === b) return false;
  // "문 엶"은 시간과 함께 있어도 어긋나지 않는다. "쉼"과 시간·문 엶은 어긋난다.
  if (a === "문 엶") return b === "쉼";
  if (b === "문 엶") return a === "쉼";
  // "~13:00"(끝 시각만)은 끝 시각이 다를 때만 어긋난다
  if (a.startsWith("~") && b.includes("~")) return b.split("~")[1] !== a.slice(1);
  if (b.startsWith("~") && a.includes("~")) return a.split("~")[1] !== b.slice(1);
  return true;
}

// quotes: [{model, text}] → [{key, values:[{value, models}], conflict}]
export function compareFacts(quotes) {
  const byKey = new Map();
  for (const q of quotes) {
    for (const f of factsOf(q.text, { withSrc: true })) {
      if (!byKey.has(f.key)) byKey.set(f.key, new Map());
      const vals = byKey.get(f.key);
      if (!vals.has(f.value)) vals.set(f.value, new Map());
      const ms = vals.get(f.value);
      if (!ms.has(q.model)) ms.set(q.model, f.src || "");
    }
  }
  const order = ["전화", "주소", ...DAYS.map(([d]) => d), NO_DAY];
  return [...byKey.entries()]
    .map(([key, vals]) => {
      // 한 AI가 시간까지 말했다면 그 AI의 "문 엶"은 따로 세지 않는다
      const timed = new Set([...vals.entries()].filter(([v]) => v.includes("~")).flatMap(([, ms]) => [...ms.keys()]));
      const values = [...vals.entries()]
        .map(([value, ms]) => {
          const models = [...ms.keys()].filter((m) => value !== "문 엶" || !timed.has(m));
          // proof: AI마다 이 값을 읽어 낸 원문 조각
          return { value, models, proof: models.map((m) => ({ model: m, text: ms.get(m) })).filter((p) => p.text) };
        })
        .filter((v) => v.models.length);
      // 엇갈림은 서로 다른 AI 사이에서만 본다
      const conflict = values.some((a, i) =>
        values.some((b, j) => j > i && clash(a.value, b.value) && (a.models.some((m) => !b.models.includes(m)) || b.models.some((m) => !a.models.includes(m)))),
      );
      return { key, values, conflict };
    })
    .sort((a, b) => Number(b.conflict) - Number(a.conflict) || order.indexOf(a.key) - order.indexOf(b.key));
}
