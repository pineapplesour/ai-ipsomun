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

test("목록에 없는 가게 이름이 AI가 읽은 페이지 제목에 있으면 그 페이지와 읽은 AI를 준다", async () => {
  const { findInAnswers } = await import("../functions/_lib/me.js");
  const { results } = await import("./fixtures/market.js");
  const r = findInAnswers(results, { shops: [] }, "가나 헤어");
  assert.deepEqual(r.pages.map((p) => [p.domain, p.models]), [
    ["m.place.naver.com", ["serpapi/naver-ai-overview"]],
    ["gana.example.com", ["openai/gpt-6-luna"]],
  ]);
  assert.equal(findInAnswers(results, { shops: [] }, "없는가게").pages.length, 0);
});

test("영업 정보 문단은 우리 가게 이름 뒤 다른 가게 이름에서 끊는다", async () => {
  const { cutAtOthers } = await import("../functions/_lib/quotes.js");
  const text = "하나이비인후과의원은 동일로 1405에 있고 수면검사를 합니다. 새하늘이비인후과의원(동일로 1548)도 수면 검사를 합니다.";
  assert.equal(cutAtOthers(text, "하나이비인후과의원", ["새하늘이비인후과의원", "노원하나이비인후과"]), "하나이비인후과의원은 동일로 1405에 있고 수면검사를 합니다.");
  // 우리 이름을 품은 이름(노원하나이비인후과)은 다른 가게로 보지 않는다
  assert.equal(cutAtOthers("하나이비인후과의원 동일로 1405", "하나이비인후과의원", []), "하나이비인후과의원 동일로 1405");
});
