import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the payments and invoices lists: an empty list (no invoices), and a list with one outstanding invoice for the
# company (with the Pay action) and for the manager (View record; invoices and waivers pages). Text, buttons and settled
# pixels are compared. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
KEY = "maritime.platform.final.v1"
CASES = [
    ("seed", "ahmed@example.test", "owner", "payments"),
    ("seed", "maha@albahri.example.test", "company", "payments"),
    ("invoiced", "maha@albahri.example.test", "company", "payments"),
    ("invoiced", "khalid@authority.example.test", "manager", "invoices"),
    ("invoiced", "khalid@authority.example.test", "manager", "waivers"),
]
async def load(pg, base, state):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle")
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def capture(pg, base, state, email, role, path):
    await load(pg, base, state); await sign_in(pg, base, email)
    await pg.goto(f"{base}/#/{role}/{path}", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    buttons = await pg.evaluate("[...document.querySelectorAll('main table a, main table button, main .btn')].map(b => b.textContent.trim())")
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/pay_list.png", full_page=True)
    return text, buttons, Image.open("/tmp/pay_list.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        seed = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read()
        invoiced = open(os.path.join(FIX, "invoiced-state.json"), encoding="utf-8").read()
        for state_name, email, role, path in CASES:
            state = seed if state_name == "seed" else invoiced
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            tv, bv, vpx = await capture(pv, "http://localhost:8765", state, email, role, path)
            ta, ba, apx = await capture(pa, "http://localhost:8791", state, email, role, path)
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = tv==ta and bv==ba and pct==0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+f"{state_name} {role}/{path}", "| text", "same" if tv==ta else "DIFFERENT", "| buttons", "same" if bv==ba else f"DIFFERENT {bv} vs {ba}", "| pixels", pct, "%", "|", ba[:2])
            await ctx_v.close(); await ctx_a.close()
        print("ALL PAYMENT AND INVOICE LISTS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
