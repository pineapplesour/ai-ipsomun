import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMe } from "../functions/_lib/me.js";

test("엇갈린 영업 정보는 맨 앞 할 일로, 값과 AI 이름을 함께 준다", () => {
  const market = {
    shops: [
      {
        id: "a", slug: "a", name: "가나의원", platform: false, namedBy: ["openai/gpt-x", "anthropic/claude-x"], quotes: [], hoursSaid: true,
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

test("'영업시간을 말하지 않았다'는 시간 이야기가 한마디도 없을 때만 쓴다", async () => {
  const { mentionsHours } = await import("../functions/_lib/facts.js");
  for (const t of ["24시간 응급진료", "동일로 1000, 2층 · 09:00~17:40", "야간 진료를 하고", "일요일을 피해서", "저녁 9시까지"]) assert.equal(mentionsHours(t), true, t);
  for (const t of ["상계동에 있고 친절하다는 후기가 많습니다", "리뷰 13개, 동일로 1405", "3시술 상담"]) assert.equal(mentionsHours(t), false, t);
});

test("소개 문단 밖 요약 줄에서 시간을 말했어도 영업시간 빠짐으로 세지 않는다", async () => {
  const { linesWith } = await import("../functions/_lib/quotes.js");
  const text = "**가나의원**: 친절합니다.\n\n- 요약: 늦게까지 하는 곳은 가나의원(21:00까지)\n- 다른 곳은 라마의원";
  assert.equal(linesWith(text, "가나의원").length, 2);
});

test("목록에 없는 가게의 할 일은 어디서·무엇을로 적고, 그곳에 있는 꼽힌 가게를 함께 준다", async () => {
  const { todoForAbsent } = await import("../functions/_lib/me.js");
  const quote = (t) => [{ model: "openai/gpt-x", text: t }];
  const market = {
    shops: [
      { id: "a", name: "가나의원", namedBy: ["openai/gpt-x"], quotes: quote("주차가 편합니다") },
      { id: "b", name: "다라의원", namedBy: ["openai/gpt-x", "anthropic/claude-x"], quotes: quote("주차 공간이 있습니다") },
      { id: "c", name: "마바의원", namedBy: [], quotes: [] },
    ],
    gateways: [{ kind: "directory", label: "업종 정보 사이트", todo: "본다", models: ["openai/gpt-x"], pageCount: 2, pages: [
      { url: "https://www.list.example/1", domain: "www.list.example", title: "가나의원·다라의원", about: ["a", "b"], models: ["openai/gpt-x"] },
      { url: "https://etc.example/1", domain: "etc.example", title: "마바의원", about: ["c"], models: ["openai/gpt-x"] },
    ] }],
  };
  const todo = todoForAbsent(market);
  assert.equal(todo[0].title, "list.example에서 우리 가게 찾아보기");
  assert.deepEqual(todo[0].models, ["openai/gpt-x"]);
  assert.deepEqual(todo[0].here, ["다라의원", "가나의원"]); // 이번 주 꼽히지 않은 마바의원은 빼고, 많이 꼽힌 순
  assert.equal(todo[1].title, "소개 글에 '주차' 적기");
  assert.equal(todo[1].examples[0].shop, "가나의원");
});

test("사이트 이름을 단 할 일의 AI와 가게는 그 사이트에서 확인된 것만 적는다", async () => {
  const { todoForAbsent } = await import("../functions/_lib/me.js");
  const market = {
    shops: [{ id: "a", name: "가나의원", namedBy: ["x", "y"], quotes: [] }],
    gateways: [{ kind: "directory", label: "업종 정보 사이트", todo: "본다", models: ["x", "y"], pageCount: 2, pages: [
      { url: "https://many.example/1", domain: "many.example", title: "모음", about: [], models: ["x", "y"] },
      { url: "https://list.example/1", domain: "list.example", title: "가나의원", about: ["a"], models: ["y"] },
    ] }, { kind: "web", label: "기타 웹", todo: "본다", models: ["x"], pageCount: 1, pages: [
      { url: "https://bank.example/1", domain: "bank.example", title: "글", about: [], models: ["x"] },
    ] }],
  };
  const [site, web] = todoForAbsent(market);
  assert.equal(site.title, "list.example에서 우리 가게 찾아보기");
  assert.deepEqual([site.here, site.models], [["가나의원"], ["y"]]);
  assert.ok(!web.title.includes("bank.example"));
});
