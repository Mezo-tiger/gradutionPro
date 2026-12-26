import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the financial actions on a recommended renewal: the manager creates the owner invoice (then the company sees
# the pay action), and in a second run the manager authorizes a fee waiver (a short reason is refused first).
# Each app starts from the same prepared state. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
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
async def panel_buttons(pg):
    return await pg.evaluate("[...document.querySelectorAll('main button, main a.btn')].map(b => b.textContent.trim() + (b.disabled ? ' (disabled)' : '')).filter(t => /invoice|waiver|Pay|Upload|Approve/i.test(t))")
async def invoice_story(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "khalid@authority.example.test")
    await pg.goto(base + "/#/manager/application/REN-2026-0442", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["1 manager actions"] = await panel_buttons(pg)
    await pg.locator("button[data-action='create-invoice']").click(); await pg.wait_for_timeout(400)
    out["1 dialog fields"] = await pg.evaluate("[...document.querySelectorAll('.modal input, .modal textarea')].map(e => e.name + '=' + (e.value || ''))")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["1 after invoice"] = {"toast": await toast(pg), "dialog open": await pg.locator(".modal").count() > 0, "status": (await pg.locator("main .status-step.active").first.inner_text()).strip() if await pg.locator("main .status-step.active").count() else ""}
    await sign_in(pg, base, "maha@albahri.example.test")
    await pg.goto(base + "/#/company/application/REN-2026-0442", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["2 company actions"] = await panel_buttons(pg)
    return out
async def waiver_story(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "khalid@authority.example.test")
    await pg.goto(base + "/#/manager/application/REN-2026-0442", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.locator("button[data-action='open-waiver']").click(); await pg.wait_for_timeout(400)
    await pg.fill(".modal textarea", "Short")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["3 short reason refused, dialog open"] = await pg.locator(".modal").count() > 0
    await pg.fill(".modal textarea", "Government vessel, fee exempt by decree.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["3 after waiver"] = {"toast": await toast(pg), "dialog open": await pg.locator(".modal").count() > 0}
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "renewal-financial-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); r = {}
            r.update(await invoice_story(await ctx.new_page(), base, state)); await ctx.close()
            ctx = await b.new_context(viewport={"width":1280,"height":900}); r.update(await waiver_story(await ctx.new_page(), base, state)); await ctx.close()
            res[label] = r
        v, a = res["vanilla"], res["angular"]
        ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {v[k]}\n   angular: {a[k]}")
        print("   angular:", a)
        print("ALL FINANCIAL ACTIONS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
