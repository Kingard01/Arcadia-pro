// Sky Stack — one-tap isometric tower stacker for ARCADIA (teen zone)
(() => {
  const ID = 'sky-stack';

  ArcadeGames.register({
    id: ID,
    title: 'Sky Stack',
    zone: 'teen',
    tagline: 'One tap. Perfect drops. Stack all the way to space.',
    icon: '🏙️',
    color: '#4fc3ff',

    create(root, api) {
      // ---------------------------------------------------------------- constants
      const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
      const LAYER = 22;          // slab thickness (world units)
      const BASE = 100;          // full slab size
      const RANGE = 140;         // slide distance from centre
      const perk = (api.character && api.character.perk) || { type: 'none', value: 0 };
      const TOL = 4 + (perk.type === 'magnet' ? 3 : 0); // perfect window (world units)
      const charEmoji = (api.character && api.character.emoji) || '🙂';
      const charColor = (api.character && api.character.color) || '#ffd34d';
      const HUE0 = Math.floor(Math.random() * 360);

      // ---------------------------------------------------------------- helpers
      const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
      const lerp = (a, b, t) => a + (b - a) * t;
      const easeOut = (t) => 1 - Math.pow(1 - t, 3);
      function mulberry(seed) {
        return () => {
          seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
          let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }
      function hexToRgb(h) {
        const n = parseInt(h.slice(1), 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
      function mixHex(a, b, t) {
        const A = hexToRgb(a), B = hexToRgb(b);
        return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
      }

      // ---------------------------------------------------------------- tiny synth
      let actx = null;
      function ac() {
        if (!actx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) { try { actx = new AC(); } catch (e) { actx = null; } }
        }
        if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
        return actx;
      }
      function tone(freq, dur = 0.2, type = 'triangle', vol = 0.12, when = 0, slideTo = 0) {
        const a = ac(); if (!a) return;
        try {
          const t = a.currentTime + when;
          const o = a.createOscillator(), g = a.createGain();
          o.type = type;
          o.frequency.setValueAtTime(freq, t);
          if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          o.connect(g); g.connect(a.destination);
          o.start(t); o.stop(t + dur + 0.03);
        } catch (e) { /* audio is optional */ }
      }
      const SCALE = [0, 2, 4, 7, 9];
      function perfectNote(n) {
        const i = Math.min(n - 1, 17);
        const semis = SCALE[i % 5] + 12 * Math.floor(i / 5);
        const f = 392 * Math.pow(2, semis / 12);
        tone(f, 0.28, 'triangle', 0.14);
        tone(f * 2, 0.22, 'sine', 0.05, 0.02);
        if (n >= 5) tone(f * 1.5, 0.3, 'sine', 0.05, 0.06);
      }
      const thunk = () => { tone(150, 0.12, 'square', 0.05, 0, 70); };
      const fallTone = () => { tone(330, 0.5, 'sawtooth', 0.06, 0, 60); };

      // ---------------------------------------------------------------- DOM
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0b0820';
      const style = document.createElement('style');
      style.textContent = `
.sky-stack-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;color:#fff;pointer-events:none;z-index:3}
.sky-stack-panel{pointer-events:auto;background:rgba(12,14,44,.74);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.18);border-radius:22px;padding:20px 20px 16px;width:min(330px,86%);box-shadow:0 20px 60px rgba(0,0,0,.45);animation:sky-stack-pop .4s cubic-bezier(.2,1.5,.4,1)}
.sky-stack-title{font-size:40px;font-weight:900;letter-spacing:2px;line-height:1;background:linear-gradient(180deg,#fff,#8fe3ff 60%,#4f9dff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(0,0,0,.35))}
.sky-stack-sub{opacity:.85;font-size:14px;margin:10px 0 12px;line-height:1.35}
.sky-stack-big{font-size:64px;font-weight:900;line-height:1;margin:4px 0;text-shadow:0 4px 0 rgba(0,0,0,.3)}
.sky-stack-row{display:flex;justify-content:space-around;margin:10px 0 14px;font-size:13px;opacity:.9}
.sky-stack-row b{display:block;font-size:20px}
.sky-stack-btn{display:block;width:100%;border:0;border-radius:14px;padding:13px 10px;margin:8px 0 0;font:800 16px system-ui,sans-serif;color:#fff;cursor:pointer;background:linear-gradient(180deg,#4fc3ff,#2a7bff);box-shadow:0 4px 0 #1b4fb0,0 8px 20px rgba(42,123,255,.35);transition:transform .08s}
.sky-stack-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #1b4fb0}
.sky-stack-btn.alt{background:linear-gradient(180deg,#ff6fae,#e0337a);box-shadow:0 4px 0 #9b1f52,0 8px 20px rgba(224,51,122,.35)}
.sky-stack-btn.green{background:linear-gradient(180deg,#5ef0a0,#1fb96a);box-shadow:0 4px 0 #13804a,0 8px 20px rgba(31,185,106,.35)}
.sky-stack-btn.ghost{background:rgba(255,255,255,.12);box-shadow:none;font-weight:700}
.sky-stack-tap{margin-top:14px;font-weight:900;font-size:20px;letter-spacing:3px;animation:sky-stack-pulse 1.1s ease-in-out infinite}
.sky-stack-badge{display:inline-block;background:#ffd34d;color:#3a2600;font-weight:900;font-size:12px;border-radius:99px;padding:3px 10px;margin-bottom:6px;animation:sky-stack-pulse .8s ease-in-out infinite}
.sky-stack-hint{font-size:12px;opacity:.6;margin-top:10px}
@keyframes sky-stack-pop{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes sky-stack-pulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.07);opacity:.75}}`;
      const cv = document.createElement('canvas');
      cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      const ctx = cv.getContext('2d');
      const ov = document.createElement('div');
      ov.className = 'sky-stack-ov';
      wrap.appendChild(style); wrap.appendChild(cv); wrap.appendChild(ov);
      root.appendChild(wrap);

      // ---------------------------------------------------------------- sizing
      let W = 0, H = 0, DPR = 1, sc = 1, cy = 0;
      function resize() {
        W = Math.max(1, root.clientWidth); H = Math.max(1, root.clientHeight);
        DPR = Math.min(window.devicePixelRatio || 1, 2.5);
        cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
        sc = Math.min(W / 440, H / 560);
        cy = H * 0.64;
        buildSkyline();
      }

      // ---------------------------------------------------------------- state
      let mode = 'start';        // start | play | falling | over | paused
      let blocks = [], cur = null, debris = [], ripples = [], parts = [], floats = [];
      let camY = 0, camTarget = 0, shake = 0, flash = 0, time = 0;
      let combo = 0, maxCombo = 0, perfects = 0, score = 0;
      let slowmo = false, revived = false, freeSave = false, rewardedHeight = 0, roundCounted = false;
      let best = api.storage.get('best', 0) || 0;
      let lastResult = null, overAt = 0, pausedFrom = null;
      const chr = { fx: 0, fy: LAYER, fz: 0, tx: 0, ty: LAYER, tz: 0, t: 1, squash: 0 };
      const timers = new Set();
      const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (alive) fn(); }, ms); timers.add(id); };

      // background decoration
      const rnd = mulberry(1234);
      const stars = Array.from({ length: 140 }, () => ({ x: rnd(), y: rnd(), r: rnd() * 1.4 + 0.3, p: rnd() * 6.28 }));
      const clouds = Array.from({ length: 7 }, () => ({ x: rnd(), y: rnd() * 0.7, s: 0.6 + rnd() * 0.9, v: 4 + rnd() * 10 }));
      let skyline = [];
      function buildSkyline() {
        const r = mulberry(99); skyline = [];
        let x = -20;
        while (x < W + 40) {
          const w = 18 + r() * 34, h = 30 + r() * 110;
          skyline.push({ x, w, h, seed: r() * 1000 });
          x += w + 2 + r() * 6;
        }
      }

      function hueAt(level) { return (HUE0 + level * 8) % 360; }

      function resetRun(useSlow) {
        blocks = [{ x: 0, z: 0, w: BASE, d: BASE, y: 0, hue: hueAt(0) }];
        debris = []; ripples = []; parts = []; floats = [];
        combo = 0; maxCombo = 0; perfects = 0; score = 0;
        revived = false; freeSave = (perk.type === 'extraLife' || perk.type === 'shield');
        rewardedHeight = 0; roundCounted = false;
        slowmo = !!useSlow;
        Object.assign(chr, { fx: 0, fy: LAYER, fz: 0, tx: 0, ty: LAYER, tz: 0, t: 1, squash: 0 });
        spawn();
      }

      function speedFor(level) {
        const s = Math.min(330, 115 + level * 3.4);
        return slowmo ? s * 0.68 : s;
      }

      function spawn() {
        const top = blocks[blocks.length - 1];
        const level = blocks.length;
        const axis = level % 2 ? 'x' : 'z';
        const side = (level % 4 < 2) ? -1 : 1;
        cur = { x: top.x, z: top.z, w: top.w, d: top.d, y: level * LAYER, hue: hueAt(level), axis, dir: -side, born: time };
        cur[axis] = top[axis] + side * RANGE;
      }

      // ---------------------------------------------------------------- projection
      function P(x, y, z) {
        return [W / 2 + (x - z) * C30 * sc, cy + ((x + z) * S30 - (y - camY)) * sc];
      }

      // ---------------------------------------------------------------- core actions
      function start(useSlow) {
        ac();
        let s = false;
        if (useSlow && api.boostCount('slowmo') > 0) s = api.useBoost('slowmo');
        resetRun(s);
        mode = 'play';
        hideOverlay();
        api.sfx('whoosh');
        if (s) { api.toast('🐢 Slow-mo active for this run'); addFloat('SLOW-MO', '#9be7ff'); }
      }

      function addFloat(text, color, big) {
        const top = blocks[blocks.length - 1];
        if (big) floats = floats.filter((f) => !f.big);
        floats.push({ text, color, x: top.x, z: top.z, y: top.y + LAYER + 40, t: 0, big: !!big });
      }

      function burst(x, y, z, n, hue, spread) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, sp = (0.4 + Math.random()) * spread;
          parts.push({ x, y, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 60 + Math.random() * 160, life: 0.6 + Math.random() * 0.6, t: 0, hue });
        }
      }

      function drop() {
        if (!cur) return;
        const top = blocks[blocks.length - 1];
        const ax = cur.axis, sz = ax === 'x' ? 'w' : 'd';
        const delta = cur[ax] - top[ax], ad = Math.abs(delta);
        if (ad <= TOL) {
          // ---- PERFECT
          cur[ax] = top[ax];
          combo++; perfects++; maxCombo = Math.max(maxCombo, combo);
          let grew = false;
          if (combo >= 5 && (cur.w < BASE || cur.d < BASE)) {
            cur.w = Math.min(BASE, cur.w + 7); cur.d = Math.min(BASE, cur.d + 7); grew = true;
          }
          perfectNote(combo);
          api.sfx(combo >= 5 ? 'power' : 'pop');
          api.haptic(18);
          flash = Math.min(1, 0.35 + combo * 0.06);
          ripples.push({ x: cur.x, z: cur.z, w: cur.w, d: cur.d, y: cur.y + LAYER, t: 0, delay: 0 });
          if (combo >= 3) ripples.push({ x: cur.x, z: cur.z, w: cur.w, d: cur.d, y: cur.y + LAYER, t: 0, delay: 0.12 });
          burst(cur.x, cur.y + LAYER, cur.z, 10 + combo * 2, cur.hue, 70);
          place();
          addFloat(combo > 1 ? `PERFECT ×${combo}` : 'PERFECT!', '#fff6a8', true);
          if (grew) later(() => addFloat('+GROW', '#7dffb2'), 140);
          return;
        }
        const overlap = cur[sz] - ad;
        if (overlap <= 0) return miss();
        // ---- partial drop: slice overhang
        combo = 0;
        const newCenter = top[ax] + delta / 2;
        const deb = { x: cur.x, z: cur.z, w: cur.w, d: cur.d, y: cur.y, hue: cur.hue, vy: 0, a: 1, dir: Math.sign(delta), ax };
        deb[sz] = ad;
        deb[ax] = newCenter + Math.sign(delta) * (overlap / 2 + ad / 2);
        debris.push(deb);
        cur[sz] = overlap; cur[ax] = newCenter;
        thunk(); api.sfx('click'); api.haptic(8);
        shake = Math.max(shake, 2);
        place();
        if (overlap < 14) addFloat('CLOSE ONE!', '#ffb36b');
      }

      function place() {
        const b = { x: cur.x, z: cur.z, w: cur.w, d: cur.d, y: cur.y, hue: cur.hue, born: time };
        blocks.push(b);
        score = blocks.length - 1;
        chr.fx = lerp(chr.fx, chr.tx, easeOut(chr.t)); chr.fz = lerp(chr.fz, chr.tz, easeOut(chr.t)); chr.fy = lerp(chr.fy, chr.ty, chr.t);
        chr.tx = b.x; chr.tz = b.z; chr.ty = b.y + LAYER; chr.t = 0;
        if (score > 0 && score % 25 === 0) { api.sfx('level'); addFloat(`${score}!`, '#9be7ff', true); }
        if (score === 20) api.toast('🌅 Sunset altitude');
        if (score === 40) api.toast('🌙 Night sky');
        if (score === 60) api.toast('🚀 Welcome to space');
        spawn();
      }

      function miss() {
        const c = cur; cur = null;
        debris.push({ x: c.x, z: c.z, w: c.w, d: c.d, y: c.y, hue: c.hue, vy: 0, a: 1, dir: c.dir, ax: c.axis });
        combo = 0;
        shake = 12; api.haptic(60); fallTone(); api.sfx('hit');
        if (freeSave) {
          freeSave = false;
          mode = 'falling';
          later(() => {
            api.toast(`${charEmoji} Perk save! Block rebuilt`);
            rebuild();
          }, 650);
          return;
        }
        mode = 'falling';
        later(gameOver, 750);
      }

      function rebuild() {
        const top = blocks[blocks.length - 1];
        const level = blocks.length;
        cur = { x: top.x, z: top.z, w: top.w, d: top.d, y: level * LAYER, hue: hueAt(level), axis: 'x' };
        place();
        burst(top.x, top.y + LAYER * 2, top.z, 24, hueAt(level), 90);
        ripples.push({ x: top.x, z: top.z, w: top.w, d: top.d, y: top.y + LAYER * 2, t: 0, delay: 0 });
        api.sfx('power');
        mode = 'play';
      }

      function gameOver() {
        mode = 'over';
        overAt = performance.now();
        api.sfx('lose');
        const gained = Math.max(0, score - rewardedHeight);
        if (gained > 0) {
          const coins = Math.min(150, Math.round(gained * 1.3 + Math.min(perfects, 40) * 0.4));
          const xp = Math.min(200, gained * 2 + maxCombo * 3);
          if (coins > 0) api.reward({ coins, xp, reason: `Sky Stack: ${score} high` });
          api.progress('blocks', gained);
          lastResult = { coins };
        } else lastResult = { coins: 0 };
        if (!roundCounted) { api.progress('rounds', 1); roundCounted = true; }
        rewardedHeight = score;
        const r = api.reportScore(score) || {};
        const prevBest = best;
        best = Math.max(best, score, r.best || 0);
        api.storage.set('best', best);
        lastResult.isNewBest = score > prevBest && score > 0;
        if (lastResult.isNewBest) later(() => api.sfx('win'), 300);
        showOver();
      }

      function revive() {
        if (revived || mode !== 'over') return;
        if (!api.useBoost('revive')) return;
        revived = true;
        hideOverlay();
        rebuild();
        api.toast('❤️ Revived — keep stacking!');
      }

      // ---------------------------------------------------------------- overlay screens
      function hideOverlay() { ov.innerHTML = ''; ov.style.display = 'none'; ov.style.justifyContent = 'center'; ov.style.paddingTop = '0'; }
      function showStart() {
        ov.style.display = 'flex'; ov.style.justifyContent = 'flex-start'; ov.style.paddingTop = Math.round(H * 0.1) + 'px';
        const n = api.boostCount('slowmo');
        ov.innerHTML = `<div class="sky-stack-panel">
          <div class="sky-stack-title">SKY STACK</div>
          <div class="sky-stack-sub">Tap, click or press <b>Space</b> to drop the slab. Line it up perfectly to keep its size!</div>
          <div class="sky-stack-row"><div>Best<b>${best}</b></div><div>Climber<b>${charEmoji}</b></div></div>
          ${n > 0 ? `<button class="sky-stack-btn green" data-act="slow">🐢 Start with Slow-mo (${n})</button>` : ''}
          <div class="sky-stack-tap">TAP TO START</div>
        </div>`;
      }
      function showOver() {
        ov.style.display = 'flex';
        const rv = !revived && api.boostCount('revive') > 0;
        const sl = api.boostCount('slowmo');
        ov.innerHTML = `<div class="sky-stack-panel">
          ${lastResult.isNewBest ? '<div class="sky-stack-badge">NEW BEST!</div>' : ''}
          <div style="opacity:.8;font-weight:700;letter-spacing:2px;font-size:13px">TOWER HEIGHT</div>
          <div class="sky-stack-big">${score}</div>
          <div class="sky-stack-row"><div>Best<b>${best}</b></div><div>Perfects<b>${perfects}</b></div><div>Max combo<b>${maxCombo}</b></div></div>
          ${lastResult.coins ? `<div style="font-weight:800;color:#ffd34d;margin-bottom:6px">+${lastResult.coins} 🪙</div>` : ''}
          ${rv ? `<button class="sky-stack-btn alt" data-act="revive">❤️ Use Revive (${api.boostCount('revive')})</button>` : ''}
          <button class="sky-stack-btn" data-act="again">▶ Play again</button>
          ${sl > 0 ? `<button class="sky-stack-btn green" data-act="againslow">🐢 Again with Slow-mo (${sl})</button>` : ''}
          <button class="sky-stack-btn ghost" data-act="exit">Exit</button>
          <div class="sky-stack-hint">Tap anywhere or press Space to restart</div>
        </div>`;
      }
      function showPaused() {
        ov.style.display = 'flex';
        ov.innerHTML = `<div class="sky-stack-panel"><div class="sky-stack-title" style="font-size:32px">PAUSED</div>
          <div class="sky-stack-tap">TAP TO RESUME</div>
          <button class="sky-stack-btn ghost" data-act="exit">Exit</button></div>`;
      }
      function onOvClick(e) {
        const b = e.target.closest('button[data-act]');
        if (!b) return;
        e.stopPropagation();
        const act = b.getAttribute('data-act');
        api.sfx('click');
        if (act === 'slow') start(true);
        else if (act === 'again') start(false);
        else if (act === 'againslow') start(true);
        else if (act === 'revive') revive();
        else if (act === 'exit') api.exit();
      }

      // ---------------------------------------------------------------- input
      function action() {
        if (mode === 'start') start(false);
        else if (mode === 'play') drop();
        else if (mode === 'over') { if (performance.now() - overAt > 550) start(false); }
        else if (mode === 'paused') { mode = pausedFrom || 'play'; hideOverlay(); last = performance.now(); }
      }
      function onPointer(e) {
        if (e.target.closest && e.target.closest('button')) return;
        if (e.button !== undefined && e.button > 0) return;
        e.preventDefault();
        action();
      }
      function onKey(e) {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
          e.preventDefault();
          if (!e.repeat) action();
        } else if (e.code === 'Escape' && mode === 'play') { pause(); }
      }
      function pause() {
        if (mode !== 'play') return;
        pausedFrom = 'play'; mode = 'paused'; showPaused();
      }
      function onVis() { if (document.hidden) pause(); }

      wrap.addEventListener('pointerdown', onPointer);
      ov.addEventListener('click', onOvClick);
      window.addEventListener('keydown', onKey);
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', onVis);

      // ---------------------------------------------------------------- update
      function update(dt) {
        time += dt;
        if (mode === 'play' && cur) {
          const top = blocks[blocks.length - 1];
          const ax = cur.axis;
          cur[ax] += cur.dir * speedFor(blocks.length) * dt;
          if (cur[ax] > top[ax] + RANGE) { cur[ax] = top[ax] + RANGE; cur.dir = -1; }
          if (cur[ax] < top[ax] - RANGE) { cur[ax] = top[ax] - RANGE; cur.dir = 1; }
        }
        if (mode !== 'paused') {
          for (let i = debris.length - 1; i >= 0; i--) {
            const d = debris[i];
            d.vy -= 1100 * dt; d.y += d.vy * dt;
            d[d.ax] += d.dir * 55 * dt;
            if (d.y < blocks.length * LAYER - 160) d.a -= dt * 1.6;
            if (d.a <= 0) debris.splice(i, 1);
          }
          for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.t += dt; p.vy -= 380 * dt;
            p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
            if (p.t > p.life) parts.splice(i, 1);
          }
          for (let i = ripples.length - 1; i >= 0; i--) {
            const r = ripples[i];
            if (r.delay > 0) { r.delay -= dt; continue; }
            r.t += dt; if (r.t > 0.7) ripples.splice(i, 1);
          }
          for (let i = floats.length - 1; i >= 0; i--) {
            const f = floats[i]; f.t += dt; f.y += 40 * dt;
            if (f.t > 1.1) floats.splice(i, 1);
          }
          chr.t = Math.min(1, chr.t + dt * 4);
        }
        const top = blocks.length ? blocks[blocks.length - 1] : { y: 0 };
        camTarget = Math.max(0, top.y + LAYER - (cy - H * 0.42) / sc);
        camY += (camTarget - camY) * (1 - Math.exp(-dt * 4.5));
        shake *= Math.exp(-dt * 9);
        flash *= Math.exp(-dt * 5);
      }

      // ---------------------------------------------------------------- render
      const SKY = [
        [0, '#3d9bff', '#bfe8ff'],
        [16, '#5aa7ff', '#ffe2b0'],
        [24, '#ff5f7e', '#ffc46b'],
        [34, '#3a2470', '#e2607a'],
        [46, '#0d1036', '#2c2465'],
        [62, '#02010a', '#0b0a26'],
      ];
      function skyColors(lvl) {
        for (let i = 0; i < SKY.length - 1; i++) {
          const a = SKY[i], b = SKY[i + 1];
          if (lvl <= b[0]) {
            const t = clamp((lvl - a[0]) / (b[0] - a[0]), 0, 1);
            return [mixHex(a[1], b[1], t), mixHex(a[2], b[2], t)];
          }
        }
        const l = SKY[SKY.length - 1]; return [l[1], l[2]];
      }

      function drawSky() {
        const lvl = camY / LAYER;
        const [c1, c2] = skyColors(lvl);
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, c1); g.addColorStop(1, c2);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const night = clamp((lvl - 30) / 20, 0, 1);
        // stars
        if (night > 0) {
          ctx.fillStyle = '#fff';
          for (const s of stars) {
            const y = ((s.y * H * 1.5 + camY * sc * 0.08) % (H * 1.5)) - H * 0.25;
            ctx.globalAlpha = night * (0.5 + 0.5 * Math.sin(time * 2 + s.p));
            ctx.fillRect(s.x * W, y, s.r * 1.4, s.r * 1.4);
          }
          ctx.globalAlpha = 1;
        }
        // sun -> sets during sunset band
        const sunT = clamp(lvl / 34, 0, 1);
        if (sunT < 1) {
          const sx = W * 0.78, sy = H * (0.16 + sunT * 0.9), r = 26 + sunT * 14;
          const sg = ctx.createRadialGradient(sx, sy, r * 0.3, sx, sy, r * 3);
          sg.addColorStop(0, `rgba(255,240,180,${0.9 - sunT * 0.3})`); sg.addColorStop(1, 'rgba(255,200,120,0)');
          ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, r * 3, 0, 6.29); ctx.fill();
          ctx.fillStyle = mixHex('#fff6c8', '#ff7a4a', sunT);
          ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.29); ctx.fill();
        }
        // moon + planet
        if (night > 0) {
          ctx.globalAlpha = night;
          const mx = W * 0.2, my = H * 0.18;
          ctx.save();
          ctx.beginPath(); ctx.arc(mx, my, 18, 0, 6.29); ctx.clip();
          ctx.fillStyle = '#f4f1ff';
          ctx.beginPath(); ctx.rect(mx - 20, my - 20, 40, 40); ctx.arc(mx + 8, my - 5, 16, 0, 6.29); ctx.fill('evenodd');
          ctx.restore();
          ctx.globalAlpha = 1;
        }
        const space = clamp((lvl - 58) / 15, 0, 1);
        if (space > 0) {
          const px = W * 0.8, py = H * 0.28 + Math.sin(time * 0.3) * 6, pr = 34;
          ctx.globalAlpha = space;
          const pg = ctx.createLinearGradient(px - pr, py - pr, px + pr, py + pr);
          pg.addColorStop(0, '#ffb26b'); pg.addColorStop(1, '#7a2fff');
          ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, pr, 0, 6.29); ctx.fill();
          ctx.strokeStyle = 'rgba(255,220,180,.7)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(px, py, pr * 1.8, pr * 0.45, -0.35, 0, 6.29); ctx.stroke();
          ctx.globalAlpha = 1;
        }
        // clouds (day only, parallax)
        const day = 1 - clamp((lvl - 18) / 14, 0, 1);
        if (day > 0) {
          for (const c of clouds) {
            const x = ((c.x * (W + 200) + time * c.v) % (W + 200)) - 100;
            const y = c.y * H + camY * sc * 0.3 - H * 0.1;
            if (y < -60 || y > H + 60) continue;
            ctx.globalAlpha = day * 0.85;
            ctx.fillStyle = '#fff';
            const s = c.s * 22;
            ctx.beginPath();
            ctx.arc(x, y, s, 0, 6.29); ctx.arc(x + s * 1.1, y - s * 0.4, s * 1.2, 0, 6.29);
            ctx.arc(x + s * 2.3, y, s * 0.9, 0, 6.29); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
        // distant skyline (parallax)
        const baseY = cy + 70 * sc + camY * sc * 0.55;
        if (baseY - 150 < H) {
          const dark = mixHex('#6c86b8', '#120f30', clamp(lvl / 30, 0, 1));
          ctx.fillStyle = dark;
          for (const b of skyline) ctx.fillRect(b.x, baseY - b.h, b.w, b.h + H);
          const lit = clamp((lvl - 14) / 16, 0.15, 1);
          ctx.fillStyle = `rgba(255,214,120,${0.55 * lit})`;
          for (const b of skyline) {
            for (let yy = baseY - b.h + 6; yy < Math.min(H, baseY); yy += 9) {
              for (let xx = b.x + 4; xx < b.x + b.w - 4; xx += 7) {
                if (((xx * 13 + yy * 7 + b.seed) | 0) % 5 === 0) ctx.fillRect(xx, yy, 3, 4);
              }
            }
          }
        }
      }

      function drawBox(x, z, w, d, y0, y1, hue, alpha, windows) {
        const hw = w / 2, hd = d / 2;
        const A = P(x - hw, y1, z - hd), B = P(x + hw, y1, z - hd), Cc = P(x + hw, y1, z + hd), D = P(x - hw, y1, z + hd);
        const hgt = (y1 - y0) * sc;
        if (Math.min(A[1], B[1], D[1]) > H + 4 || Cc[1] + hgt < -4) return;
        ctx.globalAlpha = alpha;
        // right face (+x)
        ctx.fillStyle = `hsl(${hue},62%,42%)`;
        ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(Cc[0], Cc[1]); ctx.lineTo(Cc[0], Cc[1] + hgt); ctx.lineTo(B[0], B[1] + hgt); ctx.closePath(); ctx.fill();
        // left face (+z)
        ctx.fillStyle = `hsl(${hue},58%,32%)`;
        ctx.beginPath(); ctx.moveTo(D[0], D[1]); ctx.lineTo(Cc[0], Cc[1]); ctx.lineTo(Cc[0], Cc[1] + hgt); ctx.lineTo(D[0], D[1] + hgt); ctx.closePath(); ctx.fill();
        // windows
        if (windows && hgt > 10) {
          const night = clamp((camY / LAYER - 18) / 20, 0, 1);
          ctx.fillStyle = night > 0.3 ? `rgba(255,222,140,${0.35 + night * 0.5})` : 'rgba(255,255,255,0.22)';
          const wy0 = hgt * 0.3, wy1 = hgt * 0.72;
          ctx.beginPath();
          winRow(B, Cc, wy0, wy1, d);
          winRow(D, Cc, wy0, wy1, w);
          ctx.fill();
        }
        // top
        ctx.fillStyle = `hsl(${hue},75%,63%)`;
        ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(Cc[0], Cc[1]); ctx.lineTo(D[0], D[1]); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(D[0], D[1]); ctx.lineTo(Cc[0], Cc[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      function winRow(S, E, wy0, wy1, len) {
        const n = Math.floor(len / 16);
        if (n < 1) return;
        const dx = E[0] - S[0], dy = E[1] - S[1];
        for (let i = 0; i < n; i++) {
          const t0 = (i + 0.25) / n, t1 = (i + 0.75) / n;
          const x0 = S[0] + dx * t0, y0 = S[1] + dy * t0, x1 = S[0] + dx * t1, y1 = S[1] + dy * t1;
          ctx.moveTo(x0, y0 + wy0); ctx.lineTo(x1, y1 + wy0); ctx.lineTo(x1, y1 + wy1); ctx.lineTo(x0, y0 + wy1); ctx.closePath();
        }
      }

      function drawChar() {
        const t = easeOut(chr.t);
        const x = lerp(chr.fx, chr.tx, t), z = lerp(chr.fz, chr.tz, t);
        const y = lerp(chr.fy, chr.ty, chr.t) + Math.sin(Math.PI * chr.t) * 36 + Math.abs(Math.sin(time * 3)) * 2;
        const [sx, sy] = P(x, y, z);
        const [gx, gy] = P(x, chr.ty, z);
        const size = Math.max(26, 34 * sc);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.ellipse(gx, gy, size * 0.42, size * 0.16, 0, 0, 6.29); ctx.fill();
        const sq = chr.t < 1 ? 1 : 1 + Math.sin(time * 6) * 0.03;
        ctx.save();
        ctx.translate(sx, sy - size * 0.1);
        ctx.scale(1 / sq, sq);
        ctx.shadowColor = charColor; ctx.shadowBlur = 14;
        ctx.fillStyle = '#fff';
        ctx.font = `${size}px system-ui,Apple Color Emoji,Segoe UI Emoji,sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText(charEmoji, 0, 0);
        ctx.restore();
      }

      function render() {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        const sx = shake > 0.3 ? (Math.random() - 0.5) * shake : 0, sy = shake > 0.3 ? (Math.random() - 0.5) * shake : 0;
        drawSky();
        ctx.save(); ctx.translate(sx, sy);
        const behind = (d) => d[d.ax] - (blocks[blocks.length - 1] || { x: 0, z: 0 })[d.ax] < 0;
        for (const d of debris) if (behind(d)) drawBox(d.x, d.z, d.w, d.d, d.y, d.y + LAYER, d.hue, Math.max(0, d.a), true);
        // foundation
        drawBox(0, 0, BASE, BASE, -1600, 0, (HUE0 + 200) % 360, 1, false);
        const first = Math.max(0, Math.floor((camY - H / sc) / LAYER) - 2);
        const lastI = Math.min(blocks.length - 1, Math.ceil((camY + (H * 0.7) / sc) / LAYER) + 4);
        for (let i = first; i <= lastI; i++) {
          const b = blocks[i];
          drawBox(b.x, b.z, b.w, b.d, b.y, b.y + LAYER, b.hue, 1, true);
        }
        if (flash > 0.02 && blocks.length > 1) {
          const b = blocks[blocks.length - 1];
          const hw = b.w / 2, hd = b.d / 2, yy = b.y + LAYER;
          const pts = [P(b.x - hw, yy, b.z - hd), P(b.x + hw, yy, b.z - hd), P(b.x + hw, yy, b.z + hd), P(b.x - hw, yy, b.z + hd)];
          ctx.fillStyle = `rgba(255,255,255,${flash * 0.6})`;
          ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
        }
        // character vs moving slab ordering
        const top = blocks[blocks.length - 1];
        const curFront = cur && (cur[cur.axis] - top[cur.axis]) > 0;
        if (cur && !curFront) drawCur();
        if (blocks.length) drawChar();
        if (cur && curFront) drawCur();
        for (const d of debris) if (!behind(d)) drawBox(d.x, d.z, d.w, d.d, d.y, d.y + LAYER, d.hue, Math.max(0, d.a), true);
        // ripples
        for (const r of ripples) {
          if (r.delay > 0) continue;
          const k = r.t / 0.7, m = easeOut(k) * 36;
          const hw = r.w / 2 + m, hd = r.d / 2 + m;
          const pts = [P(r.x - hw, r.y, r.z - hd), P(r.x + hw, r.y, r.z - hd), P(r.x + hw, r.y, r.z + hd), P(r.x - hw, r.y, r.z + hd)];
          ctx.strokeStyle = `rgba(255,255,255,${(1 - k) * 0.9})`;
          ctx.lineWidth = 3 * (1 - k) + 1;
          ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.stroke();
        }
        // particles
        for (const p of parts) {
          const [px, py] = P(p.x, p.y, p.z);
          const a = 1 - p.t / p.life;
          ctx.fillStyle = `hsla(${p.hue},100%,80%,${a})`;
          const s = 2 + a * 3;
          ctx.fillRect(px - s / 2, py - s / 2, s, s);
        }
        // floating text
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const f of floats) {
          const [fx, fy] = P(f.x, f.y, f.z);
          const k = f.t / 1.1;
          const pop = f.t < 0.15 ? easeOut(f.t / 0.15) * 1.2 : 1.2 - Math.min(0.2, (f.t - 0.15));
          ctx.globalAlpha = 1 - k * k;
          ctx.font = `900 ${Math.round((f.big ? 26 : 18) * pop)}px system-ui,sans-serif`;
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.strokeText(f.text, fx, fy); ctx.fillStyle = f.color; ctx.fillText(f.text, fx, fy);
        }
        ctx.globalAlpha = 1;
        ctx.restore();
        drawHUD();
      }

      function drawCur() {
        const born = clamp((time - (cur.born || 0)) / 0.18, 0, 1);
        const lift = (1 - easeOut(born)) * 30;
        drawBox(cur.x, cur.z, cur.w, cur.d, cur.y + lift, cur.y + LAYER + lift, cur.hue, 0.35 + 0.65 * born, true);
        // perfect-guide shadow on the top block
        const top = blocks[blocks.length - 1];
        const off = Math.abs(cur[cur.axis] - top[cur.axis]);
        if (off < 30) {
          ctx.globalAlpha = (1 - off / 30) * 0.18;
          const hw = top.w / 2, hd = top.d / 2, yy = top.y + LAYER;
          const pts = [P(top.x - hw, yy, top.z - hd), P(top.x + hw, yy, top.z - hd), P(top.x + hw, yy, top.z + hd), P(top.x - hw, yy, top.z + hd)];
          ctx.fillStyle = '#fff';
          ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      function drawHUD() {
        if (mode === 'start') return;
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        const fs = Math.round(clamp(W / 7, 44, 72));
        ctx.font = `900 ${fs}px system-ui,sans-serif`;
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillText(String(score), W / 2 + 2, 26 + 3);
        ctx.fillStyle = '#fff'; ctx.fillText(String(score), W / 2, 26);
        if (combo > 1 && (mode === 'play' || mode === 'falling')) {
          const p = 1 + Math.sin(time * 10) * 0.04;
          ctx.save(); ctx.translate(W / 2, 30 + fs); ctx.scale(p, p);
          ctx.font = '800 16px system-ui,sans-serif';
          ctx.fillStyle = combo >= 5 ? '#7dffb2' : '#fff6a8';
          ctx.fillText(`🔥 ${combo} PERFECT STREAK`, 0, 0);
          ctx.restore();
        }
        ctx.textAlign = 'left'; ctx.font = '700 13px system-ui,sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(`BEST ${best}`, 14, 14);
        if (slowmo) ctx.fillText('🐢 SLOW-MO', 14, 32);
        if (freeSave && mode === 'play') ctx.fillText(`${perk.type === 'shield' ? '🛡️' : '💚'} SAVE READY`, 14, slowmo ? 50 : 32);
        if (mode === 'play') {
          ctx.textAlign = 'right';
          ctx.fillText('II', W - 16, 14);
        }
      }

      // ---------------------------------------------------------------- loop
      let alive = true, raf = 0, last = performance.now(), lastW = 0, lastH = 0;
      function frame(now) {
        if (!alive) return;
        raf = requestAnimationFrame(frame);
        if (root.clientWidth !== lastW || root.clientHeight !== lastH) { lastW = root.clientWidth; lastH = root.clientHeight; resize(); }
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        update(dt);
        render();
      }
      // pause hotspot in the top-right corner
      function onCorner(e) {
        if (mode !== 'play') return;
        const r = wrap.getBoundingClientRect();
        if (e.clientX - r.left > W - 50 && e.clientY - r.top < 44) { e.stopPropagation(); e.preventDefault(); pause(); }
      }
      wrap.addEventListener('pointerdown', onCorner, true);

      resize();
      resetRun(false);
      cur = null; // idle tower on title screen
      showStart();
      raf = requestAnimationFrame(frame);

      return {
        destroy() {
          alive = false;
          cancelAnimationFrame(raf);
          timers.forEach((id) => clearTimeout(id)); timers.clear();
          wrap.removeEventListener('pointerdown', onPointer);
          wrap.removeEventListener('pointerdown', onCorner, true);
          ov.removeEventListener('click', onOvClick);
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('resize', resize);
          document.removeEventListener('visibilitychange', onVis);
          if (actx) { try { actx.close(); } catch (e) { /* ignore */ } actx = null; }
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
      };
    },
  });
})();
