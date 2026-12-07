"""Two players + spectator play Ayo online (local transport): python3 dev/ayo_online.py"""
import asyncio, pathlib, random
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
url = (here / 'harness_fb.html').as_uri() + '?game=ayo'
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctxs = [await b.new_context(viewport={'width': 390, 'height': 760}) for _ in range(3)]
        pages = []
        for i in range(3):
            pg = await ctxs[i].new_page(); pages.append(pg)
            pg.on('pageerror', lambda e, i=i: errs.append(f'{i} pageerror: {e}'))
            pg.on('console', lambda m, i=i: errs.append(f'{i} console: {m.text}') if m.type == 'error' else None)
            await pg.goto(url); await pg.wait_for_timeout(500)
        A, B, C = pages
        await A.click('button[data-a="set:mode:online"]'); await A.click('button[data-a="start"]')
        await A.wait_for_selector('[data-copy]', timeout=5000)
        code = await A.evaluate("(()=>{const t=document.querySelector('.an-card').innerText.match(/\\b[A-Z0-9]{5}\\b/g);return t})()")
        print('codes seen', code)
        await A.wait_for_timeout(800); await A.screenshot(path=str(here/"shots"/"online-host.png"))
        code = await A.evaluate("document.querySelector('.an-code') ? document.querySelector('.an-code').textContent : ''") or code[-1]
        print('code', code)
        await B.click('button[data-a="set:mode:online"]'); await B.click('button[data-a="start"]')
        await B.click('[data-t="join"]'); await B.fill('#an-code', code); await B.click('[data-join]')
        await B.wait_for_timeout(2500)
        await C.click('button[data-a="set:mode:online"]'); await C.click('button[data-a="start"]')
        await C.click('[data-t="join"]'); await C.fill('#an-code', code); await C.click('[data-watch]')
        await C.wait_for_timeout(2500)
        await A.screenshot(path=str(here/'shots'/'online-A.png')); await B.screenshot(path=str(here/'shots'/'online-B.png'))
        moves = 0
        for it in range(3000):
            done = 0
            for pg in (A, B):
                if await pg.evaluate("!!document.querySelector('button[data-a=\"again\"]')"): done += 1; continue
                t = await pg.evaluate("document.querySelector('.ayo-pill').textContent")
                if 'Your move' in t: await pg.keyboard.press(str(random.randint(1, 6))); moves += 1
                if moves == 10 and it % 50 == 0: await C.screenshot(path=str(here/'shots'/'online-C.png'))
            if done == 2: break
            for pg in pages: await pg.mouse.click(195, 380)
            await A.wait_for_timeout(40)
        await A.wait_for_timeout(2500)
        txt = []
        for pg in pages:
            txt.append(await pg.evaluate("document.querySelector('.ayo-panel') ? document.querySelector('.ayo-panel').innerText.replace(/\\n/g,' | ') : document.querySelector('.ayo-pill').textContent"))
        for i, t in enumerate(txt): print(i, t[:220])
        for i, pg in enumerate(pages): await pg.screenshot(path=str(here/'shots'/f'online-over-{i}.png'))
        # rematch
        await A.click('button[data-a="again"]'); await A.wait_for_timeout(1500)
        print('after rematch', [await pg.evaluate("document.querySelector('.ayo-pill').textContent") for pg in pages])
        await B.evaluate('window.__instance.destroy()'); await A.wait_for_timeout(1000)
        print('A after B left:', (await A.evaluate("document.querySelector('.ayo-panel').innerText"))[:80].replace('\n',' | '))
        print('moves', moves, 'errors', errs[:8])
        await b.close()
asyncio.run(main())
