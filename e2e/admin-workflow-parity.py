# Parity for the administrator's workflow page: the text and the stage table, a short reason blocked by the form, stage targets
# saved, a holiday written in the wrong format refused, and holidays saved. Needs both servers.
import asyncio, os
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def run(pg, base, state):
    out = {}
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", "noor@platform.example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(base + "/#/admin/workflows", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out["1 text"] = (await pg.locator("main").inner_text()).strip()
    out["1 targets"] = await pg.evaluate("[...document.querySelectorAll('form[data-form=admin-stage-targets] input')].map(i => i.name + '=' + i.value)")
    await pg.fill("form[data-form='admin-stage-targets'] textarea[name='reason']", "Short")
    await pg.locator("form[data-form='admin-stage-targets'] button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["2 short reason"] = {"toast": await toast(pg), "still on page": await pg.locator("form[data-form='admin-stage-targets']").count() == 1}
    await pg.fill("input[name='documentReview']", "5"); await pg.fill("input[name='reviewTargetDays']", "3")
    await pg.fill("input[name='inspectionScheduling']", "6"); await pg.fill("input[name='managerDecision']", "4")
    await pg.fill("form[data-form='admin-stage-targets'] textarea[name='reason']", "Regulator revised stage times.")
    await pg.locator("form[data-form='admin-stage-targets'] button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["3 targets saved"] = {"toast": await toast(pg), "targets": await pg.evaluate("[...document.querySelectorAll('form[data-form=admin-stage-targets] input')].map(i => i.name + '=' + i.value)")}
    await pg.fill("form[data-form='admin-calendar'] textarea[name='holidays']", "2026-13-40")
    await pg.fill("form[data-form='admin-calendar'] textarea[name='reason']", "Holiday list update for the year.")
    await pg.locator("form[data-form='admin-calendar'] button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["4 bad holiday"] = await toast(pg)
    await pg.fill("form[data-form='admin-calendar'] textarea[name='holidays']", "2026-12-25\n2027-01-07")
    await pg.locator("form[data-form='admin-calendar'] button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["5 holidays saved"] = {"toast": await toast(pg), "holidays": await pg.locator("form[data-form='admin-calendar'] textarea[name='holidays']").input_value()}
    out["6 stages"] = await pg.evaluate("[...document.querySelectorAll('main section.card table tbody tr')].map(r => [...r.cells].map(c => c.innerText.trim()).join(' | '))")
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
        print("ALL WORKFLOW STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
