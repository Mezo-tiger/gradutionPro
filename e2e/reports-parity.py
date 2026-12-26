import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the reports page for the owner and the company: the figures, the status distribution (text) and settled
# pixels, on the seeded records and on a state with a paid invoice. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
KEY = "maritime.platform.final.v1"
CASES = [("seed", "ahmed@example.test", "owner"), ("seed", "maha@albahri.example.test", "company"), ("paid", "maha@albahri.example.test", "company")]
async def load(pg, base, state):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle")
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def capture(pg, base, state, email, role):
    await load(pg, base, state); await sign_in(pg, base, email)
    await pg.goto(f"{base}/#/{role}/reports", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/rep.png", full_page=True)
    return text, Image.open("/tmp/rep.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        states = {"seed": open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read(), "paid": open(os.path.join(FIX, "paid-state.json"), encoding="utf-8").read()}
        for name, email, role in CASES:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            tv, vimg = await capture(pv, "http://localhost:8765", states[name], email, role)
            ta, aimg = await capture(pa, "http://localhost:8791", states[name], email, role)
            h=min(vimg.size[1],aimg.size[1]); w=min(vimg.size[0],aimg.size[0])
            d=ImageChops.difference(vimg.crop((0,0,w,h)),aimg.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = tv == ta and pct == 0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+f"{name} {role}", "| text", "same" if tv==ta else "DIFFERENT", "| pixels", pct, "%", "|", ta[:60].replace("\n"," | "))
            if tv != ta:
                import difflib
                for l in difflib.unified_diff(tv.split("\n"), ta.split("\n"), lineterm="", n=0): print("   ", l)
            await ctx_v.close(); await ctx_a.close()
        print("ALL REPORTS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
