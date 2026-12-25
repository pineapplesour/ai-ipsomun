import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMarket, quoteFor, serviceName, displayName, isPlatform } from "../functions/_lib/insight.js";
import { compareTraits } from "../functions/_lib/traits.js";
import { kindOf } from "../functions/_lib/sources.js";
import { results, history } from "./fixtures/market.js";

test("AI 서비스 이름을 화면용으로 바꾼다", () => {
  assert.equal(serviceName("serpapi/naver-ai-overview"), "네이버 AI 브리핑");
  assert.equal(serviceName("openai/gpt-6-luna"), "ChatGPT");
  assert.equal(serviceName("unknown/x", "X"), "X");
});

test("사이트 종류를 길목으로 묶는다", () => {
  assert.equal(kindOf("m.place.naver.com", "directory"), "naver-place");
  assert.equal(kindOf("blog.naver.com", "portal"), "naver-blog");
  assert.equal(kindOf("abc.tistory.com", "other"), "blog");
  assert.equal(kindOf("cashdoc.me", "directory"), "directory");
  assert.equal(kindOf("example.com", "other"), "web");
});

test("더 긴 이름 속에 든 이름은 같은 가게로 보지 않는다", () => {
  assert.equal(quoteFor("메세나연세소아과: 주말 진료", "연세소아과"), null);
  assert.equal(quoteFor("연세소아과: 평일 저녁까지 진료해요", "연세소아과"), "연세소아과: 평일 저녁까지 진료해요");
});

test("표·제목 형식 답변에서 가게 소개 문장을 뽑는다", () => {
  const table = results.responses[0].response_text;
  assert.equal(quoteFor(table, "가나헤어"), "가나헤어: 특징 커트가 꼼꼼하다는 후기");
  const md = results.responses[1].response_text;
  assert.equal(quoteFor(md, "가나헤어"), "가나헤어: 역 근처에서 펌을 잘한다는 평이 많아요.");
  assert.equal(quoteFor(md, "마바펌"), "마바펌 조용한 1인 미용실이에요.");
  assert.equal(quoteFor(md, "없는가게"), null);
});

test("시장 점검: 꼽힌 가게, 합의, 변화", () => {
  const m = buildMarket(results, history);
  assert.equal(m.models[0].name, "네이버 AI 브리핑");
  assert.equal(m.summary.answered, 2);
  assert.equal(m.summary.namedShops, 3);
  assert.deepEqual(m.summary.agreedByAll, ["a"]);
  const a = m.shops[0];
  assert.equal(a.name, "가나헤어");
  assert.deepEqual(a.namedBy.sort(), ["openai/gpt-6-luna", "serpapi/naver-ai-overview"]);
  assert.equal(a.mentions4w, 7, "지금 측정하지 않는 AI(bing)의 기록은 빼고 센다");
  assert.equal(a.change.kind, "up");
  const d = m.shops.find((s) => s.id === "d");
  assert.equal(d.change.kind, "gone");
  assert.deepEqual(m.changes.left, ["d"]);
  const b = m.shops.find((s) => s.id === "b");
  assert.equal(b.change.kind, "new", "지금 측정하지 않는 AI가 꼽았던 기록은 변화 계산에서 뺀다");
  assert.equal(m.answers.find((x) => x.model.startsWith("anthropic")).ok, false);
});

test("우리 가게: 빠뜨린 AI와 그 AI가 읽은 곳으로 할 일을 만든다", () => {
  const m = buildMarket(results, history, { me: "다라살롱-testtown" });
  assert.equal(m.me.found, true);
  assert.deepEqual(m.me.present, ["serpapi/naver-ai-overview"]);
  assert.deepEqual(m.me.missing, ["openai/gpt-6-luna"]);
  assert.deepEqual(m.me.rivals.map((r) => r.id).sort(), ["a", "c"]);
  assert.equal(m.me.todo[0].kind, "shop-page", "다른 가게 이름이 제목에 든 웹 페이지는 가게별 소개 페이지");
  assert.equal(m.me.todo[0].pages[0].url, "https://gana.example.com");
  assert.deepEqual(m.me.todo[0].pages[0].about, ["a"]);
  assert.equal(m.me.todo[0].rivalPageCount, 1);
  // "주말 예약 가능"처럼 시간 이야기가 한마디라도 있으면 빠졌다고 하지 않는다
  assert.equal(m.me.factGaps.hours, false);
  assert.ok(!m.me.todo.some((t) => t.kind === "fill-hours"));
  const quiet = JSON.parse(JSON.stringify(results).replace("주말 예약 가능", "커트를 잘함"));
  const q = buildMarket(quiet, history, { me: "다라살롱-testtown" });
  assert.equal(q.me.todo[1].kind, "fill-hours", "꼽은 AI가 시간을 한마디도 말하지 않았으면 채우기 할 일");
  assert.equal(q.me.factGaps.hours, true);
});

