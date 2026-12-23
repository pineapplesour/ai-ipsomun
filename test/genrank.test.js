import { test } from "node:test";
import assert from "node:assert/strict";
import { genrankGet } from "../functions/_lib/genrank.js";

function memoryKv() {
  const m = new Map();
  return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) };
}

test("저장본이 새것이면 GenRank.com을 다시 부르지 않는다", async () => {
  const kv = memoryKv();
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return new Response(JSON.stringify({ ok: 1 }), { status: 200 });
  };
  const env = { CACHE: kv, GENRANK_API_KEY: "grk_test" };
  const first = await genrankGet(env, "/runs?language=ko", { maxAgeSeconds: 60, fetchImpl });
  const second = await genrankGet(env, "/runs?language=ko", { maxAgeSeconds: 60, fetchImpl });
  assert.equal(calls, 1);
  assert.equal(first.fromCache, false);
  assert.equal(second.fromCache, true);
});

test("한도에 걸리면 오래된 저장본을 늦은 자료로 돌려준다", async () => {
  const kv = memoryKv();
  kv.m.set("gr:v1:/x", JSON.stringify({ savedAt: 0, body: { old: true } }));
  const fetchImpl = async () => new Response(JSON.stringify({ code: "RATE_LIMITED" }), { status: 429 });
  const r = await genrankGet({ CACHE: kv, GENRANK_API_KEY: "k" }, "/x", { maxAgeSeconds: 60, fetchImpl, now: () => 10 ** 9 });
  assert.equal(r.stale, true);
  assert.equal(r.reason, "limit");
  assert.deepEqual(r.body, { old: true });
  const t = await genrankGet({ CACHE: kv, GENRANK_API_KEY: "k" }, "/x", { maxAgeSeconds: 60, fetchImpl: async () => { throw new Error("x"); }, now: () => 10 ** 9 });
  assert.equal(t.reason, "timeout");
  const n = await genrankGet({ CACHE: kv }, "/x", { maxAgeSeconds: 60, now: () => 10 ** 9 });
  assert.equal(n.reason, "nokey");
});

test("저장본도 없고 실패하면 사람이 읽을 수 있는 오류", async () => {
  const fetchImpl = async () => new Response("{}", { status: 404 });
  await assert.rejects(
    genrankGet({ CACHE: memoryKv(), GENRANK_API_KEY: "k" }, "/y", { maxAgeSeconds: 60, fetchImpl }),
    (e) => e.status === 404 && /찾지 못했어요/.test(e.message),
  );
});

test("키는 Authorization 머리글로만 보낸다", async () => {
  let seen;
  const fetchImpl = async (url, init) => {
    seen = { url, auth: init.headers.Authorization };
    return new Response("{}", { status: 200 });
  };
  await genrankGet({ CACHE: memoryKv(), GENRANK_API_KEY: "grk_secret" }, "/z?language=ko", { maxAgeSeconds: 1, fetchImpl });
  assert.equal(seen.auth, "Bearer grk_secret");
  assert.ok(!seen.url.includes("grk_secret"));
});
