# Parity for the review workspace: an officer and a manager on their applications, every tab, a saved internal note,
# and an application outside the manager's queue (the notice). Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1200)
async def shot(pg, label):
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path=f"/tmp/rv_{label}.png", full_page=True)
    return Image.open(f"/tmp/rv_{label}.png").convert("RGB")
async def visit(pg, base, role, aid, tabs):
    await pg.goto(f"{base}/#/{role}/application/{aid}", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out = {}
    for tab in tabs:
        if tab != "overview":
            await pg.locator(f"button[data-tab='{tab}']").click(); await pg.wait_for_timeout(300)
        out[tab] = (await pg.locator("main").inner_text()).strip()
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        tabs = ["overview", "vessel", "documents", "history"]
        cases = [
            ("sarah@authority.example.test", "officer", "APP-2026-1284", tabs),
            ("sarah@authority.example.test", "officer", "REN-2026-0442", ["overview"]),
            ("khalid@authority.example.test", "manager", "REN-2026-0442", ["overview", "documents"]),
            ("khalid@authority.example.test", "manager", "APP-2026-1284", ["overview"]),
        ]
        for email, role, aid, tb in cases:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            await sign_in(pv, "http://localhost:8765", email); await sign_in(pa, "http://localhost:8791", email)
            tv = await visit(pv, "http://localhost:8765", role, aid, tb)
            ta = await visit(pa, "http://localhost:8791", role, aid, tb)
            vpx = await shot(pv, "v"); apx = await shot(pa, "a")
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            same_text = tv == ta
            ok = same_text and pct == 0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+f"{role} {aid} tabs={','.join(tb)}", "| text", "same" if same_text else "DIFFERENT", "| last tab pixels", pct, "%")
            if not same_text:
                for k in tv:
                    if tv[k] != ta[k]: print("   ", k, "\n     vanilla:", tv[k][:220].replace("\n"," | "), "\n     angular:", ta[k][:220].replace("\n"," | "))
            await ctx_v.close(); await ctx_a.close()
        # saved internal note, same text in both
        ctx_v = await b.new_context(); pv = await ctx_v.new_page(); ctx_a = await b.new_context(); pa = await ctx_a.new_page()
        notes = {}
        for label, pg, base in [("vanilla", pv, "http://localhost:8765"), ("angular", pa, "http://localhost:8791")]:
            await sign_in(pg, base, "sarah@authority.example.test")
            await pg.goto(f"{base}/#/officer/application/APP-2026-1284", wait_until="networkidle"); await pg.wait_for_timeout(900)
            await pg.fill("form[data-form='internal-note'] textarea", "Checked the scan")
            await pg.locator("form[data-form='internal-note'] button[type=submit]").click(); await pg.wait_for_timeout(700)
            notes[label] = (await pg.locator("aside[aria-label='Decision panel']").inner_text()).split("Internal notes")[-1].strip()
        same = notes["vanilla"].replace("\n"," ") == notes["angular"].replace("\n"," ") and "Checked the scan" in notes["angular"]
        all_ok &= same
        print(("OK   " if same else "DIFF ")+"internal note saved and listed", "|", notes["angular"][:110].replace("\n"," | "))
        print("ALL REVIEW WORKSPACES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
