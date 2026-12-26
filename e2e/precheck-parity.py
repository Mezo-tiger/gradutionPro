# Parity for the eligibility pre-check: empty submit, a refused answer set, and an eligible answer set.
# Needs the vanilla app on port 8765 and the Angular build on port 8791.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
URL = "/#/public/precheck/svc-register"
QIDS = ["vessel-registered", "open-request", "representative"]
async def answer(pg, values):
    for qid, v in zip(QIDS, values):
        await pg.locator(f"input[name='{qid}'][value='{v}']").check()
async def snapshot(pg, base, label):
    await pg.goto(base + URL, wait_until="networkidle"); await pg.wait_for_timeout(700)
    return pg
async def scenario(pg, base, label, values):
    await pg.goto(base + URL, wait_until="networkidle"); await pg.wait_for_timeout(700)
    if values is not None:
        await answer(pg, values)
    await pg.locator("form[data-form='precheck'] button[type=submit]").click()
    await pg.wait_for_timeout(500)
    text = {
        "heading": await pg.locator("h1").inner_text(),
        "result": (await pg.locator("#precheck-result").inner_text()).strip(),
        "toast": (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip(),
        "required": await pg.evaluate("[...document.querySelectorAll('input[type=radio][value=yes]')].map(e => e.required)"),
    }
    await pg.wait_for_timeout(1500)
    await pg.screenshot(path=f"/tmp/pre_{label}.png", full_page=True)
    return text
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":860})).new_page()
        cases = [("empty", None), ("refused", ["yes", "no", "no"]), ("eligible", ["no", "no", "yes"])]
        all_ok = True
        for label, values in cases:
            v = await scenario(pg, "http://localhost:8765", "v_"+label, values)
            vpx = Image.open(f"/tmp/pre_v_{label}.png").convert("RGB")
            a = await scenario(pg, "http://localhost:8791", "a_"+label, values)
            apx = Image.open(f"/tmp/pre_a_{label}.png").convert("RGB")
            same_text = v == a
            h=min(vpx.size[1],apx.size[1]); w=min(vpx.size[0],apx.size[0])
            d=ImageChops.difference(vpx.crop((0,0,w,h)),apx.crop((0,0,w,h))).convert("L").point(lambda x: 255 if x>24 else 0)
            pct=round(sum(1 for x in d.getdata() if x)/(w*h)*100,3)
            ok = same_text and pct == 0
            all_ok &= ok
            print(("OK   " if ok else "DIFF ")+label, "| text", "same" if same_text else "DIFFERENT", "| pixels", pct, "%")
            if not same_text:
                for k in v:
                    if v[k] != a[k]: print("   ", k, "\n     vanilla:", v[k], "\n     angular:", a[k])
        print("ALL PRECHECK CASES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
