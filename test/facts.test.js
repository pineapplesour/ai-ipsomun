import { test } from "node:test";
import assert from "node:assert/strict";
import { factsOf, compareFacts } from "../functions/_lib/facts.js";

test("답에서 전화·주소·요일별 시간을 뽑는다", () => {
  const f = factsOf("주소는 마포대로 68, 전화는 02-704-7575입니다. 평일 08:00~19:00, 토 09:00~13:00, 일요일 휴진");
  assert.deepEqual(f, [
    { key: "전화", value: "02-704-7575" },
    { key: "주소", value: "마포대로 68" },
    { key: "평일", value: "08:00~19:00" },
    { key: "토요일", value: "09:00~13:00" },
    { key: "일요일", value: "쉼" },
  ]);
});

test("AI끼리 다르게 말한 정보를 짚는다", () => {
  const r = compareFacts([
    { model: "a", text: "일요일에는 09:00~13:00 진료합니다." },
    { model: "b", text: "진료 요일 및 시간 평일 08:00~19:00, 일요일 09:00~14:00" },
    { model: "c", text: "일요일 진료, 주차 가능" },
  ]);
  assert.equal(r[0].key, "일요일");
  assert.equal(r[0].conflict, true);
  assert.deepEqual(r[0].values.map((v) => v.value).sort(), ["09:00~13:00", "09:00~14:00", "문 엶"]);
  assert.equal(r.find((x) => x.key === "평일").conflict, false);
});

test("'문 엶'과 시간은 어긋나지 않고, '쉼'과는 어긋난다", () => {
  assert.equal(compareFacts([{ model: "a", text: "토요일 진료" }, { model: "b", text: "토 09:00~13:00" }])[0].conflict, false);
  assert.equal(compareFacts([{ model: "a", text: "토요일 휴진" }, { model: "b", text: "토 09:00~13:00" }])[0].conflict, true);
});

test("한 AI 안의 '문 엶'과 시간은 합치고, 같은 AI끼리는 엇갈림으로 보지 않는다", () => {
  const r = compareFacts([{ model: "a", text: "일요일 진료, 진료 시간 일요일 09:00~14:00" }]);
  assert.deepEqual(r[0].values.map(({ value, models }) => ({ value, models })), [{ value: "09:00~14:00", models: ["a"] }]);
  assert.equal(r[0].conflict, false);
  const both = compareFacts([{ model: "a", text: "토 09:00~13:00 그리고 토요일 10:00~12:00" }]);
  assert.equal(both[0].conflict, false);
});

test("말로 쓴 시간, 주말, 끝 시각만 있는 말, 점·띄어쓰기 전화번호도 읽는다", () => {
  assert.deepEqual(factsOf("평일 오전 9시부터 오후 6시 30분까지, 주말 오후 1시까지"), [
    { key: "평일", value: "09:00~18:30" },
    { key: "토요일", value: "~13:00" },
    { key: "일요일", value: "~13:00" },
  ]);
  assert.deepEqual(factsOf("매일 오후 2시부터 9시까지"), [{ key: "매일", value: "14:00~21:00" }]);
  assert.deepEqual(factsOf("연중무휴로 운영해요"), [{ key: "매일", value: "문 엶" }]);
  assert.deepEqual(factsOf("문의 051.123.4567"), [{ key: "전화", value: "051-123-4567" }]);
});

test("끝 시각만 말한 값은 끝 시각이 다를 때만 엇갈린다", () => {
  const same = compareFacts([{ model: "a", text: "토요일 오후 1시까지" }, { model: "b", text: "토 09:00~13:00" }]);
  assert.equal(same[0].conflict, false);
  const diff = compareFacts([{ model: "a", text: "토요일 오후 2시까지" }, { model: "b", text: "토 09:00~13:00" }]);
  assert.equal(diff[0].conflict, true);
});

