# Parity for the application detail page: each role and stage the source shows differently, and an application
# outside the owner's scope (the notice). Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
CASES = [
    ("ahmed@example.test", "owner", "APP-2026-1284", "information required: respond action"),
    ("ahmed@example.test", "owner", "REN-2026-0442", "outside the owner's scope"),
    ("maha@albahri.example.test", "company", "REN-2026-0442", "renewal, recommended, company view"),
    # Officers and managers open the review workspace for applications and renewals alike; that page is ported in a later step.
    ("noor@platform.example.test", "admin", "APP-2026-1284", "administrator view"),
]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1200)
async def capture(pg, base, role, aid):
    await pg.goto(f"{base}/#/{role}/application/{aid}", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    disabled = await pg.evaluate("[...document.querySelectorAll('main button')].map(b => b.textContent.trim() + (b.disabled ? ' (disabled)' : ''))")
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/ad_tmp.png", full_page=True)
    return text, disabled, Image.open("/tmp/ad_tmp.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role, aid, label in CASES:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            await sign_in(pv, "http://localhost:8765", email); await sign_in(pa, "http://localhost:8791", email)
            tv, bv, vpx = await capture(pv, "http://localhost:8765", role, aid)
            ta, ba, apx = await capture(pa, "http://localhost:8791", role, aid)
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            same_buttons = bv == ba
            ok = tv==ta and same_buttons and pct==0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+f"{role} {aid} ({label})", "| text", "same" if tv==ta else "DIFFERENT", "| buttons", "same" if same_buttons else "DIFFERENT", "| pixels", pct, "%")
            if not ok:
                if tv!=ta: print("   vanilla:", tv[:300].replace("\n"," | ")); print("   angular:", ta[:300].replace("\n"," | "))
                if not same_buttons: print("   vanilla buttons:", bv); print("   angular buttons:", ba)
            await ctx_v.close(); await ctx_a.close()
        print("ALL APPLICATION DETAILS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
