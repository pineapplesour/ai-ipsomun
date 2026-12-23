// 결과 화면: 한 지역·업종 질문에 대한 AI 6곳의 답과 우리 가게 점검표
import { go, readParams, api, loadCatalog } from "./app.js";
import { html, raw, esc, weekLabel, dateTime, toast } from "./ui.js";
import { downloadIcs } from "./ics.js";
import { meCard, absentCard } from "./mycheck.js";
import { recordMyWeek, packLog, mergeLog } from "./mylog.js";

// 저장본을 보여 주는 까닭별 안내(서버 data.staleReason)
const STALE_WHY = {
  timeout: "GenRank.com 응답이 늦어",
  limit: "GenRank.com 호출 한도에 잠시 걸려",
  nokey: "지금은 GenRank.com에 새로 물어볼 수 없어",
  error: "GenRank.com이 잠시 응답하지 않아",
};

const GENRANK = "https://www.genrank.com";

const CHANGE_TEXT = { new: "새로 꼽힘", up: (d) => `+${d}곳`, down: (d) => `${d}곳`, gone: "이번 주 빠짐" };

export function renderMarketLoading(root) {
  root.dataset.view = "loading";
  root.innerHTML = html`
    <section class="card" aria-busy="true">
      <p class="meta">GenRank.com에서 이번 주 AI 답을 불러오고 있어요…</p>
      <div class="skeleton" style="width:70%"></div>
      <div class="skeleton" style="width:40%"></div>
    </section>
    <section class="card"><div class="skeleton tall"></div><div class="skeleton"></div></section>
  `;
}

export function renderMarketError(root, err, retry) {
  root.dataset.view = "error";
  const notFound = err.status === 400 || err.status === 404;
  root.innerHTML = html`
    <section class="card">
      <button class="back" type="button" data-act="home">← 처음으로</button>
      <h2>${notFound ? "이 지역·업종은 아직 볼 수 없어요" : "AI 답을 불러오지 못했어요"}</h2>
      <p class="lead">${notFound ? "GenRank.com이 이 지역에서 이 업종은 아직 측정하지 않거나 공개하지 않았어요." : `${err.message}${err.status === 429 ? ". 1분쯤 뒤에 다시 눌러 주세요" : ""}`}</p>
      ${notFound ? "" : raw(`<p class="meta">이 조합은 아직 저장해 둔 결과도 없어요. 저장해 둔 결과가 있으면 GenRank.com이 응답하지 않을 때도 그 결과를 날짜와 함께 보여 드려요.</p>`)}
      ${notFound ? raw(`<div id="suggest"></div><button class="btn" type="button" data-act="home2">지역·업종 다시 고르기</button>`) : raw(`<button class="btn" type="button" data-act="retry">다시 불러오기</button><button class="btn secondary" type="button" data-act="home2">다른 지역·업종 고르기</button>`)}
    </section>
  `;
  root.querySelector("[data-act=home]").addEventListener("click", () => go({}));
  root.querySelector("[data-act=home2]")?.addEventListener("click", () => go({}));
  root.querySelector("[data-act=retry]")?.addEventListener("click", retry);
  if (notFound) suggestNearby(root.querySelector("#suggest"));
}

// 없는 조합이면 같은 지역의 다른 업종, 같은 업종의 다른 지역을 권한다
async function suggestNearby(box) {
  const { region, leaf } = readParams();
  let catalog;
  try {
    catalog = await loadCatalog();
  } catch {
    return;
  }
  const sameRegion = catalog.regions.find((r) => r.slug === region);
  const sameLeaf = catalog.regions.filter((r) => r.leaves.some((l) => l.key === leaf)).slice(0, 6);
  const chips = [];
  if (sameRegion) {
    for (const l of sameRegion.leaves.slice(0, 6)) chips.push({ label: `${sameRegion.name} ${l.name}`, region: sameRegion.slug, leaf: l.key });
  }
  for (const r of sameLeaf) {
    const l = r.leaves.find((x) => x.key === leaf);
    chips.push({ label: `${r.label} ${l.name}`, region: r.slug, leaf });
  }
  if (!chips.length) return;
  box.innerHTML = html`<p class="meta">이런 조합은 볼 수 있어요</p><div class="chips gap-bottom">${chips.map((c) =>
    raw(html`<button class="chip" type="button" data-r="${c.region}" data-c="${c.leaf}">${c.label}</button>`),
  )}</div>`;
  box.querySelectorAll("[data-r]").forEach((b) => b.addEventListener("click", () => go({ region: b.dataset.r, leaf: b.dataset.c })));
}

