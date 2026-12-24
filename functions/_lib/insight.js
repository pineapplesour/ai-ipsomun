// GenRank.com 질문 응답(results)과 기록(history)을 사장님이 읽는 점검표로 바꾼다.
// 외부 호출이 없는 순수 함수만 둔다. 테스트: test/insight.test.js

import { kindOf, kindLabel, KINDS } from "./sources.js";
import { compareFacts, mentionsHours } from "./facts.js";
import { quoteFor, nameVariants, cutAtOthers, linesWith } from "./quotes.js";
import { buildMe, findInAnswers } from "./me.js";

export { quoteFor, buildMe, findInAnswers };

// 화면에 쓰는 AI 서비스 이름. GenRank.com 공모전 페이지의 표기를 따른다.
const SERVICE_NAMES = [
  [/naver-ai-overview/, "네이버 AI 브리핑"],
  [/naver-ai-mode/, "네이버 AI탭"],
  [/google-ai-overview/, "구글 AI 개요"],
  [/google-ai-mode/, "구글 AI 모드"],
  [/^openai\//, "ChatGPT"],
  [/^anthropic\//, "Claude"],
  [/^google\/gemini/, "Gemini"],
  [/bing-copilot/, "Copilot"],
];

// 답에 가게 대신 예약 앱·정보 사이트 이름이 나올 때가 있다. 가게 목록과 경쟁 가게에서는 따로 둔다.
const PLATFORMS = /^(똑닥|클레|굿닥|모두닥|캐시닥|닥터나우|강남언니|바비톡|여신티켓|카카오헤어샵|네이버 ?예약|네이버 ?지도|네이버 ?플레이스|카카오맵|카카오 ?예약|캐치테이블|테이블링|다이닝코드|망고플레이트|식신|야놀자|여기어때|숨고|당근|당근마켓|크몽|오늘의집|에어비앤비|구글 ?지도|인스타그램|유튜브|배달의민족|요기요|쿠팡이츠)$/i;

export function isPlatform(name) {
  return PLATFORMS.test(String(name || "").trim());
}

// GenRank.com 이름에 "A; B"처럼 별칭이 붙어 오면 첫 이름만 보여 준다
export function displayName(name) {
  return String(name || "").split(/\s*;\s*/)[0] || "(이름 없음)";
}

export function serviceName(modelId, fallback) {
  for (const [re, name] of SERVICE_NAMES) if (re.test(modelId)) return name;
  return fallback || modelId;
}

// ---------- 가게(엔티티) 집계 ----------

function weekCountsFromHistory(histories, modelIds, thisWeek) {
  // 주마다 "지금 측정하는 AI 중 몇 곳이 그 가게를 꼽았나".
  // 기록 API는 기본으로 상위 10곳만 주므로, 기록이 있는 가게(covered)만 막대를 그린다.
  // 측정 주보다 늦은 주(아직 결과에 반영되지 않은 주)는 잘라 낸다.
  const weeks = new Set();
  const covered = new Set();
  const counts = new Map(); // entityId → Map(week → count)
  const panel = new Set(modelIds);
  for (const history of histories) {
    for (const p of history?.points || []) {
      if (!panel.has(p.model_id)) continue;
      if (thisWeek && p.week_start > thisWeek) continue;
      weeks.add(p.week_start);
      covered.add(p.entity_id);
      if (!p.mentioned) continue;
      if (!counts.has(p.entity_id)) counts.set(p.entity_id, new Map());
      const m = counts.get(p.entity_id);
      const key = `${p.week_start}|${p.model_id}`;
      if (m.has(key)) continue; // 두 기록에 같은 점이 있으면 한 번만
      m.set(key, true);
      m.set(p.week_start, (m.get(p.week_start) || 0) + 1);
      if (!m.has(`models|${p.week_start}`)) m.set(`models|${p.week_start}`, []);
      m.get(`models|${p.week_start}`).push(p.model_id);
    }
  }
  const sortedWeeks = [...weeks].sort();
  return {
    weeks: sortedWeeks,
    // 지난주에 그 가게를 꼽은 AI 목록(기록이 없으면 null)
    modelsBefore(id) {
      if (!covered.has(id)) return null;
      const prev = sortedWeeks.filter((w) => w < thisWeek).at(-1);
      if (!prev) return null;
      return { week: prev, models: counts.get(id)?.get(`models|${prev}`) || [] };
    },
    trendOf(id, namedNow) {
      if (!covered.has(id)) return null;
      const m = counts.get(id) || new Map();
      return sortedWeeks.map((w) => ({ week: w, count: w === thisWeek ? namedNow : m.get(w) || 0 }));
    },
  };
}

function trendLabel(points, thisWeek) {
  if (!points || points.length < 2) return null;
  const prev = points.filter((p) => p.week < thisWeek).at(-1);
  if (!prev) return null;
  const now = points.find((p) => p.week === thisWeek)?.count ?? 0;
  if (prev.count === 0 && now > 0) return { kind: "new", diff: now };
  if (now === 0 && prev.count > 0) return { kind: "gone", diff: -prev.count };
  if (now > prev.count) return { kind: "up", diff: now - prev.count };
  if (now < prev.count) return { kind: "down", diff: now - prev.count };
  return { kind: "same", diff: 0 };
}

// ---------- 메인: 시장(지역 × 업종) 점검 ----------

// history: 기록 응답 하나 또는 여러 개(상위 10곳 기록 + 우리 가게 기록)
export function buildMarket(results, history, opts = {}) {
  if (!results || !Array.isArray(results.responses)) {
    throw new Error("GenRank.com 응답 형식이 예상과 달라요");
  }
  const models = (results.models || []).map((m) => ({
    id: m.model_id,
    name: serviceName(m.model_id, m.name),
    product: m.name,
    weight: m.weight,
  }));
  models.sort((a, b) => b.weight - a.weight);
  const modelIds = models.map((m) => m.id);
  const weekStart = results.week_start || results.meta?.week_start;

  const byModel = new Map(results.responses.map((r) => [r.model_id, r]));

  // 이번 주 답변
  const answers = models.map((m) => {
    const r = byModel.get(m.id);
    if (!r || r.status !== "ok") {
      return { model: m.id, ok: false, shops: [], sources: [] };
    }
    const shops = (r.entities || [])
      .filter((e) => !e.role || e.role === "answer")
      .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
      .map((e) => ({ id: e.id, rank: e.rank }));
    const sources = dedupeSources(r.citations || []);
    return { model: m.id, ok: true, shops, sources };
  });

  // 4주 누적(cells_4w): 가게 × AI 언급 횟수
  const cells = results.cells_4w?.cells || [];
  const fourWeeks = new Map();
  for (const c of cells) {
    if (!modelIds.includes(c.model_id)) continue;
    const cur = fourWeeks.get(c.entity_id) || { mentions: 0, trials: 0 };
    cur.mentions += c.mentions || 0;
    cur.trials += c.trials || 0;
    fourWeeks.set(c.entity_id, cur);
  }

  const entityIndex = new Map((results.entities || []).map((e) => [e.id, e]));
  for (const a of answers) for (const s of a.shops) {
    if (!entityIndex.has(s.id)) entityIndex.set(s.id, { id: s.id, name: "(이름 없음)", slug: s.id });
  }

  const allIds = [...entityIndex.keys()];
  const histories = (Array.isArray(history) ? history : [history]).filter(Boolean);
  const { weeks, trendOf, modelsBefore } = weekCountsFromHistory(histories, modelIds, weekStart);

  const shops = allIds.map((id) => {
    const e = entityIndex.get(id);
    const namedBy = answers.filter((a) => a.shops.some((s) => s.id === id));
    const ranks = Object.fromEntries(
      namedBy.map((a) => [a.model, a.shops.find((s) => s.id === id).rank]),
    );
    const weightShare = namedBy.reduce(
      (sum, a) => sum + (models.find((m) => m.id === a.model)?.weight || 0),
      0,
    );
    const otherNames = (self) => allIds.filter((x) => x !== self).map((x) => entityIndex.get(x)?.name || "");
    const othersIn = (a) => a.shops.filter((x) => x.id !== id).map((x) => entityIndex.get(x.id)?.name || "");
    const quoteIn = (a, len) => quoteFor(byModel.get(a.model)?.response_text, e.name, len, othersIn(a));
    const quotes = namedBy.map((a) => ({ model: a.model, text: quoteIn(a) })).filter((q) => q.text);
    // 영업 정보 비교는 조금 더 긴 문단으로 한다
    // 앱·사이트(예약 앱, 지도 등)는 영업 정보가 없으니 비교하지 않는다. 그 문단의 시간은 다른 병원 이야기다.
    const facts = isPlatform(displayName(e.name))
      ? []
      : compareFacts(namedBy.map((a) => ({ model: a.model, text: cutAtOthers(quoteIn(a, 400), e.name, otherNames(id)) })).filter((q) => q.text));
    // 꼽은 AI 가운데 이 가게의 시간 이야기를 한마디라도 한 AI가 있나(소개 문단 + 이름이 나온 모든 줄)
    const hoursSaid = namedBy.some((a) => {
      const text = byModel.get(a.model)?.response_text;
      return mentionsHours(quoteIn(a, 400)) || linesWith(text, e.name).some(mentionsHours);
    });
    const points = trendOf(id, namedBy.length);
    const fw = fourWeeks.get(id) || { mentions: 0, trials: 0 };
    return {
      id,
      slug: e.slug,
      name: displayName(e.name),
      platform: isPlatform(displayName(e.name)),
      namedBy: namedBy.map((a) => a.model),
      ranks,
      weightShare: round(weightShare, 3),
      mentions4w: fw.mentions,
      trials4w: fw.trials,
      trend: points,
      lastWeek: modelsBefore(id),
      change: trendLabel(points, weekStart),
      quotes,
      facts,
      hoursSaid,
      factClash: facts.filter((f) => f.conflict).map((f) => f.key),
    };
  });

  shops.sort(
    (a, b) =>
      b.namedBy.length - a.namedBy.length ||
      b.weightShare - a.weightShare ||
      b.mentions4w - a.mentions4w ||
      a.name.localeCompare(b.name, "ko"),
  );

  tagPagesWithShops(answers, shops, entityIndex);

  const changes = {
    entered: shops.filter((s) => s.change?.kind === "new").map((s) => s.id),
    left: shops.filter((s) => s.change?.kind === "gone").map((s) => s.id),
  };

  const market = {
    question: {
      slug: results.question?.slug,
      text: results.question?.text,
      status: results.question?.status,
    },
    week: {
      start: weekStart,
      measuredAt: results.meta?.measured_at || null,
      methodology: results.methodology_version || results.meta?.methodology_version,
      historyWeeks: weeks,
    },
    models,
    answers,
    shops,
    changes,
    gateways: buildGateways(answers, models),
    summary: summarize(shops, answers, models),
  };

  // 업종 key(예: services-pets-vets): 업종에 맞지 않는 할 일을 뒤로 미룰 때 쓴다
  if (opts.leaf) market.leafKey = opts.leaf;
  if (opts.me) market.me = buildMe(market, opts.me);
  if (opts.find) market.found = findInAnswers(results, market, opts.find);
  return market;
}

// 인용 페이지 제목에 가게 이름이 들어 있으면 "그 가게를 다룬 페이지"로 표시한다.
// 기타 웹 문서 중 한 가게만 다룬 페이지는 "가게별 소개 페이지"로 따로 묶는다.
function tagPagesWithShops(answers, shops, entityIndex) {
  const names = shops.map((s) => ({ id: s.id, variants: nameVariants(entityIndex.get(s.id)?.name || s.name) }));
  for (const a of answers) {
    for (const src of a.sources) {
      const title = src.title || "";
      src.about = names.filter((n) => n.variants.some((v) => title.includes(v))).map((n) => n.id);
      if (src.kind === "web" && src.about.length === 1) src.kind = "shop-page";
    }
  }
}

function dedupeSources(citations) {
  const seen = new Map();
  for (const c of citations) {
    const key = c.url || c.domain;
    if (!key || seen.has(key)) continue;
    seen.set(key, {
      domain: c.domain,
      url: c.url,
      title: c.title || null,
      kind: kindOf(c.domain, c.type),
    });
  }
  return [...seen.values()];
}

// 길목: 어떤 종류의 사이트를 어느 AI가 읽었나
function buildGateways(answers, models) {
  const kinds = new Map();
  for (const a of answers) {
    for (const s of a.sources) {
      if (!kinds.has(s.kind)) kinds.set(s.kind, { kind: s.kind, label: kindLabel(s.kind), models: new Set(), pages: new Map() });
      const g = kinds.get(s.kind);
      g.models.add(a.model);
      const page = g.pages.get(s.url) || { url: s.url, domain: s.domain, title: s.title, about: s.about || [], models: new Set() };
      page.models.add(a.model);
      g.pages.set(s.url, page);
    }
  }
  const weightOf = (id) => models.find((m) => m.id === id)?.weight || 0;
  return [...kinds.values()]
    .map((g) => ({
      kind: g.kind,
      label: g.label,
      todo: (KINDS[g.kind] || KINDS.web).todo,
      models: [...g.models].sort((a, b) => weightOf(b) - weightOf(a)),
      weightShare: round([...g.models].reduce((s, id) => s + weightOf(id), 0), 3),
      pages: [...g.pages.values()]
        .map((p) => ({ ...p, models: [...p.models] }))
        .sort((a, b) => b.models.length - a.models.length)
        .slice(0, 6),
      pageCount: g.pages.size,
    }))
    .sort((a, b) => b.models.length - a.models.length || b.weightShare - a.weightShare);
}

function summarize(shops, answers, models) {
  const okAnswers = answers.filter((a) => a.ok);
  const named = shops.filter((s) => s.namedBy.length > 0 && !s.platform);
  const agreedByAll = named.filter((s) => s.namedBy.length === okAnswers.length && okAnswers.length > 1);
  const onlyOne = named.filter((s) => s.namedBy.length === 1);
  // 두 AI가 꼽은 가게가 얼마나 겹치나(평균 자카드 유사도)
  let pairs = 0;
  let overlap = 0;
  for (let i = 0; i < okAnswers.length; i++) {
    for (let j = i + 1; j < okAnswers.length; j++) {
      const a = new Set(okAnswers[i].shops.map((s) => s.id));
      const b = new Set(okAnswers[j].shops.map((s) => s.id));
      const union = new Set([...a, ...b]).size;
      if (!union) continue;
      const inter = [...a].filter((x) => b.has(x)).length;
      overlap += inter / union;
      pairs += 1;
    }
  }
  return {
    answered: okAnswers.length,
    panel: models.length,
    namedShops: named.length,
    agreedByAll: agreedByAll.map((s) => s.id),
    namedByOne: onlyOne.length,
    overlap: pairs ? round(overlap / pairs, 3) : null,
  };
}

// ---------- 우리 가게 ----------

function round(n, d) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}
