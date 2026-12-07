"""Staked online match: host + guest + spectator + market watcher, against mock RTDB (node dev/mock_rtdb.js 8787).
Build first: python3 build.py --config <config with firebaseDb=http://localhost:8787>"""
import asyncio, pathlib
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
import os
url = os.environ.get('WAGER_URL') or (here.parent / 'dist' / 'index.html').as_uri()
S = here / 'shots'
MOB, DESK = {'width': 390, 'height': 844}, {'width': 1440, 'height': 900}
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        async def page(vp, tag):
            ctx = await b.new_context(viewport=vp)
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(f'{tag} pageerror: {e}'))
            pg.on('console', lambda m: errs.append(f'{tag}: {m.text}') if m.type == 'error' else None)
            await pg.goto(url); await pg.wait_for_timeout(500)
            await pg.click("text=I'm 18 or older"); await pg.wait_for_timeout(300)
            return pg
        A = await page(MOB, 'A'); B = await page(DESK, 'B'); C = await page(MOB, 'C'); D = await page(DESK, 'D'); E = await page(MOB, 'E')
        for pg, t in ((D, 'desk'), (E, 'mob')):
            await pg.click('nav [data-v=market]'); await pg.wait_for_timeout(400)
            await pg.screenshot(path=str(S / f'wager-market-empty-{t}.png'))
        print("step connect", flush=True); code = 'WT' + str(__import__('random').randint(100, 999))
        await A.evaluate("c => ArcadiaNet.connect(c,'ayo',{name:'Adaeze'},'host').then(r => window.R = r)", code)
        await B.evaluate("c => ArcadiaNet.connect(c,'ayo',{name:'Tunde'},'join').then(r => window.R = r)", code)
        await A.wait_for_timeout(800)
        await C.evaluate("c => ArcadiaNet.connect(c,'ayo',{name:'Kemi'},'watch').then(r => window.R = r)", code)
        print("step online", flush=True)
        for pg in (A, B): await pg.evaluate("() => { window.M = undefined; ArcadiaWager.online({room: R, game: 'ayo', title: 'Ayo'}).then(m => window.M = m); }")
        await A.wait_for_selector('.aw-chips'); await A.screenshot(path=str(S / 'wager-stake-host-mob.png'))
        await B.wait_for_timeout(300); await B.screenshot(path=str(S / 'wager-stake-guest-wait-desk.png'))
        await A.click('.aw-chips [data-s="10"]'); await A.click('[data-go]')
        await B.wait_for_selector('[data-yes]'); await B.screenshot(path=str(S / 'wager-offer-desk.png'))
        await A.screenshot(path=str(S / 'wager-host-waiting-mob.png'))
        await B.click('[data-yes]')
        await A.wait_for_timeout(250); await A.screenshot(path=str(S / 'wager-locking-mob.png'))
        await A.wait_for_function('window.M !== undefined', timeout=10000); await B.wait_for_function('window.M !== undefined', timeout=10000)
        print('A match', await A.evaluate('JSON.stringify(M)')); print('B match', await B.evaluate('JSON.stringify(M)'))
        await C.wait_for_selector('.aw-spec', timeout=5000)
        await C.click('.aw-spec-bar'); await C.wait_for_timeout(200)
        await C.click('[data-side="1"]'); await C.click('.aw-spec [data-a="25"]'); await C.click('[data-bet]'); await C.wait_for_timeout(400)
        await C.click('[data-side="0"]'); await C.click('.aw-spec [data-a="10"]'); await C.click('[data-bet]'); await C.wait_for_timeout(800)
        await C.screenshot(path=str(S / 'wager-spectator-mob.png'))
        await A.wait_for_timeout(1500); await A.screenshot(path=str(S / 'wager-chip-mob.png'))
        await D.wait_for_timeout(800); await D.screenshot(path=str(S / 'wager-market-live-desk.png'))
        await E.screenshot(path=str(S / 'wager-market-live-mob.png'))
        print('market', await D.evaluate("document.querySelector('.aw-mrow') && document.querySelector('.aw-mrow').innerText.replace(/\\n/g,' | ')"))
        # settle: Tunde (seat 1) wins
        for pg in (A, B): await pg.evaluate("() => { window.P = 0; ArcadiaWager.settle(M, 1).then(() => window.P = 1); }")
        await A.wait_for_timeout(1600)
        await A.screenshot(path=str(S / 'wager-payout-loser-mob.png')); await B.screenshot(path=str(S / 'wager-payout-winner-desk.png'))
        await C.wait_for_selector('.aw-paycard', timeout=5000); await C.wait_for_timeout(1500); await C.screenshot(path=str(S / 'wager-payout-spec-mob.png'))
        print('B payout', (await B.inner_text('.aw-paycard')).replace('\n', ' | '))
        print('C payout', (await C.inner_text('.aw-paycard')).replace('\n', ' | '))
        bal0 = await B.evaluate('ArcadiaWager._state().BAL'); await B.click('[data-claim]'); bal1 = await B.evaluate('ArcadiaWager._state().BAL')
        print('B bal', bal0, '->', bal1)
        await C.click('[data-x]'); await A.click('[data-x]')
        await C.evaluate("R.close()"); await C.click('nav [data-v=market]'); await C.click('[data-tab=mine]'); await C.wait_for_timeout(300)
        await C.screenshot(path=str(S / 'wager-mybets-mob.png'))
        await D.wait_for_timeout(500); await D.screenshot(path=str(S / 'wager-market-settled-desk.png'))
        # same-device pass & play
        for pg, t in ((E, 'mob'), (D, 'desk')):
            await pg.evaluate("() => { window.L = undefined; ArcadiaWager.open({game:'draughts', players:['Ife','Sola']}).then(m => window.L = m); }")
            await pg.wait_for_selector('[data-go]'); await pg.click('[data-go]'); await pg.wait_for_timeout(3500)
            await pg.screenshot(path=str(S / f'wager-local-window-{t}.png'))
            await pg.click('[data-go]'); await pg.wait_for_function('window.L !== undefined')
            await pg.evaluate("() => { ArcadiaWager.settle(L.id, 0); }"); await pg.wait_for_timeout(1600)
            await pg.screenshot(path=str(S / f'wager-local-payout-{t}.png'))
            print('local', t, (await pg.inner_text('.aw-paycard')).replace('\n', ' | ')[:200])
            await pg.click('[data-claim]')
        # kids: hidden
        await E.evaluate("ArcadiaShell.state().kidMode = true; ArcadiaShell.render()")
        print('market btn in kids:', await E.evaluate("getComputedStyle(document.querySelector('nav [data-v=market]')).display"), 'online()->', await E.evaluate("ArcadiaWager.open({game:'ayo'})"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