export function renderMarket(root, m, { me }) {
  const modelName = Object.fromEntries(m.models.map((x) => [x.id, x.name]));
  const shopById = new Map(m.shops.map((s) => [s.id, s]));
  const named = m.shops.filter((s) => s.namedBy.length > 0 && !s.platform);
  const platforms = m.shops.filter((s) => s.namedBy.length > 0 && s.platform);
  const mine = m.me?.found ? shopById.get(m.me.id) : null;
  const questionUrl = `${GENRANK}/ko-kr/q/${encodeURIComponent(m.question.slug)}`;
  const categoryUrl = `${GENRANK}/ko-kr/c/${encodeURIComponent(m.leaf.key)}/r/${encodeURIComponent(m.region.slug)}`;

  // 점검표 링크로 연 경우: 링크에 담긴 지난 점검 기록을 이 기기에 합치고 주소에서는 지운다
  const meKey = mine ? mine.slug : me === "none" ? "none" : null;
  const linked = new URLSearchParams(location.search).get("log");
  let mergedWeeks = 0;
  if (linked) {
    if (meKey) mergedWeeks = mergeLog(m, meKey, linked);
    const u = new URL(location.href);
    u.searchParams.delete("log");
    history.replaceState(null, "", u.pathname + u.search);
  }
  recordMyWeek(m, mine, me);
  root.innerHTML = html`
    <section class="card qhead">
      <button class="back" type="button" data-act="home">← 다른 지역·업종 고르기</button>
      <p class="q">"${m.question.text}"</p>
      <div class="meta">
        <b>${m.region.label} · ${m.leaf.name}</b><br>
        측정 주: <b>${weekLabel(m.week.start)}</b> · 출처: <a href="${questionUrl}" target="_blank" rel="noopener">GenRank.com</a>
      </div>
      ${m.data.stale ? raw(html`<p class="notice warn">${STALE_WHY[m.data.staleReason] || STALE_WHY.error} ${dateTime(m.data.savedAt)}에 저장해 둔 결과를 보여 드려요.</p>`) : ""}
      ${m.question.status === "retired" ? raw(`<p class="notice warn">GenRank.com이 이 질문을 더는 측정하지 않아요. 마지막으로 측정한 결과예요.</p>`) : ""}
    </section>

    ${me ? raw(mine ? meCard(m, mine, modelName) : absentCard(m, modelName)) : ""}
    ${me
      ? raw(html`<section class="card slim-group">${raw(pickerCard(m, named, me))}${raw(moreAll(m, modelName, named, mine, true))}</section>`)
      : raw(pickerCard(m, named, me) + moreAll(m, modelName, named, mine))}

    <footer class="note">
      <p>AI가 꼽은 횟수는 가게의 실력이나 매출 순위가 아니에요. 같은 질문에 AI 6곳이 이번 주에 한 답을 모아 보여 줄 뿐이에요.</p>
      <p>AI 이름 옆 %는 GenRank.com이 동네 순위를 낼 때 그 AI 답을 치는 무게예요. 문장 인용은 GenRank.com이 공개한 AI 답변 원문에서 가져왔어요. 전화·주소·영업시간 뽑기는 <a href="https://github.com/pineapplesour/ai-ipsomun/blob/main/docs/fact-audit.md" target="_blank" rel="noopener">8개 지역·업종 AI 답 원문 222개 값과 대조</a>해 두었어요.</p>
      <p>출처: GenRank.com · <a href="${questionUrl}" target="_blank" rel="noopener">이 질문의 원문 답변</a> · <a href="${categoryUrl}" target="_blank" rel="noopener">${m.region.label} ${m.leaf.name} 순위</a> · 측정 ${weekLabel(m.week.start)}, 방법론 v${m.week.methodology || "-"} · 불러온 시각 ${dateTime(m.data.savedAt)}</p>
    </footer>
  `;
  bind(root, m, mine);
  if (mergedWeeks) toast(`링크에 담긴 지난 점검 기록 ${mergedWeeks}주를 이 기기에 이어 붙였어요`);
}

// ---------- 카드들 ----------

// 우리 가게를 고른 뒤에는 나머지 카드를 접어 휴대폰에서 길지 않게 한다
// slim: 우리 가게를 고른 뒤 아래 카드는 한 장 안의 한 줄짜리 접기로(설명은 펼친 뒤에 보인다)
function fold({ id = "", cls = "", title, lead, body, open, slim = false }) {
  if (slim) {
    return html`<details class="fold slim ${cls}" ${id ? raw(`id="${id}"`) : ""}><summary><h2>${title}</h2></summary><p class="lead">${raw(lead)}</p>${raw(body)}</details>`;
  }
  if (open) {
    return html`<section class="card ${cls}" ${id ? raw(`id="${id}"`) : ""}><h2>${title}</h2><p class="lead">${raw(lead)}</p>${raw(body)}</section>`;
  }
  return html`<details class="card fold ${cls}" ${id ? raw(`id="${id}"`) : ""}><summary><h2>${title}</h2><p class="lead">${raw(lead)}</p></summary>${raw(body)}</details>`;
}

