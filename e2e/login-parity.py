# Parity for sign-in: the page (text and settled pixels), a refused sign-in, and an accepted sign-in's destination.
# Needs the vanilla app on port 8765 and the Angular build on port 8791.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
async def page_state(pg, base):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = {"h1": await pg.locator("h1").inner_text(), "labels": await pg.evaluate("[...document.querySelectorAll('.auth-card label')].map(l => l.textContent.trim())"),
            "submit": await pg.locator("button[type=submit]").inner_text()}
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/login_tmp.png", full_page=True)
    return text, Image.open("/tmp/login_tmp.png").convert("RGB")
async def refused(pg, base):
    # An unknown account with a valid-length password reaches the decision and is refused.
    # (A short password is stopped by the browser itself, before the decision; both apps do that.)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.fill("input[name='email']", "nobody@example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(400)
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def accepted(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    return pg.url.split("#")[-1]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":1280,"height":860})
        pg=await ctx.new_page()
        tv, vpx = await page_state(pg, "http://localhost:8765")
        ta, apx = await page_state(pg, "http://localhost:8791")
        same_text = tv == ta
        h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
        d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
        pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
        print("page text", "same" if same_text else "DIFFERENT", "| pixels", pct, "%")
        if not same_text: print(tv, ta)
        rv = await refused(pg, "http://localhost:8765"); ra = await refused(pg, "http://localhost:8791")
        print("refused toast:", "same" if rv == ra else "DIFFERENT", "|", ra)
        for email in ["ahmed@example.test", "maha@albahri.example.test", "sarah@authority.example.test", "khalid@authority.example.test", "noor@platform.example.test"]:
            v = await accepted(pg, "http://localhost:8765", email); a = await accepted(pg, "http://localhost:8791", email)
            print(("same " if v == a else "DIFF ")+email, "->", a, "" if v == a else f"(vanilla {v})")
        await b.close()
asyncio.run(main())
