// 우리 가게 점검표: 꼽은 AI, 소개 문장, 엇갈린 영업 정보, 특징 말, 8주 변화, 이번 주 할 일, 내 점검 기록
import { html, raw, weekLabel, shortDate, josa, esc, factText } from "./ui.js";

export function meCard(m, shop, modelName) {
  const okModels = m.answers.filter((a) => a.ok).map((a) => a.model);
  const n = shop.namedBy.length;
  const big =
    n === 0
      ? html`이번 주에는 AI ${okModels.length}곳 모두 <em class="zero">${josa(shop.name)}</em> 꼽지 않았어요`
      : html`AI ${okModels.length}곳 중 <em>${n}곳</em>이 이번 주 ${josa(shop.name)} 꼽았어요`;
  const pills = m.models.map((x) => {
    const on = shop.namedBy.includes(x.id);
    const ok = okModels.includes(x.id);
    const sub = !ok ? "답 없음" : on ? `${shop.ranks[x.id]}번째로 꼽음` : "빠뜨림";
    return html`<div class="ai-pill ${on ? "on" : "off"}"><b>${x.name}</b>${sub}</div>`;
  });
  const quoteHtml = (q) => html`<div class="quote"><div class="who">${modelName[q.model]}</div><p>"${q.text}"</p></div>`;
  const quotes = shop.quotes.length
    ? shop.quotes.slice(0, 1).map(quoteHtml).join("") +
      (shop.quotes.length > 1
        ? html`<details class="pages-more flush"><summary>다른 AI ${shop.quotes.length - 1}곳의 소개 더 보기</summary>${raw(shop.quotes.slice(1).map(quoteHtml).join(""))}</details>`
        : "")
    : html`<p class="meta">${n ? "AI가 이름만 대고 따로 설명하지는 않았어요." : "이번 주에는 우리 가게를 소개한 문장이 없어요."}</p>`;

  const nameOf = (id) => m.shops.find((x) => x.id === id)?.name || "";
  const rivals = m.me.rivals
    .map((r) => (nameOf(r.id) ? html`<span class="chip">${nameOf(r.id)} <b>${r.count}곳</b></span>` : ""))
    .join("");
  const fw = shop.trials4w ? html`GenRank.com의 최근 4주 집계로는 AI 답 ${shop.trials4w}번 가운데 ${shop.mentions4w}번 이름이 나왔어요.` : "";

  return html`
    <section class="card me" id="me">
      <p class="meta">우리 가게 점검표 · ${weekLabel(m.week.start)}</p>
      <p class="big">${raw(big)}</p>
      <div class="ai-row">${pills.map(raw)}</div>
      ${shop.factClash.length ? raw(html`<p class="notice warn">AI끼리 우리 가게 <b>${shop.factClash.join(", ")}</b> 정보를 서로 다르게 말하고 있어요. 아래 "AI가 말한 우리 가게 정보"를 확인해 주세요.</p>`) : ""}
      ${raw(movedLine(m.me.moved, modelName))}
      ${raw(lastCheck(m, shop))}

      <h3 class="subhead" id="todo">이번 주 할 일</h3>
      <p class="meta">${m.me.missing.length
        ? "우리 가게를 빠뜨린 AI가 이번 주 답하기 전에 읽은 곳이에요. 여기에 우리 가게 정보가 없다고 해서 그것만이 이유라고 단정할 수는 없지만, 사장님이 직접 고칠 수 있는 곳부터 골랐어요."
        : "이번 주에는 모든 AI가 우리 가게를 꼽았어요. 지금 정보가 계속 맞게 남도록 AI가 많이 읽는 곳을 확인해요."}</p>
      ${raw(todoList(m, m.me.todo, modelName, shop.slug))}

      ${raw(factsBlock(shop, modelName, m.me.factGaps))}

      ${raw(draftBlock(m, shop))}

      <h3 class="subhead">AI가 우리 가게를 소개한 말</h3>
      ${raw(quotes)}


      ${raw(traitsBlock(m.me.traits, true))}

      <h3 class="subhead">주별로 우리 가게를 꼽은 AI 수</h3>
      ${raw(weeksBars(shop.trend, m.week.start, m.models.length))}
      <p class="meta">${raw(fw)}</p>

      ${rivals ? raw(html`<h3 class="subhead">우리 가게를 빠뜨린 AI가 대신 꼽은 곳</h3><div class="rivals">${raw(rivals)}</div><p class="meta">숫자는 우리 가게를 빠뜨린 AI 가운데 그 가게를 꼽은 곳의 수예요.</p>`) : ""}

      ${raw(
        m.me.myPages.length
          ? html`<details class="pages-more flush mypages"><summary>AI가 읽은 우리 가게 페이지 ${m.me.myPages.length}쪽</summary><ul class="plain">${m.me.myPages.map((p) => raw(html`<li><a href="${p.url}" target="_blank" rel="noopener nofollow">${p.title || p.domain}</a> <span class="by">${p.domain}</span></li>`))}</ul></details>`
          : html`<h3 class="subhead">AI가 읽은 우리 가게 페이지</h3><p class="meta">이번 주 AI가 읽은 페이지 가운데 제목에 우리 가게 이름이 든 페이지는 없었어요.</p>`,
      )}

      ${raw(myLog(m, shop.slug))}
      ${raw(againButtons())}
    </section>`;
}

