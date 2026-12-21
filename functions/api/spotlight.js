// GET /api/spotlight → 첫 화면 예시 동네·업종을 서버가 훑어, 이번 주 AI끼리 영업 정보가 엇갈린 가게가 있는 곳을 앞에 둔다.
// 예시 8곳의 결과(GenRank.com 호출 8번, 각 6시간 저장)를 /api/market과 같은 방식으로 읽고,
// 훑은 결과도 6시간 저장해 첫 화면을 열 때마다 다시 계산하지 않는다.
import { genrankGet } from "../_lib/genrank.js";
import { buildMarket } from "../_lib/insight.js";
import { json, errorJson } from "../_lib/http.js";

const SIX_HOURS = 60 * 60 * 6;
const KEY = "spot:v1";

// 첫 화면 예시. 사람들이 자주 찾는 병원·카페·미용실 업종을 서울·경기·부산에 고루 둔다.
export const EXAMPLES = [
  { label: "마포 소아과", region: "seoul-mapo", leaf: "services-health-pediatrics" },
  { label: "노원 소아과", region: "seoul-nowon", leaf: "services-health-pediatrics" },
  { label: "일산 소아과", region: "gg-ilsan", leaf: "services-health-pediatrics" },
  { label: "해운대 이비인후과", region: "busan-haeundae", leaf: "services-health-ent" },
  { label: "노원 이비인후과", region: "seoul-nowon", leaf: "services-health-ent" },
  { label: "송파 동물병원", region: "seoul-songpa", leaf: "services-pets-vets" },
  { label: "부산 카페", region: "busan", leaf: "places-cafes" },
  { label: "강남 미용실", region: "seoul-gangnam", leaf: "services-beauty-hair" },
];

const HOURS = /요일|평일|주말|매일|공휴일|영업시간/;

// buildMarket 결과에서 첫 화면에 필요한 것만 남긴다
export function digest(ex, m) {
  const shops = m.shops.filter((s) => !s.platform);
  const named = shops.filter((s) => s.namedBy.length);
  const clash = named
    .filter((s) => s.factClash?.length)
    .map((s) => {
      const f = s.facts.find((x) => x.conflict);
      return { name: s.name, slug: s.slug, key: f.key, values: f.values.map((v) => ({ value: v.value, n: v.models.length })) };
    });
  return {
    ...ex,
    question: m.question.text,
    week: m.week.start,
    answered: m.summary.answered,
    named: named.length,
    agreedByAll: m.summary.agreedByAll.length,
    namedByOne: m.summary.namedByOne,
    silentHours: named.filter((s) => !(s.facts || []).some((f) => HOURS.test(f.key))).length,
    clash,
  };
}

export async function scan(env) {
  const out = [];
  for (const ex of EXAMPLES) {
    const slug = encodeURIComponent(`${ex.leaf}--${ex.region}`);
    try {
      const r = await genrankGet(env, `/questions/${slug}/results?language=ko`, { maxAgeSeconds: SIX_HOURS });
      out.push({ ...digest(ex, buildMarket(r.body, [null], { leaf: ex.leaf })), stale: r.stale });
    } catch {
      out.push({ ...ex, failed: true }); // 한 곳이 안 열려도 나머지는 보여 준다
    }
  }
  // 엇갈린 가게가 있는 곳을 앞으로(같으면 원래 순서)
  const ok = out.filter((x) => !x.failed);
  if (!ok.length) throw Object.assign(new Error("예시를 불러오지 못했어요"), { status: 503, code: "NO_EXAMPLES" });
  const order = [...out].sort((a, b) => (b.clash?.length ? 1 : 0) - (a.clash?.length ? 1 : 0));
  return {
    examples: order,
    clashShops: ok.reduce((n, x) => n + x.clash.length, 0),
    week: ok.map((x) => x.week).sort().at(-1),
  };
}

export async function onRequestGet({ env }) {
  try {
    const kv = env.CACHE;
    const saved = kv ? await kv.get(KEY).then((v) => (v ? JSON.parse(v) : null)).catch(() => null) : null;
    if (saved && Date.now() - saved.savedAt < SIX_HOURS * 1000) return json(saved.body, { maxAge: 300 });
    const body = await scan(env);
    // 한 곳이라도 못 불러왔으면 저장하지 않는다(다음에 다시 훑는다)
    if (kv && !body.examples.some((x) => x.failed || x.stale)) await kv.put(KEY, JSON.stringify({ savedAt: Date.now(), body }), { expirationTtl: SIX_HOURS });
    return json(body, { maxAge: 300 });
  } catch (err) {
    return errorJson(err);
  }
}

export const onRequestHead = onRequestGet;
