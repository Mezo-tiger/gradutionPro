# Parity for the Arabic interface on the landing page: switch with the header button, then compare the direction, the language,
# the visible text, and the settled screenshot against the reference in Arabic. Needs both servers.
import asyncio, os, re
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def run(pg, base, state, tag):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("header button", has_text="AR").first.click()
    await pg.wait_for_timeout(1800)
    info = await pg.evaluate("[document.documentElement.lang, document.documentElement.dir]")
    text = re.sub(r"\s+", " ", (await pg.locator("main").inner_text())).strip()
    await pg.mouse.move(1, 1); await pg.wait_for_timeout(2500)
    path = f"/tmp/ar_{tag}.png"; await pg.screenshot(path=path, full_page=True)
    return info, text, Image.open(path).convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        state = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        vi, vt, vimg = await run(await (await b.new_context(viewport={"width":1280,"height":900})).new_page(), "http://localhost:8765", state, "v")
        ai, at, aimg = await run(await (await b.new_context(viewport={"width":1280,"height":900})).new_page(), "http://localhost:8791", state, "a")
        print("language/direction: reference", vi, "| port", ai, "| same" if vi == ai else "| DIFFERENT")
        print("visible text:", "same" if vt == at else "DIFFERENT", f"({len(at)} chars)")
        if vt != at:
            print("   reference:", vt[:200]); print("   port:", at[:200])
        h = min(vimg.size[1], aimg.size[1]); w = min(vimg.size[0], aimg.size[0])
        d = ImageChops.difference(vimg.crop((0,0,w,h)), aimg.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x > 24 else 0)
        print("pixel difference (Arabic landing):", round(sum(1 for x in d.getdata() if x)/(w*h)*100, 3), "%")
        print("Arabic sample:", at[:110])
        await b.close()
asyncio.run(main())
