# Parity for the inspections page for the owner, the company, the officer and the manager: the text (exact), the
# buttons, and the settled screenshot. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
CASES = [("ahmed@example.test", "owner"), ("maha@albahri.example.test", "company"), ("sarah@authority.example.test", "officer"), ("khalid@authority.example.test", "manager")]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def capture(pg, base, role):
    await pg.goto(f"{base}/#/{role}/inspections", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    buttons = await pg.evaluate("[...document.querySelectorAll('main .data-row button, main .data-row a')].map(b => b.textContent.trim())")
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/insp.png", full_page=True)
    return text, buttons, Image.open("/tmp/insp.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role in CASES:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            await sign_in(pv, "http://localhost:8765", email); await sign_in(pa, "http://localhost:8791", email)
            tv, bv, vpx = await capture(pv, "http://localhost:8765", role)
            ta, ba, apx = await capture(pa, "http://localhost:8791", role)
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = tv==ta and bv==ba and pct==0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+role, "| text", "same" if tv==ta else "DIFFERENT", "| buttons", "same" if bv==ba else f"DIFFERENT {bv} vs {ba}", "| pixels", pct, "%", "|", ta[:60].replace("\n"," "))
            await ctx_v.close(); await ctx_a.close()
        print("ALL INSPECTION LISTS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
