"""Launch every registered game inside the bundled app, play briefly, exit via the shell,
and report JS errors and leaked animation loops. Usage: python3 dev/integration.py"""
import asyncio, pathlib
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
url = (here.parent / 'dist' / 'index.html').as_uri()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True, device_scale_factor=2)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        pg.on('console', lambda m: errs.append(f'console: {m.text}') if m.type == 'error' else None)
        await pg.goto(url); await pg.wait_for_timeout(500)
        await pg.click("text=I'm 18 or older"); await pg.wait_for_timeout(400)
        ids = await pg.evaluate('ArcadeGames.list.map(g => g.id + ":" + g.zone)')
        print('registered:', len(ids), ids)
        await pg.evaluate('''() => { window.__raf = 0; const o = window.requestAnimationFrame.bind(window);
            window.requestAnimationFrame = f => { window.__raf++; return o(f); }; }''')
        fails = 0
        for entry in ids:
            gid = entry.split(':')[0]; errs.clear()
            await pg.evaluate(f'ArcadiaShell.launch("{gid}", false)')
            await pg.wait_for_timeout(700)
            for i in range(14):
                await pg.mouse.click(195, 300 + (i * 37) % 300)
                await pg.keyboard.press(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'][i % 4])
                await pg.wait_for_timeout(90)
            await pg.screenshot(path=str(here / 'shots' / f'int-{gid}.png'))
            await pg.evaluate("document.querySelectorAll('.aw-scrim,.an-wrap').forEach(e => e.remove())")
            await pg.click('#stage .x'); await pg.wait_for_timeout(400)
            before = await pg.evaluate('window.__raf'); await pg.wait_for_timeout(700); after = await pg.evaluate('window.__raf')
            leak = after - before
            root = await pg.evaluate('document.querySelector("#stage .root").children.length')
            ok = not errs and leak == 0 and root == 0
            fails += not ok
            print(f'{"PASS" if ok else "FAIL"} {gid:16} errors={len(errs)} raf_after_exit={leak} root={root}', errs[:3])
        st = await pg.evaluate('JSON.stringify({coins: ArcadiaShell.state().coins, rounds: ArcadiaShell.state().stats.rounds})')
        print('state after run:', st)
        await pg.screenshot(path=str(here / 'shots' / 'int-hub-after.png'))
        print('TOTAL FAILS:', fails)
        await b.close()
asyncio.run(main())
