/* ARCADIA Wager: ARB staking for PvP, spectator betting, live Market.
 * Public: window.ArcadiaWager = { available, online, open, settle, chip, marketView, _state }
 *  - online({room, game, title, players}) -> {id, stake, token, label, live} | null   (online rooms via ArcadiaNet)
 *  - open({game, players})                -> same, for same-device pass & play (always simulated ARB)
 *  - settle(matchOrId, winnerSeat|null)   -> Promise (resolves when the payout screen closes)
 * Live mode = config.contracts.wager + config.arbToken + an injected wallet. Raw JSON-RPC, hand-encoded calls, no ethers.
 * Room messages: stake-offer {r,amount,live,addr} · stake-accept {r,addr} · stake-skip {r} · stake-match {r,matchId,stake,closes,live,fee}
 *                stake-funded {r,matchId} · bet {matchId,side,amount,name} · result {matchId,winner}
 * Market index: PUT {firebaseDb}/arcadia/market/{code}.json (demo: localStorage).
 */
(() => {
'use strict';
const CFG = window.ARCADIA_CONFIG || {};
const C = CFG.contracts || {};
const WAGER = C.wager || '', TOKEN = CFG.arbToken || '';
const DB = (CFG.firebaseDb || '').replace(/\/+$/, '');
const CHAIN = CFG.network === 'arbitrumOne' ? 42161 : 421614;
const EXPLORER = CHAIN === 42161 ? 'https://arbiscan.io' : 'https://sepolia.arbiscan.io';
const FEE = 250, BPS = 10000, WINDOW = 240;
const P = 'arcadia.wager.';
const SH = () => window.ArcadiaShell || null;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k, f) { try { const v = localStorage.getItem(P + k); return v == null ? f : JSON.parse(v); } catch { return f; } },
  set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch { } }
};
const r6 = x => Math.floor((+x || 0) * 1e6 + 1e-7) / 1e6;
const fa = (x, d = 2) => { x = +x || 0; if (Math.abs(x) >= 1000) return x.toLocaleString('en-US', { maximumFractionDigits: 0 }); return String(+x.toFixed(x && Math.abs(x) < 1 ? 3 : d)); };
const arb = (x, d) => `${fa(x, d)}<span class="aw-u">ARB</span>`;
const toast = t => { try { if (SH() && SH().toast) return SH().toast(t); } catch { } console.log(t); };
const sfx = n => { try { SH() && SH().sfx && SH().sfx(n); } catch { } };
const zone = () => { try { const s = SH(); if (s && s.zone) return s.isKidMode && s.isKidMode() ? 'kids' : s.zone(); } catch { } return 'teen'; };
const kids = () => zone() === 'kids';
const now = () => Date.now() / 1000;
const mmss = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ───────────────────────── demo balance + bet book ─────────────────────────
let BAL = store.get('bal', 250);
const setBal = v => { BAL = r6(v); store.set('bal', BAL); document.querySelectorAll('.aw-bal').forEach(e => e.innerHTML = arb(BAL)); };
let BOOK = store.get('book', []);   // my positions: {matchId, code, game, title, players, role:'player'|'bettor', seat, side, amount, live, ts, status, payout}
const saveBook = () => { BOOK = BOOK.slice(-60); store.set('book', BOOK); };

// ───────────────────────── chain: raw JSON-RPC ─────────────────────────
const LIVE_CFG = !!(WAGER && TOKEN);
const eth = () => { try { const s = SH(); return (s && s.wallet && s.wallet.provider()) || window.ethereum || null; } catch { return window.ethereum || null; } };
const liveOK = () => LIVE_CFG && !!eth();
const SEL = { createMatch: '93df373e', deposit: 'b6b55f25', placeBet: '354e408a', claim: '379607f5', getMatch: '3d092b3d', quote: '32fbd464', claimable: 'a0c7f71c', betOf: 'c553e47b',
  approve: '095ea7b3', allowance: 'dd62ed3e', balanceOf: '70a08231', mint: '40c10f19', transfer: 'a9059cbb', buyChar: 'e8867d59' };
const W64 = v => (typeof v === 'string' && v.startsWith('0x') ? v.slice(2).toLowerCase() : BigInt(v).toString(16)).padStart(64, '0');
const enc = (sel, ...args) => '0x' + SEL[sel] + args.map(W64).join('');
const words = hex => { hex = (hex || '0x').slice(2); const o = []; for (let i = 0; i < hex.length; i += 64) o.push(BigInt('0x' + (hex.slice(i, i + 64) || '0'))); return o; };
const toWei = a => BigInt(Math.round((+a) * 1e6)) * 10n ** 12n;
const fromWei = w => Number(BigInt(w) / 10n ** 12n) / 1e6;
const rpc = (method, params = []) => eth().request({ method, params });
async function address(prompt = true) {
  const s = SH();
  let a = s && s.wallet && s.wallet.address();
  if (!a && eth()) { try { a = (await rpc('eth_accounts'))[0]; } catch { } }
  if (!a && prompt && s && s.wallet) { await s.wallet.connect(); a = s.wallet.address(); }
  if (!a && prompt && eth()) { a = (await rpc('eth_requestAccounts'))[0]; }
  if (!a) throw new Error('Connect a wallet first');
  const cid = parseInt(await rpc('eth_chainId'), 16);
  if (cid !== CHAIN) { try { await rpc('wallet_switchEthereumChain', [{ chainId: '0x' + CHAIN.toString(16) }]); } catch { throw new Error('Switch your wallet to ' + (CHAIN === 42161 ? 'Arbitrum One' : 'Arbitrum Sepolia')); } }
  return a;
}
const call = (to, data) => rpc('eth_call', [{ to, data }, 'latest']);
async function send(from, to, data, label) {
  const hash = await rpc('eth_sendTransaction', [{ from, to, data }]);
  for (let i = 0; i < 120; i++) {
    const rc = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null);
    if (rc) { if (rc.status !== '0x1') throw new Error(label + ' reverted'); return rc; }
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error(label + ': still pending, check your wallet');
}
const chain = {
  async getMatch(id) {
    const w = words(await call(WAGER, enc('getMatch', id)));
    const ad = x => '0x' + x.toString(16).padStart(40, '0');
    return { a: ad(w[0]), b: ad(w[1]), stake: fromWei(w[2]), poolA: fromWei(w[3]), poolB: fromWei(w[4]), closes: Number(w[8]), deadline: Number(w[9]), fee: Number(w[10]), status: Number(w[11]), outcome: Number(w[12]), depA: !!w[13], depB: !!w[14] };
  },
  async quote(id, side, amt) { return fromWei(words(await call(WAGER, enc('quote', id, side, toWei(amt))))[0]); },
  async claimable(id, who) { const w = words(await call(WAGER, enc('claimable', id, who))); return { player: fromWei(w[0]), bet: fromWei(w[1]) }; },
  async balance(who) { return fromWei(words(await call(TOKEN, enc('balanceOf', who)))[0]); },
  async approve(from, amt) {
    const have = words(await call(TOKEN, enc('allowance', from, WAGER)))[0];
    if (have >= toWei(amt)) return;
    await send(from, TOKEN, enc('approve', WAGER, toWei(amt) * 100n), 'Approve ARB');
  },
  async create(from, a, b, stake) {
    const rc = await send(from, WAGER, enc('createMatch', a, b, toWei(stake), WINDOW), 'Create match');
    const lg = (rc.logs || []).find(l => l.address.toLowerCase() === WAGER.toLowerCase() && l.topics.length === 4);
    if (!lg) throw new Error('Match id not found in receipt');
    return BigInt(lg.topics[1]).toString();
  },
  deposit: (from, id) => send(from, WAGER, enc('deposit', id), 'Deposit stake'),
  bet: (from, id, side, amt) => send(from, WAGER, enc('placeBet', id, side, toWei(amt)), 'Place bet'),
  claim: (from, id) => send(from, WAGER, enc('claim', id), 'Claim'),
  faucet: from => send(from, TOKEN, enc('mint', from, toWei(100)), 'Mint test ARB')
};
async function ensureFunds(from, amt) {
  const b = await chain.balance(from);
  if (b >= amt) return;
  if (CHAIN !== 421614) throw new Error(`You need ${fa(amt)} ARB (have ${fa(b)})`);
  toast('Minting 100 test ARB to your wallet…');
  await chain.faucet(from);
}

