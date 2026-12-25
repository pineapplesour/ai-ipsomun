// 첫 화면: 지역과 업종을 고른다.
import { api, go, loadCatalog } from "./app.js";
import { html, raw, esc, weekLabel, factText } from "./ui.js";

const EXAMPLES = [
  { label: "마포 소아과", region: "seoul-mapo", leaf: "services-health-pediatrics" },
  { label: "부산 카페", region: "busan", leaf: "places-cafes" },
  { label: "송파 동물병원", region: "seoul-songpa", leaf: "services-pets-vets" },
  { label: "강남 미용실", region: "seoul-gangnam", leaf: "services-beauty-hair" },
];

export function renderHome(root) {
  root.dataset.view = "home";
  root.dataset.key = "";
  root.innerHTML = html`
    <section class="card hero">
      <h1>AI가 손님에게 우리 가게 <em>주소·영업시간</em>을 맞게 말하고 있을까요?</h1>
      <div class="versus" id="versus" aria-live="polite"><p class="vq">이번 주 AI 답을 견주어 보고 있어요…</p></div>
      <p>손님이 "마포 소아과 추천해 줘"라고 물었을 때 AI 6곳이 우리 가게를 꼽는지, 정보를 서로 다르게 말하지는 않는지 GenRank.com의 매주 측정 자료로 찾아 이번 주 고칠 곳을 골라 드려요.</p>

      <form id="pick" autocomplete="off">
        <div class="field">
          <label for="region">우리 가게가 있는 곳</label>
          <input class="input" id="region" placeholder="불러오는 중…" disabled role="combobox" aria-expanded="false" aria-controls="region-list" aria-autocomplete="list">
          <ul class="suggest" id="region-list" role="listbox" hidden></ul>
        </div>
        <div class="field">
          <label for="leaf">업종</label>
          <select class="input" id="leaf" disabled><option>먼저 지역을 골라 주세요</option></select>
        </div>
        <div class="cta"><button class="btn" id="go" type="submit" disabled>우리 동네 AI 답 보기</button></div>
        <div class="notice error" id="home-error" hidden></div>
      </form>

      <div class="examples">
        <p>예시로 먼저 보기</p>
        <div class="chips">
          ${EXAMPLES.map((e) => raw(html`<button class="chip" type="button" data-r="${e.region}" data-c="${e.leaf}">${e.label}</button>`))}
        </div>
      </div>
      <div class="preview" id="preview" hidden></div>
    </section>

    <details class="card fold" id="how" ${matchMedia("(min-width: 720px)").matches ? raw("open") : ""}>
      <summary><h2>이렇게 점검해요</h2><p class="lead">매주 월요일 5분이면 돼요.</p></summary>
      <ol class="steps">
        <li><span class="n">1</span><div><b>AI 6곳의 이번 주 답을 봐요</b><span>"마포 소아과 추천해 줘"에 AI마다 어떤 곳을 꼽았는지, 몇 곳이 같은 가게를 꼽았는지 보여요.</span></div></li>
        <li><span class="n">2</span><div><b>우리 가게를 골라요</b><span>꼽아 준 AI와 빠뜨린 AI, AI마다 다르게 말한 영업시간·전화·주소와 그 문장, GenRank.com이 측정한 주마다의 변화가 나와요.</span></div></li>
        <li><span class="n">3</span><div><b>이번 주 할 일을 챙겨요</b><span>우리 가게를 빠뜨린 AI가 읽은 사이트(네이버 플레이스, 블로그, 업종 정보 사이트…)를 열어 우리 가게 정보부터 확인해요.</span></div></li>
      </ol>
    </details>

    <footer class="note">
      <p>AI가 꼽은 횟수는 가게의 실력이나 매출 순위가 아니에요. AI가 답을 만들 때 무엇을 읽었는지 보여 줄 뿐이에요.</p>
      <p>출처: <a href="https://www.genrank.com/ko-kr/r" target="_blank" rel="noopener">GenRank.com 지역 지수</a> · <a href="https://www.genrank.com/methodology" target="_blank" rel="noopener">측정 방법</a></p>
    </footer>
  `;

  bindChips(root);
  setupForm(root);
  showPreview(root);
}

