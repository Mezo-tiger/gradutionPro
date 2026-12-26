# Parity for the administrator's roles and permissions matrix: the text, every row (permission and marks), and the settled
# screenshot. Needs both servers.
import asyncio, os
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def run(pg, base, state):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", "noor@platform.example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(base + "/#/admin/roles", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    rows = await pg.evaluate("[...document.querySelectorAll('main table tr')].map(r => [...r.cells].map(c => c.innerText.trim()).join(' | '))")
    await pg.mouse.move(1, 1); await pg.wait_for_timeout(2000)
    await pg.screenshot(path=f"/tmp/roles_{base[-4:].replace(':','')}.png", full_page=True)
    return text, rows, Image.open(f"/tmp/roles_{base[-4:].replace(':','')}.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
        ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
        tv, rv, vi = await run(pv, "http://localhost:8765", state)
        ta, ra, ai = await run(pa, "http://localhost:8791", state)
        h=min(vi.size[1],ai.size[1]); w=min(vi.size[0],ai.size[0])
        d=ImageChops.difference(vi.crop((0,0,w,h)),ai.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
        pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
        ok = tv == ta and rv == ra and pct == 0
        print("text:", "same" if tv == ta else "DIFFERENT", "| rows:", len(ra), "same" if rv == ra else f"DIFFERENT {rv[:2]} vs {ra[:2]}", "| pixels:", pct, "%")
        print("first rows:", ra[:2])
        print("ALL ROLES CHECKS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
