// GenRank.com API 호출과 응답 저장.
// - 키는 Cloudflare 비밀값(GENRANK_API_KEY)으로만 읽고, 브라우저로 보내지 않는다.
// - 응답은 KV(CACHE)에 저장해 두고 정해 둔 시간 동안 다시 부르지 않는다.
//   GenRank.com 지수는 일주일에 한 번 바뀌므로 몇 시간 단위 저장으로 충분하다.
// - GenRank.com이 늦거나 한도에 걸리면 저장해 둔 응답을 "늦은 자료"로 돌려준다.

const BASE = "https://www.genrank.com/api/v2";
const KEY_PREFIX = "gr:v1:";
const KEEP_SECONDS = 60 * 60 * 24 * 35; // 저장본은 5주까지 보관(늦은 자료로 쓰기 위해)

export class GenrankError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// 같은 요청이 한 Worker 안에서 겹치면 한 번만 부른다
const inflight = new Map();
// KV가 없을 때(로컬 시험) 쓰는 메모리 저장소
const memory = new Map();

function store(env) {
  if (env.CACHE) return env.CACHE;
  return {
    async get(key) {
      return memory.get(key) ?? null;
    },
    async put(key, value) {
      memory.set(key, value);
    },
  };
}

export async function genrankGet(env, path, { maxAgeSeconds, fetchImpl = fetch, now = Date.now } = {}) {
  const kv = store(env);
  const cacheKey = KEY_PREFIX + path;
  const saved = await readJson(kv, cacheKey);
  if (saved && now() - saved.savedAt < maxAgeSeconds * 1000) {
    return { body: saved.body, savedAt: saved.savedAt, stale: false, fromCache: true };
  }

  if (!env.GENRANK_API_KEY) {
    if (saved) return { body: saved.body, savedAt: saved.savedAt, stale: true, fromCache: true, reason: "nokey" };
    throw new GenrankError("지금은 GenRank.com에서 AI 답을 가져올 수 없어요. 잠시 뒤 다시 열어 주세요.", 503, "NO_KEY");
  }

  if (!inflight.has(cacheKey)) {
    inflight.set(
      cacheKey,
      fetchUpstream(env, path, fetchImpl).finally(() => inflight.delete(cacheKey)),
    );
  }

  try {
    const body = await inflight.get(cacheKey);
    const record = { savedAt: now(), body };
    await kv.put(cacheKey, JSON.stringify(record), { expirationTtl: KEEP_SECONDS });
    return { body, savedAt: record.savedAt, stale: false, fromCache: false };
  } catch (err) {
    // reason: 저장본을 보여 주는 까닭(화면 안내 문구를 원인별로 고른다)
    if (saved) return { body: saved.body, savedAt: saved.savedAt, stale: true, fromCache: true, error: err.code, reason: staleReason(err) };
    throw err;
  }
}

export function staleReason(err) {
  if (err?.status === 429) return "limit";
  if (err?.status === 504) return "timeout";
  return "error";
}

async function readJson(kv, key) {
  const raw = await kv.get(key);
  if (!raw) return null;
  try {
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

async function fetchUpstream(env, path, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(BASE + path, {
      headers: { Authorization: `Bearer ${env.GENRANK_API_KEY}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new GenrankError("GenRank.com에 연결하지 못했어요", 504, "UPSTREAM_TIMEOUT");
  }
  if (res.ok) return res.json();

  let code = "UPSTREAM_ERROR";
  try {
    code = (await res.json()).code || code;
  } catch {
    /* 본문이 JSON이 아니면 기본 코드 */
  }
  if (res.status === 404) throw new GenrankError("이 지역·업종 질문을 찾지 못했어요", 404, code);
  if (res.status === 429) throw new GenrankError("GenRank.com 호출 한도에 잠시 걸렸어요", 429, code);
  throw new GenrankError("GenRank.com이 응답하지 않았어요", 502, code);
}
