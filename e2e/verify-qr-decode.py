# The QR code shown on the Angular verification page must decode to the verification address of that certificate.
import asyncio, numpy as np, cv2
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":900})).new_page()
        await pg.goto("http://localhost:8791/#/public/verify/COR-2022-45821", wait_until="networkidle"); await pg.wait_for_timeout(800)
        png = await pg.locator("figure.qr-code").screenshot()
        img = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
        text,_,_ = cv2.QRCodeDetector().detectAndDecode(img)
        expected = "http://localhost:8791/#/public/verify/COR-2022-45821"
        print("decoded:", text)
        print("MATCH" if text == expected else "NO MATCH (expected %s)" % expected)
        await b.close()
asyncio.run(main())
