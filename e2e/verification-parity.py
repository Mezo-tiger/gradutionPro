import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for account verification: the administrator's licence list and the officer's company list (text and settled
# pixels), a rejection without a reason refused, and an approval recorded. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
KEY = "maritime.platform.final.v1"
async def load(pg, base, state):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle")
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def dialog(pg):
    if await pg.locator(".modal").count() == 0: return None
    return (await pg.locator(".modal h2").inner_text()).strip()
async def shot(pg, path):
    await pg.mouse.move(1, 1)
    await pg.evaluate("document.querySelectorAll('.toast').forEach(e => e.style.display = 'none')")
    await pg.wait_for_timeout(2500)
    await pg.screenshot(path=path, full_page=True)
    return Image.open(path).convert("RGB")
async def run(pg, base, state, email, role, tag):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, email)
    await pg.goto(f"{base}/#/{role}/verifications", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["list"] = (await pg.locator("main").inner_text()).strip()
    img = {"list": await shot(pg, f"/tmp/ver_{tag}_list.png")}
    if await pg.locator("button[data-action='verify-account']").count():
        await pg.locator("button[data-action='verify-account']").first.click(); await pg.wait_for_timeout(400)
        out["dialog"] = await dialog(pg)
        out["decision options"] = await pg.evaluate("[...document.querySelectorAll('.modal select[name=decision] option')].map(o => o.textContent.trim())")
        await pg.select_option(".modal select[name='decision']", "reject")
        await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
        out["reject without reason"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None}
        await pg.select_option(".modal select[name='decision']", "approve")
        await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
        out["approved"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None}
        await pg.wait_for_timeout(300)
        out["after approve"] = (await pg.locator("main").inner_text()).strip()
    return out, img
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); seed = open(os.path.join(FIX, "verify-state.json"), encoding="utf-8").read(); all_ok = True
        for email, role in [("noor@platform.example.test", "admin"), ("sarah@authority.example.test", "officer")]:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            v, vimg = await run(pv, "http://localhost:8765", seed, email, role, f"v_{role}")
            a, aimg = await run(pa, "http://localhost:8791", seed, email, role, f"a_{role}")
            for k in v:
                same = v[k] == a[k]; all_ok &= same
                print(("same " if same else "DIFF ")+f"{role} {k}", "" if same else f"\n   vanilla: {str(v[k])[:200]}\n   angular: {str(a[k])[:200]}")
            for k in vimg:
                h=min(vimg[k].size[1],aimg[k].size[1]); w=min(vimg[k].size[0],aimg[k].size[0])
                d=ImageChops.difference(vimg[k].crop((0,0,w,h)),aimg[k].crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
                pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3); all_ok &= pct == 0
                print(("same " if pct == 0 else "DIFF ")+f"{role} pixels {k}: {pct}%")
            await ctx_v.close(); await ctx_a.close()
        print("ALL VERIFICATION CHECKS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