test("시간 뒤에 나온 요일에는 그 시간을 붙이지 않는다", () => {
  assert.deepEqual(factsOf("월·수요일은 저녁 9시까지 진료하고 일요일에도 진료합니다"), [
    { key: "월요일", value: "~21:00" },
    { key: "수요일", value: "~21:00" },
    { key: "일요일", value: "문 엶" },
  ]);
});

test("값마다 AI 답에서 읽어 낸 원문 조각을 근거로 남긴다", () => {
  const r = compareFacts([
    { model: "a", text: "홍길동소아과는 토요일 09:00~13:00 진료합니다. 전화 02-123-4567" },
    { model: "b", text: "토요일은 오전 9시부터 오후 1시까지 문을 엽니다" },
  ]);
  const sat = r.find((f) => f.key === "토요일");
  assert.equal(sat.conflict, false);
  assert.deepEqual(sat.values[0].proof.map((p) => p.model), ["a", "b"]);
  assert.match(sat.values[0].proof[1].text, /오전 9시부터/);
  const tel = r.find((f) => f.key === "전화");
  assert.match(tel.values[0].proof[0].text, /02-123-4567/);
});

test("가운뎃점으로 묶은 요일과 괄호 속 시작 시각을 읽는다", () => {
  const f = factsOf("영업시간은 평일 10:30~20:00, 토·일 10:00~19:30(일요일 10:30 시작)입니다.");
  assert.deepEqual(f, [
    { key: "평일", value: "10:30~20:00" },
    { key: "토요일", value: "10:00~19:30" },
    { key: "일요일", value: "10:30~19:30" },
  ]);
  assert.deepEqual(factsOf("월·수요일은 저녁 9시까지 진료").map((x) => x.key), ["월요일", "수요일"]);
  assert.deepEqual(factsOf("토·일반 진료 안내"), []);
});

test("번길 주소는 도로명에 번길을 붙여 쓴다", () => {
  assert.deepEqual(factsOf("피아크 (영도구 해양로195번길 180): 대형"), [{ key: "주소", value: "해양로195번길 180" }]);
});

test("숫자가 든 도로명도 주소로 읽고, 근거 문장은 원문 그대로 남긴다", () => {
  assert.deepEqual(factsOf("서울특별시 마포구 고산18길 13, 4층"), [{ key: "주소", value: "고산18길 13" }]);
  const r = compareFacts([{ model: "a", text: "월·수요일은 저녁 9시까지 진료" }]);
  assert.equal(r[0].values[0].proof[0].text, "월·수요일은 저녁 9시까지 진료");
});

test("'월~토'는 평일과 토요일로 읽는다", () => {
  assert.deepEqual(factsOf("공식 안내 기준 월~토 09:30–21:00, 일요일 09:30–19:00예요"), [
    { key: "평일", value: "09:30~21:00" },
    { key: "토요일", value: "09:30~21:00" },
    { key: "일요일", value: "09:30~19:00" },
  ]);
});

test("쉼표로 나열한 요일, 월요일로 시작하지 않는 요일 범위, 요일 없이 말한 영업시간을 읽는다", () => {
  assert.deepEqual(factsOf("진료 요일 및 시간 월, 화, 목, 금 09:00~19:00, 토 09:00~13:00").map((f) => f.key), ["월요일", "화요일", "목요일", "금요일", "토요일"]);
  assert.deepEqual(factsOf("수~일 10:00~19:00 운영합니다.").map((f) => f.key), ["수요일", "목요일", "금요일", "토요일", "일요일"]);
  assert.deepEqual(factsOf("영업시간이 11:00 ~ 01:00로 늦게까지 엽니다."), [{ key: "영업시간", value: "11:00~01:00" }]);
  assert.deepEqual(factsOf("월 1회 휴무, 주차 2시간 무료, 24시간 진료합니다"), []);
  const r = compareFacts([{ model: "a", text: "수~일 10:00~19:00 운영합니다." }]);
  assert.equal(r[0].values[0].proof[0].text, "수~일 10:00~19:00 운영합니다");
});

