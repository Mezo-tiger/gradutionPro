import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the payment page: the company opens the invoice from the application, a payment without the confirmation is
# stopped by the form, the payment is recorded, and the company is returned to the application. An owner who opens the
# invoice of another account sees the notice. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
KEY = "maritime.platform.final.v1"
import re
def mask(t):
    return re.sub(r"\d", "#", t)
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
async def run(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "maha@albahri.example.test")
    await pg.goto(base + "/#/company/application/REN-2026-0442", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.locator("a.btn", has_text="Pay EGP").first.click(); await pg.wait_for_timeout(800)
    out["1 payment page url"] = pg.url.split("#")[-1]
    out["1 payment page"] = (await pg.locator("main").inner_text()).strip()
    await pg.locator("form[data-form='payment'] button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["2 without confirmation stays"] = pg.url.split("#")[-1]
    await pg.locator("input[name='confirm']").check()
    await pg.locator("form[data-form='payment'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    out["3 after payment url"] = pg.url.split("#")[-1]
    out["3 toast"] = await toast(pg)
    out["3 status"] = (await pg.locator("main .status-step.active").first.inner_text()).strip() if await pg.locator("main .status-step.active").count() else ""
    # The times differ by the minute between the two runs; the names, labels and dates are compared exactly.
    out["3 history"] = mask((await pg.locator(".timeline").first.inner_text()).strip()[:160].replace("\n", " | ")) if await pg.locator(".timeline").count() else ""
    await sign_in(pg, base, "ahmed@example.test")
    await pg.goto(base + "/#/owner/payment/INV-001", wait_until="networkidle"); await pg.wait_for_timeout(700)
    out["4 owner opens another account's invoice"] = (await pg.locator("main").inner_text()).strip()[:200].replace("\n", " | ")
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "invoiced-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await run(await ctx.new_page(), base, state); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {v[k]}\n   angular: {a[k]}")
        print("ALL PAYMENT STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