// AI가 말한 우리 가게 정보(전화, 주소, 요일별 시간). 엇갈린 항목을 먼저 보여 준다.
function factsBlock(shop, modelName, gaps) {
  const silent = gaps?.silent?.length
    ? html`<p class="meta">전화·주소·영업시간을 하나도 말하지 않은 AI: ${gaps.silent.map((x) => modelName[x]).join(", ")}</p>`
    : "";
  if (!shop.facts?.length) {
    if (!shop.namedBy.length) return "";
    return html`<h3 class="subhead">AI가 말한 우리 가게 정보</h3>
      <p class="notice info">이번 주 우리 가게를 꼽은 AI ${shop.namedBy.length}곳 모두 전화번호, 주소, 영업시간을 말하지 않았어요. 이름만으로는 손님이 언제 어디로 가야 할지 알기 어려워요.</p>`;
  }
  const rows = shop.facts.map(
    (f) => html`<li class="${f.conflict ? "clash" : ""}">
      <span class="fk">${f.key}${f.conflict ? raw(`<span class="badge down">AI마다 달라요</span>`) : ""}</span>
      <span class="fv">${raw(f.values.map((v) => html`<span><b>${factText(v.value)}</b> <span class="by">${v.models.map((x) => modelName[x]).join(", ")}</span></span>`).join(""))}</span>
    </li>`,
  );
  return html`<h3 class="subhead">AI가 말한 우리 가게 정보</h3>
    <ul class="facts">${raw(rows.join(""))}</ul>
    ${raw(silent)}
    <p class="meta">AI 답 원문에서 전화번호, 주소, 요일별 시간을 자동으로 뽑아 모았어요. 뽑는 과정에서 틀릴 수 있으니 위 "이번 주 할 일"의 원문 페이지와 함께 확인해 주세요.</p>`;
}

// 소개 글 채울 칸: 엇갈린 정보와 다른 가게 소개에만 있던 말을 사장님이 사실대로 채울 빈칸으로 만든다
function draftBlock(m, shop) {
  const clashes = (shop.facts || []).filter((f) => f.conflict).map((f) => f.key);
  const words = (m.me.traits?.missing || []).map((t) => t.word);
  const gaps = m.me.factGaps || {};
  const fill = [];
  if (gaps.hours && !clashes.length) fill.push("- 영업시간: 평일 __:__ ~ __:__ / 토 __:__ ~ __:__ / 일 __:__ ~ __:__ (쉬는 요일 적기)");
  if (gaps.phone && shop.namedBy.length) fill.push("- 전화: (번호)");
  if (!clashes.length && !words.length && !fill.length) return "";
  const lines = [`${shop.name} (${m.region?.label || ""} ${m.leaf?.name || ""})`.trim()];
  for (const k of clashes) lines.push(`- ${k}: ${/^(전화|주소)$/.test(k) ? "(정확한 값)" : "__:__ ~ __:__ (쉬는 날이면 '휴무')"}`);
  lines.push(...fill);
  for (const w of words) lines.push(`- ${w}: (해당하면 사실대로 한 줄, 아니면 이 줄 지우기)`);
  const text = lines.join("\n");
  return html`<h3 class="subhead">소개 글에 채울 칸</h3>
    <p class="meta">AI끼리 엇갈리거나 AI 답에 빠진 정보, AI가 다른 가게를 소개할 때만 쓴 말을 빈칸으로 모았어요. 사실대로 채워 네이버 플레이스·홈페이지 소개 글에 붙여 넣으세요.</p>
    <pre class="draft" id="draft">${text}</pre>
    <button class="btn secondary small" type="button" data-act="copy-draft">빈칸 목록 복사</button>`;
}

