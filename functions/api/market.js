// GET /api/market?region=seoul-mapo&leaf=services-health-pediatrics[&me=가게 slug][&find=목록에 없는 가게 이름]
// GenRank.com 호출: 결과 1 + 기록 1 (+ 우리 가게 기록 1), 모두 6시간 저장
// → 그 지역·업종 질문에 대한 AI 6곳의 답, 꼽힌 가게, 읽은 사이트, GenRank.com이 기록한 모든 주의 변화(week.historyWeeks), 우리 가게 점검
import { genrankGet, GenrankError } from "../_lib/genrank.js";
import { findPair } from "../_lib/catalog.js";
import { buildMarket } from "../_lib/insight.js";
import { json, errorJson } from "../_lib/http.js";
import { loadCatalog } from "../_lib/data.js";

const SIX_HOURS = 60 * 60 * 6;

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const regionSlug = url.searchParams.get("region") || "";
  const leafKey = url.searchParams.get("leaf") || "";
  const me = url.searchParams.get("me") || undefined;
  const find = (url.searchParams.get("find") || "").slice(0, 40) || undefined;

  try {
    // 목록에 있는 조합만 GenRank.com에 묻는다(엉뚱한 요청으로 한도를 쓰지 않게)
    const { catalog } = await loadCatalog(env);
    const pair = findPair(catalog, regionSlug, leafKey);
    if (!pair) throw new GenrankError("고를 수 있는 지역·업종이 아니에요", 400, "UNKNOWN_PAIR");

    const slug = encodeURIComponent(`${leafKey}--${regionSlug}`);
    const optional = (p) => genrankGet(env, p, { maxAgeSeconds: SIX_HOURS }).catch(() => null);
    const [results, history] = await Promise.all([
      genrankGet(env, `/questions/${slug}/results?language=ko`, { maxAgeSeconds: SIX_HOURS }),
      optional(`/questions/${slug}/history?language=ko`),
    ]);
    // 기록 API는 상위 10곳만 주므로, 우리 가게를 고르면 그 가게의 기록을 따로 받는다(답에 나온 가게일 때만)
    const meEntity = me && (results.body.entities || []).find((e) => e.slug === me || e.id === me);
    const meHistory = meEntity
      ? await optional(`/questions/${slug}/history?language=ko&entity=${encodeURIComponent(meEntity.id)}`)
      : null;

    const market = buildMarket(results.body, [history?.body, meHistory?.body], { me, find, leaf: leafKey });
    return json(
      {
        region: { slug: pair.region.slug, label: pair.region.label },
        leaf: pair.leaf,
        ...market,
        data: {
          savedAt: new Date(results.savedAt).toISOString(),
          stale: results.stale,
          staleReason: results.stale ? results.reason || "error" : null,
          historyMissing: !history,
        },
      },
      { maxAge: 300 },
    );
  } catch (err) {
    return errorJson(err);
  }
}

// HEAD 요청도 같은 헤더로 답한다(본문은 런타임이 버린다)
export const onRequestHead = onRequestGet;
