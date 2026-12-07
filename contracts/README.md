# ARCADIA contracts (Arbitrum One)

Foundry project for the on-chain side of ARCADIA. Solidity 0.8.28 (`^0.8.24`), OpenZeppelin Contracts v5.1.0, EVM `cancun`.

| Contract | Standard | Purpose |
|---|---|---|
| `src/ArcadiaCharacters.sol` | ERC-721 Enumerable + ERC-2981 (5%) | Playable character NFTs with an on-chain type registry, perks, and fully on-chain SVG metadata |
| `src/ArcadiaShop.sol` | ERC-1155 | Fixed-price consumable boosts (ids 1–4) and coin packs (ids 100+) |
| `src/ArcadiaToken.sol` | ERC-20 (`ARC`, 18 decimals) | Reward token. Only `MINTER_ROLE` (ArcadiaRewards) can mint |
| `src/ArcadiaRewards.sol` | EIP-712 | Turns server-signed gameplay rewards into ARC, with replay protection and a per-player daily cap |
| `src/ArcadiaWager.sol` | EIP-712, ERC-20 escrow | 1v1 escrowed ARB stakes + spectator parimutuel betting, settled by the game server |
| `src/MockERC20.sol` | ERC-20 | Freely mintable stand-in for ARB (tests, Sepolia, anvil). Never deploy to mainnet |
| `script/Deploy.s.sol` | – | Deploys everything, wires the roles, seeds 8 characters and the shop prices |

## Contracts

### ArcadiaCharacters
- **Type registry** (`TYPE_ADMIN_ROLE`): `addType`, `updateType`, `setTypeActive`. Type ids start at **1**; `typeCount()` returns the highest id.
  `CharacterType = (name, emoji, rarity, perkType, perkValue, priceWei, maxSupply, minted, active)`.
  - `rarity`: 0 Common, 1 Rare, 2 Epic, 3 Legendary
  - `perkType`: 0 None, 1 CoinBoost, 2 XpBoost, 3 ExtraLife, 4 Shield, 5 Magnet
  - `perkValue`: **basis points** for CoinBoost/XpBoost (1000 = +10%, so shell `perk.value = perkValue / 10000`); a count for ExtraLife/Shield; a level for Magnet.
  - Name and emoji must be 1–64 bytes with no `" \ < > &` or control characters, because the JSON/SVG output is built on-chain without escaping.
- `buy(typeId, qty)` is payable. `msg.value` must equal `priceWei * qty` exactly (overpaying reverts; there are no refunds). `1 <= qty <= 20`, and `maxSupply` is enforced.
- `airdrop(address[] to, typeId)` (`AIRDROPPER_ROLE`): push mint, up to 200 per call. Counts toward `maxSupply` and also works for inactive types.
- **Merkle drops:** the drop id is the type id. `setAirdropRoot(typeId, root)` (`AIRDROPPER_ROLE`) starts a new round, and each address in the tree can `claimAirdrop(typeId, proof)` once per round. Setting `root = 0` closes the drop.
  The leaf format is OpenZeppelin `StandardMerkleTree` with `["address","uint16"]`, so build trees with `@openzeppelin/merkle-tree`:
  ```js
  StandardMerkleTree.of(addrs.map(a => [a, typeId]), ["address", "uint16"])
  ```
- `gift(to, tokenId)` is a wrapper for `safeTransferFrom(msg.sender, to, tokenId)`.
- Views: `getType`, `typeOf(tokenId)`, `tokensOfOwner(owner)`, `typeCount`, `hasClaimed(typeId, account)`, `tokenURI` (`data:application/json;base64,...` with an embedded base64 SVG card that shows the emoji, name, rarity colour and perk text).
- `pause()` blocks `buy`, `claimAirdrop` and `gift`. Ordinary ERC-721 transfers and marketplaces keep working.
- `withdraw(to)` (`TREASURER_ROLE`) sends the full ETH balance. Royalties default to 5% to the treasury (`setDefaultRoyalty` needs the admin role).

### ArcadiaShop
- Item ids: `1` Shield, `2` Revive, `3` Double Coins, `4` Slow-mo, `100+` coin packs (`coinAmount` = in-game coins per unit).
- `setItem(id, price, coinAmount, listed)` (`SHOP_ADMIN_ROLE`). `buy(id, qty)` is payable at the exact price. `consume(id, qty)` burns your own items, and `consumeFor(user, id, qty)` (`GAME_ROLE`) lets the game server burn them.
- Views: `price(id)`, `getItem(id)`, `itemIds()`, `balancesOf(user) -> (ids[], balances[])`.
- **No randomized purchases or loot boxes.** Every purchase is a direct, fixed-price, fully disclosed item. This is a deliberate regulatory choice and is documented in the contract NatSpec.
- `pause()` blocks `buy`, `consume` and `consumeFor`. `withdraw(to)` needs `TREASURER_ROLE`.

