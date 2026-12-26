import asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
async def shot(pg, url, path):
    await pg.goto(url, wait_until="networkidle"); await pg.wait_for_timeout(1200)
    await pg.screenshot(path=path, full_page=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":860})).new_page()
        await shot(pg, "http://localhost:8765/index.html#/public/landing", "/tmp/px_vanilla.png")
        await shot(pg, "http://localhost:8791/#/public/landing", "/tmp/px_angular.png")
        await b.close()
asyncio.run(main())
a=Image.open("/tmp/px_vanilla.png").convert("RGB"); b_=Image.open("/tmp/px_angular.png").convert("RGB")
print("sizes:", a.size, b_.size)
h=min(a.size[1], b_.size[1]); w=min(a.size[0], b_.size[0])
a=a.crop((0,0,w,h)); b_=b_.crop((0,0,w,h))
diff=ImageChops.difference(a,b_).convert("L")
px=diff.point(lambda v: 255 if v>24 else 0)
bbox=px.getbbox()
total=w*h; changed=sum(1 for v in px.getdata() if v)
print(f"changed pixels: {changed/total*100:.2f}%  bbox: {bbox}")
