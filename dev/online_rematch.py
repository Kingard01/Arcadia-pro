import asyncio, pathlib
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
G = {'draughts': ('button[data-a="set:mode:online"]','button[data-a="start"]'), 'whot': ('button[data-set="mode"][data-v="online"]','button[data-act="start"]'), 'ludo': ('button[data-set="mode"][data-v="online"]','button[data-act="start"]')}
async def one(p, g):
    b = await p.chromium.launch(args=['--no-sandbox']); ctx = await b.new_context(viewport={'width':390,'height':800}); errs=[]
    A = await ctx.new_page(); B = await ctx.new_page()
    for pg in (A,B):
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto((here/'harness_net.html').as_uri()+'?game='+g); await pg.wait_for_timeout(400)
        await pg.click(G[g][0]); await pg.wait_for_timeout(100)
        if g == 'ludo': await pg.click('button[data-set="players"][data-v="2"]')
        await pg.click(G[g][1])
        if pg is A:
            await A.wait_for_selector('.an-code-tile'); code = (await A.text_content('.an-code-tile')).strip()
        else:
            await B.click('[data-t="join"]'); await B.fill('#an-code', code); await B.click('[data-join]')
    await A.wait_for_timeout(3500)
    await A.evaluate('window.__instance._dev.finish(0)'); await A.wait_for_timeout(2500)
    btn = await A.evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>/Rematch/.test(x.textContent));if(b){b.click();return b.outerHTML.slice(0,80)}return null})()")
    await A.wait_for_timeout(2000)
    print(g, 'btn', btn, 'games', [ (await pg.evaluate('window.__instance._dev.net()'))['game'] for pg in (A,B)], errs[:3])
    await b.close()
async def main():
    async with async_playwright() as p:
        for g in G: await one(p, g)
asyncio.run(main())
