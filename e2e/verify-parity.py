# Parity for certificate verification: the page from a QR link, a number typed in, an unknown number, and lowercase input.
# Times are masked (they differ by the second). Needs both servers.
import asyncio, re
from playwright.async_api import async_playwright
def mask(t): return re.sub(r"\d", "#", t)
NUMBERS = ["COR-2022-45821", "SAF-2025-11290", "PAS-2025-29804"]
async def result(pg, base, path=None, typed=None):
    if path is not None:
        await pg.goto(base + "/#/public/verify/" + path, wait_until="networkidle"); await pg.wait_for_timeout(700)
    else:
        await pg.goto(base + "/#/public/verify", wait_until="networkidle"); await pg.wait_for_timeout(700)
        await pg.fill("input[name='number']", typed)
        await pg.locator("form[data-form='verify'] button[type=submit]").click(); await pg.wait_for_timeout(500)
    box = (await pg.locator("#verification-result").inner_text()).strip()
    qr = await pg.locator("#verification-result figure.qr-code").count()
    return {"result": mask(box), "qr": qr, "input": await pg.locator("input[name='number']").input_value()}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":860})).new_page()
        cases = [("QR link " + n, dict(path=n)) for n in NUMBERS] + [("typed unknown", dict(typed="NOPE-0001")), ("typed lowercase", dict(typed="cor-2022-45821"))]
        all_ok = True
        for label, kw in cases:
            v = await result(pg, "http://localhost:8765", **kw)
            a = await result(pg, "http://localhost:8791", **kw)
            ok = v == a; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+label, "|", a["result"][:90].replace("\n"," "), "| qr", a["qr"])
            if not ok:
                print("   vanilla:", v); print("   angular:", a)
        print("ALL VERIFICATION CASES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