### ArcadiaRewards + ArcadiaToken
- The game server key (`GAME_SIGNER_ROLE`) signs this EIP-712 message:
  - Domain: `{ name: "ArcadiaRewards", version: "1", chainId, verifyingContract: <ArcadiaRewards> }`
  - Type: `Claim(address player,uint256 coins,uint256 nonce,uint256 deadline)`
- The player calls `claim(coins, nonce, deadline, signature)` and receives `coins * 1e18` ARC. **`coins` are whole tokens.**
- The signature is bound to `msg.sender`, so only `player` can redeem it. Nonces are single-use per player and can be used in any order (the server can use random 256-bit nonces or a counter). `deadline` is inclusive.
- **Daily cap:** each player can claim at most `dailyCap` whole coins per UTC day (`block.timestamp / 1 days`). The default is 1000 and the admin changes it with `setDailyCap`. Use `remainingToday(player)` for the UI.
- Server-side signing (ethers v6):
  ```js
  const sig = await signer.signTypedData(
    { name: "ArcadiaRewards", version: "1", chainId, verifyingContract: REWARDS },
    { Claim: [
      { name: "player", type: "address" }, { name: "coins", type: "uint256" },
      { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" } ] },
    { player, coins, nonce, deadline }
  );
  ```

### ArcadiaWager (ARB staking + spectator bets)
- Token: ARB (`0x912CE59144191C1204E64559FE8253a0e49E6548` on Arbitrum One; `ARB_TOKEN` env overrides; on Sepolia/anvil the deploy script deploys a `MockERC20` when unset). All amounts are token wei, and every deposit/bet needs an ERC-20 `approve(wager, amount)` first.
- Flow: `createMatch(playerA, playerB, stake, bettingWindow)` (a player or `RESOLVER_ROLE`; window 60 s–7 days) → both players `deposit(id)` → spectators `placeBet(id, side, amount)` (side 0 = A, 1 = B) → `lock(id)` (resolver, match started) or the window ends → `settle(id, outcome)` (`RESOLVER_ROLE`) or `settleWithSignature(id, outcome, sigDeadline, sig)` (anyone relays a `GAME_SIGNER_ROLE` signature) → `claim(id)`.
- Outcome: 1 AWins, 2 BWins, 3 Draw. `phaseOf(id)`: 0 None, 1 Open, 2 Locked, 3 Settled, 4 Refunding.
- Payouts (pull-based, one `claim` covers player and bettor shares): the winner gets `2*stake - fee`. Winning-side bettors get `bet * (poolA + poolB - fee) / winningPool`. If nobody backed the winner, all bets are refunded with no fee. Draw, `cancel`, timeout (no result by `deadline = bettingCloses + resolveWindow`, default 1 day) and matches not fully funded when betting closes all give full refunds with no fee.
- Fee: `feeBps` (default 250, hard cap 500 = 5%), snapshotted per match. Fees accrue in the contract and `withdrawFees()` (anyone can call) sends them to `treasury`. Rounding dust from the pro-rata split goes to the treasury on the last winning claim, so no tokens are stranded.
- Rules: players can bet on themselves but never on the opponent. Stake is limited to `minStake..maxStake` (default 1–1,000 ARB) and each bettor's total per match to `minBet..maxBet` (default 0.1–500 ARB). Pause blocks create/deposit/bet/settle, but claims and refunds keep working.
- EIP-712: domain `{ name: "ArcadiaWager", version: "1", chainId, verifyingContract }`, type `Result(uint256 matchId,uint8 outcome,uint256 deadline)`. Replay is prevented by the domain, the matchId and single settlement per match.
- UI views: `getMatch`, `betOf(id, addr)`, `claimable(id, addr)`, `quote(id, side, amount)` (gross payout if that bet wins at current pools), `bettingOpen`, `matchCount`.

