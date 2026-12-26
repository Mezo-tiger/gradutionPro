import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the agents page: the owner (with an agent linked to a vessel, a pending and an accepted invitation), the
# company (no invitations of its own), and the revoke dialog (a short reason refused, then revoked). Needs both servers.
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
async def page(pg, base, role):
    await pg.goto(f"{base}/#/{role}/agents", wait_until="networkidle"); await pg.wait_for_timeout(900)
    return (await pg.locator("main").inner_text()).strip(), await pg.evaluate("[...document.querySelectorAll('main button, main a.btn')].map(b => b.textContent.trim())")
async def run(pg, base, state, email, role):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, email)
    out["page"], out["buttons"] = await page(pg, base, role)
    if role == "owner":
        await pg.locator("button[data-action='revoke-invitation']").first.click(); await pg.wait_for_timeout(400)
        out["dialog"] = (await pg.locator(".modal h2").inner_text()).strip()
        await pg.fill(".modal textarea", "Short")
        await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
        out["short reason kept open"] = await pg.locator(".modal").count() > 0
        await pg.fill(".modal textarea", "The owner withdrew the agent request.")
        await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
        out["after revoke"] = {"toast": await toast(pg), "open": await pg.locator(".modal").count() > 0}
        out["statuses"] = await pg.evaluate("[...document.querySelectorAll('main .table-wrap tbody tr')].map(r => r.querySelector('.badge')?.textContent.trim())")
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "invite-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            r = {}
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            r["owner"] = await run(pg, base, state, "ahmed@example.test", "owner"); await ctx.close()
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            r["company"] = await run(pg, base, state, "maha@albahri.example.test", "company"); await ctx.close()
            res[label] = r
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in ["owner", "company"]:
            for sub in v[k]:
                same = v[k][sub] == a[k][sub]; ok &= same
                print(("same " if same else "DIFF ")+f"{k} {sub}", "" if same else f"\n   vanilla: {str(v[k][sub])[:220]}\n   angular: {str(a[k][sub])[:220]}")
        print("   angular owner statuses:", a["owner"].get("statuses"), "| company page:", a["company"]["page"][:100].replace("\n"," | "))
        print("ALL AGENT PAGES IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
