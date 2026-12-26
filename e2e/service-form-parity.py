import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the service application forms: an owner's compliance submission and a company's inspection request.
# Each form is filled in the same way in both apps, its evidence is attached, and the submission is compared
# (message, the application page, and the page's text with dates and numbers masked). Needs both servers.
import asyncio, re
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
def mask(t): return re.sub(r"\d", "#", t)
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def owner_compliance(pg, base):
    out = {}
    await sign_in(pg, base, "ahmed@example.test")
    await pg.goto(base + "/#/owner/service/svc-compliance", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["form labels"] = await pg.evaluate("[...document.querySelectorAll('form[data-form=service-application] label')].map(l => l.textContent.trim()).filter(t => t && !/PDF/.test(t)).slice(0, 8)")
    await pg.locator("form[data-form='service-application'] select[name='vesselId']").select_option(index=0)
    await pg.locator("form[data-form='service-application'] select[name='category']").select_option("Safety")
    await pg.locator("form[data-form='service-application'] textarea[name='details']").fill("Safety drill records for the quarter.")
    files = pg.locator("form[data-form='service-application'] input[type=file]")
    n = await files.count()
    for i in range(n):
        await files.nth(i).set_input_files(os.path.join(FIX, "new.pdf"))
    out["evidence inputs"] = n
    await pg.locator("form[data-form='service-application'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    out["toast"] = await toast(pg)
    out["page"] = mask((await pg.locator("main").inner_text()).strip()[:260])
    out["url"] = pg.url.split("#")[-1].split("-")[0]
    return out
async def company_inspection(pg, base):
    out = {}
    await sign_in(pg, base, "maha@albahri.example.test")
    await pg.goto(base + "/#/company/service/svc-inspection", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.locator("form[data-form='service-application'] select[name='vesselId']").select_option(index=0)
    await pg.locator("form[data-form='service-application'] select[name='inspectionType']").select_option("Safety inspection")
    await pg.locator("form[data-form='service-application'] input[name='preferredDate']").fill("2026-12-28")
    await pg.locator("form[data-form='service-application'] input[name='location']").fill("Alexandria port")
    files = pg.locator("form[data-form='service-application'] input[type=file]")
    for i in range(await files.count()):
        await files.nth(i).set_input_files(os.path.join(FIX, "new.pdf"))
    await pg.locator("form[data-form='service-application'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    out["toast"] = await toast(pg)
    out["page"] = mask((await pg.locator("main").inner_text()).strip()[:260])
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            r = {}
            r.update({f"owner {k}": v for k, v in (await owner_compliance(pg, base)).items()}); await ctx.close()
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            r.update({f"company {k}": v for k, v in (await company_inspection(pg, base)).items()}); await ctx.close()
            res[label] = r
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {v[k]}\n   angular: {a[k]}")
        print("   angular:", {k: a[k] for k in a if k.endswith("toast")})
        print("ALL SERVICE FORMS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