// 동네 전체 결과 세 장은 "더 보기" 하나로 묶어 접어 둔다. 화면의 주인공은 우리 가게 고르기와 점검표다.
function moreAll(m, modelName, named, mine, slim = false) {
  const inner = answersCard(m, modelName, mine, true) + consensusCard(m, named, mine, true) + gatewaysCard(m, modelName, true);
  const s = m.summary;
  const line = s.answered
    ? html`이번 주 AI ${s.answered}곳이 꼽은 가게 ${s.namedShops}곳, 모두 같이 꼽은 곳 ${s.agreedByAll.length}곳, 한 AI만 꼽은 곳 ${s.namedByOne}곳`
    : "이번 주에는 AI 답을 받지 못했어요";
  if (slim) {
    return fold({ id: "more-all", cls: "more-all", title: "이 동네 전체 결과 더 보기", lead: `${line}. AI별로 꼽은 가게, 여러 AI가 함께 꼽은 가게, AI가 답하기 전에 읽은 곳이에요.`, body: html`<div class="more-inner">${raw(inner)}</div>`, slim: true });
  }
  return html`<details class="card fold more-all" id="more-all"><summary><h2>이 동네 전체 결과 더 보기</h2>
    <p class="lead">${line}. AI별로 꼽은 가게, 여러 AI가 함께 꼽은 가게, AI가 답하기 전에 읽은 곳을 볼 수 있어요.</p></summary>
    <div class="more-inner">${raw(inner)}</div></details>`;
}

function pickerCard(m, named, me) {
  const others = m.shops.filter((s) => s.namedBy.length === 0 && s.mentions4w > 0);
  const chip = (s) =>
    html`<button class="chip" type="button" data-me="${s.slug}" aria-pressed="${String(me === s.slug || me === s.id)}">${s.name}${s.namedBy.length ? raw(html` <b>${s.namedBy.length}</b>`) : ""}</button>`;
  // 꼽은 AI 수가 많은 순서(서버가 이미 그 순서로 준다). 숫자는 이번 주 그 가게를 꼽은 AI 수.
  const body = html`
      <div class="find-row">
        <input class="input" id="shop-filter" placeholder="가게 이름으로 찾기" aria-label="가게 이름으로 찾기">
        <button class="chip none" type="button" data-me="none" aria-pressed="${String(me === "none")}">목록에 없어요</button>
      </div>
      <p class="meta">이번 주 꼽은 AI가 많은 순서예요. 숫자는 꼽은 AI 수예요.</p>
      <div class="list" id="shop-list">
        ${named.map((s) => raw(chip(s)))}
        ${others.length ? raw(html`<p class="meta list-sep">지난 4주에만 나온 곳</p>`) : ""}
        ${others.map((s) => raw(chip(s)))}
      </div>`;
  const lead = `이번 주 AI 답에 이름이 나온 곳 ${named.length}곳${others.length ? `, 지난 4주에만 나온 곳 ${others.length}곳` : ""}이에요.`;
  return fold({ id: "picker", cls: "picker", title: me ? "다른 가게로 바꿔 보기" : "우리 가게를 골라 주세요", lead, body, open: !me, slim: !!me });
}

function clashLine(m) {
  const n = m.shops.filter((x) => x.factClash?.length && !x.platform).length;
  return n ? html` 그리고 AI끼리 영업 정보(시간·전화·주소)를 다르게 말한 가게가 <b>${n}곳</b> 있어요.` : "";
}

