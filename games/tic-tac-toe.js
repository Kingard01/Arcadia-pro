// X/O Neon — synthwave tic-tac-toe for ARCADIA: classic 3x3 + Ultimate 9x9, CPU (Easy/Medium/perfect Hard), same device, 🌐 Online, best-of-5 series.
(() => {
  'use strict';
  const ID = 'xo';
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

  // ===== ENGINE-START (pure rules + AI) =====
  const Engine = (() => {
    // cells hold 0 empty, 1 = player 0 (X), 2 = player 1 (O). Ultimate: cell index = board*9 + i.
    const line3 = (a, get) => { for (const l of LINES) { const v = get(l[0]); if (v && v !== 3 && v === get(l[1]) && v === get(l[2])) return { v, l }; } return null; };
    function init(ult, starter) { return { u: !!ult, c: Array(ult ? 81 : 9).fill(0), sb: ult ? Array(9).fill(0) : null, act: -1, turn: starter, ply: 0, win: 0, line: null }; }
    function clone(s) { return { u: s.u, c: s.c.slice(), sb: s.sb && s.sb.slice(), act: s.act, turn: s.turn, ply: s.ply, win: s.win, line: s.line }; }
    function moves(s) {
      if (s.win) return [];
      const r = [];
      if (!s.u) { for (let i = 0; i < 9; i++) if (!s.c[i]) r.push(i); return r; }
      for (let b = 0; b < 9; b++) { if (s.sb[b] || (s.act >= 0 && s.act !== b)) continue; for (let i = 0; i < 9; i++) if (!s.c[b * 9 + i]) r.push(b * 9 + i); }
      return r;
    }
    function play(s0, m) {
      const s = clone(s0), v = s.turn + 1; s.c[m] = v; s.ply++;
      if (!s.u) { const w = line3(0, (i) => s.c[i]); if (w) { s.win = v; s.line = w.l; } else if (s.c.every(Boolean)) s.win = 3; }
      else {
        const b = (m / 9) | 0, i = m % 9;
        const w = line3(0, (k) => s.c[b * 9 + k]); if (w) s.sb[b] = v; else if (s.c.slice(b * 9, b * 9 + 9).every(Boolean)) s.sb[b] = 3;
        const W = line3(0, (k) => s.sb[k]); if (W) { s.win = v; s.line = W.l; } else if (s.sb.every(Boolean)) s.win = 3;
        s.act = s.sb[i] ? -1 : i;
      }
      s.turn = 1 - s.turn; return s;
    }
    // classic: perfect negamax (tiny tree); ultimate: alpha-beta with heuristic
    function evalLines(get, me) { let sc = 0; for (const l of LINES) { let a = 0, o = 0; for (const k of l) { const v = get(k); if (v === me) a++; else if (v && v !== 3) o++; else if (v === 3) { a = o = -9; } } if (a > 0 && o === 0) sc += a * a; else if (o > 0 && a === 0) sc -= o * o; } return sc; }
    function evaluate(s, p) {
      const me = p + 1;
      if (!s.u) return 0;
      let sc = evalLines((k) => s.sb[k], me) * 30;
      for (let b = 0; b < 9; b++) { const w = s.sb[b]; const wt = b === 4 ? 1.5 : b % 2 === 0 ? 1.2 : 1; if (w === me) sc += 60 * wt; else if (w && w !== 3) sc -= 60 * wt; else if (!w) sc += evalLines((k) => s.c[b * 9 + k], me) * 2 * wt; }
      if (s.act === -1) sc += s.turn === p ? 12 : -12;
      return sc;
    }
    function negamax(s, d, a, b, p, ctx) {
      ctx.n++;
      if (s.win) return s.win === 3 ? 0 : (s.win === s.turn + 1 ? 1 : -1) * (100000 - s.ply);
      if (d === 0 || ctx.n > ctx.max) { const e = evaluate(s, s.turn); return e; }
      let best = -Infinity; const ms = moves(s);
      if (s.u) ms.sort((x, y) => ((y % 9 === 4) - (x % 9 === 4)));
      for (const m of ms) { const v = -negamax(play(s, m), d - 1, -b, -a, p, ctx); if (v > best) best = v; if (v > a) a = v; if (a >= b) break; }
      return best;
    }
    function best(s, depth, noise) {
      const ms = moves(s); if (!ms.length) return -1;
      const ctx = { n: 0, max: s.u ? 120000 : 1e9 };
      let bm = ms[0], bv = -Infinity;
      for (const m of ms) { const v = -negamax(play(s, m), depth - 1, -Infinity, Infinity, s.turn, ctx) + (noise ? (Math.random() - 0.5) * noise : 0); if (v > bv) { bv = v; bm = m; } }
      return bm;
    }
    return { init, clone, moves, play, best };
  })();
  // ===== ENGINE-END =====

  ArcadeGames.register({
    id: ID, title: 'X/O Neon', zone: 'teen', genre: 'Board/Strategy', icon: '❌', color: '#ff2bd6',
    tagline: 'Synthwave tic-tac-toe — classic or Ultimate 9×9, best of 5.',

    create(root, api) {
      const S = api.storage;
      const settings = Object.assign({ mode: 'cpu', diff: 'medium', ult: 'false' }, S.get('settings', {}));
      const stats = Object.assign({ series: 0, seriesWon: 0, wins: 0, best: 0 }, S.get('stats', {}));
      const DIFF = { easy: { label: 'Easy', coins: 15, xp: 25 }, medium: { label: 'Medium', coins: 35, xp: 60 }, hard: { label: 'Hard', coins: 70, xp: 110 } };
      if (!DIFF[settings.diff]) settings.diff = 'medium';
      const netAvail = () => !!window.ArcadiaNet && !api.isKids;
      if (settings.mode === 'online' && !netAvail()) settings.mode = 'cpu';
      const me0 = api.character || {}, myEmoji = me0.emoji || '🙂';
      const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const COL = ['#ff2bd6', '#22f0ff'], GLOW = ['rgba(255,43,214,', 'rgba(34,240,255,'];

      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:#0a0420;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#f4e9ff;user-select:none;-webkit-user-select:none;touch-action:none';
      const style = document.createElement('style');
      style.textContent = `
.xo-bar{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px;z-index:2}
.xo-btn{font:800 14px system-ui;color:#fbe8ff;background:rgba(30,8,60,.75);border:1px solid #ff2bd6;border-radius:12px;padding:8px 12px;box-shadow:0 0 12px rgba(255,43,214,.35),inset 0 0 10px rgba(255,43,214,.2);cursor:pointer;min-width:42px;text-shadow:0 0 6px rgba(255,43,214,.8)}
.xo-btn:active{transform:scale(.95)}.xo-btn:disabled{opacity:.35}
.xo-cy{border-color:#22f0ff;box-shadow:0 0 12px rgba(34,240,255,.35),inset 0 0 10px rgba(34,240,255,.2);text-shadow:0 0 6px rgba(34,240,255,.8)}
.xo-pill{flex:1;text-align:center;font:800 14px system-ui;letter-spacing:.5px;padding:8px 12px;border-radius:999px;background:rgba(10,2,30,.6);border:1px solid rgba(180,120,255,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 0 8px rgba(200,140,255,.9)}
.xo-cards{position:absolute;left:10px;right:10px;display:flex;gap:8px;z-index:2}
.xo-card{flex:1;display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:14px;background:rgba(14,4,40,.7);border:1px solid rgba(255,255,255,.12);transition:box-shadow .3s,border-color .3s;min-width:0}
.xo-card .m{font:900 26px system-ui;width:28px;text-align:center}
.xo-card .nm{font:700 13px system-ui;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.xo-card .dots{display:flex;gap:4px;margin-top:3px}.xo-card .dots i{width:9px;height:9px;border-radius:50%;border:1px solid currentColor;opacity:.5}.xo-card .dots i.on{background:currentColor;opacity:1;box-shadow:0 0 8px currentColor}
.xo-card.act0{border-color:#ff2bd6;box-shadow:0 0 18px rgba(255,43,214,.45)}.xo-card.act1{border-color:#22f0ff;box-shadow:0 0 18px rgba(34,240,255,.45)}
.xo-ov{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(40,6,70,.72),rgba(4,0,14,.92));z-index:5}
.xo-panel{width:min(410px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;box-sizing:border-box;padding:18px;border-radius:22px;border:1px solid rgba(255,43,214,.7);background:linear-gradient(170deg,rgba(40,10,80,.95),rgba(10,3,30,.97));box-shadow:0 0 40px rgba(255,43,214,.3),inset 0 0 30px rgba(34,240,255,.08);text-align:center}
.xo-title{font:900 46px system-ui;letter-spacing:2px;margin:0;line-height:1.05;color:#fff;text-shadow:0 0 6px #ff2bd6,0 0 18px #ff2bd6,0 0 36px #a020ff}
.xo-title span{text-shadow:0 0 6px #22f0ff,0 0 18px #22f0ff,0 0 36px #2080ff}
.xo-sub{font:600 13px system-ui;letter-spacing:3px;text-transform:uppercase;color:#c9a8ff;margin:6px 0 10px}
.xo-lbl{font:800 11px system-ui;letter-spacing:2px;text-transform:uppercase;color:#22f0ff;margin:10px 0 5px;text-shadow:0 0 6px rgba(34,240,255,.6)}
.xo-seg{display:flex;gap:6px;flex-wrap:wrap}
.xo-seg button{flex:1 1 0;min-width:0;font:800 13px system-ui;color:#e8d8ff;background:rgba(0,0,0,.35);border:1px solid rgba(170,110,255,.5);border-radius:10px;padding:9px 6px;cursor:pointer}
.xo-seg button.on{background:linear-gradient(90deg,#ff2bd6,#8a2bff);color:#fff;border-color:#ffb0f0;box-shadow:0 0 14px rgba(255,43,214,.5)}
.xo-big{display:block;width:100%;margin:14px 0 6px;font:900 19px system-ui;padding:13px;border-radius:14px;background:linear-gradient(90deg,#ff2bd6,#8a2bff 55%,#22f0ff);border:0;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.4);box-shadow:0 0 24px rgba(255,43,214,.5)}
.xo-small{font-size:12.5px;color:#cbb6ef;line-height:1.45;margin:6px 0 0}
.xo-stat{display:flex;justify-content:space-around;margin:10px 0;font-size:12px;color:#b9a2e6}.xo-stat b{display:block;font-size:21px;color:#fff;text-shadow:0 0 8px #ff2bd6}
.xo-stake{position:absolute;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:4px 10px;border-radius:999px;background:rgba(18,40,70,.9);border:1px solid rgba(120,190,255,.6);color:#cfe8ff;font:700 12px system-ui;white-space:nowrap;z-index:3}
`;
      const canvas = document.createElement('canvas'); canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; const ctx = canvas.getContext('2d');
      const mkBtn = (t, fn, cls) => { const b = document.createElement('button'); b.className = 'xo-btn ' + (cls || ''); b.textContent = t; b.addEventListener('click', (e) => { e.stopPropagation(); ac(); fn(); }); return b; };
      const topBar = document.createElement('div'); topBar.className = 'xo-bar'; topBar.style.top = '10px';
      const pill = document.createElement('div'); pill.className = 'xo-pill';
      const btnMenu = mkBtn('☰', () => (phase === 'menu' ? openMenu() : openPause()));
      const btnUndo = mkBtn('↶', () => undo(), 'xo-cy');
      topBar.append(btnMenu, pill, btnUndo);
      const cardsEl = document.createElement('div'); cardsEl.className = 'xo-cards';
      const cards = [0, 1].map((p) => { const d = document.createElement('div'); d.className = 'xo-card'; d.innerHTML = `<div class="m" style="color:${COL[p]};text-shadow:0 0 10px ${COL[p]}">${p ? 'O' : 'X'}</div><div style="min-width:0"><div class="nm"></div><div class="dots" style="color:${COL[p]}"><i></i><i></i><i></i></div></div>`; cardsEl.appendChild(d); return d; });
      const stakeBar = document.createElement('div'); stakeBar.className = 'xo-stake'; const stakeTxt = document.createElement('span'), chipHost = document.createElement('span'); stakeBar.append(stakeTxt, chipHost);
      const overlay = document.createElement('div'); overlay.className = 'xo-ov';
      wrap.append(style, canvas, topBar, cardsEl, stakeBar, overlay); root.appendChild(wrap);

      // ---------------- state
      let st = Engine.init(false, 0), phase = 'menu', starter = 0, hist = [], score = [0, 0], games = 0, seriesOver = false;
      let marks = {}, laser = null, parts = [], stars = [], destroyed = false, raf = 0, lastT = 0, tGlobal = 0, aiT = 0, paused = false, shake = 0;
      let W = 390, H = 760, dpr = 1, B = { x: 0, y: 0, s: 300 };
      const timers = new Set(); const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
      let net = null, match = null; const online = () => !!net;
      const ult = () => (online() ? net.ult : settings.ult === 'true');
      const isHuman = (p) => (online() ? p === net.seat : settings.mode === 'pvp' || p === 0);
      const nameOf = (p) => { if (online()) { if (p === net.seat) return 'You'; const q = net.room.players[p]; return (q && q.name) || `Player ${p + 1}`; } return settings.mode === 'pvp' ? `Player ${p + 1}` : p === 0 ? 'You' : `CPU · ${DIFF[settings.diff].label}`; };
      const avOf = (p) => (online() ? (p === net.seat ? myEmoji : '🧑🏽') : settings.mode === 'pvp' ? '' : p === 0 ? myEmoji : '🤖');

      // ---------------- audio (synth)
      let actx = null;
      function ac() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { actx = null; } }
      function tone(f0, f1, dur, type = 'square', vol = 0.12, when = 0) {
        if (!actx) return; const t = actx.currentTime + when, o = actx.createOscillator(), g = actx.createGain(), fl = actx.createBiquadFilter();
        o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.type = 'lowpass'; fl.frequency.value = 3200;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(fl); fl.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
      }
      const sfxMark = (p) => (p ? tone(330, 660, 0.22, 'sine', 0.2) : (tone(700, 240, 0.12, 'sawtooth', 0.1), tone(680, 220, 0.12, 'sawtooth', 0.08, 0.1)));
      const sfxWin = () => { tone(180, 1800, 0.5, 'sawtooth', 0.09); [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f * 1.01, 0.3, 'square', 0.07, 0.15 + i * 0.09)); };
      const sfxDraw = () => [392, 330, 262].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.12, i * 0.12));

      // ---------------- layout
      function resize() {
        W = wrap.clientWidth || 390; H = wrap.clientHeight || 760; dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = W * dpr; canvas.height = H * dpr;
        const topH = 112, botH = 30, s = Math.floor(Math.min(W - 24, H - topH - botH - 20, 640));
        B = { x: (W - s) / 2, y: topH + Math.max(0, (H - topH - botH - s) / 2), s };
        cardsEl.style.top = '62px'; cardsEl.style.maxWidth = Math.max(s, 360) + 'px'; cardsEl.style.margin = '0 auto';
        stakeBar.style.top = (B.y + s + 6) + 'px';
        if (!stars.length) for (let i = 0; i < 90; i++) stars.push({ x: Math.random(), y: Math.random() * 0.6, r: Math.random() * 1.3 + 0.3, p: Math.random() * 6 });
      }
      // cell geometry: returns rect for cell index
      function cellRect(m) {
        if (!st.u) { const c = B.s / 3; return { x: B.x + (m % 3) * c, y: B.y + ((m / 3) | 0) * c, s: c }; }
        const b = (m / 9) | 0, i = m % 9, bs = B.s / 3, pad = bs * 0.06, cs = (bs - 2 * pad) / 3;
        return { x: B.x + (b % 3) * bs + pad + (i % 3) * cs, y: B.y + ((b / 3) | 0) * bs + pad + ((i / 3) | 0) * cs, s: cs };
      }
      const boardRect = (b) => { const bs = B.s / 3; return { x: B.x + (b % 3) * bs, y: B.y + ((b / 3) | 0) * bs, s: bs }; };
      function hit(x, y) {
        if (x < B.x || y < B.y || x > B.x + B.s || y > B.y + B.s) return -1;
        const n = st.u ? 81 : 9; for (let m = 0; m < n; m++) { const r = cellRect(m); if (x >= r.x && x < r.x + r.s && y >= r.y && y < r.y + r.s) return m; }
        return -1;
      }

      // ---------------- drawing
      function neon(col, blur, w, fn, alpha) { ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = alpha == null ? 1 : alpha; ctx.shadowColor = col; ctx.shadowBlur = blur; ctx.strokeStyle = col; ctx.lineWidth = w; fn(); ctx.restore(); ctx.save(); ctx.lineCap = 'round'; ctx.globalAlpha = (alpha == null ? 1 : alpha) * 0.9; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1, w * 0.35); fn(); ctx.restore(); }
      function drawMark(p, r, k, scale, alpha) {
        const cx = r.x + r.s / 2, cy = r.y + r.s / 2, h = r.s * 0.3 * (scale || 1), w = Math.max(2, r.s * 0.075 * (scale || 1));
        if (p === 0) {
          const a = Math.min(1, k * 2), b = Math.max(0, Math.min(1, k * 2 - 1));
          neon(COL[0], r.s * 0.18, w, () => { ctx.beginPath(); ctx.moveTo(cx - h, cy - h); ctx.lineTo(cx - h + 2 * h * a, cy - h + 2 * h * a); if (b > 0) { ctx.moveTo(cx + h, cy - h); ctx.lineTo(cx + h - 2 * h * b, cy - h + 2 * h * b); } ctx.stroke(); }, alpha);
        } else neon(COL[1], r.s * 0.18, w, () => { ctx.beginPath(); ctx.arc(cx, cy, h * 1.05, -Math.PI / 2, -Math.PI / 2 + 6.2832 * Math.min(1, k)); ctx.stroke(); }, alpha);
      }
      function gridLines(x, y, s, w, cols, alpha) {
        for (let i = 1; i < 3; i++) {
          const g1 = ctx.createLinearGradient(x, y, x, y + s); g1.addColorStop(0, cols[0]); g1.addColorStop(1, cols[1]);
          neon(cols[0], w * 4, w, () => { ctx.strokeStyle = g1; ctx.beginPath(); ctx.moveTo(x + (s * i) / 3, y + s * 0.03); ctx.lineTo(x + (s * i) / 3, y + s * 0.97); ctx.stroke(); }, alpha);
          const g2 = ctx.createLinearGradient(x, y, x + s, y); g2.addColorStop(0, cols[1]); g2.addColorStop(1, cols[0]);
          neon(cols[1], w * 4, w, () => { ctx.strokeStyle = g2; ctx.beginPath(); ctx.moveTo(x + s * 0.03, y + (s * i) / 3); ctx.lineTo(x + s * 0.97, y + (s * i) / 3); ctx.stroke(); }, alpha);
        }
      }
      function drawBg() {
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#07021a'); g.addColorStop(0.55, '#24063f'); g.addColorStop(0.75, '#4a0a52'); g.addColorStop(1, '#0b0222'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (const s of stars) { ctx.globalAlpha = 0.4 + 0.4 * Math.sin(tGlobal * 2 + s.p); ctx.fillStyle = '#fff'; ctx.fillRect(s.x * W, s.y * H, s.r, s.r); } ctx.globalAlpha = 1;
        // synth sun
        const hz = H * 0.74, sr = Math.min(W, H) * 0.32, sg = ctx.createLinearGradient(0, hz - sr, 0, hz); sg.addColorStop(0, '#ffe45a'); sg.addColorStop(0.5, '#ff6a3d'); sg.addColorStop(1, '#ff1f8e');
        ctx.save(); ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(W / 2, hz, sr, Math.PI, 0); ctx.fillStyle = sg; ctx.shadowColor = '#ff3d8e'; ctx.shadowBlur = 40; ctx.fill(); ctx.restore();
        ctx.fillStyle = '#24063f'; for (let i = 0; i < 6; i++) { const yy = hz - sr * 0.08 - i * sr * 0.14; ctx.globalAlpha = 0.5; ctx.fillRect(W / 2 - sr, yy, sr * 2, 2 + i * 0.8); } ctx.globalAlpha = 1;
        // perspective grid floor
        ctx.save(); ctx.beginPath(); ctx.rect(0, hz, W, H - hz); ctx.clip(); ctx.fillStyle = '#0b0222'; ctx.fillRect(0, hz, W, H - hz);
        ctx.strokeStyle = 'rgba(255,43,214,.55)'; ctx.lineWidth = 1; ctx.shadowColor = '#ff2bd6'; ctx.shadowBlur = 6;
        for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 8, hz); ctx.lineTo(W / 2 + i * W * 0.22, H); ctx.stroke(); }
        const off = (tGlobal * 0.35) % 1; for (let i = 0; i < 12; i++) { const z = (i + off) / 12, yy = hz + (H - hz) * z * z; ctx.globalAlpha = z; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
        ctx.restore();
      }
      function draw() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawBg();
        ctx.save(); if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        // glass plate
        ctx.save(); ctx.fillStyle = 'rgba(12,3,34,.62)'; ctx.strokeStyle = 'rgba(190,120,255,.35)'; ctx.lineWidth = 1; const pd = 10; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(B.x - pd, B.y - pd, B.s + 2 * pd, B.s + 2 * pd, 18) : ctx.rect(B.x - pd, B.y - pd, B.s + 2 * pd, B.s + 2 * pd); ctx.fill(); ctx.stroke(); ctx.restore();
        const myInput = phase === 'input' && isHuman(st.turn);
        if (!st.u) gridLines(B.x, B.y, B.s, Math.max(3, B.s * 0.016), ['#ff2bd6', '#22f0ff']);
        else {
          const ms = new Set(Engine.moves(st).map((m) => (m / 9) | 0)), pulse = 0.55 + 0.45 * Math.sin(tGlobal * 5);
          for (let b = 0; b < 9; b++) {
            const r = boardRect(b), w = st.sb[b];
            if (ms.has(b) && !st.win) { ctx.save(); const c = GLOW[st.turn]; ctx.fillStyle = c + (0.08 + 0.06 * pulse) + ')'; ctx.shadowColor = COL[st.turn]; ctx.shadowBlur = 16 * pulse; ctx.strokeStyle = c + (0.5 + 0.4 * pulse) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.rect(r.x + 4, r.y + 4, r.s - 8, r.s - 8); ctx.fill(); ctx.stroke(); ctx.restore(); }
            gridLines(r.x + r.s * 0.06, r.y + r.s * 0.06, r.s * 0.88, Math.max(1.2, B.s * 0.005), w && w !== 3 ? [COL[w - 1], COL[w - 1]] : ['#b07cff', '#7fb8ff'], w ? 0.35 : 0.75);
          }
          gridLines(B.x, B.y, B.s, Math.max(3, B.s * 0.014), ['#ff2bd6', '#22f0ff']);
        }
        for (const k in marks) { const mk = marks[k], m = +k, small = st.u && st.sb[(m / 9) | 0]; drawMark(mk.p, cellRect(m), Math.min(1, mk.t / 0.32), 1, small ? 0.35 : 1); }
        if (st.u) for (let b = 0; b < 9; b++) { const w = st.sb[b]; if (w && w !== 3) drawMark(w - 1, boardRect(b), Math.min(1, (sbT[b] || 0) / 0.45), 1.05); }
        // hover hint dots on playable cells for the human
        if (myInput && !st.win) for (const m of Engine.moves(st)) { const r = cellRect(m); ctx.fillStyle = GLOW[st.turn] + (0.18 + 0.1 * Math.sin(tGlobal * 4 + m)) + ')'; ctx.beginPath(); ctx.arc(r.x + r.s / 2, r.y + r.s / 2, Math.max(2, r.s * 0.06), 0, 6.28); ctx.fill(); }
        if (laser) {
          const [a, b] = laser.pts, k = Math.min(1, laser.t / 0.35), x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, fl = 0.8 + 0.2 * Math.sin(tGlobal * 30);
          ctx.save(); ctx.lineCap = 'round'; ctx.shadowColor = laser.col; ctx.shadowBlur = 30; ctx.strokeStyle = laser.col; ctx.lineWidth = B.s * 0.035 * fl; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(x, y); ctx.stroke();
          ctx.shadowBlur = 10; ctx.strokeStyle = '#fff'; ctx.lineWidth = B.s * 0.011; ctx.stroke(); ctx.restore();
          if (k < 1) for (let i = 0; i < 4; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, t: 0, life: 0.5 + Math.random() * 0.4, c: Math.random() < 0.5 ? '#fff' : laser.col, s: 1.5 + Math.random() * 2.5 });
        }
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (const q of parts) { ctx.globalAlpha = Math.max(0, 1 - q.t / q.life); ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(q.x, q.y, q.s, 0, 6.28); ctx.fill(); } ctx.restore();
        ctx.restore();
      }
      let sbT = {};
      function frame(now) {
        raf = requestAnimationFrame(frame); const dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now; tGlobal += dt;
        for (const k in marks) marks[k].t += dt; for (const k in sbT) sbT[k] += dt;
        if (laser) laser.t += dt; shake = Math.max(0, shake - dt * 30);
        for (const q of parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.97; q.vy = q.vy * 0.97 + 40 * dt; } parts = parts.filter((q) => q.t < q.life);
        draw();
      }
      function burst(x, y, col, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 260; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.6 + Math.random() * 0.8, c: i % 3 ? col : '#fff', s: 1.5 + Math.random() * 2.5 }); } }

      // ---------------- UI
      function updateUI() {
        const need = 3;
        cards.forEach((c, p) => {
          c.querySelector('.nm').textContent = (avOf(p) ? avOf(p) + ' ' : '') + nameOf(p);
          c.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < score[p]));
          c.classList.toggle('act' + p, phase !== 'menu' && !st.win && st.turn === p);
          c.querySelector('.dots').style.display = need ? 'flex' : 'none';
        });
        let t;
        if (phase === 'menu') t = 'X/O NEON';
        else if (phase === 'wait') t = 'Finding an opponent…';
        else if (phase === 'wager') t = 'Agreeing the stakes…';
        else if (st.win) t = st.win === 3 ? 'Draw' : `${nameOf(st.win - 1)} ${nameOf(st.win - 1) === 'You' ? 'win' : 'wins'} game ${games}`;
        else if (phase === 'think') t = '🤖 CPU is thinking…';
        else if (phase === 'remote') t = net && net.seat === 'spec' ? `👀 ${nameOf(st.turn)} to move` : `⏳ ${nameOf(st.turn)}…`;
        else t = settings.mode === 'pvp' && !online() ? `${st.turn ? 'O' : 'X'} to move` : 'Your move';
        if (phase !== 'menu') t = `G${Math.min(5, games + (st.win ? 0 : 1))}/5 · ` + t;
        pill.textContent = t;
        btnUndo.style.display = online() ? 'none' : ''; btnUndo.disabled = !hist.length || !!st.win || phase === 'menu';
      }

      // ---------------- flow
      function newSeries() { score = [0, 0]; games = 0; seriesOver = false; }
      function beginGame() {
        overlay.style.display = 'none'; paused = false;
        starter = online() ? (net.room.seed + net.game) % 2 : games % 2; // alternate who opens
        st = Engine.init(ult(), starter); hist = []; marks = {}; sbT = {}; laser = null; parts = [];
        resize(); tone(110, 440, 0.4, 'sawtooth', 0.06); showStake(); nextTurn();
      }
      function nextTurn() {
        if (st.win) return;
        if (online()) phase = st.turn === net.seat ? 'input' : 'remote';
        else if (settings.mode === 'cpu' && st.turn === 1) { phase = 'think'; aiT = later(cpuMove, ult() ? 380 : 480); }
        else phase = 'input';
        updateUI(); if (phase === 'remote') netPump();
      }
      function cpuMove() {
        if (phase !== 'think' || paused) { if (phase === 'think') aiT = later(cpuMove, 200); return; }
        const ms = Engine.moves(st), d = settings.diff; let m;
        if (!st.u) {
          if (d === 'hard') m = Engine.best(st, 9, 0);
          else if (d === 'medium') m = Math.random() < 0.3 ? ms[(Math.random() * ms.length) | 0] : Engine.best(st, 9, 0);
          else m = Math.random() < 0.5 ? Engine.best(st, 2, 0) : ms[(Math.random() * ms.length) | 0];
        } else m = d === 'hard' ? Engine.best(st, 5, 0) : d === 'medium' ? Engine.best(st, 3, 8) : Math.random() < 0.4 ? ms[(Math.random() * ms.length) | 0] : Engine.best(st, 1, 30);
        if (m >= 0) doMove(m);
      }
      function doMove(m, remote) {
        if (online() && st.turn === net.seat && !remote) net.room.send('move', { cell: m, ply: st.ply, game: net.game });
        const p = st.turn, prevSb = st.sb && st.sb.slice();
        hist.push(st); st = Engine.play(st, m); marks[m] = { p, t: 0 };
        sfxMark(p); api.haptic && api.haptic(10);
        const r = cellRect(m); burst(r.x + r.s / 2, r.y + r.s / 2, COL[p], st.u ? 8 : 16);
        if (st.u) for (let b = 0; b < 9; b++) if (st.sb[b] !== prevSb[b]) { sbT[b] = 0; if (st.sb[b] !== 3) { const br = boardRect(b); burst(br.x + br.s / 2, br.y + br.s / 2, COL[p], 30); tone(220, 880, 0.25, 'square', 0.07); shake = 4; } }
        if (st.win) return finishGame();
        nextTurn();
      }
      function undo() {
        if (online() || !hist.length || st.win) return;
        clearTimeout(aiT); timers.delete(aiT);
        let n = settings.mode === 'cpu' ? (st.turn === 0 ? 2 : 1) : 1; n = Math.min(n, hist.length);
        for (let i = 0; i < n; i++) st = hist.pop();
        marks = {}; for (let m = 0; m < st.c.length; m++) if (st.c[m]) marks[m] = { p: st.c[m] - 1, t: 1 };
        sbT = {}; if (st.u) for (let b = 0; b < 9; b++) if (st.sb[b]) sbT[b] = 1;
        tone(500, 200, 0.15, 'triangle', 0.1); nextTurn();
      }
      function finishGame() {
        phase = 'over'; games++;
        const w = st.win;
        if (w !== 3) {
          score[w - 1]++;
          const rect = (i) => (st.u ? boardRect(i) : cellRect(i)), a = rect(st.line[0]), b = rect(st.line[2]);
          const ext = (q, o) => [q.x + q.s / 2 + o[0], q.y + q.s / 2 + o[1]], dx = Math.sign(b.x - a.x) * a.s * 0.3, dy = Math.sign(b.y - a.y) * a.s * 0.3;
          laser = { pts: [ext(a, [-dx, -dy]), ext(b, [dx, dy])], t: 0, col: COL[w - 1] };
          sfxWin(); shake = 8; later(() => { for (const i of st.line) { const q = rect(i); burst(q.x + q.s / 2, q.y + q.s / 2, COL[w - 1], 40); } }, 350);
        } else sfxDraw();
        seriesOver = score[0] >= 3 || score[1] >= 3 || games >= 5;
        updateUI();
        const spec = online() && net.seat === 'spec', me = online() ? net.seat : 0, cpu = settings.mode === 'cpu' && !online();
        const D = DIFF[settings.diff], wonGame = w !== 3 && (cpu || online() ? w - 1 === me : true) && !spec;
        if (wonGame) { stats.wins++; api.progress('board_wins', 1); }
        if (!spec) api.progress('rounds', 1);
        let title = w === 3 ? 'Draw' : `${nameOf(w - 1)} ${nameOf(w - 1) === 'You' ? 'win' : 'wins'}`, sub = '', reward = null, sc = 0;
        if (seriesOver) {
          const sw = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
          title = sw < 0 ? 'Series drawn' : `${nameOf(sw)} ${nameOf(sw) === 'You' ? 'win' : 'wins'} the series`;
          sub = `Final ${score[0]} – ${score[1]}`;
          if (!spec) {
            stats.series++; const iw = sw === me && (cpu || online());
            if (iw) stats.seriesWon++;
            sc = (score[me] * 100 + (iw ? 200 : 0)) * (st.u ? 2 : 1) * (cpu ? ({ easy: 1, medium: 2, hard: 3 })[settings.diff] : online() ? 3 : 1);
            reward = cpu ? (iw ? { coins: D.coins * (st.u ? 2 : 1), xp: D.xp * (st.u ? 2 : 1), reason: `X/O series win (${D.label})` } : { coins: 5, xp: 15, reason: 'X/O series' }) : online() ? (iw ? { coins: 70, xp: 120, reason: 'X/O online series win' } : sw < 0 ? { coins: 25, xp: 50, reason: 'X/O online series' } : { coins: 10, xp: 30, reason: 'X/O online series' }) : { coins: 12, xp: 25, reason: 'X/O 2-player series' };
            if (reward) api.reward(reward);
            const rs = api.reportScore(sc) || {}; stats.best = Math.max(stats.best, sc);
            sub += rs.isNewBest ? ' · New best 🏆' : '';
          }
          S.set('stats', stats);
          let settled = Promise.resolve(); const staked = !!match;
          if (match) { const m = match; match = null; settled = Promise.resolve(window.ArcadiaWager.settle(m, sw < 0 ? null : sw)).catch(() => {}); }
          settled.then(() => { if (destroyed) return; showStake(); later(() => showOverlay(`<div class="xo-title" style="font-size:34px">${esc(title)}</div><div class="xo-sub">${esc(sub)}</div>
            ${staked ? `<div class="xo-small" style="color:#9fd4ff">🔒 Stake settled${sw < 0 ? ' · refunded' : ''}</div>` : ''}
            ${spec ? '' : `<div class="xo-stat"><div>Score<b>${sc}</b></div><div>Series won<b>${stats.seriesWon}</b></div><div>Best<b>${stats.best}</b></div></div>`}
            ${reward ? `<div class="xo-small">+${reward.coins} 🪙 · +${reward.xp} XP</div>` : ''}
            ${spec ? '' : `<button class="xo-big" data-a="again">${online() ? 'Rematch series' : 'New series'}</button>`}
            <div class="xo-seg"><button data-a="menu">Menu</button><button data-a="exit">Exit</button></div>`), 1500); });
        } else {
          S.set('stats', stats);
          if (!online()) later(() => { if (!destroyed && phase === 'over') beginGame(); }, 2200);
          else if (net.seat === 0) later(() => { if (online() && phase === 'over' && !seriesOver) net.room.send('rematch', { game: net.game + 1 }); }, 2200);
        }
      }

      // ---------------- online
      function replay(room) { // rebuild series + current game deterministically from history
        net.game = 0; newSeries(); let moves = [];
        const flush = (g) => { let s = Engine.init(net.ult, (room.seed + g) % 2); for (const d of moves) { if (d.ply !== s.ply) continue; if (Engine.moves(s).includes(d.cell)) s = Engine.play(s, d.cell); } return s; };
        const doneGame = (s) => { if (!s.win) return; games++; if (s.win !== 3) score[s.win - 1]++; if (score[0] >= 3 || score[1] >= 3 || games >= 5) { seriesOver = true; } };
        for (const m of room.history) {
          if (m.t === 'cfg' && m.data && !moves.length && net.game === 0) net.ult = !!m.data.ult;
          else if (m.t === 'rematch' && m.data && m.data.game > net.game) { doneGame(flush(net.game)); if (seriesOver) newSeries(); net.game = m.data.game; moves = []; }
          else if (m.t === 'move' && m.data && m.data.game === net.game) moves.push(m.data);
        }
        return moves;
      }
      function netStart(room) {
        net = { room, seat: room.seat, game: 0, inbox: [], offs: [], ult: settings.ult === 'true' };
        settings.mode = 'online';
        const hasCfg = room.history.some((m) => m.t === 'cfg');
        if (net.seat === 0 && !hasCfg) room.send('cfg', { ult: net.ult });
        const past = replay(room);
        const on = (t, fn) => net.offs.push(room.on(t, fn));
        on('cfg', (d) => { if (d && net.game === 0 && st.ply === 0 && net.ult !== !!d.ult) { net.ult = !!d.ult; beginGame(); } });
        on('move', (d, m) => { if (m.mine || !d) return; net.inbox.push(d); netPump(); });
        on('rematch', (d) => { if (!d || d.game <= net.game) return; if (!st.win) return; net.game = d.game; net.inbox = []; if (seriesOver) newSeries(); beginGame(); if (games === 0) netStake(); });
        on('leave', (d, m) => {
          if (m.mine || (m.seat !== 0 && m.seat !== 1)) return;
          const who = (room.players[m.seat] && room.players[m.seat].name) || 'Your opponent';
          if (net.seat === 'spec') { api.toast && api.toast(who + ' left the match'); return; }
          abandonStake(); phase = 'over'; updateUI();
          showOverlay(`<div class="xo-title" style="font-size:30px">${esc(who)} left</div><div class="xo-sub">Series ended</div><button class="xo-big" data-a="newroom">New online match</button><div class="xo-seg"><button data-a="menu">Menu</button><button data-a="exit">Exit</button></div>`);
        });
        on('hello', () => updateUI());
        beginGame();
        for (const d of past) { if (d.ply === st.ply && Engine.moves(st).includes(d.cell)) { hist.push(st); st = Engine.play(st, d.cell); } }
        marks = {}; for (let m = 0; m < st.c.length; m++) if (st.c[m]) marks[m] = { p: st.c[m] - 1, t: 1 }; if (st.u) for (let b = 0; b < 9; b++) if (st.sb[b]) sbT[b] = 1;
        if (st.win) finishGame(); else { nextTurn(); if (games === 0 && st.ply === 0) netStake(); }
        if (net.seat === 'spec') api.toast && api.toast('Watching live');
      }
      function netStake() {
        if (!online() || net.seat === 'spec' || !window.ArcadiaWager || !window.ArcadiaWager.online || api.isKids || match) return;
        const keep = phase; phase = 'wager'; updateUI(); const g = net.game;
        const names = [0, 1].map((s) => (net.room.players[s] && net.room.players[s].name) || `Player ${s + 1}`);
        Promise.resolve(window.ArcadiaWager.online({ room: net.room, game: ID, title: 'X/O Neon', players: names })).catch(() => null).then((m) => {
          if (destroyed || !online() || net.game !== g) { if (m) window.ArcadiaWager.settle(m, null); return; }
          match = m || null; showStake(); if (phase === 'wager') { phase = keep; nextTurn(); }
        });
      }
      function showStake() {
        if (match) { stakeTxt.textContent = '🔒 Staked series' + (match.label ? ' · ' + match.label : ''); stakeBar.style.display = 'flex'; try { chipHost.innerHTML = ''; window.ArcadiaWager.chip && window.ArcadiaWager.chip(chipHost); } catch (e) { /* optional */ } }
        else { stakeBar.style.display = 'none'; chipHost.innerHTML = ''; }
      }
      function abandonStake() { if (match) { const m = match; match = null; try { window.ArcadiaWager.settle(m, null); } catch (e) { /* ignore */ } showStake(); } }
      function netPump() {
        if (!online() || phase !== 'remote') return;
        net.inbox.sort((a, b) => a.ply - b.ply);
        while (net.inbox.length) {
          const d = net.inbox[0];
          if (d.game !== net.game || d.ply < st.ply) { net.inbox.shift(); continue; }
          if (d.ply > st.ply) return;
          net.inbox.shift(); if (!Engine.moves(st).includes(d.cell)) continue;
          doMove(d.cell, true); return;
        }
      }
      function netLeave() { if (!net) return; net.offs.forEach((f) => f()); try { net.room.close(); } catch (e) { /* ignore */ } net = null; }
      function startGame() {
        if (settings.mode === 'online' && netAvail()) {
          if (online()) { if (net.seat !== 'spec') net.room.send('rematch', { game: net.game + 1 }); return; }
          overlay.style.display = 'none'; phase = 'wait'; updateUI();
          const inv = window.ArcadiaNet.takeInvite && window.ArcadiaNet.takeInvite(ID);
          window.ArcadiaNet.lobby({ game: ID, title: 'X/O Neon', name: me0.name || 'Player', char: me0.id != null ? me0.id : null, code: inv && inv.code }).then((room) => {
            if (destroyed) { if (room) room.close(); return; }
            if (!room) { openMenu(); return; }
            netStart(room);
          });
          return;
        }
        newSeries(); beginGame();
      }

      // ---------------- overlays
      function showOverlay(html) {
        overlay.innerHTML = `<div class="xo-panel">${html}</div>`; overlay.style.display = 'flex';
        overlay.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); ac(); tone(880, 1320, 0.07, 'square', 0.06); act(b.dataset.a); }));
      }
      function act(a) {
        if (a === 'start' || a === 'again') startGame();
        else if (a === 'newroom') { netLeave(); settings.mode = 'online'; startGame(); }
        else if (a === 'menu') { abandonStake(); netLeave(); openMenu(); }
        else if (a === 'exit') { abandonStake(); netLeave(); api.exit(); }
        else if (a === 'resume') { overlay.style.display = 'none'; paused = false; }
        else if (a.startsWith('set:')) { const [, k, v] = a.split(':'); settings[k] = v; S.set('settings', settings); openMenu(); }
      }
      const seg = (k, opts) => `<div class="xo-seg">${opts.map(([v, t]) => `<button data-a="set:${k}:${v}" class="${String(settings[k]) === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
      function openMenu() {
        clearTimeout(aiT); paused = false; phase = 'menu'; st = Engine.init(settings.ult === 'true', 0); marks = {}; laser = null; newSeries(); resize(); updateUI();
        const modes = [['cpu', '🤖 vs CPU']]; if (netAvail()) modes.push(['online', '🌐 Online']); modes.push(['pvp', '👥 Same device']);
        showOverlay(`<h1 class="xo-title">X<span>/</span><span>O</span></h1><div class="xo-sub">Neon · best of 5</div>
          <div class="xo-lbl">Mode</div>${seg('mode', modes)}
          <div class="xo-lbl">Board${settings.mode === 'online' ? ' (host decides)' : ''}</div>${seg('ult', [['false', '3×3 Classic'], ['true', '9×9 Ultimate']])}
          ${settings.mode === 'cpu' ? `<div class="xo-lbl">CPU</div>${seg('diff', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']])}` : ''}
          <div class="xo-small">${settings.ult === 'true' ? 'Ultimate: your cell picks the small board your opponent must play next. Win 3 small boards in a row.' : 'Three in a row wins. Hard CPU plays perfectly — a draw is a great result.'} First to 3 game wins takes the series.</div>
          ${settings.mode === 'online' ? '<div class="xo-small" style="color:#9fd4ff">Create a room, share the code or invite link. Friends can join the code to watch.</div>' : ''}
          <button class="xo-big" data-a="start">${settings.mode === 'online' ? 'Create or join a match' : 'Play'}</button>
          <div class="xo-stat"><div>Series<b>${stats.series}</b></div><div>Series won<b>${stats.seriesWon}</b></div><div>Game wins<b>${stats.wins}</b></div><div>Best<b>${stats.best}</b></div></div>
          <div class="xo-seg"><button data-a="exit">Exit</button></div>`);
      }
      function openPause() {
        paused = !online();
        showOverlay(`<div class="xo-title" style="font-size:32px">${online() ? 'Menu' : 'Paused'}</div><div class="xo-sub">Series ${score[0]} – ${score[1]}</div>${match ? '<div class="xo-small" style="color:#9fd4ff">🔒 Staked · leaving refunds both stakes</div>' : ''}
          <button class="xo-big" data-a="resume">Resume</button><div class="xo-seg"><button data-a="menu">${online() ? 'Leave' : 'New game'}</button><button data-a="exit">Exit</button></div>`);
      }

      // ---------------- input
      function onDown(e) {
        ac(); if (phase !== 'input' || !isHuman(st.turn) || (online() && net.seat === 'spec')) return;
        const r = canvas.getBoundingClientRect(), m = hit(e.clientX - r.left, e.clientY - r.top);
        if (m >= 0 && Engine.moves(st).includes(m)) doMove(m);
        else if (m >= 0) tone(160, 120, 0.08, 'square', 0.05);
      }
      function onKey(e) { if (e.key === 'Escape' && phase !== 'menu') openPause(); else if (!st.u && /^[1-9]$/.test(e.key) && phase === 'input') { const m = +e.key - 1; if (Engine.moves(st).includes(m) && isHuman(st.turn)) doMove(m); } }
      canvas.addEventListener('pointerdown', onDown); window.addEventListener('keydown', onKey); window.addEventListener('resize', resize);
      let ro = null; if (window.ResizeObserver) { ro = new ResizeObserver(() => resize()); ro.observe(wrap); }
      resize(); openMenu(); raf = requestAnimationFrame(frame);
      if (netAvail() && window.ArcadiaNet.peekInvite && window.ArcadiaNet.peekInvite(ID)) { settings.mode = 'online'; later(() => startGame(), 300); }

      return {
        _dev: { state: () => ({ c: st.c.join(''), win: st.win, turn: st.turn, ply: st.ply, score: score.slice(), games, seriesOver, phase }), myTurn: () => phase === 'input' && isHuman(st.turn) && !(online() && net.seat === 'spec'), moves: () => Engine.moves(st), play(m) { if (phase === 'input' && Engine.moves(st).includes(m)) { doMove(m); return true; } return false; }, cellCenter(m) { const r = cellRect(m); return [r.x + r.s / 2, r.y + r.s / 2]; } },
        destroy() {
          destroyed = true; abandonStake(); netLeave(); cancelAnimationFrame(raf);
          timers.forEach((id) => clearTimeout(id)); timers.clear();
          window.removeEventListener('keydown', onKey); window.removeEventListener('resize', resize); if (ro) ro.disconnect();
          if (actx) { try { actx.close(); } catch (e) { /* ignore */ } actx = null; }
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
      };
    },
  });
})();
