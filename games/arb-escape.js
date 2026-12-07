// ARB ESCAPE — neon street racer on Arbitrum. Modes: Race CPU · Race a friend (online PvP, ARB stakes) · Escape the cops.
// Crashes never end a run. Point-to-steer controls (keys = direction you want to go; touch = drag joystick).
(() => {
  'use strict';
  const ID = 'arb-escape';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const prng = seed => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ── catalogue (cost = in-game ARB credits; arb = wallet price in ARB tokens) ──
  const CARS = [
    { id: 'pulse',  name: 'Pulse GT',    rarity: 'common',    cost: 0,    arb: 0,  top: 560, acc: 620, grip: 0.86, turn: 4.2, mass: 1.0, len: 46, wid: 24, c1: '#22e4ff', c2: '#0a6c8a' },
    { id: 'bolt',   name: 'Bolt R',      rarity: 'common',    cost: 500,  arb: 5,  top: 610, acc: 690, grip: 0.87, turn: 4.4, mass: 1.0, len: 46, wid: 23, c1: '#ffe45c', c2: '#a8790a' },
    { id: 'rollup', name: 'Rollup X',    rarity: 'rare',      cost: 1400, arb: 12, top: 660, acc: 760, grip: 0.88, turn: 4.6, mass: 1.05, len: 48, wid: 24, c1: '#ff2bd6', c2: '#7a0f6a' },
    { id: 'tank',   name: 'Sequencer',   rarity: 'rare',      cost: 2400, arb: 20, top: 600, acc: 640, grip: 0.9,  turn: 4.0, mass: 1.7, len: 54, wid: 30, c1: '#b6ff3b', c2: '#3e6a0a' },
    { id: 'nova',   name: 'Nova Arb',    rarity: 'epic',      cost: 4500, arb: 35, top: 730, acc: 840, grip: 0.89, turn: 4.9, mass: 1.1, len: 48, wid: 23, c1: '#2d6bff', c2: '#0b1d6b' },
    { id: 'orbit',  name: 'Orbit Hyper', rarity: 'legendary', cost: 9000, arb: 60, top: 820, acc: 940, grip: 0.9,  turn: 5.2, mass: 1.15, len: 50, wid: 24, c1: '#ffffff', c2: '#6a6a80' }
  ];
  const WEAPONS = [
    { id: 'oil',    name: 'Oil Slick',      icon: '🛢️', cost: 0,    arb: 0,  ammo: 6, desc: 'Drop behind you. Chasers spin out.' },
    { id: 'mine',   name: 'Proximity Mine', icon: '💣', cost: 700,  arb: 6,  ammo: 5, desc: 'Blasts the first car that touches it.' },
    { id: 'rocket', name: 'Homing Rockets', icon: '🚀', cost: 1900, arb: 15, ammo: 8, desc: 'Locks onto the nearest rival or cop.' },
    { id: 'emp',    name: 'EMP Pulse',      icon: '⚡', cost: 3600, arb: 28, ammo: 3, desc: 'Stalls every car near you for 2s.' }
  ];
  const RIVALS = [
    { name: 'Vex', c1: '#ff7a1a', c2: '#7a2a00' }, { name: 'Kiro', c1: '#c18bff', c2: '#4a1f8a' }, { name: 'Nyx', c1: '#ff2b4a', c2: '#6a0010' }
  ];
  const RAR = { common: ['#c9c6dd', '#5d5a78'], rare: ['#7ff3ff', '#1585c0'], epic: ['#e2c2ff', '#7a3ee0'], legendary: ['#fff0b8', '#d18a0e'] };

  ArcadeGames.register({
    id: ID, title: 'ARB Escape', zone: 'adult',
    tagline: 'Street racing on Arbitrum. Race rivals or friends, outrun cops, upgrade with ARB.',
    icon: '🏁', color: '#2d6bff',
    create(root, api) {
      const CFG = window.ARCADIA_CONFIG || {};
      const carTypes = CFG.carTypes || {};
      const save = Object.assign({ arb: 0, cars: ['pulse'], car: 'pulse', weapons: ['oil'], weapon: 'oil', best: 0, bestRace: 0, minted: {} }, api.storage.get('garage', null) || {});
      const persist = () => api.storage.set('garage', save);
      let destroyed = false;

      // ── DOM ──
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:absolute;inset:0;background:#05040f;overflow:hidden;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;user-select:none;-webkit-user-select:none';
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
      const ui = document.createElement('div'); ui.style.cssText = 'position:absolute;inset:0;pointer-events:none';
      wrap.append(canvas, ui); root.appendChild(wrap);
      const ctx = canvas.getContext('2d');
      const style = document.createElement('style');
      style.textContent = `
        .ae-ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:12px;padding:calc(20px + env(safe-area-inset-top,0px)) 16px 24px;pointer-events:auto;overflow:auto;
          background:radial-gradient(800px 420px at 50% -5%,rgba(45,107,255,.42),transparent 62%),radial-gradient(600px 400px at 100% 100%,rgba(255,43,214,.22),transparent 60%),rgba(4,3,14,.82);backdrop-filter:blur(5px);text-align:center}
        .ae-ov.c{justify-content:center}
        .ae-sub{color:#b4bde6;font-weight:600;font-size:14px;max-width:440px;line-height:1.4}
        .ae-btn{pointer-events:auto;border:0;border-radius:14px;padding:14px 22px;font:900 16px system-ui;color:#fff;background:linear-gradient(135deg,#2d6bff,#ff2bd6);box-shadow:0 8px 28px rgba(45,107,255,.45);cursor:pointer;min-width:220px;display:inline-flex;align-items:center;justify-content:center;gap:8px}
        .ae-btn.g{background:rgba(255,255,255,.09);box-shadow:none;border:1px solid rgba(255,255,255,.2)}
        .ae-btn.gold{background:linear-gradient(135deg,#ffe07a,#ffb800);color:#2a1a00;box-shadow:0 8px 28px rgba(255,184,0,.35)}
        .ae-btn.sm{min-width:0;padding:9px 12px;font-size:13px;border-radius:11px}
        .ae-btn:active{transform:scale(.96)} .ae-btn[disabled]{opacity:.45;pointer-events:none}
        .ae-col{display:flex;flex-direction:column;gap:9px;align-items:center}
        .ae-row{display:flex;gap:9px;flex-wrap:wrap;justify-content:center}
        .ae-arb{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;background:rgba(45,107,255,.18);border:1px solid rgba(45,107,255,.5);font-weight:900;font-size:14px}
        .ae-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:11px;width:min(760px,100%)}
        .ae-h{font-weight:900;font-size:18px;margin:8px 0 0;align-self:center;letter-spacing:.02em}
        .ae-logo{width:min(440px,92%);height:auto;filter:drop-shadow(0 6px 30px rgba(45,107,255,.55))}
        /* holo foil card (Pokemon-style: color-dodge gradient + sparkle, tilt follows pointer) */
        .ae-holo{--mx:50%;--my:50%;--rx:0deg;--ry:0deg;--c1:#5fe3ff;--c2:#ff7ad9;position:relative;border-radius:18px;padding:2px;isolation:isolate;transform:perspective(700px) rotateX(var(--rx)) rotateY(var(--ry));transition:transform .5s cubic-bezier(.2,.9,.3,1);
          background:linear-gradient(160deg,var(--f1,#d8d4ee),var(--f2,#5d5a78) 55%,rgba(255,255,255,.08));box-shadow:0 22px 40px -18px rgba(0,0,0,.8);cursor:pointer;overflow:hidden}
        .ae-holo.act{transition:transform .06s linear}
        .ae-holo .in{position:relative;border-radius:16px;background:radial-gradient(120% 90% at 50% 0%,#1d1950,#0b0920 70%);padding:10px 10px 12px;overflow:hidden}
        .ae-holo .foil,.ae-holo .glare,.ae-holo .spark{position:absolute;inset:0;pointer-events:none;border-radius:inherit}
        .ae-holo .foil{background:repeating-linear-gradient(115deg,transparent 0%,var(--c1) 14%,var(--c2) 22%,transparent 34%,var(--c1) 48%,transparent 62%);background-size:300% 300%;background-position:var(--mx) var(--my);mix-blend-mode:color-dodge;opacity:.28;filter:brightness(.8) contrast(1.4)}
        .ae-holo:not(.act) .foil{animation:aeFoil 7s ease-in-out infinite}
        .ae-holo .glare{background:radial-gradient(farthest-corner circle at var(--mx) var(--my),rgba(255,255,255,.55),rgba(255,255,255,.1) 25%,rgba(0,0,0,.3) 90%);mix-blend-mode:overlay;opacity:.0;transition:opacity .3s}
        .ae-holo.act .glare{opacity:.8}
        .ae-holo .spark{background-image:radial-gradient(circle,#fff 0 1px,transparent 1.6px),radial-gradient(circle,#fff 0 1.4px,transparent 2px);background-size:38px 38px,61px 61px;background-position:0 0,17px 29px;mix-blend-mode:color-dodge;opacity:.35;
          -webkit-mask-image:radial-gradient(circle at var(--mx) var(--my),#000 10%,rgba(0,0,0,.2) 60%);mask-image:radial-gradient(circle at var(--mx) var(--my),#000 10%,rgba(0,0,0,.2) 60%)}
        .ae-holo.common .foil,.ae-holo.common .spark{display:none}
        .ae-holo.rare{--c1:#2fd8ff;--c2:#b6fbff} .ae-holo.epic{--c1:#c06bff;--c2:#ff7ad9} .ae-holo.legendary{--c1:#ffd25e;--c2:#fff6d0}
        .ae-holo.sel{box-shadow:0 0 0 2px #22e4ff,0 22px 40px -18px rgba(34,228,255,.6)}
        @keyframes aeFoil{0%,100%{background-position:0% 0%}50%{background-position:100% 100%}}
        .ae-holo canvas{display:block;width:100%;height:auto;position:relative}
        .ae-holo b{display:block;font-size:15px;margin-top:4px;position:relative}
        .ae-holo small{display:block;color:#b4bde6;font-size:11px;font-weight:600;margin-top:3px;position:relative}
        .ae-holo .tag{position:absolute;top:8px;right:8px;z-index:2;font-size:10px;font-weight:900;padding:3px 8px;border-radius:999px;background:rgba(0,0,0,.55)}
        .ae-holo .rar{position:absolute;top:8px;left:8px;z-index:2;font-size:9.5px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;padding:3px 7px;border-radius:999px;background:rgba(0,0,0,.45)}
        .ae-holo .acts{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:8px;position:relative;z-index:2}
        .ae-bars{display:grid;gap:3px;margin-top:6px;position:relative}
        .ae-bars span{display:block;height:4px;border-radius:9px;background:rgba(255,255,255,.08);overflow:hidden}
        .ae-bars i{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#22e4ff,#ff2bd6)}
        .ae-hero{width:min(320px,82vw)}
        .ae-btnc{position:absolute;pointer-events:auto;width:78px;height:78px;border-radius:50%;display:grid;place-items:center;font:900 12px system-ui;color:#fff;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.28);backdrop-filter:blur(4px);touch-action:none}
        .ae-btnc.on{background:rgba(34,228,255,.35);border-color:#22e4ff}
        .ae-tabs{display:flex;gap:6px;background:rgba(255,255,255,.06);padding:4px;border-radius:12px}
        .ae-tabs button{border:0;background:none;color:#b4bde6;font:800 13px system-ui;padding:8px 12px;border-radius:9px;cursor:pointer;pointer-events:auto}
        .ae-tabs button.on{background:rgba(255,255,255,.14);color:#fff}
      `;
      wrap.appendChild(style);

      let W = 0, H = 0, DPR = 1;
      function resize() { W = root.clientWidth || 390; H = root.clientHeight || 700; DPR = Math.min(window.devicePixelRatio || 1, W < 700 ? 1.5 : 2); canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); }
      resize();
      const touchUI = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

      // ── audio ──
      let AC = null, engine = null;
      function audio() {
        if (AC) return AC;
        try {
          AC = new (window.AudioContext || window.webkitAudioContext)();
          const o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter();
          o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 650; g.gain.value = 0;
          o.connect(f); f.connect(g); g.connect(AC.destination); o.start(); engine = { o, g };
        } catch { AC = null; }
        return AC;
      }
      function noise(len, vol) {
        if (!AC) return;
        const n = Math.floor(AC.sampleRate * len), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
        const s = AC.createBufferSource(), g = AC.createGain(); g.gain.value = vol; s.buffer = b; s.connect(g); g.connect(AC.destination); s.start();
      }
      function beep(f, d = 0.15, v = 0.15) { if (!AC) return; const o = AC.createOscillator(), g = AC.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(v, AC.currentTime); g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + d); o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + d); }

      // ── city ──
      const B = 380, R = 124;
      const cellCache = new Map();
      function cell(cx, cy) {
        const k = cx + ',' + cy; let c = cellCache.get(k); if (c) return c;
        if (cellCache.size > 700) cellCache.clear();
        const x0 = cx * B + R / 2, y0 = cy * B + R / 2, s = B - R, r = hash(cx, cy), list = [];
        const park = r < 0.12;
        if (!park) {
          const split = r < 0.45 ? 1 : r < 0.8 ? 2 : 4, pad = 10;
          const pals = [['#2a2350', '#3b3270', '#ff2bd6'], ['#152a45', '#20406a', '#22e4ff'], ['#3a1d3a', '#562a55', '#ffb23d'], ['#1c2b2a', '#28403e', '#b6ff3b'], ['#28243a', '#3a3456', '#8b5cff']];
          const add = (x, y, w, h, i) => { const pr = hash(cx * 7 + i, cy * 13 - i, 3), p = pals[(pr * pals.length) | 0]; list.push({ x, y, w, h, z: 0.2 + hash(cx + i, cy - i, 5) * 0.35, wall: p[0], roof: p[1], neon: p[2], seed: pr }); };
          if (split === 1) add(x0 + pad, y0 + pad, s - pad * 2, s - pad * 2, 0);
          else if (split === 2) { const h2 = (s - pad * 3) / 2; add(x0 + pad, y0 + pad, s - pad * 2, h2, 0); add(x0 + pad, y0 + pad * 2 + h2, s - pad * 2, h2, 1); }
          else { const q = (s - pad * 3) / 2; for (let i = 0; i < 4; i++) add(x0 + pad + (i % 2) * (q + pad), y0 + pad + (i >> 1) * (q + pad), q, q, i); }
        }
        c = { x0, y0, s, park, b: list, trees: park ? Array.from({ length: 7 }, (_, i) => ({ x: x0 + 30 + hash(cx, cy, i + 9) * (s - 60), y: y0 + 30 + hash(cy, cx, i + 19) * (s - 60), r: 14 + hash(cx, i, cy) * 10 })) : [] };
        cellCache.set(k, c); return c;
      }
      function solidsNear(x, y) { const cx = Math.floor(x / B), cy = Math.floor(y / B), out = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of cell(cx + i, cy + j).b) out.push(b); return out; }
      function blockedAt(x, y, m = 8) { for (const b of solidsNear(x, y)) if (x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m) return true; return false; }
      // soft wall contact: slide along, small bounce. Returns impact speed (never fatal).
      function pushOut(o, rad) {
        let hit = 0;
        for (const b of solidsNear(o.x, o.y)) {
          const nx = clamp(o.x, b.x, b.x + b.w), ny = clamp(o.y, b.y, b.y + b.h), dx = o.x - nx, dy = o.y - ny, d2 = dx * dx + dy * dy;
          if (d2 < rad * rad) {
            const d = Math.sqrt(d2) || 0.001, ux = dx / d || 0, uy = dy / d || 1;
            o.x = nx + ux * rad; o.y = ny + uy * rad;
            const vn = o.vx * ux + o.vy * uy;
            if (vn < 0) { o.vx -= vn * ux * 1.25; o.vy -= vn * uy * 1.25; o.vx *= 0.9; o.vy *= 0.9; hit = Math.max(hit, -vn); }
          }
        }
        return hit;
      }

      // ── state ──
      let screen = 'menu', mode = 'race', raf = 0, last = 0, time = 0;
      let P, cars, cops, pick, fx, skids, shots, drops, cam = { x: 0, y: 0, zoom: 1 }, shake = 0, run, track;
      const keys = {}, popups = [];
      const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, on: false };
      const btn = { nitro: false, fire: false };
      const carSpec = id => CARS.find(c => c.id === id) || CARS[0];
      const weaponSpec = id => WEAPONS.find(w => w.id === id) || WEAPONS[0];
      const perk = (api.character && api.character.perk) || { type: 'none' };
      const myName = () => (api.character && api.character.name) || 'You';

      // ── track: checkpoint chain through intersections, seeded so online players share it ──
      function makeTrack(seed, n = 8) {
        const rnd = prng(seed), pts = [], seen = new Set(['0,0']);
        let ix = 0, iy = 0, dir = 0;
        const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
        for (let i = 0; i < n; i++) {
          let tries = 0, nx, ny;
          do {
            const turn = rnd() < 0.55 ? 0 : rnd() < 0.5 ? 1 : 3;
            const d = (dir + turn) % 4, len = 2 + Math.floor(rnd() * 3);
            nx = ix + D[d][0] * len; ny = iy + D[d][1] * len;
            if (!seen.has(nx + ',' + ny)) { dir = d; break; }
          } while (++tries < 20);
          ix = nx; iy = ny; seen.add(ix + ',' + iy); pts.push({ ix, iy, x: ix * B, y: iy * B });
        }
        return { pts, startDir: Math.atan2(D[0][1], D[0][0]) };
      }

      function newCar(spec, x, y, a, extra = {}) {
        return Object.assign({ x, y, a, vx: 0, vy: 0, spec, nitro: 1, cp: 0, done: false, time: 0, stall: 0, spin: 0, smoke: 0 }, extra);
      }
      function newRun(m, seed) {
        mode = m;
        const spec = carSpec(save.car), wpn = weaponSpec(save.weapon);
        cars = []; cops = []; pick = []; fx = []; skids = []; shots = []; drops = []; popups.length = 0;
        track = m === 'escape' ? null : makeTrack(seed >>> 0);
        const a0 = 0;
        P = newCar(spec, 0, m === 'escape' ? 0 : 22, a0, { me: true, name: myName(), wpn, ammo: wpn.ammo, fireCd: 0, bust: 0, shield: perk.type === 'shield' ? 1 : 0, inv: 0, drift: 0, aim: a0 });
        if (m === 'race') RIVALS.forEach((r, i) => cars.push(newCar(Object.assign({}, CARS[Math.min(CARS.length - 1, 1 + i)], { c1: r.c1, c2: r.c2 }), -70 - i * 60, i % 2 ? 22 : -22, a0, { ai: true, name: r.name, wp: null, skill: 0.9 + i * 0.03 })));
        if (m === 'online') cars.push(newCar(carSpec('pulse'), -70, -22, a0, { remote: true, name: 'Rival', tx: -70, ty: -22, ta: 0, seen: false }));
        run = { t: 0, arb: 0, wrecks: 0, score: 0, wanted: 1, spawnT: 3, pickT: 0, combo: 0, comboT: 0, go: m === 'escape' ? -2 : 3.2, place: 0, results: null };
        for (let i = 0; i < (m === 'escape' ? 26 : 18); i++) spawnPickup(true);
        cam.x = P.x; cam.y = P.y;
      }

      // ── spawning ──
      function roadPointNear(x, y, minD, maxD) {
        for (let t = 0; t < 30; t++) {
          const a = Math.random() * TAU, d = lerp(minD, maxD, Math.random());
          let px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
          if (Math.random() < 0.5) px = Math.round(px / B) * B + (Math.random() - 0.5) * R * 0.6; else py = Math.round(py / B) * B + (Math.random() - 0.5) * R * 0.6;
          if (!blockedAt(px, py)) return [px, py];
        }
        return [Math.round(x / B) * B + B * 2, Math.round(y / B) * B];
      }
      function spawnCop() {
        const [x, y] = roadPointNear(P.x, P.y, Math.max(W, H) * 0.7, Math.max(W, H) * 1.1);
        const heavy = run.wanted >= 4 && Math.random() < 0.3;
        cops.push(newCar({ len: heavy ? 56 : 46, wid: heavy ? 30 : 24, mass: heavy ? 2 : 1.1 }, x, y, Math.atan2(P.y - y, P.x - x), { cop: true, heavy, top: (heavy ? 0.8 : 0.92) * P.spec.top * (0.86 + run.wanted * 0.04), stuck: 0, hp: heavy ? 3 : 2 }));
      }
      function spawnPickup(initial) {
        const [x, y] = roadPointNear(P.x, P.y, initial ? 150 : W * 0.7, initial ? 1400 : 1500);
        const r = Math.random();
        pick.push({ x, y, kind: r < 0.74 ? 'arb' : r < 0.9 ? 'nitro' : 'ammo', t: Math.random() * 10 });
      }

      // ── fx ──
      function burst(x, y, n, colors, sp = 260, life = 0.7, size = 4) {
        for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = sp * (0.3 + Math.random()); fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.5 + Math.random() * 0.8), max: life, c: colors[(Math.random() * colors.length) | 0], s: size * (0.5 + Math.random()) }); }
        if (fx.length > 700) fx.splice(0, fx.length - 700);
      }
      function boom(x, y, big) {
        burst(x, y, big ? 50 : 26, ['#ffe45c', '#ff7a1a', '#ff2b4a', '#ffffff'], big ? 400 : 280, 0.8, big ? 6 : 4);
        fx.push({ ring: true, x, y, r: 10, life: 0.4, max: 0.4 }); shake = Math.max(shake, big ? 12 : 7); noise(big ? 0.5 : 0.25, big ? 0.45 : 0.25); api.haptic && api.haptic(big ? 50 : 25);
      }
      const popup = (text, x, y, c) => popups.push({ text, x, y, c, life: 1.1 });

      // ── input ──
      function onKey(e, down) {
        const k = e.key.toLowerCase(); keys[k] = down;
        if (down && screen === 'play' && (k === 'escape' || k === 'p') && mode !== 'online') pauseGame();
        else if (down && screen === 'paused' && (k === 'escape' || k === 'p')) resumeGame();
        if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k) && screen === 'play') e.preventDefault();
      }
      const kd = e => onKey(e, true), ku = e => onKey(e, false);
      window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
      const ptrPos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      const pd = e => {
        if (screen !== 'play') return; e.preventDefault(); audio();
        const [x, y] = ptrPos(e);
        if (joy.id === null && x < W * 0.62) { joy.id = e.pointerId; joy.ox = joy.x = x; joy.oy = joy.y = y; joy.on = false; try { canvas.setPointerCapture(e.pointerId); } catch { } }
      };
      const pm = e => { if (e.pointerId !== joy.id) return; const [x, y] = ptrPos(e); joy.x = x; joy.y = y; if (Math.hypot(x - joy.ox, y - joy.oy) > 14) joy.on = true; };
      const pu = e => { if (e.pointerId === joy.id) { joy.id = null; joy.on = false; } };
      canvas.addEventListener('pointerdown', pd); canvas.addEventListener('pointermove', pm);
      canvas.addEventListener('pointerup', pu); canvas.addEventListener('pointercancel', pu);
      const onVis = () => { if (document.hidden && screen === 'play' && mode !== 'online') pauseGame(); };
      document.addEventListener('visibilitychange', onVis);
      const onResize = () => resize(); window.addEventListener('resize', onResize);
      // desired heading from input (null = keep going)
      function inputAim() {
        const ix = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0);
        const iy = (keys.arrowdown || keys.s ? 1 : 0) - (keys.arrowup || keys.w ? 1 : 0);
        if (ix || iy) return Math.atan2(iy, ix);
        if (joy.on) return Math.atan2(joy.y - joy.oy, joy.x - joy.ox);
        return null;
      }

      // ── HUD buttons (touch) ──
      let hud = null;
      function buildHUD() {
        if (hud) hud.remove();
        hud = document.createElement('div'); hud.style.cssText = 'position:absolute;inset:0;pointer-events:none';
        const mk = (label, css, key) => {
          const b = document.createElement('div'); b.className = 'ae-btnc'; b.style.cssText = css; b.innerHTML = label;
          const on = e => { e.preventDefault(); e.stopPropagation(); audio(); btn[key] = true; b.classList.add('on'); };
          const off = e => { e.preventDefault(); btn[key] = false; b.classList.remove('on'); };
          b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
          hud.appendChild(b);
        };
        if (touchUI) {
          mk('NITRO', 'right:104px;bottom:calc(22px + env(safe-area-inset-bottom,0px))', 'nitro');
          mk(`<span style="font-size:26px">${P.wpn.icon}</span>`, 'right:16px;bottom:calc(22px + env(safe-area-inset-bottom,0px))', 'fire');
        }
        if (mode !== 'online') {
          const p = document.createElement('div'); p.className = 'ae-btnc';
          p.style.cssText = 'top:calc(10px + env(safe-area-inset-top,0px));right:10px;width:44px;height:44px;font-size:15px';
          p.textContent = '❚❚'; p.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pauseGame(); }); hud.appendChild(p);
        }
        ui.appendChild(hud);
      }

      // ── art: logo + car render + holo card ──
      const LOGO = `<svg class="ae-logo" viewBox="0 0 460 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ARB Escape">
        <defs>
          <linearGradient id="aeChrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#bfe3ff"/><stop offset=".5" stop-color="#3a6bd6"/><stop offset=".75" stop-color="#9cd2ff"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
          <linearGradient id="aeNeon" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22e4ff"/><stop offset=".5" stop-color="#2d6bff"/><stop offset="1" stop-color="#ff2bd6"/></linearGradient>
          <pattern id="aeChk" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#fff"/><rect width="8" height="8" fill="#0b0920"/><rect x="8" y="8" width="8" height="8" fill="#0b0920"/></pattern>
          <filter id="aeGlow" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <g opacity=".85">${Array.from({ length: 7 }, (_, i) => `<rect x="${8 + i * 9}" y="${44 + i * 11}" width="${70 - i * 8}" height="4" rx="2" fill="url(#aeNeon)"/>`).join('')}</g>
        <g transform="skewX(-14) translate(40 0)">
          <text x="70" y="96" font-family="Impact,'Arial Black',system-ui,sans-serif" font-weight="900" font-size="96" letter-spacing="2" fill="url(#aeChrome)" stroke="#0b0920" stroke-width="6" paint-order="stroke">ARB</text>
          <text x="70" y="96" font-family="Impact,'Arial Black',system-ui,sans-serif" font-weight="900" font-size="96" letter-spacing="2" fill="none" stroke="url(#aeNeon)" stroke-width="1.6" filter="url(#aeGlow)">ARB</text>
          <rect x="70" y="106" width="300" height="10" fill="url(#aeChk)" opacity=".95"/>
          <text x="72" y="158" font-family="Impact,'Arial Black',system-ui,sans-serif" font-weight="900" font-size="44" letter-spacing="10" fill="url(#aeNeon)" filter="url(#aeGlow)">ESCAPE</text>
        </g>
        <g transform="translate(392 52)"><polygon points="0,-30 26,-15 26,15 0,30 -26,15 -26,-15" fill="#12224a" stroke="#2d9cff" stroke-width="3"/><path d="M2 -16l12 30h-6l-8 -20 -8 20h-6l12 -30z" fill="#fff"/></g>
      </svg>`;
      function drawCarBody(c, spec, cop, t, heavy, braking) {
        const L = spec.len, Wd = spec.wid;
        c.save();
        c.fillStyle = 'rgba(0,0,0,.45)'; rrect(c, -L / 2 + 3, -Wd / 2 + 4, L, Wd, 8); c.fill();
        c.fillStyle = '#0b0b12'; for (const sx of [-0.3, 0.3]) for (const sy of [-1, 1]) { rrect(c, sx * L - 6, sy * Wd / 2 - 4, 12, 8, 3); c.fill(); }   // wheels
        const g = c.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
        if (cop) { g.addColorStop(0, heavy ? '#2a2f3a' : '#f4f4f8'); g.addColorStop(0.5, heavy ? '#11141a' : '#c9cbd6'); g.addColorStop(1, heavy ? '#2a2f3a' : '#f4f4f8'); }
        else { g.addColorStop(0, spec.c1); g.addColorStop(0.5, spec.c2); g.addColorStop(1, spec.c1); }
        c.fillStyle = g; rrect(c, -L / 2, -Wd / 2, L, Wd, 9); c.fill();
        c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 1; c.stroke();
        c.fillStyle = 'rgba(255,255,255,.35)'; rrect(c, -L * 0.42, -Wd / 2 + 2, L * 0.84, 3, 1.5); c.fill();                 // body highlight
        if (cop && !heavy) { c.fillStyle = '#11141a'; c.fillRect(-L * 0.08, -Wd / 2, L * 0.34, Wd); }
        c.fillStyle = 'rgba(10,14,30,.92)'; rrect(c, -L * 0.2, -Wd * 0.36, L * 0.44, Wd * 0.72, 6); c.fill();
        const gl = c.createLinearGradient(-L * 0.1, 0, L * 0.24, 0); gl.addColorStop(0, 'rgba(120,180,255,.15)'); gl.addColorStop(1, 'rgba(190,230,255,.6)');
        c.fillStyle = gl; rrect(c, L * 0.1, -Wd * 0.32, L * 0.13, Wd * 0.64, 3); c.fill();
        c.fillStyle = 'rgba(170,220,255,.3)'; rrect(c, -L * 0.18, -Wd * 0.3, L * 0.07, Wd * 0.6, 2); c.fill();
        if (!cop) { c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(-L / 2 + 2, -2, L * 0.28, 4); c.fillRect(L * 0.27, -2, L * 0.21, 4); c.fillStyle = spec.c2; rrect(c, -L / 2 - 4, -Wd * 0.48, 6, Wd * 0.96, 2); c.fill(); }
        c.fillStyle = '#fffbe0'; c.fillRect(L / 2 - 3, -Wd * 0.42, 3, Wd * 0.22); c.fillRect(L / 2 - 3, Wd * 0.2, 3, Wd * 0.22);
        c.fillStyle = braking ? '#ff6680' : '#ff2b4a'; c.fillRect(-L / 2, -Wd * 0.42, 2.5, Wd * 0.2); c.fillRect(-L / 2, Wd * 0.22, 2.5, Wd * 0.2);
        if (cop) { const on = Math.floor(t * 8) % 2; c.fillStyle = on ? '#ff2b4a' : '#2b6bff'; c.fillRect(-L * 0.04, -Wd * 0.34, 5, Wd * 0.32); c.fillStyle = on ? '#2b6bff' : '#ff2b4a'; c.fillRect(-L * 0.04, Wd * 0.02, 5, Wd * 0.32); }
        c.restore();
      }
      function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
      function renderCarCanvas(cv, spec, big) {
        const w = cv.width = big ? 560 : 320, h = cv.height = big ? 300 : 170, c = cv.getContext('2d');
        const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#120f36'); bg.addColorStop(1, '#05040f'); c.fillStyle = bg; c.fillRect(0, 0, w, h);
        c.save(); c.translate(w / 2, h * 0.62); c.scale(1, 0.42);                                                 // neon road disc
        const rg = c.createRadialGradient(0, 0, 10, 0, 0, w * 0.45); rg.addColorStop(0, spec.c1 + '55'); rg.addColorStop(1, 'transparent');
        c.fillStyle = rg; c.beginPath(); c.arc(0, 0, w * 0.45, 0, TAU); c.fill();
        c.strokeStyle = spec.c1 + 'aa'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, w * 0.3, 0, TAU); c.stroke(); c.restore();
        c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1;
        for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(w / 2, h * 0.38); c.lineTo(i / 8 * w * 1.6 - w * 0.3, h); c.stroke(); }
        c.save(); c.translate(w / 2, h * 0.56); c.rotate(-0.32); const k = (big ? 5.2 : 3.1); c.scale(k, k); drawCarBody(c, spec, false, 0); c.restore();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(255,255,255,${0.04 + i * 0.01})`; c.fillRect(0, h * (0.2 + i * 0.1), w * (0.2 + Math.random() * 0.2), 2); }
        c.globalCompositeOperation = 'source-over';
      }
      function holoCard(spec, opts = {}) {
        const el = document.createElement('div');
        el.className = `ae-holo ${spec.rarity || 'common'} ${opts.sel ? 'sel' : ''} ${opts.cls || ''}`;
        const f = RAR[spec.rarity || 'common']; el.style.setProperty('--f1', f[0]); el.style.setProperty('--f2', f[1]);
        el.innerHTML = `<div class="in">${opts.rar !== false ? `<span class="rar" style="color:${f[0]}">${spec.rarity}</span>` : ''}${opts.tag ? `<span class="tag">${opts.tag}</span>` : ''}<canvas></canvas>${opts.body || ''}<div class="foil"></div><div class="spark"></div><div class="glare"></div></div>`;
        renderCarCanvas(el.querySelector('canvas'), spec, opts.big);
        const move = e => { const r = el.getBoundingClientRect(), px = clamp((e.clientX - r.left) / r.width, 0, 1), py = clamp((e.clientY - r.top) / r.height, 0, 1);
          el.style.setProperty('--mx', px * 100 + '%'); el.style.setProperty('--my', py * 100 + '%'); el.style.setProperty('--rx', ((0.5 - py) * 18) + 'deg'); el.style.setProperty('--ry', ((px - 0.5) * 22) + 'deg'); el.classList.add('act'); };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerleave', () => { el.classList.remove('act'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
        return el;
      }
      const arbIcon = '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 1.8l8.8 5.1v10.2L12 22.2l-8.8-5.1V6.9z" fill="#1c2c4f" stroke="#2d9cff" stroke-width="1.6"/><path d="M12.6 6.5l4.6 10.4h-2.2L12 10.2 9 16.9H6.8l4.6-10.4z" fill="#fff"/></svg>';
      const arbBadge = (n, label = '') => `<span class="ae-arb">${arbIcon}${Math.floor(n).toLocaleString()}${label}</span>`;

      // ── screens ──
      function overlay(html, center) { clearOverlay(); const o = document.createElement('div'); o.className = 'ae-ov' + (center ? ' c' : ''); o.innerHTML = html; ui.appendChild(o); return o; }
      function clearOverlay() { ui.querySelectorAll('.ae-ov').forEach(n => n.remove()); }
      const onlineOK = () => !!(window.ArcadiaNet && !api.isKids);
      function menu() {
        screen = 'menu'; if (hud) { hud.remove(); hud = null; }
        netClose();
        const spec = carSpec(save.car);
        const o = overlay(`${LOGO}<div class="ae-hero" id="aeHero"></div>
          <div class="ae-row">${arbBadge(save.arb, ' earned')}<span class="ae-arb">🏆 ${Math.floor(save.best).toLocaleString()}</span></div>
          <div class="ae-col">
            <button class="ae-btn" data-a="race">🏁 Race CPU rivals</button>
            ${onlineOK() ? '<button class="ae-btn gold" data-a="online">🌐 Race a friend (PvP)</button>' : ''}
            <button class="ae-btn g" data-a="escape">🚓 Escape the cops</button>
            <div class="ae-row"><button class="ae-btn g sm" data-a="garage">🔧 Garage & NFTs</button><button class="ae-btn g sm" data-a="exit">Exit</button></div>
          </div>
          <div class="ae-sub" style="font-size:12px">${touchUI ? 'Drag on the left of the screen in the direction you want to drive. NITRO and weapon buttons on the right.' : 'Press the direction you want to go (arrows or WASD), the car steers itself. Space = nitro · F = weapon · P = pause'}<br>Crashes never end your run.</div>`);
        o.querySelector('#aeHero').appendChild(holoCard(spec, { big: true, body: `<b>${spec.name}</b><small>Your ride · tap the Garage to upgrade</small>` }));
        o.querySelector('[data-a=race]').onclick = () => { api.sfx('click'); start('race', (Math.random() * 1e9) | 0); };
        o.querySelector('[data-a=escape]').onclick = () => { api.sfx('click'); start('escape', 0); };
        const on = o.querySelector('[data-a=online]'); if (on) on.onclick = () => { api.sfx('click'); goOnline(); };
        o.querySelector('[data-a=garage]').onclick = () => { api.sfx('click'); garage('cars'); };
        o.querySelector('[data-a=exit]').onclick = () => api.exit();
      }

      // ── garage: buy with ARB (wallet, on-chain) or earned ARB credits; mint owned cars as NFTs ──
      const W8 = () => window.ArcadiaWager || null;
      async function buy(item, kind) {
        const list = kind === 'car' ? save.cars : save.weapons;
        if (list.includes(item.id)) return;
        const w = W8();
        if (w && w.payLive && w.payLive() && item.arb > 0) {
          try {
            const r = await w.pay(item.arb, `${item.name} (ARB Escape)`);
            if (r && r.live) { list.push(item.id); unlocked(item, kind, `Paid ${item.arb} ARB on Arbitrum`); return; }
          } catch (e) { api.sfx('error'); api.toast((e && e.message) || 'Payment cancelled'); return; }
        }
        if (save.arb >= item.cost) { save.arb -= item.cost; list.push(item.id); unlocked(item, kind, `Spent ${item.cost.toLocaleString()} earned ARB`); }
        else { api.sfx('error'); api.toast(`Need ${Math.ceil(item.cost - save.arb).toLocaleString()} more earned ARB${w && w.payLive && w.payLive() ? '' : ' (connect a wallet to pay with ARB)'}`); }
      }
      function unlocked(item, kind, how) {
        if (kind === 'car') save.car = item.id; else save.weapon = item.id;
        persist(); api.sfx('win'); api.toast(`${item.name} unlocked · ${how}`); garage(kind === 'car' ? 'cars' : 'weapons');
      }
      async function mint(spec) {
        const w = W8(), typeId = carTypes[spec.id];
        try {
          const r = w && w.mintNft && typeId ? await w.mintNft(typeId, `Mint ${spec.name} NFT`) : null;
          if (r && r.live) { save.minted[spec.id] = r.hash; persist(); api.sfx('win'); api.toast(`${spec.name} minted as an NFT`); }
          else { save.minted[spec.id] = 'demo'; persist(); api.sfx('win'); api.toast(`${spec.name} minted (demo: car NFT types not deployed yet)`); }
          garage('cars');
        } catch (e) { api.sfx('error'); api.toast((e && e.message) || 'Mint cancelled'); }
      }
      function garage(tab) {
        screen = 'garage';
        const w = W8(), live = !!(w && w.payLive && w.payLive());
        const o = overlay(`<div class="ae-h" style="font-size:26px">GARAGE</div>
          <div class="ae-row">${arbBadge(save.arb, ' earned')}<span class="ae-arb" id="aeWal">${live ? 'Wallet: …' : 'Wallet not connected'}</span></div>
          <div class="ae-tabs"><button data-t="cars" class="${tab === 'cars' ? 'on' : ''}">Cars</button><button data-t="weapons" class="${tab === 'weapons' ? 'on' : ''}">Artillery</button></div>
          <div class="ae-grid" id="aeG"></div>
          <div class="ae-sub" style="font-size:12px">${live ? 'Locked items are paid in ARB from your wallet on Arbitrum (test ARB is minted for you on Sepolia). Without enough wallet ARB you can still use ARB earned by driving.' : 'Connect a wallet in your Profile to pay in ARB on Arbitrum. Until then, items are bought with ARB earned by driving.'} Owned cars can be minted as NFTs you can trade or gift.</div>
          <div class="ae-row"><button class="ae-btn" data-a="race">🏁 Race</button><button class="ae-btn g" data-a="back">Back</button></div>`);
        if (live && w.walletBalance) w.walletBalance().then(b => { const el = o.querySelector('#aeWal'); if (el && b != null) el.innerHTML = `${arbIcon}${b.toFixed(2)} ARB in wallet`; });
        o.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { api.sfx('click'); garage(b.dataset.t); });
        const g = o.querySelector('#aeG');
        const bar = (v, m) => `<span><i style="width:${Math.round(clamp(v / m, 0.08, 1) * 100)}%"></i></span>`;
        if (tab === 'cars') CARS.forEach(spec => {
          const own = save.cars.includes(spec.id), sel = save.car === spec.id, minted = save.minted[spec.id];
          const card = holoCard(spec, { sel, tag: sel ? 'DRIVING' : own ? (minted ? 'NFT ✓' : 'OWNED') : null,
            body: `<b>${spec.name}</b><div class="ae-bars">${bar(spec.top, 820)}${bar(spec.turn, 5.2)}${bar(spec.mass, 1.7)}</div><small>Speed · Handling · Weight</small><div class="acts"></div>` });
          const acts = card.querySelector('.acts');
          const add = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'ae-btn sm ' + cls; b.innerHTML = label; b.onclick = e => { e.stopPropagation(); api.sfx('click'); fn(); }; acts.appendChild(b); };
          if (own) { if (!sel) add('Drive', '', () => { save.car = spec.id; persist(); garage('cars'); }); if (!minted) add('Mint NFT', 'gold', () => mint(spec)); }
          else add(live ? `${spec.arb} ARB` : `${spec.cost.toLocaleString()} earned`, live ? 'gold' : '', () => buy(spec, 'car'));
          g.appendChild(card);
        });
        else WEAPONS.forEach(wp => {
          const own = save.weapons.includes(wp.id), sel = save.weapon === wp.id;
          const d = document.createElement('div'); d.className = 'ae-holo rare' + (sel ? ' sel' : '');
          d.innerHTML = `<div class="in">${sel ? '<span class="tag">EQUIPPED</span>' : own ? '<span class="tag">OWNED</span>' : ''}<div style="font-size:46px;margin:14px 0 6px;position:relative">${wp.icon}</div><b>${wp.name}</b><small>${wp.desc} ${wp.ammo} per run.</small><div class="acts"></div><div class="foil"></div><div class="glare"></div></div>`;
          const acts = d.querySelector('.acts');
          const b = document.createElement('button'); b.className = 'ae-btn sm ' + (own ? '' : live ? 'gold' : '');
          b.innerHTML = own ? (sel ? 'Equipped' : 'Equip') : live ? `${wp.arb} ARB` : `${wp.cost.toLocaleString()} earned`;
          if (sel) b.disabled = true;
          b.onclick = e => { e.stopPropagation(); api.sfx('click'); if (own) { save.weapon = wp.id; persist(); garage('weapons'); } else buy(wp, 'weapon'); };
          acts.appendChild(b); g.appendChild(d);
        });
        o.querySelector('[data-a=race]').onclick = () => { api.sfx('click'); start('race', (Math.random() * 1e9) | 0); };
        o.querySelector('[data-a=back]').onclick = () => { api.sfx('click'); menu(); };
      }

      function start(m, seed) {
        audio(); newRun(m, seed); clearOverlay(); buildHUD();
        screen = 'play'; last = performance.now();
        if (m === 'escape') popup('ESCAPE!', P.x, P.y - 60, '#22e4ff');
      }
      function pauseGame() {
        if (screen !== 'play') return; screen = 'paused'; joy.id = null; joy.on = false; if (engine) engine.g.gain.value = 0;
        const o = overlay(`<div class="ae-h" style="font-size:40px">PAUSED</div><div class="ae-col"><button class="ae-btn" data-a="r">Resume</button><button class="ae-btn g" data-a="q">Quit to menu</button></div>`, true);
        o.querySelector('[data-a=r]').onclick = resumeGame;
        o.querySelector('[data-a=q]').onclick = () => { screen = 'play'; if (mode === 'escape') finishEscape('QUIT'); else menu(); };
      }
      function resumeGame() { if (screen !== 'paused') return; clearOverlay(); screen = 'play'; last = performance.now(); }

      // ── simulation ──
      function stepCar(o, dt, aim, throttle, top, acc, grip, turn) {
        const f0 = Math.cos(o.a), f1 = Math.sin(o.a);
        let vf = o.vx * f0 + o.vy * f1, vl = -o.vx * f1 + o.vy * f0;
        const sp = Math.hypot(o.vx, o.vy);
        if (aim != null) { const d = angDiff(o.a, aim); o.a += clamp(d, -turn * dt, turn * dt) * clamp(0.35 + sp / 300, 0.35, 1); }
        vf += throttle * acc * dt; vf = clamp(vf, -top * 0.3, top); vf *= Math.pow(0.988, dt * 60);
        vl *= Math.pow(grip, dt * 60);
        const n0 = Math.cos(o.a), n1 = Math.sin(o.a);
        o.vx = n0 * vf - n1 * vl; o.vy = n1 * vf + n0 * vl; o.x += o.vx * dt; o.y += o.vy * dt;
        return Math.abs(vl);
      }
      // snap assist: with no input, settle onto the nearest road axis so straightaways are effortless
      const axisSnap = a => { const s = Math.round(a / (Math.PI / 2)) * (Math.PI / 2); return Math.abs(angDiff(a, s)) < 0.4 ? s : null; };
      function update(dt) {
        time += dt;
        if (mode === 'online' && net && net.seat === 'spec') { if (run.go > 0 && run.go < 900) run.go -= dt; else if (run.go <= 0) run.t += dt; stepRemote(P, dt); stepRemote(cars[0], dt); cam.x = lerp(cam.x, P.x, 1 - Math.pow(0.002, dt)); cam.y = lerp(cam.y, P.y, 1 - Math.pow(0.002, dt)); cam.zoom = W < 600 ? 0.75 : 0.9; return; }
        if (run.go > 0 && run.go < 900) { const before = Math.ceil(run.go); run.go -= dt; const after = Math.ceil(run.go); if (after !== before) { if (after > 0) beep(440, 0.15); else beep(880, 0.35, 0.2); } } else if (run.go <= 0 && run.go > -2) run.go -= dt;
        const racing = run.go <= 0;
        if (racing && !P.done) run.t += dt;
        // ── player ──
        const s = P.spec;
        let aim = inputAim(); if (aim === null) aim = axisSnap(P.a);
        const wantNitro = keys[' '] || keys.shift || btn.nitro;
        const nitroOn = racing && wantNitro && P.nitro > 0.02 && P.stall <= 0;
        P.nitro = clamp(P.nitro + (nitroOn ? -0.4 : 0.07) * dt, 0, 1);
        const top = s.top * (nitroOn ? 1.35 : 1), acc = s.acc * (nitroOn ? 1.8 : 1);
        const throttle = !racing || P.done ? 0 : P.stall > 0 ? 0 : 1;
        P.stall = Math.max(0, P.stall - dt);
        const turning = aim != null && Math.abs(angDiff(P.a, aim)) > 0.5, sp = Math.hypot(P.vx, P.vy);
        const slip = stepCar(P, dt, racing ? aim : null, throttle, top, acc, turning && sp > s.top * 0.5 ? Math.min(0.96, s.grip + 0.07) : s.grip, s.turn);
        if (slip > 130) { P.drift += dt; if (Math.random() < 0.7) addSkid(P); }
        else if (P.drift > 0.6) { const bonus = Math.round(P.drift * 40); run.score += bonus; if (mode === 'escape') popup(`DRIFT +${bonus}`, P.x, P.y - 40, '#ffe45c'); P.drift = 0; } else P.drift = 0;
        if (nitroOn && Math.random() < 0.8) burst(P.x - Math.cos(P.a) * s.len * 0.55, P.y - Math.sin(P.a) * s.len * 0.55, 1, ['#22e4ff', '#ffffff', '#2d6bff'], 60, 0.35, 5);
        const hit = pushOut(P, s.wid * 0.62);
        if (hit > 140) { burst(P.x, P.y, 8, ['#ffe45c', '#ffffff'], 200, 0.4, 3); shake = Math.max(shake, hit / 70); api.sfx('hit'); P.smoke = Math.min(3, P.smoke + hit / 400); if (hit > 320) popup('CRASH!', P.x, P.y - 40, '#ff7a1a'); }
        P.smoke = Math.max(0, P.smoke - dt * 0.5);
        if (P.smoke > 0.4 && Math.random() < P.smoke * 0.3) fx.push({ x: P.x, y: P.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 1, max: 1, c: 'rgba(90,90,110,.5)', s: 10, smoke: true });
        P.inv = Math.max(0, P.inv - dt);
        P.fireCd -= dt;
        if (racing && (keys.f || btn.fire) && P.fireCd <= 0 && P.ammo > 0) fire();
        // ── race logic ──
        if (track && !P.done) {
          const cp = track.pts[P.cp];
          if (Math.hypot(P.x - cp.x, P.y - cp.y) < 85) {
            P.cp++; beep(660 + P.cp * 40, 0.12, 0.12); burst(cp.x, cp.y, 24, ['#22e4ff', '#ff2bd6', '#ffffff'], 260, 0.6, 4);
            if (P.cp >= track.pts.length) { P.done = true; P.time = run.t; finishLine(); }
            else popup(`CHECKPOINT ${P.cp}/${track.pts.length}`, P.x, P.y - 50, '#22e4ff');
          }
        }
        // ── other racers ──
        for (const c of cars) {
          if (c.remote) { stepRemote(c, dt); continue; }
          if (c.ai) stepAI(c, dt, racing);
        }
        // car-car contact (bumper cars, never fatal)
        const all = [P, ...cars, ...cops];
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
          const a = all[i], b = all[j]; if (a.remote && b.remote) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = (a.spec.wid + b.spec.wid) * 0.72;
          if (d < min && d > 0) {
            const ux = dx / d, uy = dy / d, rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy, ma = a.spec.mass || 1, mb = b.spec.mass || 1;
            const push = (min - d) / 2;
            if (!a.remote) { a.x -= ux * push; a.y -= uy * push; } if (!b.remote) { b.x += ux * push; b.y += uy * push; }
            if (rel < 0) { const imp = -rel * 1.3 / (ma + mb); if (!a.remote) { a.vx -= ux * imp * mb; a.vy -= uy * imp * mb; } if (!b.remote) { b.vx += ux * imp * ma; b.vy += uy * imp * ma; } }
            if (-rel > 160) { burst((a.x + b.x) / 2, (a.y + b.y) / 2, 8, ['#ffe45c', '#fff'], 200, 0.35, 3); shake = Math.max(shake, (a === P || b === P) ? 5 : 0); if (a === P || b === P) api.sfx('hit');
              if (a.cop && b === P || b.cop && a === P) { const cop = a.cop ? a : b; if (-rel > 300 && P.spec.mass >= 1) copHit(cop); } }
          }
        }
        // ── escape mode: cops + busted ──
        if (mode === 'escape') updateEscape(dt, sp);
        // ── pickups ──
        run.pickT -= dt; if (run.pickT <= 0 && pick.length < 30) { spawnPickup(false); run.pickT = 0.6; }
        const mag = perk.type === 'magnet' ? 130 : 70;
        for (let i = pick.length - 1; i >= 0; i--) {
          const p = pick[i]; p.t += dt; const d = Math.hypot(p.x - P.x, p.y - P.y);
          if (d < mag && p.kind === 'arb') { p.x += (P.x - p.x) * dt * 8; p.y += (P.y - p.y) * dt * 8; }
          if (d < 34) {
            if (p.kind === 'arb') { const v = mode === 'escape' ? 4 * run.wanted : 3; run.arb += v; run.score += 50; popup(`+${v} ARB`, p.x, p.y, '#6fa0ff'); api.sfx('coin'); }
            else if (p.kind === 'nitro') { P.nitro = 1; popup('NITRO FULL', p.x, p.y, '#22e4ff'); api.sfx('power'); }
            else { P.ammo += Math.ceil(P.wpn.ammo / 2); popup(`+AMMO ${P.wpn.icon}`, p.x, p.y, '#ff7a1a'); api.sfx('power'); }
            burst(p.x, p.y, 10, ['#6fa0ff', '#ffffff'], 160, 0.4, 3); pick.splice(i, 1);
          } else if (d > 2200) pick.splice(i, 1);
        }
        // ── weapons ──
        const targets = () => [...cars, ...cops];
        for (let i = shots.length - 1; i >= 0; i--) {
          const r = shots[i]; r.life -= dt;
          let tgt = null, best = 1e9; for (const c of (r.foe ? [P] : targets())) { const d = Math.hypot(c.x - r.x, c.y - r.y); if (d < best) { best = d; tgt = c; } }
          if (tgt) r.a += clamp(angDiff(r.a, Math.atan2(tgt.y - r.y, tgt.x - r.x)), -4 * dt, 4 * dt);
          r.x += Math.cos(r.a) * 780 * dt; r.y += Math.sin(r.a) * 780 * dt;
          if (Math.random() < 0.8) fx.push({ x: r.x, y: r.y, vx: 0, vy: 0, life: 0.4, max: 0.4, c: 'rgba(200,200,220,.6)', s: 6 });
          if (tgt && best < 32) { hitCar(tgt, 2.2); boom(r.x, r.y, false); shots.splice(i, 1); continue; }
          if (r.life <= 0 || blockedAt(r.x, r.y, 0)) { boom(r.x, r.y, false); shots.splice(i, 1); }
        }
        for (let i = drops.length - 1; i >= 0; i--) {
          const d0 = drops[i]; d0.life -= dt; d0.arm -= dt;
          if (d0.arm <= 0) for (const c of (d0.foe ? [P] : targets())) if (Math.hypot(c.x - d0.x, c.y - d0.y) < (d0.kind === 'oil' ? 44 : 34)) {
            if (d0.kind === 'oil') c.spin = Math.max(c.spin, 1.3); else { hitCar(c, 2.5); boom(d0.x, d0.y, true); d0.life = 0; }
          }
          if (d0.life <= 0) drops.splice(i, 1);
        }
        run.comboT -= dt; if (run.comboT <= 0) run.combo = 0;
        if (mode === 'escape') run.score += dt * (8 + run.wanted * 4) + sp * dt * 0.02;
        // ── fx + camera ──
        for (let i = fx.length - 1; i >= 0; i--) { const p = fx[i]; p.life -= dt; if (p.ring) p.r += dt * 380; else { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; if (p.smoke) p.s += dt * 12; } if (p.life <= 0) fx.splice(i, 1); }
        for (let i = popups.length - 1; i >= 0; i--) { const p = popups[i]; p.life -= dt; p.y -= dt * 40; if (p.life <= 0) popups.splice(i, 1); }
        for (let i = skids.length - 1; i >= 0; i--) { skids[i].life -= dt; if (skids[i].life <= 0) skids.splice(i, 1); }
        const la = 0.32;
        cam.x = lerp(cam.x, P.x + P.vx * la, 1 - Math.pow(0.002, dt)); cam.y = lerp(cam.y, P.y + P.vy * la, 1 - Math.pow(0.002, dt));
        cam.zoom = lerp(cam.zoom, clamp(1.05 - sp / 2600, 0.72, 1.05) * (W < 600 ? 0.84 : 1), dt * 2);
        shake = Math.max(0, shake - dt * 30);
        if (engine) { engine.o.frequency.value = 50 + sp * 0.2 + (nitroOn ? 40 : 0); engine.g.gain.value = 0.03; }
        if (mode === 'online') netTick(dt);
      }
      function hitCar(c, power) {
        if (c.remote) return;   // the rival's own client applies hits to itself
        if (c.cop) { c.hp -= power; c.spin = 1; if (c.hp <= 0) wreckCop(c); }
        else { c.spin = Math.max(c.spin, 1.2); c.stall = Math.max(c.stall, 0.8); c.vx *= 0.3; c.vy *= 0.3; }
      }
      // AI racer: route along the road grid intersection by intersection toward its next checkpoint
      function stepAI(c, dt, racing) {
        if (c.done) { c.vx *= 0.96; c.vy *= 0.96; c.x += c.vx * dt; c.y += c.vy * dt; return; }
        if (c.spin > 0) { c.spin -= dt; c.a += dt * 11; c.vx *= 0.96; c.vy *= 0.96; c.x += c.vx * dt; c.y += c.vy * dt; pushOut(c, c.spec.wid * 0.6); return; }
        c.stall = Math.max(0, c.stall - dt);
        const cp = track.pts[c.cp];
        if (Math.hypot(c.x - cp.x, c.y - cp.y) < 85) { c.cp++; c.wp = null; if (c.cp >= track.pts.length) { c.done = true; c.time = run.t; return; } }
        const tgt = track.pts[c.cp];
        if (!c.wp || Math.hypot(c.x - c.wp.x, c.y - c.wp.y) < 70) {
          const ix = Math.round(c.x / B), iy = Math.round(c.y / B), dx = tgt.ix - ix, dy = tgt.iy - iy;
          let nx = ix, ny = iy;
          const horiz = Math.abs(Math.cos(c.a)) > Math.abs(Math.sin(c.a));
          if (dx && (horiz || !dy)) nx += Math.sign(dx); else if (dy) ny += Math.sign(dy); else if (dx) nx += Math.sign(dx);
          c.wp = { x: nx * B, y: ny * B };
        }
        const aim = Math.atan2(c.wp.y - c.y, c.wp.x - c.x);
        // rubber band: keep races close and exciting
        const gap = (P.cp - c.cp) + (Math.hypot(P.x - tgt.x, P.y - tgt.y) - Math.hypot(c.x - tgt.x, c.y - tgt.y)) / 600;
        const band = clamp(1 + gap * 0.06, 0.88, 1.12);
        const sharp = Math.abs(angDiff(c.a, aim)) > 0.7 && Math.hypot(c.x - c.wp.x, c.y - c.wp.y) < 170;
        stepCar(c, dt, racing ? aim : null, racing && c.stall <= 0 ? (sharp ? 0.35 : 1) : 0, c.spec.top * c.skill * band, c.spec.acc, c.spec.grip, c.spec.turn * 1.1);
        pushOut(c, c.spec.wid * 0.6);
      }
      function updateEscape(dt, sp) {
        run.wanted = clamp(1 + Math.floor(run.t / 35 + run.wrecks / 6), 1, 5);
        run.spawnT -= dt;
        if (run.spawnT <= 0 && cops.length < 2 + run.wanted * 2) { spawnCop(); run.spawnT = clamp(4.5 - run.wanted * 0.7, 1.1, 5); }
        let near = 0;
        for (const c of cops) {
          if (c.spin > 0) { c.spin -= dt; c.a += dt * 12; c.vx *= 0.96; c.vy *= 0.96; c.x += c.vx * dt; c.y += c.vy * dt; }
          else if (c.stall > 0) { c.stall -= dt; c.vx *= 0.9; c.vy *= 0.9; c.x += c.vx * dt; c.y += c.vy * dt; }
          else {
            const tx = P.x + P.vx * 0.35, ty = P.y + P.vy * 0.35;
            let want = Math.atan2(ty - c.y, tx - c.x);
            const pr = 70, fx2 = c.x + Math.cos(c.a) * pr, fy2 = c.y + Math.sin(c.a) * pr;
            if (blockedAt(fx2, fy2)) want = c.a + (blockedAt(c.x + Math.cos(c.a + 0.8) * pr, c.y + Math.sin(c.a + 0.8) * pr) ? -1.4 : 1.4);
            stepCar(c, dt, want, 1, c.top, 560, 0.88, 3.4);
          }
          const ch = pushOut(c, c.spec.wid * 0.6);
          if (ch > 300) { c.hp -= 0.5; if (c.hp <= 0) wreckCop(c); }
          if (Math.hypot(c.vx, c.vy) < 30) c.stuck += dt; else c.stuck = 0;
          if (c.stuck > 3) { c.a += Math.PI; c.stuck = 0; }
          if (Math.hypot(c.x - P.x, c.y - P.y) < 100) near++;
        }
        for (let i = cops.length - 1; i >= 0; i--) { const c = cops[i]; if (c.dead || Math.hypot(c.x - P.x, c.y - P.y) > 2600) cops.splice(i, 1); }
        if (near > 0 && sp < 70) P.bust = Math.min(1, P.bust + dt * (0.28 + near * 0.1)); else P.bust = Math.max(0, P.bust - dt * 0.7);
        if (P.bust >= 1) finishEscape('BUSTED');
      }
      function copHit(c) { c.hp -= 1; c.spin = 0.8; if (c.hp <= 0) wreckCop(c); }
      function wreckCop(c) {
        if (c.dead) return; c.dead = true; boom(c.x, c.y, true);
        run.wrecks++; run.combo++; run.comboT = 3;
        const v = 12 * run.combo; run.arb += v; run.score += 250 * run.combo;
        popup(run.combo > 1 ? `x${run.combo} TAKEDOWN +${v} ARB` : `TAKEDOWN +${v} ARB`, c.x, c.y, '#ff2bd6');
      }
      function fire() {
        const w = P.wpn; P.ammo--; P.fireCd = w.id === 'rocket' ? 0.35 : 0.6; api.sfx('whoosh');
        const bx = P.x - Math.cos(P.a) * P.spec.len * 0.7, by = P.y - Math.sin(P.a) * P.spec.len * 0.7;
        if (w.id === 'oil') drops.push({ kind: 'oil', x: bx, y: by, life: 12, arm: 0.2 });
        else if (w.id === 'mine') drops.push({ kind: 'mine', x: bx, y: by, life: 20, arm: 0.5 });
        else if (w.id === 'rocket') shots.push({ x: P.x + Math.cos(P.a) * 30, y: P.y + Math.sin(P.a) * 30, a: P.a, life: 2.2 });
        else { fx.push({ ring: true, x: P.x, y: P.y, r: 20, life: 0.6, max: 0.6, emp: true }); shake = 10; noise(0.5, 0.4); for (const c of [...cars, ...cops]) if (!c.remote && Math.hypot(c.x - P.x, c.y - P.y) < 320) { c.stall = 2; c.vx *= 0.2; c.vy *= 0.2; } }
        if (mode === 'online' && net) nsend('fx', { g: net.game, w: w.id, x: Math.round(P.x), y: Math.round(P.y), a: +P.a.toFixed(2) });
      }
      function addSkid(o) {
        const f0 = Math.cos(o.a), f1 = Math.sin(o.a), s = o.spec;
        for (const side of [-1, 1]) skids.push({ x: o.x - f0 * s.len * 0.35 - f1 * side * s.wid * 0.4, y: o.y - f1 * s.len * 0.35 + f0 * side * s.wid * 0.4, a: o.a, life: 4 });
        if (skids.length > 500) skids.splice(0, skids.length - 500);
      }

      // ── results ──
      const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
      function finishLine() {
        if (mode === 'online') { netFinish(); return; }
        const ahead = cars.filter(c => c.done && c.time < P.time).length;
        run.place = ahead + 1;
        popup(run.place === 1 ? 'YOU WIN!' : `${ordinal(run.place)} PLACE`, P.x, P.y - 60, run.place === 1 ? '#ffe45c' : '#fff');
        setTimeout(() => { if (!destroyed && screen === 'play') results(); }, 1400);
      }
      function results() {
        screen = 'over'; if (engine) engine.g.gain.value = 0; if (hud) { hud.remove(); hud = null; }
        const place = run.place, prize = [0, 60, 30, 15, 8][place] || 5;
        const earned = Math.floor(run.arb + prize);
        save.arb += earned; const score = Math.round(Math.max(0, 6000 - run.t * 40) * (5 - place) / 4 + run.arb * 10);
        if (score > save.best) save.best = score; persist();
        api.reportScore(score); api.reward({ coins: [0, 160, 90, 50, 30][place] || 20, xp: [0, 220, 150, 100, 70][place] || 50, reason: 'ARB Escape race' });
        api.progress('rounds', 1); if (place === 1) api.progress('fights_won', 1);
        api.sfx(place === 1 ? 'win' : 'lose');
        const board = [{ name: myName(), time: P.time, me: true }, ...cars.map(c => ({ name: c.name, time: c.done ? c.time : null }))].sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9));
        const o = overlay(`<div class="ae-h" style="font-size:44px;color:${place === 1 ? '#ffe45c' : '#fff'}">${place === 1 ? '🏆 VICTORY' : ordinal(place).toUpperCase() + ' PLACE'}</div>
          <div class="ae-col" style="width:min(360px,100%)">${board.map((r, i) => `<div style="display:flex;justify-content:space-between;width:100%;padding:9px 12px;border-radius:12px;background:${r.me ? 'rgba(34,228,255,.16)' : 'rgba(255,255,255,.05)'};font-weight:800"><span>${i + 1}. ${esc(r.name)}</span><span>${r.time != null ? r.time.toFixed(2) + 's' : 'DNF'}</span></div>`).join('')}</div>
          <div class="ae-row">${arbBadge(earned, ' earned')}</div>
          <div class="ae-col"><button class="ae-btn" data-a="again">🏁 Race again</button><button class="ae-btn g" data-a="garage">🔧 Garage</button><button class="ae-btn g" data-a="menu">Menu</button></div>`, true);
        o.querySelector('[data-a=again]').onclick = () => { api.sfx('click'); start('race', (Math.random() * 1e9) | 0); };
        o.querySelector('[data-a=garage]').onclick = () => { api.sfx('click'); garage('cars'); };
        o.querySelector('[data-a=menu]').onclick = () => { api.sfx('click'); menu(); };
      }
      function finishEscape(reason) {
        if (screen !== 'play') return;
        screen = 'over'; if (engine) engine.g.gain.value = 0; if (hud) { hud.remove(); hud = null; }
        const score = Math.floor(run.score), earned = Math.floor(run.arb);
        save.arb += earned; const nb = score > save.best; if (nb) save.best = score; persist();
        api.reportScore(score); api.reward({ coins: clamp(Math.round(score / 60), 10, 220), xp: clamp(Math.round(run.t * 3 + run.wrecks * 10), 20, 300), reason: 'ARB Escape' });
        api.progress('rounds', 1); if (run.wrecks) api.progress('enemies', run.wrecks);
        api.sfx(nb ? 'win' : 'lose');
        const o = overlay(`<div class="ae-h" style="font-size:46px">${reason}</div>
          <div class="ae-sub" style="font-size:22px;color:#fff;font-weight:900">${score.toLocaleString()} pts${nb ? ' · NEW BEST' : ''}</div>
          <div class="ae-row">${arbBadge(earned, ' earned')}<span class="ae-arb">🚓 ${run.wrecks} wrecked</span><span class="ae-arb">⏱ ${Math.floor(run.t)}s</span></div>
          <div class="ae-col"><button class="ae-btn" data-a="go">🚓 Escape again</button><button class="ae-btn g" data-a="garage">🔧 Garage</button><button class="ae-btn g" data-a="menu">Menu</button></div>`, true);
        o.querySelector('[data-a=go]').onclick = () => { api.sfx('click'); start('escape', 0); };
        o.querySelector('[data-a=garage]').onclick = () => { api.sfx('click'); garage('cars'); };
        o.querySelector('[data-a=menu]').onclick = () => { api.sfx('click'); menu(); };
      }

      // ── online PvP race (ArcadiaNet rooms + optional ARB stakes via ArcadiaWager) ──
      let net = null;
      const nsend = (t, d) => { if (net) net.room.send(t, Object.assign({ s: net.seat, n: Math.random().toString(36).slice(2, 9) }, d)); };
      function netClose() { if (!net) return; net.offs.forEach(f => { try { f(); } catch { } }); try { net.room.close(); } catch { } net = null; }
      function goOnline() {
        screen = 'lobby'; overlay(`<div class="ae-h" style="font-size:26px">Finding your rival…</div>`, true);
        const inv = window.ArcadiaNet.takeInvite && window.ArcadiaNet.takeInvite(ID);
        window.ArcadiaNet.lobby({ game: ID, title: 'ARB Escape', name: myName(), char: api.character && api.character.id, code: inv && inv.code }).then(room => {
          if (destroyed) { if (room) room.close(); return; }
          if (!room) { menu(); return; }
          net = { room, seat: room.seat, game: 0, ready: new Set(), fins: {}, carOf: {}, match: null, sendT: 0, started: false, settled: false, offs: [] };
          for (const m of room.history) if (m.t === 'rematch' && m.data && m.data.game > net.game) net.game = m.data.game;
          for (const m of room.history) handle(m.t, m.data, m);
          net.offs.push(room.on('ready', (d, m) => handle('ready', d, m)));
          net.offs.push(room.on('st', (d, m) => handle('st', d, m)));
          net.offs.push(room.on('fin', (d, m) => handle('fin', d, m)));
          net.offs.push(room.on('fx', (d, m) => handle('fx', d, m)));
          net.offs.push(room.on('car', (d, m) => handle('car', d, m)));
          net.offs.push(room.on('rematch', d => { if (d && d.game > net.game) { netSettle(null); net.game = d.game; net.ready = new Set(); net.fins = {}; net.carOf = {}; prepRace(); } }));
          net.offs.push(room.on('leave', (d, m) => {
            if (m.mine || (m.seat !== 0 && m.seat !== 1) || !net) return;
            const who = (room.players[m.seat] && room.players[m.seat].name) || 'Your rival';
            if (net.seat === 'spec') { api.toast(who + ' left'); return; }
            netSettle(null); screen = 'over'; if (hud) { hud.remove(); hud = null; }
            const o = overlay(`<div class="ae-h" style="font-size:30px">${esc(who)} left</div><div class="ae-sub">The race is over. Any stake was refunded.</div><div class="ae-col"><button class="ae-btn" data-a="menu">Menu</button></div>`, true);
            o.querySelector('[data-a=menu]').onclick = () => menu();
          }));
          prepRace();
        });
      }
      function handle(t, d, m) {
        if (!net || !d || d.g !== net.game) return;
        const seat = m && m.seat;
        if (seat !== 0 && seat !== 1) return;
        const target = () => net.seat === 'spec' ? (seat === 0 ? P : cars[0]) : (seat !== net.seat ? cars[0] : null);
        if (t === 'ready') { net.ready.add(seat); maybeGo(); }
        else if (t === 'car') { net.carOf[seat] = d; const c = P && target(); if (c) { c.spec = carSpec(d.car); c.name = d.name || c.name; } }
        else if (t === 'st') { const c = P && target(); if (!c) return; c.tx = d.x; c.ty = d.y; c.ta = d.a; c.tvx = d.vx; c.tvy = d.vy; c.cp = d.cp; if (!c.seen) { c.x = d.x; c.y = d.y; c.a = d.a; c.seen = true; } }
        else if (t === 'fx' && net.seat !== 'spec' && seat !== net.seat) remoteFx(d);
        else if (t === 'fin') { net.fins[seat] = d.t; decide(); }
      }
      async function prepRace() {
        if (!net) return;
        const room = net.room;
        newRun('online', (room.seed + net.game * 7919) >>> 0);
        net.started = false; net.settled = false; net.prepped = false;
        // spectators follow seat 0's car as "P" (read-only); players race their own car
        const names = (room.players || []).map(p => (p && p.name) || 'Racer');
        if (net.seat === 'spec') { cars[0].name = names[1] || 'Racer 2'; P.name = names[0] || 'Racer 1'; }
        else cars[0].name = names[1 - net.seat] || 'Rival';
        // stagger the grid by seat so cars don't overlap
        if (net.seat === 1) { P.y = -22; cars[0].y = cars[0].ty = 22; cars[0].x = cars[0].tx = 0; P.x = -70; }
        if (net.seat === 'spec') { P.remote = true; P.tx = 0; P.ty = 22; P.ta = 0; }
        for (const st of [0, 1]) { const d = net.carOf[st]; const c = net.seat === 'spec' ? (st === 0 ? P : cars[0]) : (st !== net.seat ? cars[0] : null); if (d && c) { c.spec = carSpec(d.car); c.name = d.name || c.name; } }
        run.go = 999; clearOverlay(); buildHUD(); screen = 'play'; last = performance.now();
        if (net.seat !== 'spec' && window.ArcadiaWager && window.ArcadiaWager.online) {
          overlay(`<div class="ae-h" style="font-size:22px">Agreeing the stakes…</div>`, true);
          try { net.match = await window.ArcadiaWager.online({ room, game: ID, title: 'ARB Escape', players: names }); } catch { net.match = null; }
          if (!net) return; clearOverlay();
        }
        if (net.seat !== 'spec') { nsend('car', { g: net.game, car: save.car, name: myName() }); nsend('ready', { g: net.game }); net.ready.add(net.seat); }
        net.prepped = true; maybeGo();
      }
      function maybeGo() { if (!net || net.started || !run || !net.prepped) return; if (net.ready.has(0) && net.ready.has(1)) { net.started = true; run.go = 3.2; } }
      function netTick(dt) {
        if (!net || net.seat === 'spec') { if (net && net.seat === 'spec') specFollow(); return; }
        net.sendT -= dt; net.reT = (net.reT || 0) - dt;
        if (net.reT <= 0) {   // re-announce until acknowledged: messages sent while a peer is still subscribing can be missed
          net.reT = 1;
          if (net.prepped && (!net.started || run.t < 12)) { nsend('ready', { g: net.game }); nsend('car', { g: net.game, car: save.car, name: myName() }); }
          if (P.done && !net.settled && net.fins[net.seat] != null) nsend('fin', { g: net.game, t: net.fins[net.seat] });
        }
        if (net.sendT <= 0 && net.started) { net.sendT = 0.1; nsend('st', { g: net.game, x: Math.round(P.x), y: Math.round(P.y), a: +P.a.toFixed(3), vx: Math.round(P.vx), vy: Math.round(P.vy), cp: P.cp }); }
      }
      function specFollow() { /* spectators: P mirrors seat 0 via its 'st' messages, handled through cars[0] for seat 1 */ }
      function stepRemote(c, dt) {
        if (c.tx == null) return;
        c.tx += (c.tvx || 0) * dt; c.ty += (c.tvy || 0) * dt;   // dead-reckon between packets
        c.x = lerp(c.x, c.tx, 1 - Math.pow(0.0005, dt)); c.y = lerp(c.y, c.ty, 1 - Math.pow(0.0005, dt));
        c.a += angDiff(c.a, c.ta) * Math.min(1, dt * 12); c.vx = c.tvx || 0; c.vy = c.tvy || 0;
      }
      function remoteFx(d) {
        if (d.w === 'oil') drops.push({ kind: 'oil', x: d.x - Math.cos(d.a) * 35, y: d.y - Math.sin(d.a) * 35, life: 12, arm: 0.3, foe: true });
        else if (d.w === 'mine') drops.push({ kind: 'mine', x: d.x - Math.cos(d.a) * 35, y: d.y - Math.sin(d.a) * 35, life: 20, arm: 0.6, foe: true });
        else if (d.w === 'rocket') shots.push({ x: d.x, y: d.y, a: d.a, life: 2.2, foe: true });
        else { fx.push({ ring: true, x: d.x, y: d.y, r: 20, life: 0.6, max: 0.6, emp: true }); if (Math.hypot(P.x - d.x, P.y - d.y) < 320) { P.stall = 1.5; P.vx *= 0.3; P.vy *= 0.3; } }
      }
      function netFinish() {
        if (!net) return;
        if (net.seat !== 'spec') { nsend('fin', { g: net.game, t: +P.time.toFixed(3) }); net.fins[net.seat] = +P.time.toFixed(3); decide(); }
        popup('FINISHED!', P.x, P.y - 60, '#ffe45c');
        setTimeout(() => { if (net && !net.settled && net.fins[1 - net.seat] == null) decide(true); }, 30000);
      }
      function decide(timeout) {
        if (!net || net.settled) return;
        const a = net.fins[0], b = net.fins[1];
        if (!timeout && (a == null || b == null)) { if (a != null && b == null && net.seat === 1 && !P.done) popup(`${cars[0].name} finished!`, P.x, P.y - 70, '#ff2bd6'); if (b != null && a == null && net.seat === 0 && !P.done) popup(`${cars[0].name} finished!`, P.x, P.y - 70, '#ff2bd6'); return; }
        const winner = a == null ? 1 : b == null ? 0 : a <= b ? 0 : 1;
        net.settled = true;
        netSettle(winner).then(() => onlineResults(winner, a, b));
      }
      function netSettle(winner) {
        if (!net || !net.match || !window.ArcadiaWager) return Promise.resolve();
        const m = net.match; net.match = null;
        try { return Promise.resolve(window.ArcadiaWager.settle(m, winner)).catch(() => { }); } catch { return Promise.resolve(); }
      }
      function onlineResults(winner, a, b) {
        if (!net || destroyed) return;
        screen = 'over'; if (engine) engine.g.gain.value = 0; if (hud) { hud.remove(); hud = null; }
        const names = (net.room.players || []).map(p => (p && p.name) || 'Racer');
        const won = net.seat === winner;
        if (net.seat !== 'spec') {
          const earned = Math.floor(run.arb + (won ? 50 : 15)); save.arb += earned; persist();
          api.reportScore(won ? 5000 : 1500); api.reward({ coins: won ? 200 : 60, xp: won ? 260 : 120, reason: 'ARB Escape PvP' });
          api.progress('rounds', 1); if (won) api.progress('fights_won', 1); api.sfx(won ? 'win' : 'lose');
        }
        const row = (i, t) => `<div style="display:flex;justify-content:space-between;width:100%;padding:9px 12px;border-radius:12px;background:${i === winner ? 'rgba(255,228,92,.16)' : 'rgba(255,255,255,.05)'};font-weight:800"><span>${i === winner ? '🏆 ' : ''}${esc(names[i] || 'Racer')}</span><span>${t != null ? t.toFixed(2) + 's' : 'DNF'}</span></div>`;
        const o = overlay(`<div class="ae-h" style="font-size:42px;color:${won ? '#ffe45c' : '#fff'}">${net.seat === 'spec' ? 'RACE OVER' : won ? '🏆 YOU WIN' : 'YOU LOSE'}</div>
          <div class="ae-col" style="width:min(360px,100%)">${row(0, a)}${row(1, b)}</div>
          <div class="ae-col">${net.seat !== 'spec' ? '<button class="ae-btn gold" data-a="re">🔁 Rematch</button>' : ''}<button class="ae-btn g" data-a="menu">Menu</button></div>`, true);
        const re = o.querySelector('[data-a=re]'); if (re) re.onclick = () => { api.sfx('click'); if (net) nsend('rematch', { game: net.game + 1 }); re.disabled = true; re.textContent = 'Waiting for rival…'; };
        o.querySelector('[data-a=menu]').onclick = () => { api.sfx('click'); menu(); };
      }

      // ── rendering ──
      function glow(x, y, r, color, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
      function shade(hex, amt) { const n = parseInt(hex.slice(1), 16), r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255); return `rgb(${r},${g},${b})`; }
      function drawCity(camX, camY, z) {
        const vw = W / z / 2 + B, vh = H / z / 2 + B;
        const c0 = Math.floor((camX - vw) / B), c1 = Math.floor((camX + vw) / B), r0 = Math.floor((camY - vh) / B), r1 = Math.floor((camY + vh) / B);
        ctx.fillStyle = '#16152a'; ctx.fillRect(camX - vw, camY - vh, vw * 2, vh * 2);
        for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) {
          const c = cell(cx, cy);
          ctx.fillStyle = '#2a2944'; ctx.fillRect(c.x0 - 8, c.y0 - 8, c.s + 16, c.s + 16);
          ctx.fillStyle = c.park ? '#0f2a1c' : '#1d1c33'; ctx.fillRect(c.x0, c.y0, c.s, c.s);
          if (c.park) for (const t of c.trees) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(t.x + 5, t.y + 6, t.r, 0, TAU); ctx.fill(); ctx.fillStyle = '#1f6b3a'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill(); ctx.fillStyle = '#2f9a55'; ctx.beginPath(); ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, TAU); ctx.fill(); }
        }
        ctx.strokeStyle = 'rgba(255,228,92,.5)'; ctx.lineWidth = 3; ctx.setLineDash([22, 26]); ctx.beginPath();
        for (let cx = c0; cx <= c1 + 1; cx++) { ctx.moveTo(cx * B, r0 * B); ctx.lineTo(cx * B, (r1 + 1) * B); }
        for (let cy = r0; cy <= r1 + 1; cy++) { ctx.moveTo(c0 * B, cy * B); ctx.lineTo((c1 + 1) * B, cy * B); }
        ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,.12)';
        for (let cx = c0; cx <= c1 + 1; cx++) for (let cy = r0; cy <= r1 + 1; cy++) { const x = cx * B, y = cy * B; for (let i = -4; i <= 4; i++) { ctx.fillRect(x + i * 12 - 3, y - R / 2 - 16, 6, 12); ctx.fillRect(x + i * 12 - 3, y + R / 2 + 4, 6, 12); } }
        return { c0, c1, r0, r1 };
      }
      function drawBuilding(b, camX, camY) {
        const k = b.z, off = (x, y) => [x + clamp((x - camX) * k * 0.3, -70, 70), y + clamp((y - camY) * k * 0.3, -70, 70)];
        const p = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], q = p.map(([x, y]) => off(x, y));
        for (let i = 0; i < 4; i++) {
          const a = p[i], bb = p[(i + 1) % 4], qa = q[i], qb = q[(i + 1) % 4];
          ctx.fillStyle = i % 2 ? b.wall : shade(b.wall, -12);
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(bb[0], bb[1]); ctx.lineTo(qb[0], qb[1]); ctx.lineTo(qa[0], qa[1]); ctx.closePath(); ctx.fill();
          for (let f = 0.25; f < 0.95; f += 0.25) {
            const x1 = lerp(a[0], qa[0], f), y1 = lerp(a[1], qa[1], f), x2 = lerp(bb[0], qb[0], f), y2 = lerp(bb[1], qb[1], f);
            ctx.strokeStyle = (b.seed * 10 + f * 7) % 1 > 0.4 ? 'rgba(255,220,140,.35)' : 'rgba(120,200,255,.18)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(lerp(x1, x2, 0.1), lerp(y1, y2, 0.1)); ctx.lineTo(lerp(x1, x2, 0.9), lerp(y1, y2, 0.9)); ctx.stroke();
          }
        }
        ctx.fillStyle = b.roof; ctx.beginPath(); q.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = b.neon; ctx.lineWidth = 2; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1;
        const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2, rw = Math.abs(q[1][0] - q[0][0]), rh = Math.abs(q[3][1] - q[0][1]);
        ctx.fillStyle = shade(b.roof, 14); ctx.fillRect(cx - rw * 0.18, cy - rh * 0.18, rw * 0.22, rh * 0.22);
      }
      function drawCar(o) {
        ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.a);
        drawCarBody(ctx, o.spec, !!o.cop, time + o.x * 0.001, o.heavy, o.stall > 0); ctx.restore();
        if (o.name && !o.cop && !o.me) { ctx.font = '800 12px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(o.name, o.x + 1, o.y - 33); ctx.fillStyle = o.remote ? '#ffe45c' : '#fff'; ctx.fillText(o.name, o.x, o.y - 34); }
      }
      function draw() {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.fillStyle = '#0b0a18'; ctx.fillRect(0, 0, W, H);
        if (!P || screen === 'menu' || screen === 'garage' || screen === 'lobby') { drawAttract(); return; }
        const z = cam.zoom, sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake, camX = cam.x, camY = cam.y;
        ctx.save(); ctx.translate(W / 2 + sx, H / 2 + sy); ctx.scale(z, z); ctx.translate(-camX, -camY);
        const { c0, c1, r0, r1 } = drawCity(camX, camY, z);
        // start grid + checkpoints
        if (track) {
          ctx.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) ctx.fillRect(20 + j * 10, -R / 2 + i * (R / 8), 10, R / 8);
          track.pts.forEach((p, i) => {
            if (i < P.cp) return;
            const next = i === P.cp, fin = i === track.pts.length - 1, pulse = 1 + Math.sin(time * 5) * 0.06;
            ctx.strokeStyle = fin ? '#ffe45c' : next ? '#22e4ff' : 'rgba(255,43,214,.45)'; ctx.lineWidth = next ? 8 : 4;
            ctx.beginPath(); ctx.arc(p.x, p.y, 70 * (next ? pulse : 1), 0, TAU); ctx.stroke();
            if (next || fin) { ctx.font = '900 22px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = fin ? '#ffe45c' : '#22e4ff'; ctx.fillText(fin ? '🏁' : String(i + 1), p.x, p.y + 8); }
          });
        }
        for (const k of skids) { ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.a); ctx.fillStyle = `rgba(0,0,0,${0.35 * Math.min(1, k.life / 2)})`; ctx.fillRect(-5, -2, 10, 4); ctx.restore(); }
        for (const d of drops) {
          if (d.kind === 'oil') { ctx.fillStyle = 'rgba(10,10,20,.85)'; ctx.beginPath(); ctx.ellipse(d.x, d.y, 40, 28, 0.3, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(140,90,255,.5)'; ctx.lineWidth = 2; ctx.stroke(); }
          else { ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(d.x, d.y, 10, 0, TAU); ctx.fill(); ctx.fillStyle = Math.floor(time * 6) % 2 ? '#ff2b4a' : '#550'; ctx.beginPath(); ctx.arc(d.x, d.y, 4, 0, TAU); ctx.fill(); }
        }
        for (const p of pick) {
          const bob = Math.sin(p.t * 4) * 3;
          if (p.kind === 'arb') {
            ctx.save(); ctx.translate(p.x, p.y + bob); ctx.rotate(p.t * 1.5);
            ctx.fillStyle = '#1c2c4f'; ctx.strokeStyle = '#2d9cff'; ctx.lineWidth = 2.5; ctx.beginPath();
            for (let i = 0; i < 6; i++) { const a = i * TAU / 6 - Math.PI / 2; ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13); }
            ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.rotate(-p.t * 1.5);
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(1, -7); ctx.lineTo(7, 7); ctx.lineTo(4, 7); ctx.lineTo(0, -1); ctx.lineTo(-4, 7); ctx.lineTo(-7, 7); ctx.closePath(); ctx.fill();
            ctx.restore();
          } else {
            const col = p.kind === 'nitro' ? '#22e4ff' : '#ff7a1a';
            ctx.fillStyle = col; rrect(ctx, p.x - 13, p.y - 13 + bob, 26, 26, 7); ctx.fill();
            ctx.font = '16px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.kind === 'nitro' ? '⚡' : '📦', p.x, p.y + bob + 1); ctx.textBaseline = 'alphabetic';
          }
        }
        for (const c of cops) drawCar(c);
        for (const c of cars) drawCar(c);
        drawCar(P);
        if (P.shield) { ctx.strokeStyle = 'rgba(34,228,255,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(P.x, P.y, P.spec.len * 0.75, 0, TAU); ctx.stroke(); }
        for (const r of shots) { ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a); ctx.fillStyle = '#eee'; ctx.fillRect(-8, -3, 16, 6); ctx.fillStyle = '#ff2b4a'; ctx.fillRect(6, -3, 4, 6); ctx.restore(); }
        const blds = [];
        for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) for (const b of cell(cx, cy).b) blds.push(b);
        blds.sort((a, b) => Math.hypot(b.x + b.w / 2 - camX, b.y + b.h / 2 - camY) - Math.hypot(a.x + a.w / 2 - camX, a.y + a.h / 2 - camY));
        for (const b of blds) drawBuilding(b, camX, camY);
        ctx.globalCompositeOperation = 'lighter';
        for (let cx = c0; cx <= c1 + 1; cx++) for (let cy = r0; cy <= r1 + 1; cy++) glow(cx * B + R / 2 + 4, cy * B + R / 2 + 4, 90, 'rgba(255,190,110,A)', 0.15);
        const hl = o => { const f0 = Math.cos(o.a), f1 = Math.sin(o.a), hx = o.x + f0 * o.spec.len * 0.5, hy = o.y + f1 * o.spec.len * 0.5;
          const g = ctx.createRadialGradient(hx, hy, 0, hx + f0 * 120, hy + f1 * 120, 170); g.addColorStop(0, 'rgba(255,250,220,.26)'); g.addColorStop(1, 'rgba(255,250,220,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.arc(hx, hy, 220, o.a - 0.35, o.a + 0.35); ctx.closePath(); ctx.fill(); };
        hl(P); for (const c of cars) hl(c);
        for (const c of cops) { hl(c); const on = Math.floor((time + c.x * 0.001) * 8) % 2; glow(c.x, c.y, 120, on ? 'rgba(255,43,74,A)' : 'rgba(43,107,255,A)', 0.3); }
        for (const p of pick) if (p.kind === 'arb') glow(p.x, p.y, 34, 'rgba(45,156,255,A)', 0.5);
        if (track && P.cp < track.pts.length) { const p = track.pts[P.cp]; glow(p.x, p.y, 120, 'rgba(34,228,255,A)', 0.25); }
        for (const p of fx) {
          if (p.ring) { ctx.strokeStyle = p.emp ? `rgba(34,228,255,${p.life / p.max})` : `rgba(255,200,120,${p.life / p.max})`; ctx.lineWidth = p.emp ? 8 : 5; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.stroke(); continue; }
          if (p.smoke) continue;
          ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        for (const p of fx) if (p.smoke) { ctx.globalAlpha = clamp(p.life, 0, 1) * 0.6; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 1;
        for (const p of popups) { ctx.globalAlpha = clamp(p.life, 0, 1); ctx.font = '900 18px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(p.text, p.x + 2, p.y + 2); ctx.fillStyle = p.c; ctx.fillText(p.text, p.x, p.y); }
        ctx.globalAlpha = 1;
        ctx.restore();
        drawHUD(camX, camY, z);
      }
      function drawHUD(camX, camY, z) {
        const pad = 14, top = 12 + (touchUI ? 6 : 0);
        ctx.textBaseline = 'middle';
        if (mode === 'escape') { ctx.font = '900 20px system-ui'; ctx.textAlign = 'left'; for (let i = 0; i < 5; i++) { ctx.fillStyle = i < run.wanted ? '#ffe45c' : 'rgba(255,255,255,.18)'; ctx.fillText('★', pad + i * 22, top + 14); } }
        else { ctx.font = '900 22px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText(`${Math.min(P.cp + (P.done ? 0 : 1), track.pts.length)}/${track.pts.length}`, pad, top + 14); ctx.font = '800 11px system-ui'; ctx.fillStyle = '#9fb3ff'; ctx.fillText('CHECKPOINT', pad, top + 34); }
        ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '900 26px system-ui';
        if (mode === 'escape') ctx.fillText(Math.floor(run.score).toLocaleString(), W / 2, top + 16);
        else { ctx.fillText(run.t.toFixed(1) + 's', W / 2, top + 16); const pos = 1 + cars.filter(c => progressOf(c) > progressOf(P)).length; ctx.font = '900 18px system-ui'; ctx.fillStyle = pos === 1 ? '#ffe45c' : '#fff'; ctx.fillText(`${ordinal(pos)} / ${cars.length + 1}`, W / 2, top + 42); }
        ctx.font = '800 13px system-ui'; ctx.fillStyle = '#9fc0ff'; ctx.fillText(`${Math.floor(run.arb)} ARB${mode === 'escape' ? ` · 🚓 ${run.wrecks}` : ''}`, W / 2, top + (mode === 'escape' ? 40 : 62));
        // nitro + ammo
        const bw = Math.min(150, W * 0.3), by = top + 52;
        ctx.fillStyle = 'rgba(0,0,0,.45)'; rrect(ctx, pad, by, bw, 10, 5); ctx.fill();
        const g = ctx.createLinearGradient(pad, 0, pad + bw, 0); g.addColorStop(0, '#22e4ff'); g.addColorStop(1, '#2d6bff');
        ctx.fillStyle = g; rrect(ctx, pad, by, Math.max(6, bw * P.nitro), 10, 5); ctx.fill();
        ctx.font = '800 10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText('NITRO', pad, by + 20);
        ctx.font = '800 13px system-ui'; ctx.fillStyle = '#fff'; ctx.fillText(`${P.wpn.icon} ×${P.ammo}`, pad, by + 38);
        // countdown
        if (run.go > 0 && run.go < 900) { const n = Math.ceil(run.go); ctx.font = `900 ${n > 3 ? 40 : 96}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = n <= 0 ? '#b6ff3b' : '#fff'; ctx.fillText(n > 3 ? 'GET READY' : String(n), W / 2, H * 0.42); }
        else if (run.go > -0.8 && run.go <= 0) { ctx.font = '900 90px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#b6ff3b'; ctx.fillText('GO!', W / 2, H * 0.42); }
        else if (run.go >= 900) { ctx.font = '900 22px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('Waiting for your rival…', W / 2, H * 0.42); }
        // busted meter
        if (mode === 'escape' && P.bust > 0.02) {
          const w = Math.min(260, W * 0.6);
          ctx.fillStyle = 'rgba(0,0,0,.55)'; rrect(ctx, W / 2 - w / 2, H * 0.24, w, 30, 15); ctx.fill();
          ctx.fillStyle = Math.floor(time * 8) % 2 ? '#ff2b4a' : '#2b6bff'; rrect(ctx, W / 2 - w / 2, H * 0.24, w * P.bust, 30, 15); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = '900 14px system-ui'; ctx.textAlign = 'center'; ctx.fillText('KEEP MOVING OR GET BUSTED!', W / 2, H * 0.24 + 15);
        }
        if (run.combo > 1 && run.comboT > 0) { ctx.font = '900 22px system-ui'; ctx.fillStyle = '#ff2bd6'; ctx.textAlign = 'center'; ctx.fillText(`COMBO x${run.combo}`, W / 2, top + 64); }
        // direction arrow to next checkpoint (around the player)
        if (track && !P.done && P.cp < track.pts.length) {
          const p = track.pts[P.cp], sx = (P.x - camX) * z + W / 2, sy = (P.y - camY) * z + H / 2, a = Math.atan2(p.y - P.y, p.x - P.x), d = Math.hypot(p.x - P.x, p.y - P.y);
          if (d > 180) { ctx.save(); ctx.translate(sx + Math.cos(a) * 62, sy + Math.sin(a) * 62); ctx.rotate(a); ctx.fillStyle = '#22e4ff'; ctx.shadowColor = '#22e4ff'; ctx.shadowBlur = 12;
            ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill(); ctx.restore();
            ctx.font = '800 12px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#9ff3ff'; ctx.fillText(Math.round(d / 10) + 'm', sx + Math.cos(a) * 92, sy + Math.sin(a) * 92); }
        }
        // off-screen chasers
        for (const c of [...cops, ...cars]) {
          const sx = (c.x - camX) * z + W / 2, sy = (c.y - camY) * z + H / 2;
          if (sx > 0 && sx < W && sy > 0 && sy < H) continue;
          const a = Math.atan2(sy - H / 2, sx - W / 2), m = 26;
          const ex = clamp(W / 2 + Math.cos(a) * W, m, W - m), ey = clamp(H / 2 + Math.sin(a) * H, m + 70, H - m - (touchUI ? 110 : 0));
          ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.fillStyle = c.cop ? (Math.floor(time * 8) % 2 ? '#ff2b4a' : '#2b6bff') : c.remote ? '#ffe45c' : c.spec.c1;
          ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -9); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill(); ctx.restore();
        }
        // joystick
        if (joy.id !== null) {
          ctx.globalAlpha = 0.5; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 48, 0, TAU); ctx.stroke();
          const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.min(48, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
          ctx.fillStyle = '#22e4ff'; ctx.beginPath(); ctx.arc(joy.ox + Math.cos(a) * d, joy.oy + Math.sin(a) * d, 22, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
        } else if (touchUI && screen === 'play' && run.t < 6) { ctx.font = '800 13px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fillText('Drag here to steer ↗', W * 0.28, H - 60); }
        ctx.textBaseline = 'alphabetic';
      }
      function progressOf(c) { if (!track) return 0; if (c.done) return 1000 - c.time; const p = track.pts[Math.min(c.cp, track.pts.length - 1)]; return c.cp * 10 - Math.hypot(c.x - p.x, c.y - p.y) / 400; }
      function drawAttract() {
        const t = performance.now() / 1000;
        const ax = t * 60, ay = Math.sin(t * 0.12) * 300;
        ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(0.8, 0.8); ctx.translate(-ax, -ay);
        const { c0, c1, r0, r1 } = drawCity(ax, ay, 0.8);
        const blds = []; for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) for (const b of cell(cx, cy).b) blds.push(b);
        blds.sort((a, b) => Math.hypot(b.x - ax, b.y - ay) - Math.hypot(a.x - ax, a.y - ay));
        for (const b of blds) drawBuilding(b, ax, ay);
        ctx.restore();
      }

      // ── loop ──
      function loop(now) {
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
        if (screen === 'play') update(dt);
        draw();
      }
      menu();
      if (onlineOK() && window.ArcadiaNet.peekInvite && window.ArcadiaNet.peekInvite(ID)) goOnline();
      raf = requestAnimationFrame(loop);

      return {
        _dev: {
          net: () => ({ ready: net ? [...net.ready] : null, prepped: !!(net && net.prepped), game: net && net.game, seat: net && net.seat, started: !!(net && net.started), go: run && run.go, cp: P && P.cp, done: P && P.done, fins: net && Object.assign({}, net.fins), settled: !!(net && net.settled), screen, rival: cars && cars[0] && { x: Math.round(cars[0].x), y: Math.round(cars[0].y), name: cars[0].name } }),
          warp() { if (!P || !track || P.done || run.go > 0) return false; const c = track.pts[P.cp]; P.x = c.x; P.y = c.y; P.vx = P.vy = 0; return true; }
        },
        destroy() {
          destroyed = true;
          cancelAnimationFrame(raf);
          netSettle(null); netClose();
          window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('resize', onResize);
          document.removeEventListener('visibilitychange', onVis);
          canvas.removeEventListener('pointerdown', pd); canvas.removeEventListener('pointermove', pm); canvas.removeEventListener('pointerup', pu); canvas.removeEventListener('pointercancel', pu);
          try { if (engine) engine.o.stop(); if (AC) AC.close(); } catch { }
          persist(); root.innerHTML = '';
        }
      };
    }
  });
})();
