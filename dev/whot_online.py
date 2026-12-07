"""Two players + spectator play Whot! online (seeded deal, private hands): python3 dev/whot_online.py"""
import asyncio, sys
from online_common import run
ok = asyncio.run(run('whot', 'button[data-set="mode"][data-v="online"]', 'button[data-act="start"]', ['key', 'ply', 'game', 'round', 'over'], max_moves=500))
sys.exit(0 if ok else 1)
