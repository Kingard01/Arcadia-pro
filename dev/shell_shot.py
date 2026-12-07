import asyncio, pathlib, sys
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).resolve().parent
url = (here.parent / 'dist' / 'index.html').as_uri()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        for vp, tag, mob in [({'width':390,'height':800},'mob',True),({'width':1280,'height':800},'desk',False)]:
            ctx = await b.new_context(viewport=vp, has_touch=mob, is_mobile=mob, device_scale_factor=2 if mob else 1)
            pg = await ctx.new_page(); errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
            await pg.goto(url); await pg.wait_for_timeout(600)
            await pg.screenshot(path=str(here/'shots'/f'shell-{tag}-0welcome.png'))
            await pg.click('text=I\'m 18 or older'); await pg.wait_for_timeout(1500)
            await pg.screenshot(path=str(here/'shots'/f'shell-{tag}-1adult.png'))
            for v in ['chars','shop','quests','me']:
                await pg.click(f'nav [data-v={v}]'); await pg.wait_for_timeout(500)
                await pg.screenshot(path=str(here/'shots'/f'shell-{tag}-{v}.png'))
            await pg.click('nav [data-v=play]'); await pg.wait_for_timeout(300)
            await pg.click('.zone[data-z=kids]'); await pg.wait_for_timeout(500)
            await pg.screenshot(path=str(here/'shots'/f'shell-{tag}-kids.png'))
            print(tag, 'errors:', errs[:8])
        await b.close()
asyncio.run(main())
