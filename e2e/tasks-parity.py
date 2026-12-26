# Parity for the officer's tasks on a state with an application under review: the list and the open count, ticking the first task (done for today), the list after it, and
# the saved state after a reload. Needs both servers.
import asyncio, os
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
async def run(pg, base, state):
    out = {}
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", "sarah@authority.example.test"); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(base + "/#/officer/tasks", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out["1 list"] = (await pg.locator("main").inner_text()).strip()
    out["1 rows"] = await pg.evaluate("[...document.querySelectorAll('main .task-row')].map(r => r.className.replace('data-row task-row','').trim() + ' | ' + r.textContent.replace(/\\s+/g,' ').trim())")
    if await pg.locator("input[data-task-toggle]").count():
        # One click, not check(): the reference redraws the list after every change, and check() retries on the new first row.
        await pg.locator("input[data-task-toggle]").first.click(); await pg.wait_for_timeout(800)
        out["2 after tick"] = {"open line": (await pg.locator("main .page-head p").first.inner_text()).strip()[:40], "rows": await pg.evaluate("[...document.querySelectorAll('main .task-row')].map(r => r.className.replace('data-row task-row','').trim() + ' | ' + r.textContent.replace(/\\s+/g,' ').trim())")}
        await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(900)
        out["3 after reload checked"] = await pg.evaluate("[...document.querySelectorAll('main input[data-task-toggle]')].map(i => i.checked)")
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "actions-setup.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await run(await ctx.new_page(), base, state); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:260]}\n   angular: {str(a[k])[:260]}")
        print("ALL TASK STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
