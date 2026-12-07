"""Two players + spectator play X/O Neon online (local transport), Ultimate variant: python3 dev/xo_online.py [classic]"""
import asyncio, pathlib, random, sys
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
url = (here / 'harness_net.html').as_uri() + '?game=tic-tac-toe'
D = 'window.__instance._dev'
ult = 'false' if len(sys.argv) > 1 and sys.argv[1] == 'classic' else 'true'
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 760})
        pages = []
        for i in range(3):
            pg = await ctx.new_page(); pages.append(pg)
            pg.on('pageerror', lambda e, i=i: errs.append(f'{i} pageerror: {e}'))
            pg.on('console', lambda m, i=i: errs.append(f'{i} console: {m.text}') if m.type == 'error' else None)
            await pg.goto(url); await pg.wait_for_timeout(500)
        A, B, C = pages
        await A.click('button[data-a="set:mode:online"]'); await A.click(f'button[data-a="set:ult:{ult}"]'); await A.click('button[data-a="start"]')
        await A.wait_for_selector('[data-copy]', timeout=5000); await A.wait_for_timeout(500)
        codes = await A.evaluate("(()=>document.querySelector('.an-card').innerText.match(/\\b[A-Z0-9]{5}\\b/g))()")
        code = await A.evaluate("document.querySelector('.an-code') ? document.querySelector('.an-code').textContent : ''") or codes[-1]
        print('code', code)
        await B.click('button[data-a="set:mode:online"]'); await B.click('button[data-a="start"]')
        await B.click('[data-t="join"]'); await B.fill('#an-code', code); await B.click('[data-join]'); await B.wait_for_timeout(2000)
        watched = False; shot = False
        for it in range(1500):
            s = await A.evaluate(f'{D}.state()')
            if s['seriesOver']: break
            for pg in (A, B):
                if await pg.evaluate(f'{D}.myTurn()'):
                    if random.random() < 0.7:  # real taps most of the time
                        ms = await pg.evaluate(f'{D}.moves()'); m = random.choice(ms)
                        x, y = await pg.evaluate(f'{D}.cellCenter({m})'); await pg.mouse.click(x, y)
                    else: await pg.evaluate(f'(()=>{{const l={D}.moves();{D}.play(l[(Math.random()*l.length)|0])}})()')
            if not watched and s['games'] >= 1:
                watched = True
                await C.click('button[data-a="set:mode:online"]'); await C.click('button[data-a="start"]')
                await C.click('[data-t="join"]'); await C.fill('#an-code', code); await C.click('[data-watch]'); await C.wait_for_timeout(1500)
            if watched and not shot and s['c'].count('0') < (60 if ult == 'true' else 6):
                shot = True; await A.wait_for_timeout(400)
                for i, pg in enumerate(pages): await pg.screenshot(path=str(here / f'shots/xo-online-{i}.png'))
            await A.wait_for_timeout(60)
        await A.wait_for_timeout(2500)
        sts = [await pg.evaluate(f'{D}.state()') for pg in pages]
        for s in sts: print({k: s[k] for k in ('score', 'games', 'seriesOver', 'win')})
        await B.screenshot(path=str(here / 'shots/xo-online-over.png'))
        await A.click('button[data-a="again"]'); await A.wait_for_timeout(1200)
        print('after rematch', [(await pg.evaluate(f'{D}.state()'))['score'] for pg in pages])
        await B.evaluate('window.__instance.destroy()'); await A.wait_for_timeout(1000)
        print('A after B left:', (await A.evaluate("document.querySelector('.xo-panel').innerText"))[:50].replace('\n', ' | '))
        print('errors', errs[:8]); await b.close()
asyncio.run(main())
