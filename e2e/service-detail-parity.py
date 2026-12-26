# Parity for the public service details page: every service, text and settled full-page pixels, vanilla vs Angular.
# Needs the vanilla app on port 8765 and the Angular build on port 8791.
import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
IDS = ["svc-register","svc-renew","svc-amend","svc-claim","svc-name","svc-inspection","svc-certificate","svc-replace-certificate","svc-transfer","svc-permit","svc-compliance","svc-inspection-followup"]
TEXT = """() => ({
  h1: document.querySelector('h1')?.textContent.trim(),
  summary: [...document.querySelectorAll('.service-summary-strip strong')].map(e => e.textContent.trim()),
  checklist: [...document.querySelectorAll('.checklist li')].map(e => e.textContent.trim()),
  docs: [...document.querySelectorAll('.data-row strong')].map(e => e.textContent.trim()),
  stages: [...document.querySelectorAll('.stage-row li')].map(e => e.textContent.trim()),
  faq: [...document.querySelectorAll('details.faq summary')].map(e => e.textContent.trim()),
})"""
async def grab(pg, url):
    await pg.goto(url, wait_until="networkidle"); await pg.wait_for_timeout(900)
    t = await pg.evaluate(TEXT)
    await pg.wait_for_timeout(1500)
    return t, await pg.screenshot(path="/tmp/svc.png", full_page=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":860})).new_page()
        all_ok=True
        for sid in IDS:
            tv, _ = await grab(pg, f"http://localhost:8765/index.html#/public/service/{sid}")
            v_px = Image.open("/tmp/svc.png").convert("RGB"); 
            ta, _ = await grab(pg, f"http://localhost:8791/#/public/service/{sid}")
            a_px = Image.open("/tmp/svc.png").convert("RGB")
            same_text = tv == ta
            h=min(v_px.size[1],a_px.size[1]); w=min(v_px.size[0],a_px.size[0])
            d=ImageChops.difference(v_px.crop((0,0,w,h)),a_px.crop((0,0,w,h))).convert("L").point(lambda v: 255 if v>24 else 0)
            pct=round(sum(1 for v in d.getdata() if v)/(w*h)*100,3)
            ok = same_text and pct==0
            all_ok &= ok
            print(("OK   " if ok else "DIFF ")+sid, "text", "same" if same_text else "DIFFERENT", "| pixels", pct, "%")
            if not same_text:
                for k in tv:
                    if tv[k]!=ta[k]: print("   ", k, "\n     vanilla:", tv[k], "\n     angular:", ta[k])
        print("ALL SERVICES IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
