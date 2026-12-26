# Parity for the profile page: the page for the owner, the company and the officer (text, fields and settled screenshot),
# saving the owner's name and email, and signing out. Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
CASES = [("ahmed@example.test", "owner"), ("maha@albahri.example.test", "company"), ("sarah@authority.example.test", "officer")]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def capture(pg, base, role):
    await pg.goto(f"{base}/#/{role}/profile", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    values = await pg.evaluate("[...document.querySelectorAll('main input, main select')].map(e => e.name + '=' + (e.value || '') + (e.disabled ? ' (disabled)' : ''))")
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/profile.png", full_page=True)
    return text, values, Image.open("/tmp/profile.png").convert("RGB")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role in CASES:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            await sign_in(pv, "http://localhost:8765", email); await sign_in(pa, "http://localhost:8791", email)
            tv, fv, vpx = await capture(pv, "http://localhost:8765", role)
            ta, fa, apx = await capture(pa, "http://localhost:8791", role)
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = tv==ta and fv==fa and pct==0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+role, "| text", "same" if tv==ta else "DIFFERENT", "| fields", "same" if fv==fa else f"DIFFERENT {fv} vs {fa}", "| pixels", pct, "%")
            if role == "owner":
                results = {}
                for label, pg, base in [("vanilla", pv, "http://localhost:8765"), ("angular", pa, "http://localhost:8791")]:
                    await pg.goto(base + "/#/owner/profile", wait_until="networkidle"); await pg.wait_for_timeout(700)
                    await pg.fill("input[name='name']", "Ahmed Al-Farsi Jr"); await pg.fill("input[name='email']", "ahmed.jr@example.test")
                    await pg.locator("form[data-form='profile'] button[type=submit]").click(); await pg.wait_for_timeout(700)
                    saved = {"toast": await toast(pg), "dashboard name": (await pg.locator("main").inner_text()).strip()[:0]}
                    await pg.locator("button[data-action='logout']").click(); await pg.wait_for_timeout(800)
                    saved["after sign out url"] = pg.url.split("#")[-1]
                    saved["landing text"] = (await pg.locator("main h1").first.inner_text()).strip()
                    results[label] = saved
                same = results["vanilla"] == results["angular"]; all_ok &= same
                print(("OK   " if same else "DIFF ")+"save profile and sign out", "|", results["angular"])
                if not same: print("   vanilla:", results["vanilla"])
            await ctx_v.close(); await ctx_a.close()
        print("ALL PROFILE CHECKS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
