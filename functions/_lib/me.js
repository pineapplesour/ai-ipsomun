// 사장님이 고른 "우리 가게" 기준의 점검: 꼽은 AI·빠뜨린 AI, 경쟁 가게, 이번 주 할 일.
// 목록에 없는 가게는 이번 주 AI 답 원문에서 이름을 찾아 준다. 외부 호출 없는 순수 함수.

import { kindLabel, KINDS, laterFor } from "./sources.js";
import { compareTraits } from "./traits.js";
import { quoteFor } from "./quotes.js";
import { serviceName } from "./insight.js";

export function buildMe(market, meIdOrSlug) {
  const shop = market.shops.find((s) => s.id === meIdOrSlug || s.slug === meIdOrSlug);
  if (!shop) return { found: false, todo: todoForAbsent(market), traits: compareTraits(market.shops, null) };

  const missing = market.answers.filter((a) => a.ok && !shop.namedBy.includes(a.model));
  const present = market.answers.filter((a) => a.ok && shop.namedBy.includes(a.model));

  // 우리 가게를 뺀 AI들이 대신 꼽은 가게
  const rivalsCount = new Map();
  const platformIds = new Set(market.shops.filter((s) => s.platform).map((s) => s.id));
  for (const a of missing) for (const s of a.shops) {
    if (!platformIds.has(s.id)) rivalsCount.set(s.id, (rivalsCount.get(s.id) || 0) + 1);
  }
  const rivals = [...rivalsCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, count]) => ({ id, count }));

  // 우리 가게를 뺀 AI들이 읽은 길목 → 할 일
  const todo = [];
  const seenKinds = new Set();
  const missingKinds = new Map();
  for (const a of missing) {
    for (const s of a.sources) {
      if (!missingKinds.has(s.kind)) missingKinds.set(s.kind, { models: new Set(), pages: [], urls: new Set(), rivalPages: new Set() });
      const k = missingKinds.get(s.kind);
      k.models.add(a.model);
      k.urls.add(s.url);
      if ((s.about || []).some((id) => id !== shop.id)) k.rivalPages.add(s.url);
      if (!k.pages.some((p) => p.url === s.url)) k.pages.push(s);
    }
  }
  const later = laterFor(market.leafKey);
  const ordered = [...missingKinds.entries()].sort(
    (a, b) => Number(later.has(a[0])) - Number(later.has(b[0])) || b[1].models.size - a[1].models.size,
  );
  for (const [kind, info] of ordered) {
    if (seenKinds.has(kind) || kind === "genrank") continue;
    seenKinds.add(kind);
    todo.push({
      kind,
      label: kindLabel(kind),
      text: (KINDS[kind] || KINDS.web).todo,
      models: [...info.models],
      pageCount: info.urls.size,
      rivalPageCount: info.rivalPages.size,
      pages: info.pages
        .sort((x, y) => (y.about?.length ? 1 : 0) - (x.about?.length ? 1 : 0))
        .slice(0, 5)
        .map(pageOut),
    });
    if (todo.length >= 3) break;
  }

  // AI끼리 엇갈린 영업 정보가 있으면 가장 먼저 바로잡을 일로 둔다
  const clashes = shop.facts.filter((f) => f.conflict);
  if (clashes.length) {
    const models = [...new Set(clashes.flatMap((f) => f.values.flatMap((v) => v.models)))];
    const pages = [];
    for (const a of market.answers) {
      if (!models.includes(a.model)) continue;
      for (const s of a.sources) if (!pages.some((p) => p.url === s.url)) pages.push(s);
    }
    // 우리 가게를 다룬 페이지가 있으면 그것만, 없으면 그 AI들이 읽은 페이지 몇 개를 보여 준다
    const aboutMe = pages.filter((p) => (p.about || []).includes(shop.id));
    if (aboutMe.length) pages.splice(0, pages.length, ...aboutMe);
    else pages.splice(3);
    todo.unshift({
      kind: "fix-facts",
      label: `엇갈린 ${clashes.map((f) => f.key).join("·")} 정보`,
      text: `AI마다 우리 가게 ${clashes.map((f) => f.key).join(", ")} 정보를 다르게 말해요. 아래 값 중 실제와 다른 쪽을 말한 AI가 읽은 페이지에서 우리 가게 정보를 고치고, 네이버 플레이스와 홈페이지의 정보도 같은지 맞춰 주세요.`,
      values: clashes.map((f) => ({
        key: f.key,
        said: f.values.map((v) => ({ value: v.value, models: v.models.map((m) => serviceName(m)) })),
      })),
      // 엇갈린 값을 말한 AI(이 AI들이 읽은 페이지가 아래 pages)
      models,
      pageCount: pages.length,
      rivalPageCount: 0,
      pages: pages.slice(0, 5).map(pageOut),
    });
  }
  // 꼽은 AI는 있는데 아무도 영업시간을 말하지 않았으면, 시간을 적어 두는 일을 앞에 둔다
  const DAY_KEYS = /요일|평일|공휴일|매일/;
  const hoursSaid = shop.facts.some((f) => DAY_KEYS.test(f.key));
  const factGaps = {
    hours: !hoursSaid,
    phone: !shop.facts.some((f) => f.key === "전화"),
    address: !shop.facts.some((f) => f.key === "주소"),
    silent: present.map((a) => a.model).filter((mm) => !shop.facts.some((f) => f.values.some((v) => v.models.includes(mm)))),
  };
  if (present.length && !hoursSaid && !clashes.length) {
    const mine = [];
    for (const a of market.answers) for (const s2 of a.sources) {
      if ((s2.about || []).includes(shop.id) && !mine.some((p) => p.url === s2.url)) mine.push(s2);
    }
    // 빠뜨린 AI가 있으면 그 AI가 읽은 곳을 먼저, 모두 꼽았으면 영업시간 채우기를 먼저
    todo.splice(missing.length ? Math.min(1, todo.length) : 0, 0, {
      kind: "fill-hours",
      label: "AI 답에 빠진 영업시간",
      text: `우리 가게를 꼽은 AI ${present.length}곳 가운데 영업시간을 말한 곳이 없어요. 손님은 AI 답만 보고는 언제 가야 할지 알 수 없어요. 네이버 플레이스와 홈페이지에 요일별 영업시간과 쉬는 날을 글로 적어 두세요.`,
      models: present.map((a) => a.model),
      pageCount: mine.length,
      rivalPageCount: 0,
      pages: mine.slice(0, 5).map(pageOut),
    });
  }
  // 모든 AI가 꼽았으면, AI가 많이 읽는 곳의 정보가 계속 맞는지 지키는 일을 권한다
  if (todo.length < 2) {
    for (const t of todoForAbsent(market)) {
      if (todo.length >= 3) break;
      if (!todo.some((x) => x.kind === t.kind)) todo.push({ ...t, keep: true });
    }
  }

  // AI가 읽은 페이지 중 우리 가게를 다룬 페이지
  const myPages = [];
  for (const a of market.answers) for (const s of a.sources) {
    if ((s.about || []).includes(shop.id) && !myPages.some((p) => p.url === s.url)) myPages.push(pageOut(s));
  }

  // 지난주와 비교해 새로 꼽은 AI, 빠뜨린 AI
  const moved = shop.lastWeek
    ? {
        week: shop.lastWeek.week,
        count: shop.lastWeek.models.length,
        now: shop.namedBy.length,
        added: shop.namedBy.filter((x) => !shop.lastWeek.models.includes(x)),
        dropped: shop.lastWeek.models.filter((x) => !shop.namedBy.includes(x)),
      }
    : null;

  return {
    found: true,
    id: shop.id,
    moved,
    present: present.map((a) => a.model),
    missing: missing.map((a) => a.model),
    rivals,
    todo,
    myPages: myPages.slice(0, 5),
    factGaps,
    traits: compareTraits(market.shops, shop.id),
  };
}

