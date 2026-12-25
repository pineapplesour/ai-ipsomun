"""화면 E2E 점검 + 스크린샷.
사용: python e2e/smoke.py BASE_URL SHOTDIR [STALE_URL]
  STALE_URL: 키 없이 --seed --stale 로 띄운 로컬 서버. 주면 오류·늦은 자료 화면도 점검한다(실제 GenRank.com을 부르지 않음)."""
import sys, os, json, urllib.request, urllib.parse
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1].rstrip("/"), sys.argv[2]
STALE = sys.argv[3].rstrip("/") if len(sys.argv) > 3 else None
os.makedirs(OUT, exist_ok=True)
# 점검할 조합(환경 변수로 바꿀 수 있음). 우리 가게는 이번 주 AI끼리 영업 정보가 엇갈린 가게가 있으면 그 가게를 고른다.
REGION = os.environ.get("E2E_REGION", "seoul-mapo")
QUERY = os.environ.get("E2E_QUERY", "마포")
LEAF = os.environ.get("E2E_LEAF", "services-health-pediatrics")
QTEXT = os.environ.get("E2E_QTEXT", "마포 소아과 추천해 줘")
_m = json.load(urllib.request.urlopen(f"{BASE}/api/market?region={REGION}&leaf={LEAF}", timeout=60))
_named = [x for x in _m["shops"] if x["namedBy"] and not x["platform"]]
_clash = [x for x in _named if x["factClash"]]
ME = (_clash or _named)[0]["slug"]
HAS_CLASH = bool(_clash)
_me = next(x for x in _named if x["slug"] == ME)
ME_NAMED, ME_CLASH = _me["namedBy"], _me["factClash"]
import datetime
PREV_WEEK = (datetime.date.fromisoformat(_m["week"]["start"]) - datetime.timedelta(days=7)).isoformat()
CHROME = os.path.expanduser("~/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome")
fails, errs = [], []


def check(cond, msg):
    print(("ok  " if cond else "FAIL"), msg)
    if not cond:
        fails.append(msg)


