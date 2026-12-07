# Shared interfaces (v2 sprint): Wager + Art

Iron Crown has been removed from the suite. Do not reintroduce it.

## 1. Character art: `window.ArcadiaArt` (implemented by the shell, in shell/shell.js)
Games load BEFORE the shell script, so only call these at runtime (inside create()/draw), and always fall back to emoji if missing.

```js
ArcadiaArt.svg(charId, { size = 128, pose = 'idle' | 'happy' | 'sad' | 'win', bg = false }) -> string   // full SVG markup
ArcadiaArt.image(charId, size) -> HTMLImageElement   // cached, ready to drawImage on canvas once .complete
ArcadiaArt.ids -> string[]                           // the character ids from shell CHARACTERS
```
`api.character.id` is the id of the player's selected character. For a second human (PvP) or CPU opponent, games may use any other id from ArcadiaArt.ids.

## 2. Staking + spectator betting: `window.ArcadiaWager` (implemented by the shell)
Optional, only in PvP (2 human players) modes of: ayo, draughts, whot, ludo (ludo: only when exactly 2 humans). Never in kids zone.

```js
// Call when a PvP match is about to start. Shell shows the optional stake modal
// (Skip = no stake, or both players choose the same ARB stake, then an open betting window
// where spectators bet on Player A or B). Resolves null if the players skip staking.
const match = await ArcadiaWager.open({ game: 'ayo', players: ['Player 1', 'Player 2'] });
// match = { id, stake, token: 'ARB', pool: {...} } | null

// While the match runs, the shell may show a small floating "live pool" chip; games must leave
// the top-right 140x40 px corner free OR call ArcadiaWager.chip(rootEl) to mount it themselves.

// When the match ends:
ArcadiaWager.settle(match.id, winnerIndex)   // 0 or 1; null for draw/abandon (full refund)
// Shell shows the payout screen (winner takes both stakes minus fee; bettors on the winner
// split the whole betting pool pro rata minus fee; if nobody bet on the winner, bets refund).
// Returns a Promise that resolves when the player closes the payout screen.

// If the player exits mid-match:
ArcadiaWager.settle(match.id, null)
```
Games must keep working if `window.ArcadiaWager` is undefined.

## 3. Contract: `ArcadiaWager.sol` (contracts/)
Escrows an ERC-20 (ARB on Arbitrum; mock token on testnet/tests). Players stake equal amounts, spectators bet on side A/B
while betting is open, a RESOLVER (game server, EIP-712 signed result or role) settles; winner claims 2x stake minus fee,
winning-side bettors claim pro-rata share of the total bet pool minus fee; draw/cancel/timeout = full refunds.
ABI is exported into contracts/abi/frontend-abi.json under key "wager". Config gets `contracts.wager` and `arbToken`.
Without addresses, the shell runs the whole flow in demo mode (simulated balances and simulated spectator bets).
