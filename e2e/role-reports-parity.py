# Parity for the officer's performance page and the manager's analytics page on the seeded records: text, the bars and the
# settled screenshots. Needs both servers.
import asyncio, difflib
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
CASES = [("sarah@authority.example.test", "officer"), ("khalid@authority.example.test", "manager")]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def capture(pg, base, role):
    await pg.goto(f"{base}/#/{role}/reports", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/rr.png", full_page=True)
    return text, Image.open("/tmp/rr.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role in CASES:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            await sign_in(pv, "http://localhost:8765", email); tv, vimg = await capture(pv, "http://localhost:8765", role)
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            await sign_in(pa, "http://localhost:8791", email); ta, aimg = await capture(pa, "http://localhost:8791", role)
            h=min(vimg.size[1],aimg.size[1]); w=min(vimg.size[0],aimg.size[0])
            d=ImageChops.difference(vimg.crop((0,0,w,h)),aimg.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = tv == ta and pct == 0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+role, "| text", "same" if tv==ta else "DIFFERENT", "| pixels", pct, "%", "|", ta[:70].replace("\n"," | "))
            if tv != ta:
                for l in difflib.unified_diff(tv.split("\n"), ta.split("\n"), lineterm="", n=0): print("   ", l)
            await ctx_v.close(); await ctx_a.close()
        print("ALL ROLE REPORTS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