test("'예약으로 24시간', '도보로 5분' 같은 말은 주소가 아니다", () => {
  assert.deepEqual(factsOf("네이버 예약으로 24시간 접수하고, 역에서 도보로 5분, 주차는 2층으로 10대"), []);
  assert.deepEqual(factsOf("주소는 삼학사로 88입니다"), [{ key: "주소", value: "삼학사로 88" }]);
  assert.deepEqual(factsOf("올림픽로 76 J타워 202호"), [{ key: "주소", value: "올림픽로 76" }]);
});

test("'확인 필요'는 연다는 말로 읽지 않고, '18:30까지'와 '자정'을 읽는다", () => {
  assert.deepEqual(factsOf("진료 가능 요일 주말 진료 정보 확인 필요"), []);
  assert.deepEqual(factsOf("평일 18:30까지·토요일 14:00까지로 안내돼 있어요"), [
    { key: "평일", value: "~18:30" },
    { key: "토요일", value: "~14:00" },
  ]);
  assert.deepEqual(factsOf("공식 안내 기준 매일 오전 10시~자정 운영입니다"), [{ key: "매일", value: "10:00~24:00" }]);
  assert.deepEqual(factsOf("평일 09:00~18:30까지"), [{ key: "평일", value: "09:00~18:30" }]);
});

test("빗금으로 묶은 요일, '부터'로 이은 시계 시각, 요일 없이 '운영한다'고 한 시간을 읽는다", () => {
  assert.deepEqual(factsOf("진료 가능 요일 월/수 21:00까지, 토/일 13:00까지"), [
    { key: "월요일", value: "~21:00" },
    { key: "수요일", value: "~21:00" },
    { key: "토요일", value: "~13:00" },
    { key: "일요일", value: "~13:00" },
  ]);
  assert.deepEqual(factsOf("주요 장점 09:00부터 22:00까지 운영하며 친절한 진료를 제공함"), [{ key: "영업시간", value: "09:00~22:00" }]);
  assert.deepEqual(factsOf("밤 11시부터 새벽 1시까지 운영한다고 소개되어 있습니다"), [{ key: "영업시간", value: "23:00~01:00" }]);
});

test("조건·가정·추천 문장은 '문 엶'으로 읽지 않는다(시간 값은 읽는다)", () => {
  assert.deepEqual(factsOf("공덕동에서 토요일 오전에 진료받을 곳을 찾는다면 살펴볼 만해요"), []);
  assert.deepEqual(factsOf("평일 늦은 시간이나 주말 진료를 염두에 둘 때 후보로 볼 만하지만"), []);
  assert.deepEqual(factsOf("이른 아침 시간대나 평일 진료 시 친절한 응대로 평이 좋습니다"), []);
  assert.deepEqual(factsOf("토요일에도 진료합니다"), [{ key: "토요일", value: "문 엶" }]);
  assert.deepEqual(factsOf("토요일 09:00~13:00 진료라 급할 때 찾으면 좋아요"), [{ key: "토요일", value: "09:00~13:00" }]);
});

test("'주말에 아플 때' 같은 조건 구절의 요일은 빼고, 단정한 요일만 읽는다", () => {
  assert.deepEqual(factsOf("공휴일 진료가 가능하여 아이가 갑자기 밤에 열이나거나 주말에 아플 때 응급으로 유용하게 찾는 곳입니다"), [{ key: "공휴일", value: "문 엶" }]);
});

test("병원·동물병원 업종은 인스타그램·유튜브와 기사 할 일을 뒤로 미룬다", async () => {
  const { laterFor } = await import("../functions/_lib/sources.js");
  assert.deepEqual([...laterFor("services-pets-vets")].sort(), ["media", "social"]);
  assert.deepEqual([...laterFor("services-health-pediatrics")].sort(), ["media", "social"]);
  assert.equal(laterFor("places-cafes").size, 0);
  assert.equal(laterFor("services-beauty-hair").size, 0);
});

