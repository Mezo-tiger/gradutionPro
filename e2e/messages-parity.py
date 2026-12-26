# Parity for messages and support for the owner: the messages page and the support page (text and settled screenshot), the
# conversation dialog (its text and its close), and a support request (the notice, and the form emptied). Needs both servers.
import asyncio, os
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def run(pg, base, state, path, tag):
    out = {}
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", "ahmed@example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(f"{base}/#/owner/{path}", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out["text"] = (await pg.locator("main").inner_text()).strip()
    out["options"] = await pg.evaluate("[...document.querySelectorAll('main select[name=applicationId] option')].map(o => o.textContent.trim())")
    await pg.mouse.move(1, 1); await pg.wait_for_timeout(1800)
    await pg.screenshot(path=f"/tmp/msg_{tag}.png", full_page=True)
    out["_img"] = Image.open(f"/tmp/msg_{tag}.png").convert("RGB")
    if path == "messages":
        await pg.locator("button[data-action='message-view']").click(); await pg.wait_for_timeout(500)
        out["dialog"] = {"title": (await pg.locator(".modal h2").inner_text()).strip(), "text": (await pg.locator(".modal").inner_text()).strip().replace("\n", " | ")}
        await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(300)
        out["closed"] = await pg.locator(".modal").count() == 0
        await pg.fill("input[name='subject']", "Certificate question"); await pg.fill("textarea[name='message']", "Which evidence is needed for renewal?")
        await pg.locator("form[data-form='support'] button[type=submit]").click(); await pg.wait_for_timeout(700)
        out["after submit"] = {"toast": await toast(pg), "subject": await pg.input_value("input[name='subject']"), "message": await pg.input_value("textarea[name='message']")}
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read(); all_ok = True
        for path in ["messages", "support"]:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            v = await run(pv, "http://localhost:8765", state, path, "v" + path)
            a = await run(pa, "http://localhost:8791", state, path, "a" + path)
            h=min(v["_img"].size[1],a["_img"].size[1]); w=min(v["_img"].size[0],a["_img"].size[0])
            d=ImageChops.difference(v["_img"].crop((0,0,w,h)),a["_img"].crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            v.pop("_img"); a.pop("_img")
            for k in v:
                same = v[k] == a[k]; all_ok &= same
                print(("same " if same else "DIFF ")+f"{path} {k}", "" if same else f"\n   vanilla: {str(v[k])[:220]}\n   angular: {str(a[k])[:220]}")
            all_ok &= pct == 0
            print(f"{path} pixels: {pct}%")
            await ctx_v.close(); await ctx_a.close()
        print("ALL MESSAGES CHECKS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