// ───────────────────────── payout math (mirrors ArcadiaWager.sol) ─────────────────────────
function payout(m, outcome, my = {}) {
  // outcome: 0 = A wins, 1 = B wins, null = draw/abandon
  const fee = m.fee || FEE, stake = +m.stake || 0, pA = +m.poolA || 0, pB = +m.poolB || 0, total = pA + pB;
  const pot = 2 * stake, potFee = r6(pot * fee / BPS);
  const o = { pot, potFee, winner: r6(pot - potFee), total, betFee: 0, net: total, refund: false, betsRefund: false, mine: 0, fee };
  if (outcome !== 0 && outcome !== 1) { o.refund = true; o.winner = 0; o.potFee = 0; o.mine = (my.seat === 0 || my.seat === 1 ? stake : 0) + (my.betA || 0) + (my.betB || 0); return o; }
  const winPool = outcome === 0 ? pA : pB;
  if (winPool > 0) { o.betFee = r6(total * fee / BPS); o.net = r6(total - o.betFee); }
  else o.betsRefund = true;
  if (my.seat === outcome) o.mine += o.winner;
  const pr = outcome === 0 ? (my.betA || 0) : (my.betB || 0);
  if (o.betsRefund) o.mine += (my.betA || 0) + (my.betB || 0);
  else if (pr > 0) o.mine += r6(pr * o.net / winPool);
  o.mine = r6(o.mine);
  return o;
}
const odds = (m, side) => { const t = (+m.poolA || 0) + (+m.poolB || 0), s = side === 0 ? +m.poolA || 0 : +m.poolB || 0; return s > 0 ? (t * (1 - (m.fee || FEE) / BPS)) / s : null; };
const quoteSim = (m, side, amt) => { const t = (+m.poolA || 0) + (+m.poolB || 0) + amt, s = (side === 0 ? +m.poolA || 0 : +m.poolB || 0) + amt; return amt * (t * (1 - (m.fee || FEE) / BPS)) / s; };

