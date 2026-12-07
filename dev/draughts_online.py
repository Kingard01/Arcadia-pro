"""Two players + spectator play Draughts online: python3 dev/draughts_online.py"""
import asyncio, sys
from online_common import run
ok = asyncio.run(run('draughts', 'button[data-a="set:mode:online"]', 'button[data-a="start"]', ['b', 'ply', 'over', 'winner', 'game'], max_moves=300))
sys.exit(0 if ok else 1)
