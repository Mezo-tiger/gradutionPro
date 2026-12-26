# Parity for the vessel name reservation by the owner: the page text, a name that is too short refused, and a valid reservation with
# two alternatives, with the message and the resulting list (digits masked). Needs both servers.
import asyncio, os, re
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
def mask(t): return re.sub(r"\d", "#", t)
async def run(pg, base, state):
    out = {}
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state]); await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", "ahmed@example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(800)
    await pg.goto(base + "/#/owner/service/svc-name", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out["1 page fields"] = await pg.evaluate("[...document.querySelectorAll('main input')].map(e => e.name + ':' + (e.required ? 'req' : 'opt') + ':' + (e.getAttribute('minlength')||'') + '-' + (e.getAttribute('maxlength')||''))")
    await pg.fill("input[name='name']", "Hi"); await pg.locator("form[data-form='reserve-name'] button[type=submit]").click(); await pg.wait_for_timeout(600)
    out["2 short name"] = {"still on form": await pg.locator("input[name='name']").count() == 1, "list": mask(await pg.evaluate("document.querySelector('main .data-list')?.innerText.trim().slice(0,120) || ''"))}
    await pg.fill("input[name='name']", "Blue Horizon"); await pg.fill("input[name='alt1']", "Sea Pearl"); await pg.fill("input[name='alt2']", "Nile Star")
    await pg.locator("form[data-form='reserve-name'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    out["3 reserved"] = {"toast": (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip(), "list": mask((await pg.evaluate("document.querySelector('main .data-list')?.innerText.trim().replace(/\\n+/g,' | ') || ''")))[:200]}
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width": 1280, "height": 900}); res[label] = await run(await ctx.new_page(), base, state); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ") + k, "" if same else f"\n   vanilla: {str(v[k])[:300]}\n   angular: {str(a[k])[:300]}")
        print("ALL NAME RESERVATION STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
