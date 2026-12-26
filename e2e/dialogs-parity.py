import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the dialogs: the officer requests information; the manager tries a rejection with a short explanation
# (refused by the form), then rejects; another manager returns an application to the officer. Each story starts from the
# same prepared state in each app. Needs both servers.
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
async def snap(pg):
    return {
        "toast": (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip(),
        "dialog open": await pg.locator(".modal").count() > 0,
        # The status badge in the decision panel shows every status; the track shows only the stages on it.
        # After a rejection the manager no longer sees the application, so the page shows the notice; that is also the source's behaviour.
        "status": (await pg.locator("aside[aria-label='Decision panel'] .card-head .badge").first.inner_text()).strip() if await pg.locator("aside[aria-label='Decision panel'] .card-head .badge").count() else "unavailable",
    }
async def story_info(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "sarah@authority.example.test")
    await pg.goto(base + "/#/officer/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("button[data-action='request-info']").click(); await pg.wait_for_timeout(400)
    out["1 dialog title"] = (await pg.locator(".modal h2").inner_text()).strip()
    out["1 focus on field"] = await pg.evaluate("document.activeElement?.tagName || ''")
    await pg.fill(".modal textarea", "Please upload the tonnage certificate.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["1 after send"] = await snap(pg)
    return out
async def story_reject(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "khalid@authority.example.test")
    await pg.goto(base + "/#/manager/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("button[data-action='manager-reject']").click(); await pg.wait_for_timeout(400)
    await pg.fill(".modal textarea", "Too short")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["2 short explanation refused by the form"] = await pg.locator(".modal").count() > 0
    await pg.fill(".modal textarea", "The registered tonnage does not match the record.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["2 after reject"] = await snap(pg)
    return out
async def story_return(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "khalid@authority.example.test")
    await pg.goto(base + "/#/manager/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("button[data-action='return-officer']").click(); await pg.wait_for_timeout(400)
    await pg.fill(".modal textarea", "Please recheck the inspection result.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["3 after return"] = await snap(pg)
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        setup = open(os.path.join(FIX, "actions-setup.json"), encoding="utf-8").read()
        recommended = open(os.path.join(FIX, "recommended-setup.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            r = {}
            ctx = await b.new_context(viewport={"width":1280,"height":900}); r.update(await story_info(await ctx.new_page(), base, setup)); await ctx.close()
            ctx = await b.new_context(viewport={"width":1280,"height":900}); r.update(await story_reject(await ctx.new_page(), base, recommended)); await ctx.close()
            ctx = await b.new_context(viewport={"width":1280,"height":900}); r.update(await story_return(await ctx.new_page(), base, recommended)); await ctx.close()
            res[label] = r
        v, a = res["vanilla"], res["angular"]
        all_ok = True
        for k in v:
            same = v[k] == a[k]; all_ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {v[k]}\n   angular: {a[k]}")
        print("   angular:", {k: a[k] for k in a})
        print("ALL DIALOGS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
