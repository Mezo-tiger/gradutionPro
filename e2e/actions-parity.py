import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the connected actions, run as one story in each app:
#   1. the owner resubmits after a request for information (on the seeded application that needs information);
#   2. on a prepared application under review, the officer approves a document and sends the recommendation;
#   3. the manager approves it.
# Each step compares the message shown, the status, and the page text with dates and times masked.
# Both apps start from the same state (the seed, with the prepared application). Needs both servers.
import asyncio, json, re
from playwright.async_api import async_playwright
KEY = "maritime.platform.final.v1"
def mask(t): return re.sub(r"\d", "#", t)
async def load_state(pg, base, state_json):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle")
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state_json])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def status(pg):
    return (await pg.locator(".status-step.active").first.inner_text()).strip() if await pg.locator(".status-step.active").count() else ""
async def owner_story(pg, base, seed_json):
    out = {}
    await load_state(pg, base, seed_json)
    await sign_in(pg, base, "ahmed@example.test")
    await pg.goto(base + "/#/owner/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("button[data-action='respond-info']").click(); await pg.wait_for_timeout(800)
    out["owner toast"] = await toast(pg)
    out["owner status"] = await status(pg)
    out["owner page"] = mask((await pg.locator("main").inner_text()).strip())
    return out
async def staff_story(pg, base, setup_json):
    out = {}
    await load_state(pg, base, setup_json)
    await sign_in(pg, base, "sarah@authority.example.test")
    await pg.goto(base + "/#/officer/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("button[data-tab='documents']").click(); await pg.wait_for_timeout(300)
    await pg.locator("button[data-action='doc-approve']").first.click(); await pg.wait_for_timeout(700)
    out["officer document toast"] = await toast(pg)
    await pg.locator("button[data-tab='overview']").click(); await pg.wait_for_timeout(300)
    await pg.locator("button[data-action='officer-recommend-approve']").click(); await pg.wait_for_timeout(800)
    out["officer recommend toast"] = await toast(pg)
    out["officer status"] = await status(pg)
    await sign_in(pg, base, "khalid@authority.example.test")
    await pg.goto(base + "/#/manager/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("button[data-action='manager-approve']").click(); await pg.wait_for_timeout(800)
    out["manager toast"] = await toast(pg)
    out["manager status"] = await status(pg)
    out["manager decision"] = mask((await pg.locator("aside[aria-label='Decision panel']").inner_text()).strip()[:200])
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        seed = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        setup = open(os.path.join(FIX, "actions-setup.json"), encoding="utf-8").read()
        results = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            r = {}
            r.update(await owner_story(pg, base, seed))
            r.update(await staff_story(pg, base, setup))
            results[label] = r
            await ctx.close()
        v, a = results["vanilla"], results["angular"]
        for k in v:
            same = v[k] == a[k]; all_ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {v[k][:200]}\n   angular: {a[k][:200]}")
        print("   messages:", {k: a[k] for k in a if "toast" in k})
        print("ALL ACTIONS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
