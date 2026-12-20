// GenRank.com 응답을 불러와 화면용 자료로 묶는 곳(함수 라우트에서 함께 쓴다).
import { genrankGet } from "./genrank.js";
import { buildCatalog } from "./catalog.js";

const DAY = 60 * 60 * 24;

export async function loadCatalog(env) {
  const [regions, categories] = await Promise.all([
    genrankGet(env, "/regions?language=ko", { maxAgeSeconds: DAY }),
    genrankGet(env, "/categories?language=ko", { maxAgeSeconds: DAY }),
  ]);
  return { catalog: buildCatalog(regions.body, categories.body), stale: regions.stale || categories.stale };
}
