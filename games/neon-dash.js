(() => {
  'use strict';

  // ---------- palettes (shift every 500m) ----------
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const PAL_DEFS = [
    { name: 'SUNSET DRIVE', sky0: '#07011c', sky1: '#3b0a5e', sky2: '#ff2bd6', sun0: '#ffe45c', sun1: '#ff2b8a', grid: '#ff2bd6', floor: '#0d0322', road: '#14052e', edge: '#00f0ff', accent: '#00f0ff', mtn: '#1d0638' },
    { name: 'ICE CIRCUIT', sky0: '#010a1f', sky1: '#08305e', sky2: '#00c8ff', sun0: '#e8fffd', sun1: '#00a2ff', grid: '#00f0ff', floor: '#020c1f', road: '#04122b', edge: '#ff2bd6', accent: '#ff5cf0', mtn: '#061a38' },
    { name: 'INFERNO', sky0: '#120100', sky1: '#5c140b', sky2: '#ff6a1a', sun0: '#fff35c', sun1: '#ff2b1a', grid: '#ff7a1a', floor: '#1a0503', road: '#200805', edge: '#ffe45c', accent: '#ffe45c', mtn: '#2e0906' },
    { name: 'TOXIC GRID', sky0: '#000f06', sky1: '#0a4d24', sky2: '#3dff8a', sun0: '#f4ff7a', sun1: '#1aff6a', grid: '#3dff8a', floor: '#01140a', road: '#021a0c', edge: '#d45cff', accent: '#d45cff', mtn: '#032611' },
    { name: 'ULTRAVIOLET', sky0: '#0a0120', sky1: '#2a0b5c', sky2: '#8a5cff', sun0: '#ffffff', sun1: '#a46bff', grid: '#b48aff', floor: '#0c0424', road: '#100630', edge: '#ffe45c', accent: '#5cffe1', mtn: '#1a0a40' },
  ];
  const KEYS = ['sky0', 'sky1', 'sky2', 'sun0', 'sun1', 'grid', 'floor', 'road', 'edge', 'accent', 'mtn'];
  const PALS = PAL_DEFS.map((p) => { const o = { name: p.name }; KEYS.forEach((k) => { o[k] = hex(p[k]); }); return o; });

  const LANE_W = 2.2, Z_NEAR = 3.2, Z_FAR = 130;
  const JUMP_DUR = 0.62, JUMP_H = 1.8, SLIDE_DUR = 0.6;
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const UI_FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const POWER = {
    magnet: { icon: '🧲', color: '#ff4d6d', label: 'MAGNET', dur: 9 },
    shield: { icon: '🛡️', color: '#00f0ff', label: 'SHIELD', dur: 0 },
    x2: { icon: '✨', color: '#ffe45c', label: '2X COINS', dur: 10 },
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const fmt = (n) => Math.floor(n).toLocaleString('en-US');
  const shade = (h, f) => { const c = hex(h); return rgba(c.map((v) => clamp(f < 0 ? v * (1 + f) : v + (255 - v) * f, 0, 255)), 1); };

  ArcadeGames.register({
    id: 'neon-dash',
    title: 'Neon Dash',
    zone: 'teen',
    tagline: 'Surf the synthwave highway. How far can you go?',
    icon: '⚡',
    color: '#ff2bd6',
    create(root, api) {
      const perk = (api.character && api.character.perk) || { type: 'none', value: 0 };
      const charEmoji = (api.character && api.character.emoji) || '😎';
      const charColor = (api.character && /^#[0-9a-f]{6}$/i.test(api.character.color) ? api.character.color : '#00f0ff');
      const suitDark = shade(charColor, -0.55), suitMid = shade(charColor, -0.2), suitLite = shade(charColor, 0.35);
      let avImg = null;
      function avatar() {
        if (avImg && avImg.complete && avImg.naturalWidth) return avImg;
        try { const A = window.ArcadiaArt; if (!avImg && A && A.image && api.character) avImg = A.image(api.character.id, 256); } catch (e) { avImg = null; }
        return avImg && avImg.complete && avImg.naturalWidth ? avImg : null;
      }
      const cityC = document.createElement('canvas'), cityX = cityC.getContext('2d');
      let city = [], cityKey = '';

      if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;-webkit-tap-highlight-color:transparent';
      canvas.tabIndex = 0;
      root.appendChild(canvas);
      const ctx = canvas.getContext('2d');

      let W = 0, H = 0, dpr = 1, cx = 0, hy = 0, F = 1, camH = 2.4, U = 1;
      let stars = [], mtnL = [], mtnR = [];
      let raf = 0, last = 0, destroyed = false, time = 0;

      // ---------- state ----------
      let mode = 'start'; // start | play | dying | revive | paused | over
      let t = 0, speed = 0, dist = 0, coins = 0, coinStreak = 0, combo = 0, comboTimer = 0, nearMisses = 0;
      let player, objs = [], nextRowAt = 0, lastRowAt = 0, safeLane = 0;
      let power = { magnet: 0, x2: 0 };
      let milestone = 500, palFrom = 0, palIdx = 0, palT = 1;
      let particles = [], popups = [], banner = null;
      let shake = 0, slowmo = 0, flash = 0, flashColor = '255,255,255';
      let extraLives = 0, revivesUsed = 0, dieT = 0, reviveT = 0, overLock = 0;
      let wantShield = false, result = null, lastCoinSfx = 0;
      let buttons = [];
      let P = null; // current mixed palette
      // gameplay RNG: seeded in Duel mode so both players get the identical track
      let GRf = Math.random;
      const GR = () => GRf();
      const seeded = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let q = Math.imul(a ^ (a >>> 15), 1 | a); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
      let duel = null; // { seed, turn, scores, match, settled, winner }
      let handT = 0;

      function resize() {
        W = Math.max(200, root.clientWidth || 380);
        H = Math.max(300, root.clientHeight || 700);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cx = W / 2;
        hy = H * 0.37;
        const groundY = H * 0.8;
        F = Math.min(W * 0.3 * Z_NEAR / LANE_W, (groundY - hy) * Z_NEAR / 2.4);
        camH = (groundY - hy) * Z_NEAR / F;
        U = F / Z_NEAR;
        stars = [];
        for (let i = 0; i < 70; i++) stars.push({ x: Math.random(), y: Math.random() * 0.9, r: Math.random() < 0.15 ? 2 : 1, a: 0.3 + Math.random() * 0.7, f: 1 + Math.random() * 3, p: Math.random() * 6 });
        const mk = () => { const a = []; for (let i = 0; i <= 12; i++) a.push(0.25 + Math.random() * 0.75 * (i % 2 ? 1 : 0.55)); return a; };
        mtnL = mk(); mtnR = mk();
        city = [];
        let x = -40;
        while (x < W + 40) {
          const bw = 14 + Math.random() * 34, bh = (0.25 + Math.random() * Math.random() * 0.9) * Math.min(H * 0.11, W * 0.14);
          const win = [];
          for (let wy = 6; wy < bh - 4; wy += 7) for (let wx = 4; wx < bw - 4; wx += 6) if (Math.random() < 0.28) win.push(wx, wy);
          city.push({ x, w: bw, h: bh, win, ant: Math.random() < 0.2 });
          x += bw + 2 + Math.random() * 6;
        }
        cityKey = '';
      }
      function renderCity() {
        const key = palIdx + ':' + Math.round(clamp(palT, 0, 1) * 8);
        if (key === cityKey) return;
        cityKey = key;
        const ch = Math.ceil(H * 0.16);
        cityC.width = Math.round((W + 80) * dpr); cityC.height = Math.round(ch * dpr);
        const c = cityX; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W + 80, ch);
        const g = c.createLinearGradient(0, 0, 0, ch);
        g.addColorStop(0, rgba(P.mtn.map((v) => v * 1.5 + 10), 1)); g.addColorStop(1, rgba(P.sky0, 1));
        for (const b of city) {
          const bx = b.x + 40, by = ch - b.h;
          c.fillStyle = g; c.fillRect(bx, by, b.w, b.h);
          c.fillStyle = rgba(P.grid, 0.5); c.fillRect(bx, by, b.w, 1);
          if (b.ant) { c.fillRect(bx + b.w / 2 - 0.5, by - 10, 1, 10); c.fillStyle = rgba(P.sun1, 1); c.fillRect(bx + b.w / 2 - 1.5, by - 12, 3, 3); }
          for (let i = 0; i < b.win.length; i += 2) {
            c.fillStyle = (i & 6) === 0 ? rgba(P.accent, 0.75) : rgba(P.sun0, 0.55);
            c.fillRect(bx + b.win[i], by + b.win[i + 1], 2.5, 3);
          }
        }
      }

      function proj(X, Y, z) {
        const s = F / (z + Z_NEAR);
        return [cx + X * s, hy + (camH - Y) * s, s];
      }

      let palCache = null, palCacheKey = '';
      function mixPal() {
        const pk = palFrom + ':' + palIdx + ':' + (palT >= 1 ? 1 : palT);
        if (pk === palCacheKey) return palCache;
        palCacheKey = pk;
        palCache = mixPal0();
        return palCache;
      }
      function mixPal0() {
        const a = PALS[palFrom], b = PALS[palIdx], k = easeInOut(clamp(palT, 0, 1));
        const o = { name: b.name };
        for (const key of KEYS) {
          const c = [lerp(a[key][0], b[key][0], k), lerp(a[key][1], b[key][1], k), lerp(a[key][2], b[key][2], k)];
          o[key] = c; o[key + 'S'] = rgba(c, 1);
        }
        return o;
      }

      // ---------- run lifecycle ----------
      function newPlayerIfDead() { return !player || player.dead ? newPlayer() : player; }
      function newPlayer() {
        return { lane: 0, x: 0, prevLane: 0, jumpT: -1, jy: 0, slideT: 0, shield: false, inv: 0, lastLaneChange: -9, lastAction: -9, queued: null, dead: false, deadSpin: 0 };
      }

      function startRun() {
        GRf = duel ? seeded(duel.seed) : Math.random;
        t = 0; speed = 17; dist = 0; coins = 0; coinStreak = 0; combo = 0; comboTimer = 0; nearMisses = 0;
        player = newPlayer();
        objs = []; nextRowAt = 45; lastRowAt = 10; safeLane = 0;
        power = { magnet: 0, x2: 0 };
        milestone = 500; palFrom = palIdx = 0; palT = 1;
        particles = []; popups = []; banner = null; slowmo = 0; flash = 0; shake = 0;
        extraLives = perk.type === 'extraLife' ? Math.max(1, Math.round(perk.value) || 1) : 0;
        revivesUsed = 0; result = null;
        if (perk.type === 'shield') player.shield = true;
        if (perk.type === 'magnet') power.magnet = 6;
        if (!duel && wantShield && api.boostCount('shield') > 0 && api.useBoost('shield')) {
          player.shield = true;
          addPopup('🛡️ SHIELD BOOST', cx, H * 0.45, '#00f0ff', 26, 1.4);
        }
        wantShield = false;
        mode = 'play';
        api.sfx('whoosh');
        canvas.focus({ preventScroll: true });
      }

      function respawn(label) {
        mode = 'play';
        player.dead = false; player.deadSpin = 0; player.inv = 2.4; player.jumpT = -1; player.jy = 0; player.slideT = 0;
        objs = objs.filter((o) => o.kind === 'coin' || o.at - dist > 40);
        if (nextRowAt - dist < 40) nextRowAt = dist + 40;
        combo = 0; comboTimer = 0;
        addPopup(label, cx, H * 0.42, '#ff4d9d', 34, 1.4);
        burst(cx, H * 0.7, ['#ff4d9d', '#ffffff', '#ffe45c'], 40, 9);
        flash = 0.35; flashColor = '255,77,157';
        api.sfx('power'); api.haptic(40);
      }

      function die() {
        if (mode !== 'play') return;
        mode = 'dying'; dieT = 0.75;
        player.dead = true;
        shake = 22; flash = 0.5; flashColor = '255,40,80';
        api.sfx('hit'); api.haptic(140);
        const pp = proj(player.x * LANE_W, player.jy + 0.8, 0);
        burst(pp[0], pp[1], [P.accentS, '#ffffff', charColor, '#ff2b4a'], 60, 12);
      }

      function afterDying() {
        if (extraLives > 0) { extraLives--; respawn('EXTRA LIFE ❤️'); return; }
        if (!duel && api.boostCount('revive') > 0 && revivesUsed < 2) { mode = 'revive'; reviveT = 5; overLock = 0.35; api.sfx('error'); return; }
        endRun();
      }

      function endRun() {
        mode = 'over'; overLock = 0.7;
        const meters = Math.floor(dist);
        const prevBest = api.storage.get('best', 0) || 0;
        let rep = null;
        try { rep = api.reportScore(meters); } catch (e) { rep = null; }
        const best = Math.max(prevBest, meters);
        const isNew = meters > prevBest;
        api.storage.set('best', best);
        api.storage.set('runs', (api.storage.get('runs', 0) || 0) + 1);
        let msg;
        if (isNew && prevBest > 0) msg = `NEW BEST! +${fmt(meters - prevBest)}m`;
        else if (isNew) msg = 'First run in the books!';
        else {
          const diff = prevBest - meters;
          msg = diff <= Math.max(150, prevBest * 0.12) ? `${fmt(meters)}m — ${fmt(diff)}m from your best!` : `${fmt(diff)}m short of your best. Again?`;
        }
        const rc = clamp(Math.round(coins * 0.35 + meters / 60), 3, 150);
        const xp = clamp(Math.round(20 + meters / 15), 20, 200);
        result = { meters, coins, best, isNew, msg, rc, xp, near: nearMisses, newBestFlag: isNew || !!(rep && rep.isNewBest && meters >= prevBest) };
        api.reward({ coins: rc, xp, reason: `Neon Dash · ${fmt(meters)}m` });
        api.progress('rounds', 1);
        api.progress('distance', meters);
        if (nearMisses) api.progress('near_misses', nearMisses);
        api.sfx(isNew ? 'win' : 'lose');
        if (duel) {
          duel.scores[duel.turn] = meters;
          if (duel.turn === 0) { duel.turn = 1; mode = 'handoff'; handT = 0; overLock = 1.0; }
          else {
            const [a, b] = duel.scores;
            duel.winner = a === b ? null : a > b ? 0 : 1;
            mode = 'duelover'; overLock = 1.0;
            const pr = duelSettle(duel.winner);
            const d = duel;
            if (pr && typeof pr.then === 'function') pr.then(() => { d.closed = true; }, () => { d.closed = true; });
          }
        }
      }

      // ---------- duel ----------
      async function startDuel() {
        const d = { seed: (Math.random() * 4294967296) >>> 0, turn: 0, scores: [], match: null, settled: false, winner: null };
        duel = d;
        const Wg = window.ArcadiaWager;
        if (Wg && typeof Wg.open === 'function') {
          mode = 'wager';
          try { d.match = await Wg.open({ game: 'neon-dash', players: ['Player 1', 'Player 2'] }); } catch (e) { d.match = null; }
          if (destroyed || duel !== d) return;
        }
        mode = 'handoff'; handT = 0; overLock = 0.4;
      }
      function duelSettle(w) {
        if (!duel || duel.settled) return null;
        duel.settled = true;
        const Wg = window.ArcadiaWager;
        if (duel.match && Wg && typeof Wg.settle === 'function') { try { return Wg.settle(duel.match.id, w); } catch (e) { return null; } }
        return null;
      }
      function leaveDuel() { if (duel && !duel.settled) duelSettle(null); duel = null; GRf = Math.random; mode = 'start'; player = newPlayer(); }

      // ---------- world generation ----------
      const clampLane = (l) => clamp(l, -1, 1);
      function addObs(lane, at, type) {
        const len = type === 'gap' ? 3.2 : type === 'wall' ? 1.2 : 0.5;
        objs.push({ kind: 'obs', type, lane, at, len, done: false, hit: false, pz: null });
      }
      function addCoin(lane, at, y) { objs.push({ kind: 'coin', lane, at, y, ph: (at * 0.37) % 6, got: false, mag: false }); }

      function genRow(A) {
        const dist = Math.max(0, A - Z_FAR); // deterministic per row (same seed => same track)
        const diff = clamp(dist / 3500, 0, 1);
        const prev = safeLane;
        if (GR() < 0.45) safeLane = clampLane(prev + (GR() < 0.5 ? -1 : 1));
        if (safeLane === prev && Math.abs(prev) === 1 && GR() < 0.3) safeLane = 0;
        let safeType = null;
        for (const ln of [-1, 0, 1]) {
          if (ln === safeLane) {
            if (dist > 120 && GR() < 0.18 + 0.32 * diff) {
              const opts = ['hurdle', 'beam'];
              if (dist > 350) opts.push('gap');
              safeType = opts[(GR() * opts.length) | 0];
              addObs(ln, A, safeType);
            }
          } else if (GR() < 0.5 + 0.4 * diff) {
            const r = GR();
            const type = r < 0.42 ? 'wall' : r < 0.62 ? 'hurdle' : r < 0.82 ? 'beam' : (dist > 350 ? 'gap' : 'wall');
            addObs(ln, A, type);
          }
        }
        // coins snaking along the safe path
        const span = A - lastRowAt;
        if (GR() < 0.78 && span > 10) {
          const start = lastRowAt + 4.5, end = A - 2.5;
          const n = Math.max(3, Math.floor((end - start) / 3));
          for (let k = 0; k <= n; k++) {
            const f = k / n;
            const lane = f < 0.45 ? prev : safeLane;
            addCoin(lane, start + (end - start) * f, 0.55);
          }
        } else if (dist > 200 && GR() < 0.35) {
          const keys = Object.keys(POWER);
          objs.push({ kind: 'pow', type: keys[(GR() * keys.length) | 0], lane: safeLane, at: lastRowAt + span * 0.55, got: false, ph: 0 });
        }
        if (safeType === 'hurdle' || safeType === 'gap') {
          addCoin(safeLane, A - 1.8, 1.3); addCoin(safeLane, A + 0.4, 2.0); addCoin(safeLane, A + 2.6, 1.3);
        } else if (safeType === 'beam') {
          addCoin(safeLane, A - 0.6, 0.4); addCoin(safeLane, A + 1.2, 0.4);
        }
        lastRowAt = A;
      }

      // ---------- fx ----------
      function burst(x, y, colors, n, sp) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * sp * 40;
          particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + Math.random() * 0.6, max: 1.1, c: colors[i % colors.length], s: 2 + Math.random() * 3.5, g: 380 });
        }
        if (particles.length > 400) particles.splice(0, particles.length - 400);
      }
      function addPopup(text, x, y, color, size, life) {
        popups.push({ text, x, y, color, size: size || 22, life: life || 0.9, max: life || 0.9 });
        if (popups.length > 14) popups.shift();
      }
      const multiplier = () => Math.min(5, 1 + Math.floor(combo / 3)) * (power.x2 > 0 ? 2 : 1);
      function addCombo() {
        const before = Math.min(5, 1 + Math.floor(combo / 3));
        combo++; comboTimer = 5;
        const after = Math.min(5, 1 + Math.floor(combo / 3));
        if (after > before) {
          addPopup(`COMBO x${after}!`, cx, H * 0.3, '#ffe45c', 30, 1.1);
          api.sfx('power');
        }
      }
      function nearMiss(label) {
        nearMisses++;
        addCombo();
        slowmo = 0.3; flash = 0.18; flashColor = '255,255,255';
        const pp = proj(player.x * LANE_W, player.jy + 1.9, 0);
        addPopup(label || 'CLOSE!', pp[0], pp[1], P ? P.accentS : '#00f0ff', 30, 0.8);
        api.sfx('whoosh'); api.haptic(15);
      }

      // ---------- input ----------
      function moveLane(d) {
        if (mode !== 'play') return;
        const nl = clampLane(player.lane + d);
        if (nl === player.lane) { shake = Math.max(shake, 3); return; }
        player.prevLane = player.lane; player.lane = nl; player.lastLaneChange = t;
        api.sfx('click');
      }
      function jump() {
        if (mode !== 'play') return;
        if (player.jumpT >= 0) { player.queued = 'jump'; return; }
        player.slideT = 0; player.jumpT = 0; player.lastAction = t;
        api.sfx('whoosh');
      }
      function slide() {
        if (mode !== 'play') return;
        if (player.jumpT >= 0) { player.jumpT = -1; player.jy = 0; player.queued = null; }
        player.slideT = SLIDE_DUR; player.lastAction = t;
        api.sfx('click');
      }
      function pause() { if (mode === 'play') { mode = 'paused'; api.sfx('click'); } }
      function resume() { if (mode === 'paused') { mode = 'play'; last = performance.now(); } }

      function tap(x, y) {
        for (let i = buttons.length - 1; i >= 0; i--) {
          const b = buttons[i];
          if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.fn(); return; }
        }
        if (mode === 'start') startRun();
        else if (mode === 'handoff' && overLock <= 0) startRun();
        else if (mode === 'play') { const z = x / W; if (z < 0.36) moveLane(-1); else if (z > 0.64) moveLane(1); else jump(); }
        else if (mode === 'paused') resume();
        else if (mode === 'over' && overLock <= 0) startRun();
      }

      let ptr = null;
      function onDown(e) {
        e.preventDefault();
        canvas.focus({ preventScroll: true });
        const r = canvas.getBoundingClientRect();
        ptr = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, used: false, t: performance.now() };
      }
      function onMove(e) {
        if (!ptr || e.pointerId !== ptr.id || ptr.used) return;
        const r = canvas.getBoundingClientRect();
        const dx = e.clientX - r.left - ptr.x, dy = e.clientY - r.top - ptr.y;
        const th = Math.max(22, Math.min(W, H) * 0.05);
        if (Math.abs(dx) < th && Math.abs(dy) < th) return;
        ptr.used = true;
        if (mode !== 'play') return;
        if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
        else if (dy < 0) jump(); else slide();
      }
      function onUp(e) {
        if (!ptr || e.pointerId !== ptr.id) return;
        const r = canvas.getBoundingClientRect();
        if (!ptr.used) tap(e.clientX - r.left, e.clientY - r.top);
        ptr = null;
      }
      function onCancel() { ptr = null; }
      function onKey(e) {
        const k = e.key;
        let handled = true;
        if (mode === 'play') {
          if (k === 'ArrowLeft' || k === 'a' || k === 'A') moveLane(-1);
          else if (k === 'ArrowRight' || k === 'd' || k === 'D') moveLane(1);
          else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') jump();
          else if (k === 'ArrowDown' || k === 's' || k === 'S') slide();
          else if (k === 'Escape' || k === 'p' || k === 'P') pause();
          else handled = false;
        } else if (mode === 'start') {
          if (k === ' ' || k === 'Enter') startRun(); else if (k === 'Escape') api.exit(); else handled = false;
        } else if (mode === 'paused') {
          if (k === ' ' || k === 'Enter' || k === 'Escape' || k === 'p' || k === 'P') resume(); else handled = false;
        } else if (mode === 'revive') {
          if (k === 'Enter' || k === 'r' || k === 'R') doRevive(); else if (k === 'Escape') { endRun(); } else handled = false;
        } else if (mode === 'over') {
          if ((k === ' ' || k === 'Enter') && overLock <= 0) startRun(); else if (k === 'Escape') api.exit(); else handled = false;
        } else if (mode === 'handoff') {
          if ((k === ' ' || k === 'Enter') && overLock <= 0) startRun(); else if (k === 'Escape') leaveDuel(); else handled = false;
        } else if (mode === 'duelover') {
          if (k === 'Escape') leaveDuel(); else handled = false;
        } else handled = false;
        if (handled && !e.repeat) e.preventDefault();
        else if (handled) e.preventDefault();
      }
      function doRevive() {
        if (mode !== 'revive' || overLock > 0) return;
        if (api.useBoost('revive')) { revivesUsed++; respawn('REVIVED ❤️'); } else endRun();
      }
      function onVis() { if (document.hidden) pause(); }
      function onBlur() { /* intentionally no pause: blur fires on touch inside embedded frames */ }

      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onCancel);
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('keydown', onKey);
      window.addEventListener('resize', resize);
      window.addEventListener('blur', onBlur);
      document.addEventListener('visibilitychange', onVis);

      // ---------- update ----------
      function update(dt) {
        time += dt;
        if (palT < 1) palT += dt / 1.6;
        shake = Math.max(0, shake - dt * 60);
        flash = Math.max(0, flash - dt * 2.2);
        if (overLock > 0) overLock -= dt;

        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life -= dt; if (p.life <= 0) { particles.splice(i, 1); continue; }
          p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.985;
        }
        for (let i = popups.length - 1; i >= 0; i--) { const p = popups[i]; p.life -= dt; p.y -= 38 * dt; if (p.life <= 0) popups.splice(i, 1); }
        if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null; }

        if (mode === 'start' || mode === 'handoff' || mode === 'wager') { dist += dt * 9; if (mode === 'handoff') handT += dt; return; }
        if (mode === 'duelover') { dist += dt * 4; return; }
        if (mode === 'paused' || mode === 'over') return;
        if (mode === 'revive') {
          reviveT -= dt;
          if (reviveT <= 0) endRun();
          return;
        }
        if (mode === 'dying') {
          dieT -= dt;
          player.deadSpin += dt * 9;
          speed *= Math.pow(0.05, dt);
          dist += speed * dt;
          if (dieT <= 0) afterDying();
          return;
        }

        // play
        if (slowmo > 0) slowmo -= dt;
        const ts = slowmo > 0 ? 0.35 : 1;
        const g = dt * ts;
        t += g;
        speed = Math.min(60, 17 + 15 * Math.log1p(dist / 550));
        const step = speed * g;
        dist += step;
        if (comboTimer > 0) { comboTimer -= g; if (comboTimer <= 0 && combo > 0) { combo = 0; } }
        if (power.magnet > 0) power.magnet -= g;
        if (power.x2 > 0) power.x2 -= g;
        if (player.inv > 0) player.inv -= g;

        // player motion
        player.x += (player.lane - player.x) * Math.min(1, g * 16);
        if (player.jumpT >= 0) {
          player.jumpT += g;
          const p = player.jumpT / JUMP_DUR;
          if (p >= 1) {
            player.jumpT = -1; player.jy = 0;
            const lp = proj(player.x * LANE_W, 0, 0);
            burst(lp[0], lp[1], [P.edgeS, '#ffffff'], 8, 3);
            if (player.queued === 'jump') { player.queued = null; jump(); }
          } else player.jy = 4 * JUMP_H * p * (1 - p);
        }
        if (player.slideT > 0) player.slideT -= g;

        // milestones
        if (dist >= milestone) {
          palFrom = palIdx; palIdx = (palIdx + 1) % PALS.length; palT = 0;
          banner = { text: `${fmt(milestone)}m`, sub: PALS[palIdx].name, life: 2.3, max: 2.3 };
          milestone += 500;
          api.sfx('level'); api.haptic(30);
          burst(cx, hy, [rgba(PALS[palIdx].accent, 1), rgba(PALS[palIdx].sun0, 1), '#ffffff'], 50, 10);
        }

        // spawn
        while (nextRowAt - dist < Z_FAR) {
          genRow(nextRowAt);
          const dA = Math.max(0, nextRowAt - Z_FAR), diff = clamp(dA / 3500, 0, 1), sA = Math.min(60, 17 + 15 * Math.log1p(dA / 550));
          nextRowAt += Math.max(15, sA * (0.95 - 0.35 * diff)) + GR() * sA * 0.45;
        }

        // objects
        const sliding = player.slideT > 0;
        const bodyTop = player.jy + (sliding ? 0.85 : 1.8);
        for (let i = objs.length - 1; i >= 0; i--) {
          const o = objs[i];
          let z = o.at - dist;
          if (o.kind === 'obs') {
            const pz = o.pz == null ? z + step : o.pz;
            o.pz = z;
            if (!o.hit && !o.done && z < 0.35 && pz + o.len > -0.35 && Math.abs(player.x - o.lane) < 0.55) {
              let hit = false;
              if (o.type === 'wall') hit = true;
              else if (o.type === 'hurdle') hit = player.jy < 0.6;
              else if (o.type === 'beam') hit = !sliding && bodyTop > 1.15;
              else if (o.type === 'gap') hit = player.jy < 0.12;
              if (hit) {
                if (player.inv > 0) { /* ghosting through */ }
                else if (player.shield) {
                  player.shield = false; o.hit = true; player.inv = 1.0;
                  shake = 14; flash = 0.3; flashColor = '0,240,255';
                  const pp = proj(player.x * LANE_W, 1, 0);
                  burst(pp[0], pp[1], ['#00f0ff', '#ffffff', '#7af8ff'], 40, 10);
                  addPopup('SHIELD BROKEN', pp[0], pp[1] - 40, '#00f0ff', 22, 1);
                  combo = 0; comboTimer = 0;
                  api.sfx('hit'); api.haptic(60);
                } else { o.hit = true; die(); return; }
              }
            }
            if (!o.done && z + o.len < -0.35) {
              o.done = true;
              if (!o.hit && player.inv <= 0) {
                const sameLane = Math.abs(player.x - o.lane) < 0.55;
                if (!sameLane && o.type !== 'gap' && player.prevLane === o.lane && Math.abs(player.lane - o.lane) === 1 && t - player.lastLaneChange < 0.32) nearMiss('CLOSE!');
                else if (sameLane && o.type !== 'wall' && t - player.lastAction < 0.24) nearMiss(o.type === 'beam' ? 'LIMBO!' : 'CLOSE!');
              }
            }
            if (z < -6) objs.splice(i, 1);
          } else if (o.kind === 'coin') {
            if (power.magnet > 0 && z < 16 && z > -1) o.mag = true;
            if (o.mag) {
              const k = Math.min(1, g * 12);
              o.lane += (player.x - o.lane) * k;
              o.y += (player.jy + 0.8 - o.y) * k;
              o.at -= speed * g * 1.4;
              z = o.at - dist;
            }
            if (z < 0.9 && z > -0.9 && Math.abs(player.x - o.lane) < 0.5 && o.y > player.jy - 0.3 && o.y < bodyTop + 0.2) {
              const m = multiplier();
              coins += m; coinStreak++;
              const pp = proj(o.lane * LANE_W, o.y, Math.max(z, 0));
              burst(pp[0], pp[1], ['#ffd23f', '#fff6b0'], 6, 3);
              if (m > 1) addPopup(`+${m}`, pp[0] + 18, pp[1] - 10, '#ffe45c', 16, 0.5);
              if (time - lastCoinSfx > 0.06) { api.sfx('coin'); lastCoinSfx = time; }
              if (coinStreak % 15 === 0) { addCombo(); addPopup(`${coinStreak} STREAK!`, cx, H * 0.36, '#ffd23f', 24, 0.9); }
              objs.splice(i, 1);
              continue;
            }
            if (z < -1.2) { if (Math.abs(player.x - o.lane) < 1.5) coinStreak = 0; objs.splice(i, 1); }
          } else if (o.kind === 'pow') {
            o.ph += g;
            if (z < 1 && z > -1 && Math.abs(player.x - o.lane) < 0.6) {
              const def = POWER[o.type];
              if (o.type === 'shield') player.shield = true;
              else power[o.type] = def.dur * (o.type === 'magnet' && perk.type === 'magnet' ? 1.5 : 1);
              const pp = proj(o.lane * LANE_W, 1, 0.5);
              burst(pp[0], pp[1], [def.color, '#ffffff'], 30, 8);
              addPopup(def.icon + ' ' + def.label, cx, H * 0.4, def.color, 28, 1.2);
              flash = 0.2; flashColor = '255,255,255';
              api.sfx('power'); api.haptic(25);
              objs.splice(i, 1);
              continue;
            }
            if (z < -2) objs.splice(i, 1);
          }
        }

        // board trail
        if (Math.random() < 0.8) {
          const lp = proj(player.x * LANE_W, player.jy + 0.1, 0);
          particles.push({ x: lp[0] + (Math.random() - 0.5) * U * 1.1, y: lp[1], vx: (Math.random() - 0.5) * 20, vy: 80 + Math.random() * 60, life: 0.35, max: 0.35, c: P.edgeS, s: 2 + Math.random() * 2, g: 0 });
        }
      }

      // ---------- drawing ----------
      function rr(x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      }

      function drawScene() {
        const skyG = ctx.createLinearGradient(0, 0, 0, hy);
        skyG.addColorStop(0, P.sky0S); skyG.addColorStop(0.62, P.sky1S); skyG.addColorStop(1, P.sky2S);
        ctx.fillStyle = skyG; ctx.fillRect(0, 0, W, hy + 1);
        ctx.fillStyle = '#ffffff';
        for (const s of stars) { ctx.globalAlpha = s.a * (0.55 + 0.45 * Math.sin(time * s.f + s.p)) * 0.8; ctx.fillRect(s.x * W, s.y * hy * 0.8, s.r, s.r); }
        ctx.globalAlpha = 1;

        // sun
        const R = Math.min(W * 0.3, H * 0.16);
        const sy = hy - R * 0.32;
        const glow = ctx.createRadialGradient(cx, sy, R * 0.6, cx, sy, R * 2.6);
        glow.addColorStop(0, rgba(P.sun1, 0.5)); glow.addColorStop(1, rgba(P.sun1, 0));
        ctx.fillStyle = glow; ctx.fillRect(0, 0, W, hy);
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, hy); ctx.clip();
        const sg = ctx.createLinearGradient(0, sy - R, 0, sy + R * 0.4);
        sg.addColorStop(0, P.sun0S); sg.addColorStop(1, P.sun1S);
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(cx, sy, R, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx, sy, R + 1, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = skyG;
        const band = R * 0.15, off = (time * 10) % band;
        for (let i = 0; i < 8; i++) {
          const yy = sy - R * 0.05 + i * band + off;
          const hh = 1 + (yy - sy + R * 0.1) / R * band * 0.55;
          if (hh > 0) ctx.fillRect(cx - R - 2, yy, 2 * R + 4, hh);
        }
        ctx.restore();

        // mountains
        const drawM = (arr, x0, x1) => {
          ctx.beginPath(); ctx.moveTo(x0, hy);
          for (let i = 0; i < arr.length; i++) ctx.lineTo(lerp(x0, x1, i / (arr.length - 1)), hy - arr[i] * H * 0.09);
          ctx.lineTo(x1, hy); ctx.closePath();
          ctx.fillStyle = mg; ctx.fill();
          ctx.strokeStyle = rgba(P.grid, 0.8); ctx.lineWidth = 1.5; ctx.stroke();
        };
        const mg = ctx.createLinearGradient(0, hy - H * 0.09, 0, hy);
        mg.addColorStop(0, rgba(P.mtn.map((v) => v * 1.8 + 8), 1)); mg.addColorStop(1, P.mtnS);
        const par = player ? player.x * 6 : 0;
        drawM(mtnL, -10 - par * 0.5, W * 0.42 - par * 0.5); drawM(mtnR, W * 0.58 - par * 0.5, W + 10 - par * 0.5);
        renderCity();
        ctx.globalAlpha = 0.92;
        ctx.drawImage(cityC, -40 - par, hy - cityC.height / dpr + 1, cityC.width / dpr, cityC.height / dpr);
        ctx.globalAlpha = 1;
        // horizon haze
        const hz = ctx.createLinearGradient(0, hy - H * 0.05, 0, hy + 2);
        hz.addColorStop(0, rgba(P.sky2, 0)); hz.addColorStop(1, rgba(P.sky2, 0.45));
        ctx.fillStyle = hz; ctx.fillRect(0, hy - H * 0.05, W, H * 0.05 + 2);

        // floor
        const fg = ctx.createLinearGradient(0, hy, 0, H);
        fg.addColorStop(0, rgba(P.grid, 0.55)); fg.addColorStop(0.06, P.floorS); fg.addColorStop(1, rgba(P.floor.map((v) => v * 0.6), 1));
        ctx.fillStyle = fg; ctx.fillRect(0, hy, W, H - hy);

        // grid horizontals
        const spacing = 4, off2 = dist % spacing;
        ctx.lineWidth = 1;
        for (let z = spacing - off2 - 2; z < Z_FAR; z += spacing) {
          if (z < -1.6) continue;
          const y = proj(0, 0, z)[1];
          ctx.strokeStyle = rgba(P.grid, 0.75 * (1 - z / Z_FAR));
          ctx.lineWidth = z < 10 ? 2 : 1;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
        }
        // grid verticals
        ctx.strokeStyle = rgba(P.grid, 0.45); ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = -16; i <= 16; i++) {
          const X = i * LANE_W * 1.2;
          if (Math.abs(X) < LANE_W * 1.6) continue;
          const a = proj(X, 0, -1.6), b = proj(X, 0, Z_FAR);
          ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        }
        ctx.stroke();

        // road
        const L = LANE_W * 1.5;
        const n0 = proj(-L, 0, -1.6), n1 = proj(L, 0, -1.6), f0 = proj(-L, 0, Z_FAR), f1 = proj(L, 0, Z_FAR);
        const rg = ctx.createLinearGradient(0, hy, 0, H);
        rg.addColorStop(0, rgba(P.road, 0.4)); rg.addColorStop(1, rgba(P.road, 0.95));
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.moveTo(n0[0], n0[1]); ctx.lineTo(n1[0], n1[1]); ctx.lineTo(f1[0], f1[1]); ctx.lineTo(f0[0], f0[1]); ctx.closePath(); ctx.fill();
        // edges
        for (const pass of [[7, 0.18], [3, 0.5], [1.5, 1]]) {
          ctx.strokeStyle = pass[1] === 1 ? '#ffffff' : rgba(P.edge, pass[1]);
          ctx.lineWidth = pass[0];
          ctx.beginPath(); ctx.moveTo(n0[0], n0[1]); ctx.lineTo(f0[0], f0[1]); ctx.moveTo(n1[0], n1[1]); ctx.lineTo(f1[0], f1[1]); ctx.stroke();
        }
        // lane dashes
        ctx.strokeStyle = rgba(P.edge, 0.55);
        const dOff = dist % 7;
        for (const X of [-LANE_W / 2, LANE_W / 2]) {
          ctx.beginPath();
          for (let z = -dOff - 1; z < 90; z += 7) {
            if (z + 3 < -1.6) continue;
            const a = proj(X, 0, Math.max(-1.6, z)), b = proj(X, 0, z + 3);
            ctx.lineWidth = Math.max(1, b[2] * 0.09);
            ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
          }
          ctx.stroke();
        }
        // sun reflection on the road
        const rf = ctx.createLinearGradient(0, hy, 0, H);
        rf.addColorStop(0, rgba(P.sun1, 0.35)); rf.addColorStop(0.5, rgba(P.sun1, 0.06)); rf.addColorStop(1, rgba(P.sun1, 0));
        ctx.fillStyle = rf;
        ctx.beginPath(); ctx.moveTo(cx - 4, hy); ctx.lineTo(cx + 4, hy); ctx.lineTo(cx + W * 0.12, H); ctx.lineTo(cx - W * 0.12, H); ctx.closePath(); ctx.fill();
        // light pylons along the shoulders
        const PS = 14, pOff = dist % PS, poleCol = rgba(P.mtn.map((v) => v * 2 + 30), 1);
        for (let z = Z_FAR - ((Z_FAR + pOff) % PS); z > -1.4; z -= PS) {
          const fade = clamp((Z_FAR - z) / 30, 0, 1);
          for (let side = -1; side <= 1; side += 2) {
            const X = side * (LANE_W * 1.5 + 0.9);
            const b = proj(X, 0, z), tp = proj(X, 3.4, z), arm = proj(X - side * 0.7, 3.4, z);
            const lw = Math.max(1, b[2] * 0.09);
            ctx.globalAlpha = fade;
            ctx.strokeStyle = poleCol; ctx.lineWidth = lw;
            ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(tp[0], tp[1]); ctx.lineTo(arm[0], arm[1]); ctx.stroke();
            ctx.strokeStyle = P.edgeS; ctx.lineWidth = Math.max(1, lw * 0.35);
            ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(tp[0], tp[1]); ctx.stroke();
            const r = Math.max(1.2, b[2] * 0.16);
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = rgba(P.edge, 0.22); ctx.beginPath(); ctx.arc(arm[0], arm[1], r * 3, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(arm[0], arm[1], r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = rgba(P.edge, 0.12); ctx.beginPath(); ctx.ellipse(b[0], b[1], r * 5, r * 1.2, 0, 0, Math.PI * 2); ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
          }
        }
        ctx.globalAlpha = 1;
      }

      function quad(a, b, c, d) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); }

      function drawObs(o, z) {
        const X = o.lane * LANE_W, hw = LANE_W * 0.44;
        const fade = clamp((Z_FAR - z) / 25, 0, 1);
        ctx.globalAlpha = fade * (o.hit ? 0.25 : 1);
        if (o.type === 'gap') {
          const z0 = Math.max(z, -1.6), z1 = z + o.len;
          if (z1 < -1.6) { ctx.globalAlpha = 1; return; }
          const a = proj(X - hw - 0.05, 0, z0), b = proj(X + hw + 0.05, 0, z0), c = proj(X + hw + 0.05, 0, z1), d = proj(X - hw - 0.05, 0, z1);
          quad(a, b, c, d); ctx.fillStyle = '#000000'; ctx.fill();
          ctx.strokeStyle = '#ff2b4a'; ctx.lineWidth = Math.max(1.5, a[2] * 0.08); ctx.stroke();
          const m = proj(X, 0, z0 + 0.6);
          const gg = ctx.createLinearGradient(0, d[1], 0, a[1]); gg.addColorStop(0, 'rgba(255,43,74,0.0)'); gg.addColorStop(1, 'rgba(255,43,74,0.35)');
          quad(a, b, c, d); ctx.fillStyle = gg; ctx.fill();
          void m;
        } else if (o.type === 'wall') {
          const H2 = 2.5;
          const a = proj(X - hw, 0, z), b = proj(X + hw, 0, z), c = proj(X + hw, H2, z), d = proj(X - hw, H2, z);
          const e = proj(X + hw, H2, z + o.len), f = proj(X - hw, H2, z + o.len);
          quad(d, c, e, f); ctx.fillStyle = rgba(P.accent, 0.35); ctx.fill();
          const wg = ctx.createLinearGradient(0, d[1], 0, a[1]);
          wg.addColorStop(0, rgba(P.accent, 0.55)); wg.addColorStop(1, 'rgba(10,0,25,0.9)');
          quad(a, b, c, d); ctx.fillStyle = wg; ctx.fill();
          ctx.lineWidth = Math.max(1.5, a[2] * 0.07); ctx.strokeStyle = P.accentS;
          if (z < 50) { ctx.shadowColor = P.accentS; ctx.shadowBlur = 12; }
          ctx.stroke(); ctx.shadowBlur = 0;
          // hazard X
          ctx.strokeStyle = rgba(P.accent, 0.85); ctx.lineWidth = Math.max(1.5, a[2] * 0.08);
          const mid = proj(X, H2 * 0.5, z), w = (b[0] - a[0]) * 0.2;
          ctx.beginPath(); ctx.moveTo(mid[0] - w, mid[1] - w); ctx.lineTo(mid[0] + w, mid[1] + w);
          ctx.moveTo(mid[0] + w, mid[1] - w); ctx.lineTo(mid[0] - w, mid[1] + w); ctx.stroke();
        } else {
          const low = o.type === 'hurdle';
          const y0 = low ? 0.35 : 1.2, y1 = low ? 0.75 : 2.5;
          const col = low ? '#ffe45c' : '#ff7a1a';
          const pa = proj(X - hw, 0, z), pb = proj(X + hw, 0, z), ta = proj(X - hw, y1, z), tb = proj(X + hw, y1, z);
          const ba = proj(X - hw, y0, z);
          ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, pa[2] * 0.07);
          ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(ta[0], ta[1]); ctx.moveTo(pb[0], pb[1]); ctx.lineTo(tb[0], tb[1]); ctx.stroke();
          const hgt = ba[1] - ta[1];
          rr(ta[0], ta[1], tb[0] - ta[0], hgt, Math.min(6, hgt * 0.3));
          ctx.fillStyle = low ? 'rgba(60,45,0,0.85)' : 'rgba(60,20,0,0.85)'; ctx.fill();
          if (z < 50) { ctx.shadowColor = col; ctx.shadowBlur = 14; }
          ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, pa[2] * 0.08); ctx.stroke();
          ctx.shadowBlur = 0;
          // stripes
          ctx.save(); rr(ta[0], ta[1], tb[0] - ta[0], hgt, Math.min(6, hgt * 0.3)); ctx.clip();
          ctx.fillStyle = col; ctx.globalAlpha *= 0.55;
          const sw = (tb[0] - ta[0]) / 7;
          for (let i = -1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(ta[0] + i * sw, ba[1]); ctx.lineTo(ta[0] + i * sw + sw * 0.5, ba[1]); ctx.lineTo(ta[0] + i * sw + sw * 0.5 + hgt * 0.6, ta[1]); ctx.lineTo(ta[0] + i * sw + hgt * 0.6, ta[1]); ctx.fill(); }
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }

      function drawCoin(o, z) {
        const p = proj(o.lane * LANE_W, o.y, z);
        const r = 0.32 * p[2];
        if (r < 0.6) return;
        ctx.globalAlpha = clamp((Z_FAR - z) / 25, 0, 1);
        const sh = proj(o.lane * LANE_W, 0, z);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(sh[0], sh[1], r * 0.8, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        const cg = ctx.createRadialGradient(p[0], p[1], r * 0.5, p[0], p[1], r * 1.8);
        cg.addColorStop(0, 'rgba(255,200,60,0.35)'); cg.addColorStop(1, 'rgba(255,200,60,0)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(p[0], p[1], r * 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        const w = Math.max(0.18, Math.abs(Math.cos(time * 5 + o.ph))) * r;
        ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.ellipse(p[0], p[1], w, r, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.ellipse(p[0], p[1], w * 0.72, r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff6b0'; ctx.fillRect(p[0] - w * 0.15, p[1] - r * 0.45, Math.max(1, w * 0.3), r * 0.9);
        ctx.globalAlpha = 1;
      }

      function drawPow(o, z) {
        const def = POWER[o.type];
        const bob = Math.sin(time * 4) * 0.15;
        const p = proj(o.lane * LANE_W, 1.0 + bob, z);
        const r = 0.5 * p[2];
        if (r < 1) return;
        ctx.globalAlpha = clamp((Z_FAR - z) / 25, 0, 1);
        const g = ctx.createRadialGradient(p[0], p[1], r * 0.2, p[0], p[1], r * 1.8);
        g.addColorStop(0, def.color); g.addColorStop(0.5, rgba(hex(def.color), 0.35)); g.addColorStop(1, rgba(hex(def.color), 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], r * 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, r * 0.08);
        ctx.beginPath(); ctx.arc(p[0], p[1], r * (1 + 0.08 * Math.sin(time * 8)), 0, Math.PI * 2); ctx.stroke();
        ctx.font = `${Math.round(r * 1.1)}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff'; ctx.fillText(def.icon, p[0], p[1] + r * 0.05);
        ctx.globalAlpha = 1;
      }

      function drawPlayer() {
        const X = player.x * LANE_W;
        const hover = player.jumpT >= 0 ? 0 : Math.sin(time * 9) * 0.05;
        const jy = player.jy + 0.18 + hover;
        const g0 = proj(X, 0, 0), bp = proj(X, jy, 0), s = bp[2];
        const blink = player.inv > 0 && Math.floor(time * 14) % 2 === 0;
        // ground glow / shadow
        const sa = clamp(1 - player.jy / 3, 0.2, 1);
        const gg = ctx.createRadialGradient(g0[0], g0[1], 0, g0[0], g0[1], s * 1.1);
        gg.addColorStop(0, rgba(P.edge, 0.55 * sa)); gg.addColorStop(1, rgba(P.edge, 0));
        ctx.fillStyle = gg; ctx.beginPath(); ctx.ellipse(g0[0], g0[1], s * 1.1, s * 0.35, 0, 0, Math.PI * 2); ctx.fill();
        if (blink) ctx.globalAlpha = 0.35;
        ctx.save();
        ctx.translate(bp[0], bp[1]);
        let rot = (player.lane - player.x) * 0.35;
        if (player.dead) rot = player.deadSpin;
        ctx.rotate(rot);
        drawBoard(s);
        ctx.save();
        ctx.scale(0.86, 0.86);
        drawRider(s, player.slideT > 0, player.jumpT >= 0 ? Math.sin(Math.PI * clamp(player.jumpT / JUMP_DUR, 0, 1)) : 0);
        ctx.restore();
        ctx.restore();
        ctx.globalAlpha = 1;
        // shield bubble
        if (player.shield) {
          const c = proj(X, jy + 0.8, 0);
          const r = s * (1.0 + 0.04 * Math.sin(time * 6));
          const sgr = ctx.createRadialGradient(c[0], c[1], r * 0.6, c[0], c[1], r);
          sgr.addColorStop(0, 'rgba(0,240,255,0)'); sgr.addColorStop(1, 'rgba(0,240,255,0.4)');
          ctx.fillStyle = sgr; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(160,250,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
        }
        if (power.magnet > 0) {
          const c = proj(X, jy + 0.75, 0);
          ctx.strokeStyle = `rgba(255,77,109,${0.25 + 0.2 * Math.sin(time * 10)})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(c[0], c[1], s * (1.2 + (time * 1.5) % 0.5), 0, Math.PI * 2); ctx.stroke();
        }
      }

      function drawBoard(s) {
        const w = s * 0.66, h = s * 0.13;
        // thruster glow
        ctx.globalCompositeOperation = 'lighter';
        const fl = 0.75 + 0.25 * Math.sin(time * 40);
        for (let i = -1; i <= 1; i += 2) {
          const tx = i * w * 0.55, ty = h * 0.7;
          ctx.fillStyle = rgba(P.edge, 0.25 * fl); ctx.beginPath(); ctx.ellipse(tx, ty, s * 0.2, s * 0.12, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = rgba(P.edge, 0.7); ctx.beginPath(); ctx.ellipse(tx, ty, s * 0.09 * fl, s * 0.05, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(tx, ty, s * 0.04, s * 0.025, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        // deck (top surface seen slightly from above)
        ctx.fillStyle = '#0b0620';
        ctx.beginPath(); ctx.ellipse(0, h * 0.35, w, h * 0.9, 0, 0, Math.PI * 2); ctx.fill();
        const bg = ctx.createLinearGradient(-w, 0, w, 0);
        bg.addColorStop(0, P.accentS); bg.addColorStop(0.5, '#ffffff'); bg.addColorStop(1, P.edgeS);
        ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(0, 0, w, h * 0.75, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(10,4,30,0.85)'; ctx.beginPath(); ctx.ellipse(0, -h * 0.05, w * 0.86, h * 0.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(P.edge, 0.9); ctx.lineWidth = Math.max(1, s * 0.02);
        ctx.beginPath(); ctx.moveTo(-w * 0.6, -h * 0.05); ctx.lineTo(w * 0.6, -h * 0.05); ctx.stroke();
      }

      function drawRider(s, crouch, air) {
        // Back-view cyber runner: solid shaded limbs, armoured jacket, helmet + visor, jetpack with thrusters.
        const k = crouch ? 0.58 : 1 - air * 0.1;
        const run = crouch || air > 0 ? 0 : Math.sin(time * 14);
        const bob = crouch ? 0 : Math.abs(run) * s * 0.025;
        const hipY = -s * 0.68 * k - bob, shY = -s * 1.22 * k - bob, headY = shY - s * 0.3;
        const lw = Math.max(1, s * 0.02);
        const limb = (x1, y1, x2, y2, w1, w2, c1, c2) => {   // tapered capsule limb with side shading
          const ang = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2, cx = Math.cos(ang), sy = Math.sin(ang);
          const g = ctx.createLinearGradient(x1 - cx * w1, y1 - sy * w1, x1 + cx * w1, y1 + sy * w1);
          g.addColorStop(0, c1); g.addColorStop(1, c2);
          ctx.fillStyle = g; ctx.beginPath();
          ctx.moveTo(x1 - cx * w1, y1 - sy * w1); ctx.lineTo(x2 - cx * w2, y2 - sy * w2);
          ctx.arc(x2, y2, w2, ang + Math.PI, ang, true); ctx.lineTo(x1 + cx * w1, y1 + sy * w1);
          ctx.arc(x1, y1, w1, ang, ang + Math.PI, true); ctx.fill();
        };
        // jet trail behind (additive)
        ctx.globalCompositeOperation = 'lighter';
        for (let i = -1; i <= 1; i += 2) {
          const tx = i * s * 0.13, ty = shY + s * 0.42;
          const tg = ctx.createLinearGradient(tx, ty, tx, ty + s * 0.55);
          tg.addColorStop(0, rgba(P.edge, 0.85)); tg.addColorStop(1, rgba(P.edge, 0));
          ctx.fillStyle = tg; ctx.beginPath();
          ctx.moveTo(tx - s * 0.05, ty); ctx.lineTo(tx + s * 0.05, ty);
          ctx.lineTo(tx + s * 0.015, ty + s * (0.45 + 0.1 * Math.sin(time * 50 + i))); ctx.lineTo(tx - s * 0.015, ty + s * 0.5); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        // legs: thigh + shin, alternating stride
        const kn = crouch ? 0.3 : 0.17;
        for (const side of [-1, 1]) {
          const st = run * side;
          const fx = side * s * 0.2, fy = -s * 0.07 - Math.max(0, st) * s * 0.06;
          const kx = side * (s * kn + s * 0.05), ky = (hipY + fy) * 0.5 - st * s * 0.05;
          const hx = side * s * 0.11;
          limb(hx, hipY, kx, ky, s * 0.085, s * 0.07, suitDark, '#241a48');
          limb(kx, ky, fx, fy, s * 0.07, s * 0.055, '#1a1336', suitDark);
          ctx.fillStyle = rgba(P.edge, 0.9); ctx.beginPath(); ctx.arc(kx, ky, s * 0.03, 0, Math.PI * 2); ctx.fill();   // knee light
          // boot
          const bg = ctx.createLinearGradient(fx, fy - s * 0.08, fx, fy + s * 0.05);
          bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#a9a3c9');
          ctx.fillStyle = bg; rr(fx - s * 0.11, fy - s * 0.07, s * 0.22, s * 0.12, s * 0.05); ctx.fill();
          ctx.fillStyle = P.accentS; ctx.fillRect(fx - s * 0.1, fy + s * 0.01, s * 0.2, s * 0.025);
        }
        // arms: upper + fore, counter-swing
        for (const side of [-1, 1]) {
          const sw = -run * side;
          const sx = side * s * 0.27, sy0 = shY + s * 0.07;
          const ex = side * s * (0.42 + (crouch ? 0.05 : 0)), ey = shY + s * (0.26 - air * 0.22) + sw * s * 0.06;
          const hx = side * s * (0.5 + air * 0.15), hy = shY + s * (crouch ? 0.2 : 0.42 - air * 0.45) + sw * s * 0.1;
          limb(sx, sy0, ex, ey, s * 0.075, s * 0.06, suitLite, suitDark);
          limb(ex, ey, hx, hy, s * 0.06, s * 0.05, charColor, suitDark);
          ctx.fillStyle = '#ece8ff'; ctx.beginPath(); ctx.arc(hx, hy, s * 0.06, 0, Math.PI * 2); ctx.fill();            // glove
          ctx.fillStyle = rgba(P.edge, 0.9); ctx.fillRect(ex - s * 0.04, ey - s * 0.01, s * 0.08, s * 0.025);          // cuff light
        }
        // torso: armoured jacket (back view)
        const tg = ctx.createLinearGradient(-s * 0.3, shY, s * 0.3, hipY);
        tg.addColorStop(0, suitLite); tg.addColorStop(0.5, charColor); tg.addColorStop(1, suitDark);
        ctx.fillStyle = tg; ctx.beginPath();
        ctx.moveTo(-s * 0.3, shY + s * 0.05);
        ctx.quadraticCurveTo(0, shY - s * 0.07, s * 0.3, shY + s * 0.05);
        ctx.quadraticCurveTo(s * 0.27, (shY + hipY) / 2, s * 0.19, hipY + s * 0.05);
        ctx.quadraticCurveTo(0, hipY + s * 0.11, -s * 0.19, hipY + s * 0.05);
        ctx.quadraticCurveTo(-s * 0.27, (shY + hipY) / 2, -s * 0.3, shY + s * 0.05); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = lw; ctx.stroke();
        // shoulder plates
        for (const side of [-1, 1]) {
          const pg = ctx.createRadialGradient(side * s * 0.26, shY + s * 0.02, 0, side * s * 0.26, shY + s * 0.06, s * 0.13);
          pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.35, suitLite); pg.addColorStop(1, suitDark);
          ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(side * s * 0.25, shY + s * 0.06, s * 0.12, s * 0.09, side * 0.3, 0, Math.PI * 2); ctx.fill();
        }
        // belt with glowing buckle line
        ctx.fillStyle = '#120b2c'; rr(-s * 0.2, hipY - s * 0.02, s * 0.4, s * 0.07, s * 0.03); ctx.fill();
        ctx.fillStyle = P.edgeS; ctx.fillRect(-s * 0.16, hipY + s * 0.005, s * 0.32, s * 0.015);
        // jetpack
        const jx = -s * 0.17, jy = shY + s * 0.1, jw = s * 0.34, jh = s * 0.34;
        const jg = ctx.createLinearGradient(jx, jy, jx + jw, jy);
        jg.addColorStop(0, '#2a2350'); jg.addColorStop(0.5, '#4a4180'); jg.addColorStop(1, '#1a1336');
        ctx.fillStyle = jg; rr(jx, jy, jw, jh, s * 0.07); ctx.fill();
        ctx.strokeStyle = rgba(P.edge, 0.8); ctx.lineWidth = lw; rr(jx, jy, jw, jh, s * 0.07); ctx.stroke();
        for (const side of [-1, 1]) {   // thruster nozzles
          ctx.fillStyle = '#0b0620'; ctx.beginPath(); ctx.ellipse(side * s * 0.13, jy + jh, s * 0.06, s * 0.035, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(side * s * 0.13, jy + jh, s * 0.03, s * 0.015, 0, 0, Math.PI * 2); ctx.fill();
        }
        // character badge on the pack
        const img = avatar(), br = s * 0.1, bx = 0, by = jy + jh * 0.42;
        ctx.save(); ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = '#0b0620'; ctx.fillRect(bx - br, by - br, br * 2, br * 2);
        if (img) ctx.drawImage(img, bx - br, by - br, br * 2, br * 2);
        else { ctx.font = `${Math.round(br * 1.5)}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(charEmoji, bx, by + br * 0.08); }
        ctx.restore();
        ctx.strokeStyle = P.accentS; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
        // neck
        ctx.fillStyle = '#120b2c'; rr(-s * 0.07, shY - s * 0.08, s * 0.14, s * 0.1, s * 0.03); ctx.fill();
        // helmet (back view) with visor wrap glowing at the sides
        const hr = s * 0.2;
        const hg = ctx.createRadialGradient(-hr * 0.4, headY - hr * 0.5, hr * 0.1, 0, headY, hr * 1.1);
        hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.3, suitLite); hg.addColorStop(1, suitDark);
        ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(0, headY, hr, hr * 1.08, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.ellipse(0, headY, hr, hr * 1.08, 0, 0, Math.PI * 2); ctx.clip();
        ctx.globalCompositeOperation = 'lighter';
        const vg = ctx.createLinearGradient(-hr, 0, hr, 0);
        vg.addColorStop(0, rgba(P.edge, 0.95)); vg.addColorStop(0.22, rgba(P.edge, 0)); vg.addColorStop(0.78, rgba(P.edge, 0)); vg.addColorStop(1, rgba(P.edge, 0.95));
        ctx.fillStyle = vg; ctx.fillRect(-hr, headY - hr * 0.15, hr * 2, hr * 0.38);
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
        ctx.fillStyle = P.accentS; rr(-s * 0.025, headY - hr * 1.02, s * 0.05, hr * 1.6, s * 0.025); ctx.fill();   // centre stripe
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(0, headY, hr, hr * 1.08, 0, 0, Math.PI * 2); ctx.stroke();
        // scarf streaming behind the helmet
        const sw2 = Math.sin(time * 11) * s * 0.05;
        ctx.fillStyle = rgba(P.accent, 0.95); ctx.beginPath();
        ctx.moveTo(-s * 0.06, shY - s * 0.02);
        ctx.quadraticCurveTo(-s * 0.35, shY + s * 0.05 + sw2, -s * 0.6, shY + s * 0.15 - sw2);
        ctx.lineTo(-s * 0.55, shY + s * 0.24 - sw2);
        ctx.quadraticCurveTo(-s * 0.3, shY + s * 0.14 + sw2, -s * 0.03, shY + s * 0.06); ctx.fill();
      }

      function txt(s, x, y, size, color, align, glow, weight) {
        ctx.font = `${weight || 900} ${Math.round(size)}px ${UI_FONT}`;
        ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
        if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 16; }
        ctx.fillStyle = color; ctx.fillText(s, x, y);
        ctx.shadowBlur = 0;
      }

      function button(label, x, y, w, h, fn, primary) {
        buttons.push({ x, y, w, h, fn: () => { api.sfx('click'); fn(); } });
        rr(x, y, w, h, h / 2);
        if (primary) {
          const g = ctx.createLinearGradient(x, y, x + w, y + h);
          g.addColorStop(0, '#ff2bd6'); g.addColorStop(1, '#7a2bff');
          ctx.fillStyle = g; ctx.shadowColor = '#ff2bd6'; ctx.shadowBlur = 18; ctx.fill(); ctx.shadowBlur = 0;
        } else { ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5; ctx.stroke(); }
        txt(label, x + w / 2, y + h / 2 + 1, Math.min(h * 0.42, 20), '#ffffff', 'center', null, 800);
      }

      function drawHUD() {
        const pad = 14, sz = clamp(W * 0.062, 22, 30);
        // distance card
        const dw = clamp(W * 0.3, 118, 170), dh = sz * 2.35;
        glass(pad, pad, dw, dh, 16);
        txt('DISTANCE', pad + 14, pad + 15, 10, rgba(P.accent, 0.9), 'left', null, 800);
        txt(`${fmt(dist)}`, pad + 14, pad + 15 + sz * 0.85, sz, '#ffffff', 'left', null, 900);
        ctx.font = `900 ${Math.round(sz)}px ${UI_FONT}`;
        const mw = ctx.measureText(fmt(dist)).width;
        txt('m', pad + 17 + mw, pad + 19 + sz * 0.85, sz * 0.5, 'rgba(255,255,255,0.6)', 'left', null, 800);
        // coin chip
        const cy0 = pad + dh + 8;
        glass(pad, cy0, dw * 0.78, 32, 16);
        coinIcon(pad + 17, cy0 + 16, 9);
        txt(fmt(coins), pad + 33, cy0 + 17, 16, '#ffe27a', 'left', null, 900);
        const m = multiplier();
        if (m > 1 || combo > 0) {
          const my = cy0 + 42;
          glass(pad, my, dw * 0.78, 30, 15);
          txt(`x${m}`, pad + 12, my + 15.5, 16, m >= 4 ? '#ff6fb5' : '#ffe45c', 'left', null, 900);
          const bx0 = pad + 46, bw0 = dw * 0.78 - 58;
          rr(bx0, my + 12, bw0, 6, 3); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
          rr(bx0, my + 12, Math.max(6, bw0 * clamp(comboTimer / 5, 0, 1)), 6, 3); ctx.fillStyle = '#ffe45c'; ctx.fill();
        }
        // power-ups
        const topOff = duel && duel.match ? 44 : 0;
        let px = W - pad - 44;
        const py = 62 + topOff;
        const drawPw = (icon, frac, col) => {
          ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(px + 18, py + 18, 18, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px + 18, py + 18, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
          ctx.font = `18px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(icon, px + 18, py + 19);
          px -= 44;
        };
        if (player.shield) drawPw('🛡️', 1, '#00f0ff');
        if (power.magnet > 0) drawPw('🧲', power.magnet / (POWER.magnet.dur * (perk.type === 'magnet' ? 1.5 : 1)), '#ff4d6d');
        if (power.x2 > 0) drawPw('✨', power.x2 / POWER.x2.dur, '#ffe45c');
        for (let i = 0; i < Math.min(3, extraLives); i++) heartIcon(W - pad - 10 - i * 24, py + (px < W - pad - 44 ? 58 : 14), 8);
        // pause button
        const bx = W - pad - 40, by = pad + topOff;
        buttons.push({ x: bx - 6, y: by - 6, w: 52, h: 52, fn: pause });
        glass(bx, by, 40, 40, 14);
        ctx.fillStyle = '#fff'; rr(bx + 13, by + 12, 5, 16, 2); ctx.fill(); rr(bx + 22, by + 12, 5, 16, 2); ctx.fill();
        // best marker
        const best = api.storage.get('best', 0) || 0;
        if (best > 0 && dist < best && best - dist < 200) txt(`BEST IN ${fmt(best - dist)}m`, cx, H * 0.2, 16, '#ffe45c', 'center', '#ff2bd6', 800);
        else if (best > 0 && dist >= best && dist - best < 60) txt('NEW BEST!', cx, H * 0.2, 22, '#ffe45c', 'center', '#ff2bd6');
      }

      function glass(x, y, w, h, r) {
        rr(x, y, w, h, r);
        ctx.fillStyle = 'rgba(8,3,26,0.55)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1; ctx.stroke();
      }
      function coinIcon(x, y, r) {
        ctx.fillStyle = '#b86e00'; ctx.beginPath(); ctx.arc(x, y + 1.5, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffc531'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff2a8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#fff8d0'; ctx.fillRect(x - 1, y - r * 0.4, 2, r * 0.8);
      }
      function heartIcon(x, y, r) {
        ctx.fillStyle = '#ff3d6e';
        ctx.beginPath(); ctx.moveTo(x, y + r);
        ctx.bezierCurveTo(x - r * 1.6, y - r * 0.1, x - r * 0.9, y - r * 1.4, x, y - r * 0.45);
        ctx.bezierCurveTo(x + r * 0.9, y - r * 1.4, x + r * 1.6, y - r * 0.1, x, y + r); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(x - r * 0.45, y - r * 0.35, r * 0.22, 0, Math.PI * 2); ctx.fill();
      }
      function panel(x, y, w, h) {
        rr(x, y, w, h, 24);
        const pg = ctx.createLinearGradient(0, y, 0, y + h);
        pg.addColorStop(0, 'rgba(28,10,62,0.94)'); pg.addColorStop(1, 'rgba(8,3,24,0.94)');
        ctx.fillStyle = pg; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.stroke();
        const lg = ctx.createLinearGradient(x, 0, x + w, 0);
        lg.addColorStop(0, rgba(P.accent, 0)); lg.addColorStop(0.5, P.accentS); lg.addColorStop(1, rgba(P.accent, 0));
        ctx.fillStyle = lg; ctx.fillRect(x + 24, y, w - 48, 2);
      }

      function drawStart() {
        ctx.fillStyle = 'rgba(5,0,20,0.35)'; ctx.fillRect(0, 0, W, H);
        const ts = clamp(W * 0.14, 34, 84);
        const ty = H * 0.17;
        ctx.save(); ctx.translate(cx, ty); ctx.transform(1, 0, -0.18, 1, 0, 0);
        txt('NEON', 0, -ts * 0.5, ts, '#ffffff', 'center', '#ff2bd6');
        txt('DASH', 0, ts * 0.5, ts, P.accentS, 'center', P.accentS);
        ctx.restore();
        const best = api.storage.get('best', 0) || 0;
        if (best) txt(`BEST ${fmt(best)}m`, cx, ty + ts * 1.35, 18, '#ffe45c', 'center', null, 800);
        const pulse = 0.6 + 0.4 * Math.sin(time * 4);
        ctx.globalAlpha = pulse;
        txt('TAP TO START', cx, H * 0.45, clamp(W * 0.065, 20, 32), '#ffffff', 'center', '#ff2bd6');
        ctx.globalAlpha = 1;
        txt('Swipe / ←→ lanes · ↑ jump · ↓ slide', cx, H * 0.45 + 34, clamp(W * 0.036, 12, 16), 'rgba(255,255,255,0.8)', 'center', null, 600);
        let perkTxt = '';
        if (perk.type === 'magnet') perkTxt = 'Perk: starts with 🧲 magnet';
        else if (perk.type === 'shield') perkTxt = 'Perk: starts with 🛡️ shield';
        else if (perk.type === 'extraLife') perkTxt = `Perk: +${Math.max(1, Math.round(perk.value) || 1)} extra life ❤️`;
        else if (perk.type === 'coinBoost') perkTxt = 'Perk: bonus coins';
        if (perkTxt) txt(perkTxt, cx, H * 0.45 + 58, 13, charColor, 'center', null, 700);
        const sc = api.boostCount('shield');
        const bw = Math.min(280, W - 40), bh = 44, by = H - bh - 74;
        if (sc > 0) {
          button(`${wantShield ? '✅' : '⬜'} Start with Shield 🛡️ (${sc})`, cx - bw / 2, by, bw, bh, () => { wantShield = !wantShield; }, false);
        }
        if (!api.isKids) button('⚔  Duel · 2 players', cx - bw / 2, by - (sc > 0 ? 56 : 0), bw, bh, () => startDuel(), true);
        button('Exit', cx - 60, H - 62, 120, 40, () => api.exit(), false);
      }

      function drawHandoff() {
        ctx.fillStyle = 'rgba(5,0,20,0.55)'; ctx.fillRect(0, 0, W, H);
        const n = duel.turn + 1, k = easeInOut(clamp(handT / 0.5, 0, 1));
        const pw = Math.min(360, W - 28), ph = 300, px = cx - pw / 2, py = H * 0.42 - ph / 2 + (1 - k) * 30;
        ctx.globalAlpha = k;
        panel(px, py, pw, ph);
        txt('⚔ DUEL · SAME TRACK', cx, py + 34, 12, P.accentS, 'center', null, 800);
        txt(`PLAYER ${n}`, cx, py + 86, clamp(pw * 0.16, 36, 54), '#ffffff', 'center', n === 1 ? '#ff2bd6' : '#00f0ff');
        txt(n === 1 ? 'You go first. Pass the device after your run.' : 'Your turn! Same seed, same obstacles.', cx, py + 132, 14, 'rgba(255,255,255,0.8)', 'center', null, 600);
        if (n === 2) txt(`Distance to beat: ${fmt(duel.scores[0])}m`, cx, py + 162, 18, '#ffe45c', 'center', null, 900);
        if (duel.match && duel.match.stake) txt(`Stake · ${duel.match.stake} ${duel.match.token || 'ARB'} each`, cx, py + (n === 2 ? 188 : 162), 13, '#9fe8ff', 'center', null, 800);
        button(`▶  Player ${n}, tap to start`, px + 24, py + 206, pw - 48, 50, () => { if (overLock <= 0) startRun(); }, true);
        button('Abandon duel', px + 24, py + 264, pw - 48, 30, leaveDuel, false);
        ctx.globalAlpha = 1;
      }

      function drawDuelOver() {
        ctx.fillStyle = 'rgba(5,0,20,0.6)'; ctx.fillRect(0, 0, W, H);
        const pw = Math.min(360, W - 28), ph = 360, px = cx - pw / 2, py = Math.max(16, H * 0.5 - ph / 2);
        panel(px, py, pw, ph);
        const w = duel.winner;
        txt('DUEL RESULT', cx, py + 32, 12, P.accentS, 'center', null, 800);
        txt(w === null ? 'DRAW!' : `PLAYER ${w + 1} WINS`, cx, py + 74, clamp(pw * 0.1, 26, 36), '#ffe45c', 'center', '#ffb703');
        for (let i = 0; i < 2; i++) {
          const ry = py + 112 + i * 64, win = w === i;
          rr(px + 20, ry, pw - 40, 54, 16);
          ctx.fillStyle = win ? 'rgba(255,228,92,0.14)' : 'rgba(255,255,255,0.05)'; ctx.fill();
          ctx.strokeStyle = win ? 'rgba(255,228,92,0.7)' : 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1.5; ctx.stroke();
          txt(`PLAYER ${i + 1}`, px + 40, ry + 27, 15, win ? '#ffe45c' : 'rgba(255,255,255,0.8)', 'left', null, 800);
          txt(`${fmt(duel.scores[i])}m`, px + pw - 40, ry + 27, 22, '#ffffff', 'right', null, 900);
          if (win) txt('👑', px + 140, ry + 26, 18, '#fff', 'left', null, 400);
        }
        const bw = pw - 48;
        button('⚔  Rematch', px + 24, py + 252, bw, 50, () => { if (overLock <= 0) { duel = null; startDuel(); } }, true);
        button('Done', px + 24, py + 312, bw, 36, leaveDuel, false);
      }

      function drawPaused() {
        ctx.fillStyle = 'rgba(5,0,20,0.6)'; ctx.fillRect(0, 0, W, H);
        txt('PAUSED', cx, H * 0.38, 46, '#ffffff', 'center', P.accentS);
        const bw = Math.min(240, W - 60);
        button('Resume', cx - bw / 2, H * 0.48, bw, 50, resume, true);
        button('Exit', cx - bw / 2, H * 0.48 + 64, bw, 44, () => api.exit(), false);
      }

      function drawRevive() {
        ctx.fillStyle = 'rgba(5,0,20,0.65)'; ctx.fillRect(0, 0, W, H);
        const pw = Math.min(340, W - 32), ph = 300, px = cx - pw / 2, py = H * 0.5 - ph / 2;
        panel(px, py, pw, ph);
        txt('WIPEOUT!', cx, py + 44, 34, '#ff4d9d', 'center', '#ff2bd6');
        txt(`${fmt(dist)}m`, cx, py + 90, 28, '#fff', 'center');
        // countdown ring
        const r = 34, rc = py + 150;
        ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, rc, r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ff4d9d'; ctx.beginPath(); ctx.arc(cx, rc, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(reviveT / 5, 0, 1)); ctx.stroke();
        txt(String(Math.ceil(Math.max(0, reviveT))), cx, rc + 1, 30, '#fff', 'center');
        button(`Use Revive ❤️ (${api.boostCount('revive')})`, px + 20, py + 200, pw - 40, 48, doRevive, true);
        button('No thanks', px + 20, py + 256, pw - 40, 34, () => { if (overLock <= 0) endRun(); }, false);
      }

      function drawOver() {
        ctx.fillStyle = 'rgba(5,0,20,0.6)'; ctx.fillRect(0, 0, W, H);
        const r = result; if (!r) return;
        const pw = Math.min(360, W - 28), ph = 400, px = cx - pw / 2, py = Math.max(16, H * 0.5 - ph / 2);
        panel(px, py, pw, ph);
        txt(r.isNew ? 'NEW RECORD!' : 'GAME OVER', cx, py + 40, 28, r.isNew ? '#ffe45c' : '#ff4d9d', 'center', r.isNew ? '#ffb703' : '#ff2bd6');
        txt(`${fmt(r.meters)}m`, cx, py + 98, clamp(pw * 0.17, 40, 60), '#ffffff', 'center', P.accentS);
        txt(r.msg, cx, py + 146, clamp(pw * 0.045, 12, 16), r.isNew ? '#ffe45c' : P.accentS, 'center', null, 800);
        const col = (label, val, x) => { txt(val, x, py + 190, 22, '#fff', 'center'); txt(label, x, py + 214, 11, 'rgba(255,255,255,0.6)', 'center', null, 700); };
        col('COINS', fmt(r.coins), px + pw * 0.2);
        col('BEST', `${fmt(r.best)}m`, px + pw * 0.5);
        col('CLOSE CALLS', String(r.near), px + pw * 0.8);
        txt(`+${r.rc} coins · +${r.xp} XP`, cx, py + 250, 15, '#ffd23f', 'center', null, 800);
        const bw = pw - 48;
        button('▶ Play again', px + 24, py + 276, bw, 54, startRun, true);
        button('Exit', px + 24, py + 342, bw, 40, () => api.exit(), false);
      }

      function draw() {
        P = mixPal();
        buttons = [];
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        drawScene();
        if (mode !== 'start' && player) {
          const vis = [];
          for (const o of objs) { const z = o.at - dist; if (z > (o.kind === 'obs' ? -1.5 : -0.6) && z < Z_FAR) vis.push([z, o]); }
          vis.sort((a, b) => b[0] - a[0]);
          let playerDrawn = false;
          for (const [z, o] of vis) {
            if (!playerDrawn && z < 0) { drawPlayer(); playerDrawn = true; }
            if (o.kind === 'obs') drawObs(o, z); else if (o.kind === 'coin') drawCoin(o, z); else drawPow(o, z);
          }
          if (!playerDrawn) drawPlayer();
        } else if (mode === 'start' || mode === 'handoff' || mode === 'wager' || mode === 'duelover') {
          if (mode !== 'duelover') player = newPlayerIfDead();
          drawPlayer();
        }
        // speed lines
        if (mode === 'play' && speed > 26) {
          const a = clamp((speed - 26) / 30, 0, 0.5);
          ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2 + time * 0.3, rr0 = W * 0.45 + ((time * 900 + i * 97) % (W * 0.5));
            const x0 = cx + Math.cos(ang) * rr0, y0 = hy + Math.sin(ang) * rr0 * 0.8;
            if (y0 < hy) continue;
            ctx.moveTo(x0, y0); ctx.lineTo(cx + Math.cos(ang) * (rr0 + 60), hy + Math.sin(ang) * (rr0 + 60) * 0.8);
          }
          ctx.stroke();
        }
        // particles
        for (const p of particles) {
          ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
          ctx.fillStyle = p.c; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
        }
        ctx.globalAlpha = 1;
        ctx.restore();

        if (slowmo > 0) {
          const vg = ctx.createRadialGradient(cx, H / 2, Math.min(W, H) * 0.3, cx, H / 2, Math.max(W, H) * 0.75);
          vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, rgba(P.accent, 0.35));
          ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
        }
        if (flash > 0) { ctx.fillStyle = `rgba(${flashColor},${flash * 0.6})`; ctx.fillRect(0, 0, W, H); }

        // popups
        for (const p of popups) {
          const k = p.life / p.max, sc = k > 0.85 ? 1 + (k - 0.85) * 3 : 1;
          ctx.globalAlpha = clamp(k * 2, 0, 1);
          txt(p.text, p.x, p.y, p.size * sc, p.color, 'center', p.color);
        }
        ctx.globalAlpha = 1;
        if (banner) {
          const k = banner.life / banner.max;
          const a = clamp(Math.min(k * 4, (1 - k) * 6), 0, 1);
          ctx.globalAlpha = a;
          const bs = clamp(W * 0.12, 32, 70) * (1 + (1 - a) * 0.2);
          txt(banner.text, cx, H * 0.27, bs, '#ffffff', 'center', P.sun1S);
          txt(banner.sub, cx, H * 0.27 + bs * 0.75, bs * 0.32, P.accentS, 'center', P.accentS, 800);
          ctx.globalAlpha = 1;
        }

        if (mode === 'play' || mode === 'dying') drawHUD();
        else if (mode === 'start') drawStart();
        else if (mode === 'paused') { drawHUD(); buttons = []; drawPaused(); }
        else if (mode === 'revive') drawRevive();
        else if (mode === 'over') drawOver();
        else if (mode === 'handoff') drawHandoff();
        else if (mode === 'duelover') drawDuelOver();
        else if (mode === 'wager') { ctx.fillStyle = 'rgba(5,0,20,0.55)'; ctx.fillRect(0, 0, W, H); txt('DUEL', cx, H * 0.4, 44, '#fff', 'center', P.accentS); txt('Setting the stakes…', cx, H * 0.4 + 40, 16, 'rgba(255,255,255,0.75)', 'center', null, 700); }
      }

      function frame(now) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.033, Math.max(0, (now - last) / 1000) || 0);
        last = now;
        update(dt);
        draw();
      }

      resize();
      P = mixPal();
      player = newPlayer();
      last = performance.now();
      raf = requestAnimationFrame(frame);

      return {
        destroy() {
          destroyed = true;
          cancelAnimationFrame(raf);
          if (duel && !duel.settled) duelSettle(null);
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerup', onUp);
          canvas.removeEventListener('pointercancel', onCancel);
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('resize', resize);
          window.removeEventListener('blur', onBlur);
          document.removeEventListener('visibilitychange', onVis);
          if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
          particles = []; popups = []; objs = [];
        },
      };
    },
  });
})();
