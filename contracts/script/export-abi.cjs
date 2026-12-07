#!/usr/bin/env node
// Exports minimal human-readable ethers v6 ABIs for the frontend to abi/frontend-abi.json.
// Usage (after `forge build`):  node script/export-abi.cjs
// Requires ethers v6 resolvable (e.g. `npm i ethers@6` here, or NODE_PATH pointing at a node_modules with it).
const fs = require("fs");
const path = require("path");
const { Interface } = require("ethers");

const root = path.join(__dirname, "..");
const pick = {
  ArcadiaCharacters: {
    functions: [
      "buy", "claimAirdrop", "gift", "typeCount", "getType", "typeOf", "tokensOfOwner", "tokenOfOwnerByIndex",
      "balanceOf", "ownerOf", "tokenURI", "hasClaimed", "airdropRoot", "airdropRound", "paused", "MAX_PER_TX",
      "royaltyInfo",
    ],
    events: ["CharactersBought", "CharacterMinted", "AirdropClaimed", "Gifted", "Transfer"],
    allErrors: true,
  },
  ArcadiaShop: {
    functions: [
      "buy", "consume", "balancesOf", "balanceOf", "price", "getItem", "itemIds", "paused",
      "SHIELD", "REVIVE", "DOUBLE_COINS", "SLOWMO",
    ],
    events: ["Purchased", "Consumed", "TransferSingle"],
    allErrors: true,
  },
  ArcadiaRewards: {
    functions: ["claim", "nonceUsed", "remainingToday", "dailyCap", "token", "hashClaim", "domainSeparator", "paused"],
    events: ["Claimed"],
    allErrors: true,
  },
  ArcadiaToken: {
    functions: ["balanceOf", "decimals", "symbol", "name", "totalSupply"],
    events: ["Transfer"],
    allErrors: false,
  },
  // ArcadiaWager -> key "wager"; MockERC20 -> key "erc20" (standard ERC-20 surface, works for real ARB)
  ArcadiaWager: {
    key: "wager",
    functions: [
      "createMatch", "deposit", "placeBet", "lock", "cancel", "settle", "settleWithSignature", "claim",
      "getMatch", "phaseOf", "bettingOpen", "betOf", "claimable", "quote", "hashResult", "domainSeparator",
      "matchCount", "feeBps", "minStake", "maxStake", "minBet", "maxBet", "token", "treasury", "resolveWindow",
      "playerClaimed", "betClaimed", "paused", "MAX_FEE_BPS",
    ],
    events: ["MatchCreated", "Deposited", "BetPlaced", "MatchLocked", "MatchSettled", "MatchCancelled", "Claimed"],
    allErrors: true,
  },
  MockERC20: {
    key: "erc20",
    functions: ["approve", "allowance", "balanceOf", "decimals", "symbol", "name", "transfer"],
    events: ["Transfer", "Approval"],
    allErrors: false,
  },
};

const out = {};
for (const [name, sel] of Object.entries(pick)) {
  const artifact = JSON.parse(fs.readFileSync(path.join(root, "out", `${name}.sol`, `${name}.json`), "utf8"));
  const abi = artifact.abi;
  const chosen = abi.filter(
    (f) =>
      (f.type === "function" && sel.functions.includes(f.name)) ||
      (f.type === "event" && sel.events.includes(f.name)) ||
      (f.type === "error" && sel.allErrors),
  );
  for (const n of [...sel.functions, ...sel.events]) {
    if (!chosen.some((f) => f.name === n)) throw new Error(`${name}: fragment ${n} not found`);
  }
  out[sel.key || name] = new Interface(chosen).format(false);
}

fs.mkdirSync(path.join(root, "abi"), { recursive: true });
fs.writeFileSync(path.join(root, "abi", "frontend-abi.json"), JSON.stringify(out, null, 2) + "\n");
console.log("wrote abi/frontend-abi.json:", Object.entries(out).map(([k, v]) => `${k}=${v.length}`).join(" "));
