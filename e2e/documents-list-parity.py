# Parity for the documents page: the owner, the company and the officer (text and settled pixels), the preview of a
# document, and its download (file name and content). Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
CASES = [("ahmed@example.test", "owner"), ("maha@albahri.example.test", "company"), ("sarah@authority.example.test", "officer")]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def capture(pg, base, role):
    await pg.goto(f"{base}/#/{role}/documents", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/docs.png", full_page=True)
    return text, Image.open("/tmp/docs.png").convert("RGB")
async def run(pg, base, email, role):
    out = {}
    await sign_in(pg, base, email)
    out["page"], img = await capture(pg, base, role)
    out["rows"] = await pg.locator("main .data-row").count()
    await pg.locator("button[data-action='document-preview']").first.click(); await pg.wait_for_timeout(500)
    out["preview title"] = (await pg.locator(".modal h2").inner_text()).strip()
    out["preview text"] = (await pg.locator(".modal").inner_text()).strip().replace("\n", " | ")
    await pg.locator(".modal button[type=submit]").click(); await pg.wait_for_timeout(300)
    out["preview closed"] = await pg.locator(".modal").count() == 0
    async with pg.expect_download() as info:
        await pg.locator("button[data-action='document-download']").first.click()
    dl = await info.value
    path = await dl.path()
    out["download name"] = dl.suggested_filename
    out["download content"] = open(path, encoding="utf-8").read()
    return out, img
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role in CASES:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}, accept_downloads=True); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}, accept_downloads=True); pa = await ctx_a.new_page()
            v, vimg = await run(pv, "http://localhost:8765", email, role)
            a, aimg = await run(pa, "http://localhost:8791", email, role)
            h=min(vimg.size[1],aimg.size[1]); w=min(vimg.size[0],aimg.size[0])
            d=ImageChops.difference(vimg.crop((0,0,w,h)),aimg.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = v == a and pct == 0; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+role, f"| {a['rows']} documents | pixels {pct}% | download {a['download name']}")
            if v != a:
                for k in v:
                    if v[k] != a[k]: print("   ", k, "\n     vanilla:", str(v[k])[:200], "\n     angular:", str(a[k])[:200])
            await ctx_v.close(); await ctx_a.close()
        print("ALL DOCUMENT PAGES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
