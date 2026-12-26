import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the document dialogs: the officer rejects a document and requests its replacement with a deadline;
# the officer recommends rejection; the owner tries a wrong file format, then uploads a replacement.
# Each story starts from the same prepared state in each app. Needs both servers.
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
async def dialog_open(pg):
    return await pg.locator(".modal").count() > 0
async def status(pg):
    return (await pg.locator("aside[aria-label='Decision panel'] .card-head .badge").first.inner_text()).strip() if await pg.locator("aside[aria-label='Decision panel'] .card-head .badge").count() else "unavailable"
async def documents(pg):
    return await pg.evaluate("[...document.querySelectorAll('.data-row strong')].map(e => e.textContent.trim()).filter(t => /Certificate|Proof|Bill|Insurance|Inspection|Builder/.test(t))")
async def officer_story(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "sarah@authority.example.test")
    await pg.goto(base + "/#/officer/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("button[data-tab='documents']").click(); await pg.wait_for_timeout(300)
    await pg.locator("button[data-action='doc-reject']").first.click(); await pg.wait_for_timeout(400)
    out["1 reject dialog title"] = (await pg.locator(".modal h2").inner_text()).strip()
    await pg.fill(".modal textarea", "Scan"); await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(400)
    out["1 short reason refused, open"] = await dialog_open(pg)
    await pg.fill(".modal textarea", "The scan is unreadable at the seal.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["1 after reject"] = {"toast": await toast(pg), "open": await dialog_open(pg)}
    await pg.locator("button[data-action='doc-replace']").first.click(); await pg.wait_for_timeout(400)
    await pg.fill(".modal input[type=date]", "2026-12-20")
    await pg.fill(".modal textarea", "Please send the certificate again.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["2 after replacement request"] = {"toast": await toast(pg), "open": await dialog_open(pg)}
    out["2 document status and deadline"] = await pg.evaluate("[...document.querySelectorAll('.data-row')].map(r => r.textContent.replace(/\\s+/g,' ').trim()).filter(t => /replacement|Rejected|Needs/i.test(t)).slice(0,2)")
    return out
async def recommend_story(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "sarah@authority.example.test")
    await pg.goto(base + "/#/officer/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("button[data-action='officer-recommend-reject']").click(); await pg.wait_for_timeout(400)
    out["3 dialog fields"] = await pg.evaluate("[...document.querySelectorAll('.modal select option')].map(o => o.textContent.trim())")
    await pg.select_option(".modal select", "Eligibility")
    await pg.fill(".modal textarea", "Vessel does not meet the tonnage rule.")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["3 after recommendation"] = {"toast": await toast(pg), "open": await dialog_open(pg), "status": await status(pg)}
    return out
async def upload_story(pg, base, state):
    out = {}
    await load(pg, base, state); await sign_in(pg, base, "ahmed@example.test")
    await pg.goto(base + "/#/owner/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("button[data-action='upload-replacement']").first.click(); await pg.wait_for_timeout(400)
    out["4 dialog title"] = (await pg.locator(".modal h2").inner_text()).strip()
    await pg.set_input_files(".modal input[type=file]", os.path.join(FIX, "scan.docx"))
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(600)
    out["4 wrong format"] = {"toast": await toast(pg), "open": await dialog_open(pg)}
    await pg.set_input_files(".modal input[type=file]", os.path.join(FIX, "new.pdf"))
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["4 after upload"] = {"toast": await toast(pg), "open": await dialog_open(pg)}
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        setup = open(os.path.join(FIX, "actions-setup.json"), encoding="utf-8").read()
        seed = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            r = {}
            ctx = await b.new_context(viewport={"width":1280,"height":900}); r.update(await officer_story(await ctx.new_page(), base, setup)); await ctx.close()
            ctx = await b.new_context(viewport={"width":1280,"height":900}); r.update(await recommend_story(await ctx.new_page(), base, setup)); await ctx.close()
            ctx = await b.new_context(viewport={"width":1280,"height":900}); r.update(await upload_story(await ctx.new_page(), base, seed)); await ctx.close()
            res[label] = r
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {v[k]}\n   angular: {a[k]}")
        print("   angular:", {k: a[k] for k in a})
        print("ALL DOCUMENT DIALOGS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
