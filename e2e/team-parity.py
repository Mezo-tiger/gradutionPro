import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the company team page: the invitations card (a pending team invitation), the members, and the revoke of the
# team invitation (a short reason refused, then revoked). Needs both servers.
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
async def capture(pg, base):
    await pg.goto(base + "/#/company/team", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    buttons = await pg.evaluate("[...document.querySelectorAll('main button, main a.btn')].map(b => b.textContent.trim())")
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/team.png", full_page=True)
    return text, buttons, Image.open("/tmp/team.png").convert("RGB")
async def run(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "maha@albahri.example.test")
    out["page"], out["buttons"], img = await capture(pg, base)
    await pg.locator("button[data-action='revoke-invitation']").first.click(); await pg.wait_for_timeout(400)
    await pg.fill(".modal textarea", "Short"); await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["short reason kept open"] = await pg.locator(".modal").count() > 0
    await pg.fill(".modal textarea", "The invitee no longer needs access.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["after revoke"] = {"toast": await toast(pg), "open": await pg.locator(".modal").count() > 0}
    out["statuses"] = await pg.evaluate("[...document.querySelectorAll('main .table-wrap tbody tr')].map(r => r.querySelector('.badge')?.textContent.trim())")
    return out, img
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "team-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            res[label] = await run(pg, base, state); await ctx.close()
        (v, vimg), (a, aimg) = res["vanilla"], res["angular"]
        ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:220]}\n   angular: {str(a[k])[:220]}")
        h=min(vimg.size[1],aimg.size[1]); w=min(vimg.size[0],aimg.size[0])
        d=ImageChops.difference(vimg.crop((0,0,w,h)),aimg.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
        print("first-draw pixels:", round(sum(1 for x in d.getdata() if x)/(w*h)*100,3), "%")
        print("ALL TEAM PAGE STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
