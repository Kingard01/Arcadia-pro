# ARCADIA wager resolver

Settles staked online matches on `ArcadiaWager`. The wallet needs `RESOLVER_ROLE` (granted in Deploy.s.sol, or `grantRole(RESOLVER_ROLE, addr)` from the admin).

1. `cd resolver && npm i ethers`
2. Put `RESOLVER_PRIVATE_KEY=0x…` in `resolver/.env` (optional: `RPC_URL`, `FIREBASE_DB`, `POLL_MS`). Never put this key in config.json or the frontend.
3. Run: `node resolver.mjs`

How it decides, from `arcadia/market/{code}` (written by the host client) and `arcadia/rooms/{code}/log`:
- both seated players posted `result {matchId, winner}` and agree → `settle(matchId, 1 AWins | 2 BWins | 3 Draw)`; disagreement → Draw (full refunds)
- a funded player posts `leave`/`resign` before any result → the other player wins
- one player reports that the *opponent* won → accepted (a concession)
- otherwise nothing happens; after `deadline` the contract refunds everyone without the resolver.

Limitation: room messages are unauthenticated (Firebase rules only allow append). For mainnet, have each player sign the result with their wallet (EIP-191) and verify against `playerA/playerB`, or have the game server sign `settleWithSignature`.
Deploy `database.rules.json` (project root) so `arcadia/market` is readable and writable.
