# Parity for the ownership claim by the owner: the form fields, a basis that is too short refused, and a valid claim
# submitted, with the message and the application page it opens (digits in dates masked). Needs both servers.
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
    await pg.fill("input[name='email']", "ahmed@example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(base + "/#/owner/service/svc-claim", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out["1 fields"] = await pg.evaluate("[...document.querySelectorAll('main input, main textarea')].map(e => e.name + ':' + e.tagName + ':' + (e.required ? 'req' : ''))")
    await pg.fill("input[name='registration']", "OM-51190"); await pg.fill("input[name='imo']", "IMO 9156208")
    await pg.fill("textarea[name='details']", "Short")
    await pg.locator("form button[type=submit]").first.click(); await pg.wait_for_timeout(700)
    out["2 short basis"] = {"toast": await toast(pg), "still on form": await pg.locator("textarea[name='details']").count() == 1}
    await pg.fill("textarea[name='details']", "Bought the vessel in 2026 from the previous owner, with the transfer papers.")
    await pg.locator("form button[type=submit]").first.click(); await pg.wait_for_timeout(1100)
    out["3 submitted"] = {"toast": await toast(pg), "page": mask((await pg.locator("main").inner_text()).strip()[:200].replace("\n", " | "))}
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
        print("ALL CLAIM STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
