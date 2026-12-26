import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the agent dialogs, for the owner on a prepared state: inviting an agent (with the vessel choices and the
# invitation link), a duplicate invitation refused, changing an agent's vessel access, and removing an agent that has no
# invitation record. Needs both servers.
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
def hash_part(t):
    return t.split("#/", 1)[-1] if "#/" in t else t
async def run(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "ahmed@example.test")
    await pg.goto(base + "/#/owner/agents", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.locator("button[data-action='invite-agent']").click(); await pg.wait_for_timeout(400)
    out["1 invite dialog fields"] = await pg.evaluate("[...document.querySelectorAll('.modal input, .modal select, .modal textarea')].map(e => e.name + ':' + (e.type || e.tagName))")
    await pg.fill(".modal input[name='name']", "Samir Adel")
    await pg.fill(".modal input[name='email']", "samir@sea.example.test")
    await pg.locator(".modal input[name='vessel']").first.check()
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    d = await dialog(pg)
    out["2 link panel"] = {"title": d["title"] if d else None, "text": hash_part(d["text"]) if d else None}
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(500)
    out["3 after done"] = {"dialog open": (await dialog(pg)) is not None, "pending rows": await pg.evaluate("[...document.querySelectorAll('main .table-wrap tbody tr')].map(r => r.querySelector('.badge')?.textContent.trim())")}
    await pg.locator("button[data-action='invite-agent']").click(); await pg.wait_for_timeout(400)
    await pg.fill(".modal input[name='name']", "Duplicate"); await pg.fill(".modal input[name='email']", "agent.new@sea.example.test")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["4 duplicate refused"] = {"toast": await toast(pg), "dialog open": (await dialog(pg)) is not None}
    await pg.locator(".modal button.btn-secondary").first.click(); await pg.wait_for_timeout(300)
    await pg.locator("button[data-action='edit-agent']").first.click(); await pg.wait_for_timeout(400)
    out["5 access dialog"] = await dialog(pg)
    await pg.locator(".modal input[name='vessel']").first.uncheck()
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(800)
    out["6 after access change"] = {"toast": await toast(pg), "dialog open": (await dialog(pg)) is not None, "linked": await pg.evaluate("[...document.querySelectorAll('main .table-wrap tbody tr')].map(r => r.children[2]?.textContent.trim())")}
    # Once no vessel is linked, the agent leaves the list (in both apps), so the remove action is only there while it is linked.
    if await pg.locator("button[data-action='revoke-agent']").count():
        await pg.locator("button[data-action='revoke-agent']").first.click(); await pg.wait_for_timeout(800)
        out["7 remove without invitation"] = {"toast": await toast(pg), "dialog open": (await dialog(pg)) is not None}
    else:
        out["7 remove action"] = "agent no longer listed"
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "invite-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); res[label] = await run(await ctx.new_page(), base, state); await ctx.close()
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:260]}\n   angular: {str(a[k])[:260]}")
        print("ALL AGENT ACTIONS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