### Roles summary
| Contract | Roles (all granted to the deployer at construction) |
|---|---|
| Characters | `DEFAULT_ADMIN_ROLE`, `TYPE_ADMIN_ROLE`, `AIRDROPPER_ROLE`, `PAUSER_ROLE`, `TREASURER_ROLE` |
| Shop | `DEFAULT_ADMIN_ROLE`, `SHOP_ADMIN_ROLE`, `PAUSER_ROLE`, `TREASURER_ROLE`, plus `GAME_ROLE` granted to `GAME_SERVER` |
| Token | `DEFAULT_ADMIN_ROLE`, plus `MINTER_ROLE` granted to ArcadiaRewards |
| Rewards | `DEFAULT_ADMIN_ROLE`, `PAUSER_ROLE`, plus `GAME_SIGNER_ROLE` granted to `GAME_SIGNER` |
| Wager | `DEFAULT_ADMIN_ROLE`, `PAUSER_ROLE`, plus `GAME_SIGNER_ROLE` → `GAME_SIGNER` and `RESOLVER_ROLE` → `GAME_SERVER` |

If `ADMIN` is set and is not the deployer, the deploy script grants every admin and operational role to `ADMIN` (for example a Safe) and the deployer renounces them. `GAME_SIGNER` and `GAME_SERVER` default to the deployer, so set them to dedicated hot keys in production.

## Build and test

```bash
forge install            # only if lib/ is missing (OpenZeppelin v5.1.0 + forge-std)
forge build
forge test -vv
forge fmt
```

## Deploy

```bash
cp .env.example .env     # fill PRIVATE_KEY, RPC URLs, ETHERSCAN_API_KEY (+ optional ADMIN/TREASURY/GAME_SIGNER/GAME_SERVER)
source .env

# Arbitrum Sepolia (421614), with verification
forge script script/Deploy.s.sol:Deploy --rpc-url arbitrum_sepolia --broadcast --verify -vvv

# Arbitrum One (42161), with verification
forge script script/Deploy.s.sol:Deploy --rpc-url arbitrum --broadcast --verify -vvv
```

Leave out `--broadcast` for a dry run. The script refuses to run on any chain other than 421614, 42161 or 31337 (anvil). The deployed addresses are printed and written to `broadcast/Deploy.s.sol/<chainId>/run-latest.json`.

Seeded characters:

| id | name | rarity | perk | price | supply |
|---|---|---|---|---|---|
| 1 | Nova 🦊 | Common | +5% coins | 0.0005 ETH | 10,000 |
| 2 | Pixel 👾 | Common | +5% XP | 0.0005 ETH | 10,000 |
| 3 | Bolt ⚡ | Rare | Magnet Lv1 | 0.002 ETH | 5,000 |
| 4 | Kai 🐙 | Rare | Shield x1 | 0.002 ETH | 5,000 |
| 5 | Luna 🌙 | Epic | +20% XP | 0.006 ETH | 2,000 |
| 6 | Zara 🐯 | Epic | +15% coins | 0.006 ETH | 2,000 |
| 7 | Rex 🦖 | Legendary | +1 extra life | 0.015 ETH | 500 |
| 8 | Aurora 🦄 | Legendary | +25% coins | 0.015 ETH | 500 |

Seeded shop items (match the app catalog in `shell/shell.js`): Shield 0.0002, Revive 0.0004, Double Coins 0.0003, Slow-mo 0.0002 ETH; packs 100 = 1,000 coins @ 0.0005, 101 = 6,000 @ 0.0025, 102 = 15,000 @ 0.005 ETH.

## Verify manually on Arbiscan

`--verify` normally handles verification. To verify by hand (Etherscan API V2: one `ETHERSCAN_API_KEY` covers Arbiscan), use `--chain arbitrum-sepolia` or `--chain arbitrum`. `DEPLOYER` is the address of `PRIVATE_KEY`, which is the constructor admin:

```bash
CHAIN=arbitrum   # or arbitrum-sepolia
forge verify-contract $CHARACTERS src/ArcadiaCharacters.sol:ArcadiaCharacters --chain $CHAIN --watch \
  --constructor-args $(cast abi-encode "constructor(address,address)" $DEPLOYER $TREASURY)
forge verify-contract $SHOP src/ArcadiaShop.sol:ArcadiaShop --chain $CHAIN --watch \
  --constructor-args $(cast abi-encode "constructor(address,string)" $DEPLOYER "$SHOP_URI")
forge verify-contract $TOKEN src/ArcadiaToken.sol:ArcadiaToken --chain $CHAIN --watch \
  --constructor-args $(cast abi-encode "constructor(address)" $DEPLOYER)
# ArcadiaWager: constructor(admin, token, treasury, signer, resolver, feeBps, minStake, maxStake, minBet, maxBet)
forge verify-contract $WAGER src/ArcadiaWager.sol:ArcadiaWager --chain $CHAIN --watch \
  --constructor-args $(cast abi-encode "constructor(address,address,address,address,address,uint16,uint128,uint128,uint128,uint128)" $DEPLOYER $ARB $TREASURY $GAME_SIGNER $GAME_SERVER 250 1000000000000000000 1000000000000000000000 100000000000000000 500000000000000000000)
forge verify-contract $REWARDS src/ArcadiaRewards.sol:ArcadiaRewards --chain $CHAIN --watch \
  --constructor-args $(cast abi-encode "constructor(address,address,address,uint256)" $DEPLOYER $TOKEN $GAME_SIGNER $DAILY_CAP)
```

