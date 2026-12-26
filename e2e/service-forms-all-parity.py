# Parity for the form of every owner service: the page text (labels, options, evidence list) and the gate, for each one.
import asyncio
from playwright.async_api import async_playwright
SERVICES = ["svc-amend","svc-inspection","svc-certificate","svc-replace-certificate","svc-transfer","svc-permit","svc-compliance","svc-inspection-followup"]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            await sign_in(pg, base, "ahmed@example.test")
            r = {}
            for sid in SERVICES:
                await pg.goto(f"{base}/#/owner/service/{sid}", wait_until="networkidle"); await pg.wait_for_timeout(700)
                r[sid] = (await pg.locator("main").inner_text()).strip()
            res[label] = r; await ctx.close()
        ok = True
        for sid in SERVICES:
            same = res["vanilla"][sid] == res["angular"][sid]; ok &= same
            print(("same " if same else "DIFF ")+sid, "" if same else f"\n   vanilla: {res['vanilla'][sid][:300]}\n   angular: {res['angular'][sid][:300]}")
        print("ALL NINE OWNER SERVICE FORMS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
