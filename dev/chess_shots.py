"""UI smoke + screenshots for chess: python3 dev/chess_shots.py"""
import asyncio, pathlib
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
url = (here / 'harness.html').as_uri() + '?game=chess'
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 760}, device_scale_factor=2)
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(url); await pg.wait_for_timeout(600)
        await pg.screenshot(path=str(here / 'shots/chess-menu.png'))
        await pg.click('button[data-a="set:level:easy"]'); await pg.click('button[data-a="start"]'); await pg.wait_for_timeout(500)
        D = 'window.__instance._dev'
        async def tap(sq):
            x, y = await pg.evaluate(f'{D}.sqCenter("{sq}")'); await pg.mouse.click(x, y)
        await tap('e2'); await pg.wait_for_timeout(150); await pg.screenshot(path=str(here / 'shots/chess-select.png'))
        await tap('e4'); await pg.wait_for_timeout(2000)
        # drag move
        x, y = await pg.evaluate(f'{D}.sqCenter("g1")'); x2, y2 = await pg.evaluate(f'{D}.sqCenter("f3")')
        await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x2, y2, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(2000)
        for i in range(8):
            if await pg.evaluate(f'{D}.myTurn()'):
                mv = await pg.evaluate(f'(()=>{{const l={D}.legal();const c=l.filter(m=>m[1]&&true);return c[(Math.random()*c.length)|0]}})()')
                await pg.evaluate(f'{D}.move("{mv[0]}","{mv[1]}","{mv[2]}")')
            await pg.wait_for_timeout(1300)
        print('fen', await pg.evaluate(f'{D}.fen()'))
        await pg.screenshot(path=str(here / 'shots/chess-mid.png'))
        await pg.evaluate(f'{D}.load("8/P6k/8/8/8/8/8/K7 w - - 0 1")'); await tap('a7'); await tap('a8'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(here / 'shots/chess-promo.png'))
        await pg.click('.ch-promo button[data-p="q"]'); await pg.wait_for_timeout(500)
        print('after promo', await pg.evaluate(f'{D}.fen()'))
        await pg.evaluate(f'{D}.load("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1")'); await tap('a1'); await tap('a8'); await pg.wait_for_timeout(2200)
        await pg.screenshot(path=str(here / 'shots/chess-end.png')); print('result', await pg.evaluate(f'{D}.result()'))
        await pg.set_viewport_size({'width': 1280, 'height': 800}); await pg.click('button[data-a="review"]'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=str(here / 'shots/chess-desktop.png'))
        print('errors', errs[:6]); await b.close()
asyncio.run(main())
