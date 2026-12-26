# Interaction parity for the public services catalogue: the same steps on the vanilla app and the Angular port.
# Needs the vanilla app on port 8765 and the Angular build on port 8791.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
VISIBLE = """() => [...document.querySelectorAll('[data-service-card]')].filter(c => !c.hidden).map(c => c.querySelector('h3').textContent.trim())"""
async def run(pg, url, label):
    await pg.goto(url, wait_until="networkidle"); await pg.wait_for_timeout(700)
    out = {}
    out['initial'] = await pg.evaluate(VISIBLE)
    await pg.fill("#service-search", "certificate"); await pg.wait_for_timeout(200)
    out['search certificate'] = await pg.evaluate(VISIBLE)
    await pg.fill("#service-search", ""); await pg.wait_for_timeout(200)
    await pg.locator("[data-service-filter]", has_text="Vessel Management").first.click(); await pg.wait_for_timeout(200)
    out['filter Vessel Management'] = await pg.evaluate(VISIBLE)
    await pg.fill("#service-search", "transfer"); await pg.wait_for_timeout(200)
    out['filter + search transfer'] = await pg.evaluate(VISIBLE)
    out['active chip'] = await pg.locator(".filter-chip.active").first.inner_text()
    await pg.locator("[data-service-filter]", has_text="All services").first.click(); await pg.fill("#service-search", ""); await pg.wait_for_timeout(200)
    out['reset'] = await pg.evaluate(VISIBLE)
    await pg.wait_for_timeout(1500)  # let the entrance animation finish so the comparison is of the settled page
    await pg.screenshot(path=f"/tmp/cat_{label}.png", full_page=True)
    return out
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":860})).new_page()
        v=await run(pg, "http://localhost:8765/index.html#/public/services", "vanilla")
        a=await run(pg, "http://localhost:8791/#/public/services", "angular")
        ok=True
        for k in v:
            same = v[k]==a[k]; ok &= same
            print(("SAME " if same else "DIFF ")+k, (len(v[k]) if isinstance(v[k],list) else v[k]), (len(a[k]) if isinstance(a[k],list) else a[k]))
        x=Image.open("/tmp/cat_vanilla.png").convert("RGB"); y=Image.open("/tmp/cat_angular.png").convert("RGB")
        h=min(x.size[1],y.size[1]); w=min(x.size[0],y.size[0])
        d=ImageChops.difference(x.crop((0,0,w,h)),y.crop((0,0,w,h))).convert("L").point(lambda v: 255 if v>24 else 0)
        pct = round(sum(1 for v in d.getdata() if v)/(w*h)*100,3)
        print("pixel difference:", pct, "%")
        # The verdict is the text. The pixel difference is reported on its own: since Phase 66 the cards carry the client's photos
        # by design, so the pictures no longer match the reference (the reference is not changed).
        print("TEXT IDENTICAL; pixel difference %s%% (expected: the service photos added in Phase 66)" % pct if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
