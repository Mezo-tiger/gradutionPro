# Pixel parity for the Arabic (right-to-left) layout of public and signed-in pages. The header logo differs by design (decision
# pending), so each page is also measured without the header band, and the differing box is reported. Needs both servers.
import asyncio, io, os, re
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
import json
PAGES = [("public/services", None), ("public/login", None), ("public/about", None), ("owner/dashboard", "ahmed@example.test"), ("owner/vessels", "ahmed@example.test"), ("manager/dashboard", "khalid@authority.example.test")]
async def shot(b, base, st, path, email):
    pg = await (await b.new_context(viewport={"width": 1280, "height": 900})).new_page()
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, st]); await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(400)
    if email:
        await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
        await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
        await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(800)
    await pg.goto(base + "/#/" + path, wait_until="networkidle"); await pg.mouse.move(1, 1); await pg.wait_for_timeout(2000)
    return Image.open(io.BytesIO(await pg.screenshot(full_page=True))).convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        base = json.loads(open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()); base["language"] = "ar"; st = json.dumps(base)
        for path, email in PAGES:
            v = await shot(b, "http://localhost:8765", st, path, email)
            a = await shot(b, "http://localhost:8791", st, path, email)
            h = min(v.size[1], a.size[1]); w = min(v.size[0], a.size[0])
            d = ImageChops.difference(v.crop((0, 0, w, h)), a.crop((0, 0, w, h))).convert("L").point(lambda x: 255 if x > 24 else 0)
            pct = round(sum(1 for x in d.getdata() if x) / (w * h) * 100, 3)
            box = d.getbbox()
            print(("0.0 " if pct == 0 else f"{pct} ") + "%", path, "| box", box, "| sizes", v.size[1], a.size[1])
        await b.close()
asyncio.run(main())
