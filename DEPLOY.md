# ARCADIA — deploy runbook

Current state (Arbitrum Sepolia, from config.json): Characters, Shop, Rewards, ARC token, Wager and a mock ARB token are
already deployed. Firebase Realtime Database `hive-97c28` is wired as the online-rooms backend.

## 1. Contracts still to run (Sepolia)

### a) Register ARB Escape cars as NFT types (no redeploy)
Needs the wallet that holds TYPE_ADMIN_ROLE on ArcadiaCharacters (the deployer or your ADMIN Safe).
```bash
cd contracts
forge install OpenZeppelin/openzeppelin-contracts@v5.1.0 foundry-rs/forge-std   # first time only (lib/ is not in the zip)
export PRIVATE_KEY=0x...            # TYPE_ADMIN wallet, never commit
export CHARACTERS=0xb9F2b1d1379493F47703405314E538304280d390
forge script script/AddCars.s.sol --rpc-url arbitrum_sepolia --broadcast
```
Copy the printed `{"pulse":9,...}` into `config.json` → `"carTypes"`.

### b) Garage treasury (receives ARB for cars/weapons)
Set `"garageTreasury": "0xYourSafeOrWallet"` in config.json. Use a Safe (safe.global) for anything real.

### c) Wager resolver (settles staked PvP matches) — must run 24/7
Needs a wallet with RESOLVER_ROLE on ArcadiaWager (granted to the deployer by Deploy.s.sol).
```bash
cd resolver && npm i ethers
printf 'RESOLVER_PRIVATE_KEY=0x...\nFIREBASE_DB=https://hive-97c28-default-rtdb.firebaseio.com\n' > .env
node resolver.mjs        # keep alive with pm2, or run as an ECS Fargate service / small VM
```
If it is down, stakes are not lost: after the match deadline the contract refunds everyone.

## 2. Firebase: database + hosting
```bash
npm i -g firebase-tools
firebase login
cd arcadia                       # project root (has firebase.json + .firebaserc → hive-97c28)
python3 build.py --config config.json      # writes dist/index.html
firebase deploy --only database,hosting
```
- `database` uploads `database.rules.json`: rooms are append-only, the market index is public.
- `hosting` serves `dist/` at https://hive-97c28.web.app. Wallet extensions work there (they do not inside the claude.ai preview).
- First time: in the Firebase console create the Realtime Database (Build → Realtime Database → Create) if it does not exist yet;
  the URL must match `firebaseDb` in config.json.
- Every later release: rebuild, then `firebase deploy --only hosting`.

## 3. Going to Arbitrum One (mainnet)
```bash
cd contracts
export PRIVATE_KEY=0x... ADMIN=0xYourSafe TREASURY=0xYourSafe GAME_SIGNER=0x... GAME_SERVER=0x... ETHERSCAN_API_KEY=...
forge script script/Deploy.s.sol --rpc-url arbitrum --broadcast --verify   # uses real ARB (0x912C…6548) automatically
CHARACTERS=<new characters address> forge script script/AddCars.s.sol --rpc-url arbitrum --broadcast   # as the ADMIN
```
Then config.json: `"network": "arbitrumOne"`, the new contract addresses, `"arbToken": "0x912CE59144191C1204E64559FE8253a0e49E6548"`,
`garageTreasury`, `carTypes`; rebuild and redeploy hosting; restart the resolver with `RPC_URL` pointing at Arbitrum One.

## Before real money (mainnet blockers)
- Audit the contracts (Wager especially).
- Room messages are unauthenticated: add Firebase Anonymous Auth + App Check, and have players sign match results (see resolver/README.md).
- Coins/XP/garage credits live in localStorage (editable by players). Only on-chain items (NFTs, ARB payments, stakes) are trustworthy.
- Legal review for staking/wagering in your launch markets: real-money PvP stakes are regulated as gambling in many places.
