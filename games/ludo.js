(() => {
  'use strict';

  // =====================================================================
  //  PURE RULES ENGINE — Ludo (15x15 cross board, 52-square track)
  //  Token progress rp: -1 = base, 0..50 = main track (relative to own
  //  start), 51..55 = home column, 56 = home (finished).
  // =====================================================================
  const LR = (() => {
    const TRACK = [];
    for (let c = 1; c <= 5; c++) TRACK.push([c, 6]);
    for (let r = 5; r >= 0; r--) TRACK.push([6, r]);
    TRACK.push([7, 0]);
    for (let r = 0; r <= 5; r++) TRACK.push([8, r]);
    for (let c = 9; c <= 14; c++) TRACK.push([c, 6]);
    TRACK.push([14, 7]);
    for (let c = 14; c >= 9; c--) TRACK.push([c, 8]);
    for (let r = 9; r <= 14; r++) TRACK.push([8, r]);
    TRACK.push([7, 14]);
    for (let r = 14; r >= 9; r--) TRACK.push([6, r]);
    for (let c = 5; c >= 0; c--) TRACK.push([c, 8]);
    TRACK.push([0, 7]); TRACK.push([0, 6]);
    const START = [0, 13, 26, 39];             // red, green, yellow, blue
    const STARS = [8, 21, 34, 47];
    const SAFE = new Set([...START, ...STARS]);
    const HOME_COL = [[1, 2, 3, 4, 5].map((c) => [c, 7]), [1, 2, 3, 4, 5].map((r) => [7, r]), [13, 12, 11, 10, 9].map((c) => [c, 7]), [13, 12, 11, 10, 9].map((r) => [7, r])];
    const DEFAULT_RULES = { threeSixes: true, exactFinish: true, captureBonus: true, homeBonus: true };
    const absOf = (color, rp) => (rp >= 0 && rp <= 50 ? (START[color] + rp) % 52 : -1);
    function newGame(colors, rules) {
      return { players: colors.map((c) => ({ color: c, tokens: [-1, -1, -1, -1], place: 0, captures: 0 })), turn: 0, dice: 0, sixes: 0, phase: 'roll', rules: Object.assign({}, DEFAULT_RULES, rules || {}), ranking: [], over: false };
    }
    function movesFor(st, p, roll) {
      const pl = st.players[p], out = [];
      pl.tokens.forEach((rp, t) => {
        let to;
        if (rp === 56) return;
        if (rp === -1) { if (roll !== 6) return; to = 0; }
        else { to = rp + roll; if (to > 56) { if (st.rules.exactFinish) return; to = 56; } }
        const captures = [];
        const a = absOf(pl.color, to);
        if (a >= 0 && !SAFE.has(a)) {
          st.players.forEach((q, qi) => { if (qi === p) return; q.tokens.forEach((qr, qt) => { if (absOf(q.color, qr) === a) captures.push({ p: qi, t: qt }); }); });
        }
        out.push({ t, from: rp, to, captures, finish: to === 56 });
      });
      return out;
    }
    function advance(st) {
      st.sixes = 0; st.phase = 'roll';
      const n = st.players.length; let q = st.turn;
      for (let i = 0; i < n; i++) { q = (q + 1) % n; if (!st.players[q].place) break; }
      st.turn = q;
    }
    function roll(st, v) {
      if (st.over || st.phase !== 'roll') return null;
      st.dice = v;
      if (v === 6) {
        st.sixes++;
        if (st.rules.threeSixes && st.sixes >= 3) { advance(st); return { forfeit: true, moves: [] }; }
      } else st.sixes = 0;
      const m = movesFor(st, st.turn, v);
      if (m.length) st.phase = 'move';
      else if (v !== 6) advance(st);
      return { forfeit: false, moves: m };
    }
    function move(st, p, t) {
      if (st.over || st.turn !== p || st.phase !== 'move') return null;
      const r = st.dice;
      const mv = movesFor(st, p, r).find((m) => m.t === t);
      if (!mv) return null;
      const pl = st.players[p];
      pl.tokens[t] = mv.to;
      for (const c of mv.captures) st.players[c.p].tokens[c.t] = -1;
      pl.captures += mv.captures.length;
      let extra = r === 6 || (mv.captures.length > 0 && st.rules.captureBonus) || (mv.finish && st.rules.homeBonus);
      if (r !== 6) st.sixes = 0;
      let done = false;
      if (pl.tokens.every((x) => x === 56)) {
        st.ranking.push(p); pl.place = st.ranking.length; extra = false; done = true;
        const left = st.players.map((q, i) => i).filter((i) => !st.players[i].place);
        if (left.length <= 1) { left.forEach((i) => { st.ranking.push(i); st.players[i].place = st.ranking.length; }); st.over = true; st.phase = 'done'; }
      }
      if (!st.over) { if (extra) st.phase = 'roll'; else advance(st); }
      return Object.assign({}, mv, { extra, done });
    }
    function threats(st, p, a) {
      if (a < 0 || SAFE.has(a)) return 0;
      let n = 0;
      st.players.forEach((q, qi) => {
        if (qi === p || q.place) return;
        q.tokens.forEach((qr) => {
          if (qr < 0 || qr > 50) return;
          const d = (a - absOf(q.color, qr) + 52) % 52;
          if (d >= 1 && d <= 6 && qr + d <= 50) n++;
        });
      });
      return n;
    }
    function aiChoose(st, p, moves, level, rnd = Math.random) {
      if (!moves.length) return null;
      if (level === 'easy' && rnd() < 0.55) return moves[Math.floor(rnd() * moves.length)];
      const col = st.players[p].color;
      let best = moves[0], bs = -Infinity;
      for (const m of moves) {
        let s = m.to * 0.25;
        const a = absOf(col, m.to), fromA = absOf(col, m.from);
        if (m.captures.length) s += level === 'hard' ? 60 + m.captures.reduce((t, c) => t + st.players[c.p].tokens[c.t] * 0.6, 0) : 45;
        if (m.finish) s += 40;
        if (m.from === -1) s += 28;
        if (m.from <= 50 && m.to > 50 && !m.finish) s += 22;
        if (a >= 0 && SAFE.has(a)) s += 14;
        if (level !== 'easy') {
          const w = level === 'hard' ? 26 : 12;
          if (m.captures.length === 0) s -= threats(st, p, a) * w; else s -= threats(st, p, a) * w * 0.4;
          if (m.from >= 0 && fromA >= 0) s += threats(st, p, fromA) * (level === 'hard' ? 18 : 6);
        }
        if (level === 'medium') s += rnd() * 6;
        if (s > bs) { bs = s; best = m; }
      }
      return best;
    }
    return { TRACK, START, STARS, SAFE, HOME_COL, DEFAULT_RULES, absOf, newGame, movesFor, roll, move, advance, threats, aiChoose };
  })();

  // =====================================================================
  //  PRESENTATION
  // =====================================================================
  const COLS = [
    { name: 'Red', c: '#ef3b4f', d: '#a3142a', l: '#ff8a96' },
    { name: 'Green', c: '#27b46a', d: '#11703e', l: '#7fe3a9' },
    { name: 'Yellow', c: '#f7c22d', d: '#b8860b', l: '#ffe58a' },
    { name: 'Blue', c: '#2f80ef', d: '#1648a3', l: '#8ab8ff' },
  ];
  const BASE_C = [[3, 3], [12, 3], [12, 12], [3, 12]];
  const CENTER_T = [[6.55, 7.5], [7.5, 6.55], [8.45, 7.5], [7.5, 8.45]];
  const CPU_POOL = [{ name: 'Tunde', emoji: '😎' }, { name: 'Amaka', emoji: '💅' }, { name: 'Chidi', emoji: '🤓' }, { name: 'Bisi', emoji: '😏' }, { name: 'Emeka', emoji: '🧔🏿' }, { name: 'Ngozi', emoji: '👩🏾' }];
  const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const EMO = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const SAY = {
    chop: ['I don chop you! 🍽️', 'Oya go home! 😂', 'Sorry o! 🏠', 'Back to base! 👋'],
    cry: ['Haba! 😭', 'Why me?! 😫', 'Chai! 😩'],
    six: ['Six! 🔥', 'Sixer! 🎲', 'E choke! 🔥'],
    home: ['One don reach! 🏠', 'Safe home! 🏠'],
    three: ['Three sixes — wahala! 😵'],
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutBack = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function starPath(c, x, y, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
  const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };

  ArcadeGames.register({
    id: 'ludo',
    title: 'Ludo',
    zone: 'teen',
    tagline: 'Roll sixes, chop rivals, race all four home!',
    icon: '🎲',
    color: '#2fb36a',
    rules: LR,
    create(root, api) {
      if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;-webkit-tap-highlight-color:transparent';
      canvas.tabIndex = 0;
      root.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      const style = document.createElement('style');
      style.textContent = `
.ludo-ov{position:absolute;inset:0;display:flex;background:rgba(10,12,30,.7);backdrop-filter:blur(3px);z-index:5;font-family:${FONT};color:#fff;overflow:auto;padding:10px;box-sizing:border-box}
.ludo-panel{width:min(420px,100%);background:linear-gradient(160deg,#25265a,#14152f);border:1px solid rgba(255,255,255,.14);border-radius:20px;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,.6);text-align:center;box-sizing:border-box;margin:auto}
.ludo-logo{font:900 50px/1 ${FONT};letter-spacing:1px;margin:2px 0 6px}
.ludo-logo span{display:inline-block;text-shadow:0 4px 0 rgba(0,0,0,.35)}
.ludo-sub{font-size:13px;opacity:.8;margin-bottom:10px;line-height:1.35}
.ludo-row{display:flex;align-items:center;gap:6px;margin:6px 0}
.ludo-row label{width:76px;flex:0 0 76px;text-align:left;font-size:11px;opacity:.7;text-transform:uppercase;letter-spacing:.5px}
.ludo-seg{display:flex;flex:1;background:rgba(0,0,0,.3);border-radius:12px;padding:3px;gap:3px;min-width:0}
.ludo-seg button{flex:1;border:0;background:transparent;color:#fff;font:600 13px ${FONT};padding:9px 2px;border-radius:9px;cursor:pointer;min-width:0}
.ludo-seg button.on{background:#fff;color:#1d1e45;box-shadow:0 2px 8px rgba(0,0,0,.35)}
.ludo-sw{width:100%;height:24px;border-radius:7px;display:block;border:2px solid transparent;box-sizing:border-box}
.ludo-seg button.on .ludo-sw{border-color:#1d1e45}
.ludo-big{display:block;width:100%;margin:12px 0 8px;border:0;border-radius:14px;padding:15px;font:900 20px ${FONT};color:#fff;background:linear-gradient(180deg,#36d17f,#17924f);box-shadow:0 5px 0 #0c5c31,0 10px 24px rgba(0,0,0,.4);cursor:pointer}
.ludo-big:active{transform:translateY(3px);box-shadow:0 2px 0 #0c5c31}
.ludo-links{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.ludo-btn{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);color:#fff;font:600 14px ${FONT};padding:10px 14px;border-radius:12px;cursor:pointer}
.ludo-rule{display:flex;gap:10px;align-items:center;text-align:left;padding:7px 2px;border-bottom:1px solid rgba(255,255,255,.07)}
.ludo-rule b{display:block;font-size:14px}.ludo-rule span{font-size:12px;opacity:.7}
.ludo-tg{flex:0 0 46px;height:26px;border-radius:13px;background:#4a4b6b;position:relative;border:0;cursor:pointer}
.ludo-tg:after{content:'';position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:.15s}
.ludo-tg.on{background:#27b46a}.ludo-tg.on:after{left:23px}
.ludo-h{font:900 26px ${FONT};margin:2px 0 6px}
.ludo-pod{display:flex;align-items:flex-end;justify-content:center;gap:8px;margin:10px 0}
.ludo-pod div{flex:1;max-width:110px;border-radius:12px 12px 4px 4px;padding:8px 4px;font-size:13px;font-weight:700}`;
      root.appendChild(style);
      const ov = document.createElement('div');
      ov.className = 'ludo-ov';
      root.appendChild(ov);

      const store = api.storage;
      const saved = store.get('cfg', {}) || {};
      const cfg = Object.assign({ mode: 'cpu', players: 4, level: 'medium', color: 0, speed: 1, timer: 0, autoMove: true, sound: true }, saved);
      cfg.rules = Object.assign({}, LR.DEFAULT_RULES, saved.rules || {});
      let best = store.get('best', 0);
      let W = 0, H = 0, dpr = 1, raf = 0, last = 0, time = 0, destroyed = false, paused = false;
      let screen = 'menu', st = null, meta = [], vis = [], L = {}, boardImg = null, bgImg = null;
      let timers = [], parts = [], floats = [], bubbles = [], buttons = [], shake = 0;
      let dice = { face: 6, rolling: false, t: 0, rot: 0, land: 0, x: 0, y: 0 };
      let moves = [], selIdx = 0, busy = true, turnClock = 0, sixFlash = 0, reported = false;
      let ffQ = null, muted = false; // fast-forward replay of an online room's history
      const after = (ms, fn) => { if (ffQ) ffQ.push(fn); else timers.push({ at: time + ms / 1000, fn }); };
      // ---------- online play (ArcadiaNet): seat i plays player i; the roller sends the dice value ----------
      let net = null;
      const online = () => !!net;
      const netAvail = () => !!window.ArcadiaNet && !api.isKids;
      if (cfg.mode === 'online' && !netAvail()) cfg.mode = 'cpu';
      const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const playerName = () => (api.character && api.character.name) || 'Player';
      const ONLINE_COLS = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
      function netStart(room) {
        net = { room, seat: room.seat, n: room.seats || 2, game: 0, ply: 0, inbox: [], offs: [], wm: null, wait: '', ff: false };
        cfg.mode = 'online';
        const past = [];
        for (const m of room.history) {
          if (m.t === 'rematch' && m.data && m.data.game > net.game) { net.game = m.data.game; past.length = 0; }
          else if (m.t === 'act' && m.data && m.data.game === net.game) past.push(m.data);
        }
        net.offs.push(room.on('act', (d, m) => { if (m.mine || !d) return; net.inbox.push(d); netPump(); }));
        net.offs.push(room.on('rematch', (d) => { if (!d || d.game <= net.game) return; netSettle(null); net.game = d.game; net.inbox = []; beginGame(); }));
        net.offs.push(room.on('leave', (d, m) => {
          if (m.mine || !Number.isInteger(m.seat)) return;
          const who = (room.players[m.seat] && room.players[m.seat].name) || 'A player';
          if (net.seat === 'spec') { api.toast && api.toast(who + ' left the match'); return; }
          netSettle(null); timers = []; screen = 'over'; busy = true;
          showOv(`<div class="ludo-panel"><div class="ludo-h">${esc(who)} left</div><div class="ludo-sub">The match has ended.</div>
            <button class="ludo-big" data-act="newroom">New online match ▶</button>
            <div class="ludo-links"><button class="ludo-btn" data-act="menu">Menu</button><button class="ludo-btn" data-act="exit">Exit</button></div></div>`);
        }));
        if (past.length) {
          net.inbox = past; ffQ = []; net.ff = true; muted = true;
          beginGame(true);
          while (ffQ.length) ffQ.shift()();
          ffQ = null; net.ff = false; muted = false;
          vis.forEach((arr, p) => arr.forEach((v, t) => { const [x, y] = posOf(p, t, st.players[p].tokens[t]); Object.assign(v, { x, y, q: [], cur: null, pop: 1 }); }));
          dice.rolling = false;
        } else beginGame();
      }
      function netPump() {
        if (!online() || !st) return;
        while (net.inbox.length) {
          const d = net.inbox[0];
          if (d.game !== net.game || d.ply < net.ply) { net.inbox.shift(); continue; }
          if (d.ply > net.ply) return;
          if (!net.wait || screen !== 'play' || st.over || d.p !== st.turn || d.a !== net.wait) return;
          net.inbox.shift(); net.wait = '';
          if (d.a === 'roll') doRoll(d.v); else doMove(d.t);
          return;
        }
      }
      function netSettle(winnerSeat) {
        if (!net || !net.wm) return;
        const m = net.wm; net.wm = null;
        try { Promise.resolve(window.ArcadiaWager.settle(m, winnerSeat)).catch(() => {}); } catch (e) { /* ignore */ }
      }
      function netLeave() {
        if (!net) return;
        netSettle(null);
        net.offs.forEach((f) => f()); try { net.room.close(); } catch (e) { /* ignore */ }
        net = null;
      }
      const spd = () => (meta[st.turn] && meta[st.turn].human ? 1 : cfg.speed);

      // ---------- audio ----------
      let ac = null, noise = null;
      function audio() {
        if (ac || !cfg.sound) return ac;
        try {
          ac = new (window.AudioContext || window.webkitAudioContext)();
          noise = ac.createBuffer(1, ac.sampleRate * 0.15, ac.sampleRate);
          const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
        } catch (e) { ac = null; }
        return ac;
      }
      function tone(f, dur, type = 'sine', vol = 0.12, delay = 0, slide = 0) {
        if (!cfg.sound || muted || !audio()) return;
        const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
      }
      function knock(vol, delay, freq) {
        if (!cfg.sound || muted || !audio()) return;
        const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2;
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + 0.1);
      }
      const sfx = {
        rattle: (dur) => { for (let i = 0; i < 7; i++) knock(0.4, (i / 7) * dur + Math.random() * 0.03, 900 + Math.random() * 900); },
        land: () => { knock(0.7, 0, 600); tone(110, 0.08, 'sine', 0.15); },
        hop: (i) => tone(420 + i * 45, 0.06, 'triangle', 0.08),
        capture: () => { tone(200, 0.3, 'sawtooth', 0.09, 0, -140); knock(0.9, 0, 300); tone(900, 0.25, 'sine', 0.05, 0.05, -600); },
        six: () => { tone(880, 0.12, 'square', 0.05); tone(1320, 0.18, 'square', 0.05, 0.08); },
        home: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, i * 0.07)),
        win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'triangle', 0.11, i * 0.1)),
        bad: () => tone(160, 0.3, 'sawtooth', 0.07, 0, -60),
        tick: () => tone(1100, 0.04, 'sine', 0.05),
      };

      // ---------- layout & board art ----------
      function resize() {
        dpr = Math.min(2.5, window.devicePixelRatio || 1);
        W = Math.max(280, root.clientWidth); H = Math.max(420, root.clientHeight);
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        const land = W > H * 1.15;
        let bs;
        if (land) { bs = Math.min(H - 70, W - 340); L = { land, bs, bx: (W - bs) / 2, by: 50 + (H - 60 - bs) / 2 }; }
        else { bs = Math.min(W - 14, H - 44 - 92 - 140); L = { land, bs, bx: (W - bs) / 2, by: 44 + 46 }; }
        L.cs = bs / 15;
        if (land) { L.dx = L.bx + bs + (W - L.bx - bs) / 2; L.dy = L.by + bs / 2; L.ds = Math.min(84, (W - bs) / 4); }
        else { L.dx = W / 2; L.dy = L.by + bs + 46 + (H - L.by - bs - 46) / 2; L.ds = clamp((H - L.by - bs - 46) * 0.42, 54, 84); }
        dice.x = L.dx; dice.y = L.dy;
        buildBg(); buildBoard();
      }
      function buildBg() {
        bgImg = document.createElement('canvas'); bgImg.width = canvas.width; bgImg.height = canvas.height;
        const b = bgImg.getContext('2d'); b.scale(dpr, dpr);
        const g = b.createRadialGradient(W / 2, H * 0.4, 10, W / 2, H * 0.4, Math.max(W, H) * 0.8);
        g.addColorStop(0, '#34357a'); g.addColorStop(1, '#0e0f26'); b.fillStyle = g; b.fillRect(0, 0, W, H);
        for (let i = 0; i < 40; i++) { b.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; b.beginPath(); b.arc(Math.random() * W, Math.random() * H, 20 + Math.random() * 60, 0, Math.PI * 2); b.fill(); }
      }
      function buildBoard() {
        const bs = L.bs, cs = L.cs, pad = 14;
        boardImg = document.createElement('canvas');
        boardImg.width = Math.ceil((bs + pad * 2) * dpr); boardImg.height = Math.ceil((bs + pad * 2) * dpr);
        const b = boardImg.getContext('2d'); b.scale(dpr, dpr); b.translate(pad, pad);
        b.save(); b.shadowColor = 'rgba(0,0,0,.55)'; b.shadowBlur = 24; b.shadowOffsetY = 10;
        rrect(b, -6, -6, bs + 12, bs + 12, cs * 0.6); b.fillStyle = '#f4efe4'; b.fill(); b.restore();
        rrect(b, -6, -6, bs + 12, bs + 12, cs * 0.6); b.strokeStyle = '#d8cfbd'; b.lineWidth = 2; b.stroke();
        const cell = (c, r, fill, stroke = true) => {
          const x = c * cs, y = r * cs;
          b.fillStyle = fill; b.fillRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
          if (stroke) { b.strokeStyle = 'rgba(0,0,0,.14)'; b.lineWidth = 1; b.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1); }
          const hl = b.createLinearGradient(0, y, 0, y + cs); hl.addColorStop(0, 'rgba(255,255,255,.35)'); hl.addColorStop(1, 'rgba(0,0,0,.06)');
          b.fillStyle = hl; b.fillRect(x + 1, y + 1, cs - 2, cs - 2);
        };
        LR.TRACK.forEach(([c, r]) => cell(c, r, '#ffffff'));
        for (let k = 0; k < 4; k++) {
          const col = COLS[k];
          LR.HOME_COL[k].forEach(([c, r]) => cell(c, r, col.c));
          const [sc, sr] = LR.TRACK[LR.START[k]]; cell(sc, sr, col.c);
          // start arrow
          b.fillStyle = 'rgba(255,255,255,.9)'; b.beginPath();
          const ax = (sc + 0.5) * cs, ay = (sr + 0.5) * cs, ang = [0, Math.PI / 2, Math.PI, -Math.PI / 2][k];
          b.save(); b.translate(ax, ay); b.rotate(ang); b.moveTo(cs * 0.28, 0); b.lineTo(-cs * 0.18, -cs * 0.22); b.lineTo(-cs * 0.18, cs * 0.22); b.closePath(); b.fill(); b.restore();
          // base
          const bx = [0, 9, 9, 0][k] * cs, by = [0, 0, 9, 9][k] * cs, s6 = cs * 6;
          const g = b.createLinearGradient(bx, by, bx + s6, by + s6); g.addColorStop(0, col.l); g.addColorStop(0.35, col.c); g.addColorStop(1, col.d);
          rrect(b, bx + 2, by + 2, s6 - 4, s6 - 4, cs * 0.5); b.fillStyle = g; b.fill();
          b.save(); b.shadowColor = 'rgba(0,0,0,.3)'; b.shadowBlur = 8; b.shadowOffsetY = 2;
          rrect(b, bx + cs, by + cs, cs * 4, cs * 4, cs * 0.6); b.fillStyle = '#fffaf2'; b.fill(); b.restore();
          const [cx, cy] = BASE_C[k];
          [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]].forEach(([ox, oy]) => {
            const x = (cx + ox) * cs, y = (cy + oy) * cs;
            b.fillStyle = col.c; b.globalAlpha = 0.22; b.beginPath(); b.arc(x, y, cs * 0.62, 0, Math.PI * 2); b.fill(); b.globalAlpha = 1;
            b.strokeStyle = col.c; b.lineWidth = 2; b.beginPath(); b.arc(x, y, cs * 0.62, 0, Math.PI * 2); b.stroke();
          });
        }
        LR.STARS.forEach((i) => { const [c, r] = LR.TRACK[i]; starPath(b, (c + 0.5) * cs, (r + 0.5) * cs, cs * 0.36); b.fillStyle = '#c9c1b0'; b.fill(); });
        LR.START.forEach((i, k) => { const [c, r] = LR.TRACK[i]; void c; void r; void k; });
        // center home
        const m = 7.5 * cs, o = 6 * cs, e = 9 * cs;
        const tri = [[o, o, o, e], [o, o, e, o], [e, o, e, e], [o, e, e, e]];
        tri.forEach(([x1, y1, x2, y2], k) => {
          b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.lineTo(m, m); b.closePath();
          const g = b.createLinearGradient(x1, y1, m, m); g.addColorStop(0, COLS[k].c); g.addColorStop(1, COLS[k].d); b.fillStyle = g; b.fill();
          b.strokeStyle = 'rgba(255,255,255,.6)'; b.lineWidth = 1.5; b.stroke();
        });
        starPath(b, m, m, cs * 0.55); b.fillStyle = '#fff'; b.fill();
        // gloss
        const gl = b.createLinearGradient(0, 0, bs, bs); gl.addColorStop(0, 'rgba(255,255,255,.16)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(0,0,0,.06)');
        rrect(b, -6, -6, bs + 12, bs + 12, cs * 0.6); b.fillStyle = gl; b.fill();
      }
      const cellXY = (c, r) => [L.bx + (c + 0.5) * L.cs, L.by + (r + 0.5) * L.cs];
      function posOf(p, t, rp) {
        const col = st.players[p].color;
        if (rp === -1) { const [cx, cy] = BASE_C[col], o = [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]][t]; return [L.bx + (cx + o[0]) * L.cs, L.by + (cy + o[1]) * L.cs]; }
        if (rp === 56) { const [cx, cy] = CENTER_T[col], o = [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]][t]; return [L.bx + (cx + o[0] * 0.9) * L.cs, L.by + (cy + o[1] * 0.9) * L.cs]; }
        if (rp > 50) { const [c, r] = LR.HOME_COL[col][rp - 51]; return cellXY(c, r); }
        const [c, r] = LR.TRACK[LR.absOf(col, rp)]; return cellXY(c, r);
      }
      function badgePos(i) {
        const col = st.players[i].color;
        if (L.land) { const left = col === 0 || col === 3, top = col < 2; return { x: left ? L.bx - 150 : L.bx + L.bs + 20, y: top ? L.by + 30 : L.by + L.bs - 30, w: 130 }; }
        const left = col === 0 || col === 3, top = col < 2;
        return { x: left ? L.bx + 2 : L.bx + L.bs - 150, y: top ? L.by - 24 : L.by + L.bs + 24, w: 148 };
      }

      // ---------- game flow ----------
      function startGame() {
        if (cfg.mode === 'online' && netAvail()) {
          if (online()) { if (net.seat !== 'spec') net.room.send('rematch', { game: net.game + 1 }); return; }
          hideOv(); screen = 'wait';
          const inv = window.ArcadiaNet.takeInvite && window.ArcadiaNet.takeInvite('ludo');
          window.ArcadiaNet.lobby({ game: 'ludo', title: 'Ludo', name: playerName(), char: api.character ? api.character.id : null, code: inv && inv.code, seats: cfg.players }).then((room) => {
            if (destroyed) { if (room) room.close(); return; }
            if (!room) { showMenu(); return; }
            netStart(room);
          });
          return;
        }
        beginGame();
      }
      function beginGame(replay) {
        const n = online() ? net.n : cfg.players;
        const c0 = cfg.color;
        const colors = online() ? ONLINE_COLS[n] : n === 2 ? [c0, (c0 + 2) % 4] : n === 3 ? [c0, (c0 + 1) % 4, (c0 + 2) % 4] : [c0, (c0 + 1) % 4, (c0 + 2) % 4, (c0 + 3) % 4];
        // online games share the room's rules snapshot: defaults (house toggles are local-only)
        st = LR.newGame(colors, online() ? LR.DEFAULT_RULES : cfg.rules);
        if (online()) { st.turn = (net.room.seed + net.game) % n; net.ply = 0; net.wait = ''; }
        const pool = CPU_POOL.slice().sort(() => Math.random() - 0.5);
        meta = colors.map((c, i) => {
          if (online()) { const rp = net.room.players[i] || {}; return { name: i === net.seat ? 'You' : rp.name || COLS[c].name, emoji: i === net.seat && api.character ? api.character.emoji : ['🦁', '🐸', '🐥', '🐬'][c], human: i === net.seat }; }
          if (cfg.mode === 'pnp') return { name: `${COLS[c].name}`, emoji: ['🦁', '🐸', '🐥', '🐬'][c], human: true };
          if (i === 0) return { name: 'You', emoji: (api.character && api.character.emoji) || '🙂', human: true };
          return Object.assign({ human: false, level: cfg.level }, pool[i - 1]);
        });
        vis = st.players.map((pl, p) => pl.tokens.map((rp, t) => { const [x, y] = posOf(p, t, rp); return { x, y, h: 0, q: [], cur: null, land: 0, spin: 0, sx: 1, sy: 1, pop: 0 }; }));
        parts = []; floats = []; bubbles = []; timers = []; moves = []; reported = false;
        screen = 'play'; hideOv(); paused = false;
        dice.face = 6; dice.rolling = false;
        busy = true;
        vis.forEach((arr, p) => arr.forEach((v, t) => { v.pop = -(p * 4 + t) * 0.05; }));
        if (online() && !replay && net.seat !== 'spec' && net.n === 2 && window.ArcadiaWager && window.ArcadiaWager.online) {
          const g = net.game;
          Promise.resolve().then(() => window.ArcadiaWager.online({ room: net.room, game: 'ludo', title: 'Ludo', players: [0, 1].map((k) => (net.room.players[k] && net.room.players[k].name) || 'Player ' + (k + 1)) }))
            .catch(() => null).then((m) => { if (destroyed || !online() || net.game !== g) { if (m) try { window.ArcadiaWager.settle(m, null); } catch (e) { /* ignore */ } return; } net.wm = m || null; after(300, beginTurn); });
          return;
        }
        after(700, beginTurn);
      }
      function beginTurn() {
        if (!st || screen !== 'play') return;
        if (st.over) return endGame();
        // human finished & only CPUs left → resolve instantly
        if (cfg.mode === 'cpu' && st.players[0].place) return simulateRest();
        busy = false; moves = []; turnClock = cfg.timer;
        if (online() && (!meta[st.turn].human || net.ff)) { busy = true; net.wait = 'roll'; netPump(); return; }
        if (!meta[st.turn].human) { busy = true; after(380 / cfg.speed, doRoll); }
      }
      function doRoll(forced) {
        if (!st || st.over || st.phase !== 'roll' || dice.rolling) return;
        busy = true; moves = [];
        const v = typeof forced === 'number' ? forced : 1 + Math.floor(Math.random() * 6);
        if (online()) { if (meta[st.turn].human && !net.ff) net.room.send('act', { a: 'roll', p: st.turn, v, ply: net.ply, game: net.game }); net.ply++; }
        const dur = 0.6 / spd();
        dice.rolling = true; dice.t = 0; dice.dur = dur; dice.final = v;
        sfx.rattle(dur); api.haptic(15);
        after(dur * 1000, () => {
          dice.rolling = false; dice.face = v; dice.land = 1; dice.rot = ((dice.rot + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4; sfx.land();
          const p = st.turn;
          const res = LR.roll(st, v);
          if (v === 6 && !res.forfeit) { sixFlash = 1; sfx.six(); burstAt(dice.x, dice.y, 18, [COLS[st.players[p].color].c, '#fff', '#ffd43b']); if (Math.random() < 0.5) say(p, pick(SAY.six)); }
          if (res.forfeit) { say(p, pick(SAY.three)); sfx.bad(); shake = 8; floatText(dice.x, dice.y - L.ds, 'Turn forfeited!', '#ff6b6b'); after(1000 / spd(), beginTurn); return; }
          if (!res.moves.length) {
            floatText(dice.x, dice.y - L.ds * 0.9, v === 6 ? 'Roll again!' : 'No moves', '#fff');
            after(650 / spd(), beginTurn); return;
          }
          moves = res.moves; selIdx = 0;
          if (online() && (!meta[p].human || net.ff)) { net.wait = 'move'; netPump(); return; }
          if (!meta[p].human) { after(300 / cfg.speed, () => { const m = LR.aiChoose(st, p, moves, meta[p].level); doMove(m.t); }); return; }
          const distinct = new Set(moves.map((m) => m.from === -1 ? 'base' : m.t + ':' + m.from));
          if (cfg.autoMove && (moves.length === 1 || (distinct.size === 1 && moves[0].from === -1))) { after(260, () => doMove(moves[0].t)); return; }
          busy = false; turnClock = cfg.timer;
        });
      }
      function doMove(t) {
        const p = st.turn;
        const mv = moves.find((m) => m.t === t);
        if (!mv) return;
        busy = true; moves = [];
        const steps = [];
        if (mv.from === -1) steps.push(0);
        else for (let r = mv.from + 1; r <= mv.to; r++) steps.push(r);
        const res = LR.move(st, p, t);
        if (!res) { busy = false; return; }
        if (online()) { if (meta[p].human && !net.ff) net.room.send('act', { a: 'move', p, t, ply: net.ply, game: net.game }); net.ply++; }
        const v = vis[p][t], hop = 0.13 / spd();
        steps.forEach((rp, i) => {
          const [x, y] = posOf(p, t, rp);
          const lastStep = i === steps.length - 1;
          v.q.push({ x, y, dur: mv.from === -1 ? 0.3 / spd() : hop, arc: L.cs * (mv.from === -1 ? 1.2 : 0.55), on: () => { sfx.hop(i); if (lastStep) landed(p, t, res); } });
        });
        const total = (mv.from === -1 ? 0.3 / spd() : hop * steps.length);
        res.captures.forEach((c) => {
          const cv = vis[c.p][c.t];
          const [bx, by] = posOf(c.p, c.t, -1);
          cv.q.push({ wait: total + 0.05 });
          cv.q.push({ x: bx, y: by, dur: 0.55, arc: L.cs * 4, spin: true, on: () => { sfx.tick(); cv.land = 1; } });
        });
        after((total + (res.captures.length ? 0.75 : 0.18)) * 1000, () => {
          if (res.done && !st.over) { floatText(L.bx + L.bs / 2, L.by + L.bs / 2, `${meta[p].name} finished #${st.players[p].place}! 🏁`, '#ffd43b', true); }
          beginTurn();
        });
      }
      function landed(p, t, res) {
        const v = vis[p][t]; v.land = 1;
        if (res.captures.length) {
          sfx.capture(); shake = 12; api.haptic(70);
          burstAt(v.x, v.y, 34, [COLS[st.players[res.captures[0].p].color].c, '#fff', '#ffd43b']);
          floatText(v.x, v.y - L.cs, res.captures.length > 1 ? `DOUBLE CHOP! x${res.captures.length}` : 'CHOP! 🍽️', '#fff', true);
          say(p, pick(SAY.chop));
          const victim = res.captures[0].p;
          after(500, () => say(victim, pick(SAY.cry)));
          if (res.extra && st.rules.captureBonus) after(300, () => floatText(dice.x, dice.y - L.ds * 0.9, 'Bonus roll!', '#7fe3a9'));
        } else if (res.finish) {
          sfx.home(); burstAt(v.x, v.y, 26, ['#ffd43b', '#fff', COLS[st.players[p].color].c]); say(p, pick(SAY.home));
        } else if (res.from === -1) { burstAt(v.x, v.y, 12, [COLS[st.players[p].color].c, '#fff']); }
      }
      function simulateRest() {
        let guard = 0;
        while (!st.over && guard++ < 20000) {
          const r = LR.roll(st, 1 + Math.floor(Math.random() * 6));
          if (r && r.moves.length) { const m = LR.aiChoose(st, st.turn, r.moves, meta[st.turn].level || 'medium'); LR.move(st, st.turn, m.t); }
        }
        endGame();
      }
      function endGame() {
        if (screen !== 'play') return;
        screen = 'over'; busy = true;
        const me = st.players[online() && net.seat !== 'spec' ? net.seat : 0], place = me.place, n = st.players.length;
        api.progress('rounds', 1);
        let score = 0, rep = null;
        if (cfg.mode === 'cpu') {
          const m = { easy: 1, medium: 1.25, hard: 1.6 }[cfg.level];
          const home = me.tokens.filter((x) => x === 56).length;
          score = Math.round(([0, 500, 250, 120, 50][place] + me.captures * 40 + home * 60) * m);
          if (place === 1) {
            api.progress('ludo_wins', 1);
            api.reward({ coins: Math.round((30 + 15 * (n - 1)) * m), xp: Math.round((60 + 20 * (n - 1)) * m), reason: 'Ludo champion' });
            sfx.win(); confetti();
          } else if (place === 2 && n > 2) { api.reward({ coins: Math.round(12 * m), xp: Math.round(25 * m), reason: 'Ludo 2nd place' }); sfx.home(); }
          else sfx.bad();
          if (!reported) { reported = true; try { rep = api.reportScore(score); } catch (e) { rep = null; } }
          if (score > best) { best = score; store.set('best', best); }
        } else if (online()) {
          if (net.seat !== 'spec') {
            if (place === 1) { api.progress('ludo_wins', 1); api.reward({ coins: 60 + 20 * n, xp: 100 + 20 * n, reason: 'Ludo online win' }); sfx.win(); confetti(); }
            else { api.reward({ coins: 10, xp: 30, reason: 'Ludo online' }); sfx.bad(); }
          }
          if (!net.ff) netSettle(st.ranking[0]);
        } else { api.reward({ coins: 20, xp: 30, reason: 'Ludo pass & play' }); sfx.win(); confetti(); }
        const order = st.ranking;
        const medal = ['🥇', '🥈', '🥉', '4th'];
        const hts = [96, 74, 58, 44];
        const podOrder = order.length >= 3 ? [order[1], order[0], order[2], ...order.slice(3)] : order;
        after(900, () => showOv(`<div class="ludo-panel"><div class="ludo-h">${cfg.mode === 'cpu' || (online() && net.seat !== 'spec') ? (place === 1 ? 'You win! 🎉' : place === 2 ? 'So close! 🥈' : 'Better luck next time') : meta[order[0]].name + ' wins! 🏆'}</div>
          <div class="ludo-pod">${podOrder.map((i) => { const r = st.players[i].place - 1; return `<div style="height:${hts[r]}px;background:linear-gradient(180deg,${COLS[st.players[i].color].c},${COLS[st.players[i].color].d})"><div style="font-size:22px">${medal[r]}</div>${meta[i].emoji} ${meta[i].name}<div style="font-weight:500;opacity:.85">🍽️ ${st.players[i].captures}</div></div>`; }).join('')}</div>
          ${cfg.mode === 'cpu' ? `<div class="ludo-sub">Score <b style="font-size:22px">${score}</b> · Best ${Math.max(best, score)}${rep && rep.isNewBest && score > 0 ? ' · <b style="color:#ffd43b">NEW BEST!</b>' : ''}</div>` : ''}
          ${online() && net.seat === 'spec' ? '' : `<button class="ludo-big" data-act="again">${online() ? 'Rematch ▶' : 'Play again ▶'}</button>`}
          <div class="ludo-links"><button class="ludo-btn" data-act="menu">Menu</button><button class="ludo-btn" data-act="exit">Exit</button></div></div>`));
      }

      // ---------- overlays ----------
      function hideOv() { ov.style.display = 'none'; ov.innerHTML = ''; }
      function showOv(h) { ov.innerHTML = h; ov.style.display = 'flex'; }
      function seg(key, opts) { return `<div class="ludo-seg">${opts.map(([v, t]) => `<button data-set="${key}" data-v="${v}" class="${String(cfg[key]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`; }
      const tg = (k, t, d, rule) => `<div class="ludo-rule"><div style="flex:1"><b>${t}</b><span>${d}</span></div><button class="ludo-tg ${(rule ? cfg.rules[k] : cfg[k]) ? 'on' : ''}" data-tg="${k}" data-rule="${rule ? 1 : ''}" aria-label="${t}"></button></div>`;
      function showMenu() {
        screen = 'menu'; st = null;
        const logo = 'LUDO'.split('').map((ch, i) => `<span style="color:${COLS[i].c}">${ch}</span>`).join('');
        showOv(`<div class="ludo-panel"><div class="ludo-logo">${logo} 🎲</div>
          <div class="ludo-sub">Roll a <b>6</b> to leave base · land on rivals to <b>chop</b> them · ⭐ squares are safe · race all 4 home!</div>
          <div class="ludo-row"><label>Mode</label>${seg('mode', netAvail() ? [['cpu', 'vs CPU'], ['online', '🌐 Online'], ['pnp', 'Same device']] : [['cpu', 'vs CPU'], ['pnp', 'Pass & Play']])}</div>
          ${cfg.mode === 'online' ? '<div class="ludo-sub" style="color:#9fd4ff;margin:2px 0 6px">Play friends on their own phones (2–4 players). Create a room and share the code; others can join it to watch. 2-player matches can be staked in ARB.</div>' : ''}
          <div class="ludo-row"><label>Players</label>${seg('players', [[2, '2'], [3, '3'], [4, '4']])}</div>
          ${cfg.mode === 'cpu' ? `<div class="ludo-row"><label>CPU level</label>${seg('level', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']])}</div>
          <div class="ludo-row"><label>Your colour</label><div class="ludo-seg">${COLS.map((c, i) => `<button data-set="color" data-v="${i}" class="${cfg.color === i ? 'on' : ''}" aria-label="${c.name}"><span class="ludo-sw" style="background:${c.c}"></span></button>`).join('')}</div></div>` : ''}
          <button class="ludo-big" data-act="start">${cfg.mode === 'online' ? 'Create or join a match ▶' : 'Play ▶'}</button>
          <div class="ludo-links"><button class="ludo-btn" data-act="rules">Rules & options ⚙</button><button class="ludo-btn" data-act="exit">Exit</button></div>
          <div class="ludo-sub" style="margin:10px 0 0">Best score: <b>${best}</b></div></div>`);
      }
      function showRules(back) {
        showOv(`<div class="ludo-panel"><div class="ludo-h">Rules & options</div>
          ${tg('threeSixes', 'Three 6s forfeit', 'Roll 6 three times in a row and your turn is cancelled.', true)}
          ${tg('exactFinish', 'Exact roll to finish', 'You need the exact number to reach home.', true)}
          ${tg('captureBonus', 'Bonus roll on chop', 'Capture a rival token → roll again.', true)}
          ${tg('homeBonus', 'Bonus roll on home', 'Get a token home → roll again.', true)}
          ${tg('autoMove', 'Auto-move', 'If only one move is possible, it plays itself.', false)}
          <div class="ludo-row" style="margin-top:10px"><label>Turn timer</label>${seg('timer', [[0, 'Off'], [15, '15s'], [8, '8s']])}</div>
          <div class="ludo-row"><label>CPU speed</label>${seg('speed', [[1, 'Normal'], [1.7, 'Fast'], [2.6, 'Turbo']])}</div>
          <div class="ludo-sub" style="margin-top:8px">Roll 6 = leave base + roll again. ⭐ and start squares are safe. Landing on a rival elsewhere sends it back to base.</div>
          <button class="ludo-big" data-act="${back}">Done</button></div>`);
      }
      function showPause() {
        paused = !online();
        showOv(`<div class="ludo-panel"><div class="ludo-h">Paused</div><button class="ludo-big" data-act="resume">Resume ▶</button>
          <div class="ludo-row"><label>Sound</label>${seg('sound', [[true, 'On 🔊'], [false, 'Off 🔇']])}</div>
          <div class="ludo-row"><label>CPU speed</label>${seg('speed', [[1, 'Normal'], [1.7, 'Fast'], [2.6, 'Turbo']])}</div>
          <div class="ludo-rule" style="border:0">${tg('autoMove', 'Auto-move', 'Play forced moves automatically', false).replace(/^<div class="ludo-rule">|<\/div>$/g, '')}</div>
          <div class="ludo-links" style="margin-top:8px"><button class="ludo-btn" data-act="menu">Quit to menu</button><button class="ludo-btn" data-act="exit">Exit</button></div></div>`);
      }
      function onOvClick(e) {
        const b = e.target.closest('button'); if (!b) return;
        audio(); sfx.tick();
        if (b.dataset.set) {
          const k = b.dataset.set, v = b.dataset.v;
          cfg[k] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
          if (k === 'sound' && !cfg.sound && ac) { try { ac.close(); } catch (er) { /* */ } ac = null; }
          store.set('cfg', cfg);
          if (screen === 'menu' && ov.querySelector('[data-act=start]')) return showMenu();
          b.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
          return;
        }
        if (b.dataset.tg) { const k = b.dataset.tg; if (b.dataset.rule) cfg.rules[k] = !cfg.rules[k]; else cfg[k] = !cfg[k]; b.classList.toggle('on'); store.set('cfg', cfg); return; }
        const a = b.dataset.act;
        if (a === 'start' || a === 'again') startGame();
        else if (a === 'rules') showRules('menu');
        else if (a === 'menu') { netLeave(); paused = false; timers = []; showMenu(); }
        else if (a === 'resume') { paused = false; hideOv(); }
        else if (a === 'exit') { netLeave(); api.exit(); }
        else if (a === 'newroom') { netLeave(); cfg.mode = 'online'; startGame(); }
      }
      ov.addEventListener('click', onOvClick);

      // ---------- fx ----------
      function say(p, text) { bubbles = bubbles.filter((b) => b.p !== p); bubbles.push({ p, text, t: 0, life: 1.6 }); }
      function floatText(x, y, text, color, big) { floats.push({ x, y, text, color, t: 0, big }); }
      function burstAt(x, y, n, cols) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 240; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + Math.random() * 0.5, c: pick(cols), s: 2 + Math.random() * 3.5, g: 380 }); } }
      function confetti() { for (let i = 0; i < 140; i++) parts.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 120, vy: 60 + Math.random() * 160, life: 3 + Math.random(), c: pick(['#ef3b4f', '#27b46a', '#f7c22d', '#2f80ef', '#fff']), s: 4 + Math.random() * 4, g: 50, rot: Math.random() * 6 }); }

      // ---------- input ----------
      const humanTurn = () => screen === 'play' && !paused && st && !st.over && meta[st.turn].human && !busy;
      function pt(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
      function tokenAt(x, y) {
        let bestM = null, bd = L.cs * 0.85;
        for (const m of moves) { const v = vis[st.turn][m.t], d = Math.hypot(v.x - x, v.y - y); if (d < bd) { bd = d; bestM = m; } }
        if (!bestM) {
          // tap on destination square also works
          for (const m of moves) { const [dx, dy] = posOf(st.turn, m.t, m.to); if (Math.hypot(dx - x, dy - y) < L.cs * 0.6) return m; }
        }
        return bestM;
      }
      function onDown(e) {
        audio(); canvas.focus();
        const { x, y } = pt(e);
        for (let i = buttons.length - 1; i >= 0; i--) { const b = buttons[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.fn(); return; } }
        if (!humanTurn()) return;
        if (st.phase === 'roll') {
          if (Math.hypot(x - dice.x, y - dice.y) < L.ds * 0.95) { doRoll(); return; }
          const bp = badgePos(st.turn); if (x > bp.x && x < bp.x + bp.w && Math.abs(y - bp.y) < 24) doRoll();
          return;
        }
        if (st.phase === 'move') { const m = tokenAt(x, y); if (m) doMove(m.t); }
      }
      function onMove(e) {
        if (e.pointerType !== 'mouse' || !st) return;
        const { x, y } = pt(e);
        let hand = false;
        if (humanTurn()) hand = st.phase === 'roll' ? Math.hypot(x - dice.x, y - dice.y) < L.ds : !!tokenAt(x, y);
        if (!hand) hand = buttons.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
        canvas.style.cursor = hand ? 'pointer' : 'default';
      }
      function onKey(e) {
        const k = e.key;
        if (screen === 'menu' && k === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) { startGame(); return; }
        if (screen !== 'play') return;
        if (k === 'Escape' || k === 'p') { if (paused) { paused = false; hideOv(); } else showPause(); e.preventDefault(); return; }
        if (!humanTurn()) { if (k === ' ' || k.startsWith('Arrow')) e.preventDefault(); return; }
        audio();
        if (st.phase === 'roll' && (k === ' ' || k === 'Enter' || k === 'ArrowUp')) { doRoll(); e.preventDefault(); return; }
        if (st.phase === 'move' && moves.length) {
          if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'Tab') { selIdx = (selIdx + 1) % moves.length; sfx.tick(); e.preventDefault(); }
          else if (k === 'ArrowLeft' || k === 'ArrowUp') { selIdx = (selIdx + moves.length - 1) % moves.length; sfx.tick(); e.preventDefault(); }
          else if (k === ' ' || k === 'Enter') { doMove(moves[selIdx % moves.length].t); e.preventDefault(); }
          else if ('1234'.includes(k)) { const m = moves.find((mm) => mm.t === +k - 1); if (m) doMove(m.t); }
        }
      }
      function onVis() { if (document.hidden && screen === 'play' && !paused && !online()) showPause(); }
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      window.addEventListener('keydown', onKey);
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', onVis);

      // ---------- update ----------
      function update(dt) {
        if (paused) return;
        time += dt;
        for (let i = 0; i < timers.length; i++) if (time >= timers[i].at) { const f = timers[i].fn; timers.splice(i, 1); i--; f(); }
        shake = Math.max(0, shake - dt * 35); sixFlash = Math.max(0, sixFlash - dt * 1.5);
        dice.land = Math.max(0, dice.land - dt * 5);
        if (dice.rolling) { dice.t += dt; dice.rot += dt * 18; if (Math.floor(dice.t * 16) !== dice.lastF) { dice.lastF = Math.floor(dice.t * 16); dice.face = 1 + Math.floor(Math.random() * 6); } }
        else dice.rot *= Math.pow(0.0001, dt);
        if (st && screen === 'play' && cfg.timer && humanTurn()) {
          turnClock -= dt;
          if (turnClock <= 0) { if (st.phase === 'roll') doRoll(); else if (moves.length) { const m = LR.aiChoose(st, st.turn, moves, 'medium'); doMove(m.t); } }
        }
        if (st) {
          // rest positions with stacking offsets
          const groups = new Map();
          st.players.forEach((pl, p) => pl.tokens.forEach((rp, t) => { if (rp < 0 || rp === 56) return; const [x, y] = posOf(p, t, rp); const key = Math.round(x) + ',' + Math.round(y); if (!groups.has(key)) groups.set(key, []); groups.get(key).push([p, t]); }));
          const restOff = new Map();
          groups.forEach((arr) => { if (arr.length < 2) return; arr.forEach(([p, t], i) => { const a = (i / arr.length) * Math.PI * 2 - Math.PI / 4; restOff.set(p * 4 + t, [Math.cos(a) * L.cs * 0.2, Math.sin(a) * L.cs * 0.2, 0.78]); }); });
          vis.forEach((arr, p) => arr.forEach((v, t) => {
            if (v.pop < 1) v.pop = Math.min(1, v.pop + dt * 3);
            if (!v.cur && v.q.length) { v.cur = v.q.shift(); v.cur.fx = v.x; v.cur.fy = v.y; v.cur.e = 0; }
            const w = v.cur;
            if (w) {
              w.e += dt;
              if (w.wait !== undefined) { if (w.e >= w.wait) v.cur = null; }
              else {
                const k = Math.min(1, w.e / w.dur), sn = Math.sin(Math.PI * k);
                v.x = lerp(w.fx, w.x, k); v.y = lerp(w.fy, w.y, k); v.h = sn * w.arc;
                v.sy = 1 + 0.2 * sn; v.sx = 1 - 0.12 * sn; v.spin = w.spin ? k * Math.PI * 4 : 0;
                if (k >= 1) { v.cur = null; v.h = 0; v.land = 1; v.spin = 0; if (w.on) w.on(); }
              }
              v.sc = 1;
            } else {
              const [x, y] = posOf(p, t, st.players[p].tokens[t]);
              const off = restOff.get(p * 4 + t);
              const tx = x + (off ? off[0] : 0), ty = y + (off ? off[1] : 0);
              const kk = 1 - Math.exp(-dt * 14);
              v.x += (tx - v.x) * kk; v.y += (ty - v.y) * kk; v.h = 0;
              v.sc = (v.sc || 1) + ((off ? off[2] : 1) - (v.sc || 1)) * kk;
              v.sx = 1 + 0.28 * v.land; v.sy = 1 - 0.22 * v.land;
            }
            v.land = Math.max(0, v.land - dt * 6);
          }));
        }
        for (const b of bubbles) b.t += dt;
        bubbles = bubbles.filter((b) => b.t < b.life);
        for (const f of floats) { f.t += dt; f.y -= dt * 34; }
        floats = floats.filter((f) => f.t < 1.4);
        for (const p of parts) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.rot !== undefined) p.rot += dt * 5; }
        parts = parts.filter((p) => p.life > 0);
      }

      // ---------- draw ----------
      function drawToken(v, col, hl, sel) {
        const r = L.cs * 0.38 * (v.sc || 1) * (v.pop < 1 ? easeOutBack(clamp(v.pop, 0, 1)) : 1);
        if (r <= 0.5) return;
        const c = COLS[col];
        const hy = v.y - v.h - (hl ? Math.abs(Math.sin(time * 6)) * L.cs * 0.15 : 0);
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${0.3 - Math.min(0.2, v.h / (L.cs * 10))})`;
        ctx.beginPath(); ctx.ellipse(v.x, v.y + r * 0.55, r * (1 - Math.min(0.4, v.h / (L.cs * 6))), r * 0.38, 0, 0, Math.PI * 2); ctx.fill();
        if (hl) { ctx.strokeStyle = sel ? '#fff' : c.l; ctx.lineWidth = sel ? 3 : 2; ctx.globalAlpha = 0.6 + Math.sin(time * 8) * 0.4; ctx.beginPath(); ctx.arc(v.x, v.y + r * 0.2, r * 1.35 + Math.sin(time * 6) * 2, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
        ctx.translate(v.x, hy); ctx.rotate(v.spin || 0); ctx.scale(v.sx, v.sy);
        // body
        ctx.fillStyle = c.d; ctx.beginPath(); ctx.ellipse(0, r * 0.18, r, r * 0.95, 0, 0, Math.PI * 2); ctx.fill();
        const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
        g.addColorStop(0, c.l); g.addColorStop(0.5, c.c); g.addColorStop(1, c.d);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.45, r * 0.38, r * 0.2, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      function drawDice() {
        const s = L.ds, p = st ? st.turn : 0, col = st ? COLS[st.players[p].color] : COLS[0];
        let x = dice.x, y = dice.y, rot = dice.rot, sc = 1;
        if (dice.rolling) { const k = dice.t / dice.dur; y -= Math.abs(Math.sin(k * Math.PI * 3)) * s * 0.5 * (1 - k); x += Math.sin(k * 20) * s * 0.08 * (1 - k); sc = 1 + 0.1 * Math.sin(k * 30); }
        const canRoll = st && humanTurn() && st.phase === 'roll';
        // glow pad
        ctx.save();
        const pg = ctx.createRadialGradient(dice.x, dice.y, s * 0.2, dice.x, dice.y, s * 1.2);
        pg.addColorStop(0, col.c + (canRoll ? 'aa' : '55')); pg.addColorStop(1, col.c + '00');
        ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(dice.x, dice.y, s * (1.2 + (canRoll ? Math.sin(time * 5) * 0.08 : 0)), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(dice.x, dice.y + s * 0.55, s * 0.5 * (dice.rolling ? 0.8 : 1), s * 0.14, 0, 0, Math.PI * 2); ctx.fill();
        ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc * (1 + dice.land * 0.15), sc * (1 - dice.land * 0.12));
        const h = s / 2, d = s * 0.1, r = s * 0.2;
        rrect(ctx, -h + d * 0.6, -h + d, s, s, r); ctx.fillStyle = '#b9b9c9'; ctx.fill();
        const g = ctx.createLinearGradient(-h, -h, h, h); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dcdce8');
        rrect(ctx, -h, -h, s, s, r); ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.7)'; rrect(ctx, -h + s * 0.08, -h + s * 0.06, s * 0.84, s * 0.22, r * 0.6); ctx.fill();
        const f = dice.face, pr = s * 0.085;
        for (const [px, py] of PIPS[f]) {
          const xx = px * s * 0.25, yy = py * s * 0.25;
          ctx.fillStyle = f === 1 ? col.d : '#23243f'; ctx.beginPath(); ctx.arc(xx, yy, f === 1 ? pr * 1.5 : pr, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(xx - pr * 0.3, yy - pr * 0.3, pr * 0.35, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        if (sixFlash > 0) { ctx.save(); ctx.globalAlpha = sixFlash; ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(dice.x, dice.y, s * (0.8 + (1 - sixFlash) * 0.8), 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
        // label
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 ${Math.round(clamp(s * 0.2, 12, 16))}px ${FONT}`;
        let label = '';
        if (st && !st.over) {
          const m = meta[p];
          if (canRoll) label = m.human && cfg.mode === 'pnp' ? `${m.name}: tap to roll` : 'Tap to roll 🎲';
          else if (m.human && st.phase === 'move' && !busy) label = 'Pick a token to move';
          else if (!m.human) label = `${m.name} ${dice.rolling ? 'rolling…' : 'is playing…'}`;
        }
        ctx.globalAlpha = canRoll ? 0.75 + Math.sin(time * 5) * 0.25 : 0.8;
        ctx.fillText(label, dice.x, dice.y + s * 0.95); ctx.globalAlpha = 1;
        if (cfg.timer && st && humanTurn()) {
          const frac = clamp(turnClock / cfg.timer, 0, 1);
          ctx.strokeStyle = frac < 0.3 ? '#ff6b6b' : '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(dice.x, dice.y, s * 0.82, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke();
        }
      }
      function drawBadge(i) {
        const bp = badgePos(i), pl = st.players[i], m = meta[i], col = COLS[pl.color], active = st.turn === i && !st.over;
        const x = bp.x, y = bp.y, w = bp.w, h = 38;
        ctx.save();
        if (active) { ctx.shadowColor = col.c; ctx.shadowBlur = 16 + Math.sin(time * 6) * 8; }
        rrect(ctx, x, y - h / 2, w, h, h / 2); ctx.fillStyle = active ? col.c : 'rgba(0,0,0,.35)'; ctx.fill();
        ctx.restore();
        ctx.strokeStyle = col.c; ctx.lineWidth = 2; rrect(ctx, x, y - h / 2, w, h, h / 2); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + h / 2, y, h / 2 - 4, 0, Math.PI * 2); ctx.fill();
        ctx.font = `18px ${EMO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.emoji, x + h / 2, y + 1);
        ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = `800 13px ${FONT}`;
        ctx.fillText(m.name + (m.level ? ' ·' + m.level[0].toUpperCase() : ''), x + h + 2, y - 7, w - h - 8);
        const home = pl.tokens.filter((t) => t === 56).length;
        ctx.font = `600 11px ${FONT}`; ctx.globalAlpha = 0.9;
        ctx.fillText(pl.place ? ['', '🥇 1st', '🥈 2nd', '🥉 3rd', '4th'][pl.place] : `🏠 ${home}/4 · 🍽️ ${pl.captures}`, x + h + 2, y + 9, w - h - 8);
        ctx.globalAlpha = 1;
      }
      function drawBubble(b) {
        const bp = badgePos(b.p), s = easeOutBack(Math.min(1, b.t * 5)), a = clamp((b.life - b.t) * 4, 0, 1);
        const col = st.players[b.p].color, top = col < 2;
        const bx = clamp(bp.x + bp.w / 2, 80, W - 80), by = L.land ? bp.y + (top ? 40 : -40) : bp.y + (top ? -36 : 36);
        ctx.save(); ctx.globalAlpha = a; ctx.translate(bx, by); ctx.scale(s, s);
        ctx.font = `800 13px ${FONT}`; const tw = ctx.measureText(b.text).width + 20, h = 28;
        ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 8; ctx.fillStyle = '#fff'; rrect(ctx, -tw / 2, -h / 2, tw, h, 14); ctx.fill();
        ctx.shadowColor = 'transparent'; ctx.fillStyle = '#1d1e45'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.text, 0, 1);
        ctx.restore();
      }
      function draw() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (bgImg) ctx.drawImage(bgImg, 0, 0, W, H);
        buttons = [];
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        if (boardImg) ctx.drawImage(boardImg, L.bx - 14, L.by - 14, boardImg.width / dpr, boardImg.height / dpr);
        if (st) {
          // movable destination hints
          if (humanTurn() && st.phase === 'move') moves.forEach((m, i) => {
            const [x, y] = posOf(st.turn, m.t, m.to);
            ctx.save(); ctx.globalAlpha = 0.35 + Math.sin(time * 6) * 0.2; ctx.fillStyle = i === selIdx % moves.length ? '#fff' : COLS[st.players[st.turn].color].l;
            ctx.beginPath(); ctx.arc(x, y, L.cs * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
          });
          const movable = new Set(humanTurn() && st.phase === 'move' ? moves.map((m) => m.t) : []);
          const selT = moves.length ? moves[selIdx % moves.length].t : -1;
          const order = [];
          vis.forEach((arr, p) => arr.forEach((v, t) => order.push([v.y - v.h * 0.01 + (v.cur ? 1000 : 0), p, t])));
          order.sort((a, b) => a[0] - b[0]);
          for (const [, p, t] of order) drawToken(vis[p][t], st.players[p].color, p === st.turn && movable.has(t), p === st.turn && t === selT && movable.size > 1);
          for (let i = 0; i < st.players.length; i++) drawBadge(i);
        }
        ctx.restore();
        if (st) drawDice();
        // top bar
        const bx = 10, by = 8;
        buttons.push({ x: bx, y: by, w: 38, h: 34, fn: () => { if (screen === 'play') showPause(); } });
        ctx.fillStyle = 'rgba(0,0,0,.35)'; rrect(ctx, bx, by, 38, 34, 17); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = `800 16px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('☰', bx + 19, by + 18);
        if (st) {
          ctx.textAlign = 'right'; ctx.font = `700 12px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,.75)';
          ctx.fillText(online() ? (net.seat === 'spec' ? '👀 Watching live' : `🌐 Online · ${net.room.code}`) : cfg.mode === 'cpu' ? `CPU: ${cfg.level} · ${['', '', '1v1', '1v2', '1v3'][st.players.length]}` : 'Pass & Play', W - 12, 25);
        }
        for (const b of bubbles) drawBubble(b);
        for (const f of floats) {
          const a = clamp(1.4 - f.t, 0, 1), s = easeOutBack(Math.min(1, f.t * 4));
          ctx.save(); ctx.globalAlpha = a; ctx.translate(f.x, f.y); ctx.scale(s, s);
          ctx.font = `900 ${f.big ? 22 : 17}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)';
          ctx.strokeText(f.text, 0, 0); ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0); ctx.restore();
        }
        for (const p of parts) { ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.c; if (p.rot !== undefined) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2); ctx.fill(); } }
        ctx.globalAlpha = 1;
      }
      function frame(now) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000) || 0);
        last = now;
        update(dt); draw();
      }
      resize();
      showMenu();
      last = performance.now();
      raf = requestAnimationFrame(frame);

      if (netAvail() && window.ArcadiaNet.peekInvite && window.ArcadiaNet.peekInvite('ludo')) { cfg.mode = 'online'; setTimeout(() => { if (!destroyed) startGame(); }, 300); }
      return {
        _dev: {
          net() { return { seat: net ? net.seat : null, game: net ? net.game : -1, ply: net ? net.ply : 0, screen, over: screen === 'over', key: st ? st.turn + ' ' + st.players.map((p) => p.tokens.join(',') + ':' + p.place).join('|') : '' }; },
          finish(w) { if (!st || screen !== 'play') return; timers = []; st.over = true; st.ranking = [w].concat(st.players.map((_, i) => i).filter((i) => i !== w)); st.ranking.forEach((i, k) => { st.players[i].place = k + 1; }); endGame(); },
          playRandom() { if (!humanTurn()) return false; if (st.phase === 'roll') doRoll(); else if (moves.length) doMove(moves[Math.floor(Math.random() * moves.length)].t); else return false; return true; },
        },
        destroy() {
          destroyed = true; netLeave();
          cancelAnimationFrame(raf);
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('resize', resize);
          document.removeEventListener('visibilitychange', onVis);
          ov.removeEventListener('click', onOvClick);
          if (ac) { try { ac.close(); } catch (e) { /* ignore */ } ac = null; }
          timers = []; parts = []; vis = []; boardImg = null; bgImg = null;
          [canvas, style, ov].forEach((n) => n.parentNode && n.parentNode.removeChild(n));
        },
      };
    },
  });
})();
