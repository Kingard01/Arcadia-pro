(() => {
  'use strict';

  // =====================================================================
  //  PURE RULES ENGINE (no DOM) — Nigerian Whot
  //  Deck: 54 cards. Circles & Triangles 1-5,7,8,10-14 (12 each),
  //  Crosses & Squares 1,2,3,5,7,10,11,13,14 (9 each), Stars 1-5,7,8 (7),
  //  5 WHOT cards (20). Sources: pagat.com/com/whot.html, en.wikipedia.org/wiki/Whot!
  // =====================================================================
  const R = (() => {
    const SHAPES = ['circle', 'triangle', 'cross', 'square', 'star'];
    const CT = [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14];
    const CS = [1, 2, 3, 5, 7, 10, 11, 13, 14];
    const SUIT_NUMS = { circle: CT, triangle: CT, cross: CS, square: CS, star: [1, 2, 3, 4, 5, 7, 8] };
    const DEFAULT_RULES = { holdOn: true, pickTwo: true, pickThree: true, suspension: true, generalMarket: true, defend: true, lastCard: true, handSize: 5 };
    const makeDeck = () => {
      const d = []; let id = 0;
      for (const s of SHAPES) for (const n of SUIT_NUMS[s]) d.push({ id: id++, s, n });
      for (let i = 0; i < 5; i++) d.push({ id: id++, s: 'whot', n: 20 });
      return d;
    };
    const shuffle = (a, rnd = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    const cardValue = (c) => (c.s === 'whot' ? 20 : c.s === 'star' ? c.n * 2 : c.n);
    const handValue = (h) => h.reduce((t, c) => t + cardValue(c), 0);
    const effectOf = (c, r) => {
      if (c.s === 'whot') return 'whot';
      if (c.n === 1 && r.holdOn) return 'hold';
      if (c.n === 2 && r.pickTwo) return 'pick2';
      if (c.n === 5 && r.pickThree) return 'pick3';
      if (c.n === 8 && r.suspension) return 'suspend';
      if (c.n === 14 && r.generalMarket) return 'market';
      return null;
    };
    const nextIdx = (st, p, k = 1) => { const n = st.players.length; return (((p + k * st.dir) % n) + n) % n; };
    const top = (st) => st.pile[st.pile.length - 1];
    function newRound(nPlayers, rules, rnd = Math.random, first = 0) {
      const r = Object.assign({}, DEFAULT_RULES, rules || {});
      const market = shuffle(makeDeck(), rnd);
      const players = [];
      for (let i = 0; i < nPlayers; i++) players.push({ hand: [] });
      for (let k = 0; k < r.handSize; k++) for (const p of players) p.hand.push(market.pop());
      let idx = market.length - 1;
      while (idx > 0 && effectOf(market[idx], r)) idx--;
      const start = market.splice(idx, 1)[0];
      return { players, market, pile: [start], called: null, pending: null, turn: first % nPlayers, dir: 1, rules: r, over: false, winner: -1, endReason: '', rnd };
    }
    function canPlay(st, c) {
      if (st.pending) return !!st.rules.defend && c.s !== 'whot' && c.n === st.pending.n;
      if (c.s === 'whot') return true;
      if (st.called) return c.s === st.called;
      const t = top(st);
      return c.s === t.s || c.n === t.n;
    }
    const legal = (st, p) => st.players[p].hand.filter((c) => canPlay(st, c));
    function endByMarket(st) {
      if (st.over) return;
      st.over = true; st.endReason = 'market';
      let best = 0, bv = Infinity;
      st.players.forEach((pl, i) => { const v = handValue(pl.hand); if (v < bv) { bv = v; best = i; } });
      st.winner = best;
    }
    function refill(st) {
      if (st.market.length) return true;
      if (st.pile.length <= 1) return false;
      const t = st.pile.pop();
      st.market = shuffle(st.pile, st.rnd || Math.random);
      st.pile = [t];
      return st.market.length > 0;
    }
    function draw(st, p, k) {
      const got = [];
      for (let i = 0; i < k; i++) {
        if (!st.market.length && !refill(st)) { endByMarket(st); break; }
        const c = st.market.pop(); st.players[p].hand.push(c); got.push(c);
      }
      return got;
    }
    function play(st, p, cardId, shape) {
      if (st.over || st.turn !== p) return null;
      const hand = st.players[p].hand;
      const i = hand.findIndex((c) => c.id === cardId);
      if (i < 0) return null;
      const c = hand[i];
      if (!canPlay(st, c)) return null;
      if (c.s === 'whot' && SHAPES.indexOf(shape) < 0) return null;
      hand.splice(i, 1); st.pile.push(c);
      st.called = c.s === 'whot' ? shape : null;
      const eff = effectOf(c, st.rules);
      const res = { card: c, effect: eff, drawn: {}, next: -1, checkUp: false, stacked: !!st.pending };
      if (!hand.length) { st.over = true; st.winner = p; st.endReason = 'checkup'; st.pending = null; res.checkUp = true; return res; }
      let next = nextIdx(st, p);
      if (eff === 'hold') next = p;
      else if (eff === 'pick2' || eff === 'pick3') {
        const add = eff === 'pick2' ? 2 : 3;
        st.pending = { n: c.n, count: (st.pending ? st.pending.count : 0) + add, from: p };
      } else if (eff === 'suspend') next = nextIdx(st, p, 2);
      else if (eff === 'market') {
        for (let q = 0; q < st.players.length; q++) if (q !== p) { res.drawn[q] = draw(st, q, 1); if (st.over) return res; }
        next = p;
      }
      st.turn = next; res.next = next;
      return res;
    }
    function pass(st, p) {
      if (st.over || st.turn !== p) return null;
      let k = 1, penalty = false;
      if (st.pending) { k = st.pending.count; penalty = true; st.pending = null; }
      const got = draw(st, p, k);
      if (!st.over) st.turn = nextIdx(st, p);
      return { drawn: got, penalty, count: k, next: st.turn };
    }
    // ---- CPU brain ----
    function pickShape(rest, lacks) {
      const cnt = { circle: 0, triangle: 0, cross: 0, square: 0, star: 0 };
      for (const c of rest) if (c.s !== 'whot') cnt[c.s] += 1 + cardValue(c) / 40;
      if (lacks) for (const s of lacks) cnt[s] += 1.5;
      let best = 'circle', bv = -1;
      for (const s of SHAPES) if (cnt[s] > bv) { bv = cnt[s]; best = s; }
      return best;
    }
    function aiChoose(st, p, level, mem, rnd = Math.random) {
      const hand = st.players[p].hand;
      const opts = legal(st, p);
      if (!opts.length) return null;
      const nxt = nextIdx(st, p);
      const lacks = level === 'hard' && mem && mem.lacks[nxt] ? mem.lacks[nxt] : null;
      if (level === 'easy') {
        const c = opts[Math.floor(rnd() * opts.length)];
        return { card: c, shape: c.s === 'whot' ? SHAPES[Math.floor(rnd() * 5)] : null };
      }
      const nxtCount = st.players[nxt].hand.length;
      let minOpp = 99;
      st.players.forEach((pl, q) => { if (q !== p) minOpp = Math.min(minOpp, pl.hand.length); });
      let best = null, bs = -Infinity;
      for (const c of opts) {
        const rest = hand.filter((x) => x !== c);
        const e = effectOf(c, st.rules);
        let s = cardValue(c) * 0.25;
        if (!rest.length) s += 1000;
        const follow = rest.filter((x) => x.s === 'whot' || x.s === c.s || x.n === c.n).length;
        s += follow * (level === 'hard' ? 0.9 : 0.4);
        if (e === 'whot') s += rest.length <= 1 ? 6 : -9;
        else if (e === 'hold') s += follow > 0 ? 5 : -1;
        else if (e === 'pick2' || e === 'pick3') s += level === 'hard' ? (nxtCount <= 3 ? 9 : 4) : 3;
        else if (e === 'suspend') s += level === 'hard' ? (nxtCount <= 2 ? 8 : 3) : 2;
        else if (e === 'market') s += level === 'hard' ? (minOpp <= 2 ? 8 : 4) : 3;
        if (lacks && e !== 'whot' && lacks.has(c.s)) s += 4;
        if (level === 'medium') s += rnd() * 2.5;
        if (s > bs) { bs = s; best = c; }
      }
      return { card: best, shape: best.s === 'whot' ? pickShape(hand.filter((x) => x !== best), lacks) : null };
    }
    return { SHAPES, SUIT_NUMS, DEFAULT_RULES, makeDeck, shuffle, cardValue, handValue, effectOf, nextIdx, top, newRound, canPlay, legal, draw, play, pass, aiChoose, pickShape };
  })();

  // =====================================================================
  //  PRESENTATION
  // =====================================================================
  const RED = '#b3121c', CREAM = '#fff8e8';
  const SYM = { circle: '●', triangle: '▲', cross: '✚', square: '■', star: '★' };
  const SNAME = { circle: 'Circle', triangle: 'Triangle', cross: 'Cross', square: 'Square', star: 'Star' };
  const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const EMO = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const CPU_POOL = [{ name: 'Tunde', emoji: '😎', color: '#4dabf7' }, { name: 'Amaka', emoji: '💅', color: '#f783ac' }, { name: 'Chidi', emoji: '🤓', color: '#69db7c' }, { name: 'Bisi', emoji: '😏', color: '#ffd43b' }, { name: 'Emeka', emoji: '🧔🏿', color: '#ff922b' }];
  const LINES = {
    hold: ['Hold on! ✋', 'Hold on, I never finish!', 'Wait first! ✋'],
    pick2: ['Pick two! 😤', 'Oya pick two!', 'Carry two! 😂'],
    pick3: ['Pick three! 😈', 'Carry three, my friend!'],
    suspend: ['Suspension! Sit down 🪑', 'You don suspend! 😎'],
    market: ['General market! 🛒', 'Everybody go market!', 'Market don open! 🛒'],
    ouch: ['Chai! 😩', 'Na wa o…', 'Wahala! 😫', 'Ah! Why now? 😭'],
    go: ['Market! 🛒', 'Let me buy something…', 'I go market 🚶🏿'],
    last: ['Last card! ☝️', 'Last card o! ☝️'],
    check: ['Check up! 🏆', 'Check up! E don do! 🏆'],
    caught: ['You no talk last card! Pick two 😂', 'Ah ah! Last card nko? Pick two!'],
  };
  const RULE_INFO = [
    ['holdOn', '1 · Hold on', 'Play a 1 and you go again (match the 1 or its shape).'],
    ['pickTwo', '2 · Pick two', 'Next player picks 2 from market.'],
    ['pickThree', '5 · Pick three', 'Next player picks 3 (some houses play this).'],
    ['defend', 'Defend / stack', 'Block a 2 with a 2 (5 with a 5) and pass the bill on — it grows!'],
    ['suspension', '8 · Suspension', 'Next player misses a turn.'],
    ['generalMarket', '14 · General market', 'Everyone else picks 1, then you play on.'],
    ['lastCard', '“Last card!” penalty', 'Down to one card? Press LAST CARD in time or pick 2.'],
  ];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const easeOutBack = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

  function shapePath(c, s, x, y, r) {
    c.beginPath();
    if (s === 'circle') c.arc(x, y, r, 0, Math.PI * 2);
    else if (s === 'triangle') { c.moveTo(x, y - r * 1.05); c.lineTo(x + r * 1.05, y + r * 0.8); c.lineTo(x - r * 1.05, y + r * 0.8); c.closePath(); }
    else if (s === 'square') c.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
    else if (s === 'cross') { const a = r * 0.34, b = r; c.moveTo(x - a, y - b); c.lineTo(x + a, y - b); c.lineTo(x + a, y - a); c.lineTo(x + b, y - a); c.lineTo(x + b, y + a); c.lineTo(x + a, y + a); c.lineTo(x + a, y + b); c.lineTo(x - a, y + b); c.lineTo(x - a, y + a); c.lineTo(x - b, y + a); c.lineTo(x - b, y - a); c.lineTo(x - a, y - a); c.closePath(); }
    else if (s === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r * 1.08; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
  }
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  // ===== ARCADIA-KIT (portraits via window.ArcadiaArt + PvP staking via window.ArcadiaWager; both optional) =====
  function makeKit(api, gameId) {
    const me = api.character || {};
    const myId = me.id != null ? me.id : null;
    const art = () => (typeof window !== 'undefined' && window.ArcadiaArt) || null;
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function ids() { try { const A = art(); return A && Array.isArray(A.ids) ? A.ids.slice() : []; } catch (e) { return []; } }
    // n distinct character ids that are not the player's own, chosen deterministically from `seed`
    function others(n, seed) {
      const all = ids().filter((x) => String(x) !== String(myId)), out = [];
      if (!all.length) { for (let i = 0; i < n; i++) out.push(null); return out; }
      for (let i = 0; i < n; i++) out.push(all[((seed || 0) + i * 3) % all.length]);
      return out;
    }
    // DOM portrait: SVG art when available, else the emoji in a tinted disc
    function html(id, emoji, size, pose, color) {
      try { const A = art(); if (A && A.svg && id != null) return `<span style="display:inline-block;width:${size}px;height:${size}px;line-height:0;vertical-align:middle">${A.svg(id, { size, pose: pose || 'idle', bg: false })}</span>`; } catch (e) { /* fall back */ }
      return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;background:radial-gradient(circle at 35% 30%,${color || '#ffd36e'}55,${color || '#ffd36e'}18 70%);font-size:${Math.round(size * 0.58)}px;line-height:1;vertical-align:middle">${esc(emoji || '🙂')}</span>`;
    }
    const imgCache = {};
    function img(id, size) {
      if (id == null) return null;
      const k = id + ':' + size; if (k in imgCache) return imgCache[k];
      let im = null; try { const A = art(); if (A && A.image) im = A.image(id, size); } catch (e) { im = null; }
      imgCache[k] = im; return im;
    }
    // Canvas portrait inside a circle of radius r centred at (x,y)
    function draw(ctx, id, emoji, x, y, r, ring) {
      ctx.save();
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      const im = img(id, 128);
      if (im && im.complete && im.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r * 0.96, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(im, x - r * 1.05, y - r * 1.0, r * 2.1, r * 2.1); ctx.restore(); }
      else { ctx.font = `${Math.round(r * 1.15)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(emoji || '🙂', x, y + r * 0.06); }
      if (ring) { ctx.lineWidth = Math.max(2, r * 0.12); ctx.strokeStyle = ring; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
    }
    // ---- staking
    const wager = {
      match: null, pending: false,
      available() { try { return !api.isKids && !!(window.ArcadiaWager && window.ArcadiaWager.open); } catch (e) { return false; } },
      async open(players) {
        this.match = null;
        if (!this.available()) return null;
        this.pending = true;
        try { this.match = (await window.ArcadiaWager.open({ game: gameId, players })) || null; } catch (e) { this.match = null; }
        this.pending = false;
        return this.match;
      },
      chip(el) { try { if (this.match && el && window.ArcadiaWager && window.ArcadiaWager.chip) { el.innerHTML = ''; window.ArcadiaWager.chip(el); return true; } } catch (e) { /* optional */ } return false; },
      label() { const m = this.match; if (!m) return ''; const s = +m.stake || 0; return `${s} ${m.token || 'ARB'} each · pot ${+(s * 2).toFixed(4)} ${m.token || 'ARB'}`; },
      settle(winner) {
        const m = this.match; this.match = null;
        if (!m) return Promise.resolve();
        try { const W = window.ArcadiaWager; if (W && W.settle) return Promise.resolve(W.settle(m.id, winner === 0 || winner === 1 ? winner : null)).catch(() => {}); } catch (e) { /* ignore */ }
        return Promise.resolve();
      },
    };
    return { myId, others, html, img, draw, wager, esc };
  }
  // ===== ARCADIA-KIT-END =====

  ArcadeGames.register({
    id: 'whot',
    title: 'Whot!',
    zone: 'teen',
    tagline: 'Naija’s favourite card battle — Pick two! Hold on! Check up!',
    icon: '🃏',
    color: '#d6242f',
    rules: R,
    create(root, api) {
      if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;-webkit-tap-highlight-color:transparent';
      canvas.tabIndex = 0;
      root.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      const style = document.createElement('style');
      style.textContent = `
.whot-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,20,12,.72);backdrop-filter:blur(3px);z-index:5;font-family:${FONT};color:#fff;overflow:auto;padding:10px;box-sizing:border-box}
.whot-panel{width:min(420px,100%);background:radial-gradient(120% 70% at 50% 0%,rgba(255,255,255,.10),rgba(0,0,0,0) 60%),linear-gradient(165deg,#1f4a33,#0f2519 60%,#0a1a11);border:1px solid rgba(255,248,232,.22);border-radius:24px;box-shadow:inset 0 1px 0 rgba(255,255,255,.15),0 30px 80px rgba(0,0,0,.65);padding:18px 16px;box-shadow:0 20px 60px rgba(0,0,0,.6);text-align:center;box-sizing:border-box;margin:auto}
.whot-logo{font:900 54px/1 ${FONT};color:${CREAM};letter-spacing:2px;text-shadow:0 4px 0 ${RED},0 8px 18px rgba(0,0,0,.6);transform:rotate(-4deg);margin:4px 0 8px}
.whot-sub{font-size:13px;opacity:.82;margin-bottom:12px;line-height:1.35}
.whot-row{display:flex;align-items:center;gap:6px;margin:7px 0;justify-content:center;flex-wrap:wrap}
.whot-row label{width:74px;text-align:left;font-size:12px;opacity:.7;text-transform:uppercase;letter-spacing:.5px}
.whot-seg{display:flex;flex:1;background:rgba(0,0,0,.3);border-radius:12px;padding:3px;gap:3px;min-width:0}
.whot-seg button{flex:1;border:0;background:transparent;color:#fff;font:600 13px ${FONT};padding:9px 2px;border-radius:9px;cursor:pointer;min-width:0}
.whot-seg button.on{background:${CREAM};color:${RED};box-shadow:0 2px 8px rgba(0,0,0,.35)}
.whot-big{display:block;width:100%;margin:14px 0 8px;border:0;border-radius:14px;padding:15px;font:900 20px ${FONT};color:#fff;background:linear-gradient(180deg,#e8323d,#a50f19);box-shadow:0 5px 0 #6d0910,0 10px 24px rgba(0,0,0,.4);cursor:pointer;letter-spacing:.5px}
.whot-big:active{transform:translateY(3px);box-shadow:0 2px 0 #6d0910}
.whot-links{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.whot-btn{border:1px solid rgba(255,248,232,.25);background:rgba(255,255,255,.06);color:#fff;font:600 14px ${FONT};padding:10px 14px;border-radius:12px;cursor:pointer}
.whot-rule{display:flex;gap:10px;align-items:center;text-align:left;padding:8px 4px;border-bottom:1px solid rgba(255,255,255,.07)}
.whot-rule b{display:block;font-size:14px}.whot-rule span{font-size:12px;opacity:.72}
.whot-tg{flex:0 0 46px;height:26px;border-radius:13px;background:#44524a;position:relative;border:0;cursor:pointer}
.whot-tg:after{content:'';position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:.15s}
.whot-tg.on{background:#e8323d}.whot-tg.on:after{left:23px}
.whot-tbl{width:100%;border-collapse:collapse;margin:8px 0;font-size:14px}.whot-tbl td{padding:7px 4px;border-bottom:1px solid rgba(255,255,255,.08)}
.whot-tbl tr.win td{color:#ffd43b;font-weight:700}
.whot-h{font:900 26px ${FONT};margin:4px 0}
.whot-modes{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}
.whot-modes button{display:flex;flex-direction:column;align-items:center;gap:3px;padding:12px 6px;border-radius:14px;border:1px solid rgba(255,248,232,.2);background:rgba(0,0,0,.28);color:#fff;cursor:pointer;font:800 15px ${FONT}}
.whot-modes button small{font:600 11px ${FONT};opacity:.75}
.whot-modes button.on{background:linear-gradient(180deg,#fff8e8,#f1e3c4);color:${RED};border-color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.35)}
.whot-modes button.whot-pvp small{color:#74c0fc;opacity:1}.whot-modes button.whot-pvp.on small{color:#1c5fa8}
.whot-stake{position:absolute;top:6px;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:4px 12px;border-radius:999px;background:linear-gradient(90deg,rgba(18,40,70,.92),rgba(30,20,60,.92));border:1px solid rgba(120,190,255,.55);color:#cfe8ff;font:700 12px ${FONT};white-space:nowrap;z-index:4;pointer-events:none}
.whot-face{display:flex;justify-content:center;align-items:flex-end;gap:14px;margin:6px 0}.whot-face>div{display:flex;flex-direction:column;align-items:center;font:700 13px ${FONT}}
.whot-face .whot-w{filter:drop-shadow(0 0 14px rgba(255,212,59,.7))}.whot-face .whot-l{opacity:.7}`;
      root.appendChild(style);
      const ov = document.createElement('div');
      ov.className = 'whot-ov';
      root.appendChild(ov);
      const kit = makeKit(api, 'whot'), wager = kit.wager;
      const stakeBar = document.createElement('div'); stakeBar.className = 'whot-stake';
      const stakeTxt = document.createElement('span'), chipHost = document.createElement('span'); stakeBar.append(stakeTxt, chipHost);
      root.appendChild(stakeBar);
      function showStake() {
        if (wager.match) { stakeTxt.textContent = '🔒 ' + wager.label(); stakeBar.style.display = 'flex'; wager.chip(chipHost); }
        else { stakeBar.style.display = 'none'; chipHost.innerHTML = ''; }
      }
      function abandonStake() { if (wager.match) { wager.settle(null); showStake(); } }

      // ---------- state ----------
      const store = api.storage;
      const cfg = Object.assign({ mode: 'cpu', opps: 2, level: 'medium', match: 'p100', speed: 1, sound: true }, store.get('cfg', {}));
      cfg.rules = Object.assign({}, R.DEFAULT_RULES, (store.get('cfg', {}) || {}).rules || {});
      let best = store.get('best', 0);
      let W = 0, H = 0, dpr = 1, raf = 0, last = 0, time = 0, destroyed = false, paused = false;
      let muted = false, screen = 'menu', st = null, match = null, viewer = 0, covered = false, lock = true, picker = null, reveal = false;
      let L = {}, sprites = new Map(), cache = new Map(), bgCanvas = null;
      let timers = [], bubbles = [], floats = [], parts = [], buttons = [], shake = 0, sel = -1, hover = -1, drag = null;
      let lcWin = [], precall = {}, mem = null, shieldUsed = false, rejectT = 0, rejectId = -1, hint = '', hintT = 0, turnPulse = 0;
      let ffQ = null; // fast-forward queue used while replaying an online room's history
      const after = (ms, fn) => { if (ffQ) ffQ.push(fn); else timers.push({ at: time + ms / 1000, fn }); };
      const isHuman = (p) => match && match.players[p].human;
      // ---------- online play (ArcadiaNet) ----------
      let net = null;
      const online = () => !!net;
      const netAvail = () => !!window.ArcadiaNet && !api.isKids;
      if (cfg.mode === 'online' && !netAvail()) cfg.mode = 'cpu';
      const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const playerName = () => (api.character && api.character.name) || 'Player';
      function netStart(room) {
        net = { room, seat: room.seat, game: -1, ply: 0, inbox: [], offs: [], wm: null, setup: null, ff: false, wait: false };
        cfg.mode = 'online';
        const past = []; let setup = null;
        for (const m of room.history) {
          if (m.t === 'setup' && m.data && (!setup || m.data.game > setup.game)) { setup = m.data; past.length = 0; }
          else if (m.t === 'act' && m.data && setup && m.data.game === setup.game) past.push(m.data);
        }
        net.offs.push(room.on('act', (d, m) => { if (m.mine || !d) return; net.inbox.push(d); netPump(); }));
        net.offs.push(room.on('setup', (d) => { if (!d || d.game <= net.game) return; netBegin(d); }));
        net.offs.push(room.on('leave', (d, m) => {
          if (m.mine || (m.seat !== 0 && m.seat !== 1)) return;
          const who = (room.players[m.seat] && room.players[m.seat].name) || 'Your opponent';
          if (net.seat === 'spec') { api.toast && api.toast(who + ' left the match'); return; }
          netSettle(null); timers = []; screen = 'over'; lock = true;
          showOv(`<div class="whot-panel"><div class="whot-h">${kit.esc(who)} left</div><div class="whot-sub">The match has ended.</div>
            <button class="whot-big" data-act="newroom">New online match ▶</button>
            <div class="whot-links"><button class="whot-btn" data-act="menu">Menu</button><button class="whot-btn" data-act="exit">Exit</button></div></div>`);
        }));
        if (setup) {
          net.inbox = past.slice();
          ffQ = []; net.ff = true; muted = true;
          netBegin(setup, true);
          while (ffQ.length) ffQ.shift()();
          ffQ = null; net.ff = false; muted = false;
        } else if (net.seat === 0) net.room.send('setup', { game: 0, rules: Object.assign({}, cfg.rules, { lastCard: false }), match: cfg.match });
        else { screen = 'wager'; hideOv(); }
      }
      function netBegin(d, replay) {
        netSettle(null);
        net.game = d.game; net.ply = 0; net.setup = d; if (!replay) net.inbox = [];
        timers = []; hideOv();
        const R0 = net.room.players;
        const players = [0, 1].map((i) => {
          const me = i === net.seat, rp = R0[i] || {};
          return { name: me ? 'You' : rp.name || 'Player ' + (i + 1), emoji: me && api.character ? api.character.emoji : '🙂', color: i === 0 ? '#ffd43b' : '#4dabf7', human: me, total: 0, wins: 0, cid: rp.char != null ? rp.char : kit.others(2, 3)[0] };
        });
        match = { players, round: 0, score: 0, over: false, reported: false, first: (net.room.seed + d.game) % 2 };
        shieldUsed = false;
        if (replay || net.seat === 'spec' || !window.ArcadiaWager || !window.ArcadiaWager.online) { startRound(); return; }
        screen = 'wager'; const g = d.game;
        Promise.resolve().then(() => window.ArcadiaWager.online({ room: net.room, game: 'whot', title: 'Whot!', players: [0, 1].map((k) => (R0[k] && R0[k].name) || 'Player ' + (k + 1)) }))
          .catch(() => null).then((m) => { if (destroyed || !online() || net.game !== g) { if (m) try { window.ArcadiaWager.settle(m, null); } catch (e) { /* ignore */ } return; } net.wm = m || null; startRound(); });
      }
      function netPump() {
        if (!online()) return;
        while (net.inbox.length) {
          const d = net.inbox[0];
          if (d.game !== net.game || d.ply < net.ply) { net.inbox.shift(); continue; }
          if (d.ply > net.ply) return;
          if (d.a === 'next') { if (screen !== 'round') return; net.inbox.shift(); startRound(); return; }
          if (!net.wait || screen !== 'play' || !st || st.over || st.turn !== d.p) return;
          net.inbox.shift(); net.wait = false;
          if (d.a === 'pass') { doPass(d.p); return; }
          const c = st.players[d.p].hand.find((x) => x.id === d.card);
          if (!c || !doPlay(d.p, c, d.shape)) { console.warn('whot: bad remote move', d); }
          return;
        }
      }
      const netSend = (a, extra) => { if (online() && !net.ff && net.seat !== 'spec') net.room.send('act', Object.assign({ a, ply: net.ply, game: net.game }, extra)); };
      function netSettle(winnerSeat) {
        if (!net || !net.wm) return;
        const m = net.wm; net.wm = null;
        try { Promise.resolve(window.ArcadiaWager.settle(m, winnerSeat)).catch(() => {}); } catch (e) { /* ignore */ }
      }
      function netLeave() {
        if (!net) return;
        netSettle(null);
        net.offs.forEach((f) => f()); try { net.room.close(); } catch (e) { /* ignore */ }
        net = null; reveal = false;
      }

      // ---------- audio ----------
      let ac = null, noiseBuf = null;
      function audio() {
        if (ac || !cfg.sound) return ac;
        try {
          ac = new (window.AudioContext || window.webkitAudioContext)();
          noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
          const d = noiseBuf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
        } catch (e) { ac = null; }
        return ac;
      }
      function tone(f, dur, type = 'sine', vol = 0.15, delay = 0, slide = 0) {
        if (!cfg.sound || muted || !audio()) return;
        const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
      }
      function snap(vol = 0.5, delay = 0, freq = 2600) {
        if (!cfg.sound || muted || !audio()) return;
        const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq * (0.85 + Math.random() * 0.3); f.Q.value = 0.9;
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + 0.12);
        tone(160, 0.05, 'sine', vol * 0.25, delay);
      }
      const sfx = {
        play: () => snap(0.6), draw: (d = 0) => snap(0.32, d, 1700),
        special: () => { snap(0.6); tone(523, 0.1, 'square', 0.06, 0.03); tone(784, 0.16, 'square', 0.06, 0.11); },
        ouch: () => tone(330, 0.35, 'sawtooth', 0.07, 0, -200),
        last: () => { tone(988, 0.25, 'triangle', 0.12); tone(1319, 0.3, 'triangle', 0.1, 0.08); },
        win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, i * 0.09)),
        lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.35, 'triangle', 0.1, i * 0.14)),
        error: () => tone(140, 0.15, 'square', 0.06),
        tick: () => tone(1200, 0.04, 'sine', 0.05),
      };

      // ---------- layout ----------
      function resize() {
        dpr = Math.min(2.5, window.devicePixelRatio || 1);
        W = Math.max(280, root.clientWidth); H = Math.max(400, root.clientHeight);
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        const cw = Math.round(clamp(Math.min(W / 5.3, H / 8.4), 50, 104));
        const ch = Math.round(cw * 1.42);
        L = { cw, ch, ocw: Math.round(cw * 0.5), och: Math.round(cw * 0.71), handY: H - ch * 0.5 - Math.max(22, H * 0.035) };
        L.handTop = L.handY - ch * 0.5;
        L.oppBottom = Math.min(H * 0.3, 170 + L.och);
        L.cy = (L.oppBottom + L.handTop - 34) / 2 + 6;
        L.mx = W / 2 - cw * 0.78; L.px = W / 2 + cw * 0.78;
        cache.clear();
        buildBg();
      }
      function buildBg() { // green baize with fibre noise, a wooden rail and a pendant-lamp pool of light
        bgCanvas = document.createElement('canvas');
        bgCanvas.width = canvas.width; bgCanvas.height = canvas.height;
        const b = bgCanvas.getContext('2d'); b.scale(dpr, dpr);
        let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        b.fillStyle = '#0f4a2c'; b.fillRect(0, 0, W, H);
        for (let i = 0; i < W * H / 26; i++) { const x = rnd() * W, y = rnd() * H, a = rnd() * Math.PI; b.strokeStyle = rnd() < 0.5 ? 'rgba(0,0,0,.10)' : 'rgba(140,230,170,.06)'; b.lineWidth = 0.7; b.beginPath(); b.moveTo(x, y); b.lineTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3); b.stroke(); }
        // embossed WHOT star logo in the middle of the table
        b.save(); b.translate(W / 2, L.cy); b.globalAlpha = 0.07; b.fillStyle = '#fff8e8'; b.font = `900 ${Math.round(Math.min(W, 600) * 0.2)}px ${FONT}`; b.textAlign = 'center'; b.textBaseline = 'middle'; b.rotate(-0.08); b.fillText('WHOT!', 0, 0); b.restore();
        b.strokeStyle = 'rgba(255,248,232,.10)'; b.lineWidth = 2; b.setLineDash([6, 8]);
        b.beginPath(); b.ellipse(W / 2, L.cy, Math.min(W * 0.46, 420), (L.handTop - L.oppBottom) * 0.44, 0, 0, Math.PI * 2); b.stroke(); b.setLineDash([]);
        const g = b.createRadialGradient(W / 2, L.cy, Math.min(W, H) * 0.08, W / 2, L.cy, Math.max(W, H) * 0.72);
        g.addColorStop(0, 'rgba(255,250,210,.20)'); g.addColorStop(0.5, 'rgba(0,30,10,.10)'); g.addColorStop(1, 'rgba(0,0,0,.70)'); b.fillStyle = g; b.fillRect(0, 0, W, H);
        // wooden rail
        const T = Math.max(7, Math.min(14, W * 0.018));
        const wg = b.createLinearGradient(0, 0, 0, H); wg.addColorStop(0, '#6b3d1f'); wg.addColorStop(0.5, '#4a2812'); wg.addColorStop(1, '#2c160a');
        b.save(); b.beginPath(); b.rect(0, 0, W, H); rrect(b, T, T, W - T * 2, H - T * 2, T * 2); b.fillStyle = wg; b.fill('evenodd'); b.restore();
        b.strokeStyle = 'rgba(255,215,160,.28)'; b.lineWidth = 1; rrect(b, T, T, W - T * 2, H - T * 2, T * 2); b.stroke();
        b.strokeStyle = 'rgba(0,0,0,.5)'; b.lineWidth = 3; rrect(b, T + 2, T + 2, W - T * 2 - 4, H - T * 2 - 4, T * 2); b.stroke();
      }

      // ---------- card art (cached) ----------
      function cardImg(c, w) {
        const key = (c ? c.s + c.n : 'back') + '|' + w;
        let im = cache.get(key);
        if (im) return im;
        const h = Math.round(w * 1.42), pad = 4;
        im = document.createElement('canvas');
        im.width = Math.ceil((w + pad * 2) * dpr); im.height = Math.ceil((h + pad * 2) * dpr);
        const g = im.getContext('2d'); g.scale(dpr, dpr); g.translate(pad, pad);
        const r = w * 0.1;
        if (!c) {
          const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#d61f2a'); gr.addColorStop(1, '#7a0a12');
          rrect(g, 0, 0, w, h, r); g.fillStyle = gr; g.fill();
          g.save(); rrect(g, w * 0.08, w * 0.08, w * 0.84, h - w * 0.16, r * 0.6); g.clip();
          g.strokeStyle = 'rgba(255,248,232,.22)'; g.lineWidth = Math.max(1, w * 0.02);
          for (let i = -h; i < w + h; i += w * 0.14) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); }
          g.restore();
          rrect(g, w * 0.08, w * 0.08, w * 0.84, h - w * 0.16, r * 0.6); g.strokeStyle = CREAM; g.lineWidth = Math.max(1, w * 0.025); g.stroke();
          g.fillStyle = CREAM; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.34, h * 0.16, -0.3, 0, Math.PI * 2); g.fill();
          g.fillStyle = RED; g.font = `900 ${Math.round(w * 0.2)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.save(); g.translate(w / 2, h / 2); g.rotate(-0.3); g.fillText('WHOT', 0, 1); g.restore();
          return cache.set(key, im), im;
        }
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fffdf6'); gr.addColorStop(1, '#f1e6cc');
        rrect(g, 0, 0, w, h, r); g.fillStyle = gr; g.fill();
        g.strokeStyle = '#cdbb94'; g.lineWidth = 1; g.stroke();
        rrect(g, w * 0.05, w * 0.05, w * 0.9, h - w * 0.1, r * 0.7); g.strokeStyle = 'rgba(179,18,28,.35)'; g.lineWidth = Math.max(0.8, w * 0.012); g.stroke();
        g.fillStyle = RED; g.textAlign = 'center'; g.textBaseline = 'middle';
        const corner = () => {
          g.font = `800 ${Math.round(w * 0.22)}px ${FONT}`; g.fillText(String(c.n), w * 0.17, w * 0.2);
          if (c.s !== 'whot') { shapePath(g, c.s, w * 0.17, w * 0.42, w * 0.07); g.fill(); }
          else { g.font = `900 ${Math.round(w * 0.09)}px ${FONT}`; g.fillText('W', w * 0.17, w * 0.4); }
        };
        corner(); g.save(); g.translate(w, h); g.rotate(Math.PI); corner(); g.restore();
        if (c.s === 'whot') {
          g.save(); g.translate(w / 2, h / 2); g.rotate(-0.12);
          rrect(g, -w * 0.36, -h * 0.13, w * 0.72, h * 0.26, w * 0.08); g.fillStyle = RED; g.fill();
          g.fillStyle = CREAM; g.font = `900 ${Math.round(w * 0.22)}px ${FONT}`; g.fillText('WHOT', 0, 1);
          g.restore();
          g.fillStyle = RED; const sh = ['circle', 'triangle', 'cross', 'square', 'star'];
          sh.forEach((s, i) => { shapePath(g, s, w * (0.24 + i * 0.13), h * 0.76, w * 0.045); g.fill(); });
        } else {
          const sz = w * 0.27;
          g.save(); g.shadowColor = 'rgba(120,0,0,.3)'; g.shadowBlur = w * 0.05; g.shadowOffsetY = w * 0.02;
          shapePath(g, c.s, w / 2, h / 2, sz); g.fillStyle = RED; g.fill(); g.restore();
          g.save(); shapePath(g, c.s, w / 2, h / 2, sz); g.clip();
          const hl = g.createLinearGradient(0, h / 2 - sz, 0, h / 2 + sz); hl.addColorStop(0, 'rgba(255,255,255,.28)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)');
          g.fillStyle = hl; g.fillRect(0, 0, w, h); g.restore();
          if (c.s === 'star') { g.fillStyle = CREAM; g.font = `800 ${Math.round(w * 0.13)}px ${FONT}`; g.fillText(String(c.n * 2), w / 2, h / 2 + w * 0.02); }
        }
        cache.set(key, im);
        return im;
      }

      // ---------- sprites ----------
      function spr(c) {
        let s = sprites.get(c.id);
        if (!s) { s = { c, x: L.mx, y: L.cy, r: 0, sc: 1, face: 0, tx: L.mx, ty: L.cy, tr: 0, ts: 1, tface: 0, delay: 0, w: L.cw, tw: L.cw, z: 0, lift: 0, shakeT: 0 }; sprites.set(c.id, s); }
        return s;
      }
      const hash = (id) => { const x = Math.sin(id * 12.9898) * 43758.5453; return x - Math.floor(x); };
      function seatOf(p) {
        const n = st.players.length, rel = (p - viewer + n) % n, opp = n - 1;
        if (rel === 0) return null;
        const yTop = 52, ySide = 52 + Math.min(40, H * 0.05);
        if (opp === 1) return { x: W / 2, y: yTop };
        if (opp === 2) return { x: W * (rel === 1 ? 0.25 : 0.75), y: yTop };
        return [null, { x: W * 0.17, y: ySide }, { x: W / 2, y: yTop }, { x: W * 0.83, y: ySide }][rel];
      }
      function layoutHand(n) {
        const cw = L.cw, avail = W - 30 - cw * 0.4;
        const sp = n > 1 ? Math.min(cw * 0.7, (avail - cw) / (n - 1)) : 0;
        const ang = Math.min(0.06, 0.55 / Math.max(1, n));
        return { sp, ang };
      }
      function layout() {
        if (!st) return;
        // market
        const mn = st.market.length; st.market.forEach((c, i) => { const s = spr(c), k = Math.min(i, 8); s.tx = L.mx - k * 0.6; s.ty = L.cy - k * 0.8; s.tr = 0; s.tface = 0; s.tw = L.cw; s.z = i < mn - 10 && Math.abs(s.x - s.tx) < 2 ? -1 : i; });
        const pn = st.pile.length;
        st.pile.forEach((c, i) => { const s = spr(c), h = hash(c.id); s.tx = L.px + (h - 0.5) * 8; s.ty = L.cy + (hash(c.id + 7) - 0.5) * 8; s.tr = (h - 0.5) * 0.4; s.tface = 1; s.tw = L.cw; s.z = 100 + i - pn; });
        st.players.forEach((pl, p) => {
          const seat = seatOf(p), n = pl.hand.length;
          if (!seat) {
            const { sp, ang } = layoutHand(n), mid = (n - 1) / 2;
            pl.hand.forEach((c, i) => {
              const s = spr(c), d = i - mid;
              const legalNow = canAct() && R.canPlay(st, c);
              const lift = (i === hover || i === sel ? L.ch * 0.2 : 0) + (legalNow ? L.ch * 0.07 : 0);
              s.tx = W / 2 + d * sp; s.ty = L.handY + (mid ? (d / mid) * (d / mid) : 0) * L.ch * 0.08 - lift; s.tr = d * ang;
              s.tface = covered && !reveal ? 0 : 1; s.tw = L.cw; s.z = 200 + i;
            });
          } else {
            const maxW = st.players.length > 2 ? W * 0.26 : W * 0.4;
            const sp = n > 1 ? Math.min(L.ocw * 0.42, (maxW - L.ocw) / (n - 1)) : 0, mid = (n - 1) / 2;
            pl.hand.forEach((c, i) => { const s = spr(c), d = i - mid; s.tx = seat.x + d * sp; s.ty = seat.y + 38 + L.och / 2 + Math.abs(d) * 0.8; s.tr = d * 0.05; s.tface = reveal ? 1 : 0; s.tw = L.ocw; s.z = 150 + i; });
          }
        });
      }

      // ---------- match / round flow ----------
      function startMatch() {
        if (cfg.mode === 'online' && netAvail()) {
          if (online()) { if (net.seat !== 'spec') net.room.send('setup', { game: net.game + 1, rules: net.setup.rules, match: net.setup.match }); return; }
          hideOv(); screen = 'wager';
          const inv = window.ArcadiaNet.takeInvite && window.ArcadiaNet.takeInvite('whot');
          window.ArcadiaNet.lobby({ game: 'whot', title: 'Whot!', name: playerName(), char: kit.myId, code: inv && inv.code }).then((room) => {
            if (destroyed) { if (room) room.close(); return; }
            if (!room) { showMenu(); return; }
            netStart(room);
          });
          return;
        }
        if (cfg.mode === 'pnp' && wager.available()) {
          if (wager.pending) return;
          if (wager.match) wager.settle(null);
          hideOv(); screen = 'wager';
          wager.open(['Player 1', 'Player 2']).then(() => { if (destroyed) { wager.settle(null); return; } showStake(); beginMatch(); });
          return;
        }
        beginMatch();
      }
      function beginMatch() {
        const n = cfg.mode === 'pnp' ? 2 : cfg.opps + 1;
        const pool = CPU_POOL.slice().sort(() => Math.random() - 0.5);
        const players = [{ name: cfg.mode === 'pnp' ? 'Player 1' : 'You', emoji: api.character ? api.character.emoji : '🙂', color: (api.character && api.character.color) || '#ffd43b', human: true, total: 0, wins: 0 }];
        for (let i = 1; i < n; i++) players.push(cfg.mode === 'pnp' ? { name: 'Player 2', emoji: '🧑🏿', color: '#4dabf7', human: true, total: 0, wins: 0 } : Object.assign({}, pool[i - 1], { human: false, level: cfg.level, total: 0, wins: 0 }));
        const oids = kit.others(n, 3);
        players.forEach((pl, i) => { pl.cid = i === 0 ? kit.myId : oids[i - 1]; });
        match = { players, round: 0, score: 0, over: false, reported: false, first: 0 };
        shieldUsed = false;
        startRound();
      }
      function startRound() {
        match.round++;
        if (online()) net.ply++;
        st = online() ? R.newRound(2, net.setup.rules, mulberry((net.room.seed ^ Math.imul(net.game + 1, 0x9E3779B1) ^ Math.imul(match.round, 0x85EBCA6B)) >>> 0), match.first)
          : R.newRound(match.players.length, cfg.rules, Math.random, match.first);
        match.first = (match.first + 1) % match.players.length;
        sprites.clear(); bubbles = []; floats = []; lcWin = []; precall = {}; picker = null; reveal = false; sel = -1; hover = -1; drag = null;
        mem = { lacks: match.players.map(() => new Set()) };
        viewer = cfg.mode === 'pnp' ? st.turn : online() && net.seat === 1 ? 1 : 0; covered = false; reveal = online() && net.seat === 'spec';
        screen = 'play'; hideOv(); lock = true;
        layout();
        // deal animation: hand cards start at market, staggered
        let k = 0;
        const n = st.players.length;
        for (let r = 0; r < st.rules.handSize; r++) for (let p = 0; p < n; p++) { const c = st.players[p].hand[r]; const s = spr(c); s.x = L.mx; s.y = L.cy; s.face = 0; s.delay = 0.15 + k * 0.07; sfx.draw(0.15 + k * 0.07); k++; }
        const ps = spr(st.pile[0]); ps.x = L.mx; ps.y = L.cy; ps.delay = 0.3 + k * 0.07;
        after(500 + k * 70, () => { snap(0.6); floatText(L.px, L.cy - L.ch * 0.7, 'Start!', '#fff'); beginTurn(); });
      }
      function canAct() {
        return screen === 'play' && !paused && st && !st.over && !lock && !picker && !covered && st.turn === viewer && isHuman(st.turn);
      }
      function beginTurn() {
        if (!st || screen !== 'play') return;
        if (st.over) return endRound();
        const p = st.turn;
        lock = false; turnPulse = 1;
        if (isHuman(p)) {
          if (cfg.mode === 'pnp' && viewer !== p) { viewer = p; covered = true; sel = -1; }
          if (!covered && !R.legal(st, p).length) setHint(st.pending ? `Defend with a ${st.pending.n} or tap MARKET to pick ${st.pending.count}` : 'No card — tap MARKET 🛒');
          else if (!covered && st.pending) setHint(`Block with a ${st.pending.n} or pick ${st.pending.count}!`);
        } else {
          lock = true;
          if (online()) { net.wait = true; netPump(); return; }
          after((st.pending ? 750 : 620) / cfg.speed + Math.random() * 250 / cfg.speed, cpuAct);
        }
      }
      function cpuAct() {
        if (!st || st.over || screen !== 'play') return;
        const p = st.turn; if (isHuman(p)) return;
        const mv = R.aiChoose(st, p, match.players[p].level, mem);
        if (mv) doPlay(p, mv.card, mv.shape); else doPass(p);
      }
      function doPlay(p, card, shape) {
        const ply0 = online() ? net.ply : 0;
        const res = R.play(st, p, card.id, shape);
        if (!res) return false;
        if (online()) { if (isHuman(p)) net.room && !net.ff && net.room.send('act', { a: 'play', p, card: card.id, shape: shape || null, ply: ply0, game: net.game }); net.ply++; }
        lock = true; hint = ''; sel = -1; hover = -1;
        mem.lacks[p].delete(card.s);
        const s = spr(card); s.delay = 0; s.lift = 0;
        sfx.play(); api.haptic(12);
        const pl = match.players[p];
        const e = res.effect;
        after(140, () => {
          burst(L.px, L.cy, e ? 26 : 10, e ? ['#ffd43b', '#fff8e8', '#ff6b6b'] : ['#fff8e8']);
          if (e && e !== 'whot') shake = Math.max(shake, 6);
        });
        if (e === 'whot') { say(p, `I need ${SYM[shape]} ${SNAME[shape]}!`); sfx.special(); }
        else if (e === 'pick2' || e === 'pick3') { say(p, res.stacked ? `No be me! Pick ${st.pending.count}! 🛡️` : pick(LINES[e])); sfx.special(); floatText(L.px, L.cy - L.ch * 0.7, `+${st.pending.count}`, '#ff6b6b', true); }
        else if (e === 'hold') { say(p, pick(LINES.hold)); sfx.special(); }
        else if (e === 'suspend') { say(p, pick(LINES.suspend)); sfx.special(); }
        else if (e === 'market') {
          say(p, pick(LINES.market)); sfx.special();
          let k = 0;
          for (const q in res.drawn) for (const c of res.drawn[q]) { spr(c).delay = 0.25 + k * 0.12; sfx.draw(0.25 + k * 0.12); k++; }
        }
        const hand = st.players[p].hand;
        if (res.checkUp) { say(p, pick(LINES.check), 2.4); }
        else if (hand.length === 1) openLastCard(p);
        if (hand.length > 2) precall[p] = false;
        after((res.checkUp ? 500 : isHuman(p) ? 380 : 480) / (isHuman(p) ? 1 : cfg.speed), beginTurn);
        void pl;
        return true;
      }
      function doPass(p) {
        const shapeNeeded = st.called || R.top(st).s;
        const res = R.pass(st, p);
        if (!res) return;
        if (online()) { if (isHuman(p) && !net.ff) net.room.send('act', { a: 'pass', p, ply: net.ply, game: net.game }); net.ply++; }
        lock = true; hint = ''; sel = -1;
        if (!res.penalty) mem.lacks[p].add(shapeNeeded);
        res.drawn.forEach((c, i) => { spr(c).delay = i * 0.11; sfx.draw(i * 0.11); });
        if (res.penalty) {
          say(p, pick(LINES.ouch)); sfx.ouch(); shake = Math.max(shake, 10); api.haptic(40);
          const seat = seatOf(p);
          floatText(seat ? seat.x : W / 2, seat ? seat.y + L.och + 34 : L.handTop - 20, `+${res.count} cards`, '#ff6b6b', true);
        } else if (!isHuman(p) && Math.random() < 0.5) say(p, pick(LINES.go));
        if (st.players[p].hand.length > 1) { precall[p] = false; lcWin = lcWin.filter((w) => w.p !== p); }
        after(300 + res.drawn.length * 110, beginTurn);
      }

      // ---------- last card / catch ----------
      function openLastCard(p) {
        if (!st.rules.lastCard) { say(p, pick(LINES.last)); return; }
        if (precall[p]) { say(p, pick(LINES.last)); sfx.last(); return; }
        const w = { p, until: time + (isHuman(p) ? 2.6 : 2.4), done: false };
        lcWin.push(w);
        if (!isHuman(p)) {
          const prob = { easy: 0.62, medium: 0.88, hard: 1 }[match.players[p].level] || 0.9;
          if (Math.random() < prob) after(250 + Math.random() * 300, () => { if (!w.done) { w.done = true; say(p, pick(LINES.last)); sfx.last(); } });
          else {
            // a sharp CPU rival might catch it before you do
            const hunter = match.players.findIndex((pl, q) => q !== p && !pl.human && pl.level === 'hard');
            if (hunter >= 0) after(1500 + Math.random() * 600, () => { if (!w.done) catchPlayer(w, hunter); });
          }
        }
      }
      function callLastCard() {
        const p = viewer;
        const w = lcWin.find((x) => x.p === p && !x.done);
        if (w) { w.done = true; say(p, pick(LINES.last)); sfx.last(); burst(W - 70, L.handTop - 30, 18, ['#ffd43b', '#fff']); return; }
        if (st && st.turn === p && st.players[p].hand.length === 2 && !precall[p]) { precall[p] = true; sfx.tick(); setHint('Called! Play your card ☝️'); }
      }
      function catchPlayer(w, by) {
        if (w.done || st.over) return;
        w.done = true;
        if (st.players[w.p].hand.length !== 1) return;
        say(by, pick(LINES.caught));
        penalise(w.p);
      }
      function penalise(p) {
        const pl = match.players[p];
        const perk = api.character && api.character.perk;
        if (pl.human && !shieldUsed && perk && (perk.type === 'shield' || perk.type === 'extraLife') && cfg.mode === 'cpu') {
          shieldUsed = true; floatText(W / 2, L.handTop - 30, '🛡️ Perk saved you!', '#74c0fc', true); sfx.special(); return;
        }
        const got = R.draw(st, p, 2);
        got.forEach((c, i) => { spr(c).delay = i * 0.12; sfx.draw(i * 0.12); });
        sfx.ouch(); shake = 10; api.haptic(60);
        const seat = seatOf(p);
        floatText(seat ? seat.x : W / 2, seat ? seat.y + L.och + 34 : L.handTop - 20, '+2 penalty', '#ff6b6b', true);
        precall[p] = false;
        if (st.over) after(400, beginTurn);
      }
      function updateLastCard() {
        for (const w of lcWin) {
          if (w.done) continue;
          if (st.over || st.players[w.p].hand.length !== 1) { w.done = true; continue; }
          if (time > w.until) {
            if (isHuman(w.p)) {
              const by = match.players.findIndex((pl, q) => q !== w.p);
              catchPlayer(w, by);
            } else w.done = true; // nobody caught them
          }
        }
        lcWin = lcWin.filter((w) => !w.done);
      }
      const humanCatchable = () => cfg.mode === 'cpu' && lcWin.find((w) => !w.done && !isHuman(w.p) && time > w.until - 2.1);

      // ---------- round end ----------
      function endRound() {
        if (screen !== 'play') return;
        screen = 'ending'; lock = true; reveal = true; covered = false; lcWin = [];
        const w = st.winner, wp = match.players[w];
        const vals = st.players.map((pl) => R.handValue(pl.hand));
        if (st.endReason === 'market') { say(w, 'Market finish — count! 🧮', 2.4); }
        const humanWon = wp.human;
        const humanVsCpu = cfg.mode === 'cpu';
        if (humanWon) { sfx.win(); confetti(); } else sfx.lose();
        const pts = vals.reduce((t, v) => t + v, 0);
        wp.wins++;
        if (cfg.match === 'p100') match.players.forEach((pl, i) => { if (i !== w) pl.total += vals[i]; });
        if (humanVsCpu && w === 0) match.score += pts + 50;
        api.progress('rounds', 1);
        if (humanVsCpu && w === 0) {
          const m = { easy: 1, medium: 1.3, hard: 1.7 }[cfg.level];
          api.progress('card_wins', 1);
          api.reward({ coins: Math.round(12 * m + 4 * cfg.opps), xp: Math.round(20 * m + 6 * cfg.opps), reason: 'Whot! round win' });
        }
        let over = cfg.match === 'quick' || (cfg.match === 'wins3' && wp.wins >= 3) || (cfg.match === 'p100' && match.players.some((pl) => pl.total >= 100));
        let champ = w;
        if (over && cfg.match === 'p100') { let bv = Infinity; match.players.forEach((pl, i) => { if (pl.total < bv) { bv = pl.total; champ = i; } }); }
        after(1900, () => over ? endMatch(champ, vals) : (showRoundPanel(w, vals), online() && netPump()));
      }
      function tableHtml(vals, w) {
        return '<table class="whot-tbl">' + match.players.map((pl, i) => `<tr class="${i === w ? 'win' : ''}"><td style="text-align:left">${pl.emoji} ${pl.name}${i === w ? ' 🏆' : ''}</td><td>${st.players[i].hand.length} 🃏</td><td>${vals[i]} pts</td><td style="opacity:.8">${cfg.match === 'p100' ? 'Total ' + pl.total : cfg.match === 'wins3' ? pl.wins + '/3 wins' : ''}</td></tr>`).join('') + '</table>';
      }
      function showRoundPanel(w, vals) {
        screen = 'round';
        const wp = match.players[w];
        showOv(`<div class="whot-panel"><div class="whot-h">${wp.human && cfg.mode === 'cpu' ? 'You checked up! 🏆' : wp.name + (st.endReason === 'market' ? ' wins the count' : ' checked up')}</div>
          <div class="whot-sub">Round ${match.round} · ${cfg.match === 'p100' ? 'Hit 100 penalty points and the match ends — lowest total wins' : 'First to 3 round wins'}</div>
          ${tableHtml(vals, w)}${online() && net.seat === 'spec' ? '<div class="whot-sub">Waiting for the players…</div>' : '<button class="whot-big" data-act="next">Next round ▶</button>'}
          <div class="whot-links"><button class="whot-btn" data-act="menu">Menu</button><button class="whot-btn" data-act="exit">Exit</button></div></div>`);
      }
      function endMatch(champ, vals) {
        screen = 'over';
        const cp = match.players[champ];
        const youWon = online() ? champ === net.seat : cfg.mode === 'cpu' && champ === 0;
        let rep = null;
        if (cfg.mode === 'cpu') {
          if (youWon) {
            const m = { easy: 1, medium: 1.3, hard: 1.7 }[cfg.level];
            match.score += 150;
            api.reward({ coins: Math.round((40 + 15 * cfg.opps) * m), xp: Math.round((70 + 20 * cfg.opps) * m), reason: 'Whot! match champion' });
          }
          if (!match.reported) { match.reported = true; try { rep = api.reportScore(match.score); } catch (e) { rep = null; } }
          if (match.score > best) { best = match.score; store.set('best', best); }
          if (rep && rep.best > best) best = rep.best;
        } else if (online()) {
          if (net.seat !== 'spec') { api.reward(youWon ? { coins: 80, xp: 120, reason: 'Whot! online win' } : { coins: 10, xp: 30, reason: 'Whot! online' }); if (youWon) api.progress('card_wins', 1); }
          if (!net.ff) netSettle(champ);
        } else api.reward({ coins: 20, xp: 30, reason: 'Whot! pass & play' });
        const staked = !!wager.match, pot = wager.label();
        const face = (i) => { const pl = match.players[i]; return `<div class="${i === champ ? 'whot-w' : 'whot-l'}">${kit.html(pl.cid, pl.emoji, i === champ ? 84 : 58, i === champ ? 'win' : 'sad', pl.color)}${kit.esc(pl.name)}</div>`; };
        const faces = `<div class="whot-face">${match.players.map((_, i) => face(i)).join('')}</div>`;
        const canRevive = cfg.mode === 'cpu' && !youWon && cfg.match === 'p100' && match.players[0].total >= 100 && api.boostCount('revive') > 0;
        const html = () => `<div class="whot-panel">${faces}${staked ? `<div class="whot-sub" style="color:#9fd4ff">🔒 Stake settled · ${pot}</div>` : ''}<div class="whot-h">${youWon ? 'Match champion! 🎉' : cfg.mode === 'pnp' ? cp.name + ' wins! 🏆' : cp.name + ' wins the match'}</div>
          ${cfg.mode === 'cpu' ? `<div class="whot-sub">Score <b style="font-size:20px">${match.score}</b> · Best ${Math.max(best, match.score)}${rep && rep.isNewBest && match.score > 0 ? ' · <b style="color:#ffd43b">NEW BEST!</b>' : ''}</div>` : ''}
          ${tableHtml(vals, st.winner)}
          ${canRevive ? `<button class="whot-big" style="background:linear-gradient(180deg,#ff6b9a,#c2255c);box-shadow:0 5px 0 #7a1239" data-act="revive">Use Revive ❤️ (${api.boostCount('revive')}) — drop to 75 pts</button>` : ''}
          ${online() && net.seat === 'spec' ? '' : `<button class="whot-big" data-act="again">${online() ? 'Rematch ▶' : 'Play again ▶'}</button>`}
          <div class="whot-links"><button class="whot-btn" data-act="menu">Menu</button><button class="whot-btn" data-act="exit">Exit</button></div></div>`;
        if (staked) wager.settle(champ === 0 || champ === 1 ? champ : null).then(() => { if (destroyed) return; showStake(); if (screen === 'over') showOv(html()); });
        else showOv(html());
      }

      // ---------- overlays ----------
      function hideOv() { ov.style.display = 'none'; ov.innerHTML = ''; }
      function showOv(html) { ov.innerHTML = html; ov.style.display = 'flex'; }
      function seg(key, opts) { return `<div class="whot-seg">${opts.map(([v, t]) => `<button data-set="${key}" data-v="${v}" class="${String(cfg[key]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`; }
      function showMenu() {
        screen = 'menu'; st = null; match = null;
        showOv(`<div class="whot-panel"><div class="whot-logo">WHOT!</div>
          <div class="whot-sub">Match the <b>shape</b> or <b>number</b>. Empty your hand first. Don’t forget to shout <b>“Last card!”</b></div>
          <div class="whot-modes"><button data-set="mode" data-v="cpu" class="${cfg.mode === 'cpu' ? 'on' : ''}">🤖 Play the CPU<small>1–3 rivals</small></button>${netAvail() ? `<button data-set="mode" data-v="online" class="whot-pvp ${cfg.mode === 'online' ? 'on' : ''}">🌐 Play a friend online<small>Stake ARB (optional)</small></button>` : ''}<button data-set="mode" data-v="pnp" class="whot-pvp ${cfg.mode === 'pnp' ? 'on' : ''}" ${netAvail() ? 'style="grid-column:1/-1"' : ''}>👥 Same device<small>Pass &amp; play · Stake ARB (optional)</small></button></div>
          ${cfg.mode === 'online' ? `<div class="whot-sub" style="color:#9fd4ff;margin:2px 0 6px">Each player uses their own phone; hands stay private. Create a room, share the code, and friends can join it to watch. The host's house rules are used (no last-card calls online).</div>` : ''}
          ${cfg.mode === 'pnp' ? `<div class="whot-sub" style="color:#9fd4ff;margin:2px 0 6px">${wager.available() ? '🔒 Pass &amp; play on one device. Before the deal you can both stake the same ARB amount; spectators can back a side.' : 'Pass &amp; play on one device.'}</div>` : ''}
          ${cfg.mode === 'cpu' ? `<div class="whot-row"><label>Rivals</label>${seg('opps', [[1, '1'], [2, '2'], [3, '3']])}</div>
          <div class="whot-row"><label>Level</label>${seg('level', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']])}</div>` : ''}
          <div class="whot-row"><label>Match</label>${seg('match', [['quick', 'Quick'], ['p100', 'To 100'], ['wins3', 'First to 3']])}</div>
          <button class="whot-big" data-act="start">${cfg.mode === 'online' ? 'Create or join a match ▶' : 'Deal cards ▶'}</button>
          <div class="whot-links"><button class="whot-btn" data-act="rules">House rules ⚙</button><button class="whot-btn" data-act="exit">Exit</button></div>
          <div class="whot-sub" style="margin:10px 0 0">Best score: <b>${best}</b></div></div>`);
      }
      function showRules(back) {
        showOv(`<div class="whot-panel"><div class="whot-h">House rules</div><div class="whot-sub">Every house get im own rules — set yours. WHOT (20) is always wild: play it on anything and call a shape.</div>
          ${RULE_INFO.map(([k, t, d]) => `<div class="whot-rule"><div style="flex:1"><b>${t}</b><span>${d}</span></div><button class="whot-tg ${cfg.rules[k] ? 'on' : ''}" data-rule="${k}" aria-label="${t}"></button></div>`).join('')}
          <div class="whot-row" style="margin-top:12px"><label>Deal</label><div class="whot-seg">${[4, 5, 6, 7].map((n) => `<button data-hand="${n}" class="${cfg.rules.handSize === n ? 'on' : ''}">${n} cards</button>`).join('')}</div></div>
          <div class="whot-sub" style="margin-top:8px">Scoring: cards left count face value, ★ stars count double, WHOT = 20.${back === 'pause' ? ' Changes apply from next round.' : ''}</div>
          <button class="whot-big" data-act="${back === 'pause' ? 'pause' : 'menu'}">Done</button></div>`);
      }
      function showPause() {
        paused = !online();
        showOv(`<div class="whot-panel"><div class="whot-h">Paused</div>
          <button class="whot-big" data-act="resume">Resume ▶</button>
          <div class="whot-row"><label>Sound</label>${seg('sound', [[true, 'On 🔊'], [false, 'Off 🔇']])}</div>
          <div class="whot-row"><label>CPU speed</label>${seg('speed', [[1, 'Normal'], [1.8, 'Fast ⚡']])}</div>
          <div class="whot-links" style="margin-top:10px"><button class="whot-btn" data-act="rulesp">Rules</button><button class="whot-btn" data-act="menu">Quit to menu</button><button class="whot-btn" data-act="exit">Exit</button></div></div>`);
      }
      function saveCfg() { store.set('cfg', cfg); }
      function onOvClick(e) {
        const b = e.target.closest('button'); if (!b) return;
        audio(); snap(0.35, 0, 3000);
        if (b.dataset.set) {
          const k = b.dataset.set, v = b.dataset.v;
          cfg[k] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
          if (k === 'sound' && !cfg.sound && ac) { ac.close(); ac = null; }
          saveCfg(); return screen === 'menu' ? showMenu() : showPause();
        }
        if (b.dataset.rule) { cfg.rules[b.dataset.rule] = !cfg.rules[b.dataset.rule]; saveCfg(); b.classList.toggle('on'); return; }
        if (b.dataset.hand) { cfg.rules.handSize = +b.dataset.hand; saveCfg(); b.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); return; }
        const a = b.dataset.act;
        if (a === 'start' || a === 'again') startMatch();
        else if (a === 'next') { if (online()) { if (net.seat === 'spec') return; netSend('next'); } startRound(); }
        else if (a === 'newroom') { netLeave(); cfg.mode = 'online'; startMatch(); }
        else if (a === 'rules') showRules('menu');
        else if (a === 'rulesp') showRules('pause');
        else if (a === 'pause') showPause();
        else if (a === 'menu') { abandonStake(); netLeave(); paused = false; timers = []; showMenu(); }
        else if (a === 'resume') { paused = false; hideOv(); }
        else if (a === 'exit') { abandonStake(); netLeave(); api.exit(); }
        else if (a === 'revive') { if (api.useBoost('revive')) { match.players[0].total = 75; match.players.forEach((pl, i) => { if (i && pl.total >= 100) pl.total = 95; }); startRound(); } }
      }
      ov.addEventListener('click', onOvClick);

      // ---------- fx ----------
      function say(p, text, life = 1.7) {
        bubbles = bubbles.filter((b) => b.p !== p);
        bubbles.push({ p, text, t: 0, life });
      }
      function floatText(x, y, text, color, big) { floats.push({ x, y, text, color, t: 0, big }); }
      function setHint(t) { hint = t; hintT = 0; }
      function burst(x, y, n, cols) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 260; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 0.5 + Math.random() * 0.5, c: pick(cols), s: 2 + Math.random() * 4, g: 400 }); } }
      function confetti() { for (let i = 0; i < 120; i++) parts.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.4, vx: (Math.random() - 0.5) * 120, vy: 60 + Math.random() * 160, life: 2.5 + Math.random(), c: pick(['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#fff8e8', '#f783ac']), s: 4 + Math.random() * 4, g: 60, rot: Math.random() * 6 }); }

      // ---------- input ----------
      function handIndexAt(x, y) {
        if (!st) return -1;
        const hand = st.players[viewer].hand;
        for (let i = hand.length - 1; i >= 0; i--) {
          const s = sprites.get(hand[i].id); if (!s) continue;
          if (Math.abs(x - s.x) < L.cw / 2 && y > s.y - L.ch / 2 - 4 && y < s.y + L.ch / 2 + 20) return i;
        }
        return -1;
      }
      function hitButton(x, y) { for (let i = buttons.length - 1; i >= 0; i--) { const b = buttons[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b; } return null; }
      function tryHumanPlay(i) {
        if (!canAct()) return;
        const c = st.players[viewer].hand[i]; if (!c) return;
        if (!R.canPlay(st, c)) {
          rejectT = 0.35; rejectId = c.id; sfx.error(); api.haptic(30);
          const t = R.top(st);
          setHint(st.pending ? `Only a ${st.pending.n} can block — or tap MARKET` : st.called ? `Need ${SYM[st.called]} ${SNAME[st.called]} or WHOT` : `Need ${SYM[t.s] || ''} ${SNAME[t.s] || ''} or a ${t.n}`);
          return;
        }
        if (c.s === 'whot') { picker = { card: c, t: 0 }; sfx.tick(); return; }
        doPlay(viewer, c, null);
      }
      function humanPass() { if (canAct()) doPass(viewer); }
      function pt(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
      function onDown(e) {
        audio(); canvas.focus();
        const { x, y } = pt(e);
        if (screen !== 'play' && screen !== 'ending') return;
        if (covered && st && !st.over) { covered = false; hint = ''; sfx.tick(); if (!R.legal(st, viewer).length) setHint(st.pending ? `Pick ${st.pending.count} or block with a ${st.pending.n}` : 'No card — tap MARKET 🛒'); return; }
        const b = hitButton(x, y); if (b) { b.fn(); return; }
        if (picker) return;
        const i = handIndexAt(x, y);
        if (i >= 0 && canAct()) { drag = { i, x0: x, y0: y, x, y, moved: false, id: st.players[viewer].hand[i].id }; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); return; }
        if (Math.abs(x - L.mx) < L.cw * 0.6 && Math.abs(y - L.cy) < L.ch * 0.6) humanPass();
      }
      function onMove(e) {
        const { x, y } = pt(e);
        if (drag) { drag.x = x; drag.y = y; if (Math.hypot(x - drag.x0, y - drag.y0) > 10) drag.moved = true; return; }
        if (e.pointerType === 'mouse') { const i = canAct() ? handIndexAt(x, y) : -1; if (i !== hover) { hover = i; if (i >= 0) sel = i; } canvas.style.cursor = i >= 0 || hitButton(x, y) ? 'pointer' : 'default'; }
      }
      function onUp() {
        if (!drag) return;
        const d = drag; drag = null;
        const hand = st ? st.players[viewer].hand : [];
        const i = hand.findIndex((c) => c.id === d.id);
        if (i < 0) return;
        if (!d.moved || d.y < L.handTop - L.ch * 0.15) tryHumanPlay(i);
      }
      function onCancel() { drag = null; }
      function onKey(e) {
        const k = e.key;
        if (screen === 'menu' && k === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) { startMatch(); return; }
        if (screen !== 'play') return;
        if (k === 'Escape' || k === 'p') { paused ? (paused = false, hideOv()) : showPause(); e.preventDefault(); return; }
        if (paused) return;
        audio();
        if (covered) { if (k === ' ' || k === 'Enter') { covered = false; e.preventDefault(); } return; }
        if (picker) {
          const idx = '12345'.indexOf(k);
          if (idx >= 0) choosePicker(R.SHAPES[idx]);
          else if (k === 'ArrowLeft' || k === 'ArrowRight') { picker.k = ((picker.k || 0) + (k === 'ArrowLeft' ? 4 : 1)) % 5; }
          else if (k === 'Enter' || k === ' ') choosePicker(R.SHAPES[picker.k || 0]);
          e.preventDefault(); return;
        }
        const n = st ? st.players[viewer].hand.length : 0;
        if (k === 'ArrowLeft') { sel = sel <= 0 ? n - 1 : sel - 1; hover = -1; e.preventDefault(); }
        else if (k === 'ArrowRight') { sel = sel >= n - 1 ? 0 : sel + 1; hover = -1; e.preventDefault(); }
        else if (k === 'ArrowUp' || k === 'Enter' || k === ' ') { if (sel >= 0 && sel < n) tryHumanPlay(sel); else if (n) sel = 0; e.preventDefault(); }
        else if (k === 'ArrowDown' || k === 'm' || k === 'M') { humanPass(); e.preventDefault(); }
        else if (k === 'l' || k === 'L') callLastCard();
        else if (k === 'c' || k === 'C') { const w = humanCatchable(); if (w) catchPlayer(w, viewer); }
      }
      function choosePicker(shape) {
        if (!picker) return;
        const c = picker.card; picker = null;
        doPlay(viewer, c, shape);
      }
      function onVis() { if (document.hidden && screen === 'play' && !paused && !online()) showPause(); }
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onCancel);
      window.addEventListener('keydown', onKey);
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', onVis);

      // ---------- update / draw ----------
      function update(dt) {
        if (paused) return;
        time += dt;
        for (let i = 0; i < timers.length; i++) { if (time >= timers[i].at) { const f = timers[i].fn; timers.splice(i, 1); i--; f(); } }
        if (st && screen === 'play') updateLastCard();
        shake = Math.max(0, shake - dt * 30); turnPulse = Math.max(0, turnPulse - dt * 2); rejectT = Math.max(0, rejectT - dt); hintT += dt;
        if (picker) picker.t += dt;
        layout();
        const k = 1 - Math.exp(-dt * 15);
        sprites.forEach((s) => {
          if (s.delay > 0) { s.delay -= dt; return; }
          s.x += (s.tx - s.x) * k; s.y += (s.ty - s.y) * k; s.r += (s.tr - s.r) * k; s.w += (s.tw - s.w) * k;
          const df = s.tface - s.face; s.face += Math.sign(df) * Math.min(Math.abs(df), dt * 5);
        });
        for (const b of bubbles) b.t += dt;
        bubbles = bubbles.filter((b) => b.t < b.life);
        for (const f of floats) { f.t += dt; f.y -= dt * (f.big ? 30 : 50); }
        floats = floats.filter((f) => f.t < 1.3);
        for (const p of parts) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.rot !== undefined) p.rot += dt * 5; }
        parts = parts.filter((p) => p.life > 0);
      }
      function drawCard(s, dim = 0) {
        const showFace = s.face > 0.5, sx = Math.abs(s.face * 2 - 1);
        const im = cardImg(showFace ? s.c : null, Math.round(s.w));
        const w = s.w, h = w * 1.42;
        let x = s.x, y = s.y;
        if (drag && drag.moved && drag.id === s.c.id) { x = drag.x; y = drag.y - h * 0.3; }
        if (rejectT > 0 && rejectId === s.c.id) x += Math.sin(rejectT * 60) * 5;
        ctx.save(); ctx.translate(x, y); ctx.rotate(s.r); ctx.scale(Math.max(0.02, sx), 1);
        ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = w * 0.12; ctx.shadowOffsetY = w * 0.05;
        ctx.drawImage(im, -w / 2 - 4, -h / 2 - 4, im.width / dpr, im.height / dpr);
        if (dim) { ctx.shadowColor = 'transparent'; rrect(ctx, -w / 2, -h / 2, w, h, w * 0.1); ctx.fillStyle = `rgba(10,30,18,${dim})`; ctx.fill(); }
        ctx.restore();
      }
      function drawAvatar(x, y, pl, active, count) {
        const r = 19;
        ctx.font = `800 12.5px ${FONT}`;
        const label = `${pl.name}${pl.level ? ' · ' + pl.level[0].toUpperCase() : ''}`;
        const pw = Math.max(ctx.measureText(label).width, count !== undefined ? 36 : 0) + r * 2 + 22;
        ctx.save();
        rrect(ctx, x - r - 4, y - r - 4, pw, r * 2 + 8, r + 4);
        const g = ctx.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, active ? 'rgba(70,52,10,.92)' : 'rgba(8,22,14,.78)'); g.addColorStop(1, active ? 'rgba(40,28,4,.92)' : 'rgba(0,10,5,.78)');
        ctx.fillStyle = g; if (active) { ctx.shadowColor = '#ffd43b'; ctx.shadowBlur = 14 + Math.sin(time * 6) * 6; } ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = active ? '#ffd43b' : 'rgba(255,248,232,.18)'; ctx.lineWidth = active ? 2 : 1; ctx.stroke(); ctx.restore();
        kit.draw(ctx, pl.cid, pl.emoji, x, y, r, active ? '#ffd43b' : pl.color);
        ctx.fillStyle = '#fff'; ctx.font = `800 12.5px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(label, x + r + 8, count !== undefined ? y - 7 : y);
        if (count !== undefined) {
          ctx.fillStyle = count === 1 ? '#ff6b6b' : 'rgba(255,255,255,.12)'; rrect(ctx, x + r + 7, y + 1, 38, 15, 7); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = `700 11px ${FONT}`; ctx.fillText(`🃏 ${count}`, x + r + 11, y + 9);
        }
        ctx.textAlign = 'center';
      }
      function btn(x, y, w, h, label, col, fn, pulse) {
        buttons.push({ x, y, w, h, fn });
        const sc = pulse ? 1 + Math.sin(time * 9) * 0.05 : 1;
        ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(sc, sc);
        ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
        rrect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = col; ctx.fill(); ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(h * 0.4)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 1);
        ctx.restore();
      }
      function bubblePos(p) {
        const seat = seatOf(p);
        if (!seat) return { x: Math.min(W - 90, Math.max(90, W * 0.3)), y: L.handTop - 34, up: false };
        return { x: clamp(seat.x, 80, W - 80), y: seat.y + 46 + L.och, up: true };
      }
      function draw() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, W, H);
        buttons = [];
        if (!st) { drawMenuDeco(); return; }
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        // market label & glow
        const myTurnNoCard = canAct() && !R.legal(st, viewer).length;
        if (myTurnNoCard) { ctx.save(); ctx.shadowColor = '#ffd43b'; ctx.shadowBlur = 20 + Math.sin(time * 6) * 10; ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 3; rrect(ctx, L.mx - L.cw / 2 - 5, L.cy - L.ch / 2 - 9, L.cw + 10, L.ch + 14, 12); ctx.stroke(); ctx.restore(); }
        // sprites
        const list = [...sprites.values()].filter((s) => s.z >= 0);
        const moving = (s) => Math.abs(s.x - s.tx) + Math.abs(s.y - s.ty) > 6 || (drag && drag.moved && drag.id === s.c.id);
        list.sort((a, b) => (moving(a) - moving(b)) || (a.z - b.z));
        const legalOn = canAct();
        for (const s of list) {
          if (s.z >= 60 && s.z < 94) continue;
          let a = 0;
          if (legalOn && s.z >= 200 && !R.canPlay(st, s.c)) a = 0.42;
          drawCard(s, a);
        }
        ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`MARKET · ${st.market.length}`, L.mx, L.cy + L.ch / 2 + 14);
        // called shape / pending
        if (st.called) {
          const x = L.px, y = L.cy - L.ch / 2 - 22;
          ctx.save(); ctx.translate(x, y); ctx.scale(1 + Math.sin(time * 5) * 0.04, 1 + Math.sin(time * 5) * 0.04);
          rrect(ctx, -46, -14, 92, 28, 14); ctx.fillStyle = CREAM; ctx.fill(); ctx.fillStyle = RED;
          shapePath(ctx, st.called, -28, 0, 8); ctx.fill(); ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText('NEED', -14, 1); ctx.restore();
        }
        if (st.pending) {
          const x = L.px + L.cw * 0.5, y = L.cy - L.ch * 0.5, r = 18 + Math.sin(time * 8) * 2;
          ctx.fillStyle = '#e03131'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = `900 15px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(`+${st.pending.count}`, x, y + 1);
        }
        // opponents avatars
        st.players.forEach((pl, p) => {
          const seat = seatOf(p);
          if (seat) drawAvatar(seat.x - 30, seat.y, match.players[p], st.turn === p && !st.over, pl.hand.length);
        });
        ctx.restore();
        // my info row
        const me = match.players[viewer];
        const infoY = L.handTop - L.ch * 0.36 - 20;
        drawAvatar(18 + 17, infoY, me, st.turn === viewer && !st.over, undefined);
        if (canAct()) {
          ctx.save(); ctx.globalAlpha = 0.7 + Math.sin(time * 5) * 0.3; ctx.fillStyle = '#ffd43b'; ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'left';
          ctx.fillText('YOUR TURN', 18 + 17 + 23, infoY + 10); ctx.restore();
        } else if (!st.over && !isHuman(st.turn)) {
          ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = `600 12px ${FONT}`; ctx.textAlign = 'left';
          ctx.fillText(`${match.players[st.turn].name} thinking${'.'.repeat(1 + Math.floor(time * 3) % 3)}`, 18 + 17 + 23, infoY + 10);
        }
        // last card / catch buttons
        const myN = st.players[viewer].hand.length;
        const myWin = lcWin.find((w) => w.p === viewer && !w.done);
        const bw = Math.min(150, W * 0.38), bh = 40, bx = W - bw - 12, by = infoY - bh / 2;
        if (myWin) {
          btn(bx, by, bw, bh, 'LAST CARD! ☝️', '#f08c00', callLastCard, true);
          const frac = clamp((myWin.until - time) / 2.6, 0, 1);
          ctx.fillStyle = '#ffd43b'; ctx.fillRect(bx + 14, by + bh + 4, (bw - 28) * frac, 4);
        } else if (st.rules.lastCard && canAct() && myN === 2 && !precall[viewer]) btn(bx, by, bw, bh, 'Last card ☝️', 'rgba(240,140,0,.75)', callLastCard, false);
        else if (precall[viewer] && myN <= 2 && !st.over) { ctx.fillStyle = '#ffd43b'; ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'right'; ctx.fillText('LAST CARD CALLED ☝️', W - 14, infoY); }
        const cw = humanCatchable();
        if (cw && !myWin) btn(bx, by, bw, bh, `CATCH ${match.players[cw.p].name.toUpperCase()}! 🫵`, '#e03131', () => catchPlayer(cw, viewer), true);
        // top bar
        btn(10, 8, 38, 34, '☰', 'rgba(0,0,0,.35)', showPause, false);
        ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        const right = cfg.match === 'p100' ? `${me.name}: ${me.total}/100` : cfg.match === 'wins3' ? `Wins ${me.wins}/3` : 'Quick';
        ctx.fillText(`R${match.round} · ${right}`, W - 12, 25);
        // bubbles
        for (const b of bubbles) drawBubble(b);
        // floats
        for (const f of floats) {
          const a = clamp(1.3 - f.t, 0, 1), s = f.big ? easeOutBack(Math.min(1, f.t * 4)) : 1;
          ctx.save(); ctx.globalAlpha = a; ctx.translate(f.x, f.y); ctx.scale(s, s);
          ctx.font = `900 ${f.big ? 24 : 18}px ${FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(f.text, 0, 0); ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0); ctx.restore();
        }
        for (const p of parts) { ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.c; if (p.rot !== undefined) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2); ctx.fill(); } }
        ctx.globalAlpha = 1;
        // hint
        if (hint && hintT < 3.5 && !covered) {
          ctx.save(); ctx.globalAlpha = clamp(3.5 - hintT, 0, 1); ctx.font = `700 13px ${FONT}`; const tw = ctx.measureText(hint).width + 24;
          const hy = L.cy + L.ch / 2 + 38;
          rrect(ctx, W / 2 - tw / 2, hy - 14, tw, 28, 14); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(hint, W / 2, hy + 1); ctx.restore();
        }
        if (turnPulse > 0 && canAct()) { const gg = ctx.createLinearGradient(0, L.handTop - 60, 0, H); gg.addColorStop(0, 'rgba(255,212,59,0)'); gg.addColorStop(1, `rgba(255,212,59,${turnPulse * 0.25})`); ctx.fillStyle = gg; ctx.fillRect(0, L.handTop - 60, W, H); }
        if (picker) drawPicker();
        if (covered && st && !st.over) drawCover();
      }
      function drawBubble(b) {
        const pos = bubblePos(b.p), s = easeOutBack(Math.min(1, b.t * 5)), a = clamp((b.life - b.t) * 4, 0, 1);
        ctx.save(); ctx.globalAlpha = a; ctx.translate(pos.x, pos.y); ctx.scale(s, s);
        ctx.font = `800 14px ${FONT}`; const tw = Math.min(W - 30, ctx.measureText(b.text).width + 22), h = 32;
        ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
        ctx.fillStyle = '#fff'; rrect(ctx, -tw / 2, -h / 2, tw, h, 16); ctx.fill();
        ctx.beginPath(); if (pos.up) { ctx.moveTo(-8, -h / 2 + 1); ctx.lineTo(0, -h / 2 - 9); ctx.lineTo(8, -h / 2 + 1); } else { ctx.moveTo(-8, h / 2 - 1); ctx.lineTo(-14, h / 2 + 9); ctx.lineTo(4, h / 2 - 1); } ctx.fill();
        ctx.shadowColor = 'transparent'; ctx.fillStyle = '#1a1a1a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.text, 0, 1, tw - 12);
        ctx.restore();
      }
      function drawPicker() {
        const t = Math.min(1, picker.t * 5);
        ctx.fillStyle = `rgba(0,0,0,${0.6 * t})`; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.min(30, W * 0.08)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const r = Math.min(40, W / 12), cx = W / 2, cy = H * 0.45;
        ctx.fillText('WHOT! I need…', cx, cy - r * 2.6);
        R.SHAPES.forEach((s, i) => {
          const row = W < 460 ? (i < 3 ? 0 : 1) : 0;
          const x = W < 460 ? (row === 0 ? cx + (i - 1) * r * 2.5 : cx + (i - 3.5) * r * 2.5) : cx + (i - 2) * r * 2.5;
          const y = cy + row * r * 2.5;
          const sc = easeOutBack(clamp(picker.t * 5 - i * 0.15, 0, 1)) * ((picker.k || 0) === i && !drag ? 1.08 : 1);
          ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
          ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 12; ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
          ctx.shadowColor = 'transparent'; ctx.fillStyle = RED; shapePath(ctx, s, 0, 0, r * 0.52); ctx.fill();
          if ((picker.k || 0) === i) { ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 4, 0, Math.PI * 2); ctx.stroke(); }
          ctx.restore();
          const cnt = st.players[viewer].hand.filter((c) => c.s === s && c.id !== picker.card.id).length;
          ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = `600 11px ${FONT}`; ctx.fillText(`${SNAME[s]}${cnt ? ' ·' + cnt : ''}`, x, y + r + 12);
          buttons.push({ x: x - r, y: y - r, w: r * 2, h: r * 2, fn: () => choosePicker(s) });
        });
        btn(cx - 60, cy + r * (W < 460 ? 4.6 : 2.3), 120, 36, 'Cancel', 'rgba(255,255,255,.2)', () => { picker = null; }, false);
      }
      function drawCover() {
        ctx.fillStyle = 'rgba(8,25,15,.92)'; ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `60px ${EMO}`; ctx.fillText('🤝', W / 2, H * 0.38);
        ctx.fillStyle = '#fff'; ctx.font = `900 26px ${FONT}`; ctx.fillText(`Pass to ${match.players[viewer].name}`, W / 2, H * 0.48);
        ctx.font = `600 15px ${FONT}`; ctx.globalAlpha = 0.6 + Math.sin(time * 4) * 0.3; ctx.fillText('No peeping! Tap when ready', W / 2, H * 0.54); ctx.globalAlpha = 1;
      }
      function drawMenuDeco() {
        const cs = [{ s: 'circle', n: 7 }, { s: 'whot', n: 20 }, { s: 'star', n: 5 }, { s: 'triangle', n: 2 }, { s: 'cross', n: 14 }];
        const w = Math.min(90, W / 5);
        cs.forEach((c, i) => {
          const im = cardImg(c, w), a = (i - 2) * 0.22 + Math.sin(time + i) * 0.03;
          ctx.save(); ctx.translate(W / 2 + (i - 2) * w * 0.55, H - w * 0.6 + Math.abs(i - 2) * 8); ctx.rotate(a);
          ctx.globalAlpha = 0.5; ctx.drawImage(im, -w / 2 - 4, -w * 0.71 - 4, im.width / dpr, im.height / dpr); ctx.restore();
        });
      }
      function frame(now) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000) || 0);
        last = now;
        update(dt);
        draw();
      }
      resize();
      showMenu();
      if (netAvail() && window.ArcadiaNet.peekInvite && window.ArcadiaNet.peekInvite('whot')) { cfg.mode = 'online'; setTimeout(() => { if (!destroyed) startMatch(); }, 300); }
      last = performance.now();
      raf = requestAnimationFrame(frame);

      return {
        _dev: {
          net() { return { seat: net ? net.seat : null, game: net ? net.game : -1, ply: net ? net.ply : 0, screen, over: screen === 'over', round: match ? match.round : 0,
            key: st ? [st.turn, st.market.length, st.pile.map((c) => c.id).join('.'), st.players.map((p) => p.hand.map((c) => c.id).join('.')).join('|'), match.players.map((p) => p.total).join('/')].join(' ') : '' }; },
          playRandom() {
            if (online() && screen === 'round' && net.seat === 0 && ov.querySelector('[data-act=next]')) { ov.querySelector('[data-act=next]').click(); return true; }
            if (!canAct()) return false;
            const ms = R.legal(st, viewer); if (!ms.length) { humanPass(); return true; }
            const c = ms[Math.floor(Math.random() * ms.length)]; doPlay(viewer, c, c.s === 'whot' ? 'circle' : null); return true;
          },
          finish(w) { if (!st || !match || screen === 'menu' || screen === 'over') return; timers = []; st.over = true; st.winner = w; reveal = true; endMatch(w, st.players.map((pl) => R.handValue(pl.hand))); } },
        destroy() {
          destroyed = true; if (wager.match) wager.settle(null); netLeave();
          cancelAnimationFrame(raf);
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerup', onUp);
          canvas.removeEventListener('pointercancel', onCancel);
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('resize', resize);
          document.removeEventListener('visibilitychange', onVis);
          ov.removeEventListener('click', onOvClick);
          if (ac) { try { ac.close(); } catch (e) { /* ignore */ } ac = null; }
          timers = []; sprites.clear(); cache.clear(); parts = []; bubbles = [];
          [canvas, style, ov, stakeBar].forEach((n) => n.parentNode && n.parentNode.removeChild(n));
        },
      };
    },
  });
})();
