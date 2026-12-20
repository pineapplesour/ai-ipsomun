import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMe } from "../functions/_lib/me.js";

test("엇갈린 영업 정보는 맨 앞 할 일로, 값과 AI 이름을 함께 준다", () => {
  const market = {
    shops: [
      {
        id: "a", slug: "a", name: "가나의원", platform: false, namedBy: ["openai/gpt-x", "anthropic/claude-x"], quotes: [],
        facts: [{ key: "일요일", conflict: true, values: [
          { value: "09:00~14:00", models: ["openai/gpt-x"] },
          { value: "09:00~13:00", models: ["anthropic/claude-x"] },
        ] }],
      },
    ],
    answers: [
      { ok: true, model: "openai/gpt-x", shops: [], sources: [
        { url: "https://a.example/me", title: "가나의원", domain: "a.example", kind: "web", about: ["a"] },
        { url: "https://b.example/x", title: "다른 글", domain: "b.example", kind: "blog", about: [] },
      ] },
      { ok: true, model: "anthropic/claude-x", shops: [], sources: [] },
    ],
    gateways: [],
  };
  const me = buildMe(market, "a");
  const first = me.todo[0];
  assert.equal(first.kind, "fix-facts");
  assert.deepEqual(first.values, [{ key: "일요일", said: [
    { value: "09:00~14:00", models: ["ChatGPT"] },
    { value: "09:00~13:00", models: ["Claude"] },
  ] }]);
  // 우리 가게를 다룬 페이지가 있으면 그 페이지만 근거로 보여 준다
  assert.deepEqual(first.pages.map((p) => p.url), ["https://a.example/me"]);
});
