"""Two players + spectator play Chess online (local transport): python3 dev/chess_online.py"""
import asyncio, pathlib
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
url = (here / 'harness_net.html').as_uri() + '?game=chess'
D = 'window.__instance._dev'
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 760})  # local transport shares localStorage
        pages = []
        for i in range(3):
            pg = await ctx.new_page(); pages.append(pg)
            pg.on('pageerror', lambda e, i=i: errs.append(f'{i} pageerror: {e}'))
            pg.on('console', lambda m, i=i: errs.append(f'{i} console: {m.text}') if m.type == 'error' else None)
            await pg.goto(url); await pg.wait_for_timeout(500)
        A, B, C = pages
        await A.click('button[data-a="set:mode:online"]'); await A.click('button[data-a="set:clock:5"]'); await A.click('button[data-a="start"]')
        await A.wait_for_selector('[data-copy]', timeout=5000); await A.wait_for_timeout(500)
        codes = await A.evaluate("(()=>document.querySelector('.an-card').innerText.match(/\\b[A-Z0-9]{5}\\b/g))()")
        code = await A.evaluate("document.querySelector('.an-code') ? document.querySelector('.an-code').textContent : ''") or codes[-1]
        print('code', code)
        await B.click('button[data-a="set:mode:online"]'); await B.click('button[data-a="start"]')
        await B.click('[data-t="join"]'); await B.fill('#an-code', code); await B.click('[data-join]'); await B.wait_for_timeout(2000)
        moves = 0
        async def play(n):
            nonlocal moves
            for it in range(n * 8):
                if moves >= n: return
                for pg in (A, B):
                    if await pg.evaluate(f'{D}.result()'): return
                    if await pg.evaluate(f'{D}.myTurn()'):
                        await pg.evaluate(f'(()=>{{const l={D}.legal();const c=l.filter(m=>!m[2]||m[2]==="q");const m=c[(Math.random()*c.length)|0];{D}.move(m[0],m[1],m[2])}})()'); moves += 1
                await A.wait_for_timeout(120)
        await play(10)
        await C.click('button[data-a="set:mode:online"]'); await C.click('button[data-a="start"]')
        await C.click('[data-t="join"]'); await C.fill('#an-code', code); await C.click('[data-watch]'); await C.wait_for_timeout(2000)
        await play(24); await A.wait_for_timeout(800)
        fens = [await pg.evaluate(f'{D}.fen()') for pg in pages]
        print('moves', moves, 'fens equal', len(set(fens)) == 1, fens)
        await A.screenshot(path=str(here/'shots/chess-online-A.png')); await B.screenshot(path=str(here/'shots/chess-online-B.png')); await C.screenshot(path=str(here/'shots/chess-online-C.png'))
        if not await A.evaluate(f'{D}.result()'):
            await A.click('.ch-ctl button:nth-child(2)'); await A.wait_for_timeout(2000)  # resign
        print('results', [await pg.evaluate(f'{D}.result()') for pg in pages])
        await B.screenshot(path=str(here/'shots/chess-online-over.png'))
        flipA = await A.evaluate(f'{D}.legal().length'); 
        await A.click('button[data-a="again"]'); await A.wait_for_timeout(1500)
        print('after rematch: A myTurn', await A.evaluate(f'{D}.myTurn()'), 'B myTurn', await B.evaluate(f'{D}.myTurn()'), [await pg.evaluate(f'{D}.fen()') for pg in pages][0][:20])
        await B.evaluate('window.__instance.destroy()'); await A.wait_for_timeout(1200)
        print('A after B left:', (await A.evaluate("document.querySelector('.ch-panel').innerText"))[:60].replace('\n', ' | '))
        print('errors', errs[:8]); await b.close()
asyncio.run(main())
