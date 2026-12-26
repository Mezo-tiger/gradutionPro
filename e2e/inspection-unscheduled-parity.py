# Parity for an inspection that is requested but not yet scheduled (D4). The source shows its date as 1 Jan 1970; the port
# shows "Not scheduled" (a deliberate difference recorded in the decisions log). Every other part of the row must match.
import asyncio, os
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); res = {}
        state = open(os.path.join(FIX, "inspection-setup.json"), encoding="utf-8").read()
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            pg = await (await b.new_context(viewport={"width":1280,"height":900})).new_page()
            await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
            await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
            await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
            await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
            await pg.fill("input[name='email']", "sarah@authority.example.test"); await pg.fill("input[name='password']", "demo-password")
            await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
            await pg.goto(base + "/#/officer/inspections", wait_until="networkidle"); await pg.wait_for_timeout(900)
            rows = await pg.evaluate("[...document.querySelectorAll('main .data-row')].map(r => r.textContent.replace(/\\s+/g,' ').trim())")
            res[label] = [r for r in rows if "Requested" in r]
        v, a = res["vanilla"], res["angular"]
        print("vanilla row:", v); print("angular row:", a)
        expected_v = [r.replace("1 Jan 1970", "<DATE>") for r in v]
        expected_a = [r.replace("Not scheduled", "<DATE>") for r in a]
        ok = expected_v == expected_a and any("1 Jan 1970" in r for r in v) and any("Not scheduled" in r for r in a)
        print("only the date token differs:", "yes" if ok else "no")
        print("ALL UNSCHEDULED-INSPECTION CHECKS IDENTICAL EXCEPT THE DATE" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