def shot(pg, name):
    pg.screenshot(path=f"{OUT}/{name}.png", full_page=True)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME if os.path.exists(CHROME) else None)
    for name, vw, vh in [v for v in [("desk", 1280, 900), ("phone", 390, 844)] if os.environ.get("E2E_VIEW", v[0]) == v[0]]:
        ctx = b.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=2 if name == "phone" else 1, locale="ko-KR")
        ctx.grant_permissions(["clipboard-read", "clipboard-write"])
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and "status of 400" not in m.text and "status of 500" not in m.text and "status of 503" not in m.text and errs.append(m.text))

        pg.goto(BASE + "/")
        pg.wait_for_selector("#region:not([disabled])", timeout=20000)
        check("출처: GenRank.com" in pg.text_content("body"), f"{name}: 첫 화면에 출처 표기")
        pg.wait_for_selector("#preview:not([hidden])", timeout=20000)
        check("영업시간을 말하지 않았어요" in pg.text_content("#preview") and pg.locator("#preview .find-card").count() >= 1, f"{name}: 첫 화면에 예시 8곳 점검 결과")
        if pg.locator(".examples .chip.hot").count():
            check(pg.locator("#versus .vs > div").count() >= 2, f"{name}: 첫 화면 맨 위에 AI끼리 엇갈린 실제 값")
        check(pg.locator("#how[open]").count() == (0 if name == "phone" else 1), f"{name}: 단계 설명은 휴대폰에서만 접힘")
        check(pg.locator(".examples .chip").count() >= 4, f"{name}: 예시 버튼(서버가 훑은 순서)")
        shot(pg, f"{name}-1-home")

        pg.fill("#region", QUERY)
        pg.click(f"#region-list button[data-slug='{REGION}']")
        pg.select_option("#leaf", LEAF)
        pg.click("#go")
        pg.wait_for_selector(".qhead .q", timeout=30000)
        body = pg.text_content("body")
        check(QTEXT in body, f"{name}: 질문 문장 표시")
        check("측정 주" in body and "GenRank.com" in body, f"{name}: 측정 주와 출처 표시")
        check(pg.locator(".ai-card").count() == 6, f"{name}: AI 카드 6개")
        shot(pg, f"{name}-2-market")

        pg.click(f"#shop-list [data-me='{ME}']")
        pg.wait_for_selector("#me .big", timeout=20000)
        check(pg.locator("#me .ai-pill").count() == 6, f"{name}: 우리 가게 AI 6곳 표시")
        check(pg.locator("#me .todo li").count() >= 1, f"{name}: 할 일 목록")
        if HAS_CLASH:
            check(pg.locator("#me .facts li.clash").count() >= 1, f"{name}: AI끼리 엇갈린 영업 정보 표시({ME})")
            check(pg.locator("#me .facts .proof-box[open] .proof").count() >= 2, f"{name}: 엇갈린 값마다 AI가 쓴 근거 문장")
        check(pg.locator("#me ul.todo > li:visible").count() <= 3, f"{name}: 할 일은 처음에 3개까지만 보임")
        check(pg.locator("#me details.grp").count() >= 4 and pg.locator("#me details.grp[open]").count() == 1, f"{name}: 묶음은 하나만 펼침(엇갈림이 있으면 영업 정보, 없으면 소개한 말)")
        check(pg.locator("details#more-all[open]").count() == 0, f"{name}: 동네 전체 결과는 접혀 있음")
        check(pg.locator("#me #draft").count() == 1, f"{name}: 소개 글에 채울 칸")
        pg.locator("#me .todo input").first.check()
        # 지난주에 한 일은 이번 주 할 일과 같은 종류 두 개로 둔다(그때 빠뜨린 AI = 이번 주 할 일에 적힌 AI)
        _t = json.load(urllib.request.urlopen(f"{BASE}/api/market?region={REGION}&leaf={LEAF}&me={urllib.parse.quote(ME)}", timeout=60))["me"]["todo"][:2]
        DID = [{"kind": t["kind"], "title": t["title"], "models": t["models"] if t["kind"] not in ("fix-facts", "fill-hours") else [], "keys": [v["key"] for v in t.get("values", [])]} for t in _t]
        # 고친 뒤 확인: 지난주에 이 기기로 점검했던 기록을 시험으로 넣고(한 일 1개, 그때 꼽은 AI 1곳, 엇갈린 정보) 맨 위 상자를 본다
        pg.evaluate("""([key, week, named, clash, did]) => localStorage.setItem(key, JSON.stringify({[week]: {ai: named.length, done: did.map((d) => d.title), did, named, clash}}))""",
                    [f"log:{_m['question']['slug']}:{ME}", PREV_WEEK, ME_NAMED[:1], ME_CLASH or ["영업시간"], DID])
        pg.reload()
        pg.wait_for_selector("#me .todo", timeout=20000)
        check(pg.locator("#me .todo input").first.is_checked(), f"{name}: 할 일 체크가 새로고침 뒤에도 남음")
        check(pg.locator("#me .followup li").count() >= 2, f"{name}: 지난 점검 뒤 달라진 것(한 일마다 이번 주 결과)")
        check(pg.locator("#me .todo .again-badge").count() >= 1, f"{name}: 이번 주 할 일에 '지난주에 한 일' 표시")
        # 다른 기기에서 점검표 링크로 열기: 링크의 log= 값만으로 지난 점검 상자가 이어지는지(새 브라우저 공간, 저장 기록 없음)
        if name == "phone":
            packed = pg.evaluate("""() => { const u = new URL(location.href); return u.search; }""")
            link = pg.evaluate("""(key) => { const all = localStorage.getItem(key); const b = new TextEncoder().encode(all);
                return btoa(String.fromCharCode(...b)).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, ""); }""", f"log:{_m['question']['slug']}:{ME}")
            ctx2 = b.new_context(viewport={"width": vw, "height": vh}, locale="ko-KR")
            pg2 = ctx2.new_page()
            pg2.goto(BASE + "/" + packed + "&log=" + link)
            pg2.wait_for_selector("#me .todo", timeout=20000)
            check(pg2.locator("#me .followup li").count() >= 2, f"{name}: 다른 기기에서 점검표 링크로 열어도 지난 점검 상자")
            check("log=" not in pg2.url, f"{name}: 기록을 합친 뒤 주소에서 log= 지움")
            ctx2.close()
        pg.evaluate("window.scrollTo(0,0)")
        shot(pg, f"{name}-3-me")

        check(pg.locator("details#picker").count() == 1, f"{name}: 가게를 고른 뒤 고르기 카드는 접힘")
        h = pg.evaluate("document.documentElement.scrollHeight")
        check(h < 3100 if name == "phone" else True, f"{name}: 우리 가게 화면 세로 길이 {h}px")
        pg.click("details#picker > summary")
        pg.click("#picker [data-me='none']")
        pg.wait_for_selector("#find-form", timeout=20000)
        check(True, f"{name}: 목록에 없어요 화면")
        pg.fill("#find-name", "우리동네없는집")
        pg.click("#find-form button")
        pg.wait_for_selector("text=어디에도", timeout=20000)
        check("find=" in pg.url, f"{name}: 목록에 없는 가게 이름으로 원문 찾기")
        check("적기" in pg.locator("#me ul.todo").text_content(), f"{name}: 목록에 없는 가게 할 일에 꼽힌 가게 소개에 되풀이된 말")
        pg.goto(BASE + f"/?r={REGION}&c={LEAF}&me=none")
        pg.wait_for_function("location.search.includes('find=')", timeout=20000)
        check(True, f"{name}: 기억해 둔 가게 이름으로 다음에 자동으로 찾기")
        pg.wait_for_selector("#me .log", state="attached", timeout=20000)
        check(pg.locator("#me .log li").count() >= 1, f"{name}: 내 점검 기록 표시")
        shot(pg, f"{name}-4-absent")

        pg.goto(BASE + "/?r=seoul-mapo&c=places-unknown")
        pg.wait_for_selector("text=이 지역·업종은 아직 볼 수 없어요", timeout=20000)
        pg.wait_for_selector("#suggest [data-r]", timeout=20000)
        check(pg.locator("#suggest [data-r]").count() >= 3, f"{name}: 없는 조합이면 볼 수 있는 조합을 권함")
        shot(pg, f"{name}-5-error")

        # 가로 넘침 확인(휴대폰)
        pg.goto(BASE + "/?r=busan&c=places-cafes")
        pg.wait_for_selector(".qhead .q", timeout=30000)
        over = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(over <= 1, f"{name}: 가로 넘침 없음 ({over}px)")
        if STALE:
            pg.goto(STALE + "/?r=seoul-mapo&c=services-health-pediatrics")
            pg.wait_for_selector(".notice.warn", timeout=20000)
            check("저장해 둔 결과" in pg.text_content(".qhead"), f"{name}: 늦은 자료 안내")
            shot(pg, f"{name}-6-stale")
            pg.goto(STALE + "/?r=seoul-mapo&c=services-health-dental")
            pg.wait_for_selector("[data-act=retry]", timeout=20000)
            check("불러오지 못했어요" in pg.text_content("body"), f"{name}: GenRank.com 오류 안내와 다시 불러오기")
            shot(pg, f"{name}-7-upstream-error")
        ctx.close()
    b.close()

print("errors:", errs[:5])
print("FAILS:", len(fails))
sys.exit(1 if fails or errs else 0)
