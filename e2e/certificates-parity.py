# Parity for the certificate registry: the owner, the company, the officer and the manager. Text is compared exactly.
# The verification codes are compared by reading them: each must point at this page's own address for its certificate
# (the two apps run on different ports, so only the host differs). Needs both servers.
import asyncio, numpy as np, cv2
from playwright.async_api import async_playwright
CASES = [("ahmed@example.test", "owner"), ("maha@albahri.example.test", "company"), ("sarah@authority.example.test", "officer"), ("khalid@authority.example.test", "manager")]
async def sign_in(pg, base, email):
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(500)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(1000)
async def capture(pg, base, role):
    await pg.goto(f"{base}/#/{role}/certificates", wait_until="networkidle"); await pg.wait_for_timeout(900)
    text = (await pg.locator("main").inner_text()).strip()
    figures = pg.locator("figure.qr-code")
    decoded = []
    for i in range(await figures.count()):
        png = await figures.nth(i).screenshot()
        img = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
        url, _, _ = cv2.QRCodeDetector().detectAndDecode(img)
        decoded.append(url.split("/#/")[1] if "/#/" in url else url)
    return text, decoded
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); all_ok = True
        for email, role in CASES:
            ctx_v = await b.new_context(viewport={"width":1280,"height":900}); pv = await ctx_v.new_page()
            ctx_a = await b.new_context(viewport={"width":1280,"height":900}); pa = await ctx_a.new_page()
            await sign_in(pv, "http://localhost:8765", email); await sign_in(pa, "http://localhost:8791", email)
            tv, qv = await capture(pv, "http://localhost:8765", role)
            ta, qa = await capture(pa, "http://localhost:8791", role)
            same_text = tv == ta; same_qr = qv == qa and len(qa) > 0
            ok = same_text and same_qr; all_ok &= ok
            print(("OK   " if ok else "DIFF ")+role, "| text", "same" if same_text else "DIFFERENT", f"| {len(qa)} codes", "| codes", "same" if same_qr else f"DIFFERENT {qv} vs {qa}")
            if not same_text:
                print("   vanilla:", tv[:200].replace("\n"," | ")); print("   angular:", ta[:200].replace("\n"," | "))
            await ctx_v.close(); await ctx_a.close()
        print("ALL CERTIFICATE REGISTRIES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
