# Parity for an unknown company on the administrator's organization page (D3): the notice text, the layout and the link.
import asyncio, os
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); res = {}
        state = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            pg = await (await b.new_context(viewport={"width":1280,"height":900})).new_page()
            await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
            await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
            await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
            await pg.fill("input[name='email']", "noor@platform.example.test"); await pg.fill("input[name='password']", "demo-password")
            await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
            await pg.goto(base + "/#/admin/organizations/org-999", wait_until="networkidle"); await pg.wait_for_timeout(900)
            res[label] = {
                "main": (await pg.locator("main").inner_text()).strip(),
                "links": await pg.evaluate("[...document.querySelectorAll('main a.btn')].map(a => a.getAttribute('href'))"),
                "heading": (await pg.locator("main h1").first.inner_text()).strip(),
            }
        v, a = res["vanilla"], res["angular"]
        ok = v == a
        print("main text:", "same" if v["main"] == a["main"] else f"DIFFERENT\n  vanilla: {v['main']!r}\n  angular: {a['main']!r}")
        print("heading:", v["heading"], "|", a["heading"])
        print("links:", v["links"], a["links"], "same" if v["links"] == a["links"] else "DIFFERENT")
        print("ALL MISSING-COMPANY CHECKS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
