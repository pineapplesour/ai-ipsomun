// GET /api/catalog → 고를 수 있는 지역과 업종 목록
import { loadCatalog } from "../_lib/data.js";
import { json, errorJson } from "../_lib/http.js";
import { packCatalog } from "../_lib/catalog.js";

export async function onRequestGet({ env }) {
  try {
    const { catalog, stale } = await loadCatalog(env);
    return json({ ...packCatalog(catalog), stale }, { maxAge: 3600 });
  } catch (err) {
    return errorJson(err);
  }
}

// HEAD 요청도 같은 헤더로 답한다(본문은 런타임이 버린다)
export const onRequestHead = onRequestGet;
