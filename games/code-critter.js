// Code Critter — ARCADIA kids zone. Teaches programming logic: sequencing, turns, loops, conditionals.
(() => {
  'use strict';
  /*CORE-START*/
  // Map legend: '#' wall, '.' floor, 'S' start, 'G' goal, '*' gem. d = start direction (0 up, 1 right, 2 down, 3 left).
  // sol notation: F forward, L left, R right, a = if wall turn left, b = if wall turn right, N(...) repeat (0 = until goal).
  const LEVELS = [
    { b: 0, name: 'Hello, Apple!', map: ['...', 'S*G', '...'], d: 1, par: 2, sol: 'FF', pal: 'F', tip: 'Tap ⬆️ to add a step, then press ▶ Run!' },
    { b: 0, name: 'Turn the Corner', map: ['S*.', '##.', '..G'], d: 1, par: 5, sol: 'FFRFF', pal: 'FLR', tip: '↪️ turns your critter to ITS right. Then ⬆️ walks that way.' },
    { b: 0, name: 'Up the Hill', map: ['.*G', '.#.', 'S..'], d: 0, par: 5, sol: 'FFRFF', pal: 'FLR', tip: 'Your critter is looking up. Can you find the short way?' },
    { b: 0, name: 'Left, Then Right', map: ['#..G', '#*##', '#.##', 'S...'], d: 1, par: 8, sol: 'FLFFFRFF', pal: 'FLR', tip: '↩️ turns left. You will need both turns here!' },
    { b: 0, name: 'Zig Zag Stairs', map: ['S.##', '#.*#', '##..', '###G'], d: 1, par: 11, sol: 'FRFLFRFLFRF', pal: 'FLR', tip: 'Step, turn, step, turn… do you spot a pattern?' },
    { b: 1, name: 'Loop Road', map: ['......', 'S*.*.G', '......'], d: 1, par: 2, sol: '5(F)', pal: 'FLRP', tip: '🔁 repeats the blocks inside it. Tap ×2 on the loop to change the number!' },
    { b: 1, name: 'Staircase', map: ['S.###', '#*.##', '##..#', '###*.', '####G'], d: 1, par: 5, sol: '4(FRFL)', pal: 'FLRP', tip: 'The same 4 moves happen again and again. Put them in a loop!' },
    { b: 1, name: 'Big Steps', map: ['S*.####', '##...##', '####*..', '######G'], d: 1, par: 6, sol: '3(FFRFL)', pal: 'FLRP', tip: 'Find the pattern for ONE step, then repeat it.' },
    { b: 1, name: 'Around the Pond', map: ['..*.G', '.###.', '.###.', '.###.', 'S###.'], d: 0, par: 5, sol: '4(F)R4(F)', pal: 'FLRP', tip: 'You can use more than one loop in a program.' },
    { b: 1, name: 'Castle Climb', map: ['G.##', '#*.#', '##..', '###S'], d: 0, par: 5, sol: '3(FLFR)', pal: 'FLRP', tip: 'Climb up and left. What repeats?' },
    { b: 1, name: 'Hairpin Bend', map: ['G.*...', '#####.', 'S.*...'], d: 1, par: 8, sol: '5(F)L2(F)L5(F)', pal: 'FLRP', tip: 'Long roads are easy with loops. Mind the U-turn!' },
    { b: 2, name: 'Wall Sensor', map: ['S..*.', '####.', '####.', '####*', '####G'], d: 1, par: 3, sol: '8(bF)', pal: 'FLRPab', tip: '"If wall ahead" only turns when a wall is right in front. Try it inside a loop!' },
    { b: 2, name: 'Spiral Shell', map: ['S..*.', '####.', '.*G#.', '.###.', '.....'], d: 1, par: 3, sol: '0(bF)', pal: 'FLRPab', tip: 'Tap the loop number past 9 to get ∞: it repeats until you reach the ⭐!' },
    { b: 2, name: 'Left-Hand Lane', map: ['.....S', '.#####', '.#G*..', '.####.', '.####.', '.*....'], d: 3, par: 3, sol: '0(aF)', pal: 'FLRPab', tip: 'This maze only ever turns one way. Which sensor block fits?' },
    { b: 2, name: 'Tricky Tunnels', map: ['...*...', '.##.##.', '.#.*.#.', '.#.#...', '...G.#.', '.#.###.', 'S#..*..'], d: 0, par: 3, sol: '0(bF)', pal: 'FLRPab', tip: 'Side tunnels are tricks! A smart program ignores them.' },
    { b: 2, name: 'Wrong Way Wally', map: ['S.*...', '#####.', '....#.', '.##G#.', '.####.', '...*..'], d: 2, par: 4, sol: 'L0(bF)', pal: 'FLRPab', tip: 'Your critter starts facing the wrong way. Fix that first!' },
    { b: 2, name: 'Grand Maze', map: ['.*.....S', '.###.###', '.#...*..', '.#.####.', '...#G.#.', '.#....#.', '.###.##.', '...*....'], d: 0, par: 3, sol: '0(aF)', pal: 'FLRPab', tip: 'The biggest maze yet. Can a tiny program solve it?' }
  ];
  const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  function parseLevel(L) {
    const P = { h: L.map.length, w: L.map[0].length, grid: L.map.map(r => r.split('')), gems: new Set(), sd: L.d };
    P.grid.forEach((row, r) => row.forEach((ch, c) => {
      if (ch === 'S') { P.sr = r; P.sc = c; } else if (ch === 'G') { P.gr = r; P.gc = c; } else if (ch === '*') P.gems.add(r * 100 + c);
    }));
    return P;
  }
  function parseSol(s) {
    let i = 0;
    const list = (end) => {
      const out = [];
      while (i < s.length && s[i] !== end) {
        if (/\d/.test(s[i])) { let n = ''; while (/\d/.test(s[i])) n += s[i++]; i++; const body = list(')'); i++; out.push({ t: 'P', n: +n, body }); } else out.push({ t: s[i++] });
      }
      return out;
    };
    return list(null);
  }
  function countBlocks(prog) { return prog.reduce((n, it) => n + 1 + (it.body ? countBlocks(it.body) : 0), 0); }
  function simulate(P, prog, cap = 400) {
    let r = P.sr, c = P.sc, d = P.sd, steps = 0, done = null;
    const ev = [], got = new Set();
    const open = (rr, cc) => rr >= 0 && cc >= 0 && rr < P.h && cc < P.w && P.grid[rr][cc] !== '#';
    const run = (list) => {
      for (const it of list) {
        if (done) return;
        if (++steps > cap) { done = 'cap'; return; }
        if (it.t === 'P') {
          const n = it.n || Infinity;
          for (let i = 0; i < n && !done && it.body.length; i++) {
            if (++steps > cap) { done = 'cap'; return; }
            ev.push({ k: 'loop', it, i: i + 1 }); run(it.body);
          }
        } else if (it.t === 'F') {
          const nr = r + DIRS[d][0], nc = c + DIRS[d][1];
          if (!open(nr, nc)) { ev.push({ k: 'bump', it, r, c, d }); done = 'bump'; return; }
          r = nr; c = nc;
          const key = r * 100 + c, gem = P.gems.has(key) && !got.has(key);
          if (gem) got.add(key);
          ev.push({ k: 'move', it, r, c, d, gem });
          if (r === P.gr && c === P.gc) { done = 'win'; return; }
        } else if (it.t === 'L' || it.t === 'R') {
          d = (d + (it.t === 'R' ? 1 : 3)) % 4; ev.push({ k: 'turn', it, r, c, d, dir: it.t === 'R' ? 1 : -1 });
        } else if (it.t === 'a' || it.t === 'b') {
          const wall = !open(r + DIRS[d][0], c + DIRS[d][1]);
          if (wall) d = (d + (it.t === 'b' ? 1 : 3)) % 4;
          ev.push({ k: 'check', it, r, c, d, wall, dir: it.t === 'b' ? 1 : -1 });
        }
      }
    };
    run(prog);
    return { ev, result: done || 'end', gems: got.size, r, c };
  }
  /*CORE-END*/

  const BLOCK = {
    F: { e: '⬆️', l: 'Forward', col: '#22c55e' }, L: { e: '↩️', l: 'Left', col: '#3b9cff' }, R: { e: '↪️', l: 'Right', col: '#3b9cff' },
    P: { e: '🔁', l: 'Repeat', col: '#ff9f1a' }, a: { e: '🧱↩️', l: 'If wall ↩', col: '#a463ff' }, b: { e: '🧱↪️', l: 'If wall ↪', col: '#a463ff' }
  };
  const THEMES = [
    { name: '🌱 Meadow', sub: 'Ages 5–7 · steps & turns', bg: ['#b8f5a1', '#6fd38b'], tile: ['#9be37f', '#8ad66f'], wall: '🌳', wallBg: '#4fae5a', goal: '🍎', page: 'linear-gradient(170deg,#c9f7ff,#b7f0c4 55%,#fff3b0)' },
    { name: '🏖️ Sandy Shore', sub: 'Ages 8–10 · loops', bg: ['#ffe7a8', '#ffc978'], tile: ['#ffe9b8', '#fbdc9c'], wall: '🪨', wallBg: '#d9a866', goal: '⭐', page: 'linear-gradient(170deg,#9ae6ff,#ffe9a8 60%,#ffc2a1)' },
    { name: '🚀 Space Maze', sub: 'Ages 11–12 · if-blocks', bg: ['#4c3c9e', '#2b2370'], tile: ['#6b5ad1', '#5e4cc4'], wall: '🧱', wallBg: '#2a1f66', goal: '⭐', page: 'linear-gradient(170deg,#2d1b69,#6a3fc8 55%,#ff7ac6)' }
  ];
  const CONCEPTS = {
    seq: ['📜', 'Sequences', 'You wrote programs!', 'Computers follow steps in order, one at a time.'],
    turn: ['↪️', 'Turning', 'You used turns!', 'Left and right depend on which way the critter faces.'],
    loop: ['🔁', 'Loops', 'You used loops!', 'A loop repeats blocks so programs stay short.'],
    cond: ['🧱', 'If-blocks', 'You used if-blocks!', 'Programs can make decisions: IF a wall is ahead, THEN turn.'],
    forever: ['♾️', 'Repeat until', 'You used repeat-until loops!', 'Loops can keep going until a goal is reached.']
  };
  const CHEERS = ['Amazing coding!', 'You did it!', 'Super programmer!', 'Brilliant!', 'Woohoo!', 'Critter is so happy!'];
  const css = `
.cc-root{position:absolute;inset:0;font-family:ui-rounded,"Nunito","Segoe UI Rounded","Trebuchet MS",system-ui,sans-serif;color:#2b2150;overflow:hidden;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.cc-scr{position:absolute;inset:0;display:flex;flex-direction:column}
.cc-btn{font:inherit;border:0;cursor:pointer;border-radius:18px;min-height:56px;min-width:56px;padding:0 18px;font-size:18px;font-weight:800;color:#fff;background:#7b5cff;box-shadow:0 5px 0 rgba(0,0,0,.22);transition:transform .12s cubic-bezier(.3,1.6,.5,1),filter .2s;touch-action:manipulation}
.cc-btn:active{transform:translateY(3px) scale(.96);box-shadow:0 2px 0 rgba(0,0,0,.22)}.cc-btn:disabled{filter:grayscale(.8) opacity(.5);cursor:default}
.cc-big{font-size:24px;min-height:68px;padding:0 34px;border-radius:24px;background:linear-gradient(180deg,#ffd23f,#ff9f1a);color:#5a2a00;box-shadow:0 7px 0 #c46a00,0 12px 30px rgba(255,140,0,.45)}
.cc-ghost{background:rgba(255,255,255,.75);color:#4b3a8f}
.cc-title{font-size:clamp(40px,11vw,74px);font-weight:900;color:#fff;text-shadow:0 5px 0 #6a3fc8,0 10px 24px rgba(80,30,160,.5);letter-spacing:1px;margin:0;line-height:1}
.cc-center{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:16px;text-align:center}
.cc-bob{animation:cc-bob 1.6s ease-in-out infinite}@keyframes cc-bob{50%{transform:translateY(-12px) rotate(-4deg)}}
.cc-pop{animation:cc-pop .55s cubic-bezier(.3,1.7,.5,1) both}@keyframes cc-pop{from{transform:scale(0);opacity:0}}
.cc-chips{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.cc-chip{font:inherit;font-weight:800;font-size:17px;min-height:56px;padding:0 18px;border-radius:999px;border:3px solid #fff;background:rgba(255,255,255,.35);color:#fff;cursor:pointer}
.cc-chip.on{background:#fff;color:#6a3fc8;transform:scale(1.08);box-shadow:0 6px 18px rgba(0,0,0,.2)}
.cc-top{display:flex;align-items:center;gap:10px;padding:8px 10px;flex:0 0 auto}
.cc-top h2{flex:1;margin:0;font-size:19px;font-weight:900;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cc-pill{background:rgba(255,255,255,.85);border-radius:999px;padding:8px 14px;font-weight:900;font-size:16px;white-space:nowrap}
.cc-mapscroll{flex:1;overflow-y:auto;overflow-x:hidden;position:relative;-webkit-overflow-scrolling:touch}
.cc-node{position:absolute;width:68px;height:68px;margin:-34px 0 0 -34px;border-radius:50%;border:4px solid #fff;font:inherit;font-size:24px;font-weight:900;color:#fff;cursor:pointer;box-shadow:0 6px 0 rgba(0,0,0,.2),0 10px 20px rgba(0,0,0,.15);transition:transform .2s cubic-bezier(.3,1.7,.5,1)}
.cc-node.sel{transform:scale(1.15)}.cc-node.lock{background:#c9c3dd!important;color:#8a83a8;cursor:default}
.cc-node .s{position:absolute;left:50%;top:70px;transform:translateX(-50%);font-size:13px;white-space:nowrap;letter-spacing:-2px}
.cc-node .cr{position:absolute;left:50%;top:-38px;transform:translateX(-50%);font-size:30px;animation:cc-bob 1.2s ease-in-out infinite}
.cc-band{position:absolute;left:12px;right:12px;text-align:center;font-weight:900;font-size:18px;color:#fff;background:rgba(43,33,80,.35);border-radius:16px;padding:6px}
.cc-band small{display:block;font-size:12px;opacity:.9;font-weight:700}
.cc-main{flex:1;display:flex;flex-direction:column;gap:8px;padding:0 10px 10px;min-height:0}
.cc-main.wide{flex-direction:row}
.cc-boardwrap{flex:1 1 auto;min-height:150px;position:relative;display:flex;align-items:center;justify-content:center}
.cc-board{position:absolute;inset:0;width:100%;height:100%}
.cc-panel{display:flex;flex-direction:column;gap:8px;flex:0 0 auto;min-width:0}
.cc-main.wide .cc-panel{width:min(460px,46%);justify-content:center}
.cc-msg{background:#fff;border-radius:16px;padding:9px 12px;font-weight:800;font-size:15px;line-height:1.3;min-height:22px;box-shadow:0 3px 0 rgba(0,0,0,.08);transition:background .3s}
.cc-msg.bad{background:#ffe1e1;color:#b3261e}.cc-msg.good{background:#dcffe4;color:#146c2e}
.cc-strip{display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start;background:rgba(255,255,255,.55);border:3px dashed rgba(90,60,180,.35);border-radius:18px;padding:8px;min-height:72px;max-height:150px;overflow-y:auto}
.cc-strip .hint{color:#7a6fa8;font-weight:800;font-size:14px;align-self:center;padding:0 6px}
.cc-blk{position:relative;font:inherit;border:0;white-space:nowrap;cursor:pointer;min-width:56px;height:56px;border-radius:14px;font-size:24px;color:#fff;box-shadow:0 4px 0 rgba(0,0,0,.25);padding:0 6px;transition:transform .15s cubic-bezier(.3,1.7,.5,1)}
.cc-blk i{position:absolute;top:2px;left:5px;font-size:10px;font-style:normal;font-weight:900;opacity:.85}
.cc-blk:disabled{filter:grayscale(.6) opacity(.55);cursor:default}
.cc-blk.act{transform:scale(1.18);outline:4px solid #ffe14d;z-index:2}.cc-blk.bad{outline:4px solid #ff3b3b;animation:cc-shake .4s}
@keyframes cc-shake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.cc-loop{display:flex;flex-wrap:wrap;gap:5px;align-items:center;background:rgba(255,159,26,.22);border:3px solid #ff9f1a;border-radius:16px;padding:4px;position:relative}
.cc-loop.open{border-style:dashed}
.cc-loop .slot{width:44px;height:48px;border-radius:12px;border:3px dashed #ff9f1a;animation:cc-blink 1s infinite}
@keyframes cc-blink{50%{opacity:.3}}
.cc-loop .x{position:absolute;top:-10px;right:-10px;width:28px;height:28px;border-radius:50%;border:0;background:#ff5b5b;color:#fff;font-weight:900;cursor:pointer;font-size:14px}
.cc-pal{display:flex;gap:6px;justify-content:center}
.cc-pal .cc-blk{height:64px;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;flex:1 1 0;max-width:96px;padding:0 2px;font-size:22px;white-space:nowrap}
.cc-pal .cc-blk.two{font-size:17px;letter-spacing:-2px}
.cc-pal .cc-blk span{font-size:10px;font-weight:900;white-space:nowrap;letter-spacing:0}
.cc-ctrls{display:flex;gap:6px}.cc-ctrls .cc-btn{padding:0 10px;font-size:22px}
.cc-run{flex:1;background:linear-gradient(180deg,#3ee07a,#16a34a)!important;font-size:22px!important}
.cc-run.stop{background:linear-gradient(180deg,#ff8a8a,#e5484d)!important}
.cc-pulse{animation:cc-pulse 1s infinite}@keyframes cc-pulse{50%{transform:scale(1.12);box-shadow:0 0 0 8px rgba(255,210,63,.5)}}
.cc-ov{position:absolute;inset:0;background:rgba(30,15,70,.45);display:flex;align-items:center;justify-content:center;padding:16px;z-index:5}
.cc-card{background:#fff;border-radius:28px;padding:22px;max-width:440px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.35);animation:cc-pop .5s cubic-bezier(.3,1.6,.5,1);max-height:94%;overflow-y:auto}
.cc-card h3{margin:4px 0 8px;font-size:28px;font-weight:900;color:#6a3fc8}
.cc-stars{font-size:48px;letter-spacing:4px}.cc-stars b{display:inline-block;animation:cc-pop .6s cubic-bezier(.3,1.8,.5,1) both}
.cc-row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px}
.cc-con{display:flex;gap:10px;align-items:center;text-align:left;background:#f3eeff;border-radius:16px;padding:10px;margin:8px 0}
.cc-con b{font-size:30px}.cc-con div{font-size:14px;font-weight:700;color:#4b3a8f}.cc-con strong{font-size:17px;color:#2b2150;display:block}
`;

  ArcadeGames.register({
    id: 'code-critter', title: 'Code Critter', zone: 'kids', icon: '🤖', color: '#22c55e',
    tagline: 'Snap code blocks together to guide your critter home!',
    learns: 'Coding logic: sequences, loops & if-blocks',
    create(root, api) {
      const offs = [];
      const on = (t, e, f, o) => { t.addEventListener(e, f, o); offs.push(() => t.removeEventListener(e, f, o)); };
      const el = (tag, cls, html, parent) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; if (parent) parent.appendChild(n); return n; };
      const crit = (api.character && api.character.emoji) || '🐞', critCol = (api.character && api.character.color) || '#ff7a1a';
      const wrap = el('div', 'cc-root', null, root);
      el('style', null, css, wrap);
      const fx = el('canvas', null, null, wrap);
      fx.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:9';
      const fxc = fx.getContext('2d');
      const save = Object.assign({ band: 0, unlocked: 0, rec: {}, best: 0 }, api.storage.get('save', {}) || {});
      const store = () => api.storage.set('save', save);
      const bandStart = [0, LEVELS.findIndex(l => l.b === 1), LEVELS.findIndex(l => l.b === 2)];

      let raf = 0, last = 0, clock = 0, paused = false, screen = 'start', scr = null, timers = [], parts = [];
      const later = (ms, fn) => timers.push({ at: clock + ms, fn });
      let round = null, keyMap = null;

      // ---------- confetti / particles ----------
      function sizeFx() { const d = devicePixelRatio || 1; fx.width = wrap.clientWidth * d; fx.height = wrap.clientHeight * d; fxc.setTransform(d, 0, 0, d, 0, 0); }
      function confetti(n = 90) {
        const W = wrap.clientWidth, cols = ['#ff5bb5', '#ffd23f', '#3ee07a', '#3b9cff', '#a463ff', '#ff8a3d'];
        for (let i = 0; i < n; i++) parts.push({ x: W / 2 + (Math.random() - .5) * W * .4, y: wrap.clientHeight * .35, vx: (Math.random() - .5) * 13, vy: -Math.random() * 13 - 4, g: .32, life: 1, dec: .006 + Math.random() * .006, s: 6 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - .5) * .4, col: cols[i % cols.length] });
      }
      function sparkle(x, y, col, n = 14, txt) {
        for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n; parts.push({ x, y, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, g: .05, life: 1, dec: .03, s: 5, rot: 0, vr: .2, col, star: true }); }
        if (txt) parts.push({ x, y, vx: 0, vy: -1.2, g: 0, life: 1, dec: .015, txt, col });
      }
      function drawFx() {
        if (!parts.length && !fx._dirty) return;
        fxc.clearRect(0, 0, fx.width, fx.height); fx._dirty = parts.length > 0;
        parts = parts.filter(p => p.life > 0);
        for (const p of parts) {
          p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.rot += p.vr; p.life -= p.dec;
          fxc.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5));
          if (p.txt) { fxc.font = '900 22px system-ui'; fxc.textAlign = 'center'; fxc.fillStyle = '#fff'; fxc.strokeStyle = p.col; fxc.lineWidth = 5; fxc.strokeText(p.txt, p.x, p.y); fxc.fillText(p.txt, p.x, p.y); continue; }
          fxc.save(); fxc.translate(p.x, p.y); fxc.rotate(p.rot); fxc.fillStyle = p.col;
          if (p.star) { fxc.beginPath(); for (let k = 0; k < 4; k++) { fxc.rotate(Math.PI / 2); fxc.lineTo(0, -p.s); fxc.lineTo(p.s * .25, -p.s * .25); } fxc.fill(); } else fxc.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
          fxc.restore();
        }
        fxc.globalAlpha = 1;
      }

      function setScreen(name, build) {
        if (scr) scr.remove();
        screen = name; keyMap = null;
        scr = el('div', 'cc-scr', null, wrap);
        wrap.insertBefore(scr, fx);
        build(scr);
      }
      const btn = (cls, html, fn, parent) => { const b = el('button', cls, html, parent); b.onclick = (e) => { e.stopPropagation(); api.sfx('click'); fn(); }; return b; };

      // ---------- START ----------
      function showStart() {
        setScreen('start', (s) => {
          s.style.background = 'linear-gradient(160deg,#7b5cff,#ff6fb5 60%,#ffb86b)';
          const c = el('div', 'cc-center', null, s);
          el('div', 'cc-bob', `<span style="font-size:84px;filter:drop-shadow(0 8px 0 rgba(0,0,0,.15))">${crit}</span><span style="font-size:48px">🍎</span>`, c);
          el('h1', 'cc-title cc-pop', 'Code Critter', c);
          el('div', null, '<b style="color:#fff;font-size:18px;text-shadow:0 2px 0 rgba(0,0,0,.2)">Snap blocks into a program, press ▶ and guide your critter to the treat!</b>', c);
          el('div', null, '<b style="color:#fff;opacity:.9">How old is the coder?</b>', c);
          const chips = el('div', 'cc-chips', null, c);
          const pick = (i) => { save.band = i; save.unlocked = Math.max(save.unlocked, bandStart[i]); store(); [...chips.children].forEach((ch, k) => ch.classList.toggle('on', k === i)); };
          ['5–7', '8–10', '11–12'].forEach((t, i) => { const b = btn('cc-chip' + (save.band === i ? ' on' : ''), 'Age ' + t, () => pick(i), chips); });
          btn('cc-btn cc-big cc-pop', '▶ Tap to start', () => { pick(save.band); showMap(); }, c);
          btn('cc-btn cc-ghost', '🏠 Exit', () => api.exit(), c);
          keyMap = (k) => { if (k === ' ' || k === 'Enter') { pick(save.band); showMap(); } else if ('123'.includes(k)) pick(+k - 1); };
        });
      }

      // ---------- MAP ----------
      let mapSel = 0;
      function showMap() {
        if (!round) round = { solved: 0, stars: 0, gems: 0, score: 0, concepts: new Set(['seq']), names: [] };
        mapSel = Math.min(save.unlocked, LEVELS.length - 1);
        setScreen('map', (s) => {
          s.style.background = 'linear-gradient(180deg,#8fd8ff,#b28bff 50%,#ff9ccf)';
          const top = el('div', 'cc-top', null, s);
          btn('cc-btn cc-ghost', '←', showStart, top);
          el('h2', null, '<span style="color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.25)">Pick a level</span>', top);
          const total = Object.values(save.rec).reduce((n, r) => n + r.s, 0);
          el('div', 'cc-pill', '⭐ ' + total, top);
          const sc = el('div', 'cc-mapscroll', null, s);
          const inner = el('div', null, null, sc); inner.style.position = 'relative';
          const W = sc.clientWidth || wrap.clientWidth, amp = Math.min(120, W * .28);
          const pts = []; let y = 20, nodes = [];
          LEVELS.forEach((L, i) => {
            if (i === 0 || L.b !== LEVELS[i - 1].b) { const bh = el('div', 'cc-band', THEMES[L.b].name + '<small>' + THEMES[L.b].sub + '</small>', inner); bh.style.top = y + 'px'; y += 140; }
            const x = W / 2 + Math.sin(i * 1.05) * amp; pts.push([x, y]);
            const lock = i > save.unlocked, rec = save.rec[i];
            const n = btn('cc-node' + (lock ? ' lock' : ''), lock ? '🔒' : String(i + 1), () => { if (!lock) startLevel(i); }, inner);
            n.style.left = x + 'px'; n.style.top = y + 'px';
            n.style.background = ['linear-gradient(180deg,#4ade80,#16a34a)', 'linear-gradient(180deg,#ffc94a,#ff8a1a)', 'linear-gradient(180deg,#a78bfa,#6d28d9)'][L.b];
            if (rec) el('span', 's', '⭐'.repeat(rec.s) + '☆'.repeat(3 - rec.s), n);
            if (i === mapSel) el('span', 'cr', crit, n);
            nodes.push(n); y += 104;
          });
          inner.style.height = (y + 20) + 'px';
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('width', W); svg.setAttribute('height', y); svg.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
          let d = ''; pts.forEach((p, i) => { d += (i ? ' Q ' + ((pts[i - 1][0] + p[0]) / 2 + (i % 2 ? 40 : -40)) + ' ' + ((pts[i - 1][1] + p[1]) / 2) + ' ' : 'M ') + p[0] + ' ' + p[1]; });
          svg.innerHTML = `<path d="${d}" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-dasharray="2 20" opacity=".9"/>`;
          inner.insertBefore(svg, inner.firstChild);
          const mark = () => nodes.forEach((n, i) => n.classList.toggle('sel', i === mapSel));
          mark();
          sc.scrollTop = Math.max(0, pts[mapSel][1] - sc.clientHeight / 2);
          keyMap = (k) => {
            if (k === ' ' || k === 'Enter') startLevel(mapSel);
            else if (k === 'ArrowDown' || k === 'ArrowRight') { mapSel = Math.min(save.unlocked, mapSel + 1); mark(); }
            else if (k === 'ArrowUp' || k === 'ArrowLeft') { mapSel = Math.max(0, mapSel - 1); mark(); }
            else if (k === 'Escape') showStart();
          };
        });
      }

      // ---------- PLAY ----------
      let G = null; // current level state
      function startLevel(idx) {
        const L = LEVELS[idx], P = parseLevel(L), T = THEMES[L.b];
        G = { idx, L, P, T, prog: [], openLoop: null, run: null, fails: 0, hint: 0, fast: false, trail: [], bubble: null, gemsGot: new Set(), shake: 0,
          cr: { r: P.sr, c: P.sc, a: P.sd * Math.PI / 2 - Math.PI / 2, fr: P.sr, fc: P.sc, fa: 0, t: 1, dur: 1, kind: 'idle' } };
        G.cr.fa = G.cr.a;
        setScreen('play', (s) => {
          s.style.background = T.page;
          const top = el('div', 'cc-top', null, s);
          btn('cc-btn cc-ghost', '←', () => { G = null; showMap(); }, top);
          el('h2', null, `<span style="color:${L.b === 2 ? '#fff' : '#2b2150'}">${idx + 1}. ${L.name}</span>`, top);
          G.gemPill = el('div', 'cc-pill', '', top);
          const main = el('div', 'cc-main', null, s);
          G.main = main;
          const bw = el('div', 'cc-boardwrap', null, main);
          G.cv = el('canvas', 'cc-board', null, bw); G.ctx = G.cv.getContext('2d');
          const panel = el('div', 'cc-panel', null, main);
          G.msg = el('div', 'cc-msg', '💡 ' + L.tip, panel);
          G.strip = el('div', 'cc-strip', null, panel);
          G.pal = el('div', 'cc-pal', null, panel);
          const ctr = el('div', 'cc-ctrls', null, panel);
          G.bUndo = btn('cc-btn cc-ghost', '⌫', undo, ctr); G.bUndo.title = 'Undo';
          G.bClear = btn('cc-btn cc-ghost', '🗑️', () => { if (G.run) return; G.prog = []; G.openLoop = null; resetCritter(); renderProg(); }, ctr);
          G.bHint = btn('cc-btn cc-ghost', '💡', showHint, ctr);
          G.bSpeed = btn('cc-btn cc-ghost', '🐢', () => { G.fast = !G.fast; G.bSpeed.textContent = G.fast ? '🐇' : '🐢'; }, ctr);
          G.bRun = btn('cc-btn cc-run', '▶ Run', () => (G.run ? stopRun() : startRun()), ctr);
          layoutPlay(); renderPal(); renderProg(); updGems();
          keyMap = (k) => {
            if (G.over) { if (k === ' ' || k === 'Enter') G.over(); return; }
            if (k === ' ' || k === 'Enter') G.run ? stopRun() : startRun();
            else if (G.run) return;
            else if (k === 'ArrowUp') addBlock('F');
            else if (k === 'ArrowLeft' && L.pal.includes('L')) addBlock('L');
            else if (k === 'ArrowRight' && L.pal.includes('R')) addBlock('R');
            else if ((k === 'r' || k === 'ArrowDown') && L.pal.includes('P')) G.openLoop ? closeLoop() : addBlock('P');
            else if (k === 'Backspace') undo();
            else if (k === 'h') showHint();
            else if (k === 'Escape') { G = null; showMap(); }
          };
        });
      }
      function layoutPlay() { if (G && G.main) G.main.classList.toggle('wide', wrap.clientWidth > 700 && wrap.clientWidth > wrap.clientHeight * 1.05); }
      function updGems() { const n = G.P.gems.size; G.gemPill.style.display = n ? '' : 'none'; G.gemPill.textContent = '💎 ' + G.gemsGot.size + '/' + n; }
      function say(text, cls) { G.msg.className = 'cc-msg' + (cls ? ' ' + cls : ''); G.msg.innerHTML = text; }
      function renderPal() {
        G.pal.innerHTML = '';
        for (const t of G.L.pal) {
          if (t === 'P' && G.openLoop) { const b = btn('cc-blk', '✅<span>End loop</span>', closeLoop, G.pal); b.style.background = '#ff9f1a'; continue; }
          const B = BLOCK[t], b = btn('cc-blk' + (t === 'a' || t === 'b' ? ' two' : ''), `<div>${B.e}</div><span>${B.l}</span>`, () => addBlock(t), G.pal);
          b.style.background = B.col; b.disabled = !!G.run;
        }
      }
      function addBlock(t) {
        if (G.run) return;
        if (countBlocks(G.prog) >= 24) { say('🧺 That is a LOT of blocks! Try a 🔁 loop to make it shorter.', 'bad'); return; }
        resetCritter();
        if (t === 'P') { if (G.openLoop) return; const it = { t: 'P', n: 2, body: [] }; G.prog.push(it); G.openLoop = it; say('🔁 Now tap the blocks that go <b>inside</b> the loop, then ✅ End loop. Tap the ×2 to change it.'); }
        else (G.openLoop ? G.openLoop.body : G.prog).push({ t });
        api.sfx('pop'); renderProg(); renderPal();
      }
      function closeLoop() { G.openLoop = null; renderProg(); renderPal(); api.sfx('click'); }
      function undo() {
        if (G.run) return;
        resetCritter();
        const lastIt = G.prog[G.prog.length - 1];
        if (!lastIt) return;
        if (lastIt.t === 'P') { if (G.openLoop !== lastIt) G.openLoop = lastIt; else if (lastIt.body.length) lastIt.body.pop(); else { G.prog.pop(); G.openLoop = null; } }
        else G.prog.pop();
        api.sfx('pop'); renderProg(); renderPal();
      }
      function renderProg() {
        const S = G.strip; S.innerHTML = ''; G.elOf = new Map(); let num = 0;
        const mk = (it, parent, list) => {
          num++;
          if (it.t === 'P') {
            const box = el('div', 'cc-loop' + (G.openLoop === it ? ' open' : ''), null, parent);
            const h = btn('cc-blk', `<i>${num}</i><u style="text-decoration:none">🔁×${it.n || '∞'}</u>`, () => { if (G.run) return; const max = G.L.b === 2 ? 10 : 9; let n = (it.n || 10) + 1; if (n > max) n = 2; it.n = n === 10 ? 0 : n; resetCritter(); renderProg(); }, box);
            h.style.background = BLOCK.P.col; G.elOf.set(it, h);
            it.body.forEach(ch => mk(ch, box, it.body));
            if (G.openLoop === it) el('div', 'slot', null, box);
            const x = btn('x', '✕', () => { if (G.run) return; list.splice(list.indexOf(it), 1); if (G.openLoop === it) G.openLoop = null; resetCritter(); renderProg(); renderPal(); }, box);
            return;
          }
          const B = BLOCK[it.t], b = btn('cc-blk', `<i>${num}</i>${B.e}`, () => { if (G.run) return; list.splice(list.indexOf(it), 1); resetCritter(); api.sfx('pop'); renderProg(); }, parent);
          b.style.background = B.col; G.elOf.set(it, b);
        };
        G.prog.forEach(it => mk(it, S, G.prog));
        if (!G.prog.length) el('span', 'hint', 'Tap the blocks below to build your program ⬇️', S);
        S.scrollTop = S.scrollHeight;
        G.bRun.disabled = !G.prog.length && !G.run;
      }
      function solText(prog) { return prog.map(it => it.t === 'P' ? `🔁×${it.n || '∞'} ( ${solText(it.body)} )` : BLOCK[it.t].e).join(' '); }
      function showHint() {
        if (G.run) return;
        G.hint++; G.bHint.classList.remove('cc-pulse');
        const sol = parseSol(G.L.sol);
        if (G.hint === 1) say('💡 Try starting with: <b>' + solText(sol.slice(0, Math.max(1, Math.ceil(sol.length / 3)))) + '</b> …');
        else say('💡 One answer is: <b>' + solText(sol) + '</b>');
        api.sfx('power');
      }
      function resetCritter() {
        const P = G.P, cr = G.cr;
        Object.assign(cr, { r: P.sr, c: P.sc, a: P.sd * Math.PI / 2 - Math.PI / 2, t: 1, kind: 'idle' }); cr.fr = cr.r; cr.fc = cr.c; cr.fa = cr.a;
        G.trail = []; G.gemsGot = new Set(); G.bubble = null; updGems();
        if (G.elOf) G.elOf.forEach(b => b.classList.remove('act', 'bad'));
      }
      function startRun() {
        if (!G.prog.length || G.run) return;
        G.openLoop = null; resetCritter(); renderProg();
        const sim = simulate(G.P, G.prog);
        G.run = { sim, i: 0, wait: 300 };
        const n = sim.ev.length; G.run.speed = n > 36 ? Math.max(.25, 36 / n) : 1;
        G.bRun.textContent = '⏹ Stop'; G.bRun.classList.add('stop');
        say('🏃 Running your program…'); api.sfx('whoosh'); renderPal();
        [G.bUndo, G.bClear, G.bHint].forEach(b => b.disabled = true);
      }
      function stopRun(keep) {
        G.run = null; G.bRun.textContent = '▶ Run'; G.bRun.classList.remove('stop');
        [G.bUndo, G.bClear, G.bHint].forEach(b => b.disabled = false);
        G.elOf.forEach((b, it) => { const u = it.t === 'P' && b.querySelector('u'); if (u) u.textContent = '🔁×' + (it.n || '∞'); });
        if (!keep) { resetCritter(); say('💡 ' + G.L.tip); }
        renderPal();
      }
      function cellXY(r, c) { const b = G.geo; return [b.ox + (c + .5) * b.cs, b.oy + (r + .5) * b.cs]; }
      function applyEvent(e) {
        const cr = G.cr, R = G.run;
        G.elOf.forEach(b => b.classList.remove('act'));
        const b = G.elOf.get(e.it); if (b) { b.classList.add('act'); b.scrollIntoView && b.scrollIntoView({ block: 'nearest' }); }
        const sp = R.speed * (G.fast ? .5 : 1);
        cr.fr = cr.r; cr.fc = cr.c; cr.fa = cr.a; cr.t = 0; G.bubble = null;
        if (e.k === 'loop') { const u = b && b.querySelector('u'); if (u) u.textContent = '🔁' + e.i + (e.it.n ? '/' + e.it.n : ''); R.wait = 140 * sp; cr.kind = 'idle'; cr.dur = 1; }
        else if (e.k === 'move') { G.trail.push([cr.r, cr.c]); cr.r = e.r; cr.c = e.c; cr.kind = 'move'; cr.dur = 300 * sp; R.wait = 380 * sp; api.sfx('click');
          if (e.gem) { G.gemsGot.add(e.r * 100 + e.c); updGems(); later(cr.dur, () => { const [x, y] = cellXY(e.r, e.c); const bb = G.cv.getBoundingClientRect(), wb = wrap.getBoundingClientRect(); sparkle(x + bb.left - wb.left, y + bb.top - wb.top, '#5ad1ff', 16, '+💎'); api.sfx('coin'); }); } }
        else if (e.k === 'turn') { cr.a += e.dir * Math.PI / 2; cr.kind = 'turn'; cr.dur = 260 * sp; R.wait = 320 * sp; api.sfx('whoosh'); }
        else if (e.k === 'check') { if (e.wall) cr.a += e.dir * Math.PI / 2; cr.kind = e.wall ? 'turn' : 'idle'; cr.dur = 260 * sp; G.bubble = { t: e.wall ? '🧱!' : '👀✓', at: clock }; R.wait = (e.wall ? 360 : 160) * sp; }
        else if (e.k === 'bump') { cr.kind = 'bump'; cr.dur = 420; R.wait = 500; api.sfx('hit'); api.haptic(60); G.shake = 8; if (b) b.classList.add('bad'); }
      }
      function finishRun() {
        const sim = G.run.sim, P = G.P;
        if (sim.result === 'win') return winLevel(sim);
        G.fails++;
        let last = null; for (let i = sim.ev.length - 1; i >= 0 && !last; i--) if (sim.ev[i].k === 'bump') last = sim.ev[i];
        let num = 0, failNum = 0; const walk = (l) => l.forEach(it => { num++; if (last && it === last.it) failNum = num; if (it.body) walk(it.body); }); walk(G.prog);
        stopRun(true);
        if (sim.result === 'bump') {
          const wallName = { '🌳': 'tree', '🪨': 'rock', '🧱': 'wall' }[G.T.wall];
          const nr = sim.r + DIRS[last.d][0], nc = sim.c + DIRS[last.d][1], edge = nr < 0 || nc < 0 || nr >= P.h || nc >= P.w;
          say(`🙈 Oops! Step ${failNum} bumps the ${edge ? 'edge' : wallName} — try a turn first!`, 'bad');
        } else if (sim.result === 'cap') say('😵 Your critter got dizzy going round and round! Check your loop.', 'bad');
        else { const dist = Math.abs(sim.r - P.gr) + Math.abs(sim.c - P.gc); say(`🤔 So close! Your critter stopped ${dist} step${dist > 1 ? 's' : ''} away from the ${G.T.goal}. Add more blocks!`, 'bad'); }
        api.sfx('pop');
        if (G.fails >= 2 && G.hint < 2) { G.bHint.classList.add('cc-pulse'); G.msg.innerHTML += ' <br>Need a clue? Tap 💡'; }
      }
      function winLevel(sim) {
        stopRun(true);
        const used = countBlocks(G.prog), par = G.L.par, stars = used <= par ? 3 : used <= par + 2 ? 2 : 1, gems = sim.gems;
        const idx = G.idx, prev = save.rec[idx] || { s: 0, g: 0 };
        save.rec[idx] = { s: Math.max(prev.s, stars), g: Math.max(prev.g, gems) };
        save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length - 1, idx + 1)); store();
        const walk = (l) => l.forEach(it => { if ('LR'.includes(it.t)) round.concepts.add('turn'); if (it.t === 'P') { round.concepts.add('loop'); if (!it.n) round.concepts.add('forever'); walk(it.body); } if ('ab'.includes(it.t)) round.concepts.add('cond'); }); walk(G.prog);
        round.solved++; round.stars += stars; round.gems += gems; round.score += stars * 100 + gems * 40 + 50; round.names.push(G.L.name);
        api.progress('correct_answers', 1);
        api.sfx('win'); api.haptic(40); confetti(110);
        say('🎉 ' + CHEERS[Math.floor(Math.random() * CHEERS.length)], 'good');
        later(700, () => {
          if (!G) return;
          const ov = el('div', 'cc-ov', null, scr), card = el('div', 'cc-card', null, ov);
          el('div', null, `<div style="font-size:60px" class="cc-bob">${crit}${G.T.goal}</div>`, card);
          el('h3', null, 'Level solved!', card);
          el('div', 'cc-stars', [0, 1, 2].map(i => `<b style="animation-delay:${.15 + i * .2}s">${i < stars ? '⭐' : '☆'}</b>`).join(''), card);
          el('p', null, `<b>You used ${used} block${used > 1 ? 's' : ''}.</b> ${stars === 3 ? 'That is the shortest program! 🏆' : `Can you do it in ${par}? Shorter = more stars!`}${gems ? `<br>💎 ${gems} bonus gem${gems > 1 ? 's' : ''}!` : ''}`, card);
          const row = el('div', 'cc-row', null, card), hasNext = idx + 1 < LEVELS.length;
          const done = round.solved >= 3 || !hasNext;
          const primary = done ? () => endRound() : () => startLevel(idx + 1);
          btn('cc-btn cc-big', done ? '🏁 See my round' : 'Next level ▶', primary, row);
          btn('cc-btn cc-ghost', '🔄 Try shorter', () => { ov.remove(); G.over = null; resetCritter(); say('✂️ Can you make the program shorter?'); }, row);
          if (!done) btn('cc-btn cc-ghost', '🏁 Done for now', endRound, row);
          G.over = primary;
          for (let i = 0; i < stars; i++) later(300 + i * 200, () => api.sfx('coin'));
        });
      }

      // ---------- ROUND END ----------
      function endRound() {
        const R = round; round = null; G = null;
        const bestC = ['forever', 'cond', 'loop', 'turn', 'seq'].find(k => R.concepts.has(k));
        const coins = 10 + R.stars * 8 + R.gems * 4, xp = 20 + R.solved * 25 + R.stars * 5;
        api.reward({ coins, xp, reason: 'Code Critter: ' + R.solved + ' level' + (R.solved > 1 ? 's' : '') + ' solved' });
        api.progress('rounds', 1);
        const rep = api.reportScore(R.score) || {};
        save.best = Math.max(save.best || 0, R.score, rep.best || 0); store();
        api.sfx('level'); confetti(140);
        setScreen('end', (s) => {
          s.style.background = 'linear-gradient(160deg,#7b5cff,#ff6fb5 60%,#ffb86b)';
          const ov = el('div', 'cc-ov', null, s); ov.style.background = 'transparent';
          const card = el('div', 'cc-card', null, ov);
          el('div', null, `<div class="cc-bob" style="font-size:56px">${crit}🎓</div>`, card);
          el('h3', null, `${CONCEPTS[bestC][2]} ${CONCEPTS[bestC][0]}`, card);
          el('p', null, `<b>${R.solved} level${R.solved > 1 ? 's' : ''} solved · ⭐ ${R.stars} · 💎 ${R.gems}</b><br>Score <b>${R.score}</b> · Best <b>${save.best}</b>${rep.isNewBest ? ' 🏆 New best!' : ''}`, card);
          el('div', null, '<b style="color:#6a3fc8">What you practised:</b>', card);
          ['seq', 'turn', 'loop', 'cond', 'forever'].filter(k => R.concepts.has(k)).forEach(k => el('div', 'cc-con', `<b>${CONCEPTS[k][0]}</b><div><strong>${CONCEPTS[k][1]}</strong>${CONCEPTS[k][3]}</div>`, card));
          const row = el('div', 'cc-row', null, card);
          btn('cc-btn cc-big', '▶ Play again', showMap, row);
          btn('cc-btn cc-ghost', '🏠 Exit', () => api.exit(), row);
          keyMap = (k) => { if (k === ' ' || k === 'Enter') showMap(); };
        });
      }

      // ---------- BOARD RENDER ----------
      function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
      const ease = (p) => 1 - Math.pow(1 - p, 3), back = (p) => { const c = 1.7; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
      function drawBoard(dt) {
        const cv = G.cv, ctx = G.ctx, d = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
        if (!W || !H) return;
        if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
        ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
        const P = G.P, T = G.T, pad = 10, cs = Math.floor(Math.min((W - pad * 2) / P.w, (H - pad * 2) / P.h, 112));
        const bw = cs * P.w, bh = cs * P.h, ox = (W - bw) / 2, oy = (H - bh) / 2;
        G.geo = { ox, oy, cs };
        if (G.shake > 0) { ctx.translate((Math.random() - .5) * G.shake, (Math.random() - .5) * G.shake); G.shake *= .85; if (G.shake < .3) G.shake = 0; }
        const g = ctx.createLinearGradient(0, oy, 0, oy + bh); g.addColorStop(0, T.bg[0]); g.addColorStop(1, T.bg[1]);
        ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(ctx, ox - 8, oy - 2, bw + 16, bh + 16, 22); ctx.fill();
        ctx.fillStyle = g; rr(ctx, ox - 8, oy - 8, bw + 16, bh + 16, 22); ctx.fill();
        const t = clock / 1000;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let r = 0; r < P.h; r++) for (let c = 0; c < P.w; c++) {
          const x = ox + c * cs, y = oy + r * cs, ch = P.grid[r][c];
          if (ch === '#') { ctx.fillStyle = T.wallBg; rr(ctx, x + 2, y + 2, cs - 4, cs - 4, cs * .2); ctx.fill(); ctx.font = `${cs * .62}px system-ui`; ctx.fillText(T.wall, x + cs / 2, y + cs / 2 + 1); continue; }
          ctx.fillStyle = T.tile[(r + c) % 2]; rr(ctx, x + 2, y + 2, cs - 4, cs - 4, cs * .2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(ctx, x + 4, y + 4, cs - 8, (cs - 8) * .4, cs * .15); ctx.fill();
        }
        // trail
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        for (const [r, c] of G.trail) { ctx.beginPath(); ctx.arc(ox + (c + .5) * cs, oy + (r + .5) * cs, cs * .08, 0, 7); ctx.fill(); }
        // gems & goal
        P.gems.forEach(k => { if (G.gemsGot.has(k)) return; const r = Math.floor(k / 100), c = k % 100, s = 1 + Math.sin(t * 4 + k) * .08; ctx.save(); ctx.translate(ox + (c + .5) * cs, oy + (r + .5) * cs); ctx.scale(s, s); ctx.font = `${cs * .45}px system-ui`; ctx.fillText('💎', 0, 0); ctx.restore(); });
        const gx = ox + (P.gc + .5) * cs, gy = oy + (P.gr + .5) * cs + Math.sin(t * 3) * cs * .05;
        const gl = ctx.createRadialGradient(gx, gy, 1, gx, gy, cs * .55); gl.addColorStop(0, 'rgba(255,240,120,.9)'); gl.addColorStop(1, 'rgba(255,240,120,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(gx, gy, cs * .55, 0, 7); ctx.fill();
        ctx.font = `${cs * .6}px system-ui`; ctx.fillText(T.goal, gx, gy);
        // critter
        const cr = G.cr; cr.t = Math.min(cr.dur, cr.t + dt); const p = cr.t / cr.dur;
        let cR = cr.r, cC = cr.c, cA = cr.a, hop = 0;
        if (cr.kind === 'move') { const e = back(p); cR = cr.fr + (cr.r - cr.fr) * e; cC = cr.fc + (cr.c - cr.fc) * e; hop = Math.sin(Math.min(1, p) * Math.PI) * cs * .18; }
        if (cr.kind === 'turn') cA = cr.fa + (cr.a - cr.fa) * back(p);
        if (cr.kind === 'bump') { const k = Math.sin(p * Math.PI) * .28; cR += Math.sin(cr.a) * k; cC += Math.cos(cr.a) * k; }
        const x = ox + (cC + .5) * cs, y = oy + (cR + .5) * cs - hop + (cr.kind === 'idle' && !G.run ? Math.sin(t * 3) * cs * .03 : 0);
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(ox + (cC + .5) * cs, oy + (cR + .5) * cs + cs * .3, cs * .3, cs * .09, 0, 0, 7); ctx.fill();
        const glow = ctx.createRadialGradient(x, y, 2, x, y, cs * .48); glow.addColorStop(0, critCol); glow.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = .6; ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, cs * .48, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
        ctx.save(); ctx.translate(x, y); ctx.rotate(cA);
        ctx.fillStyle = '#fff'; ctx.strokeStyle = critCol; ctx.lineWidth = Math.max(2, cs * .04);
        ctx.beginPath(); ctx.moveTo(cs * .48, 0); ctx.lineTo(cs * .32, -cs * .12); ctx.lineTo(cs * .32, cs * .12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        ctx.font = `${cs * .58}px system-ui`; ctx.fillText(crit, x, y + 2);
        if (G.bubble) {
          const a = Math.min(1, (clock - G.bubble.at) / 120); ctx.globalAlpha = a; ctx.fillStyle = '#fff';
          rr(ctx, x - cs * .42, y - cs * 1.05, cs * .84, cs * .42, cs * .15); ctx.fill(); ctx.font = `900 ${cs * .24}px system-ui`; ctx.fillStyle = '#2b2150'; ctx.fillText(G.bubble.t, x, y - cs * .84); ctx.globalAlpha = 1;
        }
      }
      function stepRun(dt) {
        const R = G.run; if (!R) return;
        R.wait -= dt; if (R.wait > 0) return;
        if (R.i < R.sim.ev.length) applyEvent(R.sim.ev[R.i++]);
        else finishRun();
      }

      function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(50, now - (last || now)); last = now;
        if (paused) return;
        clock += dt;
        if (timers.length) { const due = timers.filter(x => x.at <= clock); timers = timers.filter(x => x.at > clock); due.forEach(x => x.fn()); }
        if (screen === 'play' && G && G.cv) { stepRun(dt); if (G && G.cv) drawBoard(dt); }
        drawFx();
      }
      on(window, 'resize', () => { sizeFx(); if (screen === 'play') layoutPlay(); if (screen === 'map') showMap(); });
      on(document, 'visibilitychange', () => { paused = document.hidden; last = 0; });
      on(window, 'keydown', (e) => {
        if (!keyMap) return;
        const k = e.key === 'Spacebar' ? ' ' : e.key;
        if ([' ', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(k)) e.preventDefault();
        keyMap(k);
      });
      sizeFx(); showStart(); raf = requestAnimationFrame(frame);

      return {
        destroy() {
          cancelAnimationFrame(raf); raf = 0; timers = []; parts = [];
          offs.forEach(f => f()); offs.length = 0;
          wrap.remove(); G = null;
        }
      };
    }
  });
})();