test("범위 앞 오전·오후는 두 시각 모두에 붙인다", () => {
  assert.deepEqual(factsOf("경기도 안내 기준 진료시간은 평일 오후 6~11시"), [{ key: "평일", value: "18:00~23:00" }]);
  assert.deepEqual(factsOf("토요일 오전 9~12시 진료"), [{ key: "토요일", value: "09:00~12:00" }]);
  // 시계 모양은 그대로
  assert.deepEqual(factsOf("평일 오후 13:00~18:00 진료"), [{ key: "평일", value: "13:00~18:00" }]);
  // 끝 시각만 말한 AI와 같은 끝 시각이면 엇갈림이 아니다
  const r = compareFacts([{ model: "a", text: "평일 오후 6~11시 진료" }, { model: "b", text: "평일은 저녁 11시까지 야간진료" }]);
  assert.equal(r[0].conflict, false);
});

test("휴게시간·특정 날짜·일반론은 영업 정보로 읽지 않는다", () => {
  assert.deepEqual(factsOf("월요일부터 목요일까지는 오후 1시 ~ 2시가 휴게시간이에요"), []);
  assert.deepEqual(factsOf("평일에는 오후 1시 30분부터 2시 30분까지 쉬는 시간입니다"), []);
  assert.deepEqual(factsOf("매일 09:00~22:00(점심 13:00~14:00) 운영"), [{ key: "매일", value: "09:00~22:00" }]);
  assert.deepEqual(factsOf("12월 25일 금요일도 휴무로 안내돼 있습니다"), []);
  assert.deepEqual(factsOf("12월 24일 목요일은 오후 1시까지 진료하는 것으로 안내돼 있어"), []);
  assert.deepEqual(factsOf("단독 이비인후과 의원은 일요일 휴무인 경우가 많아"), []);
  assert.deepEqual(factsOf("월~금은 대체로 09:00~18:30이고"), [{ key: "평일", value: "09:00~18:30" }]);
  assert.deepEqual(factsOf("평일(수·일 변동 확인 필요)과 토·일 09:00~13:30 운영").map((f) => f.key), ["평일", "토요일", "일요일"]);
  assert.deepEqual(factsOf("월요일부터 목요일까지 09:00~19:00 진료").map((f) => f.key), ["월요일", "화요일", "수요일", "목요일"]);
});

test("토·일·공휴일처럼 공휴일과 묶은 요일도 읽는다", () => {
  assert.deepEqual(factsOf("토·일·공휴일 오전 9시~오후 6시예요"), [
    { key: "토요일", value: "09:00~18:00" },
    { key: "일요일", value: "09:00~18:00" },
    { key: "공휴일", value: "09:00~18:00" },
  ]);
});

test("제도·사업 이름에 묶은 시간은 영업 종료 시각으로 읽지 않는다", () => {
  assert.deepEqual(factsOf("서울시 ‘우리아이 안심의원’으로 평일 밤 9시까지 운영한다고 안내돼 있어요"), []);
  assert.deepEqual(factsOf("달빛어린이병원으로 지정돼 평일 23:00까지 진료"), []);
  const r = compareFacts([
    { model: "a", text: "평일 08:30~22:00 진료" },
    { model: "b", text: "서울시 '우리아이 안심의원'으로 평일 밤 9시까지 운영한다고 안내돼 있어요" },
  ]);
  assert.equal(r.some((x) => x.conflict), false);
  assert.deepEqual(factsOf("평일 밤 9시까지 진료해요"), [{ key: "평일", value: "~21:00" }]);
});

test("가게 이름에 제도 이름이 들어가도 그 가게 시간은 읽는다", () => {
  assert.deepEqual(factsOf("운영시간 : 월~일 09:00~19:00으로 일요일 방문 선택지에 포함됩니다"), [{ key: "매일", value: "09:00~19:00" }]);
});
