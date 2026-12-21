import { test } from "node:test";
import assert from "node:assert/strict";
import { results } from "./fixtures/market.js";
import { scan, EXAMPLES } from "../functions/api/spotlight.js";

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
