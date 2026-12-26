# Parity for the static public pages: about, process, announcements, legal and password recovery (text and settled pixels),
# and the password recovery message. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
PAGES = ["about", "process", "announcements", "legal", "forgot-password"]
async def grab(pg, base, page):
    await pg.goto(f"{base}/#/public/{page}", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    badges = await pg.evaluate("[...document.querySelectorAll('.badge')].map(b => b.className)")
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/static_tmp.png", full_page=True)
    return text, badges, Image.open("/tmp/static_tmp.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":860})).new_page()
        all_ok=True
        for page in PAGES:
            tv, bv, vpx = await grab(pg, "http://localhost:8765", page)
            ta, ba, apx = await grab(pg, "http://localhost:8791", page)
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = tv==ta and bv==ba and pct==0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+page, "| text", "same" if tv==ta else "DIFFERENT", "| badges", "same" if bv==ba else f"DIFFERENT {bv} vs {ba}", "| pixels", pct, "%")
            if tv!=ta:
                print("   vanilla:", tv[:200]); print("   angular:", ta[:200])
        # password recovery submit message
        await pg.goto("http://localhost:8765/#/public/forgot-password", wait_until="networkidle"); await pg.wait_for_timeout(600)
        await pg.fill("input[name='email']", "ahmed@example.test"); await pg.locator("form[data-form='password-reset'] button[type=submit]").click(); await pg.wait_for_timeout(300)
        mv = (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
        await pg.goto("http://localhost:8791/#/public/forgot-password", wait_until="networkidle"); await pg.wait_for_timeout(600)
        await pg.fill("input[name='email']", "ahmed@example.test"); await pg.locator("form[data-form='password-reset'] button[type=submit]").click(); await pg.wait_for_timeout(300)
        ma = (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
        same = mv == ma and ma != ""; all_ok &= same
        print(("OK   " if same else "DIFF ")+"password recovery message:", ma)
        print("ALL STATIC PAGES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
