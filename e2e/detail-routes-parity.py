# Parity for the detail routes the reference allows or refuses by role: a vessel for the manager (allowed for every role),
# and a payment or a service form for roles that the reference refuses (notice with the route name and id). Needs both servers.
import asyncio, os
from playwright.async_api import async_playwright
FIX = os.environ.get("FIXTURE_DIR", "/home/claude/ng")
KEY = "maritime.platform.final.v1"
CASES = [
    ("sarah@authority.example.test", "officer", "payment/INV-001"),
    ("khalid@authority.example.test", "manager", "service/svc-register"),
    ("khalid@authority.example.test", "manager", "vessel/ves-001"),
    ("noor@platform.example.test", "admin", "payment/INV-001"),
    ("noor@platform.example.test", "admin", "service/svc-register"),
]
async def run(pg, base, state, email, role, path):
    await pg.goto(base + "/#/public/landing", wait_until="networkidle"); await pg.wait_for_timeout(800)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, state])
    await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(600)
    await pg.goto(base + "/#/public/login", wait_until="networkidle"); await pg.wait_for_timeout(400)
    await pg.fill("input[name='email']", email); await pg.fill("input[name='password']", "demo-password")
    await pg.locator("form[data-form='signin'] button[type=submit]").click(); await pg.wait_for_timeout(900)
    await pg.goto(f"{base}/#/{role}/{path}", wait_until="networkidle"); await pg.wait_for_timeout(900)
    return (await pg.locator("main").inner_text()).strip()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); state = open(os.path.join(FIX, "seed-state.json"), encoding="utf-8").read(); all_ok = True
        for email, role, path in CASES:
            v = await run(await (await b.new_context()).new_page(), "http://localhost:8765", state, email, role, path)
            a = await run(await (await b.new_context()).new_page(), "http://localhost:8791", state, email, role, path)
            ok = v == a; all_ok &= ok
            first = a.split("\n")[3] if "Page unavailable" in a else a[:70].replace("\n", " | ")
            print(("same " if ok else "DIFF ")+f"{role} {path}", "|", first[:110])
            if not ok:
                print("   vanilla:", v[:200].replace("\n", " | ")); print("   angular:", a[:200].replace("\n", " | "))
        print("ALL DETAIL ROUTE CHECKS IDENTICAL" if all_ok else "DIFFERENCES FOUND")
        await b.close()
asyncio.run(main())
