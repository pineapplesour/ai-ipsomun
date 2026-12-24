// 이 기기에 남기는 점검 기록: 할 일 체크, 주별 "내가 한 일 → AI 반응", 지난 점검 비교, 주별 막대(GenRank.com이 기록한 주 수만큼)
import { html, raw, shortDate, esc } from "./ui.js";

// 고친 뒤 확인: 이 기기에 남은 지난 점검(한 일·그때 꼽은 AI·엇갈린 정보)과 이번 주 결과를 점검표 맨 위에 나란히 둔다
export function followUp(m, shop) {
  let all = {};
  try {
    all = JSON.parse(localStorage.getItem(logKey(m, shop.slug)) || "{}");
  } catch {
    return "";
  }
  const week = Object.keys(all).filter((w) => w < m.week.start).sort().at(-1);
  if (!week) return "";
  const e = all[week];
  const thenAi = e.ai ?? shop.trend?.find((p) => p.week === week)?.count;
  const lines = [];
  lines.push(e.done?.length ? html`한 일: <b>${e.done.join(", ")}</b>` : "체크한 할 일 없음");
  // GenRank.com 기록으로 같은 주 비교(movedLine)가 이미 보이면 AI 수·AI 이름 줄은 겹치므로 빼고 한 일·엇갈림만 둔다
  const sameAsMoved = m.me?.moved?.week === week;
  if (!sameAsMoved && thenAi !== undefined) lines.push(html`꼽은 AI <b>${thenAi}곳 → 이번 주 ${shop.namedBy.length}곳</b>`);
  if (!sameAsMoved && Array.isArray(e.named)) {
    const added = shop.namedBy.filter((x) => !e.named.includes(x)).map((x) => m.models.find((y) => y.id === x)?.name || x);
    const dropped = e.named.filter((x) => !shop.namedBy.includes(x)).map((x) => m.models.find((y) => y.id === x)?.name || x);
    if (added.length) lines.push(html`새로 꼽은 AI: ${added.join(", ")}`);
    if (dropped.length) lines.push(html`빠진 AI: ${dropped.join(", ")}`);
  }
  for (const k of e.clash || []) {
    lines.push(shop.factClash.includes(k) ? html`엇갈렸던 ${k}: <b class="down">아직 AI마다 달라요</b>` : html`엇갈렸던 ${k}: <b class="up">이번 주에는 같게 말해요</b>`);
  }
  return html`<div class="notice info followup"><b>지난 점검(${shortDate(week)} 주) 뒤 달라진 것</b><ul>${raw(lines.map((l) => `<li>${l}</li>`).join(""))}</ul></div>`;
}

// 점검표 링크에 지난 점검 기록(최근 4주)을 담아, 다른 기기에서 링크를 열어도 '지난 점검 뒤 달라진 것'이 이어지게 한다.
// 서버에는 아무것도 저장하지 않는다. 링크의 log= 값이 곧 기록이다.
export function packLog(m, meKey) {
  try {
    const all = JSON.parse(localStorage.getItem(logKey(m, meKey)) || "{}");
    const keep = Object.fromEntries(Object.keys(all).sort().slice(-4).map((w) => [w, all[w]]));
    if (!Object.keys(keep).length) return "";
    const bytes = new TextEncoder().encode(JSON.stringify(keep));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch {
    return "";
  }
}

// 링크로 받은 기록을 이 기기 기록에 합친다(이 기기에 이미 있는 주는 그대로 둔다). 합친 주 수를 돌려준다.
export function mergeLog(m, meKey, packed) {
  try {
    const bin = atob(packed.replace(/-/g, "+").replace(/_/g, "/"));
    const got = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    const all = JSON.parse(localStorage.getItem(logKey(m, meKey)) || "{}");
    let n = 0;
    for (const [w, e] of Object.entries(got)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(w) || all[w] || typeof e !== "object" || !e) continue;
      all[w] = {
        ai: Number.isFinite(e.ai) ? e.ai : undefined,
        done: Array.isArray(e.done) ? e.done.filter((x) => typeof x === "string").slice(0, 10) : [],
        ...(Array.isArray(e.named) ? { named: e.named.filter((x) => typeof x === "string") } : {}),
        ...(Array.isArray(e.clash) ? { clash: e.clash.filter((x) => typeof x === "string") } : {}),
      };
      n += 1;
    }
    localStorage.setItem(logKey(m, meKey), JSON.stringify(all));
    return n;
  } catch {
    return 0;
  }
}