test("주별 기록: 기록이 없는 가게는 막대를 만들지 않고, 이번 주 칸은 이번 주 답과 맞춘다", () => {
  const extra = { points: [{ week_start: "2026-12-20", entity_id: "a", model_id: "openai/gpt-6-luna", mentioned: false }] };
  const m = buildMarket(results, [history, extra]);
  const a = m.shops.find((s) => s.id === "a");
  assert.deepEqual(a.trend.map((p) => p.week), ["2026-12-06", "2026-12-13"], "측정 주보다 늦은 주는 잘라 낸다");
  assert.equal(a.trend.at(-1).count, a.namedBy.length);
  const fresh = { ...results, entities: [...results.entities, { id: "e", slug: "e", name: "기록없는집" }] };
  fresh.responses = results.responses.map((r, i) => (i === 1 ? { ...r, entities: [...r.entities, { id: "e", slug: "e", name: "기록없는집", rank: 3, role: "answer" }] } : r));
  const e = buildMarket(fresh, history).shops.find((s) => s.id === "e");
  assert.equal(e.trend, null);
  assert.equal(e.change, null);
});

test("다른 가게 소개에만 나온 특징 말을 찾는다", () => {
  const shops = [
    { id: "me", name: "우리집", quotes: [{ text: "예약이 쉬워요" }] },
    { id: "x", name: "엑스", quotes: [{ text: "일요일에도 진료하고 주차 가능" }] },
    { id: "y", name: "와이", quotes: [{ text: "일요일 진료, 예약 필수" }] },
  ];
  const t = compareTraits(shops, "me");
  assert.deepEqual(t.mine, ["예약"]);
  assert.deepEqual(t.missing.map((x) => x.word), ["일요일"]);
});

test("별칭이 붙은 이름은 첫 이름만 보여 준다", () => {
  assert.equal(displayName("최지원소아청소년과의원; 최지원소아과의원"), "최지원소아청소년과의원");
});

test("우리 가게가 목록에 없으면 많이 읽힌 길목부터 권한다", () => {
  const m = buildMarket(results, history, { me: "none" });
  assert.equal(m.me.found, false);
  assert.ok(m.me.todo.length >= 1);
});

test("형식이 다른 응답은 알아볼 수 있는 오류를 낸다", () => {
  assert.throws(() => buildMarket({}, null), /형식/);
});

test("예약 앱·정보 사이트 이름은 가게와 따로 센다", () => {
  assert.ok(isPlatform("똑닥"));
  assert.ok(isPlatform("네이버 예약"));
  assert.ok(!isPlatform("똑닥소아과의원"));
});

test("목록에 없는 가게 이름을 답 원문에서 찾는다", () => {
  const m = buildMarket(results, history, { me: "none", find: "마바 펌" });
  assert.equal(m.found.entity.slug, "마바펌-testtown", "띄어쓰기가 달라도 목록의 가게를 알려 준다");
  const n = buildMarket(results, history, { me: "none", find: "역 근처" });
  assert.equal(n.found.entity, null);
  assert.equal(n.found.answers.length, 1);
  assert.equal(buildMarket(results, history, { me: "none", find: "없는집" }).found.answers.length, 0);
});

test("가게마다 AI가 말한 영업 정보를 모으고 엇갈림을 표시한다", () => {
  const r = structuredClone(results);
  r.responses[0].response_text = r.responses[0].response_text.replace("커트가 꼼꼼하다는 후기", "일요일 휴무");
  r.responses[1].response_text = r.responses[1].response_text.replace("평이 많아요.", "평이 많아요. 일요일 10:00~18:00 영업해요.");
  const a = buildMarket(r, history).shops.find((s) => s.id === "a");
  assert.deepEqual(a.factClash, ["일요일"]);
});

test("제목 뒤 문단이 다른 가게 소개면 그 문단을 가져오지 않는다", () => {
  const text = "### 가나동물병원\n\n### 다라동물의료센터\n24시간 진료하며 전화는 02-111-2222입니다.";
  assert.equal(quoteFor(text, "가나동물병원", 160, ["다라동물의료센터"]), null);
  const text2 = "### 가나동물병원\n\n25시동물의료센터는 야간 진료를 합니다.";
  assert.equal(quoteFor(text2, "가나동물병원", 160, ["25시동물의료센터"]), null);
});

test("인용문에서 구글 AI 개요의 인용 표식을 지운다", async () => {
  const { quoteFor } = await import("../functions/_lib/quotes.js");
  const text = "가나헤어 강남점 _--cma_TGO5q4qtsPjuO3KA_35 공식 홈페이지 _--cma_TGO5q4qtsPjuO3KA_36 · 역 근처에서 펌을 잘한다는 평이 많아요.";
  const q = quoteFor(text, "가나헤어 강남점");
  assert.ok(q.includes("역 근처") && !/cma|TGO5/.test(q), q);
});
