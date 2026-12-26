import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the renewal request: an owner's renewal is accepted, and a company's first vessel is refused because a
# renewal for it is already open. The form's choices, the messages and the page after the accepted request are compared.
# Needs both servers.
import asyncio, re
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
def mask(t): return re.sub(r"\d", "#", t)
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def toast(pg):
    return (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
async def run(pg, base, role, email):
    out = {}
    await sign_in(pg, base, email)
    await pg.goto(f"{base}/#/{role}/service/svc-renew", wait_until="networkidle"); await pg.wait_for_timeout(800)
    out["choices"] = await pg.evaluate("[...document.querySelectorAll('form[data-form=renewal] select')].map(s => [...s.options].map(o => o.textContent.trim()))")
    out["evidence inputs"] = await pg.locator("form[data-form=renewal] input[type=file]").count()
    files = pg.locator("form[data-form=renewal] input[type=file]")
    for i in range(await files.count()):
        await files.nth(i).set_input_files(os.path.join(FIX, "new.pdf"))
    await pg.locator("form[data-form=renewal] button[type=submit]").click(); await pg.wait_for_timeout(900)
    out["toast"] = await toast(pg)
    out["url"] = pg.url.split("#")[-1].split("/")[0:3]
    out["page"] = mask((await pg.locator("main").inner_text()).strip()[:220].replace("\n", " | "))
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); res = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            r = {}
            r.update({f"owner {k}": v for k, v in (await run(pg, base, "owner", "ahmed@example.test")).items()}); await ctx.close()
            ctx = await b.new_context(viewport={"width":1280,"height":900}); pg = await ctx.new_page()
            r.update({f"company {k}": v for k, v in (await run(pg, base, "company", "maha@albahri.example.test")).items()}); await ctx.close()
            res[label] = r
        v, a = res["vanilla"], res["angular"]; ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {str(v[k])[:200]}\n   angular: {str(a[k])[:200]}")
        print("   angular toasts:", {k: a[k] for k in a if k.endswith('toast')})
        print("ALL RENEWAL REQUESTS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
