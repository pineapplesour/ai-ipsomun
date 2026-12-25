import { test } from "node:test";
import assert from "node:assert/strict";
import { followUp, lastDid, packLog, mergeLog, logKey } from "../public/js/mylog.js";
import { buildMe, hoursPeers } from "../functions/_lib/me.js";

function storage(init = {}) {
  const kv = new Map(Object.entries(init));
  globalThis.localStorage = { getItem: (k) => kv.get(k) ?? null, setItem: (k, v) => kv.set(k, v) };
}
const m = {
  week: { start: "2026-12-20" }, question: { slug: "q" }, me: {},
  models: [{ id: "g", name: "Gemini" }, { id: "c", name: "ChatGPT" }],
};
const did = [
  { kind: "directory", title: "list.example에서 찾아보기", models: ["g", "c"], keys: [] },
  { kind: "fix-facts", title: "주소 하나로 맞추기", models: [], keys: ["주소"] },
];
const saved = JSON.stringify({ "2026-12-13": { ai: 0, done: did.map((d) => d.title), did, named: [], clash: ["주소"] } });

test("지난주에 한 일마다 그 일과 이어진 AI의 이번 주 답을 적는다", () => {
  storage({ [logKey(m, "a")]: saved });
  const out = followUp(m, { slug: "a", namedBy: ["g"], factClash: [], trend: [] });
  assert.match(out, /그때 빠뜨린 AI 2곳 중 <b class="up">Gemini<\/b>에 이번 주 나왔어요/);
  assert.match(out, /이번 주에는 엇갈리지 않았어요/);
  assert.ok(!out.includes("엇갈렸던 주소")); // 같은 결과를 두 번 적지 않는다
  assert.deepEqual([...lastDid(m, "a")], ["directory", "fix-facts"]);
});

test("나아지지 않았으면 그대로 적는다", () => {
  storage({ [logKey(m, "a")]: saved });
  const out = followUp(m, { slug: "a", namedBy: [], factClash: ["주소"], trend: [] });
  assert.match(out, /아직 안 나와요/);
  assert.match(out, /아직 AI마다 달라요/);
});

test("한 일 기록도 점검표 링크로 옮겨지고, 모르는 모양은 버린다", () => {
  storage({ [logKey(m, "a")]: saved });
  const packed = packLog(m, "a");
  storage();
  assert.equal(mergeLog(m, "a", packed), 1);
  assert.deepEqual([...lastDid(m, "a")], ["directory", "fix-facts"]);
  storage();
  mergeLog(m, "a", btoa(JSON.stringify({ "2026-12-13": { did: [1, { kind: 3 }, { kind: "x", title: "y", models: "z" }] } })));
  assert.deepEqual([...lastDid(m, "a")], ["x"]);
});

test("거의 모든 가게가 영업시간이 빠진 업종이면 할 일 맨 뒤로 보낸다", () => {
  const shop = (id, hoursSaid) => ({ id, slug: id, name: id, platform: false, namedBy: ["g"], quotes: [], facts: [], hoursSaid });
  const market = (said) => ({
    shops: [shop("a", false), ...said.map((s, i) => shop(`b${i}`, s))],
    answers: [
      { ok: true, model: "g", shops: [], sources: [] },
      { ok: true, model: "c", shops: [], sources: [{ url: "https://x.example/1", title: "글", domain: "x.example", kind: "directory", about: [] }, { url: "https://b.example/1", title: "글", domain: "b.example", kind: "blog", about: [] }] },
    ],
    gateways: [],
  });
  const cafes = market([false, false, false, true]);
  assert.deepEqual(hoursPeers(cafes.shops), { of: 5, silent: 4, common: true });
  assert.equal(buildMe(cafes, "a").todo.at(-1).kind, "fill-hours");
  const clinics = market([true, true, false, true]);
  assert.equal(hoursPeers(clinics.shops).common, false);
  assert.equal(buildMe(clinics, "a").todo[1].kind, "fill-hours");
});