function answersCard(m, modelName, mine, open) {
  const s = m.summary;
  const line = s.answered
    ? html`AI ${s.answered}곳이 꼽은 가게는 모두 <b>${s.namedShops}곳</b>이에요. ${s.answered}곳이 다 같이 꼽은 곳은 <b>${s.agreedByAll.length}곳</b>, 한 AI만 꼽은 곳은 <b>${s.namedByOne}곳</b>이에요.${raw(clashLine(m))}`
    : html`이번 주에는 AI 답을 받지 못했어요.`;
  const cards = m.models.map((x) => {
    const a = m.answers.find((y) => y.model === x.id);
    let body;
    if (!a?.ok) body = `<p class="empty">이번 주에는 답을 받지 못했어요.</p>`;
    else if (!a.shops.length) body = `<p class="empty">가게 이름 없이 답했어요.</p>`;
    else
    {
      const shown = a.shops.filter((sh, i) => i < 5 || (mine && mine.id === sh.id));
      const more = a.shops.length - shown.length;
      body = `<ol>${shown
        .map((sh) => {
          const shop = m.shops.find((z) => z.id === sh.id);
          const cls = mine && mine.id === sh.id ? "mine" : shop?.platform ? "platform" : "";
          return `<li class="${cls}">${esc(sh.rank ? `${sh.rank}. ` : "")}${esc(shop?.name || "")}</li>`;
        })
        .join("")}${more > 0 ? `<li class="more-n">+${more}곳</li>` : ""}</ol>`;
    }
    return html`<article class="ai-card"><header><b>${x.name}</b><span>순위에 치는 무게 ${Math.round(x.weight * 100)}%</span></header>${raw(body)}</article>`;
  });
  const note = html`<p class="meta">AI 이름 옆 %는 GenRank.com이 동네 순위를 낼 때 그 AI 답을 치는 무게예요. 무게가 큰 AI에서 꼽힐수록 순위에 크게 반영돼요.</p>`;
  return fold({ title: "AI마다 꼽은 곳이 달라요", lead: line + note, body: html`<div class="ai-cards">${cards.map(raw)}</div>`, open });
}

function consensusCard(m, named, mine, open) {
  const platforms = m.shops.filter((s) => s.namedBy.length > 0 && s.platform);
  const total = m.models.length;
  const row = (s) => {
    const c = s.change;
    const badge = c && c.kind !== "same" ? html`<span class="badge ${c.kind}">${typeof CHANGE_TEXT[c.kind] === "function" ? CHANGE_TEXT[c.kind](c.diff) : CHANGE_TEXT[c.kind]}</span>` : "";
    const dots = m.models.map((x) => `<i class="${s.namedBy.includes(x.id) ? "on" : ""}"></i>`).join("");
    const sub = s.trials4w ? `최근 4주 AI 답 ${s.trials4w}번 중 ${s.mentions4w}번` : "최근 4주 기록 없음";
    // GenRank.com 주별 기록은 상위 10곳만 준다: 기록이 없는 가게는 '변화 없음'이 아니라 '기록 없음'으로
    const noTrend = !s.trend && !s.platform ? html` · 주별 기록 없음` : "";
    return html`<li>
      <span class="name ${mine && mine.id === s.id ? "mine" : ""}">${s.name}${raw(badge)}${s.factClash?.length ? raw(html`<span class="badge clash">${s.factClash[0]} 정보 엇갈림</span>`) : ""}</span>
      <span class="sub">${sub}${noTrend}</span>
      <span class="right"><span class="dots" aria-label="AI ${total}곳 중 ${s.namedBy.length}곳">${raw(dots)}</span><br><span class="meta">${s.namedBy.length}/${total}</span></span>
    </li>`;
  };
  const top = named.slice(0, 8);
  const rest = named.slice(8);
  const gone = m.shops.filter((s) => s.change?.kind === "gone");
  const body = html`
      <ul class="rows">${top.map((s) => raw(row(s)))}</ul>
      ${rest.length ? raw(html`<details class="more"><summary class="chip">나머지 ${rest.length}곳 더 보기</summary><ul class="rows">${rest.map((s) => raw(row(s)))}</ul></details>`) : ""}
      ${gone.length ? raw(html`<p class="meta">지난주에는 꼽혔지만 이번 주 빠진 곳: ${gone.map((s) => s.name).join(", ")}</p>`) : ""}
      ${platforms.length ? raw(html`<p class="meta">가게가 아닌 앱·사이트도 꼽혔어요: ${platforms.map((s) => s.name).join(", ")}</p>`) : ""}
      <p class="meta">지난주 대비 표시는 GenRank.com이 주별 기록을 주는 상위 10곳에만 붙어요. 그 밖의 가게는 '주별 기록 없음'으로 적었어요.</p>`;
  return fold({ title: "여러 AI가 함께 꼽은 곳", lead: "점 하나가 AI 한 곳이에요. 많은 AI가 함께 꼽을수록 손님이 어느 AI에 물어도 만날 가능성이 커요.", body, open });
}

