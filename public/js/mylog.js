// 이 기기에 남기는 점검 기록: 할 일 체크, 주별 "내가 한 일 → AI 반응", 지난 점검 비교, 주별 막대(GenRank.com이 기록한 주 수만큼)
import { html, raw, shortDate, esc } from "./ui.js";

// 지난주에 체크해 둔 할 일과 이번 주 변화를 나란히 보여 준다
export function lastCheck(m, shop) {
  const prefix = `todo:${m.question.slug}:${shop.slug}:`;
  let best = null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k.startsWith(prefix)) continue;
      const week = k.slice(prefix.length);
      if (week >= m.week.start) continue;
      if (!best || week > best.week) best = { week, done: Object.values(JSON.parse(localStorage.getItem(k) || "{}")).filter(Boolean).length };
    }
  } catch {
    return "";
  }
  if (!best) return "";
  const then = shop.trend?.find((p) => p.week === best.week)?.count;
  const change = then === undefined ? "" : ` · 그 주 AI ${then}곳 → 이번 주 ${shop.namedBy.length}곳`;
  return html`<p class="notice info">지난 점검(${shortDate(best.week)} 주): 할 일 ${best.done}개 체크${change}</p>`;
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
  return html`<h3 class="subhead">내 점검 기록</h3><ul class="rows log">${raw(rows.join(""))}</ul>
    <p class="meta">이 기기에만 저장돼요. 할 일을 한 주와 그 뒤 AI 수를 나란히 볼 수 있어요.</p>`;
}

export function weeksBars(trend, thisWeek, total) {
  if (!trend?.length) return `<p class="meta">GenRank.com에 이 가게의 주별 기록이 아직 없어요. 이번 주부터 쌓여요.</p>`;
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
  const done = (m.me.todo || []).filter((_, i) => checks[i]).map((t) => t.label);
  const ai = mine ? mine.namedBy.length : m.found ? m.found.answers.length : undefined;
  saveLog(m, meKey, { ai, done });
}
