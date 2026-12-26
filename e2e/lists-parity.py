# Parity for the signed-in list pages: the vessel table (search, sort, paging), the application list and the review queues,
# for each account that has them in its menu. Each account signs in through the sign-in page of each app.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
PLAN = [
    ("ahmed@example.test", "owner", ["vessels", "applications"]),
    ("maha@albahri.example.test", "company", ["vessels", "applications"]),
    ("sarah@authority.example.test", "officer", ["vessels", "applications", "queue"]),
    ("khalid@authority.example.test", "manager", ["applications", "queue"]),
    ("noor@platform.example.test", "admin", ["vessels"]),
]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1200)
async def page_capture(pg, base, role, page):
    await pg.goto(f"{base}/#/{role}/{page}", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path="/tmp/list_tmp.png", full_page=True)
    return text, Image.open("/tmp/list_tmp.png").convert("RGB")
async def table_steps(pg, base, role):
    await pg.goto(f"{base}/#/{role}/vessels", wait_until="networkidle"); await pg.wait_for_timeout(900)
    out = {}
    if await pg.locator("[data-table-search]").count() == 0:
        return {"no table tools": True}
    out["initial count"] = (await pg.locator("[data-table-count]").inner_text()).strip()
    await pg.fill("[data-table-search]", "Ocean"); await pg.wait_for_timeout(200)
    out["search Ocean"] = (await pg.locator("[data-table-count]").inner_text()).strip()
    await pg.fill("[data-table-search]", ""); await pg.wait_for_timeout(200)
    await pg.locator("th[data-sort]").first.click(); await pg.wait_for_timeout(200)
    out["sort vessel asc first rows"] = await pg.evaluate("[...document.querySelectorAll('tbody tr:not([hidden]) td:first-child strong')].map(e => e.textContent.trim())")
    await pg.locator("th[data-sort]").first.click(); await pg.wait_for_timeout(200)
    out["sort vessel desc first rows"] = await pg.evaluate("[...document.querySelectorAll('tbody tr:not([hidden]) td:first-child strong')].map(e => e.textContent.trim())")
    # Paging only has an effect with more than five records; the seeded fleet has fewer, so the buttons are checked as disabled.
    out["next disabled"] = await pg.locator("[data-table-next]").is_disabled()
    out["previous disabled"] = await pg.locator("[data-table-prev]").is_disabled()
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role, pages in PLAN:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            await sign_in(pv, "http://localhost:8765", email); await sign_in(pa, "http://localhost:8791", email)
            for page in pages:
                tv, vpx = await page_capture(pv, "http://localhost:8765", role, page)
                ta, apx = await page_capture(pa, "http://localhost:8791", role, page)
                h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
                d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
                pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
                ok = tv==ta and pct==0; all_ok &= ok
                print(("OK   " if ok else "DIFF ")+f"{role}/{page}", "| text", "same" if tv==ta else "DIFFERENT", "| pixels", pct, "%")
                if tv!=ta:
                    print("   vanilla:", tv[:250].replace("\n"," | ")); print("   angular:", ta[:250].replace("\n"," | "))
            if role == "owner":
                sv = await table_steps(pv, "http://localhost:8765", role)
                sa = await table_steps(pa, "http://localhost:8791", role)
                for k in sv:
                    same = sv[k] == sa[k]; all_ok &= same
                    print(("same " if same else "DIFF ")+"table "+k, "" if same else f"\n   vanilla {sv[k]}\n   angular {sa[k]}")
                print("   table values:", {k: (v if not isinstance(v, list) else v[:3]) for k, v in sa.items()})
            await ctx_v.close(); await ctx_a.close()
        print("ALL LIST PAGES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
