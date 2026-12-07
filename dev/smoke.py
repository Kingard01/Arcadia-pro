"""Smoke-test a game module in headless Chrome.
Usage: python3 dev/smoke.py <game-id> [zone]
Loads the harness, clicks/taps/presses keys for a few seconds, takes screenshots
(dev/shots/<id>-*.png, desktop + mobile), reports JS errors, then calls destroy()
and checks no animation frames keep running.
"""
import sys, pathlib, asyncio
from playwright.async_api import async_playwright

gid = sys.argv[1]
zone = sys.argv[2] if len(sys.argv) > 2 else ''
here = pathlib.Path(__file__).resolve().parent
url = (here / 'harness.html').as_uri() + f'?game={gid}' + (f'&zone={zone}' if zone else '')
shots = here / 'shots'; shots.mkdir(exist_ok=True)

async def run(viewport, tag, mobile):
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport=viewport, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        pg.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
        await pg.goto(url)
        await pg.wait_for_timeout(800)
        await pg.screenshot(path=str(shots / f'{gid}-{tag}-0start.png'))
        w, h = viewport['width'], viewport['height']
        await pg.mouse.click(w / 2, h / 2)
        await pg.wait_for_timeout(500)
        await pg.mouse.click(w / 2, h * 0.6)
        for i in range(40):
            k = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'][i % 5]
            await pg.keyboard.press(k)
            await pg.mouse.click(w * (0.2 + 0.6 * ((i * 37) % 10) / 10), h * (0.3 + 0.5 * ((i * 53) % 10) / 10))
            await pg.wait_for_timeout(120)
            if i == 15:
                await pg.screenshot(path=str(shots / f'{gid}-{tag}-1play.png'))
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=str(shots / f'{gid}-{tag}-2later.png'))
        events = await pg.evaluate('window.__events.slice(-15)')
        # destroy and check RAF leak
        leak = await pg.evaluate('''() => new Promise(res => {
            if (!window.__instance || !window.__instance.destroy) return res('NO destroy() returned');
            window.__instance.destroy();
            let n = 0; const orig = window.requestAnimationFrame;
            window.requestAnimationFrame = (f) => { n++; return orig(f); };
            setTimeout(() => res(n > 0 ? 'RAF still requested after destroy: ' + n : 'ok'), 600);
        })''')
        root_html = await pg.evaluate('document.getElementById("root").children.length')
        await b.close()
    return errors, events, leak, root_html

async def main():
    ok = True
    for vp, tag, mob in [({'width': 1280, 'height': 800}, 'desk', False), ({'width': 390, 'height': 760}, 'mob', True)]:
        errors, events, leak, kids = await run(vp, tag, mob)
        print(f'== {tag}: errors={len(errors)} destroy={leak} root_children_after_destroy={kids}')
        for e in errors[:10]: print('  ', e)
        print('   last events:', events)
        ok = ok and not errors and leak == 'ok'
    print('SCREENSHOTS in', shots)
    print('RESULT:', 'PASS' if ok else 'FAIL')

asyncio.run(main())
