# Arabic text sweep over the signed-in screens that take a record id. Each id in the route is replaced by a real record of the
# invoiced state (the seed has no invoice). For each role the text of both apps is compared in Arabic. Writes one line per screen
# to /tmp/ar_ids.txt. Needs both servers.
import asyncio, json, os, re, csv
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
ACCOUNTS = {"owner": "ahmed@example.test", "company": "maha@albahri.example.test", "officer": "sarah@authority.example.test", "manager": "khalid@authority.example.test", "admin": "noor@platform.example.test", "professional": "professional@example.test", "agent": "agent@example.test"}
IDS = {"vessel": "ves-001", "application": "APP-2026-1284", "payment": "INV-001", "service": "svc-register", "organizations": "org-001", "certificate": "cert-001", "inspection": "ins-001", "tasks": None}
def routes():
    rows = list(csv.DictReader(open("/mnt/user-data/outputs/angular-migration/ROUTE_INVENTORY_v2.csv", encoding="utf-8")))
    out = []
    for r in rows:
        path = r["route"].replace("#/", "")
        if r["area"] not in ACCOUNTS or ":id" not in path: continue
        head = path.split("/")[0] if "/" in path else path
        seg = path.split("/")[1] if path.count("/") >= 1 else ""
        key = seg if seg in IDS else None
        if key is None or IDS[key] is None: continue
        out.append((r["area"], path.replace(":id", IDS[key])))
    return out
async def sign_in(pg, base, st, email):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(300)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, st]); await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(300)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(300)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(600)
async def main():
    base_state = json.loads(open(os.path.join(FIX, "invoiced-state.json"), encoding="utf-8").read()); base_state["language"] = "ar"; st = json.dumps(base_state)
    plan = routes()
    out = open("/tmp/ar_ids.txt", "w", encoding="utf-8")
    out.write(f"routes to check: {len(plan)}\n"); out.flush()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for role, email in ACCOUNTS.items():
            mine = [path for area, path in plan if area == role]
            if not mine: continue
            pages = {}
            for label, base in [("ref", "http://localhost:8765"), ("port", "http://localhost:8791")]:
                ctx = await b.new_context(viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
                await sign_in(pg, base, st, email)
                pages[label] = {}
                for path in mine:
                    await pg.goto(base + "/#/" + path, wait_until="networkidle"); await pg.wait_for_timeout(350)
                    pages[label][path] = re.sub(r"\s+", " ", (await pg.locator("main").first.inner_text()).strip()) if await pg.locator("main").count() else "<no main>"
                await ctx.close()
            for path in mine:
                r, a = pages["ref"][path], pages["port"][path]
                out.write(f"{'SAME' if r == a else 'DIFF'} {role} {path} | ref {len(r)} | port {len(a)}\n"); out.flush()
        out.write("DONE\n"); out.close()
        await b.close()
asyncio.run(main())
