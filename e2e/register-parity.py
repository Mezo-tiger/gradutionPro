# Parity for registration: the three steps, with their refusals, on the vanilla app and the Angular port.
# The one-time code is random in each app, so each run reads the code from its own screen. Needs both servers.
import asyncio, re, uuid
from playwright.async_api import async_playwright
def mask(t): return re.sub(r"\d", "#", t)
async def flow(pg, base, email):
    out = {}
    await pg.goto(base + "/#/public/register", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.locator("form[data-form='register-step'] button[type=submit]").click(); await pg.wait_for_timeout(300)
    out["empty details"] = (await pg.locator(".field-error").all_inner_texts())
    await pg.fill("input[name='name']", "Layla Hassan")
    await pg.fill("input[name='identifier']", "29801011234567")
    await pg.fill("input[name='email']", "ahmed@example.test")
    await pg.fill("input[name='phone']", "01012345678")
    await pg.locator("form[data-form='register-step'] button[type=submit]").click(); await pg.wait_for_timeout(300)
    out["duplicate email"] = (await pg.locator(".field-error").all_inner_texts())
    await pg.fill("input[name='email']", email)
    await pg.locator("form[data-form='register-step'] button[type=submit]").click(); await pg.wait_for_timeout(400)
    out["step 2 heading"] = await pg.locator("h1").inner_text()
    out["step 2 shape"] = mask((await pg.locator("main").inner_text()).strip())
    code = (await pg.locator("[data-testid='otp-code']").inner_text()).strip()
    await pg.fill("input[name='code']", "000000")
    await pg.locator("form[data-form='register-step'] button[type=submit]").click(); await pg.wait_for_timeout(300)
    out["wrong code"] = (await pg.locator(".field-error").all_inner_texts())
    await pg.fill("input[name='code']", code)
    await pg.locator("form[data-form='register-step'] button[type=submit]").click(); await pg.wait_for_timeout(400)
    out["step 3 heading"] = await pg.locator("h1").inner_text()
    await pg.fill("input[name='password']", "abcdefgh"); await pg.fill("input[name='confirm']", "abcdefgX")
    await pg.locator("form[data-form='register-step'] button[type=submit]").click(); await pg.wait_for_timeout(300)
    out["mismatch"] = (await pg.locator(".field-error").all_inner_texts())
    await pg.fill("input[name='password']", "abcdefg1"); await pg.fill("input[name='confirm']", "abcdefg1")
    await pg.locator("form[data-form='register-step'] button[type=submit]").click(); await pg.wait_for_timeout(700)
    out["after create"] = pg.url.split("#")[-1]
    out["toast"] = (await pg.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
    return out
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":860})).new_page()
        email = f"layla.{uuid.uuid4().hex[:6]}@example.test"
        v = await flow(pg, "http://localhost:8765", email)
        a = await flow(pg, "http://localhost:8791", email)
        ok = True
        for k in v:
            same = v[k] == a[k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {v[k]}\n   angular: {a[k]}")
        print("ALL REGISTRATION STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
