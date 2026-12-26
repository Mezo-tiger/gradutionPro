# Parity for adding conditional rules: an eligibility rule (a short reason blocked, then added, with the list after it) and a
# conditional document (added, with its list after it). Each app starts from the same rules state. Needs both servers.
import asyncio, os
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def dialog_fields(pg):
    return await pg.evaluate("[...document.querySelectorAll('.modal input, .modal select, .modal textarea')].map(e => e.name + ':' + e.tagName + (e.tagName === 'SELECT' ? '(' + e.options.length + ')' : ''))")
async def run(pg, base, state):
    out = {}
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", "noor@platform.example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(base + "/#/admin/eligibility", wait_until="networkidle"); await pg.wait_for_timeout(900)
    await pg.locator("button[data-action='admin-add-rule']").click(); await pg.wait_for_timeout(400)
    out["1 eligibility dialog"] = {"title": (await pg.locator(".modal h2").inner_text()).strip(), "fields": await dialog_fields(pg)}
    await pg.select_option(".modal select[name='check']", index=1)
    await pg.fill(".modal textarea[name='reason']", "Short")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["2 short reason kept open"] = await pg.locator(".modal").count() == 1
    await pg.fill(".modal textarea[name='reason']", "Applicants need the rule for this service.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(900)
    out["3 after add"] = {"toast": await toast(pg), "open": await pg.locator(".modal").count() == 1, "list": (await pg.locator("main").inner_text()).strip()}
    await pg.goto(base + "/#/admin/documents", wait_until="networkidle"); await pg.wait_for_timeout(900)
    await pg.locator("button[data-action='admin-add-rule']").click(); await pg.wait_for_timeout(400)
    out["4 document dialog"] = {"title": (await pg.locator(".modal h2").inner_text()).strip(), "fields": await dialog_fields(pg)}
    await pg.fill(".modal input[name='document']", "Tonnage survey report")
    await pg.fill(".modal input[name='value']", "3000")
    await pg.fill(".modal textarea[name='reason']", "Large vessels need a survey report.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(900)
    out["5 after document"] = {"toast": await toast(pg), "open": await pg.locator(".modal").count() == 1, "list": (await pg.locator("main").inner_text()).strip()}
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "rules-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await run(await ctx.new_page(), base, state); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:300]}\n   angular: {str(a[k])[:300]}")
        print("ALL ADD-RULE STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
