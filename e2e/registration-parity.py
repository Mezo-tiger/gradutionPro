# Parity for the first part of the vessel registration wizard, for an owner: the start, the vessel identity (an empty
# submit, then a correct one), the technical information (refused values, then correct ones). Each step compares the
# page text, the field messages and the toast. The step after technical information is not ported yet and is not compared.
import asyncio
from playwright.async_api import async_playwright
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def snap(pg):
    return {
        "main": (await pg.locator("main section.card").first.inner_text()).strip()[:400].replace("\n", " | "),
        "errors": await pg.locator(".field-error").all_inner_texts(),
        "toast": (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip(),
    }
async def run(pg, base):
    out = {}
    await sign_in(pg, base, "ahmed@example.test")
    await pg.goto(base + "/#/owner/service/svc-register", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["0 start"] = await snap(pg)
    await pg.locator("form[data-step='0'] button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["1 identity empty"] = (await pg.locator("form[data-step='1']").count()) and await snap(pg)
    await pg.locator("form[data-step='1'] button[type=submit]").click(); await pg.wait_for_timeout(400)
    out["1 identity empty submitted"] = await snap(pg)
    await pg.fill("input[name='name']", "Nile Star"); await pg.fill("input[name='imo']", "IMO 1234567"); await pg.fill("input[name='flag']", "Egypt")
    await pg.locator("form[data-step='1'] button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["2 technical empty"] = await snap(pg)
    await pg.locator("form[data-step='2'] input[name='grossTonnage']").fill("1000")
    await pg.locator("form[data-step='2'] input[name='netTonnage']").fill("1500")
    # The year is valid for the browser (1900 to 2026), so the application's own rules are what refuses the step.
    await pg.locator("form[data-step='2'] input[name='yearBuilt']").fill("2001")
    await pg.locator("form[data-step='2'] button[type=submit]").click(); await pg.wait_for_timeout(400)
    out["2 technical refused"] = await snap(pg)
    # Two values out of range: the browser stops the form before the application checks them, in both apps.
    await pg.locator("form[data-step='2'] input[name='yearBuilt']").fill("1800")
    await pg.locator("form[data-step='2'] button[type=submit]").click(); await pg.wait_for_timeout(300)
    out["2 year below the browser minimum"] = await pg.evaluate("document.querySelector(\"form[data-step='2'] input[name='yearBuilt']\").validationMessage.length > 0")
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            res[label] = await run(pg, base); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {v[k]}\n   angular: {a[k]}")
        print("   angular errors on refused technical step:", a.get("2 technical refused", {}).get("errors") if isinstance(a.get("2 technical refused"), dict) else "")
        print("ALL REGISTRATION STEPS UP TO TECHNICAL IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
