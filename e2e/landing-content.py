import asyncio, json
from playwright.async_api import async_playwright
JS = """() => ({
  h: [...document.querySelectorAll('h1,h2,h3,h4')].map(e => e.textContent.trim()),
  nav: [...document.querySelectorAll('nav.public-nav a')].map(a => a.textContent.trim()),
  cards: [...document.querySelectorAll('article.service-card')].map(c => c.querySelector('h3').textContent.trim() + ' | ' + c.querySelector('p').textContent.trim()),
  steps: [...document.querySelectorAll('article.process-step h3')].map(e => e.textContent.trim()),
  ctas: [...document.querySelectorAll('.hero-actions a, .section-head a, .public-cta a')].map(a => a.textContent.trim()),
  footer: [...document.querySelectorAll('footer.public-footer a')].map(a => a.textContent.trim()),
})"""
async def grab(pg, url):
    await pg.goto(url, wait_until="networkidle"); await pg.wait_for_timeout(900)
    return await pg.evaluate(JS)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":860})).new_page()
        v=await grab(pg, "http://localhost:8765/index.html#/public/landing")
        a=await grab(pg, "http://localhost:8791/#/public/landing")
        for k in v:
            same = v[k]==a[k]
            print(("SAME " if same else "DIFF ")+k, len(v[k]), len(a[k]))
            if not same:
                print("  vanilla:", v[k][:6]); print("  angular:", a[k][:6])
        await b.close()
asyncio.run(main())
