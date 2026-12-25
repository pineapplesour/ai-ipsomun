// 우리 가게 점검표: 위에는 꼽은 AI·지난주 변화·이번 주 할 일만, 나머지는 접힌 묶음으로
import { html, raw, weekLabel, shortDate, josa, factText } from "./ui.js";
import { factsBlock, draftBlock, traitsBlock } from "./myfacts.js";
import { followUp, lastDid, myLog, weeksBars, checkKey, loadChecks } from "./mylog.js";

export function meCard(m, shop, modelName) {
  const okModels = m.answers.filter((a) => a.ok).map((a) => a.model);
  const n = shop.namedBy.length;
  const big =
    n === 0
      ? html`이번 주에는 AI ${okModels.length}곳 모두 <em class="zero">${josa(shop.name)}</em> 꼽지 않았어요`
      : html`AI ${okModels.length}곳 중 <em>${n}곳</em>이 이번 주 ${josa(shop.name)} 꼽았어요`;
  // AI 6곳을 '꼽음'과 '빠뜨림' 두 줄로만 적는다(휴대폰 첫 화면에 할 일이 보이게)
  const pill = (x, on, sub) => html`<span class="ai-pill ${on ? "on" : "off"}"><b>${x.name}</b>${sub ? raw(html` ${sub}`) : ""}</span>`;
  const line = (label, list) => (list.length ? html`<div class="ai-line"><span class="al">${label}</span><span class="av">${list.map(raw)}</span></div>` : "");
  const on = m.models.filter((x) => shop.namedBy.includes(x.id));
  const off = m.models.filter((x) => !shop.namedBy.includes(x.id));
  const aiLines =
    line("꼽음", on.map((x) => pill(x, true, shop.ranks[x.id] ? `${shop.ranks[x.id]}번째` : ""))) +
    line("빠뜨림", off.filter((x) => okModels.includes(x.id)).map((x) => pill(x, false, ""))) +
    line("답 없음", off.filter((x) => !okModels.includes(x.id)).map((x) => pill(x, false, "")));
  const quoteHtml = (q) => html`<div class="quote"><div class="who">${modelName[q.model]}</div><p>"${q.text}"</p></div>`;
  const quotes = shop.quotes.length
    ? shop.quotes.map(quoteHtml).join("")
    : html`<p class="meta">${n ? "AI가 이름만 대고 따로 설명하지는 않았어요." : "이번 주에는 우리 가게를 소개한 문장이 없어요."}</p>`;

  const nameOf = (id) => m.shops.find((x) => x.id === id)?.name || "";
  const rivals = m.me.rivals
    .map((r) => (nameOf(r.id) ? html`<span class="chip">${nameOf(r.id)} <b>${r.count}곳</b></span>` : ""))
    .join("");
  const fw = shop.trials4w ? html`GenRank.com의 최근 4주 집계로는 AI 답 ${shop.trials4w}번 가운데 ${shop.mentions4w}번 이름이 나왔어요.` : "";

  const facts = factsBlock(shop, modelName, m.me.factGaps);
  const draft = draftBlock(m, shop);
  const factHint = shop.factClash.length
    ? html`<span class="badge down">${shop.factClash.join(", ")} AI마다 달라요</span>`
    : n > 0 && m.me.factGaps?.hours && !m.me.factGaps.peers?.common
      ? html`<span class="badge down">영업시간을 말한 AI 없음</span>`
      : shop.facts?.length
        ? html`${shop.facts.length}가지 정보, 엇갈림 없음`
        : "";
  // 엇갈림이 있을 때만 영업 정보 묶음을, 없으면 AI가 소개한 말 묶음을 펼쳐 둔다(휴대폰에서 너무 길지 않게 하나만)
  const factsOpen = shop.factClash.length > 0;
  const counted = (shop.trend || []).filter((p) => p.count > 0).length;
  const trendHint = shop.trend?.length ? html`최근 ${shop.trend.length}주 중 ${counted}주 꼽힘` : "기록 없음";
  const pages = m.me.myPages.length
    ? html`<ul class="plain">${m.me.myPages.map((p) => raw(html`<li><a href="${p.url}" target="_blank" rel="noopener nofollow">${p.title || p.domain}</a> <span class="by">${p.domain}</span></li>`))}</ul>`
    : html`<p class="meta">이번 주 AI가 읽은 페이지 가운데 제목에 우리 가게 이름이 든 페이지는 없었어요.</p>`;
  const log = myLog(m, shop.slug);

  return html`
    <section class="card me" id="me">
      <p class="meta">우리 가게 점검표 · ${weekLabel(m.week.start)}</p>
      ${raw(followUp(m, shop))}
      <p class="big">${raw(big)}</p>
      <div class="ai-lines">${raw(aiLines)}</div>
      ${raw(movedLine(m.me.moved, modelName))}

      <h3 class="subhead" id="todo">이번 주 할 일</h3>
      <p class="meta">${m.me.missing.length
        ? "우리 가게를 빠뜨린 AI가 이번 주 읽은 곳 가운데 사장님이 직접 고칠 수 있는 곳부터예요. 빠진 이유가 이것뿐이라고 단정할 수는 없어요."
        : "이번 주에는 모든 AI가 우리 가게를 꼽았어요. 지금 정보가 계속 맞게 남도록 AI가 많이 읽는 곳을 확인해요."}</p>
      ${raw(todoList(m, m.me.todo, modelName, shop.slug, shop.id))}
      <p class="meta">한 일을 체크해 두면 다음 주 이 점검표 맨 위에 한 일마다 그 뒤 AI 답이 어떻게 됐는지 나와요(이 기기에만 저장).</p>

      <div class="groups">
        ${raw(group({ id: "facts", title: "AI가 말한 우리 가게 정보", hint: factHint, body: facts, open: factsOpen }))}
        ${draft ? raw(group({ title: "소개 글에 채울 칸", hint: "복사해서 채우기", body: draft })) : ""}
        ${raw(group({ title: "AI가 우리 가게를 소개한 말", hint: shop.quotes.length ? `AI ${shop.quotes.length}곳의 문장` : "소개 문장 없음", body: quotes + traitsBlock(m.me.traits, true), open: shop.quotes.length > 0 && !factsOpen }))}
        ${raw(group({ title: "주별 변화와 대신 꼽힌 곳", hint: trendHint, body:
          weeksBars(shop.trend, m.week.start, m.models.length) + (fw ? html`<p class="meta">${raw(fw)}</p>` : "") +
          (rivals ? html`<h3 class="subhead">우리 가게를 빠뜨린 AI가 대신 꼽은 곳</h3><div class="rivals">${raw(rivals)}</div><p class="meta">숫자는 우리 가게를 빠뜨린 AI 가운데 그 가게를 꼽은 곳의 수예요.</p>` : "") }))}
        ${raw(group({ title: "AI가 읽은 우리 가게 페이지", hint: `${m.me.myPages.length}쪽`, body: pages }))}
        ${log ? raw(group({ title: "내 점검 기록", hint: "이 기기에만 저장", body: log })) : ""}
      </div>
      ${raw(againButtons())}
    </section>`;
}

