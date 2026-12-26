import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the administrator's user management: the list (text, sort and paging state, row buttons), a role change
# (a short reason refused, then changed), a deactivation, and creating a staff account. Needs both servers.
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
    return (await pg.locator(".modal h2").inner_text()).strip()
async def rows(pg):
    # Each cell as it is shown (its visible text), so the spacing of the markup does not matter.
    return await pg.evaluate("[...document.querySelectorAll('main table tbody tr')].map(r => [...r.cells].map(c => c.innerText.trim().replace(/\\s+/g,' ')).join(' | '))")
async def run(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "noor@platform.example.test")
    await pg.goto(base + "/#/admin/users", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["0 list"] = await rows(pg)
    out["0 meta"] = (await pg.locator("main p.meta").inner_text()).strip()
    # Rows beyond the first page are hidden (as in the source), so the table is searched for the row first.
    await pg.fill("[data-table-search]", "agent@example.test"); await pg.wait_for_timeout(200)
    row = pg.locator("main table tbody tr", has_text="agent@example.test")
    await row.locator("button[data-action='admin-role']").click(); await pg.wait_for_timeout(400)
    out["1 role dialog"] = await dialog(pg)
    out["1 role selected"] = await pg.evaluate("document.querySelector('.modal select[name=role]')?.value")
    await pg.select_option(".modal select[name='role']", "professional")
    await pg.fill(".modal textarea[name='reason']", "Short")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["2 short reason kept open"] = (await dialog(pg)) is not None
    await pg.fill(".modal textarea[name='reason']", "Moved to the professional review account.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["3 after role change"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None, "agent row": (await rows(pg))[0] if False else await pg.evaluate("[...document.querySelectorAll('main table tbody tr')].filter(r => r.textContent.includes('agent@example.test')).map(r => [...r.cells].map(c => c.innerText.trim().replace(/\\s+/g,' ')).join(' | '))[0]")}
    await pg.fill("[data-table-search]", "agent@example.test"); await pg.wait_for_timeout(200)
    await pg.locator("main table tbody tr", has_text="agent@example.test").locator("button[data-action='admin-status']").click(); await pg.wait_for_timeout(400)
    out["4 status dialog"] = await dialog(pg)
    await pg.fill(".modal textarea[name='reason']", "Access paused during the audit.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    await pg.fill("[data-table-search]", ""); await pg.wait_for_timeout(200)
    out["5 after deactivate"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None, "rows": await rows(pg)}
    await pg.locator("button[data-action='admin-create-staff']").click(); await pg.wait_for_timeout(400)
    out["6 staff dialog fields"] = await pg.evaluate("[...document.querySelectorAll('.modal input, .modal select')].map(e => e.name + ':' + (e.type || e.tagName))")
    await pg.fill(".modal input[name='name']", "Layla Reviewer"); await pg.fill(".modal input[name='email']", "layla@authority.example.test")
    await pg.select_option(".modal select[name='role']", "officer")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["7 after staff"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None, "count": len(await rows(pg))}
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); seed = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await run(await ctx.new_page(), base, seed); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:260]}\n   angular: {str(a[k])[:260]}")
        print("ALL USER MANAGEMENT STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
