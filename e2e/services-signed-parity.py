# Parity for the signed-in service catalogue: the owner's and the company's pages (text, card links and settled pixels).
# Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
CASES = [("ahmed@example.test", "owner"), ("maha@albahri.example.test", "company")]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def capture(pg, base, role):
    await pg.goto(f"{base}/#/{role}/services", wait_until="networkidle"); await pg.wait_for_timeout(800)
    text = (await pg.locator("main").inner_text()).strip()
    links = await pg.evaluate("[...document.querySelectorAll('.card-link')].map(a => a.getAttribute('href'))")
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/svc_signed.png", full_page=True)
    return text, links, Image.open("/tmp/svc_signed.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role in CASES:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            await sign_in(pv, "http://localhost:8765", email); await sign_in(pa, "http://localhost:8791", email)
            tv, lv, vpx = await capture(pv, "http://localhost:8765", role)
            ta, la, apx = await capture(pa, "http://localhost:8791", role)
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = tv==ta and lv==la and pct==0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+role, "| text", "same" if tv==ta else "DIFFERENT", "| links", "same" if lv==la else f"DIFFERENT {lv[:2]} vs {la[:2]}", f"({len(la)} cards)", "| pixels", pct, "%")
            await ctx_v.close(); await ctx_a.close()
        print("ALL SIGNED-IN SERVICE PAGES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
