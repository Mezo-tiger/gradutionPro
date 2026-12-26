# Responsive check at 1440, 768 and 390 pixels: for each page, the page width against the window width (a sideways scroll is a
# failure) and the text of the main area in both apps. Writes one line per page and width. Needs both servers.
import asyncio, json, os
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
WIDTHS = [1440, 768, 390]
PUBLIC = []
SIGNED = [("manager/dashboard", "khalid@authority.example.test"), ("officer/applications", "sarah@authority.example.test"), ("admin/dashboard", "noor@platform.example.test"), ("company/dashboard", "maha@albahri.example.test")]
async def measure(pg, base, path, width):
    await pg.set_viewport_size({"width": width, "height": 900})
    await pg.goto(base + "/#/" + path, wait_until="networkidle"); await pg.wait_for_timeout(600)
    sw = await pg.evaluate("document.documentElement.scrollWidth")
    return sw, await pg.evaluate("document.querySelector('main') ? document.querySelector('main').innerText.trim().length : -1")
async def login(pg, base, st, email):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(300)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, st]); await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(300)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(300)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(600)
async def main():
    st = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for path in PUBLIC + [x[0] for x in SIGNED]:
            for width in WIDTHS:
                res = {}
                for label, base in [("ref", "http://localhost:8765"), ("port", "http://localhost:8791")]:
                    ctx = await b.new_context(viewport={"width": width, "height": 900}); pg = await ctx.new_page()
                    if path in dict(SIGNED):
                        await login(pg, base, st, dict(SIGNED)[path])
                    else:
                        await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(300)
                        await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, st]); await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(300)
                    res[label] = await measure(pg, base, path, width)
                    await ctx.close()
                (rs, rt), (ps, pt) = res["ref"], res["port"]
                overflow = "OVERFLOW" if ps > width + 1 else "fits"
                ref_overflow = "ref overflows" if rs > width + 1 else ""
                print(f"{path:24} {width:5}px | port scrollWidth {ps} ({overflow}) | ref {rs} {ref_overflow} | text {'same' if rt == pt else 'DIFF'}")
        await b.close()
asyncio.run(main())
