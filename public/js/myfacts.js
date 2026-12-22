// 우리 가게 점검표 중 "AI가 말한 우리 가게 정보": 영업 정보 비교(근거 문장 포함), 소개 글에 채울 칸, 특징 말
import { html, raw, factText } from "./ui.js";

// AI가 말한 우리 가게 정보(전화, 주소, 요일별 시간). 엇갈린 항목을 먼저 보여 준다.
export function factsBlock(shop, modelName, gaps) {
  const silent = gaps?.silent?.length
    ? html`<p class="meta">전화·주소·영업시간을 하나도 말하지 않은 AI: ${gaps.silent.map((x) => modelName[x]).join(", ")}</p>`
    : "";
  if (!shop.facts?.length) {
    if (!shop.namedBy.length) return "";
    return html`<p class="notice info">이번 주 우리 가게를 꼽은 AI ${shop.namedBy.length}곳 모두 전화번호, 주소, 영업시간을 말하지 않았어요. 이름만으로는 손님이 언제 어디로 가야 할지 알기 어려워요.</p>`;
  }
  const row = (f) =>
    html`<li class="${f.conflict ? "clash" : ""}">
      <span class="fk">${f.key}${f.conflict ? raw(`<span class="badge down">AI마다 달라요</span>`) : ""}</span>
      <span class="fv">${raw(f.values.map((v) => html`<span class="${f.conflict && v.value === "문 엶" ? "soft" : ""}"><b>${factText(v.value)}</b> <span class="by">${v.models.map((x) => modelName[x]).join(", ")}</span>${f.conflict && v.value === "문 엶" ? raw(` <span class="by">(시간을 말하지 않음, 엇갈림으로 세지 않음)</span>`) : ""}</span>`).join(""))}</span>
      ${raw(proofOf(f, modelName))}
    </li>`;
  // 엇갈린 항목이 있으면 그것만 위에 두고, 엇갈리지 않은 항목은 접어 둔다(휴대폰에서 길지 않게)
  const clash = shop.facts.filter((f) => f.conflict);
  const calm = shop.facts.filter((f) => !f.conflict);
  const list = clash.length
    ? html`<ul class="facts">${raw(clash.map(row).join(""))}</ul>${calm.length ? raw(html`<details class="pages-more"><summary>엇갈리지 않은 정보 ${calm.length}가지 더 보기</summary><ul class="facts">${raw(calm.map(row).join(""))}</ul></details>`) : ""}`
    : html`<ul class="facts">${raw(calm.map(row).join(""))}</ul>`;
  return html`${raw(list)}
    ${raw(silent)}
    <p class="meta">AI 답 원문에서 전화번호, 주소, 요일별 시간을 정해 둔 모양으로 뽑아 모았어요. "AI가 쓴 문장"을 누르면 값을 읽어 낸 원문이 보여요. <a href="https://github.com/pineapplesour/ai-ipsomun/blob/main/docs/fact-audit.md" target="_blank" rel="noopener">AI 답 원문 223개 값과 하나씩 대조한 결과</a>도 공개해 두었어요.</p>`;
}

// 값마다 AI가 실제로 쓴 문장(근거). 엇갈린 항목은 펼쳐 둔다.
function proofOf(f, modelName) {
  const rows = f.values.flatMap((v) => (v.proof || []).map((p) => ({ ...p, value: v.value })));
  if (!rows.length) return "";
  return html`<details class="proof-box" ${f.conflict ? raw("open") : ""}><summary>AI가 쓴 문장</summary>
    ${raw(rows.map((p) => html`<p class="proof"><b>${modelName[p.model] || p.model}</b> → ${factText(p.value)} · "${p.text}"</p>`).join(""))}</details>`;
}

// 소개 글 채울 칸: 엇갈린 정보와 다른 가게 소개에만 있던 말을 사장님이 사실대로 채울 빈칸으로 만든다
export function draftBlock(m, shop) {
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
  return html`<p class="meta">AI끼리 엇갈리거나 AI 답에 빠진 정보, AI가 다른 가게를 소개할 때만 쓴 말을 빈칸으로 모았어요. 사실대로 채워 네이버 플레이스·홈페이지 소개 글에 붙여 넣으세요.</p>
    <pre class="draft" id="draft">${text}</pre>
    <button class="btn secondary small" type="button" data-act="copy-draft">빈칸 목록 복사</button>`;
}

// AI가 다른 가게를 소개할 때 자주 쓴 말
export function traitsBlock(traits, forMe) {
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
