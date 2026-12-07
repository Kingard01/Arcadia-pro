"""Screenshots for the board games with ArcadiaArt + ArcadiaWager stubs.
Usage: python3 dev/board_shots.py <game-id> [cpu|pvp] [nostubs]
Writes dev/shots/<id>-<mode>-<vp>-{menu,mid,end}.png for 390x844 and 1440x900; prints console errors.
"""
import sys, pathlib, asyncio
from playwright.async_api import async_playwright

gid = sys.argv[1]
mode = sys.argv[2] if len(sys.argv) > 2 else 'cpu'
stubs = not (len(sys.argv) > 3 and sys.argv[3] == 'nostubs')
here = pathlib.Path(__file__).resolve().parent
url = (here / 'harness.html').as_uri() + f'?game={gid}'
shots = here / 'shots'; shots.mkdir(exist_ok=True)

STUBS = r"""
(() => {
  const COLS = ['#ff7a1a','#4dabf7','#f783ac','#69db7c','#ffd43b','#b197fc','#20c997','#ff6b6b'];
  const svg = (id, o = {}) => {
    const size = o.size || 128, pose = o.pose || 'idle', c = COLS[(+id || 0) % COLS.length];
    const mouth = pose === 'sad' ? 'M44 86 Q64 74 84 86' : pose === 'idle' ? 'M46 80 Q64 90 82 80' : 'M42 76 Q64 100 86 76';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">${o.bg ? `<rect width="128" height="128" rx="24" fill="#222"/>` : ''}<defs><radialGradient id="g${id}" cx="40%" cy="35%"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><circle cx="64" cy="66" r="50" fill="${c}"/><circle cx="64" cy="66" r="50" fill="url(#g${id})"/><path d="M24 40 L36 10 L52 30Z M104 40 L92 10 L76 30Z" fill="${c}"/><circle cx="48" cy="58" r="7" fill="#222"/><circle cx="80" cy="58" r="7" fill="#222"/><circle cx="50" cy="56" r="2" fill="#fff"/><circle cx="82" cy="56" r="2" fill="#fff"/><path d="${mouth}" stroke="#222" stroke-width="5" fill="none" stroke-linecap="round"/>${pose === 'win' ? '<path d="M40 14 L52 26 L64 10 L76 26 L88 14 L84 34 L44 34Z" fill="#ffd43b" stroke="#a87000" stroke-width="2"/>' : ''}</svg>`;
  };
  const cache = {};
  window.ArcadiaArt = { ids: [1,2,3,4,5,6,7,8], svg, image(id, size) { const k = id + ':' + size; if (!cache[k]) { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(id, { size })); cache[k] = im; } return cache[k]; } };
  window.__wagerLog = [];
  window.ArcadiaWager = {
    open(o) { window.__wagerLog.push(['open', o]); return new Promise((r) => setTimeout(() => r({ id: 'm1', stake: 5, token: 'ARB', pool: { a: 12, b: 7 } }), 300)); },
    chip(el) { window.__wagerLog.push(['chip']); const s = document.createElement('span'); s.textContent = 'Pool 19 ARB'; s.style.cssText = 'background:#123;padding:2px 8px;border-radius:9px;font:600 11px system-ui;color:#9fd4ff'; el.appendChild(s); },
    settle(id, w) { window.__wagerLog.push(['settle', id, w]); return new Promise((r) => setTimeout(r, 200)); },
  };
})();
"""

START = r"""() => {
  const btns = [...document.querySelectorAll('#root button')].filter(b => b.offsetParent);
  const want = %s;
  if (want) { const m = btns.find(b => /Play a friend|2 Players|Pass ?& ?Play/i.test(b.textContent)); if (m) m.click(); }
  return true;
}"""
GO = r"""() => {
  const btns = [...document.querySelectorAll('#root button')].filter(b => b.offsetParent);
  const s = btns.find(b => /Tap to start|Deal cards|^\s*Play|Start/i.test(b.textContent));
  if (s) { s.click(); return s.textContent; } return 'no start';
}"""

async def run(vp, tag, mobile):
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1)
        if stubs: await ctx.add_init_script(STUBS)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        pg.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
        await pg.goto(url); await pg.wait_for_timeout(700)
        await pg.evaluate(START % ('true' if mode == 'pvp' else 'false')); await pg.wait_for_timeout(300)
        pre = f'{gid}-{mode}-{tag}'
        await pg.screenshot(path=str(shots / f'{pre}-menu.png'))
        print(tag, 'start:', await pg.evaluate(GO))
        await pg.wait_for_timeout(1500)
        w, h = vp['width'], vp['height']
        for i in range(24):
            await pg.mouse.click(w * (0.15 + 0.7 * ((i * 37) % 10) / 10), h * (0.25 + 0.55 * ((i * 53) % 10) / 10))
            if i % 3 == 0: await pg.keyboard.press(['ArrowLeft', 'ArrowRight', 'Enter', 'Space'][i % 4])
            await pg.wait_for_timeout(260)
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path=str(shots / f'{pre}-mid.png'))
        await pg.evaluate('() => window.__instance && window.__instance._dev && window.__instance._dev.finish(0)')
        await pg.wait_for_timeout(4200)
        await pg.screenshot(path=str(shots / f'{pre}-end.png'))
        log = await pg.evaluate('window.__wagerLog || []')
        ev = await pg.evaluate('window.__events.slice(-6)')
        leak = await pg.evaluate('''() => new Promise(res => { window.__instance.destroy(); let n = 0; const o = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { n++; return o(f); }; setTimeout(() => res(n ? 'RAF leak ' + n : 'ok'), 500); })''')
        await b.close()
    print(f'== {tag}: errors={len(errors)} destroy={leak} wager={log} events={ev}')
    for e in errors[:10]: print('   ', e)
    return not errors and leak == 'ok'

async def main():
    ok = True
    for vp, tag, mob in [({'width': 390, 'height': 844}, 'mob', True), ({'width': 1440, 'height': 900}, 'desk', False)]:
        ok = (await run(vp, tag, mob)) and ok
    print('RESULT:', 'PASS' if ok else 'FAIL')

asyncio.run(main())
