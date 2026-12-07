"""Shared driver for board-game online tests (local transport via harness_net.html).
Each game exposes instance._dev.net() -> {seat, game, phase, ply, key fields...} and _dev.playRandom()."""
import asyncio, pathlib, json
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
WAGER_STUB = """
window.__wlog = [];
window.ArcadiaWager = {
  online: async (o) => { window.__wlog.push(['online', o.game, o.players.join('/'), o.room.seat]); return { id: 'm' + Math.random(), stake: 10, label: '10 ARB' }; },
  settle: async (m, w) => { window.__wlog.push(['settle', m && m.id ? 'match' : m, w]); },
  chip: () => {}, open: async () => null
};
"""
async def run(game, mode_sel, start_sel, compare, max_moves=400, players=2, seats=None, after_join=None):
    errs = []
    tag = game + (str(players) + 'p' if players > 2 else '')
    url = (here / 'harness_net.html').as_uri() + '?game=' + game
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 800})
        await ctx.add_init_script(WAGER_STUB)
        pages = []
        for i in range(players + 1):
            pg = await ctx.new_page(); pages.append(pg)
            pg.on('pageerror', lambda e, i=i: errs.append(f'{i} pageerror: {e}'))
            pg.on('console', lambda m, i=i: errs.append(f'{i} console: {m.text}') if m.type == 'error' else None)
            await pg.goto(url); await pg.wait_for_timeout(500)
        host, *rest = pages
        async def open_lobby(pg):
            await pg.click(mode_sel); await pg.wait_for_timeout(150)
            if seats: await pg.click(f'button[data-set="players"][data-v="{seats}"]'); await pg.wait_for_timeout(100)
            await pg.click(start_sel)
        await open_lobby(host)
        await host.wait_for_selector('.an-code-tile', timeout=5000)
        code = (await host.text_content('.an-code-tile')).strip()
        print('code', code)
        for i, pg in enumerate(rest):
            await open_lobby(pg)
            await pg.click('[data-t="join"]'); await pg.fill('#an-code', code)
            await pg.click('[data-watch]' if i == len(rest) - 1 else '[data-join]')
            await pg.wait_for_timeout(1500)
        await host.wait_for_timeout(2500)
        for i, pg in enumerate(pages): await pg.screenshot(path=str(here / 'shots' / f'{tag}-online-start-{i}.png'))
        moves, stall = 0, 0
        for it in range(6000):
            st = [await pg.evaluate('window.__instance._dev.net()') for pg in pages]
            if all(s['over'] for s in st[:players]): break
            moved = False
            for pg in pages[:players]:
                if await pg.evaluate('window.__instance._dev.playRandom()'): moves += 1; moved = True
            if moves == 12 and moved:
                for i, pg in enumerate(pages): await pg.screenshot(path=str(here / 'shots' / f'{tag}-online-mid-{i}.png'))
            if moves >= max_moves: break
            stall = 0 if moved else stall + 1
            if stall > 400: print('STALL', st); break
            await host.wait_for_timeout(30)
        await host.wait_for_timeout(2500)
        st = [await pg.evaluate('window.__instance._dev.net()') for pg in pages]
        for s in st: print({k: s[k] for k in s if k not in ('b',)})
        agree = all(all(s[k] == st[0][k] for k in compare) for s in st)
        print('moves', moves, 'AGREE' if agree else 'DISAGREE', [ {k: s[k] for k in compare} for s in st] if not agree else '')
        for i, pg in enumerate(pages): await pg.screenshot(path=str(here / 'shots' / f'{tag}-online-end-{i}.png'))
        if st[0]['over']:
            await host.evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>/Rematch/.test(x.textContent));if(b)b.click()})()")
            await host.wait_for_timeout(2000)
            print('after rematch games', [ (await pg.evaluate('window.__instance._dev.net()'))['game'] for pg in pages])
        await pages[1].evaluate('window.__instance.destroy()'); await host.wait_for_timeout(1200)
        print('host after leave:', (await host.evaluate("document.body.innerText"))[:400].replace('\n', ' | ')[-200:])
        for i, pg in enumerate(pages): print('wager', i, await pg.evaluate('window.__wlog'))
        print('errors', errs[:8])
        await b.close()
        return agree and not errs
