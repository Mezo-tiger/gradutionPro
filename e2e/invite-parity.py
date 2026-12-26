import os
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
# Parity for the invitation page: a pending agent invitation, an accepted one, and a link that does not exist.
# Both apps get the same state (a seeded invitation) before the page is opened. Needs both servers.
import asyncio, json
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
KEY = "maritime.platform.final.v1"
async def seed_state(pg, base):
    # The same state for both apps: the seed plus one pending agent invitation, one accepted, and a fixed clock.
    await pg.goto(base + "/#/public/landing", wait_until="networkidle")
    state = await pg.evaluate(f"""() => {{
        const raw = localStorage.getItem('{KEY}');
        return raw;
    }}""")
    return state
def build_state(seed_json):
    s = json.loads(seed_json) if seed_json else None
    return s
async def open_with(pg, base, state_json, path):
    # Put the state in the app's storage, then load the page fresh so the app reads it.
    await pg.goto(base + "/#/public/landing", wait_until="networkidle")
    await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state_json])
    await pg.goto(base + "/#/public/" + path, wait_until="networkidle")
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(900)
    return (await pg.locator("main").inner_text()).strip()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width":1280,"height":860}); pg = await ctx.new_page()
        # Build one shared state from the vanilla seed (the vanilla app creates it on first load).
        state_json = open(os.path.join(FIX, "invite-state.json"), encoding="utf-8").read()
        results = {}
        for label, base in [("vanilla", "http://localhost:8765"), ("angular", "http://localhost:8791")]:
            pg2 = await ctx.new_page()
            r = {}
            r["pending"] = await open_with(pg2, base, state_json, "invite/INV-001")
            r["missing"] = await open_with(pg2, base, state_json, "invite/INV-999")
            r["accepted"] = await open_with(pg2, base, state_json, "invite/INV-002")
            await pg2.goto(base + "/#/public/invite/INV-001", wait_until="networkidle"); await pg2.wait_for_timeout(700)
            await pg2.wait_for_selector("input[name='name']")
            await pg2.fill("input[name='name']", "Layla Hassan")
            await pg2.locator("form[data-form='accept-invite'] button[type=submit]").click(); await pg2.wait_for_timeout(700)
            r["after accept url"] = pg2.url.split("#")[-1]
            r["toast"] = (await pg2.evaluate("document.querySelector('.toast')?.textContent || ''")).strip()
            results[label] = r
            await pg2.close()
        ok = True
        for k in results["vanilla"]:
            same = results["vanilla"][k] == results["angular"][k]; ok &= same
            print(("same " if same else "DIFF ")+k, "" if same else f"\n   vanilla: {results['vanilla'][k]}\n   angular: {results['angular'][k]}")
        print("INVITATION PAGE IDENTICAL" if ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
