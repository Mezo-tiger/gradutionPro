import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the whole vessel registration wizard, for an owner: all steps, the review and its edit, the declaration,
# the payment, and the record it creates. Then a second run with an IMO that is already registered, which the payment
# must refuse with the same message. Each step compares the field messages, the toast, and the page text with numbers
# masked. Needs both servers.
import asyncio, re
from playwright.async_api import async_playwright
def mask(t): return re.sub(r"\d", "#", t)
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def errors(pg):
    return await pg.locator(".field-error").all_inner_texts()
async def heading(pg):
    return (await pg.locator("main .page-head p").first.inner_text()).strip()
async def submit_step(pg, n):
    await pg.locator(f"form[data-step='{n}'] button[type=submit]").click(); await pg.wait_for_timeout(450)
async def run(pg, base, imo):
    out = {}
    await sign_in(pg, base, "ahmed@example.test")
    await pg.goto(base + "/#/owner/service/svc-register", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await submit_step(pg, 0); out["0 heading"] = await heading(pg)
    await submit_step(pg, 1); out["1 identity empty errors"] = await errors(pg)
    await pg.fill("input[name='name']", "Nile Star"); await pg.fill("input[name='imo']", imo); await pg.fill("input[name='flag']", "Egypt")
    await submit_step(pg, 1); out["1 identity heading"] = await heading(pg)
    await pg.fill("input[name='grossTonnage']", "1000"); await pg.fill("input[name='netTonnage']", "800")
    await pg.fill("input[name='length']", "70"); await pg.fill("input[name='breadth']", "12"); await pg.fill("input[name='draft']", "5")
    await pg.fill("input[name='engine']", "Diesel"); await pg.fill("input[name='builder']", "Alexandria Yard"); await pg.fill("input[name='yearBuilt']", "2010")
    await pg.locator("select[name='type']").select_option("Cargo Vessel")
    await submit_step(pg, 2); out["2 technical heading"] = await heading(pg)
    await submit_step(pg, 3); out["3 ownership empty errors"] = await errors(pg)
    await pg.locator("select[name='ownerType']").select_option("owner")
    await pg.locator("input[name='proofOfOwnership']").set_input_files(os.path.join(FIX, "new.pdf"))
    await submit_step(pg, 3); out["3 ownership heading"] = await heading(pg)
    docs = pg.locator("form[data-step='4'] input[type=file]")
    n = await docs.count(); out["4 document inputs"] = n
    for i in range(n):
        await docs.nth(i).set_input_files(os.path.join(FIX, "new.pdf"))
    await pg.locator("form[data-step='4'] input[name='expiry-0']").fill("2026-01-01")
    await submit_step(pg, 4); out["4 documents heading"] = await heading(pg)
    await pg.locator("button[data-action='wizard-goto'][data-step='1']").first.click(); await pg.wait_for_timeout(400)
    out["5 edit goes to identity"] = await heading(pg)
    await pg.fill("input[name='name']", "Nile Star"); await pg.fill("input[name='imo']", imo); await pg.fill("input[name='flag']", "Egypt")
    await submit_step(pg, 1); await submit_step(pg, 2); await submit_step(pg, 3); await submit_step(pg, 4)
    out["5 review heading"] = await heading(pg)
    await submit_step(pg, 5); out["5 declaration missing errors"] = await errors(pg)
    await pg.locator("input[name='declaration']").check(); await submit_step(pg, 5); out["6 payment heading"] = await heading(pg)
    out["6 payment text"] = mask((await pg.locator("main section.card").first.inner_text()).strip()[:300].replace("\n", " | "))
    await pg.locator("button[data-action='wizard-pay']").click(); await pg.wait_for_timeout(900)
    out["7 after payment url"] = pg.url.split("#")[-1]
    out["7 toast"] = await toast(pg)
    out["7 application page"] = mask((await pg.locator("main").inner_text()).strip()[:220].replace("\n", " | "))
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            r = {}
            r.update({f"new {k}": v for k, v in (await run(pg, base, "IMO 1234567")).items()}); await ctx.close()
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            r.update({f"duplicate {k}": v for k, v in (await run(pg, base, "IMO 9384721")).items()}); await ctx.close()
            res[label] = r
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:200]}\n   angular: {str(a[k])[:200]}")
        print("   angular toasts:", {k: a[k] for k in a if k.endswith('toast')})
        print("ALL REGISTRATION STEPS AND PAYMENT IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
