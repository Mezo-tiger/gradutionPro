# Parity for the manager's administrative renewal: the page and its vessel choices, a vessel with no certificate refused, and a
# vessel with a certificate creating the renewal, which opens the new application. Digits in the dates are masked. Needs both servers.
import asyncio, os, re
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
def mask(t): return re.sub(r"\d", "#", t)
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def run(pg, base, state):
    out = {}
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", "khalid@authority.example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(base + "/#/manager/admin-renewal", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out["1 page"] = (await pg.locator("main").inner_text()).strip()
    out["1 vessels"] = await pg.evaluate("[...document.querySelectorAll('main select[name=vesselId] option')].map(o => o.textContent.trim())")
    await pg.select_option("select[name='vesselId']", "ves-003")
    await pg.fill("textarea[name='reason']", "Ownership transferred to the new company.")
    await pg.locator("form[data-form='administrative-renewal'] button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["2 no certificate"] = {"toast": await toast(pg), "still on page": await pg.locator("form[data-form='administrative-renewal']").count() == 1}
    await pg.select_option("select[name='vesselId']", "ves-001")
    await pg.locator("form[data-form='administrative-renewal'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    out["3 created"] = {"toast": await toast(pg), "url": pg.url.split("#")[-1].split("-")[0], "page": mask((await pg.locator("main").inner_text()).strip()[:260].replace("\n", " | "))}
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
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:260]}\n   angular: {str(a[k])[:260]}")
        print("ALL ADMINISTRATIVE RENEWAL STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
