// 로컬 실행용 작은 서버: public/ 을 내보내고 /api/* 는 functions/ 의 핸들러를 그대로 부른다.
// 사용: GENRANK_API_KEY=grk_... node scripts/local-server.mjs [포트]
//   또는 .dev.vars 파일(GENRANK_API_KEY=...)을 두고 실행. 응답 저장은 메모리에 한다.
//   --seed <폴더> : {path, body} JSON 파일들을 미리 저장본으로 넣는다(키 없이 화면 시험할 때).
//   --stale      : 질문 저장본을 사흘 전 것으로 넣는다(늦은 자료 안내 화면 시험).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const seedAt = args.indexOf("--seed");
const seedDir = seedAt >= 0 ? args.splice(seedAt, 2)[1] : null;
// --stale : 저장본을 오래된 것으로 넣어 "저장해 둔 결과" 안내 화면을 시험한다(키 없이 쓸 때)
const staleAt = args.indexOf("--stale");
const stale = staleAt >= 0 && args.splice(staleAt, 1).length > 0;
const port = Number(args[0] || 8788);

const env = { GENRANK_API_KEY: process.env.GENRANK_API_KEY };
const devVars = path.join(root, ".dev.vars");
if (!env.GENRANK_API_KEY && fs.existsSync(devVars)) {
  for (const line of fs.readFileSync(devVars, "utf8").split("\n")) {
    const m = line.match(/^\s*GENRANK_API_KEY\s*=\s*"?([^"\s]+)"?/);
    if (m) env.GENRANK_API_KEY = m[1];
  }
}

const kv = new Map();
env.CACHE = { get: async (k) => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v) };
if (seedDir) {
  const seeds = fs.readdirSync(seedDir).filter((n) => n.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(seedDir, f), "utf8")));
  // 늦은 저장본은 측정 시각 한 시간 뒤에 저장한 것으로 넣는다(사흘 전으로 넣으면 측정 시각보다 앞설 수 있다).
  // 측정 시각이 없거나 너무 최근(12시간 안)이면 사흘 전으로 둔다.
  const measured = Math.max(0, ...seeds.map(({ body }) => Date.parse(body?.meta?.measured_at || "") || 0));
  const oldAt = measured && Date.now() - (measured + 36e5) > 12 * 36e5 ? measured + 36e5 : Date.now() - 3 * 864e5;
  for (const { path: p, body } of seeds) {
    const old = stale && p.startsWith("/questions/");
    kv.set("gr:v1:" + p, JSON.stringify({ savedAt: old ? oldAt : Date.now(), body }));
  }
  console.log(`저장본 ${kv.size}개를 넣었어요`);
}

const routes = {
  "/api/catalog": "functions/api/catalog.js",
  "/api/market": "functions/api/market.js",
  "/api/spotlight": "functions/api/spotlight.js",
};
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png" };

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    if (routes[url.pathname]) {
      const mod = await import(pathToFileURL(path.join(root, routes[url.pathname])).href);
      const response = await mod.onRequestGet({ request: new Request(url), env });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    let file = path.join(root, "public", decodeURIComponent(url.pathname));
    if (!file.startsWith(path.join(root, "public"))) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) file = path.join(root, "public", "index.html");
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, () => console.log(`http://localhost:${port}`));
