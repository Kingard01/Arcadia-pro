# ARCADIA v3 sprint: online play + staking (read this first, keep work lean: the user is very credit-sensitive)

Project root: /home/user/workspace/arcadia/arcadia . Build: `python3 build.py --config config.json` -> dist/index.html.
Games are single files in games/*.js registering via `ArcadeGames.register({id, create(root, api)...})`. New game files are
picked up by build.py automatically. Shell: shell/shell.js (+shell.css), shell/net.js (online rooms), shell/wager.js + wager.css (staking, to build).
Playwright in this sandbox: `export PLAYWRIGHT_NODEJS_PATH=/usr/local/bin/node`. Harness for one game: dev/harness.html?game=<id>;
dev/harness_net.html (net.js, local transport) ; dev/harness_fb.html (net.js against mock Firebase: run `node dev/mock_rtdb.js 8787`).
Reference implementation of an online game: games/ayo.js (search for `net`, `netStart`, `netPump`, `online()`), tests dev/ayo_online.py
(3 separate browser contexts, 2 players + spectator) and dev/ayo_online_fb.py. Copy that pattern.

## ArcadiaNet (shell/net.js, DONE)
```js
ArcadiaNet.lobby({ game: ID, title, name, char, code? }) -> Promise<Room|null>   // full lobby UI: create room / join with code / watch
ArcadiaNet.peekInvite(ID) -> bool ; ArcadiaNet.takeInvite(ID) -> {code, game}|null   // invite link ?join=CODE&g=ID
Room: { code, game, seat: 0|1|'spec', seed (uint32, shared), players: [{name,char}, ...], history: [msg...],
        send(type, data), on(type, fn(data, msg)) -> off, close() }   // msg.mine, msg.seat, msg.t ; 'hello','watch','leave' are system
```
Rooms are 2 seats (0 host, 1 guest) + unlimited spectators. Messages are ordered and replayed to late joiners via room.history.
For a game needing >2 players (ludo 3-4 online) extend net.js carefully: allow `seats: n` option in lobby/connect (host chooses), backwards compatible.

## Online mode pattern (every PvP game)
- Menu mode option `['online','🌐 Online']`, only when `window.ArcadiaNet && !api.isKids`. Invite auto-start: on create, if `ArcadiaNet.peekInvite(ID)` -> set online & start.
- Deterministic shared state: who starts = `(room.seed + gameNo) % 2`; any randomness (shuffles, dice) must come from a PRNG seeded by room.seed (+gameNo), or the
  roller sends the rolled value in its message. Each move message includes `{ ply, game: gameNo, ... }`; apply only if ply matches; buffer out-of-order.
- My seat at the bottom; opponent name/char from room.players; spectators see read-only board, replay history on join.
- Disable undo/hints-that-cheat in online. 'rematch' message `{game: n+1}` from either player restarts both. Opponent 'leave' -> "X left" overlay.
- room.close() on menu/exit/destroy.

## Staking (shell/wager.js, being built by wager_market_dev) — games call ONLY these, guard `window.ArcadiaWager`:
```js
// online, both players seated, before the first move of a match (both clients call it; it is a no-op/null if unavailable):
const match = await ArcadiaWager.online({ room, game: ID, title, players: [name0, name1] })   // -> {id, stake, label} | null (skipped)
ArcadiaWager.chip(el)                      // optional live-pool chip
await ArcadiaWager.settle(match, winnerSeat | null)   // null = draw/abandon refund ; resolves when payout screen closed
```
Spectators get the bet UI automatically from the shell (ArcadiaWager listens on the room itself), games do nothing extra.
