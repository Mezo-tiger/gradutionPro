# Parity for the administrator's system settings: the fields, saving the platform name, turning maintenance mode on without a
# reason (refused by the rules), and turning it on with a reason. The Arabic option is not used here: the Arabic interface
# is not ported yet. Needs both servers.
import asyncio, os
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def fields(pg):
    return await pg.evaluate("[...document.querySelectorAll('main form[data-form=settings] input, main form[data-form=settings] select')].map(e => e.name + '=' + (e.type === 'checkbox' ? e.checked : e.value))")
async def run(pg, base, state):
    out = {}
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", "noor@platform.example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(base + "/#/admin/settings", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out["1 text"] = (await pg.locator("main").inner_text()).strip()
    out["1 fields"] = await fields(pg)
    await pg.fill("input[name='platformName']", "Maritime Digital Services Egypt")
    await pg.locator("form[data-form=settings] button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["2 name saved"] = {"toast": await toast(pg), "name": await pg.input_value("input[name='platformName']")}
    await pg.check("input[name='maintenanceMode']")
    await pg.locator("form[data-form=settings] button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["3 maintenance without reason"] = {"toast": await toast(pg), "checked": await pg.is_checked("input[name='maintenanceMode']")}
    await pg.fill("textarea[name='reason']", "Scheduled database upgrade tonight.")
    await pg.locator("form[data-form=settings] button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["4 maintenance with reason"] = {"toast": await toast(pg), "fields": await fields(pg)}
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await run(await ctx.new_page(), base, state); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:220]}\n   angular: {str(a[k])[:220]}")
        print("ALL SETTINGS STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