export function pageOut({ url, title, domain, about }) {
  return { url, title, domain, about: about || [] };
}

export function todoForAbsent(market) {
  const later = laterFor(market.leafKey);
  return [...market.gateways]
    .filter((g) => g.kind !== "genrank")
    .sort((a, b) => Number(later.has(a.kind)) - Number(later.has(b.kind)))
    .slice(0, 3)
    .map((g) => ({
      kind: g.kind,
      label: g.label,
      text: g.todo,
      models: g.models,
      pageCount: g.pageCount,
      rivalPageCount: g.pages.filter((p) => p.about.length).length,
      pages: g.pages.slice(0, 5).map(pageOut),
    }));
}

// 목록에 없는 가게 이름을 이번 주 AI 답 원문에서 찾는다(띄어쓰기는 무시)
export function findInAnswers(results, market, rawName) {
  const name = String(rawName || "").trim().slice(0, 40);
  const squash = (t) => String(t || "").replace(/\s+/g, "");
  const key = squash(name);
  if (key.length < 2) return { name, entity: null, answers: [] };
  const entity = market.shops.find((s) => squash(s.name).includes(key) || (key.length >= 3 && key.includes(squash(s.name))));
  const answers = [];
  // 답 본문에는 없어도 AI가 답하기 전에 읽은 페이지 제목·주소에 이름이 든 경우: 읽고도 꼽지 않은 페이지
  const pages = new Map();
  for (const r of results.responses || []) {
    if (r.status !== "ok") continue;
    if (squash(r.response_text).includes(key)) answers.push({ model: r.model_id, text: quoteFor(r.response_text, name) });
    for (const c of r.citations || []) {
      if (!c.url || !squash(c.title).includes(key)) continue;
      const page = pages.get(c.url) || { url: c.url, title: c.title || "", domain: c.domain || "", models: [] };
      if (!page.models.includes(r.model_id)) page.models.push(r.model_id);
      pages.set(c.url, page);
    }
  }
  return {
    name,
    entity: entity ? { id: entity.id, slug: entity.slug, name: entity.name } : null,
    answers,
    pages: [...pages.values()].slice(0, 8),
  };
}
