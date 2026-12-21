// 화면 전환과 서버 호출. 주소(?r=지역&c=업종&me=가게)에 상태를 담아 링크로 다시 열 수 있게 한다.
import { renderHome } from "./home.js";
import { renderMarket, renderMarketLoading, renderMarketError } from "./market.js";

const root = document.getElementById("app");
const memo = new Map();

export class ApiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function api(path) {
  if (memo.has(path)) return memo.get(path);
  const promise = (async () => {
    let res;
    try {
      res = await fetch(path, { headers: { accept: "application/json" } });
    } catch {
      throw new ApiError("인터넷 연결을 확인해 주세요", "NETWORK", 0);
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(body.error || "잠시 뒤 다시 시도해 주세요", body.code, res.status);
    return body;
  })();
  memo.set(path, promise);
  promise.catch(() => memo.delete(path));
  return promise;
}

// /api/catalog는 업종 사전 + 지역별 [업종 번호, 측정 주 수]로 줄여 온다(functions/_lib/catalog.js packCatalog). 화면에서 쓰는 모양으로 편다.
export async function loadCatalog() {
  const packed = await api("/api/catalog");
  if (packed?.v !== 2) return packed;
  if (!packed.expanded) {
    packed.expanded = {
      stale: packed.stale,
      regions: packed.regions.map((r) => {
        const leaves = [];
        for (let i = 0; i < r.l.length; i += 2) {
          const [key, name, group] = packed.leaves[r.l[i]];
          leaves.push({ key, name, group, weeksMeasured: r.l[i + 1] });
        }
        return { slug: r.slug, name: r.name, parent: r.parent, label: r.parent ? `${r.parent} ${r.name}` : r.name, aliases: r.aliases, leaves };
      }),
    };
  }
  return packed.expanded;
}

export function readParams() {
  const p = new URLSearchParams(location.search);
  return { region: p.get("r") || "", leaf: p.get("c") || "", me: p.get("me") || "", find: p.get("find") || "" };
}

export function go({ region, leaf, me, find } = {}, { replace = false } = {}) {
  const p = new URLSearchParams();
  if (region) p.set("r", region);
  if (leaf) p.set("c", leaf);
  if (me) p.set("me", me);
  if (find) p.set("find", find);
  const url = p.toString() ? `?${p}` : location.pathname;
  history[replace ? "replaceState" : "pushState"](null, "", url);
  route();
}

let routeToken = 0;
async function route() {
  const token = ++routeToken;
  const { region, leaf, me, find } = readParams();
  if (!region || !leaf) {
    document.title = "AI 입소문 점검표 - 우리 가게는 AI 추천에 나올까?";
    renderHome(root);
    return;
  }
  const scrollTop = root.dataset.view === "market" && root.dataset.key === `${region}|${leaf}`;
  if (!scrollTop) renderMarketLoading(root);
  try {
    const q = new URLSearchParams({ region, leaf });
    if (me) q.set("me", me);
    if (me === "none" && find) q.set("find", find);
    const market = await api(`/api/market?${q}`);
    if (token !== routeToken) return;
    document.title = `${market.question.text} - AI 입소문 점검표`;
    renderMarket(root, market, { me });
    root.dataset.view = "market";
    root.dataset.key = `${region}|${leaf}`;
    if (!scrollTop) window.scrollTo(0, 0);
  } catch (err) {
    if (token !== routeToken) return;
    renderMarketError(root, err, () => route());
  }
}

document.addEventListener("click", (e) => {
  const a = e.target.closest("a[data-nav='home']");
  if (a && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    go({});
  }
});
window.addEventListener("popstate", route);
route();
