"""Headless play-through of Ayo: python3 dev/ayo_play.py  (screenshots in dev/shots/ayo-*)"""
import asyncio, pathlib, random, sys
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
shots = here / 'shots'; shots.mkdir(exist_ok=True)
url = (here / 'harness.html').as_uri() + '?game=ayo'

async def run(vp, tag, mobile, diff):
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await b.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        pg.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
        await pg.goto(url); await pg.wait_for_timeout(600)
        await pg.click(f'button[data-a="set:diff:{diff}"]')
        await pg.screenshot(path=str(shots / f'ayo-{tag}-menu.png'))
        await pg.click('button[data-a="rules"]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(shots / f'ayo-{tag}-rules.png'))
        await pg.click('button[data-a="back"]'); await pg.wait_for_timeout(200)
        await pg.click('button[data-a="start"]'); await pg.wait_for_timeout(1800)
        await pg.screenshot(path=str(shots / f'ayo-{tag}-start.png'))
        pill = lambda: pg.evaluate("document.querySelector('.ayo-pill').textContent")
        moves = 0; shot_mid = False
        for i in range(1500):
            if await pg.evaluate("!!document.querySelector('button[data-a=\"again\"]')"): break
            t = await pill()
            if 'Your turn' in t:
                await pg.keyboard.press(str(random.randint(1, 6))); moves += 1
                if moves == 6 and not shot_mid:
                    await pg.wait_for_timeout(150); await pg.screenshot(path=str(shots / f'ayo-{tag}-sowing.png'))
                    await pg.wait_for_timeout(2500); await pg.screenshot(path=str(shots / f'ayo-{tag}-mid.png')); shot_mid = True
            else:
                await pg.mouse.click(vp['width'] / 2, vp['height'] * 0.5)  # speeds up sowing
            await pg.wait_for_timeout(60)
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(shots / f'ayo-{tag}-over.png'))
        ev = await pg.evaluate('window.__events')
        over = await pg.evaluate("document.querySelector('.ayo-panel') ? document.querySelector('.ayo-panel').innerText : ''")
        # pause / resume via Escape in a new game
        await pg.click('button[data-a="again"]'); await pg.wait_for_timeout(1500)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(shots / f'ayo-{tag}-pause.png'))
        paused_txt = await pg.evaluate("document.querySelector('.ayo-panel').innerText")
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        vis = await pg.evaluate("document.querySelector('.ayo-ov').style.display")
        await pg.evaluate('window.__instance.destroy()')
        await b.close()
    scores = [e for e in ev if e[0] == 'score']
    print(f'== {tag}/{diff}: moves={moves} errors={len(errors)} score_calls={len(scores)} events={[e for e in ev if e[0] in ("score","reward")]}')
    print('   over panel:', over.replace('\n', ' | ')[:300])
    print('   pause panel ok:', 'Resume' in paused_txt, ' overlay after Esc:', vis)
    for e in errors[:10]: print('  ', e)
    return not errors and len(scores) == 1 and 'Resume' in paused_txt and vis == 'none'

async def main():
    ok = True
    ok &= await run({'width': 1280, 'height': 800}, 'desk', False, sys.argv[1] if len(sys.argv) > 1 else 'easy')
    ok &= await run({'width': 390, 'height': 760}, 'mob', True, 'medium')
    print('RESULT:', 'PASS' if ok else 'FAIL')
asyncio.run(main())