// 이 기기에 남기는 "내가 한 일 → AI 반응" 주별 기록
export function logKey(m, meKey) {
  return `log:${m.question.slug}:${meKey}`;
}

export function saveLog(m, meKey, entry) {
  try {
    const all = JSON.parse(localStorage.getItem(logKey(m, meKey)) || "{}");
    all[m.week.start] = { ...(all[m.week.start] || {}), ...entry };
    localStorage.setItem(logKey(m, meKey), JSON.stringify(all));
  } catch {
    /* 저장 못 하면 기록 없이 진행 */
  }
}

export function myLog(m, meKey) {
  let all = {};
  try {
    all = JSON.parse(localStorage.getItem(logKey(m, meKey)) || "{}");
  } catch {
    return "";
  }
  const weeks = Object.keys(all).sort().reverse();
  if (!weeks.length) return "";
  const rows = weeks.map((w) => {
    const e = all[w];
    const done = e.done?.length ? `한 일: ${e.done.join(", ")}` : "체크한 할 일 없음";
    return html`<li><span class="name">${shortDate(w)} 주 · AI ${e.ai ?? "-"}곳</span><span class="sub">${done}</span></li>`;
  });
  return html`<ul class="rows log">${raw(rows.join(""))}</ul>
    <p class="meta">이 기기에만 저장돼요. 할 일을 한 주와 그 뒤 AI 수를 나란히 볼 수 있어요.</p>`;
}

export function weeksBars(trend, thisWeek, total) {
  if (!trend?.length) return `<p class="meta">주별 기록 없음: GenRank.com이 이 가게의 주별 기록을 아직 주지 않았어요. 이 기기에서 매주 열어 보면 '내 점검 기록'에 AI 수가 쌓여요.</p>`;
  const cols = trend
    .map((p) => {
      const h = Math.max(3, Math.round((p.count / total) * 40));
      const cls = p.week === thisWeek ? "now" : p.count === 0 ? "zero" : "";
      return `<span class="wk ${cls}"><small>${p.count}</small><i style="height:${h}px"></i><em>${esc(shortDate(p.week).replace(/^\d+\//, (x) => x))}</em></span>`;
    })
    .join("");
  return html`<div class="weeks" role="img" aria-label="${trend.map((p) => `${shortDate(p.week)} 주 ${p.count}곳`).join(", ")}">${raw(cols)}</div>
    <p class="meta">막대 위 숫자는 그 주에 우리 가게를 꼽은 AI 수(최대 ${total}곳), 아래는 측정 주예요.</p>`;
}

export function checkKey(m, meKey) {
  return `todo:${m.question.slug}:${meKey}:${m.week.start}`;
}

export function loadChecks(m, meKey) {
  try {
    return JSON.parse(localStorage.getItem(checkKey(m, meKey)) || "{}");
  } catch {
    return {};
  }
}

// 내 점검 기록: 이번 주 AI 수와 체크한 할 일을 이 기기에 남긴다
export function recordMyWeek(m, mine, meParam) {
  const meKey = mine ? mine.slug : meParam === "none" ? "none" : null;
  if (!meKey || !m.me) return;
  const checks = loadChecks(m, meKey);
  const done = (m.me.todo || []).filter((_, i) => checks[i]).map((t) => t.title);
  const ai = mine ? mine.namedBy.length : m.found ? m.found.answers.length : undefined;
  // 다음 주 '고친 뒤 확인'에 쓰려고 이번 주 꼽은 AI와 엇갈린 정보도 남긴다
  const extra = mine ? { named: mine.namedBy, clash: mine.factClash } : {};
  saveLog(m, meKey, { ai, done, ...extra });
}
