(() => {
  'use strict';

  const TIERS = [
    { e: '🥚', n: 'Egg', c: ['#f8f1dc', '#c9b98f'] },
    { e: '🐣', n: 'Hatchling', c: ['#fff3b0', '#ffc93c'] },
    { e: '🐥', n: 'Chick', c: ['#ffe066', '#ffa600'] },
    { e: '🐔', n: 'Hen', c: ['#ffc2b3', '#ff6b6b'] },
    { e: '🦆', n: 'Duck', c: ['#9cf2a9', '#2f9e44'] },
    { e: '🦢', n: 'Swan', c: ['#b4e0ff', '#3b9cf0'] },
    { e: '🦩', n: 'Flamingo', c: ['#ffb3dc', '#e8438a'] },
    { e: '🦅', n: 'Eagle', c: ['#e3b98a', '#8d5524'] },
    { e: '🦚', n: 'Peacock', c: ['#6ff0c8', '#0b8f6a'] },
    { e: '🦖', n: 'Raptor', c: ['#c5f27a', '#4f8a0b'] },
    { e: '🐲', n: 'Wyrm', c: ['#ff9b9b', '#b3202a'] },
    { e: '🐉', n: 'Dragon', c: ['#7af0a0', '#06695a'] },
    { e: '🦄', n: 'Unicorn', c: ['#efa8ff', '#8a2be2'] },
    { e: '👑', n: 'Monarch', c: ['#ffe680', '#e07b00'] },
    { e: '🌟', n: 'Star', c: ['#fffbe0', '#f5b700'] },
    { e: '🌌', n: 'Cosmos', c: ['#8fa2ff', '#2a2f9e'] },
  ];
  const LAST = TIERS.length - 1;
  const tierOf = (t) => TIERS[Math.min(t, LAST)];
  const value = (t) => Math.pow(2, t + 1);
  const POWERS = [
    { k: 'hammer', icon: '🔨', label: 'Smash', color: '#ff6b6b' },
    { k: 'undo', icon: '🔄', label: 'Undo', color: '#4dd4ff' },
    { k: 'shuffle', icon: '🔀', label: 'Shuffle', color: '#c77dff' },
  ];
  const MAX_POWER = 3;
  const SLIDE = 0.11, POP = 0.2, BORN = 0.16;
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const UI_FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const fmt = (n) => Math.floor(n).toLocaleString('en-US');

  ArcadeGames.register({
    id: 'merge-mania',
    title: 'Merge Mania',
    zone: 'teen',
    tagline: 'Merge creatures, evolve legends, chain combos.',
    icon: '🧬',
    color: '#c77dff',
    create(root, api) {
      if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;-webkit-tap-highlight-color:transparent';
      canvas.tabIndex = 0;
      root.appendChild(canvas);
      const ctx = canvas.getContext('2d');

      let W = 0, H = 0, dpr = 1, raf = 0, last = 0, time = 0, destroyed = false;
      let L = {}; // layout
      let spriteCache = new Map();
      const bokeh = [];
      for (let i = 0; i < 16; i++) bokeh.push({ x: Math.random(), y: Math.random(), r: 20 + Math.random() * 70, s: 0.01 + Math.random() * 0.025, p: Math.random() * 6, c: ['#c77dff', '#4dd4ff', '#ff6bd6', '#ffd23f'][i % 4] });

      // ---------- state ----------
      let mode = 'start'; // start | play | stuck | over | paused
      let pro = !!api.storage.get('pro', false);
      let N = 4, grid = [], nextId = 1;
      let score = 0, shownScore = 0, merges = 0, mergeCounter = 0, bestChain = 0, highest = 0, moves = 0;
      let powers = { hammer: 0, undo: 0, shuffle: 0 }, powerCycle = 0;
      let history = [];
      let slides = null, animStart = -9, animDur = SLIDE;
      let hammerMode = false, stuckT = 0, result = null, revives = 0;
      let particles = [], popups = [], rings = [], shake = 0;
      let reveal = null, revealQueue = [];
      let discovered = new Set(api.storage.get('discovered', [0, 1]));
      let buttons = [], prevMode = 'play';
      const perMerge = () => (N === 5 ? 18 : 15);

      function resize() {
        W = Math.max(200, root.clientWidth || 380);
        H = Math.max(300, root.clientHeight || 700);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        spriteCache.clear();
        layout();
      }
      function layout() {
        const headH = 64, powH = 112, gapY = 14;
        const bs = Math.floor(Math.min(W - 24, H - headH - powH - gapY * 2 - 24, 600));
        const total = headH + gapY + bs + gapY + powH;
        const top = Math.max(10, (H - total) / 2);
        const gap = Math.max(5, Math.round(bs * (N === 5 ? 0.018 : 0.024)));
        const cell = (bs - gap * (N + 1)) / N;
        L = { headY: top, headH, bx: Math.round((W - bs) / 2), by: Math.round(top + headH + gapY), bs, gap, cell, powY: top + headH + gapY * 2 + bs, powH };
      }
      const cellX = (c) => L.bx + L.gap + c * (L.cell + L.gap);
      const cellY = (r) => L.by + L.gap + r * (L.cell + L.gap);

      // ---------- tile sprites (cached per tier+size) ----------
      function rrPath(g, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
      }
      function sprite(t, size) {
        const key = t + '_' + Math.round(size);
        let s = spriteCache.get(key);
        if (s) return s;
        const pad = Math.ceil(size * 0.2);
        const px = Math.ceil((size + pad * 2) * dpr);
        s = document.createElement('canvas'); s.width = px; s.height = px;
        const g = s.getContext('2d');
        g.scale(dpr, dpr);
        const T = tierOf(t), x = pad, y = pad, r = size * 0.2;
        if (t >= 6) { g.shadowColor = T.c[1]; g.shadowBlur = size * 0.18; }
        const gr = g.createLinearGradient(x, y, x + size, y + size);
        gr.addColorStop(0, T.c[0]); gr.addColorStop(1, T.c[1]);
        rrPath(g, x, y, size, size, r); g.fillStyle = gr; g.fill();
        g.shadowBlur = 0;
        g.save(); rrPath(g, x, y, size, size, r); g.clip();
        g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.ellipse(x + size * 0.5, y + size * 0.05, size * 0.75, size * 0.38, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(x, y + size * 0.88, size, size * 0.12);
        g.restore();
        rrPath(g, x + 1, y + 1, size - 2, size - 2, r); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = Math.max(1, size * 0.02); g.stroke();
        g.font = `${Math.round(size * 0.56)}px ${EMOJI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#000'; g.fillText(T.e, x + size / 2, y + size * 0.46);
        const v = value(t);
        g.font = `800 ${Math.max(9, Math.round(size * 0.15))}px ${UI_FONT}`; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
        g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillText(v >= 10000 ? Math.round(v / 1000) + 'k' : String(v), x + size * 0.9, y + size * 0.93);
        s._pad = pad;
        spriteCache.set(key, s);
        return s;
      }
      function drawTile(t, x, y, size, scale, alpha) {
        const s = sprite(t, size);
        const full = size + s._pad * 2;
        const d = full * (scale == null ? 1 : scale);
        if (alpha != null) ctx.globalAlpha = alpha;
        ctx.drawImage(s, x + size / 2 - d / 2, y + size / 2 - d / 2, d, d);
        ctx.globalAlpha = 1;
      }

      // ---------- board logic ----------
      function emptyGrid() { const g = []; for (let r = 0; r < N; r++) { g.push(new Array(N).fill(null)); } return g; }
      function newTile(t, r, c, bornAt) { return { id: nextId++, t, r, c, popAt: -9, bornAt: bornAt == null ? time : bornAt, merged: false }; }
      function empties() { const e = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!grid[r][c]) e.push([r, c]); return e; }
      function spawn(bornAt) {
        const e = empties(); if (!e.length) return null;
        const [r, c] = e[(Math.random() * e.length) | 0];
        const t = Math.random() < 0.9 ? 0 : 1;
        grid[r][c] = newTile(t, r, c, bornAt);
        return grid[r][c];
      }
      function canMove() {
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const a = grid[r][c]; if (!a) return true;
          if (c + 1 < N && grid[r][c + 1] && grid[r][c + 1].t === a.t) return true;
          if (r + 1 < N && grid[r + 1][c] && grid[r + 1][c].t === a.t) return true;
        }
        return false;
      }
      function snapshot() {
        const cells = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) cells.push(grid[r][c] ? grid[r][c].t : -1);
        return { cells, score, merges, mergeCounter, highest, moves, powers: { ...powers } };
      }
      function pushHistory() { history.push(snapshot()); if (history.length > 25) history.shift(); }
      function restore(s, consumedUndo) {
        grid = emptyGrid();
        const old = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const t = s.cells[r * N + c];
          if (t >= 0) { grid[r][c] = newTile(t, r, c, time - 1); grid[r][c].popAt = time; old.push(grid[r][c]); }
        }
        score = s.score; merges = s.merges; mergeCounter = s.mergeCounter; highest = s.highest; moves = s.moves;
        // power-ups earned by undone moves are taken back; ones already spent stay spent
        powers.hammer = Math.min(powers.hammer, s.powers.hammer);
        powers.shuffle = Math.min(powers.shuffle, s.powers.shuffle);
        powers.undo = Math.min(powers.undo, s.powers.undo - (consumedUndo ? 1 : 0));
        powers.undo = Math.max(0, powers.undo);
        slides = null;
      }

      function startGame() {
        N = pro ? 5 : 4;
        layout(); spriteCache.clear();
        grid = emptyGrid();
        score = 0; shownScore = 0; merges = 0; mergeCounter = 0; bestChain = 0; highest = 0; moves = 0; revives = 0;
        powers = { hammer: 1, undo: 1, shuffle: 0 }; powerCycle = 2;
        history = []; slides = null; hammerMode = false; result = null;
        particles = []; popups = []; rings = []; reveal = null; revealQueue = [];
        spawn(time + 0.05); spawn(time + 0.12);
        if (N === 5) spawn(time + 0.18);
        mode = 'play';
        api.sfx('whoosh');
        canvas.focus({ preventScroll: true });
      }

      function move(dir) {
        if (mode !== 'play' || reveal) return;
        if (hammerMode) { hammerMode = false; }
        const vec = [[-1, 0], [0, 1], [1, 0], [0, -1]][dir];
        const snap = snapshot();
        const idx = [...Array(N).keys()];
        const rows = vec[0] === 1 ? idx.slice().reverse() : idx;
        const cols = vec[1] === 1 ? idx.slice().reverse() : idx;
        const sl = [];
        let moved = false, mergesNow = 0, gain = 0;
        const mergedTiles = [];
        for (const r of rows) for (const c of cols) {
          const tile = grid[r][c]; if (!tile) continue;
          let nr = r, nc = c, target = null;
          for (;;) {
            const tr = nr + vec[0], tc = nc + vec[1];
            if (tr < 0 || tr >= N || tc < 0 || tc >= N) break;
            const o = grid[tr][tc];
            if (!o) { nr = tr; nc = tc; continue; }
            if (o.t === tile.t && !o.merged) target = o;
            break;
          }
          grid[r][c] = null;
          if (target) {
            sl.push({ t: tile.t, fr: r, fc: c, tr: target.r, tc: target.c });
            target.t += 1; target.merged = true; target.popAt = time + SLIDE;
            mergesNow++; gain += value(target.t); mergedTiles.push(target);
            moved = true;
          } else {
            grid[nr][nc] = tile; tile.r = nr; tile.c = nc;
            sl.push({ t: tile.t, fr: r, fc: c, tr: nr, tc: nc });
            if (nr !== r || nc !== c) moved = true;
          }
        }
        if (!moved) { shake = Math.max(shake, 3); api.sfx('error'); return; }
        history.push(snap); if (history.length > 25) history.shift();
        moves++;
        slides = sl; animStart = time; animDur = SLIDE;
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid[r][c]) grid[r][c].merged = false;
        // scoring
        let bonus = 0;
        if (mergesNow >= 2) bonus = Math.round(gain * 0.25 * (mergesNow - 1));
        score += gain + bonus;
        merges += mergesNow; mergeCounter += mergesNow;
        if (mergesNow > bestChain) bestChain = mergesNow;
        for (const m of mergedTiles) {
          const x = cellX(m.c) + L.cell / 2, y = cellY(m.r) + L.cell / 2;
          const T = tierOf(m.t);
          setTimeout0(() => {
            burst(x, y, [T.c[0], T.c[1], '#ffffff'], 10 + Math.min(m.t, 10) * 2, 1 + m.t * 0.08);
            rings.push({ x, y, r: L.cell * 0.4, life: 0.35, max: 0.35, c: T.c[1] });
            addPopup('+' + fmt(value(m.t)), x, y - L.cell * 0.2, '#ffffff', clamp(L.cell * 0.22, 14, 26), 0.75);
          });
          if (m.t > highest) highest = m.t;
          if (!discovered.has(m.t)) {
            discovered.add(m.t);
            api.storage.set('discovered', [...discovered].sort((a, b) => a - b));
            if (m.t >= 4) revealQueue.push(m.t);
            else {
              addPopup(`NEW: ${tierOf(m.t).e} ${tierOf(m.t).n}!`, L.bx + L.bs / 2, L.by - 6, '#ffd23f', clamp(L.bs * 0.06, 18, 28), 1.4, true);
              api.sfx('level');
            }
          }
        }
        if (mergesNow >= 2) {
          const cxB = L.bx + L.bs / 2, cyB = L.by + L.bs * 0.42;
          addPopup(`CHAIN x${mergesNow}!`, cxB, cyB, mergesNow >= 3 ? '#ffd23f' : '#4dd4ff', clamp(L.bs * 0.09, 26, 48), 1.0, true);
          addPopup(`+${fmt(bonus)} bonus`, cxB, cyB + clamp(L.bs * 0.08, 24, 40), '#ffffff', clamp(L.bs * 0.045, 14, 22), 1.0);
          shake = Math.max(shake, 4 + mergesNow * 2.5);
          api.sfx(mergesNow >= 3 ? 'win' : 'power'); api.haptic(20 + mergesNow * 10);
        } else if (mergesNow === 1) { api.sfx('pop'); api.haptic(8); shake = Math.max(shake, 1.5); }
        else api.sfx('whoosh');
        while (mergeCounter >= perMerge()) { mergeCounter -= perMerge(); grantPower(); }
        spawn(time + SLIDE);
      }

      // deferred-to-end-of-slide fx queue (no timers to leak)
      let fxQueue = [];
      function setTimeout0(fn) { fxQueue.push({ at: time + SLIDE, fn }); }

      function grantPower() {
        for (let i = 0; i < 3; i++) {
          const p = POWERS[powerCycle % 3]; powerCycle++;
          if (powers[p.k] < MAX_POWER) {
            powers[p.k]++;
            const b = powerRect(POWERS.indexOf(p));
            addPopup(`+1 ${p.icon}`, b.x + b.w / 2, b.y - 10, p.color, 22, 1.1, true);
            burst(b.x + b.w / 2, b.y + b.h / 2, [p.color, '#ffffff'], 18, 1);
            api.sfx('power');
            return;
          }
        }
      }

      function usePower(k) {
        if (mode !== 'play' || reveal) return;
        if (k === 'hammer') {
          if (hammerMode) { hammerMode = false; api.sfx('click'); return; }
          if (powers.hammer <= 0) return noPower();
          hammerMode = true; api.sfx('click');
        } else if (k === 'undo') {
          hammerMode = false;
          if (powers.undo <= 0 || !history.length) return noPower();
          powers.undo--;
          restore(history.pop(), false);
          api.sfx('whoosh');
          addPopup('UNDO', L.bx + L.bs / 2, L.by + L.bs / 2, '#4dd4ff', 34, 0.7, true);
        } else if (k === 'shuffle') {
          hammerMode = false;
          if (powers.shuffle <= 0) return noPower();
          powers.shuffle--;
          pushHistory();
          shuffleBoard();
        }
      }
      function noPower() { shake = Math.max(shake, 3); api.sfx('error'); }

      function shuffleBoard() {
        const tiles = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid[r][c]) tiles.push(grid[r][c]);
        const cells = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) cells.push([r, c]);
        for (let i = cells.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [cells[i], cells[j]] = [cells[j], cells[i]]; }
        const sl = [];
        grid = emptyGrid();
        tiles.forEach((tile, i) => {
          const [r, c] = cells[i];
          sl.push({ t: tile.t, fr: tile.r, fc: tile.c, tr: r, tc: c });
          tile.r = r; tile.c = c; tile.popAt = time + 0.3; grid[r][c] = tile;
        });
        slides = sl; animStart = time; animDur = 0.3;
        shake = 6; api.sfx('whoosh');
        addPopup('SHUFFLE!', L.bx + L.bs / 2, L.by + L.bs / 2, '#c77dff', 34, 0.8, true);
      }

      function smash(r, c) {
        const tile = grid[r][c];
        if (!tile) { api.sfx('error'); return; }
        pushHistory();
        grid[r][c] = null;
        powers.hammer--; hammerMode = false;
        const x = cellX(c) + L.cell / 2, y = cellY(r) + L.cell / 2, T = tierOf(tile.t);
        burst(x, y, [T.c[0], T.c[1], '#ffffff', '#ff6b6b'], 36, 1.6);
        rings.push({ x, y, r: L.cell * 0.3, life: 0.45, max: 0.45, c: '#ff6b6b' });
        addPopup('SMASH!', x, y, '#ff6b6b', 28, 0.8, true);
        shake = 12; api.sfx('hit'); api.haptic(50);
        if (mode === 'stuck') mode = 'play';
      }

      function doRevive() {
        if (mode !== 'stuck') return;
        if (!history.length) return;
        if (!api.useBoost('revive')) return;
        revives++;
        let s = null;
        for (let i = 0; i < 3 && history.length; i++) s = history.pop();
        restore(s, false);
        mode = 'play';
        addPopup('REVIVED ❤️', L.bx + L.bs / 2, L.by + L.bs / 2, '#ff6bd6', 36, 1.2, true);
        burst(L.bx + L.bs / 2, L.by + L.bs / 2, ['#ff6bd6', '#ffffff', '#ffd23f'], 50, 2);
        api.sfx('power'); api.haptic(40);
      }

      function stuckOptions() {
        const o = [];
        if (powers.undo > 0 && history.length) o.push({ label: `🔄 Undo (${powers.undo})`, fn: () => { mode = 'play'; usePower('undo'); } });
        if (powers.hammer > 0) o.push({ label: `🔨 Smash a tile (${powers.hammer})`, fn: () => { mode = 'play'; hammerMode = true; } });
        if (api.boostCount('revive') > 0 && history.length) o.push({ label: `Use Revive ❤️ (${api.boostCount('revive')}) · undo 3`, fn: doRevive, primary: true });
        if (powers.shuffle > 0) o.push({ label: `🔀 Shuffle (${powers.shuffle})`, fn: () => { mode = 'play'; usePower('shuffle'); } });
        return o;
      }

      function endRun() {
        mode = 'over';
        const key = pro ? 'best5' : 'best4';
        const prevBest = api.storage.get(key, 0) || 0;
        try { api.reportScore(score); } catch (e) { /* shell optional */ }
        const best = Math.max(prevBest, score);
        api.storage.set(key, best);
        const isNew = score > prevBest;
        const coins = clamp(Math.round(8 + score / 80), 5, 150);
        const xp = clamp(Math.round(20 + highest * 12 + score / 250), 20, 200);
        let msg;
        if (isNew && prevBest > 0) msg = `NEW BEST! +${fmt(score - prevBest)}`;
        else if (isNew) msg = 'First record set!';
        else { const d = prevBest - score; msg = d <= Math.max(300, prevBest * 0.15) ? `Only ${fmt(d)} from your best!` : `Best: ${fmt(prevBest)} — evolve further!`; }
        result = { score, best, isNew, coins, xp, msg, highest, merges, bestChain };
        api.reward({ coins, xp, reason: `Merge Mania · ${fmt(score)}` });
        api.progress('merges', merges);
        api.progress('rounds', 1);
        api.sfx(isNew ? 'win' : 'lose');
      }

      // ---------- fx ----------
      function burst(x, y, colors, n, sp) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, v = (60 + Math.random() * 240) * sp;
          particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.4 + Math.random() * 0.5, max: 0.9, c: colors[i % colors.length], s: 3 + Math.random() * 4, rot: Math.random() * 6 });
        }
        if (particles.length > 500) particles.splice(0, particles.length - 500);
      }
      function addPopup(text, x, y, color, size, life, big) {
        popups.push({ text, x, y, color, size, life, max: life, big: !!big });
        if (popups.length > 18) popups.shift();
      }

      // ---------- input ----------
      function powerRect(i) {
        const bw = Math.min(96, (L.bs - 24) / 3), bh = 64;
        const total = bw * 3 + 12 * 2;
        return { x: W / 2 - total / 2 + i * (bw + 12), y: L.powY + 4, w: bw, h: bh };
      }
      function boardCellAt(x, y) {
        if (x < L.bx || y < L.by || x > L.bx + L.bs || y > L.by + L.bs) return null;
        const c = Math.floor((x - L.bx - L.gap / 2) / (L.cell + L.gap)), r = Math.floor((y - L.by - L.gap / 2) / (L.cell + L.gap));
        if (r < 0 || c < 0 || r >= N || c >= N) return null;
        return [r, c];
      }
      function dismissReveal() {
        if (reveal && time - reveal.start > 0.5) { reveal = null; api.sfx('click'); return true; }
        return !!reveal;
      }
      function tap(x, y) {
        if (reveal) { dismissReveal(); return; }
        for (let i = buttons.length - 1; i >= 0; i--) {
          const b = buttons[i];
          if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.fn(); return; }
        }
        if (mode === 'start') { startGame(); return; }
        if (mode === 'paused') { mode = prevMode; return; }
        if (mode === 'play' && hammerMode) {
          const rc = boardCellAt(x, y);
          if (rc) smash(rc[0], rc[1]); else { hammerMode = false; api.sfx('click'); }
        }
      }
      let ptr = null;
      function onDown(e) {
        e.preventDefault(); canvas.focus({ preventScroll: true });
        const r = canvas.getBoundingClientRect();
        ptr = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, used: false };
      }
      function onMove(e) {
        if (!ptr || ptr.id !== e.pointerId || ptr.used) return;
        const r = canvas.getBoundingClientRect();
        const dx = e.clientX - r.left - ptr.x, dy = e.clientY - r.top - ptr.y;
        const th = Math.max(20, Math.min(W, H) * 0.045);
        if (Math.abs(dx) < th && Math.abs(dy) < th) return;
        ptr.used = true;
        if (mode !== 'play' || reveal) return;
        if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : 3); else move(dy > 0 ? 2 : 0);
      }
      function onUp(e) {
        if (!ptr || ptr.id !== e.pointerId) return;
        const r = canvas.getBoundingClientRect();
        if (!ptr.used) tap(e.clientX - r.left, e.clientY - r.top);
        ptr = null;
      }
      function onCancel() { ptr = null; }
      function onKey(e) {
        const k = e.key;
        const dirs = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };
        if (reveal) { if (k in dirs || k === ' ' || k === 'Enter' || k === 'Escape') { e.preventDefault(); dismissReveal(); } return; }
        let handled = true;
        if (mode === 'play') {
          if (k in dirs) { if (!e.repeat || true) move(dirs[k]); }
          else if (k === '1' || k === 'h' || k === 'H') usePower('hammer');
          else if (k === '2' || k === 'u' || k === 'U' || k === 'z' || k === 'Z') usePower('undo');
          else if (k === '3' || k === 'x' || k === 'X') usePower('shuffle');
          else if (k === 'Enter' && hammerMode) smashLowest();
          else if (k === 'Escape') { if (hammerMode) hammerMode = false; else { prevMode = 'play'; mode = 'paused'; } }
          else if (k === 'p' || k === 'P') { prevMode = 'play'; mode = 'paused'; }
          else handled = false;
        } else if (mode === 'start') {
          if (k === ' ' || k === 'Enter') startGame();
          else if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Tab') { pro = !pro; api.storage.set('pro', pro); api.sfx('click'); }
          else if (k === 'Escape') api.exit();
          else handled = false;
        } else if (mode === 'paused') {
          if (k === ' ' || k === 'Enter' || k === 'Escape' || k === 'p' || k === 'P') mode = prevMode; else handled = false;
        } else if (mode === 'stuck') {
          if (k === 'r' || k === 'R') doRevive();
          else if (k === 'z' || k === 'Z' || k === 'u' || k === 'U' || k === '2') { if (powers.undo > 0 && history.length) { mode = 'play'; usePower('undo'); } }
          else if (k === 'Escape') endRun();
          else handled = false;
        } else if (mode === 'over') {
          if (k === ' ' || k === 'Enter') startGame(); else if (k === 'Escape') api.exit(); else handled = false;
        } else handled = false;
        if (handled) e.preventDefault();
      }
      function smashLowest() {
        let best = null;
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const t = grid[r][c]; if (t && (!best || t.t < best.t)) best = t; }
        if (best) smash(best.r, best.c);
      }
      function onVis() { if (document.hidden && (mode === 'play' || mode === 'stuck')) { prevMode = mode; mode = 'paused'; } }

      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onCancel);
      window.addEventListener('keydown', onKey);
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', onVis);

      // ---------- update ----------
      function update(dt) {
        time += dt;
        shake = Math.max(0, shake - dt * 40);
        shownScore += (score - shownScore) * Math.min(1, dt * 10);
        if (Math.abs(score - shownScore) < 1) shownScore = score;
        for (let i = fxQueue.length - 1; i >= 0; i--) if (time >= fxQueue[i].at) { const f = fxQueue[i]; fxQueue.splice(i, 1); f.fn(); }
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]; p.life -= dt;
          if (p.life <= 0) { particles.splice(i, 1); continue; }
          p.vy += 520 * dt; p.vx *= 0.97; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 8;
        }
        for (let i = popups.length - 1; i >= 0; i--) { const p = popups[i]; p.life -= dt; p.y -= (p.big ? 18 : 46) * dt; if (p.life <= 0) popups.splice(i, 1); }
        for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.life -= dt; r.r += dt * L.cell * 1.5; if (r.life <= 0) rings.splice(i, 1); }
        if (!reveal && revealQueue.length && time - animStart > SLIDE + 0.15) {
          reveal = { t: revealQueue.shift(), start: time };
          api.sfx('level');
          burst(W / 2, H * 0.42, [tierOf(reveal.t).c[0], tierOf(reveal.t).c[1], '#ffffff', '#ffd23f'], 80, 2.2);
          api.haptic(60);
        }
        if (reveal && time - reveal.start > 3.4) reveal = null;
        if (mode === 'play' && !reveal && !hammerMode && time - animStart > animDur + 0.05) {
          if (!canMove()) {
            stuckT += dt;
            if (stuckT > 0.45) {
              stuckT = 0;
              if (stuckOptions().length) { mode = 'stuck'; api.sfx('error'); api.haptic(80); shake = 8; }
              else endRun();
            }
          } else stuckT = 0;
        }
      }

      // ---------- draw ----------
      function txt(s, x, y, size, color, align, glow, weight) {
        ctx.font = `${weight || 900} ${Math.round(size)}px ${UI_FONT}`;
        ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
        if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 14; }
        ctx.fillStyle = color; ctx.fillText(s, x, y);
        ctx.shadowBlur = 0;
      }
      function button(label, x, y, w, h, fn, style) {
        buttons.push({ x, y, w, h, fn: () => { api.sfx('click'); fn(); } });
        rrPath(ctx, x, y, w, h, Math.min(h / 2, 18));
        if (style === 'primary') {
          const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#c77dff'); g.addColorStop(1, '#ff6bd6');
          ctx.fillStyle = g; ctx.shadowColor = '#c77dff'; ctx.shadowBlur = 16; ctx.fill(); ctx.shadowBlur = 0;
        } else if (style === 'on') {
          ctx.fillStyle = 'rgba(199,125,255,0.35)'; ctx.fill(); ctx.strokeStyle = '#e0b3ff'; ctx.lineWidth = 2; ctx.stroke();
        } else { ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.5; ctx.stroke(); }
        txt(label, x + w / 2, y + h / 2 + 1, Math.min(h * 0.4, 19), '#fff', 'center', null, 800);
      }

      function drawBg() {
        const g = ctx.createLinearGradient(0, 0, W * 0.3, H);
        g.addColorStop(0, '#1a0b3d'); g.addColorStop(0.55, '#120828'); g.addColorStop(1, '#07121f');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';
        for (const b of bokeh) {
          const x = ((b.x + Math.sin(time * b.s * 4 + b.p) * 0.05) % 1) * W;
          const y = ((b.y - time * b.s * 0.3) % 1 + 1) % 1 * H;
          const gr = ctx.createRadialGradient(x, y, 0, x, y, b.r);
          gr.addColorStop(0, b.c + '30'); gr.addColorStop(1, b.c + '00');
          ctx.fillStyle = gr; ctx.fillRect(x - b.r, y - b.r, b.r * 2, b.r * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      function drawHeader() {
        const y = L.headY, h = L.headH;
        const bw = Math.min(130, (L.bs - 70) / 2);
        const box = (label, val, x, accent) => {
          rrPath(ctx, x, y + 4, bw, h - 8, 14); ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
          ctx.strokeStyle = accent; ctx.lineWidth = 1.5; ctx.stroke();
          txt(label, x + bw / 2, y + 18, 11, 'rgba(255,255,255,0.6)', 'center', null, 800);
          txt(val, x + bw / 2, y + 40, clamp(bw * 0.2, 16, 24), '#ffffff', 'center');
        };
        const best = Math.max(api.storage.get(pro ? 'best5' : 'best4', 0) || 0, score);
        box('SCORE', fmt(shownScore), L.bx, '#c77dff');
        box('BEST', fmt(best), L.bx + bw + 8, '#ffd23f');
        // highest creature
        const hx = L.bx + L.bs - 56 - 52;
        if (L.bs - bw * 2 - 8 > 120) {
          ctx.font = `30px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
          ctx.fillText(tierOf(highest).e, hx + 20, y + h / 2);
        }
        // menu
        const mx = L.bx + L.bs - 48;
        buttons.push({ x: mx - 4, y: y + 4, w: 56, h: h - 8, fn: () => { api.sfx('click'); prevMode = mode; mode = 'paused'; } });
        rrPath(ctx, mx, y + 10, 48, h - 20, 12); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(mx + 18, y + h / 2 - 8, 4, 16); ctx.fillRect(mx + 26, y + h / 2 - 8, 4, 16);
      }

      function drawBoard() {
        rrPath(ctx, L.bx, L.by, L.bs, L.bs, 20);
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
        ctx.strokeStyle = hammerMode ? `rgba(255,107,107,${0.6 + 0.4 * Math.sin(time * 8)})` : 'rgba(199,125,255,0.35)';
        ctx.lineWidth = hammerMode ? 3 : 2; ctx.stroke();
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          rrPath(ctx, cellX(c), cellY(r), L.cell, L.cell, L.cell * 0.2);
          ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
        }
        const p = clamp((time - animStart) / animDur, 0, 1);
        if (slides && p < 1) {
          const k = easeOut(p);
          for (const s of slides) {
            const x = lerp(cellX(s.fc), cellX(s.tc), k), y = lerp(cellY(s.fr), cellY(s.tr), k);
            drawTile(s.t, x, y, L.cell, 1);
          }
          return;
        }
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const tile = grid[r][c]; if (!tile) continue;
          if (time < tile.bornAt) continue;
          let sc = 1;
          const bk = (time - tile.bornAt) / BORN;
          if (bk < 1) sc = Math.max(0.05, easeOutBack(bk));
          const pk = (time - tile.popAt) / POP;
          if (pk >= 0 && pk < 1) sc *= 1 + 0.24 * Math.sin(pk * Math.PI);
          if (tile.t === highest && highest >= 4) sc *= 1 + 0.02 * Math.sin(time * 4 + tile.id);
          const x = cellX(c), y = cellY(r);
          drawTile(tile.t, x, y, L.cell, sc);
          if (hammerMode) {
            rrPath(ctx, x, y, L.cell, L.cell, L.cell * 0.2);
            ctx.strokeStyle = `rgba(255,107,107,${0.4 + 0.3 * Math.sin(time * 10 + r + c)})`; ctx.lineWidth = 2; ctx.stroke();
          }
        }
      }

      function drawPowers() {
        POWERS.forEach((pw, i) => {
          const b = powerRect(i), n = powers[pw.k];
          const active = pw.k === 'hammer' && hammerMode;
          buttons.push({ x: b.x, y: b.y, w: b.w, h: b.h, fn: () => usePower(pw.k) });
          rrPath(ctx, b.x, b.y, b.w, b.h, 16);
          ctx.fillStyle = active ? 'rgba(255,107,107,0.3)' : n > 0 ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.03)'; ctx.fill();
          ctx.strokeStyle = active ? '#ff6b6b' : n > 0 ? pw.color : 'rgba(255,255,255,0.15)'; ctx.lineWidth = active ? 3 : 1.5; ctx.stroke();
          ctx.globalAlpha = n > 0 ? 1 : 0.35;
          ctx.font = `26px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
          ctx.fillText(pw.icon, b.x + b.w / 2, b.y + b.h * 0.4);
          txt(pw.label, b.x + b.w / 2, b.y + b.h * 0.8, 11, 'rgba(255,255,255,0.75)', 'center', null, 700);
          ctx.globalAlpha = 1;
          // count badge
          ctx.fillStyle = n > 0 ? pw.color : '#444';
          ctx.beginPath(); ctx.arc(b.x + b.w - 6, b.y + 6, 11, 0, Math.PI * 2); ctx.fill();
          txt(String(n), b.x + b.w - 6, b.y + 7, 13, '#fff', 'center', null, 900);
        });
        // next power progress
        const pr = powerRect(0), pr2 = powerRect(2);
        const y = pr.y + pr.h + 16, x0 = pr.x, w = pr2.x + pr2.w - pr.x;
        rrPath(ctx, x0, y, w, 8, 4); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill();
        const f = mergeCounter / perMerge();
        if (f > 0) { rrPath(ctx, x0, y, Math.max(8, w * f), 8, 4); const g = ctx.createLinearGradient(x0, 0, x0 + w, 0); g.addColorStop(0, '#4dd4ff'); g.addColorStop(1, '#c77dff'); ctx.fillStyle = g; ctx.fill(); }
        const nxt = POWERS[powerCycle % 3];
        txt(hammerMode ? 'Tap a tile to smash it' : `Next ${nxt.icon} in ${perMerge() - mergeCounter} merges`, W / 2, y + 22, 12, hammerMode ? '#ff6b6b' : 'rgba(255,255,255,0.65)', 'center', null, 700);
      }

      function drawFx() {
        for (const r of rings) {
          ctx.globalAlpha = clamp(r.life / r.max, 0, 1);
          ctx.strokeStyle = r.c; ctx.lineWidth = 4 * (r.life / r.max) + 1;
          ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
        }
        for (const p of particles) {
          ctx.globalAlpha = clamp(p.life / p.max * 1.5, 0, 1);
          ctx.fillStyle = p.c;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); ctx.restore();
        }
        ctx.globalAlpha = 1;
        for (const p of popups) {
          const k = p.life / p.max;
          const sc = p.big ? (k > 0.8 ? easeOutBack((1 - k) / 0.2) : 1) : 1;
          ctx.globalAlpha = clamp(k * 2.5, 0, 1);
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.font = `900 ${Math.round(p.size * Math.max(0.1, sc))}px ${UI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.strokeText(p.text, p.x, p.y);
          txt(p.text, p.x, p.y, p.size * Math.max(0.1, sc), p.color, 'center', p.big ? p.color : null);
        }
        ctx.globalAlpha = 1;
      }

      function dim(a) { ctx.fillStyle = `rgba(6,2,18,${a})`; ctx.fillRect(0, 0, W, H); }
      function panel(x, y, w, h) {
        rrPath(ctx, x, y, w, h, 22); ctx.fillStyle = 'rgba(22,10,48,0.94)'; ctx.fill();
        ctx.strokeStyle = 'rgba(199,125,255,0.6)'; ctx.lineWidth = 2; ctx.stroke();
      }

      function drawStart() {
        const ts = clamp(W * 0.11, 30, 64);
        txt('MERGE', W / 2, H * 0.1, ts, '#ffffff', 'center', '#c77dff');
        txt('MANIA', W / 2, H * 0.1 + ts * 0.95, ts, '#ffd23f', 'center', '#ff6bd6');
        // evolution parade
        const sz = clamp(Math.min(W, H) * 0.13, 44, 84);
        const show = [0, 1, 2, 3, 4];
        const total = show.length * sz + (show.length - 1) * 10;
        show.forEach((t, i) => {
          const bob = Math.sin(time * 3 + i * 0.7) * 5;
          const pulse = Math.floor(time * 1.2) % show.length === i ? 1.08 : 1;
          drawTile(t, W / 2 - total / 2 + i * (sz + 10), H * 0.27 + bob, sz, pulse);
        });
        txt('→ merge matching creatures to evolve →', W / 2, H * 0.27 + sz + 22, clamp(W * 0.032, 11, 15), 'rgba(255,255,255,0.7)', 'center', null, 600);
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 4);
        txt('TAP TO START', W / 2, H * 0.5, clamp(W * 0.065, 20, 32), '#ffffff', 'center', '#c77dff');
        ctx.globalAlpha = 1;
        txt('Swipe or arrows/WASD to slide all tiles', W / 2, H * 0.5 + 30, clamp(W * 0.034, 12, 15), 'rgba(255,255,255,0.75)', 'center', null, 600);
        // mode select
        const bw = Math.min(150, (W - 48) / 2), bh = 44, by = H * 0.6;
        button('Classic 4×4', W / 2 - bw - 6, by, bw, bh, () => { pro = false; api.storage.set('pro', false); }, pro ? null : 'on');
        button('Pro 5×5 🔥', W / 2 + 6, by, bw, bh, () => { pro = true; api.storage.set('pro', true); }, pro ? 'on' : null);
        const best = api.storage.get(pro ? 'best5' : 'best4', 0) || 0;
        txt(best ? `Best (${pro ? 'Pro' : 'Classic'}): ${fmt(best)}` : 'No record yet — set one!', W / 2, by + bh + 20, 14, '#ffd23f', 'center', null, 800);
        // collection
        const cy = by + bh + 50;
        txt(`EVOLUTION LOG  ${discovered.size}/${TIERS.length}`, W / 2, cy, 12, 'rgba(255,255,255,0.65)', 'center', null, 800);
        const per = 8, cs = Math.min(36, (Math.min(W, 520) - 40) / per - 6);
        for (let i = 0; i < TIERS.length; i++) {
          const row = Math.floor(i / per), col = i % per;
          const x = W / 2 - (per * (cs + 6) - 6) / 2 + col * (cs + 6), y = cy + 14 + row * (cs + 6);
          rrPath(ctx, x, y, cs, cs, 8);
          ctx.fillStyle = discovered.has(i) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.3)'; ctx.fill();
          ctx.font = `${Math.round(cs * 0.62)}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fff';
          if (discovered.has(i)) ctx.fillText(TIERS[i].e, x + cs / 2, y + cs / 2 + 1);
          else txt('?', x + cs / 2, y + cs / 2 + 1, cs * 0.5, 'rgba(255,255,255,0.3)');
        }
        button('Exit', W / 2 - 55, H - 54, 110, 38, () => api.exit());
      }

      function drawReveal() {
        const k = time - reveal.start, T = tierOf(reveal.t);
        dim(clamp(k * 3, 0, 0.82));
        const cx = W / 2, cy = H * 0.42;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(time * 0.6);
        ctx.globalAlpha = clamp(k * 2, 0, 0.55);
        const R = Math.max(W, H) * 0.7;
        const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
        rg.addColorStop(0, T.c[0]); rg.addColorStop(0.35, T.c[1] + '88'); rg.addColorStop(1, T.c[1] + '00');
        ctx.fillStyle = rg;
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const a0 = (i / 12) * Math.PI * 2, a1 = a0 + Math.PI / 24;
          ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a0) * R, Math.sin(a0) * R); ctx.lineTo(Math.cos(a1) * R, Math.sin(a1) * R); ctx.closePath();
        }
        ctx.fill();
        ctx.restore(); ctx.globalAlpha = 1;
        const sz = clamp(Math.min(W, H) * 0.32, 110, 220) * easeOutBack(clamp(k / 0.45, 0, 1));
        drawTile(reveal.t, cx - sz / 2, cy - sz / 2, Math.max(4, sz), 1);
        const ta = clamp((k - 0.2) * 4, 0, 1);
        ctx.globalAlpha = ta;
        txt('NEW EVOLUTION!', cx, cy - clamp(Math.min(W, H) * 0.25, 100, 180), clamp(W * 0.085, 26, 46), '#ffd23f', 'center', '#ff6bd6');
        txt(T.n.toUpperCase(), cx, cy + clamp(Math.min(W, H) * 0.22, 90, 160), clamp(W * 0.075, 24, 40), '#ffffff', 'center', T.c[1]);
        txt(`Tier ${reveal.t + 1} · ${discovered.size}/${TIERS.length} discovered`, cx, cy + clamp(Math.min(W, H) * 0.22, 90, 160) + 34, 14, 'rgba(255,255,255,0.75)', 'center', null, 700);
        if (k > 0.6) txt('Tap to continue', cx, H - 50, 14, 'rgba(255,255,255,0.6)', 'center', null, 700);
        ctx.globalAlpha = 1;
      }

      function drawStuck() {
        dim(0.6);
        const opts = stuckOptions();
        const pw = Math.min(340, W - 28), ph = 120 + (opts.length + 1) * 54, px = W / 2 - pw / 2, py = H / 2 - ph / 2;
        panel(px, py, pw, ph);
        txt('BOARD FULL!', W / 2, py + 40, 30, '#ff6bd6', 'center', '#ff6bd6');
        txt(`Score ${fmt(score)} — keep it alive?`, W / 2, py + 76, 14, 'rgba(255,255,255,0.8)', 'center', null, 700);
        opts.forEach((o, i) => button(o.label, px + 20, py + 104 + i * 54, pw - 40, 44, o.fn, o.primary ? 'primary' : 'on'));
        button('End run', px + 20, py + 104 + opts.length * 54, pw - 40, 40, endRun);
      }

      function drawOver() {
        dim(0.65);
        const r = result; if (!r) return;
        const pw = Math.min(360, W - 28), ph = 456, px = W / 2 - pw / 2, py = Math.max(10, H / 2 - ph / 2);
        panel(px, py, pw, ph);
        txt(r.isNew ? 'NEW RECORD!' : 'GAME OVER', W / 2, py + 38, 26, r.isNew ? '#ffd23f' : '#ff6bd6', 'center', r.isNew ? '#ffb703' : '#ff6bd6');
        txt(fmt(r.score), W / 2, py + 92, clamp(pw * 0.16, 38, 56), '#ffffff', 'center', '#c77dff');
        txt(r.msg, W / 2, py + 136, 14, r.isNew ? '#ffd23f' : '#4dd4ff', 'center', null, 800);
        drawTile(r.highest, W / 2 - 34, py + 158, 68, 1);
        txt(`Top evolution: ${tierOf(r.highest).n}`, W / 2, py + 244, 13, 'rgba(255,255,255,0.8)', 'center', null, 700);
        const col = (label, val, x) => { txt(val, x, py + 280, 20, '#fff'); txt(label, x, py + 302, 10, 'rgba(255,255,255,0.55)', 'center', null, 800); };
        col('BEST', fmt(r.best), px + pw * 0.2); col('MERGES', String(r.merges), px + pw * 0.5); col('BEST CHAIN', 'x' + r.bestChain, px + pw * 0.8);
        txt(`+${r.coins} coins · +${r.xp} XP`, W / 2, py + 330, 14, '#ffd23f', 'center', null, 800);
        button('▶ Play again', px + 22, py + 350, pw - 44, 48, startGame, 'primary');
        button('Exit', px + 22, py + 404, pw - 44, 34, () => api.exit());
      }

      function drawPaused() {
        dim(0.65);
        txt('PAUSED', W / 2, H * 0.36, 44, '#fff', 'center', '#c77dff');
        const bw = Math.min(240, W - 60);
        button('Resume', W / 2 - bw / 2, H * 0.45, bw, 48, () => { mode = prevMode; }, 'primary');
        button('Restart', W / 2 - bw / 2, H * 0.45 + 60, bw, 42, startGame, 'on');
        button('Exit', W / 2 - bw / 2, H * 0.45 + 114, bw, 42, () => api.exit());
      }

      function draw() {
        buttons = [];
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawBg();
        if (mode === 'start') { drawStart(); drawFx(); return; }
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        drawHeader();
        drawBoard();
        drawPowers();
        ctx.restore();
        drawFx();
        if (mode === 'paused') { buttons = []; drawPaused(); }
        else if (mode === 'stuck') { buttons = []; drawStuck(); }
        else if (mode === 'over') { buttons = []; drawOver(); }
        if (reveal) { buttons = []; drawReveal(); }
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
      grid = emptyGrid();
      last = performance.now();
      raf = requestAnimationFrame(frame);

      return {
        destroy() {
          destroyed = true;
          cancelAnimationFrame(raf);
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerup', onUp);
          canvas.removeEventListener('pointercancel', onCancel);
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('resize', resize);
          document.removeEventListener('visibilitychange', onVis);
          if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
          spriteCache.clear(); particles = []; popups = []; fxQueue = [];
        },
      };
    },
  });
})();
