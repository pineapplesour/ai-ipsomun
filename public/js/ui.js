// 작은 화면 도우미: 안전한 HTML 만들기, 날짜, 토스트

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// html`...${값}...` : 값은 자동으로 이스케이프, raw()로 감싼 값만 그대로 넣는다
export function html(strings, ...values) {
  return strings.reduce((out, s, i) => {
    if (i === 0) return s;
    const v = values[i - 1];
    const text = Array.isArray(v) ? v.map(asHtml).join("") : asHtml(v);
    return out + text + s;
  }, "");
}
const RAW = Symbol("raw");
export function raw(s) {
  return { [RAW]: String(s ?? "") };
}
function asHtml(v) {
  if (v && typeof v === "object" && RAW in v) return v[RAW];
  if (v === false || v === null || v === undefined) return "";
  return esc(v);
}
export function join(parts) {
  return raw(parts.map((p) => (p && typeof p === "object" && RAW in p ? p[RAW] : esc(p))).join(""));
}

export function weekLabel(weekStart) {
  if (!weekStart) return "측정 주 정보 없음";
  const [y, m, d] = weekStart.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일 주`;
}

export function shortDate(weekStart) {
  const [, m, d] = String(weekStart).split("-").map(Number);
  return `${m}/${d}`;
}

export function dateTime(iso) {
  if (!iso) return "";
  const t = new Date(iso);
  return t.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

// 받침에 따라 을/를, 이/가 를 붙인다
export function josa(word, pair = "을를") {
  const last = String(word).trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return `${word}${pair[0]}(${pair[1]})`;
  return `${word}${code % 28 ? pair[0] : pair[1]}`;
}

// 영업 정보 값을 화면 말로: "문 엶"은 시간 없이 연다고만 한 말, "~13:00"은 끝 시각만 말한 것
export function factText(v) {
  if (v === "문 엶") return "연다고만 함(시간 없음)";
  if (v === "쉼") return "쉰다고 함";
  if (v.startsWith("~")) return `${v.slice(1)}까지`;
  return v;
}
