"""X/O Neon screenshots vs CPU: python3 dev/xo_shots.py"""
import asyncio, pathlib, random
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
D = 'window.__instance._dev'
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 760}, device_scale_factor=2)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((here / 'harness.html').as_uri() + '?game=tic-tac-toe'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=str(here / 'shots/xo-menu.png'))
        await pg.click('button[data-a="set:diff:easy"]'); await pg.click('button[data-a="start"]'); await pg.wait_for_timeout(400)
        for i in range(12):
            s = await pg.evaluate(f'{D}.state()')
            if s['win']: break
            if await pg.evaluate(f'{D}.myTurn()'):
                ms = await pg.evaluate(f'{D}.moves()'); m = 4 if 4 in ms else random.choice(ms)
                x, y = await pg.evaluate(f'{D}.cellCenter({m})'); await pg.mouse.click(x, y)
            await pg.wait_for_timeout(700)
        await pg.wait_for_timeout(300); await pg.screenshot(path=str(here / 'shots/xo-classic-end.png')); print(await pg.evaluate(f'{D}.state()'))
        await pg.click('.xo-bar button'); await pg.click('button[data-a="menu"]'); await pg.click('button[data-a="set:ult:true"]'); await pg.click('button[data-a="set:diff:hard"]'); await pg.click('button[data-a="start"]'); await pg.wait_for_timeout(300)
        for i in range(14):
            if await pg.evaluate(f'{D}.myTurn()'):
                ms = await pg.evaluate(f'{D}.moves()'); m = random.choice(ms)
                x, y = await pg.evaluate(f'{D}.cellCenter({m})'); await pg.mouse.click(x, y)
            await pg.wait_for_timeout(900)
        await pg.screenshot(path=str(here / 'shots/xo-ultimate.png'))
        await pg.set_viewport_size({'width': 1280, 'height': 800}); await pg.wait_for_timeout(400); await pg.screenshot(path=str(here / 'shots/xo-desktop.png'))
        print('errors', errs); await b.close()
asyncio.run(main())
