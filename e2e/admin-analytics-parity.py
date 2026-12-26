# Parity for the administrator's analytics on two states: the seeded records, and a state with a paid invoice. Compares the
# text and the settled screenshot. Needs both servers.
import asyncio, os
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def run(pg, base, state, tag):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", "noor@platform.example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(base + "/#/admin/analytics", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    await pg.mouse.move(1, 1); await pg.wait_for_timeout(2000)
    path = f"/tmp/an_{tag}.png"
    await pg.screenshot(path=path, full_page=True)
    return text, Image.open(path).convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for name in ["seed-state.json", "paid-state.json"]:
            state = open(os.path.join(FIX, name), encoding="utf-8").read()
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            tv, vi = await run(pv, "http://localhost:8765", state, "v" + name[:4])
            ta, ai = await run(pa, "http://localhost:8791", state, "a" + name[:4])
            h=min(vi.size[1],ai.size[1]); w=min(vi.size[0],ai.size[0])
            d=ImageChops.difference(vi.crop((0,0,w,h)),ai.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = tv == ta and pct == 0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+name, "| text", "same" if tv == ta else "DIFFERENT", "| pixels", pct, "%", "|", ta[len(ta)-120:].replace("\n"," | "))
            await ctx_v.close(); await ctx_a.close()
        print("ALL ANALYTICS CHECKS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
