#!/usr/bin/env python3
"""Bundle ARCADIA into a single self-contained HTML file: dist/index.html
Usage: python3 build.py [--config config.json]
"""
import json, pathlib, sys, re

ROOT = pathlib.Path(__file__).resolve().parent
ORDER = ['number-galaxy', 'spell-sprout', 'code-critter', 'planet-explorer',
         'neon-dash', 'merge-mania', 'sky-stack', 'ayo', 'draughts', 'whot', 'ludo', 'arb-escape', 'tycoon-tower']

def main():
    cfg = {"network": "arbitrumSepolia", "contracts": {"characters": "", "shop": "", "rewards": ""}, "airdropApi": ""}
    if '--config' in sys.argv:
        cfg.update(json.loads(pathlib.Path(sys.argv[sys.argv.index('--config') + 1]).read_text()))
    abi_path = ROOT / 'contracts' / 'abi' / 'frontend-abi.json'
    abi = json.loads(abi_path.read_text()) if abi_path.exists() else {}
    files = [ROOT / 'games' / f'{g}.js' for g in ORDER]
    files += sorted(p for p in (ROOT / 'games').glob('*.js') if p.stem not in ORDER)
    games_js = []
    for f in files:
        if f.exists():
            src = f.read_text()
            games_js.append(f'/* ── {f.name} ── */\ntry {{\n{src}\n}} catch (e) {{ console.error("game {f.stem} failed to load", e); }}')
    css = (ROOT / 'shell' / 'shell.css').read_text() + ((ROOT / 'shell' / 'wager.css').read_text() if (ROOT / 'shell' / 'wager.css').exists() else '')
    shell = (ROOT / 'shell' / 'shell.js').read_text() + '\n' + ((ROOT / 'shell' / 'net.js').read_text() if (ROOT / 'shell' / 'net.js').exists() else '') + '\n' + ((ROOT / 'shell' / 'wager.js').read_text() if (ROOT / 'shell' / 'wager.js').exists() else '')
    safe = lambda s: s.replace('</script', '<\\/script')
    html = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#07051a"><meta name="color-scheme" content="dark">
<title>ARCADIA · Onchain Game Suite on Arbitrum</title>
<style>{css}</style></head><body>
<script>
window.ARCADIA_CONFIG = {json.dumps(cfg)};
window.ARCADIA_ABI = {json.dumps(abi)};
window.ArcadeGames = {{ list: [], register(g) {{ if (!this.list.find(x => x.id === g.id)) this.list.push(g); }} }};
</script>
<script>
{safe(chr(10).join(games_js))}
</script>
<script>
{safe(shell)}
</script>
</body></html>'''
    out = ROOT / 'dist'; out.mkdir(exist_ok=True)
    (out / 'index.html').write_text(html)
    print(f'built dist/index.html  {len(html)/1024:.0f} KB  games={len(games_js)}')

main()
