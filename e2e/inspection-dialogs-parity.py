import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the inspection dialogs, for the officer: scheduling a requested inspection (a past date is refused, then a
# future date is accepted), then recording the result as conditional. Each step compares the toast, whether the dialog
# is still open, the dialog's title and fields, and the inspection's status on the page. Needs both servers.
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
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def dialog(pg):
    if await pg.locator(".modal").count() == 0: return None
    return {"title": (await pg.locator(".modal h2").inner_text()).strip(), "fields": await pg.evaluate("[...document.querySelectorAll('.modal input, .modal textarea, .modal select')].map(e => e.name + ':' + e.tagName)")}
async def statuses(pg):
    return await pg.evaluate("[...document.querySelectorAll('main .data-row')].map(r => r.querySelector('.badge')?.textContent.trim())")
async def run(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "sarah@authority.example.test")
    await pg.goto(base + "/#/officer/inspections", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["0 before"] = await statuses(pg)
    await pg.locator("button[data-action='schedule-inspection']").first.click(); await pg.wait_for_timeout(400)
    out["1 schedule dialog"] = await dialog(pg)
    await pg.fill(".modal input[name='scheduledAt']", "2026-12-01T09:00")
    await pg.fill(".modal input[name='inspector']", "Inspector A")
    await pg.fill(".modal input[name='location']", "Alexandria port")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["2 past date"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None}
    await pg.fill(".modal input[name='scheduledAt']", "2026-12-20T09:00")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["3 scheduled"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None, "statuses": await statuses(pg)}
    await pg.locator("button[data-action='inspection-result']").first.click(); await pg.wait_for_timeout(400)
    out["4 result dialog"] = await dialog(pg)
    await pg.locator(".modal select[name='result']").select_option("conditional")
    await pg.fill(".modal textarea[name='notes']", "Life-raft certificate expired.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["5 recorded"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None, "statuses": await statuses(pg)}
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "inspection-setup.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await run(await ctx.new_page(), base, state); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {v[k]}\n   angular: {a[k]}")
        print("   angular final:", a["5 recorded"])
        print("ALL INSPECTION DIALOGS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