// 점검표 아래쪽 묶음: 제목과 한 줄 요약만 보이고 눌러야 펼친다(휴대폰에서 길지 않게)
function group({ id = "", title, hint = "", body, open = false }) {
  if (!body) return "";
  return html`<details class="grp" ${id ? raw(`id="${id}"`) : ""} ${open ? raw("open") : ""}>
    <summary><b>${title}</b><span class="hint">${raw(hint)}</span></summary>
    <div class="grp-body">${raw(body)}</div></details>`;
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


export function absentCard(m, modelName) {
  const todo = m.me?.todo || [];
  const f = m.found;
  // 위에는 결론 한 줄 + 할 일 3개만, 근거(원문·읽은 페이지·견본·자주 쓴 말)는 접힌 묶음으로
  let conclusion = "";
  let foundQuotes = "";
  if (f) {
    if (f.entity) {
      conclusion = html`<p class="notice info">"${f.name}"와(과) 비슷한 이름이 목록에 있어요. <button class="chip" type="button" data-me="${f.entity.slug}">${f.entity.name} 점검하기</button></p>`;
    } else if (f.answers.length) {
      conclusion = html`<p class="notice info">AI ${f.answers.length}곳의 답 원문에 "${f.name}"이(가) 나왔지만 GenRank.com이 아직 가게로 세지 않았어요.${f.pages?.length ? ` AI가 읽은 우리 가게 페이지 ${f.pages.length}쪽도 있어요.` : ""}</p>`;
      foundQuotes = f.answers.map((q) => html`<div class="quote"><div class="who">${modelName[q.model]}</div><p>"${q.text || f.name}"</p></div>`).join("");
    } else {
      conclusion = html`<p class="notice warn">이번 주 AI ${m.summary.answered}곳의 답 원문 어디에도 "${f.name}"은(는) 없었어요.${f.pages?.length ? ` 그래도 AI가 답하기 전에 우리 가게 페이지 ${f.pages.length}쪽을 읽었어요. 아래 '읽고도 꼽지 않은 페이지'부터 보세요.` : ""}</p>`;
    }
  }
  const readPages = f?.pages?.length
    ? html`<p class="meta">이번 주 AI가 답하기 전에 읽은 페이지 가운데 제목에 "${f.name}"이(가) 든 페이지예요. 위치·진료(영업) 시간·특징이 한눈에 보이는지부터 확인해 보세요.</p>
      <ul class="plain">${f.pages.map((p) => raw(html`<li><a href="${p.url}" target="_blank" rel="noopener nofollow">${p.title || p.domain}</a> <span class="by">${p.domain} · ${p.models.map((x) => modelName[x] || x).join(", ")}</span></li>`))}</ul>`
    : "";
  const example = exampleBlock(m, modelName) + traitsBlock(m.me?.traits, false);
  const log = myLog(m, "none");
  return html`
    <section class="card me" id="me">
      <p class="meta">우리 가게 점검표 · ${weekLabel(m.week.start)}</p>
      <p class="big">이번 주 AI 답의 가게 목록에 <em class="zero">우리 가게가 없어요</em></p>
      <p class="lead">측정하지 않는 동네라서가 아니에요. ${m.region.label} ${m.leaf.name}은(는) 매주 측정하고 있고, 이번 주 AI ${m.summary.answered}곳이 "${m.question.text}"에 ${m.summary.namedShops}곳을 꼽았는데 그 안에 없다는 뜻이에요. 다른 이름으로 나왔을 수도 있으니 가게 이름으로 먼저 찾아보세요.</p>
      <form class="find" id="find-form">
        <input class="input" id="find-name" maxlength="40" placeholder="우리 가게 이름" aria-label="우리 가게 이름" value="${f?.name || ""}">
        <button class="btn small" type="submit">AI 답 원문에서 찾기</button>
      </form>
      ${raw(conclusion)}
      <h3 class="subhead">이번 주 할 일</h3>
      <p class="meta">이번 주 꼽힌 가게에는 있고 우리 가게에는 없을 수 있는 것부터예요. 이것만 고치면 꼽힌다고 단정할 수는 없어요.</p>
      ${raw(todoList(m, todo, modelName, "none"))}
      <div class="groups">
        ${foundQuotes ? raw(group({ title: "AI 답 원문에 나온 우리 가게", hint: `AI ${f.answers.length}곳`, body: foundQuotes })) : ""}
        ${readPages ? raw(group({ title: "AI가 읽고도 꼽지 않은 우리 가게 페이지", hint: `${f.pages.length}쪽`, body: readPages, open: !f.answers.length })) : ""}
        ${example ? raw(group({ title: "많이 꼽힌 가게는 어떻게 소개됐나", hint: "견본·자주 쓴 말", body: example })) : ""}
        ${log ? raw(group({ title: "내 점검 기록", hint: "이 기기에만 저장", body: log })) : ""}
      </div>
      ${raw(againButtons())}
    </section>`;
}

// 가장 많은 AI가 꼽은 가게는 어떻게 소개됐나(견본)
function exampleBlock(m, modelName) {
  const top = m.shops.find((s) => !s.platform && s.quotes.length >= 2);
  if (!top) return "";
  return html`<p class="meta">${top.name} · AI ${top.namedBy.length}곳이 꼽음. AI가 무엇을 근거로 소개하는지 보고, 우리 가게 소개 글에 빠진 정보를 채워 보세요.</p>
    ${raw(top.quotes.slice(0, 2).map((q) => html`<div class="quote"><div class="who">${modelName[q.model]}</div><p>"${q.text}"</p></div>`).join(""))}`;
}




function todoList(m, todo, modelName, meKey, meId = null) {
  if (!todo.length) return html`<p class="meta">이번 주 답에는 출처가 달리지 않아 할 일을 고르지 못했어요.</p>`;
  const store = loadChecks(m, meKey);
  const before = lastDid(m, meKey);
  const pageLi = (p) => {
    // 제목에 가게 이름이 든 페이지: 우리 가게 페이지인지, 다른 가게 페이지인지 갈라 적는다
    const ids = p.about || [];
    const others = ids.filter((id) => id !== meId).map((id) => m.shops.find((s) => s.id === id)?.name).filter(Boolean);
    const tag = meId && ids.includes(meId) ? "우리 가게 페이지" : others.length ? `다른 가게 페이지: ${others.join(", ")}` : "";
    return raw(html`<li><a href="${p.url}" target="_blank" rel="noopener nofollow">${p.title || p.domain}</a>${tag ? raw(html` <span class="by">(${tag})</span>`) : ""}</li>`);
  };
  return html`<ul class="todo" data-key="${checkKey(m, meKey)}">${todo.map((t, i) => {
    const readBy = t.models.length ? html`이번 주 이곳을 읽은 AI: ${t.models.map((x) => modelName[x]).join(", ")}` : "";
    const rivalNote = t.pageCount > 1 && t.rivalPageCount;
    const others = (t.here || []).slice(0, 2).join(", ") + (t.here?.length > 2 ? ` 등 ${t.here.length}곳` : "");
    // 엇갈림 할 일의 AI는 '이 페이지를 읽은 AI'가 아니라 엇갈린 값을 말한 AI다
    const evidence =
      t.kind === "fix-facts"
        ? t.values.map((v) => html`${v.key}: ${v.said.map((x) => `${factText(x.value)} (${x.models.join(", ")})`).join(" / ")}`).join("<br>")
        : t.kind === "fill-hours"
          ? html`우리 가게를 꼽은 AI ${t.models.length}곳 모두 영업시간을 말하지 않았어요. ${t.note || ""}`
        : t.note
          ? html`${t.note}`
        : others
          ? html`이번 주 꼽힌 ${others}의 페이지가 여기 있어요. 읽은 AI: ${t.models.map((x) => modelName[x]).join(", ")}`
        : rivalNote
          ? html`AI가 읽은 이 종류 페이지 ${t.pageCount}쪽 가운데 ${t.rivalPageCount}쪽은 다른 가게 이름이 제목에 든 페이지였어요.`
          : readBy;
    return raw(html`<li class="${store[i] ? "done" : ""} ${i >= 3 ? "extra" : ""}">
      <label><input type="checkbox" data-i="${i}" ${store[i] ? raw("checked") : ""}>
        <span><span class="t">${t.title}</span>${before.has(t.kind) ? raw(` <span class="badge again-badge">지난주에 한 일 · 다시 확인</span>`) : ""}<span class="w">${raw(evidence)}</span></span>
      </label>
      <details class="pages-more" ${i === 0 && t.kind !== "fix-facts" ? raw("open") : ""}><summary>어떻게 하나요</summary>
        <p class="d">${t.text}</p>
        ${(t.examples || []).map((e) => raw(html`<p class="proof"><b>${e.word}</b> · ${e.shop} · "${e.text}"</p>`))}
        ${rivalNote && !others ? raw(html`<p class="w">${raw(readBy)}</p>`) : ""}
        ${t.pages.length ? raw(html`<ul class="pages flush">${pageLi(t.pages[0])}</ul>`) : ""}
        ${t.pages.length > 1 ? raw(html`<details class="pages-more flush"><summary>같은 종류 페이지 ${t.pages.length - 1}쪽 더</summary><ul class="pages flush">${t.pages.slice(1).map(pageLi)}</ul></details>`) : ""}
      </details>
    </li>`);
  })}</ul>${todo.length > 3 ? raw(html`<button class="chip more-todo" type="button" data-act="more-todo">할 일 ${todo.length - 3}개 더 보기</button>`) : ""}`;
}

function againButtons() {
  return `<div class="again">
    <button class="btn secondary small" type="button" data-act="ics">매주 월요일 알림 받기</button>
    <button class="btn secondary small" type="button" data-act="copy">점검표 링크 복사</button>
  </div>`;
}





