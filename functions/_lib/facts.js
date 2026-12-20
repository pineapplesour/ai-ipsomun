// AI 답에서 가게의 영업 정보(전화, 주소, 요일별 시간)를 뽑아 AI끼리 다르게 말한 곳을 찾는다.
// 정해 둔 모양(전화번호, "○○로 12", "토 09:00~13:00", "일요일 휴진")만 읽는다.

const DAYS = [
  ["평일", /평일|월\s?~\s?금|주중/],
  ["월요일", /월요일/],
  ["화요일", /화요일/],
  ["수요일", /수요일/],
  ["목요일", /목요일/],
  ["금요일", /금요일/],
  ["토요일", /토요일|(?:^|[\s,(·])토(?=\s?\d)/],
  ["일요일", /일요일|(?:^|[\s,(·])일(?=\s?\d)/],
  ["공휴일", /공휴일/],
  ["매일", /매일|연중무휴|365일/],
];
// "주말"은 토요일과 일요일 둘 다로 센다
const WEEKEND = /주말/;
const RANGE = /(\d{1,2})(?::(\d{2}))?\s?시?\s?(?:부터\s?)?[~\-–]\s?(\d{1,2})(?::(\d{2}))?/;
// "오전 9시부터 오후 6시까지", "오후 1시 30분까지", "밤 10시까지" 같은 말로 쓴 시간
const KTIME = "(오전|오후|아침|낮|저녁|밤|새벽)?\\s?(\\d{1,2})\\s?시(?:\\s?(\\d{1,2})\\s?분|\\s?(반))?";
const KRANGE = new RegExp(`${KTIME}\\s?(?:부터|~|-)\\s?${KTIME}`);
const KUNTIL = new RegExp(`${KTIME}\\s?까지`);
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
function timeOf(clause) {
  const found = [];
  const r = clause.match(RANGE);
  if (r && Number(r[1]) <= 24 && Number(r[3]) <= 24) found.push({ value: `${hhmm(r[1], r[2])}~${hhmm(r[3], r[4])}`, at: r.index, end: r.index + r[0].length });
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
  found.sort((x, y) => x.at - y.at);
  return found[0] || null;
}

function daysIn(text) {
  const days = DAYS.filter(([, re]) => re.test(text)).map(([d]) => d);
  if (WEEKEND.test(text)) for (const d of ["토요일", "일요일"]) if (!days.includes(d)) days.push(d);
  return days;
}

// "월·수요일은 저녁 9시까지 진료하고 일요일에도 진료합니다"처럼 한 조각에 요일이 여럿이면
// 시간 앞에 나온 요일에만 그 시간을 붙이고, 뒤에 나온 요일은 남은 말로 다시 읽는다
function readClause(clause, out) {
  const t = timeOf(clause);
  if (t) {
    for (const d of daysIn(clause.slice(0, t.end))) out.push({ key: d, value: t.value });
    const rest = clause.slice(t.end);
    if (daysIn(rest).length) readClause(rest, out);
    return;
  }
  const days = daysIn(clause);
  if (!days.length) return;
  let value = null;
  if (/연중무휴|365일/.test(clause)) value = "문 엶";
  else if (CLOSED.test(clause)) value = "쉼";
  else if (OPEN.test(clause)) value = "문 엶";
  if (value) for (const d of days) out.push({ key: d, value });
}

export function factsOf(text) {
  const out = [];
  if (!text) return out;
  // 전화번호는 "02.704.7575", "02 704 7575"도 같은 모양(02-704-7575)으로 맞춰 비교한다
  for (const m of text.matchAll(/(?<!\d)(0\d{1,2})[-.\s](\d{3,4})[-.\s](\d{4})(?!\d)/g)) out.push({ key: "전화", value: `${m[1]}-${m[2]}-${m[3]}` });
  for (const m of text.matchAll(/([가-힣]+(?:대로|로|길))\s?(\d+(?:번길\s?\d+)?(?:-\d+)?)/g)) {
    out.push({ key: "주소", value: `${m[1]} ${m[2].replace(/\s+/g, "")}` });
  }
  for (const clause of text.split(/[,.;·]|\s및\s/)) readClause(clause, out);

  // 같은 답 안의 중복 제거
  const seen = new Set();
  return out.filter((f) => {
    const k = `${f.key}|${f.value}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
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
    for (const f of factsOf(q.text)) {
      if (!byKey.has(f.key)) byKey.set(f.key, new Map());
      const vals = byKey.get(f.key);
      if (!vals.has(f.value)) vals.set(f.value, new Set());
      vals.get(f.value).add(q.model);
    }
  }
  const order = ["전화", "주소", ...DAYS.map(([d]) => d)];
  return [...byKey.entries()]
    .map(([key, vals]) => {
      // 한 AI가 시간까지 말했다면 그 AI의 "문 엶"은 따로 세지 않는다
      const timed = new Set([...vals.entries()].filter(([v]) => v.includes("~")).flatMap(([, ms]) => [...ms]));
      const values = [...vals.entries()]
        .map(([value, models]) => ({ value, models: [...models].filter((m) => value !== "문 엶" || !timed.has(m)) }))
        .filter((v) => v.models.length);
      // 엇갈림은 서로 다른 AI 사이에서만 본다
      const conflict = values.some((a, i) =>
        values.some((b, j) => j > i && clash(a.value, b.value) && (a.models.some((m) => !b.models.includes(m)) || b.models.some((m) => !a.models.includes(m)))),
      );
      return { key, values, conflict };
    })
    .sort((a, b) => Number(b.conflict) - Number(a.conflict) || order.indexOf(a.key) - order.indexOf(b.key));
}
