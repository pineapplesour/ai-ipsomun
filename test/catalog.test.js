import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCatalog, findPair } from "../functions/_lib/catalog.js";

const regions = {
  regions: [
    { id: "s", slug: "seoul", name_ko: "서울특별시", parent_id: null, aliases: [], leaves: [] },
    { id: "m", slug: "seoul-mapo", name_ko: "마포구", parent_id: "s", aliases: ["마포", "홍대"], leaves: [
      { key: "kids", published: true, weeks_measured: 4 },
      { key: "hidden", published: false, weeks_measured: 1 },
    ] },
  ],
};
const categories = { categories: [
  { key: "health", name_ko: "의료 서비스", parent_key: null },
  { key: "kids", name_ko: "소아과", parent_key: "health" },
  { key: "hidden", name_ko: "숨김", parent_key: "health" },
] };

test("공개된 지역·업종만 고를 수 있게 한다", () => {
  const c = buildCatalog(regions, categories);
  assert.equal(c.regions.length, 1);
  assert.equal(c.regions[0].label, "서울 마포구");
  assert.deepEqual(c.regions[0].leaves.map((l) => l.key), ["kids"]);
  assert.equal(c.regions[0].leaves[0].group, "의료 서비스");
  assert.ok(findPair(c, "seoul-mapo", "kids"));
  assert.equal(findPair(c, "seoul-mapo", "hidden"), null);
});

test("목록은 업종 사전으로 줄여 보내고, 펴면 원래 모양과 같다", async () => {
  const { packCatalog, expandCatalog } = await import("../functions/_lib/catalog.js");
  const catalog = {
    regions: [
      { slug: "a", name: "마포구", parent: "서울", label: "서울 마포구", aliases: ["공덕"], leaves: [{ key: "k1", name: "소아과", group: "의료", weeksMeasured: 9 }, { key: "k2", name: "카페", group: "음식", weeksMeasured: 4 }] },
      { slug: "b", name: "부산", parent: null, label: "부산", aliases: [], leaves: [{ key: "k2", name: "카페", group: "음식", weeksMeasured: 5 }] },
    ],
  };
  const packed = packCatalog(catalog);
  assert.equal(packed.leaves.length, 2);
  assert.deepEqual(expandCatalog(packed).regions, catalog.regions);
});