// ───────────────────────── market index ─────────────────────────
const market = {
  data: {}, subs: new Set(), es: null,
  put(code, v) {
    if (!code) return;
    const e = { ...(this.data[code] || {}), ...v, code, ts: Date.now() };
    this.data[code] = e;
    if (DB) fetch(`${DB}/arcadia/market/${code}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e) }).catch(() => { });
    else { const all = store.get('market', {}); all[code] = e; store.set('market', all); }
    this.emit();
  },
  emit() { this.subs.forEach(f => { try { f(); } catch (e) { console.error(e); } }); },
  start() {
    if (this.started) return; this.started = true;
    if (!DB) {
      this.data = store.get('market', {});
      addEventListener('storage', e => { if (e.key === P + 'market') { this.data = store.get('market', {}); this.emit(); } });
      return;
    }
    const open = () => {
      try { this.es = new EventSource(`${DB}/arcadia/market.json`); } catch { return; }
      const h = ev => {
        let d; try { d = JSON.parse(ev.data); } catch { return; } if (!d) return;
        const parts = d.path.split('/').filter(Boolean);
        if (!parts.length) { if (ev.type === 'put') this.data = d.data || {}; else Object.assign(this.data, d.data || {}); }
        else if (parts.length === 1) { if (d.data == null) delete this.data[parts[0]]; else this.data[parts[0]] = ev.type === 'patch' ? { ...(this.data[parts[0]] || {}), ...d.data } : d.data; }
        else if (this.data[parts[0]]) this.data[parts[0]][parts[1]] = d.data;
        this.emit();
      };
      this.es.addEventListener('put', h); this.es.addEventListener('patch', h);
      this.es.onerror = () => { try { this.es.close(); } catch { } setTimeout(open, 4000); };
    };
    open();
  }
};

// ───────────────────────── room context ─────────────────────────
const CTX = new WeakMap();
function ctx(room) {
  let c = CTX.get(room);
  if (c) return c;
  c = { room, log: (room.history || []).slice(), k: 0, subs: new Set(), match: null, panel: null };
  CTX.set(room, c);
  room.on('*', (d, m) => { c.log.push(m); c.subs.forEach(f => f(m)); onRoomMsg(c, m); });
  setTimeout(() => { c.log.forEach(m => onRoomMsg(c, m, true)); }, 0);
  return c;
}
function waitMsg(c, pred, ms = 180000) {
  return new Promise(res => {
    const hit = c.log.find(pred); if (hit) return res(hit);
    let t; const f = m => { if (pred(m)) { c.subs.delete(f); clearTimeout(t); res(m); } };
    c.subs.add(f); t = setTimeout(() => { c.subs.delete(f); res(null); }, ms);
  });
}
const betsFor = (c, id) => c.log.filter(m => m.t === 'bet' && m.data && String(m.data.matchId) === String(id));
function pools(c, mt) {
  if (mt.live && mt.chain) return { poolA: mt.chain.poolA, poolB: mt.chain.poolB };
  let a = 0, b = 0; betsFor(c, mt.id).forEach(m => { if (m.data.side === 0) a += +m.data.amount; else b += +m.data.amount; });
  return { poolA: r6(a), poolB: r6(b) };
}
function onRoomMsg(c, m, replay) {
  if (!m || !m.data) return;
  if (m.t === 'stake-match') {
    const d = m.data;
    c.match = { id: String(d.matchId), stake: +d.stake, closes: +d.closes, live: !!d.live, fee: d.fee || FEE, r: d.r, code: c.room.code, game: c.room.game, players: (c.room.players || []).map(p => p && p.name), token: 'ARB' };
    REG[c.match.id] = { ...c.match, ctx: c };
    const over = c.log.some(x => x.t === 'result' && x.data && String(x.data.matchId) === String(d.matchId));
    if (c.room.seat === 'spec' && !kids() && !over) specPanel(c);
    if (c.match.live) pollChain(c);
  }
  if (m.t === 'bet' && c.match && String(m.data.matchId) === c.match.id) { refreshPanels(c); if (c.room.seat === 0) pushMarket(c); }
  if (m.t === 'result' && c.match && String(m.data.matchId) === c.match.id && c.room.seat === 'spec' && !replay && !c.resultShown) {
    c.resultShown = true;
    const mine = BOOK.filter(b => b.matchId === c.match.id && b.role === 'bettor');
    if (c.panel) { c.panel.remove(); c.panel = null; }
    if (mine.length) payoutScreen(REG[c.match.id], m.data.winner, 'spec');
    else toast(`Result: ${m.data.winner === 0 || m.data.winner === 1 ? (c.match.players[m.data.winner] || 'Player') + ' wins' : 'draw, bets refunded'}`);
  }
}
async function pollChain(c) {
  if (c.polling || !c.match || !liveOK()) return; c.polling = true;
  while (c.match && c.match.live && !c.room.closed) {
    try { c.match.chain = await chain.getMatch(c.match.id); if (REG[c.match.id]) REG[c.match.id].chain = c.match.chain; refreshPanels(c); if (c.room.seat === 0) pushMarket(c); } catch { }
    await new Promise(r => setTimeout(r, 5000));
  }
  c.polling = false;
}
function pushMarket(c, extra = {}) {
  const mt = c.match, pl = (c.room.players || []).map(p => p && p.name);
  const base = { game: c.room.game, title: c.title || c.room.game, players: pl, status: 'live' };
  if (mt) Object.assign(base, { matchId: mt.id, stake: mt.stake, live: mt.live, closes: mt.closes, ...pools(c, mt), status: 'betting' });
  market.put(c.room.code, { ...base, ...extra });
}
// Track every room ArcadiaNet hands out, so spectators get the bet panel without the game doing anything.
function patchNet() {
  const N = window.ArcadiaNet; if (!N || N.__wager) return; N.__wager = true;
  const L = N.lobby, K = N.connect;
  N.lobby = async o => { const r = await L(o); if (r) { const c = ctx(r); c.title = o && o.title; } return r; };
  if (K) N.connect = async (...a) => { const r = await K(...a); if (r) ctx(r); return r; };
}

// ───────────────────────── UI primitives ─────────────────────────
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function modal(html, cls = '') {
  const w = el(`<div class="aw-scrim"><div class="aw-card ${cls}">${html}</div></div>`);
  document.body.appendChild(w); return w;
}
const STAKES = [1, 5, 10, 25];
const vs = (players, sub = ['Player A', 'Player B']) => `<div class="aw-vs"><div class="aw-pl a"><span class="aw-dot"></span><b>${esc(players[0] || 'Player 1')}</b><small>${sub[0]}</small></div><i>vs</i><div class="aw-pl b"><span class="aw-dot"></span><b>${esc(players[1] || 'Player 2')}</b><small>${sub[1]}</small></div></div>`;
function steps(list) { return `<ol class="aw-steps">${list.map(([t, s]) => `<li class="${s}"><span></span>${esc(t)}</li>`).join('')}</ol>`; }

// Stake picker shared by online host + same-device. Resolves amount or 0 (skip).
function pickStake(card, { title, players, sub, note, live, wait }) {
  return new Promise(res => {
    let amt = 5;
    const draw = () => {
      card.innerHTML = `<div class="aw-kick">${esc(title)} · PvP</div><h3 class="aw-h">Put ARB on it?</h3>
        ${vs(players, sub)}
        <div class="aw-lbl">Stake per player</div>
        <div class="aw-chips">${STAKES.map(s => `<button data-s="${s}" class="${s === amt ? 'on' : ''}">${s}<small>ARB</small></button>`).join('')}</div>
        <div class="aw-sum"><span>Winner takes</span><b>${arb(payout({ stake: amt }, 0).winner)}</b></div>
        <div class="aw-fine">Pot ${fa(amt * 2)} ARB, 2.5% fee. Spectators can back either side for ${WINDOW / 60} minutes. ${note || ''}</div>
        <div class="aw-acts"><button class="aw-btn ghost" data-skip>Play for free</button><button class="aw-btn gold" data-go>${wait ? 'Offer' : 'Stake'} ${fa(amt)} ARB</button></div>
        <div class="aw-meta">${live ? `<span class="aw-live"></span>Onchain · ArcadiaWager on Arbitrum` : `<span class="aw-demo">DEMO</span>Simulated ARB · balance <b class="aw-bal">${arb(BAL)}</b>`}</div>`;
      card.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { amt = +b.dataset.s; sfx('click'); draw(); });
      card.querySelector('[data-skip]').onclick = () => { sfx('click'); res(0); };
      card.querySelector('[data-go]').onclick = () => { if (!live && amt > BAL) { sfx('error'); return toast('Not enough demo ARB'); } sfx('coin'); res(amt); };
    };
    draw();
  });
}

// ───────────────────────── ONLINE ─────────────────────────
const REG = {};   // matchId -> match (+ctx)
async function online({ room, game, title, players } = {}) {
  if (!room || kids()) return null;
  patchNet();
  const c = ctx(room); c.title = title || c.title || game;
  const r = c.k++;
  const seat = room.seat;
  if (seat === 'spec') return null;
  players = players || (room.players || []).map(p => p && p.name);
  const w = modal('', 'aw-stake'); const card = w.firstChild;
  const close = () => w.remove();
  const otherLeft = waitMsg(c, m => m.t === 'leave' && m.seat !== seat && !m.mine, 600000);
  try {
    let amount, live, peer;
    if (seat === 0) {
      pushMarket(c, { status: 'live', stake: 0 });
      live = liveOK();
      amount = await pickStake(card, { title: c.title, players, sub: ['You', 'Opponent'], live, wait: true });
      if (!amount) { room.send('stake-skip', { r }); close(); return null; }
      let me = null;
      if (live) { try { me = await address(); } catch (e) { toast(e.message); live = false; } }
      room.send('stake-offer', { r, amount, live, addr: me });
      card.innerHTML = `<div class="aw-kick">${esc(c.title)}</div><h3 class="aw-h">Waiting for ${esc(players[1] || 'opponent')}</h3>${vs(players, ['You', 'Opponent'])}
        <div class="aw-big">${arb(amount)}<small>stake each</small></div><div class="aw-wait"><span class="aw-pulse"></span>They are reviewing your offer…</div>
        <div class="aw-acts"><button class="aw-btn ghost" data-skip>Cancel, play free</button></div>`;
      const cancel = new Promise(res => card.querySelector('[data-skip]').onclick = () => res('cancel'));
      const reply = await Promise.race([waitMsg(c, m => (m.t === 'stake-accept' || m.t === 'stake-skip') && m.data && m.data.r === r && m.seat === 1), cancel, otherLeft.then(() => 'left')]);
      if (!reply || reply === 'cancel' || reply === 'left' || reply.t === 'stake-skip') {
        if (reply === 'cancel') room.send('stake-skip', { r });
        toast(reply && reply.t === 'stake-skip' ? 'Opponent chose free play' : 'Playing for free'); close(); return null;
      }
      peer = reply.data.addr;
    } else {
      card.innerHTML = `<div class="aw-kick">${esc(c.title)} · PvP</div><h3 class="aw-h">Agreeing the stakes</h3>${vs(players, ['Host', 'You'])}
        <div class="aw-wait"><span class="aw-pulse"></span>${esc(players[0] || 'Host')} is choosing a stake…</div><div class="aw-acts"><button class="aw-btn ghost" data-skip>Play for free</button></div>`;
      const skipBtn = new Promise(res => card.querySelector('[data-skip]').onclick = () => res('skip'));
      const offer = await Promise.race([waitMsg(c, m => (m.t === 'stake-offer' || m.t === 'stake-skip') && m.data && m.data.r === r && m.seat === 0), skipBtn, otherLeft.then(() => 'left')]);
      if (!offer || offer === 'skip' || offer === 'left' || offer.t === 'stake-skip') { if (offer === 'skip') room.send('stake-skip', { r }); close(); return null; }
      amount = +offer.data.amount; live = !!offer.data.live; peer = offer.data.addr;
      const ok = await new Promise(res => {
        card.innerHTML = `<div class="aw-kick">${esc(c.title)} · Stake offer</div><h3 class="aw-h">${esc(players[0] || 'Host')} offers a staked match</h3>${vs(players, ['Host', 'You'])}
          <div class="aw-big">${arb(amount)}<small>stake each · winner takes ${fa(payout({ stake: amount }, 0).winner)} ARB</small></div>
          <div class="aw-fine">${live ? 'Real ARB, escrowed by the ArcadiaWager contract on Arbitrum. Draws and abandoned matches refund in full.' : 'Demo mode: simulated ARB from your demo balance.'}</div>
          <div class="aw-acts"><button class="aw-btn ghost" data-no>Play for free</button><button class="aw-btn gold" data-yes>Accept ${fa(amount)} ARB</button></div>
          <div class="aw-meta">${live ? '<span class="aw-live"></span>Onchain' : `<span class="aw-demo">DEMO</span>Balance <b class="aw-bal">${arb(BAL)}</b>`}</div>`;
        card.querySelector('[data-no]').onclick = () => res(false);
        card.querySelector('[data-yes]').onclick = () => { if (!live && amount > BAL) { sfx('error'); toast('Not enough demo ARB'); return; } res(true); };
      });
      if (!ok) { room.send('stake-skip', { r }); close(); return null; }
      let me = null;
      if (live) { try { me = await address(); } catch (e) { toast(e.message); room.send('stake-skip', { r }); close(); return null; } }
      room.send('stake-accept', { r, addr: me });
    }
    // ── fund
    const st = { agree: 'done', create: 'doing', fund: '', other: '' };
    const paint = (msg = '') => {
      card.innerHTML = `<div class="aw-kick">${esc(c.title)}</div><h3 class="aw-h">Locking the stakes</h3>
        <div class="aw-big">${arb(amount * 2)}<small>total pot</small></div>
        ${steps([['Stake agreed', st.agree], [live ? 'Match created onchain' : 'Match opened', st.create], [live ? 'Approve + deposit your ARB' : 'Your stake escrowed', st.fund], ['Opponent stake escrowed', st.other]])}
        <div class="aw-err">${esc(msg)}</div><div class="aw-acts"><button class="aw-btn ghost" data-x>Abort, play free</button></div>`;
      card.querySelector('[data-x]').onclick = () => { abort = true; room.send('stake-skip', { r }); close(); resolveAbort(); };
    };
    let abort = false, resolveAbort; const aborted = new Promise(res => resolveAbort = res);
    paint();
    let mid, closes;
    const me = live ? await address(false) : null;
    if (seat === 0) {
      if (live) { mid = await chain.create(me, me, peer, amount); const g = await chain.getMatch(mid); closes = g.closes; }
      else { mid = `demo-${room.code}-${r}`; closes = Math.floor(now() + WINDOW); }
      room.send('stake-match', { r, matchId: mid, stake: amount, closes, live, fee: FEE });
    } else {
      const sm = await Promise.race([waitMsg(c, m => m.t === 'stake-match' && m.data && m.data.r === r), aborted, otherLeft]);
      if (!sm || abort || sm.t !== 'stake-match') { close(); return null; }
      mid = String(sm.data.matchId); closes = sm.data.closes;
    }
    if (abort) return null;
    st.create = 'done'; st.fund = 'doing'; paint();
    if (live) { await ensureFunds(me, amount); await chain.approve(me, amount); await chain.deposit(me, mid); }
    else setBal(BAL - amount);
    BOOK.push({ matchId: mid, code: room.code, game, title: c.title, players, role: 'player', seat, amount, live, ts: Date.now(), status: 'open' }); saveBook();
    room.send('stake-funded', { r, matchId: mid });
    st.fund = 'done'; st.other = 'doing'; paint();
    const other = await Promise.race([waitMsg(c, m => m.t === 'stake-funded' && m.data && m.data.r === r && m.seat === 1 - seat), aborted, otherLeft]);
    if (abort) return null;
    if (!other || other.t !== 'stake-funded') { close(); toast('Opponent did not fund. Your stake is refundable from Market > My bets.'); return null; }
    st.other = 'done'; paint(); sfx('win');
    await new Promise(res => setTimeout(res, 700));
    close();
    const mt = c.match || { id: String(mid) };
    Object.assign(mt, { id: String(mid), stake: amount, token: 'ARB', live, closes, code: room.code, game, players, seat, label: `${fa(amount)} ARB each · pot ${fa(amount * 2)} ARB` });
    c.match = mt; REG[mt.id] = { ...mt, ctx: c }; ACTIVE = REG[mt.id];
    if (seat === 0) pushMarket(c);
    floatChip();
    return { id: mt.id, stake: amount, token: 'ARB', label: mt.label, live, pool: pools(c, mt) };
  } catch (e) {
    console.warn('wager', e); close(); toast('Stake failed: ' + (e && (e.message || e.code) || 'error').toString().slice(0, 90));
    try { room.send('stake-skip', { r }); } catch { }
    return null;
  }
}

// ───────────────────────── spectator betting panel ─────────────────────────
function specPanel(c) {
  if (c.panel || !c.match) return;
  const mt = c.match;
  const p = el(`<div class="aw-spec"><button class="aw-spec-bar" data-tg><span class="aw-live"></span><b>Back a player</b><span class="aw-spec-pool"></span><span class="aw-car">▴</span></button><div class="aw-spec-body"></div></div>`);
  document.body.appendChild(p); c.panel = p;
  let side = 0, amt = 5, open = innerWidth > 900;
  p.classList.toggle('open', open);
  p.querySelector('[data-tg]').onclick = () => { open = !open; p.classList.toggle('open', open); };
  const body = p.querySelector('.aw-spec-body');
  c.paint = () => {
    const pl = pools(c, mt), m = { ...mt, ...pl }, t = pl.poolA + pl.poolB, left = mt.closes - now(), shut = left <= 0;
    const pct = t ? Math.round(pl.poolA / t * 100) : 50;
    p.querySelector('.aw-spec-pool').innerHTML = `${arb(t)} · ${shut ? 'closed' : mmss(left)}`;
    const feed = betsFor(c, mt.id).slice(-4).reverse();
    const est = mt.live ? null : quoteSim(m, side, amt);
    body.innerHTML = `<div class="aw-board">
        ${[0, 1].map(s => { const o = odds(m, s); return `<button class="aw-side ${s ? 'b' : 'a'} ${side === s ? 'on' : ''}" data-side="${s}"><small>${esc(mt.players[s] || (s ? 'Player B' : 'Player A'))}</small><b>${o ? o.toFixed(2) + '×' : '—'}</b><span>${arb(s ? pl.poolB : pl.poolA)}</span></button>`; }).join('')}
      </div>
      <div class="aw-split"><i style="width:${pct}%"></i></div>
      <div class="aw-chips sm">${[1, 5, 10, 25].map(s => `<button data-a="${s}" class="${s === amt ? 'on' : ''}">${s}</button>`).join('')}</div>
      <button class="aw-btn gold full" data-bet ${shut ? 'disabled' : ''}>${shut ? 'Betting closed' : `Back ${esc(mt.players[side] || 'player')} · ${fa(amt)} ARB`}</button>
      <div class="aw-fine c">${shut ? 'Waiting for the result.' : `Returns about <b class="aw-est">${est != null ? fa(est) : '…'} ARB</b> if they win · closes in ${mmss(left)}`}</div>
      ${feed.length ? `<div class="aw-feed">${feed.map(f => `<div><span class="${f.data.side ? 'b' : 'a'}">●</span>${esc(f.data.name || 'Spectator')}<em>${esc(mt.players[f.data.side] || '')}</em><b>${fa(f.data.amount)}</b></div>`).join('')}</div>` : ''}
      <div class="aw-meta">${mt.live ? '<span class="aw-live"></span>Onchain pools' : `<span class="aw-demo">DEMO</span><b class="aw-bal">${arb(BAL)}</b>`}</div>`;
    body.querySelectorAll('[data-side]').forEach(b => b.onclick = () => { side = +b.dataset.side; sfx('click'); c.paint(); });
    body.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { amt = +b.dataset.a; sfx('click'); c.paint(); });
    body.querySelector('[data-bet]').onclick = () => placeBet(c, side, amt);
    if (mt.live && !shut) chain.quote(mt.id, side, amt).then(q => { const e = body.querySelector('.aw-est'); if (e) e.textContent = fa(q) + ' ARB'; }).catch(() => { });
  };
  c.paint();
  c.timer = setInterval(() => { if (c.room.closed) { p.remove(); c.panel = null; } if (!document.body.contains(p)) return clearInterval(c.timer); c.paint(); }, 1000);
}
function refreshPanels(c) { if (c.paint) c.paint(); updChips(); }
async function placeBet(c, side, amt) {
  const mt = c.match; if (!mt) return;
  if (mt.closes - now() <= 0) return toast('Betting closed');
  let name = 'Spectator'; try { name = SH().state().name || name; } catch { }
  try {
    if (mt.live) {
      const me = await address();
      toast('Confirm in your wallet…');
      await ensureFunds(me, amt); await chain.approve(me, amt); await chain.bet(me, mt.id, side, amt);
    } else {
      if (amt > BAL) { sfx('error'); return toast('Not enough demo ARB'); }
      setBal(BAL - amt);
    }
    c.room.send('bet', { matchId: mt.id, side, amount: amt, name });
    const ex = BOOK.find(b => b.matchId === mt.id && b.role === 'bettor' && b.side === side);
    if (ex) ex.amount = r6(ex.amount + amt);
    else BOOK.push({ matchId: mt.id, code: c.room.code, game: c.room.game, title: c.title || c.room.game, players: mt.players, role: 'bettor', side, amount: amt, live: mt.live, ts: Date.now(), status: 'open' });
    saveBook(); sfx('coin'); toast(`Backed ${mt.players[side] || 'player'} with ${fa(amt)} ARB`);
    if (mt.live) pollChain(c);
  } catch (e) { sfx('error'); toast('Bet failed: ' + String(e.message || e).slice(0, 90)); }
}

// ───────────────────────── live pool chip ─────────────────────────
let ACTIVE = null;
function chipHTML() {
  const m = ACTIVE; if (!m) return '';
  const pl = m.ctx ? pools(m.ctx, m) : { poolA: m.poolA || 0, poolB: m.poolB || 0 };
  return `<span class="aw-live"></span><span class="aw-chip-t">Pot</span><b>${fa(m.stake * 2 + pl.poolA + pl.poolB)}</b><span class="aw-u">ARB</span>`;
}
function chip(host) {
  if (!ACTIVE) return null;
  const c = el(`<div class="aw-chip in">${chipHTML()}</div>`);
  (host || document.body).appendChild(c);
  removeFloat();
  return c;
}
let floatT = null;
function floatChip() { clearTimeout(floatT); floatT = setTimeout(() => { if (!ACTIVE || document.querySelector('.aw-chip') || !document.querySelector('#stage.on')) return; document.body.appendChild(el(`<div class="aw-chip aw-float">${chipHTML()}</div>`)); }, 1200); }
function removeFloat() { document.querySelectorAll('.aw-float').forEach(e => e.remove()); }
function updChips() { document.querySelectorAll('.aw-chip').forEach(e => e.innerHTML = chipHTML()); }
setInterval(() => { if (ACTIVE && ACTIVE.ctx && !ACTIVE.live) updChips(); }, 2000);

// ───────────────────────── SETTLE + payout screen ─────────────────────────
async function settle(match, winner) {
  const id = String(match && typeof match === 'object' ? match.id : match);
  const m = REG[id]; if (!m) return;
  winner = winner === 0 || winner === 1 ? winner : null;
  removeFloat(); if (ACTIVE && ACTIVE.id === id) ACTIVE = null;
  if (m.settled) return; m.settled = true;
  if (m.ctx && (m.seat === 0 || m.seat === 1)) {
    try { m.ctx.room.send('result', { matchId: id, winner }); } catch { }
    if (m.seat === 0) pushMarket(m.ctx, { status: 'settled', winner });
  }
  if (m.sim) clearInterval(m.sim);
  return payoutScreen(m, winner, m.seat);
}
function myPos(id) {
  const my = { seat: null, betA: 0, betB: 0 };
  BOOK.filter(b => b.matchId === id).forEach(b => { if (b.role === 'player') my.seat = b.seat; else if (b.side === 0) my.betA += b.amount; else my.betB += b.amount; });
  return my;
}
function payoutScreen(m, winner, seat) {
  return new Promise(res => {
    const pl = m.ctx ? pools(m.ctx, m) : { poolA: m.poolA || 0, poolB: m.poolB || 0 };
    const mm = { ...m, ...pl }, my = myPos(m.id), o = payout(mm, winner, my);
    const names = m.players || ['Player A', 'Player B'];
    const head = winner == null ? 'Draw · full refund' : `${esc(names[winner] || 'Player')} wins`;
    const youWon = winner != null && my.seat === winner;
    const rows = winner == null ? [
      ['Player stakes returned', fa(o.pot), ''], ['Bets returned', fa(o.total), ''], ['Fee', '0', 'muted']
    ] : [
      ['Players\' pot', fa(o.pot), ''], ['Fee 2.5%', '−' + fa(o.potFee), 'muted'], [`${esc(names[winner])} receives`, fa(o.winner), 'hi'],
      ['Betting pool', fa(o.total), ''],
      ...(o.betsRefund ? [['Nobody backed the winner', 'refunded', 'muted']] : [['Fee 2.5%', '−' + fa(o.betFee), 'muted'], ['Shared pro rata by winning backers', fa(o.net), 'hi']])
    ];
    const w = modal(`<div class="aw-pay ${youWon || (o.mine > 0 && winner != null) ? 'won' : ''}">
      <div class="aw-kick">${esc(m.title || m.game || 'Match')} · ${m.live ? 'Onchain settlement' : 'Demo settlement'}</div>
      <h3 class="aw-h">${head}</h3>
      <div class="aw-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="tr"/><circle cx="60" cy="60" r="52" class="pr" pathLength="100"/></svg><div><small>Your return</small><b class="aw-count" data-v="${o.mine}">0</b><span class="aw-u">ARB</span></div></div>
      <div class="aw-rows">${rows.map(([a, b, cl], i) => `<div class="${cl}" style="--i:${i}"><span>${a}</span><b>${b}${/\d/.test(b) ? ' <span class="aw-u">ARB</span>' : ''}</b></div>`).join('')}</div>
      <div class="aw-err" data-st></div>
      <div class="aw-acts"><button class="aw-btn ghost" data-x>Close</button>${o.mine > 0 ? `<button class="aw-btn gold" data-claim>Claim ${fa(o.mine)} ARB</button>` : ''}</div></div>`, 'aw-paycard');
    const card = w.firstChild;
    const cnt = card.querySelector('.aw-count'), t0 = performance.now();
    (function tick(t) { const k = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - k, 3); cnt.textContent = fa(o.mine * e); if (k < 1 && w.isConnected) requestAnimationFrame(tick); })(t0);
    requestAnimationFrame(() => card.classList.add('go'));
    if (o.mine > 0 && winner != null) { sfx('win'); try { SH().confetti && SH().confetti(90); } catch { } } else sfx(winner == null ? 'pop' : 'lose');
    const done = () => { w.remove(); res(); };
    card.querySelector('[data-x]').onclick = done;
    const cb = card.querySelector('[data-claim]');
    // mark book
    BOOK.filter(b => b.matchId === m.id && b.status === 'open').forEach(b => {
      const one = payout(mm, winner, b.role === 'player' ? { seat: b.seat } : { betA: b.side === 0 ? b.amount : 0, betB: b.side === 1 ? b.amount : 0 });
      b.payout = one.mine; b.status = one.mine > 0 ? (winner == null || one.betsRefund && b.role === 'bettor' ? 'refund' : 'won') : 'lost';
    });
    saveBook();
    if (cb) cb.onclick = async () => {
      const stEl = card.querySelector('[data-st]');
      if (!m.live) { claimBook(m.id); setBal(BAL + o.mine); sfx('coin'); toast(`+${fa(o.mine)} ARB claimed`); return done(); }
      cb.disabled = true;
      try {
        const me = await address();
        for (let i = 0; i < 60; i++) {
          const q = await chain.claimable(m.id, me);
          if (q.player + q.bet > 0) { stEl.textContent = 'Confirm the claim in your wallet…'; await chain.claim(me, m.id); claimBook(m.id); toast(`Claimed ${fa(q.player + q.bet)} ARB`); sfx('coin'); return done(); }
          stEl.textContent = 'Waiting for the resolver to settle onchain…';
          await new Promise(r => setTimeout(r, 4000));
        }
        stEl.textContent = 'Not settled yet. Claim later from Market > My bets.'; cb.disabled = false;
      } catch (e) { stEl.textContent = String(e.message || e).slice(0, 100); cb.disabled = false; }
    };
  });
}
function claimBook(id) { BOOK.filter(b => b.matchId === id && (b.status === 'won' || b.status === 'refund' || b.status === 'open')).forEach(b => b.status = 'claimed'); saveBook(); refreshMarket(); }

// ───────────────────────── SAME-DEVICE open() (simulated) ─────────────────────────
const BOTS = ['kemi.arb', 'tobi', '0xFola', 'ade_w', 'zainab', 'chuks', 'ngozi.eth', 'mide', 'yemi', 'bayo', 'amaka', 'segun'];
function open({ game, players } = {}) {
  if (kids()) return Promise.resolve(null);
  players = players || ['Player 1', 'Player 2'];
  const title = (() => { try { const g = (window.ArcadeGames.list || []).find(x => x.id === game); return g ? g.title : game; } catch { return game; } })();
  const w = modal('', 'aw-stake'); const card = w.firstChild;
  return pickStake(card, { title, players, sub: ['Player A', 'Player B'], live: false, note: 'Pass & play stakes use simulated ARB.' }).then(amount => {
    if (!amount) { w.remove(); return null; }
    setBal(BAL - amount);
    const id = 'local-' + Date.now().toString(36);
    const m = { id, stake: amount, token: 'ARB', live: false, game, title, players, seat: 0, poolA: 0, poolB: 0, fee: FEE, feed: [], closes: now() + 20, hist: [50] };
    REG[id] = m;
    BOOK.push({ matchId: id, code: '', game, title, players, role: 'player', seat: 0, amount, live: false, ts: Date.now(), status: 'open' }); saveBook();
    return new Promise(res => {
      const bot = () => { const side = Math.random() < 0.52 ? 0 : 1, a = [1, 2, 2, 5, 5, 10, 25][(Math.random() * 7) | 0]; m[side ? 'poolB' : 'poolA'] = r6(m[side ? 'poolB' : 'poolA'] + a); m.feed.unshift({ name: BOTS[(Math.random() * BOTS.length) | 0], side, amount: a }); const t = m.poolA + m.poolB; m.hist.push(t ? m.poolA / t * 100 : 50); };
      for (let i = 0; i < 4; i++) bot();
      const paint = () => {
        const left = m.closes - now(), t = m.poolA + m.poolB, pct = t ? m.poolA / t * 100 : 50;
        const spark = m.hist.slice(-24).map((v, i, a) => `${(i / Math.max(1, a.length - 1)) * 100},${40 - v * 0.4}`).join(' ');
        card.innerHTML = `<div class="aw-kick">${esc(title)} · Betting window</div><h3 class="aw-h">Spectators are backing a side</h3>
          ${vs(players)}
          <div class="aw-board">${[0, 1].map(s => { const o = odds(m, s); return `<div class="aw-side ${s ? 'b' : 'a'}"><small>${esc(players[s])}</small><b>${o ? o.toFixed(2) + '×' : '—'}</b><span>${arb(s ? m.poolB : m.poolA)}</span><em>10 ARB returns ${fa(quoteSim(m, s, 10))}</em></div>`; }).join('')}</div>
          <div class="aw-split"><i style="width:${pct}%"></i></div>
          <svg class="aw-spark" viewBox="0 0 100 40" preserveAspectRatio="none"><polyline points="${spark}"/></svg>
          <div class="aw-feed">${m.feed.slice(0, 4).map(f => `<div><span class="${f.side ? 'b' : 'a'}">●</span>${esc(f.name)}<em>${esc(players[f.side])}</em><b>${fa(f.amount)}</b></div>`).join('')}</div>
          <div class="aw-sum"><span>Total pot</span><b>${arb(amount * 2 + t)}</b></div>
          <div class="aw-acts"><button class="aw-btn gold full" data-go>Start match · closes ${mmss(left)}</button></div>
          <div class="aw-meta"><span class="aw-demo">DEMO</span>Simulated spectators and ARB</div>`;
        card.querySelector('[data-go]').onclick = finish;
        if (left <= 0) finish();
      };
      let done = false;
      const iv = setInterval(() => { if (Math.random() < 0.6) bot(); paint(); }, 900);
      function finish() { if (done) return; done = true; clearInterval(iv); w.remove(); sfx('power'); ACTIVE = m; floatChip(); res({ id, stake: amount, token: 'ARB', label: `${fa(amount)} ARB each · pot ${fa(amount * 2)} ARB`, pool: { a: m.poolA, b: m.poolB, total: m.poolA + m.poolB } }); }
      paint();
    });
  });
}

// ───────────────────────── MARKET view (hub nav) ─────────────────────────
let MV = null;
function refreshMarket() { if (MV && MV.isConnected) paintMarket(MV); }
market.subs.add(refreshMarket);
setInterval(refreshMarket, 1000);
function inviteLink(code, game) { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('join', code); u.searchParams.set('g', game); return u.toString(); }
function marketView() {
  market.start();
  MV = el(`<div class="view aw-market"></div>`);
  MV._tab = 'live';
  paintMarket(MV);
  return MV;
}
function paintMarket(v) {
  if (v._busy) return;
  const t = Date.now();
  const rows = Object.values(market.data || {}).filter(e => e && e.game && t - (e.ts || 0) < (e.status === 'settled' ? 3600e3 : 6 * 3600e3))
    .sort((a, b) => (a.status === 'settled') - (b.status === 'settled') || (b.ts || 0) - (a.ts || 0)).slice(0, 30);
  const live = rows.filter(e => e.status !== 'settled'), done = rows.filter(e => e.status === 'settled');
  const vol = live.reduce((s, e) => s + (+e.stake || 0) * 2 + (+e.poolA || 0) + (+e.poolB || 0), 0);
  const tab = v._tab;
  const open = BOOK.filter(b => b.status === 'open').length, claim = BOOK.filter(b => b.status === 'won' || b.status === 'refund');
  const card = e => {
    const tot = (+e.poolA || 0) + (+e.poolB || 0), pct = tot ? Math.round((+e.poolA || 0) / tot * 100) : 50, left = (e.closes || 0) - now();
    const st = e.status === 'settled' ? `<span class="aw-pill">Settled · ${e.winner === 0 || e.winner === 1 ? esc((e.players || [])[e.winner] || '') + ' won' : 'draw'}</span>`
      : e.matchId ? (left > 0 ? `<span class="aw-pill hot"><span class="aw-live"></span>Betting · ${mmss(left)}</span>` : `<span class="aw-pill"><span class="aw-live"></span>In play</span>`) : `<span class="aw-pill"><span class="aw-live"></span>Live · free play</span>`;
    const o = s => { const x = odds({ ...e }, s); return x ? x.toFixed(2) + '×' : '—'; };
    return `<div class="aw-mrow"><div class="aw-mtop"><span class="aw-game">${esc(e.title || e.game)}</span>${st}${e.live ? '<span class="aw-pill gold">Onchain</span>' : ''}</div>
      <div class="aw-mvs"><div class="a"><b>${esc((e.players || [])[0] || 'Host')}</b><small>${e.matchId ? o(0) : ''}</small></div><i>vs</i><div class="b"><b>${esc((e.players || [])[1] || 'Waiting…')}</b><small>${e.matchId ? o(1) : ''}</small></div></div>
      ${e.matchId ? `<div class="aw-split"><i style="width:${pct}%"></i></div><div class="aw-mstats"><span>Stake <b>${fa(e.stake)}</b></span><span>Bets <b>${fa(tot)}</b></span><span>Pot <b>${fa(e.stake * 2 + tot)}</b> ARB</span></div>` : ''}
      ${e.status !== 'settled' ? `<button class="aw-btn ${e.matchId && left > 0 ? 'gold' : 'ghost'} full" data-watch="${esc(e.code)}" data-g="${esc(e.game)}">${e.matchId && left > 0 ? 'Watch &amp; bet' : 'Watch'}</button>` : ''}</div>`;
  };
  const bookRow = b => `<div class="aw-brow"><div><b>${esc(b.title || b.game)}</b><small>${b.role === 'player' ? 'Your stake' : 'Backed ' + esc((b.players || [])[b.side] || '')} · ${fa(b.amount)} ARB${b.live ? ' · onchain' : ''}</small></div>
    <span class="aw-st ${b.status}">${({ open: 'Open', won: 'Won', refund: 'Refund', lost: 'Lost', claimed: 'Claimed' })[b.status]}${b.payout && b.status !== 'lost' ? ' ' + fa(b.payout) : ''}</span>
    ${(b.status === 'won' || b.status === 'refund' || (b.status === 'open' && b.live)) ? `<button class="aw-btn gold sm" data-claim="${esc(b.matchId)}">${b.status === 'open' ? 'Check' : 'Claim'}</button>` : ''}</div>`;
  v.innerHTML = `<div class="aw-mhead"><div><div class="aw-kick">ARB Market</div><h2 class="aw-mh">Live PvP market</h2></div>
      <div class="aw-mbal">${liveOK() ? '<span class="aw-live"></span>Arbitrum' : `<span class="aw-demo">DEMO</span><b class="aw-bal">${arb(BAL)}</b>`}</div></div>
    <div class="aw-kpis"><div><small>Live matches</small><b>${live.length}</b></div><div><small>In play</small><b>${fa(vol)}<span class="aw-u">ARB</span></b></div><div><small>Your open</small><b>${open}</b></div></div>
    <div class="aw-tabs"><button data-tab="live" class="${tab === 'live' ? 'on' : ''}">Live</button><button data-tab="mine" class="${tab === 'mine' ? 'on' : ''}">My bets${claim.length ? `<i>${claim.length}</i>` : ''}</button><button data-tab="how" class="${tab === 'how' ? 'on' : ''}">How it works</button></div>
    ${tab === 'live' ? (live.length ? `<div class="aw-grid">${live.map(card).join('')}</div>` : `<div class="aw-empty"><b>No live matches right now</b><span>Start an Online match in Ayo, Draughts, Whot or Ludo. It appears here so others can watch and back a side.</span></div>`)
      + (done.length ? `<div class="aw-sub">Recently settled</div><div class="aw-grid">${done.slice(0, 6).map(card).join('')}</div>` : '')
    : tab === 'mine' ? (BOOK.length ? `<div class="aw-book">${BOOK.slice().reverse().map(bookRow).join('')}</div>` : `<div class="aw-empty"><b>No bets yet</b><span>Watch a live match and back a player.</span></div>`)
    : `<div class="aw-how">${[['Stake', 'Both players lock the same ARB stake in the ArcadiaWager contract. Either can choose free play instead.'], ['Back', `Spectators back Player A or B for ${WINDOW / 60} minutes. Odds are parimutuel: the pool decides the price.`], ['Settle', 'Winner takes both stakes minus 2.5%. Winning backers split the whole betting pool pro rata minus 2.5%.'], ['Refunds', 'Draws, abandoned matches, unfunded matches and matches where nobody backed the winner refund in full.']].map(([a, b], i) => `<div><span>${i + 1}</span><b>${a}</b><p>${b}</p></div>`).join('')}</div>`}
    <p class="aw-foot">${liveOK() ? 'Onchain on Arbitrum. Results are submitted by the ARCADIA resolver.' : LIVE_CFG ? 'Connect a wallet to stake real ARB. Without one, the market runs on demo ARB.' : 'Demo mode: simulated ARB.'} 18+ only. Play responsibly.</p>`;
  v.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { v._tab = b.dataset.tab; sfx('click'); paintMarket(v); });
  v.querySelectorAll('[data-watch]').forEach(b => b.onclick = () => { sfx('click'); location.href = inviteLink(b.dataset.watch, b.dataset.g); });
  v.querySelectorAll('[data-claim]').forEach(b => b.onclick = () => claimFromBook(b.dataset.claim, b));
}
async function claimFromBook(id, btn) {
  const rows = BOOK.filter(b => b.matchId === id);
  if (!rows.length) return;
  if (!rows[0].live) { const amt = rows.reduce((s, b) => s + (b.status === 'won' || b.status === 'refund' ? b.payout || 0 : 0), 0); setBal(BAL + amt); claimBook(id); sfx('coin'); return toast(`+${fa(amt)} ARB claimed`); }
  btn.disabled = true; MV._busy = true;
  try {
    const me = await address(); const q = await chain.claimable(id, me);
    if (q.player + q.bet <= 0) { toast('Nothing to claim yet: the match is not settled'); return; }
    await chain.claim(me, id); claimBook(id); sfx('coin'); toast(`Claimed ${fa(q.player + q.bet)} ARB`);
  } catch (e) { toast(String(e.message || e).slice(0, 90)); }
  finally { MV._busy = false; btn.disabled = false; refreshMarket(); }
}


// ───────────────────────── garage payments (games: ARB Escape) ─────────────────────────
// pay(amount, label) -> {live:true, hash} when paid on-chain in ARB · null when live payments are not configured
//                       (caller falls back to in-game credits) · throws on rejection/failure.
// Live needs config.arbToken + config.garageTreasury + a wallet. On Sepolia, test ARB is minted automatically if short.
const TREASURY = CFG.garageTreasury || '';
const CHARS = C.characters || '';
const payLive = () => !!(TOKEN && TREASURY && eth());
async function pay(amount, label = 'ARB payment') {
  if (!payLive()) return null;
  const from = await address(true);
  await ensureFunds(from, amount);
  toast(`Confirm ${fa(amount)} ARB for ${label} in your wallet`);
  const rc = await send(from, TOKEN, enc('transfer', TREASURY, toWei(amount)), label);
  return { live: true, hash: rc.transactionHash };
}
async function walletBalance() { if (!TOKEN || !eth()) return null; try { const a = await address(false); return chain.balance(a); } catch { return null; } }
// mintNft(typeId, label): free mint (price 0) of an ArcadiaCharacters type, e.g. an ARB Escape car. null when not configured.
async function mintNft(typeId, label = 'Mint NFT') {
  if (!CHARS || !typeId || !eth()) return null;
  const from = await address(true);
  const rc = await send(from, CHARS, enc('buyChar', typeId, 1), label);
  return { live: true, hash: rc.transactionHash, explorer: EXPLORER + '/tx/' + rc.transactionHash };
}

// ───────────────────────── boot ─────────────────────────
patchNet();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', patchNet);
window.ArcadiaWager = {
  available: () => !kids(),
  online, open, settle, chip, marketView,
  pay, mintNft, walletBalance, payLive,
  _state: () => ({ BAL, BOOK, REG, market: market.data, live: liveOK() }),
  _payout: payout
};
})();
