# Parity for the vessel detail page: an owner's vessel, a company's vessel (as a company and as an officer),
# an administrator's view, and a vessel outside the owner's scope (the notice). Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
CASES = [
    ("ahmed@example.test", "owner", "ves-001"),
    ("ahmed@example.test", "owner", "ves-004"),
    ("maha@albahri.example.test", "company", "ves-004"),
    ("sarah@authority.example.test", "officer", "ves-001"),
    ("noor@platform.example.test", "admin", "ves-001"),
]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1200)
async def capture(pg, base, role, vid):
    await pg.goto(f"{base}/#/{role}/vessel/{vid}", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/vd_tmp.png", full_page=True)
    return text, Image.open("/tmp/vd_tmp.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role, vid in CASES:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            await sign_in(pv, "http://localhost:8765", email); await sign_in(pa, "http://localhost:8791", email)
            tv, vpx = await capture(pv, "http://localhost:8765", role, vid)
            ta, apx = await capture(pa, "http://localhost:8791", role, vid)
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = tv==ta and pct==0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+f"{role} {vid}", "| text", "same" if tv==ta else "DIFFERENT", "| pixels", pct, "%", "|", ta[:70].replace("\n"," "))
            if tv!=ta:
                print("   vanilla:", tv[:260].replace("\n"," | ")); print("   angular:", ta[:260].replace("\n"," | "))
            await ctx_v.close(); await ctx_a.close()
        print("ALL VESSEL DETAILS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
