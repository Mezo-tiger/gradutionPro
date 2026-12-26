import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the administrator's audit log on the seeded records: the text, the table tools (search, sorting, paging state)
# and the settled screenshot. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
KEY = "maritime.platform.final.v1"
async def load(pg, base, state):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle")
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def run(pg, base, state):
    out = {}
    await load(pg, base, state)
    # The owner saves a profile first, so the log has more than one entry to search and sort.
    await sign_in(pg, base, "ahmed@example.test")
    await pg.goto(base + "/#/owner/profile", wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.locator("form[data-form='profile'] button[type=submit]").click(); await pg.wait_for_timeout(600)
    await sign_in(pg, base, "noor@platform.example.test")
    await pg.goto(base + "/#/admin/audit", wait_until="networkidle"); await pg.wait_for_timeout(900)
    import re
    out["text"] = re.sub(r"\d", "#", (await pg.locator("main").inner_text()).strip())
    out["rows"] = await pg.evaluate("[...document.querySelectorAll('main tbody tr:not([hidden])')].length")
    if await pg.locator("[data-table-search]").count():
        out["count"] = (await pg.locator("[data-table-count]").inner_text()).strip()
        await pg.fill("[data-table-search]", "APP-2026"); await pg.wait_for_timeout(200)
        out["search APP-2026"] = (await pg.locator("[data-table-count]").inner_text()).strip()
        await pg.fill("[data-table-search]", ""); await pg.wait_for_timeout(200)
        await pg.locator("th[data-sort]").first.click(); await pg.wait_for_timeout(200)
        # The times differ by the minute between the two runs, so the order is compared with the digits masked.
        import re
        vals = await pg.evaluate("[...document.querySelectorAll('main tbody tr:not([hidden]) td:first-child')].map(e => e.textContent.trim()).slice(0,2)")
        out["sort when asc first"] = [re.sub(r"\d", "#", x) for x in vals]
    
    # The toast element stays in the page after it fades in both apps, so it is hidden for the picture only.
    await pg.evaluate("document.querySelectorAll('.toast').forEach(e => e.style.display = 'none')")
    await pg.wait_for_timeout(300)
    await pg.screenshot(path="/tmp/aud.png", full_page=True)
    return out, Image.open("/tmp/aud.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        seed = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
        ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
        v, vimg = await run(pv, "http://localhost:8765", seed)
        a, aimg = await run(pa, "http://localhost:8791", seed)
        h=min(vimg.size[1],aimg.size[1]); w=min(vimg.size[0],aimg.size[0])
        d=ImageChops.difference(vimg.crop((0,0,w,h)),aimg.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
        pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
        ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:200]}\n   angular: {str(a[k])[:200]}")
        # Pixels: the only allowed difference is the time column, which was written at a different minute in each run.
        d_box = d.getbbox()
        ok &= pct == 0
        print("pixels:", pct, "%", "bbox", d_box, "| angular rows:", a["rows"])
        print("ALL AUDIT CHECKS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
