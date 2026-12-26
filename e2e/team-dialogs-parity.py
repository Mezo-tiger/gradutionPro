import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the team dialogs, for the company: inviting a member (the link panel after it), a duplicate email refused,
# and changing a member's access and status. Needs both servers.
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
    return {"title": (await pg.locator(".modal h2").inner_text()).strip(), "text": (await pg.locator(".modal").inner_text()).strip().replace("\n", " | ")}
def after_hash(t): return t.split("#/", 1)[-1] if "#/" in t else t
async def run(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "maha@albahri.example.test")
    await pg.goto(base + "/#/company/team", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.locator("button[data-action='invite-team']").click(); await pg.wait_for_timeout(400)
    out["1 invite fields"] = await pg.evaluate("[...document.querySelectorAll('.modal input, .modal select')].map(e => e.name + ':' + (e.type || e.tagName) + (e.tagName==='SELECT' ? '=' + [...e.options].map(o=>o.value).join('/') : ''))")
    await pg.fill(".modal input[name='name']", "Hana Viewer"); await pg.fill(".modal input[name='email']", "hana@albahri.example.test")
    await pg.locator(".modal select[name='access']").select_option("Viewer")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    d = await dialog(pg)
    out["2 link panel"] = {"title": d["title"] if d else None, "text": after_hash(d["text"]) if d else None}
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["3 after done"] = {"open": (await dialog(pg)) is not None, "rows": await pg.evaluate("[...document.querySelectorAll('main .table-wrap tbody tr')].length")}
    await pg.locator("button[data-action='invite-team']").click(); await pg.wait_for_timeout(400)
    await pg.fill(".modal input[name='name']", "Again"); await pg.fill(".modal input[name='email']", "karim@albahri.example.test")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["4 duplicate refused"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None}
    await pg.locator(".modal button.btn-secondary").first.click(); await pg.wait_for_timeout(300)
    await pg.locator("button[data-action='manage-team']").first.click(); await pg.wait_for_timeout(400)
    out["5 manage dialog"] = await dialog(pg)
    await pg.locator(".modal select[name='access']").select_option("Viewer")
    await pg.locator(".modal select[name='status']").select_option("Suspended")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["6 after manage"] = {"toast": await toast(pg), "open": (await dialog(pg)) is not None, "members": await pg.evaluate("[...document.querySelectorAll('main .data-list .data-row')].map(r => r.textContent.replace(/\\s+/g,' ').trim())")}
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "team-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await run(await ctx.new_page(), base, state); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:240]}\n   angular: {str(a[k])[:240]}")
        print("ALL TEAM DIALOGS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