// 첫 화면 미리보기: 서버(/api/spotlight)가 예시 8곳을 훑어 이번 주 AI끼리 영업 정보가 엇갈린 가게가 있는 곳을 앞에 둔다.
// 엇갈림은 드물고 빠진 영업시간은 흔하므로 둘 다 실제 가게 하나씩으로 보여 준다.
async function showPreview(root) {
  const box = root.querySelector("#preview");
  let spot;
  try {
    spot = await api("/api/spotlight");
  } catch {
    root.querySelector("#versus").hidden = true;
    return; // 미리보기는 없어도 쓰는 데 지장이 없다(예시 버튼은 그대로 쓸 수 있다)
  }
  const ok = spot.examples.filter((x) => !x.failed);
  // 예시 버튼을 엇갈림 있는 곳부터 다시 그린다. 엇갈림이 없으면 영업시간이 빠진 가게 수를 적는다
  root.querySelector(".examples .chips").innerHTML = ok
    .map((e) => {
      const tag = e.clash.length ? `엇갈림 ${e.clash.length}` : e.silentHours && !e.silentCommon ? `시간 빠짐 ${e.silentHours}/${e.named}` : "";
      return html`<button class="chip${e.clash.length ? " hot" : ""}" type="button" data-r="${e.region}" data-c="${e.leaf}">${e.label}${tag ? raw(` <span class="dot${e.clash.length ? "" : " calm"}">${tag}</span>`) : ""}</button>`;
    })
    .join("");
  bindChips(root);

  const clashAt = ok.find((x) => x.clash.length);
  const clash = clashAt?.clash[0];
  // 꼽은 AI가 가장 많은데 시간 이야기가 없는 가게
  const quietAt = ok.filter((x) => x.silentTop && !x.silentCommon && x !== clashAt).sort((a, b) => b.silentTop.n - a.silentTop.n)[0];
  const quiet = quietAt?.silentTop;
  const cards = [];
  if (quiet) {
    cards.push(html`<div class="find-card"><b class="k">빠진 영업시간</b>
      <p><b>${quiet.name}</b> (${quietAt.label})<br>AI ${quiet.n}곳이 꼽았는데 영업시간을 말한 AI는 없어요.</p>
      <button class="btn secondary small" type="button" data-r="${quietAt.region}" data-c="${quietAt.leaf}" data-m="${quiet.slug}">점검표 보기</button></div>`);
  }
  const versus = root.querySelector("#versus");
  versus.hidden = !clash;
  if (clash) {
    versus.innerHTML = html`<p class="vq">이번 주 실제 답 · ${clash.name}의 ${clash.key}</p>
      <div class="vs">${clash.values.map((v) => raw(html`<div><span>${v.models.join(", ")}</span><b>${factText(v.value)}</b></div>`))}</div>
      <button class="vlink" type="button" data-r="${clashAt.region}" data-c="${clashAt.leaf}" data-m="${clash.slug}">근거 문장과 고칠 곳 보기</button>`;
  }
  box.innerHTML = html`
    <p class="pq">이번 주 예시 ${ok.length}곳을 미리 점검했어요</p>
    ${spot.hours.named ? raw(html`<p class="tally">AI가 영업시간을 곧잘 말하는 예시 ${spot.hours.labels.length}곳에서도, 꼽힌 가게 ${spot.hours.named}곳 중 <em>${spot.hours.silent}곳</em>은 어느 AI도 영업시간을 말하지 않았어요.</p>`) : ""}
    <div class="find-cards">${cards.map(raw)}</div>
    <p class="src">시간 이야기가 한마디라도 있으면 뺀 수예요${spot.hoursCommon.named ? `. ${spot.hoursCommon.labels.join("·")}는 거의 모두(${spot.hoursCommon.named}곳 중 ${spot.hoursCommon.silent}곳) 그래서 따로 셌어요` : ""} · 측정 주 ${weekLabel(spot.week)} · 출처: GenRank.com</p>`;
  box.hidden = false;
  root.querySelectorAll("#preview button, #versus button").forEach((b) => b.addEventListener("click", () => go({ region: b.dataset.r, leaf: b.dataset.c, me: b.dataset.m })));
}

