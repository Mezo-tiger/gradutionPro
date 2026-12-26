import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the notifications page for each account that has it: the list (text, read and new marks, links), the page
# after "Mark all as read" (message and marks). Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
CASES = [("ahmed@example.test", "owner"), ("maha@albahri.example.test", "company"), ("sarah@authority.example.test", "officer"), ("khalid@authority.example.test", "manager")]
KEY = "maritime.platform.final.v1"
async def load(pg, base, state):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle")
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def marks(pg):
    return await pg.evaluate("[...document.querySelectorAll('main .data-row')].map(r => r.textContent.replace(/\\s+/g,' ').trim())")
async def story(pg, base, seed, email, role):
    out = {}
    await load(pg, base, seed); await sign_in(pg, base, email)
    await pg.goto(f"{base}/#/{role}/notifications", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out["before"] = await marks(pg)
    out["buttons"] = await pg.evaluate("[...document.querySelectorAll('main .page-actions button, main .data-row a')].map(b => b.textContent.trim())")
    shot_before = Image.open(__import__('io').BytesIO(await pg.screenshot(full_page=True))).convert("RGB")
    await pg.locator("button[data-action='mark-read']").click(); await pg.wait_for_timeout(800)
    out["toast"] = (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
    out["after"] = await marks(pg)
    out["_shot"] = shot_before
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); seed = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read(); all_ok = True
        for email, role in CASES:
            res = {}
            for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
                ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await story(await ctx.new_page(), base, seed, email, role); await ctx.close()
            v, a = res["vanilla"], res["angular"]
            vs, as_ = v.pop("_shot"), a.pop("_shot")
            h=min(vs.size[1],as_.size[1]); w=min(vs.size[0],as_.size[0])
            d=ImageChops.difference(vs.crop((0,0,w,h)),as_.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = v == a and pct == 0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+role, f"| {len(a['before'])} notifications", "| after:", a["toast"], "| pixels", pct, "%")
            if v != a:
                for k in v:
                    if v[k] != a[k]: print("   ", k, "\n     vanilla:", str(v[k])[:200], "\n     angular:", str(a[k])[:200])
        print("ALL NOTIFICATION PAGES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
