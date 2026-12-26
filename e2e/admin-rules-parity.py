import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the administrator's eligibility and document rules on a state with one conditional rule and one conditional
# document: the lists (text), the threshold form (a short reason refused, then saved), and turning each rule on and off
# (a reason is required). Needs both servers.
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
    return (await pg.locator(".modal h2").inner_text()).strip()
async def run(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "noor@platform.example.test")
    await pg.goto(base + "/#/admin/eligibility", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["eligibility text"] = (await pg.locator("main").inner_text()).strip()
    await pg.locator("button[data-action='admin-rule-toggle']").first.click(); await pg.wait_for_timeout(400)
    out["toggle dialog"] = await dialog(pg)
    await pg.fill(".modal textarea[name='reason']", "Short"); await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["short kept open"] = (await dialog(pg)) is not None
    await pg.fill(".modal textarea[name='reason']", "The rule is no longer needed for this service.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["after turn off"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None,
        "status": await pg.evaluate("[...document.querySelectorAll('main .badge')].map(b => b.textContent.trim()).slice(0,4)")}
    await pg.goto(base + "/#/admin/documents", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["documents text"] = (await pg.locator("main").inner_text()).strip()
    out["heavy checked"] = await pg.evaluate("[...document.querySelectorAll(\"main input[name=heavy]\")].map(i => i.value + ':' + i.checked)")
    await pg.fill("input[name='tonnageThresholdGT']", "750")
    await pg.locator("input[name='heavy'][value='Tanker']").uncheck()
    await pg.fill("textarea[name='reason']", "Short"); await pg.locator("form[data-form='admin-rule-params'] button[type=submit]").click(); await pg.wait_for_timeout(600)
    out["short reason"] = {"toast": await toast(pg)}
    await pg.fill("textarea[name='reason']", "Regulator revised the threshold.")
    await pg.locator("form[data-form='admin-rule-params'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    out["after save"] = {"toast": await toast(pg), "threshold": await pg.input_value("input[name='tonnageThresholdGT']"),
        "heavy": await pg.evaluate("[...document.querySelectorAll(\"main input[name=heavy]\")].map(i => i.value + ':' + i.checked)")}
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
        print("ALL RULE STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
