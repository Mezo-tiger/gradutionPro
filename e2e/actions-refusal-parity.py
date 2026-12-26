import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for a refused approval: the manager sees a blocked approval. Both apps must disable the button and show the same
# reason. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
KEY = "maritime.platform.final.v1"
async def run(pg, base, seed):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle")
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, seed])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", "khalid@authority.example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
    await pg.goto(base + "/#/manager/application/REN-2026-0442", wait_until="networkidle"); await pg.wait_for_timeout(800)
    button = pg.locator("button[data-action='manager-approve']")
    disabled = await button.is_disabled()
    reason = (await pg.locator("aside[aria-label='Decision panel'] .meta").first.inner_text()).strip()
    status = (await pg.locator(".status-step.active").first.inner_text()).strip()
    return {"approve disabled": disabled, "reason": reason, "status": status}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); seed = open(os.path.join(FIX, "blocked-approval-state.json"), encoding="utf-8").read()
        ctx = await b.new_context(); v = await run(await ctx.new_page(), "http://localhost:8765", seed)
        ctx2 = await b.new_context(); a = await run(await ctx2.new_page(), "http://localhost:8791", seed)
        print("vanilla:", v); print("angular:", a)
        ok = v == a and a["approve disabled"] and "not verified" in a["reason"].lower()
        print("ALL BLOCKED APPROVALS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
