// 사장님이 고른 "우리 가게" 기준의 점검: 꼽은 AI·빠뜨린 AI, 경쟁 가게, 이번 주 할 일.
// 목록에 없는 가게는 이번 주 AI 답 원문에서 이름을 찾아 준다. 외부 호출 없는 순수 함수.

import { kindLabel, titleFor, namesSite, KINDS, laterFor } from "./sources.js";
import { compareTraits } from "./traits.js";
import { quoteFor } from "./quotes.js";
import { serviceName } from "./insight.js";

// 이 동네·업종에서 꼽힌 가게 가운데 AI가 영업시간을 말하지 않은 곳. 카페·미용실처럼 거의 모두가 그러면(70% 이상)
// 우리 가게만의 문제로 짚지 않는다.
const COMMON_SHARE = 0.7;
export function hoursPeers(shops) {
  const named = shops.filter((s) => s.namedBy.length && !s.platform);
  const silent = named.filter((s) => !s.hoursSaid).length;
  return { of: named.length, silent, common: named.length >= 5 && silent / named.length >= COMMON_SHARE };
}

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
      const page = k.pages.find((p) => p.url === s.url);
      if (page) page.models.push(a.model);
      else k.pages.push({ ...s, models: [a.model] });
    }
  }
  const later = laterFor(market.leafKey);
  const ordered = [...missingKinds.entries()].sort(
    (a, b) => Number(later.has(a[0])) - Number(later.has(b[0])) || b[1].models.size - a[1].models.size,
  );
  for (const [kind, info] of ordered) {
    if (seenKinds.has(kind) || kind === "genrank") continue;
    seenKinds.add(kind);
    const at = atSite(kind, info.pages.sort((x, y) => (y.about?.length ? 1 : 0) - (x.about?.length ? 1 : 0)), [...info.models]);
    todo.push({
      kind,
      label: kindLabel(kind),
      title: at.title,
      text: (KINDS[kind] || KINDS.web).todo,
      models: at.models,
      pageCount: info.urls.size,
      rivalPageCount: info.rivalPages.size,
      pages: at.pages.slice(0, 5).map(pageOut),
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
      title: `${clashes.map((f) => f.key).join("·")} 하나로 맞추기`,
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
  const { hoursSaid } = shop;
  const peers = hoursPeers(market.shops);
  const factGaps = {
    peers,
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
    // 이 업종에서 거의 모두가 그러면 맨 뒤에, 아니면 빠뜨린 AI가 읽은 곳 다음에(모두 꼽았으면 맨 앞에) 둔다
    const at = peers.common ? todo.length : missing.length ? Math.min(1, todo.length) : 0;
    todo.splice(at, 0, {
      kind: "fill-hours",
      title: "요일별 영업시간을 글로 적어 두기",
      label: "AI 답에 빠진 영업시간",
      note: peers.common
        ? `이 동네에서 꼽힌 ${peers.of}곳 중 ${peers.silent}곳이 같아요. 이 업종은 AI가 영업시간을 잘 말하지 않으니 급하지 않아요.`
        : `이 동네에서 꼽힌 ${peers.of}곳 중 ${peers.of - peers.silent}곳은 AI가 영업시간을 말해 줬는데 우리 가게는 빠졌어요.`,
      text: `우리 가게를 꼽은 AI ${present.length}곳 가운데 영업시간을 말한 곳이 없어요. 손님은 AI 답만 보고는 언제 가야 할지 알 수 없어요. 네이버 플레이스와 홈페이지에 요일별 영업시간과 쉬는 날을 글로 적어 두세요.`,
      models: present.map((a) => a.model),
      pageCount: mine.length,
      rivalPageCount: 0,
      pages: mine.slice(0, 5).map(pageOut),
    });
  }
  // 모든 AI가 꼽았으면, AI가 많이 읽는 곳의 정보가 계속 맞는지 지키는 일을 권한다
  if (todo.length < 2) {
    for (const t of gatewayTodo(market)) {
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

// 할 일에 이름을 적을 사이트 하나: 꼽힌 가게 페이지가 있는 곳, 많은 AI가 읽은 곳 순.
// 그 사이트에서 확인된 것(읽은 AI, 페이지, 가게)만 함께 돌려준다.
function topSite(pages) {
  const sites = new Map();
  for (const p of pages) {
    const d = String(p.domain || "").replace(/^(?:www|m|mobile)\./, "");
    if (!d) continue;
    const s = sites.get(d) || { site: d, models: new Set(), shops: new Set(), pages: [] };
    (p.models || []).forEach((x) => s.models.add(x));
    (p.about || []).forEach((x) => s.shops.add(x));
    s.pages.push(p);
    sites.set(d, s);
  }
  return [...sites.values()].sort((a, b) => Number(b.shops.size > 0) - Number(a.shops.size > 0) || b.models.size - a.models.size || b.shops.size - a.shops.size)[0] || null;
}

// 사이트 이름을 단 할 일이면 근거도 그 사이트 것으로 좁힌다
function atSite(kind, pages, models) {
  const top = topSite(pages);
  if (!top || !namesSite(kind)) return { title: titleFor(kind, ""), pages, models };
  return { title: titleFor(kind, top.site), pages: [...top.pages, ...pages.filter((p) => !top.pages.includes(p))], models: [...top.models], sitePages: top.pages };
}

// 사장님이 사실대로 적을 수 있는 말만 권한다("친절", "후기", "분위기" 같은 평가는 스스로 적을 일이 아니다)
const FACTUAL = new Set(["야간", "토요일", "일요일", "공휴일·연중무휴", "24시간", "이른 아침", "예약", "주차", "검진·접종", "가격", "디저트·베이커리", "역 근처", "아이 동반", "반려동물", "1인·프라이빗", "상담", "결제 수단"]);

// 이번 주 AI들이 읽은 그 종류의 페이지 전부(gateways의 pages는 화면용으로 6쪽까지만 남아 있다)
function allPages(market, g) {
  const pages = new Map((market.answers ? [] : g.pages).map((p) => [p.url, p]));
  for (const a of market.answers || []) {
    for (const s of a.sources) {
      if (s.kind !== g.kind) continue;
      const p = pages.get(s.url) || { ...s, about: s.about || [], models: [] };
      p.models.push(a.model);
      pages.set(s.url, p);
    }
  }
  return [...pages.values()].sort((a, b) => b.models.length - a.models.length);
}

// 목록에 없는 가게의 할 일: AI가 읽은 곳마다 "이번 주 꼽힌 가게 가운데 누가 거기 있나"를 함께 준다.
// 두 번째에는 꼽힌 가게 소개에 되풀이된 말을 우리 소개 글에 적는 일을 둔다(근거 문장 포함).
export function todoForAbsent(market) {
  const list = gatewayTodo(market);
  const words = compareTraits(market.shops, null).missing.filter((w) => FACTUAL.has(w.word)).slice(0, 3);
  if (words.length && list.length) {
    list.splice(1, 0, {
      kind: "say-traits",
      label: "소개 글에 되풀이된 말",
      title: `소개 글에 ${words.map((w) => `'${w.word}'`).join(", ")} 적기`,
      note: `AI가 꼽은 가게를 소개할 때 되풀이한 말이에요: ${words.map((w) => `${w.word} ${w.shops}곳`).join(", ")}`,
      text: "우리 가게에도 맞는 내용만 네이버 플레이스와 홈페이지 소개 글에 사실대로 적어 두세요. AI는 다른 가게를 이렇게 소개했어요.",
      examples: words.map((w) => ({ word: w.word, ...w.examples[0] })).filter((x) => x.text),
      models: [],
      pageCount: 0,
      rivalPageCount: 0,
      pages: [],
    });
  }
  return list.slice(0, 3);
}

function gatewayTodo(market) {
  const later = laterFor(market.leafKey);
  const named = new Map(market.shops.filter((s) => s.namedBy.length && !s.platform).map((s) => [s.id, s]));
  return [...market.gateways]
    .filter((g) => g.kind !== "genrank")
    .sort((a, b) => Number(later.has(a.kind)) - Number(later.has(b.kind)))
    .slice(0, 3)
    .map((g) => {
      const all = allPages(market, g);
      const at = atSite(g.kind, all, g.models);
      return {
        kind: g.kind,
        label: g.label,
        title: at.title,
        // 기타 웹은 한곳이 아니라서 적지 않는다. 여기(사이트 이름을 달았으면 그 사이트) 페이지 제목에 이름이 든, 이번 주 꼽힌 가게(많은 AI가 꼽은 순)
        here: g.kind === "web" ? [] : [...new Set((at.sitePages || all).flatMap((p) => p.about))]
          .filter((id) => named.has(id))
          .sort((a, b) => named.get(b).namedBy.length - named.get(a).namedBy.length)
          .map((id) => named.get(id).name),
        text: g.todo,
        models: at.models,
        pageCount: g.pageCount,
        rivalPageCount: all.filter((p) => p.about.length).length,
        pages: at.pages.slice(0, 5).map(pageOut),
      };
    });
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