// AI가 다른 가게를 소개할 때 자주 쓴 말
function traitsBlock(traits, forMe) {
  if (!traits?.missing?.length) return "";
  const chips = traits.missing
    .map(
      (t) => html`<details class="trait"><summary class="chip">${t.word} <b>${t.shops}곳</b></summary>
        ${raw(t.examples.map((e) => html`<p class="proof"><b>${e.shop}</b> · "${e.text}"</p>`).join(""))}</details>`,
    )
    .join("");
  return html`
    <h3 class="subhead">${forMe ? "다른 가게 소개에는 있고 우리 가게 소개에는 없는 말" : "AI가 이 동네 가게를 소개할 때 자주 쓴 말"}</h3>
    <div class="rivals">${raw(chips)}</div>
    <p class="meta">말을 누르면 AI가 실제로 쓴 문장이 보여요. 이번 주 AI 답에서 가게를 소개한 문장을 모아 센 말이에요. 우리 가게에도 맞는 내용이라면 네이버 플레이스·홈페이지 소개 글에 분명히 적어 두세요. 사실이 아닌 내용은 적지 않아요.</p>`;
}

// 지난주와 비교해 우리 가게를 새로 꼽은 AI, 빠뜨린 AI
function movedLine(moved, modelName) {
  if (!moved) return "";
  if (!moved.added.length && !moved.dropped.length) return html`<p class="meta">지난주(${shortDate(moved.week)} 주)와 같은 AI들이 꼽았어요.</p>`;
  const parts = [];
  if (moved.added.length) parts.push(html`<b class="up">새로 꼽음</b> ${moved.added.map((x) => modelName[x]).join(", ")}`);
  if (moved.dropped.length) parts.push(html`<b class="down">이번 주 빠짐</b> ${moved.dropped.map((x) => modelName[x]).join(", ")}`);
  const before = moved.count ?? null;
  const head = before === null ? "" : html`<span class="moved-n">지난주 ${before}곳 → 이번 주 <b>${moved.now}곳</b></span>`;
  return html`<p class="moved">${raw(head)}지난주(${shortDate(moved.week)} 주)보다 · ${raw(parts.join(" · "))}</p>`;
}

