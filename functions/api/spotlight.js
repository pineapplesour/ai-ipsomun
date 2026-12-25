// GET /api/spotlight → 첫 화면 예시 동네·업종을 서버가 훑어, 이번 주 AI끼리 영업 정보가 엇갈린 가게가 있는 곳을 앞에 두고,
// AI가 꼽아 놓고 영업시간은 한마디도 하지 않은 가게도 함께 센다.
// 예시 8곳의 결과(GenRank.com 호출 8번, 각 6시간 저장)를 /api/market과 같은 방식으로 읽고,
// 훑은 결과도 6시간(몇 곳을 못 읽었으면 30분) 저장해 첫 화면을 열 때마다 다시 계산하지 않는다.
import { genrankGet } from "../_lib/genrank.js";
import { buildMarket, serviceName } from "../_lib/insight.js";
import { hoursPeers } from "../_lib/me.js";
import { json, errorJson } from "../_lib/http.js";

const SIX_HOURS = 60 * 60 * 6;
const KEY = "spot:v4"; // 읽기 규칙이나 모양이 바뀌면 올린다(12-26: 업종별로 나눠 세기, 값을 말한 AI 이름)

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

// buildMarket 결과에서 첫 화면에 필요한 것만 남긴다
export function digest(ex, m) {
  const shops = m.shops.filter((s) => !s.platform);
  const named = shops.filter((s) => s.namedBy.length);
  const silent = named.filter((s) => !s.hoursSaid);
  const clash = named
    .filter((s) => s.factClash?.length)
    .map((s) => {
      const f = s.facts.find((x) => x.conflict);
      return { name: s.name, slug: s.slug, key: f.key, values: f.values.map((v) => ({ value: v.value, n: v.models.length, models: v.models.map((x) => serviceName(x)) })) };
    });
  return {
    ...ex,
    question: m.question.text,
    week: m.week.start,
    answered: m.summary.answered,
    named: named.length,
    agreedByAll: m.summary.agreedByAll.length,
    namedByOne: m.summary.namedByOne,
    silentHours: silent.length,
    // 이 업종에서는 거의 모든 가게가 그런가(카페·미용실). 그러면 신호가 못 되므로 따로 센다
    silentCommon: hoursPeers(shops).common,
    // 많은 AI가 꼽았는데도 아무도 시간을 말하지 않은 가게(가게는 꼽은 AI가 많은 순으로 와 있다)
    silentTop: silent[0] ? { name: silent[0].name, slug: silent[0].slug, n: silent[0].namedBy.length } : null,
    clash,
  };
}

// 영업시간을 말한 AI가 없는 가게 수(예시 몇 곳을 더한 값)
function tally(list) {
  return {
    labels: list.map((x) => x.label),
    named: list.reduce((n, x) => n + x.named, 0),
    silent: list.reduce((n, x) => n + x.silentHours, 0),
  };
}

// prev: 직전에 훑은 결과(6시간 안). 그때 잘 읽은 곳은 그대로 쓰고, 못 읽었던 곳만 다시 부른다.
export async function scan(env, prev = null) {
  const kept = new Map((prev?.examples || []).filter((x) => !x.failed && !x.stale).map((x) => [x.label, x]));
  // 여덟 곳을 한꺼번에 부른다(저장해 둔 곳은 GenRank.com을 부르지 않는다)
  const out = await Promise.all(
    EXAMPLES.map(async (ex) => {
      if (kept.has(ex.label)) return kept.get(ex.label);
      const slug = encodeURIComponent(`${ex.leaf}--${ex.region}`);
      try {
        const r = await genrankGet(env, `/questions/${slug}/results?language=ko`, { maxAgeSeconds: SIX_HOURS });
        return { ...digest(ex, buildMarket(r.body, [null], { leaf: ex.leaf })), stale: r.stale };
      } catch {
        return { ...ex, failed: true }; // 한 곳이 안 열려도 나머지는 보여 준다
      }
    }),
  );
  // 엇갈린 가게가 있는 곳을 앞으로(같으면 원래 순서)
  const ok = out.filter((x) => !x.failed);
  if (!ok.length) throw Object.assign(new Error("예시를 불러오지 못했어요"), { status: 503, code: "NO_EXAMPLES" });
  const order = [...out].sort((a, b) => (b.clash?.length ? 1 : 0) - (a.clash?.length ? 1 : 0));
  return {
    examples: order,
    clashShops: ok.reduce((n, x) => n + x.clash.length, 0),
    hours: tally(ok.filter((x) => !x.silentCommon)),
    hoursCommon: tally(ok.filter((x) => x.silentCommon)),
    week: ok.map((x) => x.week).sort().at(-1),
  };
}

// 다 읽었으면 6시간, 몇 곳을 못 읽었으면 30분만 저장한다(그 뒤에는 못 읽은 곳만 다시 부른다)
const HALF_HOUR = 60 * 30;
export const isPartial = (body) => body.examples.some((x) => x.failed || x.stale);

export async function onRequestGet({ env }) {
  try {
    const kv = env.CACHE;
    const saved = kv ? await kv.get(KEY).then((v) => (v ? JSON.parse(v) : null)).catch(() => null) : null;
    const now = Date.now();
    if (saved && now - saved.savedAt < (isPartial(saved.body) ? HALF_HOUR : SIX_HOURS) * 1000) return json(saved.body, { maxAge: 300 });
    // firstAt: 남겨 쓴 곳을 처음 읽은 시각. 6시간이 지나면 모두 새로 읽는다
    const firstAt = saved?.firstAt ?? saved?.savedAt ?? now;
    const prev = saved && now - firstAt < SIX_HOURS * 1000 ? saved : null;
    const body = await scan(env, prev?.body);
    const partial = isPartial(body);
    const since = prev ? firstAt : now;
    if (kv) await kv.put(KEY, JSON.stringify({ savedAt: partial ? now : since, firstAt: since, body }), { expirationTtl: partial ? HALF_HOUR : Math.max(60, SIX_HOURS - Math.floor((now - since) / 1000)) });
    return json(body, { maxAge: 300 });
  } catch (err) {
    return errorJson(err);
  }
}

export const onRequestHead = onRequestGet;