function bindChips(root) {
  root.querySelectorAll(".examples .chip").forEach((b) =>
    b.addEventListener("click", () => go({ region: b.dataset.r, leaf: b.dataset.c })),
  );
}

async function setupForm(root) {
  const input = root.querySelector("#region");
  const list = root.querySelector("#region-list");
  const leafSel = root.querySelector("#leaf");
  const btn = root.querySelector("#go");
  const errBox = root.querySelector("#home-error");
  let catalog;
  let chosen = null;
  let active = -1;

  try {
    catalog = await loadCatalog();
  } catch (err) {
    errBox.hidden = false;
    errBox.textContent = `지역 목록을 불러오지 못했어요. ${err.message}. 위의 예시는 눌러 볼 수 있어요.`;
    input.placeholder = "지금은 고를 수 없어요";
    return;
  }
  input.disabled = false;
  input.placeholder = "예: 마포, 해운대, 수원, 제주";

  const norm = (s) => s.replace(/\s+/g, "").toLowerCase();
  function matches(q) {
    const n = norm(q);
    if (!n) return catalog.regions.slice(0, 12);
    return catalog.regions
      .filter((r) => [r.label, r.name, ...(r.aliases || [])].some((t) => norm(t).includes(n)))
      .slice(0, 20);
  }

  function showList() {
    const items = matches(input.value);
    active = -1;
    if (!items.length) {
      list.innerHTML = `<li><button type="button" disabled>아직 측정하지 않는 지역이에요</button></li>`;
    } else {
      list.innerHTML = items
        .map(
          (r, i) =>
            `<li><button type="button" role="option" id="opt-${i}" data-slug="${esc(r.slug)}">${esc(r.label)}<span class="muted">업종 ${r.leaves.length}개</span></button></li>`,
        )
        .join("");
    }
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }
  function hideList() {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
  }

  function choose(slug) {
    chosen = catalog.regions.find((r) => r.slug === slug) || null;
    if (!chosen) return;
    input.value = chosen.label;
    hideList();
    const groups = new Map();
    for (const l of chosen.leaves) {
      if (!groups.has(l.group)) groups.set(l.group, []);
      groups.get(l.group).push(l);
    }
    leafSel.innerHTML =
      `<option value="">업종을 골라 주세요</option>` +
      [...groups.entries()]
        .map(
          ([g, ls]) =>
            `<optgroup label="${esc(g)}">${ls.map((l) => `<option value="${esc(l.key)}">${esc(l.name)}</option>`).join("")}</optgroup>`,
        )
        .join("");
    leafSel.disabled = false;
    btn.disabled = true;
    leafSel.focus();
  }

  input.addEventListener("focus", showList);
  input.addEventListener("input", () => {
    chosen = null;
    leafSel.disabled = true;
    btn.disabled = true;
    showList();
  });
  input.addEventListener("keydown", (e) => {
    const opts = [...list.querySelectorAll("button[data-slug]")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!opts.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
      opts.forEach((o, i) => o.setAttribute("aria-selected", String(i === active)));
      input.setAttribute("aria-activedescendant", opts[active].id);
    } else if (e.key === "Enter") {
      if (!list.hidden && opts.length) {
        e.preventDefault();
        choose(opts[Math.max(active, 0)].dataset.slug);
      }
    } else if (e.key === "Escape") hideList();
  });
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-slug]");
    if (b) choose(b.dataset.slug);
  });
  input.addEventListener("blur", () => setTimeout(hideList, 100));
  leafSel.addEventListener("change", () => (btn.disabled = !leafSel.value));
  root.querySelector("#pick").addEventListener("submit", (e) => {
    e.preventDefault();
    if (chosen && leafSel.value) go({ region: chosen.slug, leaf: leafSel.value });
  });
}