// 지난주에 체크해 둔 할 일과 이번 주 변화를 나란히 보여 준다
function lastCheck(m, shop) {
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

export function absentCard(m, modelName) {
  const todo = m.me?.todo || [];
  const f = m.found;
  let findResult = "";
  if (f) {
    if (f.entity) {
      findResult = html`<p class="notice info">"${f.name}"와(과) 비슷한 이름이 목록에 있어요. <button class="chip" type="button" data-me="${f.entity.slug}">${f.entity.name} 점검하기</button></p>`;
    } else if (f.answers.length) {
      findResult = html`<div class="notice info">이번 주 AI ${f.answers.length}곳의 답 원문에 "${f.name}"이(가) 나왔어요. GenRank.com이 아직 가게로 세지 않은 언급이에요.</div>
        ${raw(f.answers.map((q) => html`<div class="quote"><div class="who">${modelName[q.model]}</div><p>"${q.text || f.name}"</p></div>`).join(""))}`;
    } else {
      findResult = html`<p class="notice warn">이번 주 AI ${m.summary.answered}곳의 답 원문 어디에도 "${f.name}"은(는) 없었어요.</p>`;
    }
  }
  return html`
    <section class="card me" id="me">
      <p class="meta">우리 가게 점검표 · ${weekLabel(m.week.start)}</p>
      <p class="big">이번 주 AI 답의 가게 목록에 <em class="zero">우리 가게가 없어요</em></p>
      <p class="lead">AI ${m.summary.answered}곳이 "${m.question.text}"에 답하며 ${m.summary.namedShops}곳을 꼽았어요.
      가게 이름을 적어 두면 AI 답 원문에서 찾아보고, 다음 주에도 이 기기에서 이어서 확인해요.</p>
      <form class="find" id="find-form">
        <input class="input" id="find-name" maxlength="40" placeholder="우리 가게 이름" aria-label="우리 가게 이름" value="${f?.name || ""}">
        <button class="btn small" type="submit">AI 답 원문에서 찾기</button>
      </form>
      ${raw(findResult)}
      ${raw(exampleBlock(m, modelName))}
      ${raw(traitsBlock(m.me?.traits, false))}
      <h3 class="subhead">이번 주 할 일</h3>
      <p class="meta">AI가 이번 주 답하기 전에 가장 많이 읽은 곳이에요. 여기에 우리 가게가 올라 있는지부터 확인해 보세요.</p>
      ${raw(todoList(m, todo, modelName, "none"))}
      ${raw(myLog(m, "none"))}
      ${raw(againButtons())}
    </section>`;
}

// 가장 많은 AI가 꼽은 가게는 어떻게 소개됐나(견본)
function exampleBlock(m, modelName) {
  const top = m.shops.find((s) => !s.platform && s.quotes.length >= 2);
  if (!top) return "";
  return html`<h3 class="subhead">많이 꼽힌 가게는 이렇게 소개됐어요</h3>
    <p class="meta">${top.name} · AI ${top.namedBy.length}곳이 꼽음. AI가 무엇을 근거로 소개하는지 보고, 우리 가게 소개 글에 빠진 정보를 채워 보세요.</p>
    ${raw(top.quotes.slice(0, 2).map((q) => html`<div class="quote"><div class="who">${modelName[q.model]}</div><p>"${q.text}"</p></div>`).join(""))}`;
}

// 이 기기에 남기는 "내가 한 일 → AI 반응" 주별 기록
function logKey(m, meKey) {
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

function myLog(m, meKey) {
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

function todoList(m, todo, modelName, meKey) {
  if (!todo.length) return html`<p class="meta">이번 주 답에는 출처가 달리지 않아 할 일을 고르지 못했어요.</p>`;
  const store = loadChecks(m, meKey);
  const pageLi = (p) => {
    const about = (p.about || []).map((id) => m.shops.find((s) => s.id === id)?.name).filter(Boolean);
    return raw(html`<li><a href="${p.url}" target="_blank" rel="noopener nofollow">${p.title || p.domain}</a>${about.length ? raw(html` <span class="by">(${about.join(", ")} 페이지)</span>`) : ""}</li>`);
  };
  return html`<ul class="todo" data-key="${checkKey(m, meKey)}">${todo.map((t, i) => {
    const rivalNote = t.pageCount > 1 && t.rivalPageCount;
    const evidence =
      rivalNote
        ? html`AI가 읽은 이 종류 페이지 ${t.pageCount}쪽 가운데 ${t.rivalPageCount}쪽은 다른 가게 이름이 제목에 든 페이지였어요.`
        : html`이번 주 이곳을 읽은 AI: ${t.models.map((x) => modelName[x]).join(", ")}`;
    return raw(html`<li class="${store[i] ? "done" : ""}">
      <label><input type="checkbox" data-i="${i}" ${store[i] ? raw("checked") : ""}>
        <span><span class="t">${t.label} 확인하기</span><span class="w">${evidence}</span></span>
      </label>
      <details class="pages-more" ${i === 0 ? raw("open") : ""}><summary>무엇을, 어디서</summary>
        <p class="d">${t.text}</p>
        ${t.values?.length ? raw(html`<ul class="said">${t.values.map((v) => raw(html`<li><b>${v.key}</b> ${v.said.map((x) => `${factText(x.value)} (${x.models.join(", ")})`).join(" / ")}</li>`))}</ul>`) : ""}
        ${rivalNote ? raw(html`<p class="w">이번 주 이곳을 읽은 AI: ${t.models.map((x) => modelName[x]).join(", ")}</p>`) : ""}
        ${t.pages.length ? raw(html`<ul class="pages flush">${t.pages.map(pageLi)}</ul>`) : ""}
      </details>
    </li>`);
  })}</ul>`;
}

function againButtons() {
  return `<div class="again">
    <button class="btn secondary small" type="button" data-act="ics">매주 월요일 알림 받기</button>
    <button class="btn secondary small" type="button" data-act="copy">점검표 링크 복사</button>
  </div>`;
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

// ---------- 동작 ----------

function checkKey(m, meKey) {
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
