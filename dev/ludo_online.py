"""Ludo online: 2 players + spectator, then 3 players (seats option) + spectator: python3 dev/ludo_online.py"""
import asyncio, sys
from online_common import run
cmp = ['key', 'ply', 'game', 'over']
ok = asyncio.run(run('ludo', 'button[data-set="mode"][data-v="online"]', 'button[data-act="start"]', cmp, max_moves=700, seats=2))
ok3 = asyncio.run(run('ludo', 'button[data-set="mode"][data-v="online"]', 'button[data-act="start"]', cmp, max_moves=120, players=3, seats=3))
print('RESULT 2p', ok, '3p', ok3)
sys.exit(0 if ok and ok3 else 1)
