// 응답 도우미: JSON, 브라우저 캐시 시간, 오류 모양을 한곳에서 정한다.

export function json(data, { status = 200, maxAge = 0 } = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    },
  });
}

export function errorJson(err) {
  const status = err.status && err.status >= 400 ? err.status : 500;
  return json({ error: err.message || "알 수 없는 오류", code: err.code || "ERROR" }, { status });
}
