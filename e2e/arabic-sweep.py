# Arabic text sweep over every signed-in screen in the inventory that has no record id: for each role, signs in to both apps
# with the language set to Arabic and compares the visible text of the main area. Writes one line per screen to
# /tmp/ar_sweep.txt. Needs both servers.
import asyncio, json, os, re, csv
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
ACCOUNTS = {"owner": "ahmed@example.test", "company": "maha@albahri.example.test", "officer": "sarah@authority.example.test", "manager": "khalid@authority.example.test", "admin": "noor@platform.example.test", "professional": "professional@example.test", "agent": "agent@example.test"}
def routes():
    rows = list(csv.DictReader(open("/mnt/user-data/outputs/angular-migration/ROUTE_INVENTORY_v2.csv", encoding="utf-8")))
    return [(r["area"], r["route"].replace("#/", "")) for r in rows if r["area"] in ACCOUNTS and ":" not in r["route"]]
async def sign_in(pg, base, st, email):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(300)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, st]); await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(300)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(300)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(600)
async def main():
    base_state = json.loads(open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()); base_state["language"] = "ar"; st = json.dumps(base_state)
    out = open("/tmp/ar_sweep.txt", "w", encoding="utf-8")
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for role, email in ACCOUNTS.items():
            pages = {}
            for label, base in [("ref", "http://localhost:8765"), ("port", "http://localhost:8791")]:
                ctx = await b.new_context(viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
                await sign_in(pg, base, st, email)
                pages[label] = {}
                for area, path in routes():
                    if area != role: continue
                    await pg.goto(base + "/#/" + path, wait_until="networkidle"); await pg.wait_for_timeout(350)
                    pages[label][path] = re.sub(r"\s+", " ", (await pg.locator("main").first.inner_text()).strip()) if await pg.locator("main").count() else "<no main>"
                await ctx.close()
            for path in pages["ref"]:
                r, a = pages["ref"][path], pages["port"].get(path, "<missing>")
                out.write(f"{'SAME' if r == a else 'DIFF'} {role} {path} | ref {len(r)} | port {len(a)}\n")
                out.flush()
        out.write("DONE\n"); out.close()
        await b.close()
asyncio.run(main())