function gatewaysCard(m, modelName, open) {
  if (!m.gateways.length) {
    return html`<section class="card"><h2>AI가 답하기 전에 읽은 곳</h2><p class="lead">이번 주 답에는 출처가 달리지 않았어요.</p></section>`;
  }
  const items = m.gateways.map(
    (g) => html`<details class="gate">
      <summary><span class="gl">${g.label}</span><span class="gm">${g.models.map((x) => modelName[x]).join(", ")}</span><span class="gc">AI ${g.models.length}곳 · ${g.pageCount}쪽</span></summary>
      <ul>${g.pages.map((p) => raw(html`<li><a href="${p.url}" target="_blank" rel="noopener nofollow">${p.title || p.domain}</a> <span class="by">${p.domain} · ${p.models.map((x) => modelName[x]).join(", ")}</span></li>`))}</ul>
    </details>`,
  );
  return fold({
    title: "AI가 답하기 전에 읽은 곳",
    lead: "이번 주 답에 달린 출처를 사이트 종류별로 묶었어요. AI마다 읽는 곳이 달라서, 같은 가게도 어떤 AI에는 나오고 어떤 AI에는 안 나와요.",
    body: items.join(""),
    open,
  });
}

function bind(root, m, mine) {
  root.querySelector("[data-act=home]").addEventListener("click", () => go({}));

  const params = readParams();
  root.querySelectorAll("[data-me]").forEach((b) =>
    b.addEventListener("click", () => {
      go({ region: params.region, leaf: params.leaf, me: b.dataset.me }, { replace: false });
      setTimeout(() => document.getElementById("me")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }),
  );

  const filter = root.querySelector("#shop-filter");
  filter?.addEventListener("input", () => {
    const q = filter.value.replace(/\s+/g, "");
    root.querySelectorAll("#shop-list [data-me]").forEach((b) => {
      if (b.dataset.me === "none") return;
      b.hidden = q && !b.textContent.replace(/\s+/g, "").includes(q);
    });
  });

  const recordWeek = () => recordMyWeek(m, mine, params.me);

  root.querySelector("[data-act=more-todo]")?.addEventListener("click", (e) => {
    root.querySelector(".todo")?.classList.add("all");
    e.currentTarget.remove();
  });
  root.querySelectorAll("[data-open]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const box = document.getElementById(a.dataset.open);
      if (!box) return;
      box.open = true;
      box.scrollIntoView({ behavior: "smooth", block: "start" });
    }),
  );

  const todo = root.querySelector(".todo");
  todo?.addEventListener("change", (e) => {
    const box = e.target.closest("input[type=checkbox]");
    if (!box) return;
    const key = todo.dataset.key;
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    saved[box.dataset.i] = box.checked;
    localStorage.setItem(key, JSON.stringify(saved));
    box.closest("li").classList.toggle("done", box.checked);
    recordWeek();
  });

  // 목록에 없는 가게: 이름을 기기에 기억해 두고 매주 원문에서 다시 찾는다
  const nameKey = `name:${m.question.slug}`;
  const form = root.querySelector("#find-form");
  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = root.querySelector("#find-name").value.trim();
    if (name.length < 2) return toast("가게 이름을 두 글자 이상 적어 주세요");
    localStorage.setItem(nameKey, name);
    go({ region: params.region, leaf: params.leaf, me: "none", find: name });
  });
  if (form && !params.find) {
    const remembered = localStorage.getItem(nameKey);
    if (remembered) go({ region: params.region, leaf: params.leaf, me: "none", find: remembered }, { replace: true });
  }

  root.querySelector("[data-act=ics]")?.addEventListener("click", () => {
    downloadIcs({ title: `AI 입소문 점검: ${mine ? mine.name : m.question.text}`, url: linkWithLog(m, mine, params.me) });
    toast("캘린더 파일을 내려받았어요. 열어서 추가해 주세요");
  });
  root.querySelector("[data-act=copy-draft]")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(root.querySelector("#draft").textContent);
      toast("빈칸 목록을 복사했어요. 사실대로 채워 붙여 넣으세요");
    } catch {
      toast("복사하지 못했어요. 글을 길게 눌러 복사해 주세요");
    }
  });
  root.querySelector("[data-act=copy]")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(linkWithLog(m, mine, params.me));
      toast("링크를 복사했어요. 다음 주에 이 링크로 열면 다른 기기에서도 지난 점검과 비교해요");
    } catch {
      toast("복사하지 못했어요. 주소창의 링크를 저장해 주세요");
    }
  });
}

// 지금 주소 + 이 기기의 지난 점검 기록(log=)
function linkWithLog(m, mine, me) {
  const meKey = mine ? mine.slug : me === "none" ? "none" : null;
  const u = new URL(location.href);
  const packed = meKey ? packLog(m, meKey) : "";
  if (packed) u.searchParams.set("log", packed);
  return u.toString();
}
