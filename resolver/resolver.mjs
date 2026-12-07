// ARCADIA wager resolver: watches the market index + room logs in Firebase RTDB and settles staked matches onchain.
// Holds RESOLVER_ROLE on ArcadiaWager. NEVER ship this key to the frontend.
// Run:  cd resolver && npm i ethers && RESOLVER_PRIVATE_KEY=0x... node resolver.mjs
import { readFileSync, existsSync } from 'node:fs';
import { ethers } from 'ethers';

const here = new URL('.', import.meta.url).pathname;
for (const f of [here + '.env', here + '../.env']) if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const cfg = JSON.parse(readFileSync(process.env.CONFIG || here + '../config.json', 'utf8'));
const DB = (process.env.FIREBASE_DB || cfg.firebaseDb).replace(/\/+$/, '');
const RPC = process.env.RPC_URL || (cfg.network === 'arbitrumOne' ? 'https://arb1.arbitrum.io/rpc' : 'https://sepolia-rollup.arbitrum.io/rpc');
const KEY = process.env.RESOLVER_PRIVATE_KEY;
if (!KEY) { console.error('Set RESOLVER_PRIVATE_KEY (env or resolver/.env)'); process.exit(1); }
const POLL = +(process.env.POLL_MS || 5000);

const wallet = new ethers.Wallet(KEY, new ethers.JsonRpcProvider(RPC));
const wager = new ethers.Contract(cfg.contracts.wager, [
  'function settle(uint256 matchId, uint8 outcome)',
  'function getMatch(uint256) view returns ((address playerA,address playerB,uint128 stake,uint128 poolA,uint128 poolB,uint128 betPayoutPool,uint128 betPaidOut,uint128 winClaimed,uint64 bettingCloses,uint64 deadline,uint16 feeBps,uint8 status,uint8 outcome,bool depositedA,bool depositedB))',
], wallet);
// Outcome enum in ArcadiaWager.sol: 0 None, 1 AWins, 2 BWins, 3 Draw. Status: 1 Open, 2 Locked, 3 Settled, 4 Cancelled.
const OUTCOME = w => (w === 0 ? 1 : w === 1 ? 2 : 3);
const done = new Set();
const getJSON = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };

// Decide the outcome of one match from its room log. Returns 1|2|3 or null (not decided yet).
function decide(log, matchId) {
  const msgs = Object.keys(log || {}).sort().map(k => log[k]);
  const ids = [null, null];
  for (const m of msgs) if (m.t === 'hello' && (m.seat === 0 || m.seat === 1) && !ids[m.seat]) ids[m.seat] = m.id;
  const fromSeat = m => (m.id && m.id === ids[0] ? 0 : m.id && m.id === ids[1] ? 1 : null);
  const funded = new Set(), res = [undefined, undefined];
  let leaver = null;
  for (const m of msgs) {
    const s = fromSeat(m); if (s === null) continue;
    const d = m.data || {};
    if (m.t === 'stake-funded' && String(d.matchId) === matchId) funded.add(s);
    if (m.t === 'result' && String(d.matchId) === matchId && res[s] === undefined) res[s] = d.winner === 0 || d.winner === 1 ? d.winner : null;
    if ((m.t === 'leave' || m.t === 'resign') && funded.size === 2 && leaver === null && res[0] === undefined && res[1] === undefined) leaver = s;
  }
  if (res[0] !== undefined && res[1] !== undefined) return res[0] === res[1] ? OUTCOME(res[0]) : 3;   // disagreement -> refund everyone
  if (leaver !== null) return OUTCOME(1 - leaver);                                                     // a funded player quit: the other wins
  // one side reported and the other never answers: concede only if the reporter says the *other* player won
  const one = res[0] !== undefined ? 0 : res[1] !== undefined ? 1 : null;
  if (one !== null && res[one] === 1 - one) return OUTCOME(res[one]);
  return null;
}

async function tick() {
  const market = (await getJSON(`${DB}/arcadia/market.json`)) || {};
  for (const [code, e] of Object.entries(market)) {
    if (!e || !e.live || !e.matchId || done.has(e.matchId)) continue;
    try {
      const m = await wager.getMatch(e.matchId);
      const st = Number(m.status);
      if (st !== 1 && st !== 2) { done.add(e.matchId); continue; }
      if (!(m.depositedA && m.depositedB)) continue;
      if (Date.now() / 1000 > Number(m.deadline)) { done.add(e.matchId); continue; }   // timed out: contract refunds on its own
      const log = await getJSON(`${DB}/arcadia/rooms/${code}/log.json`);
      const out = decide(log, String(e.matchId));
      if (!out) continue;
      console.log(new Date().toISOString(), 'settle', code, 'match', e.matchId, 'outcome', out);
      const tx = await wager.settle(e.matchId, out); await tx.wait();
      done.add(e.matchId); console.log('  ok', tx.hash);
    } catch (err) { console.warn(code, e.matchId, err.shortMessage || err.message); }
  }
}
console.log(`ARCADIA resolver ${wallet.address} · wager ${cfg.contracts.wager} · ${RPC} · ${DB}`);
for (;;) { try { await tick(); } catch (e) { console.warn('tick', e.message); } await new Promise(r => setTimeout(r, POLL)); }
