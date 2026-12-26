# Parity for the signed-in dashboards: every demo account signs in through the sign-in page of each app,
# then the dashboard is compared (text and settled pixels). Each account gets a fresh browser context.
import asyncio, re
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
ACCOUNTS = [("ahmed@example.test","owner"),("maha@albahri.example.test","company"),("sarah@authority.example.test","officer"),("khalid@authority.example.test","manager"),("noor@platform.example.test","admin")]
async def dashboard(browser, base, email):
    ctx = await browser.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click()
    await pg.wait_for_timeout(1500)
    url = pg.url.split("#")[-1]
    text = (await pg.locator("main").inner_text()).strip()
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/dash_tmp.png", full_page=True)
    img = Image.open("/tmp/dash_tmp.png").convert("RGB")
    await ctx.close()
    return url, text, img
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role in ACCOUNTS:
            uv, tv, vpx = await dashboard(b, "http://localhost:8765", email)
            ua, ta, apx = await dashboard(b, "http://localhost:8791", email)
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = uv==ua and tv==ta and pct==0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+role, "| url", ua, "" if uv==ua else f"(vanilla {uv})", "| text", "same" if tv==ta else "DIFFERENT", "| pixels", pct, "%")
            if tv!=ta:
                print("   vanilla:", tv[:300].replace("\n"," | ")); print("   angular:", ta[:300].replace("\n"," | "))
        print("ALL DASHBOARDS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
