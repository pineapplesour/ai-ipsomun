import { test } from "node:test";
import assert from "node:assert/strict";
import { results } from "./fixtures/market.js";
import { scan, EXAMPLES, isPartial } from "../functions/api/spotlight.js";

// 키 없는 환경: 저장본이 있는 예시만 읽고, 없는 곳은 failed로 표시한다
function envWith(saved) {
  const kv = new Map(Object.entries(saved).map(([k, v]) => [k, JSON.stringify({ savedAt: Date.now(), body: v })]));
  return { CACHE: { get: async (k) => kv.get(k) ?? null, put: async () => {} } };
}

test("예시를 훑어 저장본이 있는 곳만 요약하고, 엇갈린 가게가 있는 곳을 앞에 둔다", async () => {
  const ex = EXAMPLES[2];
  const path = `/questions/${encodeURIComponent(`${ex.leaf}--${ex.region}`)}/results?language=ko`;
  const out = await scan(envWith({ ["gr:v1:" + path]: results }));
  const ok = out.examples.filter((x) => !x.failed);
  assert.equal(ok.length, 1);
  assert.equal(ok[0].label, ex.label);
  assert.equal(out.examples.length, EXAMPLES.length);
  assert.equal(typeof ok[0].silentHours, "number");
  assert.ok(Array.isArray(ok[0].clash));
});

test("예시를 하나도 못 읽으면 오류를 낸다", async () => {
  await assert.rejects(scan(envWith({})), /예시를 불러오지 못했어요/);
});

test("직전에 잘 읽은 곳은 다시 부르지 않고, 못 읽었던 곳만 다시 부른다", async () => {
  const prev = { examples: EXAMPLES.map((ex, i) => (i === 0 ? { ...ex, failed: true } : { ...ex, week: "2026-12-20", clash: [], kept: true })) };
  const asked = [];
  const env = { CACHE: { get: async (k) => (asked.push(k), null), put: async () => {} } };
  const out = await scan(env, prev);
  assert.equal(asked.length, 1); // 못 읽었던 한 곳만 저장본을 찾고 부름
  assert.ok(asked[0].includes(encodeURIComponent(`${EXAMPLES[0].leaf}--${EXAMPLES[0].region}`)));
  assert.equal(out.examples.filter((x) => x.kept).length, EXAMPLES.length - 1);
  assert.equal(isPartial(out), true);
});
