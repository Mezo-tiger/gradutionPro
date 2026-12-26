import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the administrator's service management and fee configuration: the list (text, sorting, paging), a fee change
# (a short reason refused, then a new version), a status change to Disabled, and the fee history page. Needs both servers.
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
async def dialog(pg):
    if await pg.locator(".modal").count() == 0: return None
    return {"title": (await pg.locator(".modal h2").inner_text()).strip(), "fields": await pg.evaluate("[...document.querySelectorAll('.modal input, .modal select, .modal textarea')].map(e => e.name + ':' + (e.type || e.tagName) + '=' + (e.value || ''))")}
async def rows(pg):
    return await pg.evaluate("[...document.querySelectorAll('main table tbody tr:not([hidden])')].map(r => [...r.cells].map(c => c.innerText.trim().replace(/\\s+/g,' ')).join(' | '))")
async def run(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "noor@platform.example.test")
    await pg.goto(base + "/#/admin/services", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["0 count"] = (await pg.locator("[data-table-count]").inner_text()).strip() if await pg.locator("[data-table-count]").count() else "no tools"
    out["0 rows"] = await rows(pg)
    await pg.locator("button[data-action='admin-fee']").first.click(); await pg.wait_for_timeout(400)
    out["1 fee dialog"] = await dialog(pg)
    await pg.fill(".modal textarea[name='reason']", "Short")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["2 short reason kept open"] = (await dialog(pg)) is not None
    await pg.fill(".modal input[name='fee']", "650"); await pg.fill(".modal input[name='effectiveFrom']", "2027-01-01")
    await pg.fill(".modal textarea[name='reason']", "Tariff review for the new year.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["3 after fee"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None, "rows": (await rows(pg))[:2]}
    await pg.locator("button[data-action='admin-service-status']").nth(1).click(); await pg.wait_for_timeout(400)
    out["4 status dialog"] = await dialog(pg)
    await pg.select_option(".modal select[name='status']", "Disabled")
    await pg.fill(".modal textarea[name='reason']", "Service suspended for a legal review.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["5 after status"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None, "rows": (await rows(pg))[1:2]}
    await pg.goto(base + "/#/admin/fees", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["6 fee history"] = (await pg.locator("main").inner_text()).strip()
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); seed = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await run(await ctx.new_page(), base, seed); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:260]}\n   angular: {str(a[k])[:260]}")
        print("ALL SERVICE AND FEE STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