## Frontend integration

ABIs: `abi/frontend-abi.json` = `{ ArcadiaCharacters, ArcadiaShop, ArcadiaRewards, ArcadiaToken, wager, erc20 }` (`erc20` = approve/allowance/balanceOf/decimals/symbol for ARB). Each value is an array of human-readable ethers v6 fragments, including the custom errors so reverts can be decoded. Run `node script/export-abi.cjs` after `forge build` to regenerate the file (it needs `ethers@6` resolvable).

Address placeholders to fill in after deployment:

```js
export const ARCADIA_ADDRESSES = {
  421614: { // Arbitrum Sepolia
    ArcadiaCharacters: "0x0000000000000000000000000000000000000000",
    ArcadiaShop:       "0x0000000000000000000000000000000000000000",
    ArcadiaToken:      "0x0000000000000000000000000000000000000000",
    ArcadiaRewards:    "0x0000000000000000000000000000000000000000",
  },
  42161: { // Arbitrum One
    ArcadiaCharacters: "0x0000000000000000000000000000000000000000",
    ArcadiaShop:       "0x0000000000000000000000000000000000000000",
    ArcadiaToken:      "0x0000000000000000000000000000000000000000",
    ArcadiaRewards:    "0x0000000000000000000000000000000000000000",
  },
};
```

Key fragments:

```
// ArcadiaCharacters
function buy(uint16 typeId, uint256 qty) payable
function claimAirdrop(uint16 typeId, bytes32[] proof)
function gift(address to, uint256 tokenId)
function typeCount() view returns (uint16)
function getType(uint16 typeId) view returns ((string name, string emoji, uint8 rarity, uint8 perkType, uint32 perkValue, uint128 priceWei, uint32 maxSupply, uint32 minted, bool active))
function typeOf(uint256 tokenId) view returns (uint16)
function tokensOfOwner(address owner) view returns (uint256[] ids)
function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)
function hasClaimed(uint16 typeId, address account) view returns (bool)
function tokenURI(uint256 tokenId) view returns (string)

// ArcadiaShop
function buy(uint256 id, uint256 qty) payable
function consume(uint256 id, uint256 qty)
function balancesOf(address user) view returns (uint256[] ids, uint256[] balances)
function price(uint256 id) view returns (uint256)
function getItem(uint256 id) view returns ((uint128 price, uint64 coinAmount, bool listed, bool exists))

// ArcadiaRewards
function claim(uint256 coins, uint256 nonce, uint256 deadline, bytes signature)
function remainingToday(address player) view returns (uint256)
function nonceUsed(address player, uint256 nonce) view returns (bool)
```

Example (ethers v6):

```js
const chars = new Contract(addr.ArcadiaCharacters, abi.ArcadiaCharacters, signer);
const t = await chars.getType(1);
await chars.buy(1, 2, { value: t.priceWei * 2n });   // exact value required
const mine = await chars.tokensOfOwner(await signer.getAddress());
```

Shell mapping for `api.character`: `{ id: typeId, name, emoji, rarity: ["common","rare","epic","legendary"][rarity], perk: { type: ["none","coinBoost","xpBoost","extraLife","shield","magnet"][perkType], value: perkType <= 2 ? perkValue / 10000 : perkValue } }`.

## Security notes
- The code follows checks-effects-interactions, and every state-changing entry point that can call external code is `nonReentrant` (including the `_safeMint` and ERC-1155 receiver hooks).
- ETH is paid out with `call` and the result is checked. Exact-payment checks mean no refund paths are needed.
- The contracts use custom errors throughout, never use `tx.origin`, and use role-based access control with a pause switch on each user-facing contract.
- Reward signatures are domain-separated (chain id + contract address), bound to the player, single-use, expiring and rate-limited. If a signer key is compromised, revoke `GAME_SIGNER_ROLE` and/or pause.
- The contracts have not been externally audited. Get an audit before mainnet deployment with real value.
