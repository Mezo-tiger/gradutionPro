# Parity for the help centre (search, topic filter, no match) and contact (refused and accepted messages).
# Needs both servers.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
ARTICLES = "() => [...document.querySelectorAll('#help-results details.faq summary')].map(s => s.textContent.trim())"
async def help_steps(pg, base):
    out = {}
    await pg.goto(base + "/#/public/help", wait_until="networkidle"); await pg.wait_for_timeout(700)
    out["initial count"] = len(await pg.evaluate(ARTICLES))
    await pg.fill("input[data-help-search]", "fee"); await pg.wait_for_timeout(250)
    out["search fee"] = await pg.evaluate(ARTICLES)
    await pg.fill("input[data-help-search]", "zzz-none"); await pg.wait_for_timeout(250)
    out["no match"] = (await pg.locator("#help-results").inner_text()).strip()
    await pg.fill("input[data-help-search]", ""); await pg.wait_for_timeout(250)
    await pg.locator("a[data-help-topic='Vessels']").click(); await pg.wait_for_timeout(400)
    out["topic Vessels"] = await pg.evaluate(ARTICLES)
    out["active chip"] = await pg.locator(".filter-chip.active").first.inner_text()
    await pg.fill("input[data-help-search]", "reserve"); await pg.wait_for_timeout(250)
    out["topic + search"] = await pg.evaluate(ARTICLES)
    return out
async def contact_steps(pg, base):
    out = {}
    await pg.goto(base + "/#/public/contact", wait_until="networkidle"); await pg.wait_for_timeout(700)
    await pg.fill("input[name='name']", "Layla Hassan"); await pg.fill("input[name='email']", "layla@example.test")
    await pg.select_option("select[name='topic']", "Registration")
    await pg.fill("textarea[name='message']", "Too short")
    await pg.locator("form[data-form='contact'] button[type=submit]").click(); await pg.wait_for_timeout(300)
    out["short message blocked"] = await pg.evaluate("document.querySelector('textarea[name=message]').validationMessage.length > 0")
    await pg.fill("textarea[name='message']", "I cannot finish the registration step two, please help.")
    await pg.locator("form[data-form='contact'] button[type=submit]").click(); await pg.wait_for_timeout(400)
    out["result"] = (await pg.locator("#contact-result").inner_text()).strip()
    out["form cleared"] = await pg.input_value("input[name='name']")
    return out
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":860})).new_page()
        ok=True
        hv = await help_steps(pg, "http://localhost:8765"); ha = await help_steps(pg, "http://localhost:8791")
        for k in hv:
            same = hv[k]==ha[k]; ok &= same
            print(("same " if same else "DIFF ")+"help: "+k, "" if same else f"\n   vanilla {hv[k]}\n   angular {ha[k]}")
        cv = await contact_steps(pg, "http://localhost:8765"); ca = await contact_steps(pg, "http://localhost:8791")
        for k in cv:
            same = cv[k]==ca[k]; ok &= same
            print(("same " if same else "DIFF ")+"contact: "+k, "" if same else f"\n   vanilla {cv[k]}\n   angular {ca[k]}")
        print("ALL HELP AND CONTACT STEPS IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
