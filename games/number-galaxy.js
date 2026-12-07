(() => {
  ArcadeGames.register({
    id: 'number-galaxy',
    title: 'Number Galaxy',
    zone: 'kids',
    tagline: 'Pilot your ship and blast the right answers!',
    icon: '🚀',
    color: '#7b5cff',
    learns: 'Adding, times tables, division, fractions',
    create(root, api) {
      // ---------- setup ----------
      const FONT = 'ui-rounded, "Nunito", "Baloo 2", "Trebuchet MS", system-ui, sans-serif';
      const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      const wrap = document.createElement('div');
      wrap.style.cssText = `position:relative;width:100%;height:100%;overflow:hidden;font-family:${FONT};user-select:none;-webkit-user-select:none;touch-action:none;background:#120b33;color:#fff;`;
      root.appendChild(wrap);
      const style = document.createElement('style');
      style.textContent = `
        .ng-ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;box-sizing:border-box;text-align:center;background:radial-gradient(circle at 50% 30%,rgba(123,92,255,.35),rgba(10,6,30,.82));animation:ng-fade .35s ease-out}
        .ng-title{font-size:clamp(38px,9vw,64px);font-weight:900;line-height:1.05;background:linear-gradient(90deg,#ffd84d,#ff7ad9,#7bdcff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 0 rgba(0,0,0,.35));animation:ng-bob 2.4s ease-in-out infinite}
        .ng-sub{font-size:clamp(17px,4.4vw,22px);opacity:.95;max-width:520px;line-height:1.35}
        .ng-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
        .ng-btn{min-height:60px;min-width:60px;padding:0 22px;border:none;border-radius:30px;font:800 20px ${FONT};color:#2a1166;background:linear-gradient(180deg,#fff,#d9ccff);box-shadow:0 6px 0 #6b4fd8,0 10px 24px rgba(0,0,0,.35);cursor:pointer;transition:transform .12s cubic-bezier(.3,1.8,.5,1)}
        .ng-btn:active{transform:translateY(4px) scale(.97);box-shadow:0 2px 0 #6b4fd8}
        .ng-btn.on{background:linear-gradient(180deg,#ffe66b,#ffb01f);color:#5a2a00;box-shadow:0 6px 0 #c77a00,0 0 0 4px #fff8,0 10px 24px rgba(0,0,0,.35)}
        .ng-big{font-size:26px;min-height:72px;padding:0 40px;background:linear-gradient(180deg,#7dffb0,#22c97a);color:#063d22;box-shadow:0 7px 0 #128a52,0 12px 30px rgba(0,0,0,.4);animation:ng-pulse 1.4s ease-in-out infinite}
        .ng-hud{position:absolute;width:56px;height:56px;border-radius:50%;border:none;font-size:26px;background:rgba(255,255,255,.16);color:#fff;cursor:pointer;backdrop-filter:blur(4px);box-shadow:inset 0 0 0 2px rgba(255,255,255,.25)}
        .ng-hud.on{background:rgba(255,216,77,.45)}
        .ng-card{background:rgba(255,255,255,.1);border-radius:24px;padding:14px 20px;box-shadow:inset 0 0 0 2px rgba(255,255,255,.18);max-width:520px;width:100%;box-sizing:border-box}
        .ng-stat{font-size:20px;margin:4px 0}
        .ng-stars{font-size:46px;font-weight:900;color:#ffd84d;animation:ng-pop .6s cubic-bezier(.3,1.8,.5,1)}
        @keyframes ng-fade{from{opacity:0}to{opacity:1}}
        @keyframes ng-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
        @keyframes ng-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
        @keyframes ng-pop{0%{transform:scale(.2)}100%{transform:scale(1)}}
      `;
      wrap.appendChild(style);
      const cv = document.createElement('canvas');
      cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      wrap.appendChild(cv);
      const ctx = cv.getContext('2d');
      const ui = document.createElement('div');
      ui.style.cssText = 'position:absolute;inset:0;pointer-events:none';
      wrap.appendChild(ui);

      const listeners = [];
      const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); listeners.push([t, ev, fn, opt]); };

      const ch = api.character || { emoji: '🦊', color: '#ff7a1a' };
      const shipColor = ch.color || '#ff7a1a';
      const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const easeOutBack = (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
      const lerp = (a, b, t) => a + (b - a) * t;

      const BANDS = ['5–7', '8–10', '11–12'];
      const PLANETS = ['Bubblegum Moon', 'Jelly Planet', 'Planet Sparkle', 'Comet Cove', 'Marshmallow World', 'Rainbow Rock', 'Giggle Star', 'Pickle Planet', 'Cosmo Candy', 'Twinkle Town', 'Nebula Nook', 'Planet Zoom'];
      const PRAISE = ['Awesome!', 'Super star!', 'Brilliant!', 'Out of this world!', 'Zap-tastic!', 'Nailed it!', 'Wow, great job!', 'Galactic!'];
      const KIND = ['Not quite — try another! 💫', 'So close! Have another look 🔭', 'Oops! Pick another planet 🪐'];

      let band = clamp(api.storage.get('band', 0) | 0, 0, 2);
      let planetsOwned = api.storage.get('planets', 0) | 0;
      let level = api.storage.get('level' + band, 0) | 0;

      // ---------- canvas sizing ----------
      let W = 0, H = 0, DPR = 1;
      function resize() {
        W = Math.max(200, root.clientWidth || wrap.clientWidth || 400);
        H = Math.max(300, root.clientHeight || wrap.clientHeight || 700);
        DPR = Math.min(2.5, window.devicePixelRatio || 1);
        cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        layoutSlots();
      }

      // ---------- world ----------
      const stars = [];
      for (let i = 0; i < 160; i++) stars.push({ x: Math.random(), y: Math.random(), z: Math.random() * 0.8 + 0.2, t: Math.random() * 6 });
      const nebulae = [
        { x: 0.2, y: 0.25, r: 0.5, c: 'rgba(255,90,200,0.18)' },
        { x: 0.85, y: 0.6, r: 0.55, c: 'rgba(80,200,255,0.16)' },
        { x: 0.5, y: 0.95, r: 0.6, c: 'rgba(140,90,255,0.2)' }
      ];
      let particles = [], floats = [], asteroids = [], laser = null, queue = [];
      let shake = 0, time = 0;
      const ship = { x: 0, tx: 0, y: 0 };

      // ---------- game state ----------
      let mode = 'start';
      let qIndex = 0, correct = 0, starsGot = 0, firstTry = 0, attempts = 0;
      let streak = 0, missesThisQ = 0, locked = false, sel = 0;
      let problem = null, results = [], skills = {}, tables = new Set(), newPlanets = 0;
      let showDots = band === 0, banner = null, worked = null, feedback = null;

      function later(fn, delay) { queue.push({ at: time + delay, fn }); }

      // ---------- problems ----------
      function fmt(n) { return n < 0 ? '(−' + Math.abs(n) + ')' : String(n); }
      function fmtLead(n) { return n < 0 ? '−' + Math.abs(n) : String(n); }
      function makeProblem(b, lvl) {
        if (b === 0) {
          if (lvl === 0) { const a = rnd(1, 5), c = rnd(1, 5); return { text: `${a} + ${c}`, answer: a + c, skill: 'adding within 10', dots: { op: '+', a, b: c } }; }
          if (lvl === 1) { const a = rnd(3, 10), c = rnd(1, a - 1); return { text: `${a} − ${c}`, answer: a - c, skill: 'taking away within 10', dots: { op: '-', a, b: c } }; }
          if (lvl === 2) { const a = rnd(4, 12), c = rnd(2, 20 - a); return { text: `${a} + ${c}`, answer: a + c, skill: 'adding within 20', dots: { op: '+', a, b: c } }; }
          if (lvl === 3) { const a = rnd(10, 20), c = rnd(2, a - 2); return { text: `${a} − ${c}`, answer: a - c, skill: 'taking away within 20', dots: { op: '-', a, b: c } }; }
          const a = rnd(2, 10), c = rnd(1, 10);
          return { text: `${a} + ? = ${a + c}`, answer: c, skill: 'missing numbers', explain: `${a} + ${c} = ${a + c}`, dots: { op: '+', a, b: c } };
        }
        if (b === 1) {
          const table = (list) => { const t = pick(list), q = rnd(2, 12); tables.add(t); return { text: `${q} × ${t}`, answer: q * t, skill: 'times tables', near: [(q + 1) * t, (q - 1) * t, q * (t + 1), q * t + 1] }; };
          if (lvl === 0) return table([2, 5, 10]);
          if (lvl === 1) return table([3, 4, 6]);
          if (lvl === 2) return table([6, 7, 8]);
          if (lvl === 3) { const a = rnd(12, 59), c = rnd(11, 39); return { text: `${a} + ${c}`, answer: a + c, skill: 'two-digit adding', near: [a + c + 10, a + c - 10, a + c + 1] }; }
          if (Math.random() < 0.5) { const a = rnd(31, 99), c = rnd(11, a - 6); return { text: `${a} − ${c}`, answer: a - c, skill: 'two-digit taking away', near: [a - c + 10, a - c - 10] }; }
          return table([7, 8, 9, 11, 12]);
        }
        let l = lvl === 4 ? rnd(0, 3) : lvl;
        if (l === 0) { const t = rnd(2, lvl === 4 ? 12 : 9), q = rnd(2, lvl === 4 ? 12 : 10); return { text: `${t * q} ÷ ${t}`, answer: q, skill: 'division', near: [q + 1, q - 1, t] }; }
        if (l === 1) {
          const d = pick([2, 3, 4, 5, 10]), n = rnd(1, d - 1), whole = d * rnd(2, 10), ans = whole / d * n;
          return { text: `${n}/${d} of ${whole}`, answer: ans, skill: 'fractions of numbers', near: [whole / d, whole - ans, ans + whole / d].filter(x => x !== ans), explain: `${n}/${d} of ${whole} = ${whole} ÷ ${d} × ${n} = ${ans}` };
        }
        if (l === 2) {
          const f = rnd(0, 3), a = rnd(2, 9), c = rnd(2, 6), d = rnd(2, 6);
          if (f === 0) return { text: `${a} + ${c} × ${d}`, answer: a + c * d, skill: 'order of operations', near: [(a + c) * d], explain: `${c} × ${d} = ${c * d} first, then ${a} + ${c * d} = ${a + c * d}` };
          if (f === 1) return { text: `${c} × ${d} − ${a}`, answer: c * d - a, skill: 'order of operations', near: [c * (d - a)], explain: `${c} × ${d} = ${c * d}, then − ${a} = ${c * d - a}` };
          if (f === 2) return { text: `(${a} + ${c}) × ${d}`, answer: (a + c) * d, skill: 'order of operations', near: [a + c * d], explain: `brackets first: ${a + c}, then × ${d} = ${(a + c) * d}` };
          const q = rnd(2, 6), dv = c * q; return { text: `${a} + ${dv} ÷ ${c}`, answer: a + q, skill: 'order of operations', near: [Math.round((a + dv) / c)], explain: `${dv} ÷ ${c} = ${q} first, then ${a} + ${q} = ${a + q}` };
        }
        const a = rnd(-9, 9), c = rnd(-9, 9) || 3;
        if (Math.random() < 0.5) return { text: `${fmtLead(a)} + ${fmt(c)}`, answer: a + c, skill: 'negative numbers', near: [a - c, -(a + c)] };
        return { text: `${fmtLead(a)} − ${fmt(c)}`, answer: a - c, skill: 'negative numbers', near: [a + c, -(a - c)] };
      }
      function makeOptions(p, n) {
        const set = new Set([p.answer]);
        const allowNeg = band === 2;
        const cands = shuffle([...(p.near || []), p.answer + 1, p.answer - 1, p.answer + 2, p.answer - 2, p.answer + (band ? 10 : 3)]);
        for (const c of cands) { if (set.size >= n) break; if (Number.isInteger(c) && (allowNeg || c >= 0)) set.add(c); }
        let guard = 0;
        while (set.size < n && guard++ < 50) { const c = p.answer + rnd(-6, 6); if (allowNeg || c >= 0) set.add(c); }
        return shuffle([...set]);
      }

      // ---------- slots / asteroids ----------
      const PCOL = [['#ff9de2', '#c2369b'], ['#8ef0ff', '#2a8bd6'], ['#ffe27a', '#e08a12'], ['#a8ff9e', '#2ba35a'], ['#d1b3ff', '#7346d9'], ['#ffb38a', '#d9502b']];
      const extraY = () => (W < 560 ? 28 : 0);
      function topArea() { return 76 + 92 + extraY() + (showDots && problem && problem.dots ? 84 : 12); }
      function layoutSlots() {
        ship.y = H - Math.min(110, H * 0.14);
        const n = asteroids.length;
        if (!n) return;
        const top = topArea(), bottom = ship.y - 110;
        const narrow = W < 600;
        const r = clamp(Math.min(W / (narrow ? 5.2 : n * 3), (bottom - top) / (narrow ? 4.6 : 2.8)), 38, 62);
        asteroids.forEach((a, i) => {
          a.r = r;
          if (narrow && n === 4) { a.tx = W * (i % 2 ? 0.72 : 0.28); a.ty = lerp(top + r + 6, bottom - r, i < 2 ? 0.05 : 0.95); }
          else if (narrow && n === 3) { a.tx = W * [0.25, 0.75, 0.5][i]; a.ty = lerp(top + r + 6, bottom - r, i < 2 ? 0.05 : 0.95); }
          else { a.tx = W * (i + 1) / (n + 1); a.ty = (top + bottom) / 2 + (i % 2 ? -1 : 1) * Math.min(36, (bottom - top) / 6); }
        });
      }
      function spawnProblem() {
        problem = makeProblem(band, level);
        missesThisQ = 0; worked = null; locked = false; attempts = 0;
        const n = band === 0 && level < 2 ? 3 : 4;
        const opts = makeOptions(problem, n);
        const cols = shuffle(PCOL.slice());
        asteroids = opts.map((v, i) => ({ value: v, x: i % 2 ? W + 90 : -90, y: H * 0.5, tx: 0, ty: 0, r: 40, born: time + i * 0.12, state: 'in', alpha: 1, wob: 0, col: cols[i], ring: Math.random() < 0.4, spin: Math.random() * 6, sx: 0, sy: 0 }));
        layoutSlots();
        asteroids.forEach(a => { a.sx = a.x; a.sy = a.ty; });
        sel = Math.min(sel, asteroids.length - 1);
        if (asteroids[sel]) ship.tx = asteroids[sel].tx;
        api.sfx('whoosh');
      }

      // ---------- effects ----------
      function burst(x, y, n, colors, speed = 260, type = 'spark') {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
          particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (type === 'confetti' ? 180 : 0), life: 0, max: 0.6 + Math.random() * 0.8, c: pick(colors), size: type === 'confetti' ? 5 + Math.random() * 5 : 2 + Math.random() * 3, type, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12 });
        }
      }
      function confetti() {
        const cs = ['#ffd84d', '#ff7ad9', '#7bdcff', '#7dffb0', '#ffffff', '#ff9a4d'];
        for (let i = 0; i < 70; i++) particles.push({ x: Math.random() * W, y: -20 - Math.random() * 120, vx: (Math.random() - 0.5) * 80, vy: 80 + Math.random() * 140, life: 0, max: 2.6 + Math.random(), c: pick(cs), size: 6 + Math.random() * 5, type: 'confetti', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10 });
      }
      function floatText(text, x, y, color = '#fff', size = 28) { floats.push({ text, x, y, life: 0, max: 1.4, color, size }); }

      // ---------- input / actions ----------
      function fire(i) {
        if (mode !== 'play' || locked || !asteroids[i] || asteroids[i].state !== 'idle') return;
        sel = i; locked = true; ship.tx = asteroids[i].tx;
        laser = { target: i, t: 0 };
        api.sfx('power');
        later(() => resolve(i), 0.22);
      }
      function resolve(i) {
        const a = asteroids[i]; if (!a) return;
        attempts++;
        if (a.value === problem.answer) {
          a.state = 'hit';
          const gain = missesThisQ === 0 ? 2 : 1;
          starsGot += gain; correct++; if (missesThisQ === 0) firstTry++;
          streak++;
          results.push(true);
          skills[problem.skill] = (skills[problem.skill] || 0) + 1;
          burst(a.x, a.y, 40, a.col.concat(['#fff', '#ffd84d']), 320);
          burst(a.x, a.y, 24, ['#ffd84d', '#ff7ad9', '#7bdcff', '#7dffb0'], 260, 'confetti');
          shake = 8; api.sfx('coin'); api.haptic(25);
          floatText('+' + gain + ' ⭐', a.x, a.y - a.r, '#ffd84d', 34);
          feedback = { text: pick(PRAISE), color: '#7dffb0', t: time };
          asteroids.forEach(o => { if (o !== a) o.state = 'out'; });
          if (correct % 5 === 0) later(unlockPlanet, 0.6);
          if (streak >= 3) {
            streak = 0;
            if (level < 4) { level++; api.storage.set('level' + band, level); later(() => { floatText('Level up! 🚀', W / 2, H * 0.5, '#7bdcff', 36); api.sfx('level'); }, 0.4); }
          }
          later(nextQuestion, correct % 5 === 0 ? 2.6 : 1.3);
        } else {
          missesThisQ++; streak = 0;
          a.state = 'wrong'; a.wob = 1; api.sfx('error'); api.haptic(12);
          floatText('🤔', a.x, a.y - a.r, '#fff', 30);
          if (missesThisQ >= 2) {
            results.push(false);
            if (level > 0) { level--; api.storage.set('level' + band, level); }
            if (band === 0) showDots = true;
            const exp = problem.explain || `${problem.text.replace(' + ? = ', ' + ')} = ${problem.answer}`;
            worked = { text: problem.explain ? exp : `${problem.text} = ${problem.answer}`, t: time };
            feedback = { text: "You've got this! 💪", color: '#ffd84d', t: time };
            later(() => {
              const ci = asteroids.findIndex(o => o.value === problem.answer);
              if (ci >= 0) { laser = { target: ci, t: 0 }; api.sfx('power'); later(() => { const c = asteroids[ci]; c.state = 'hit'; burst(c.x, c.y, 30, c.col.concat(['#fff']), 260); asteroids.forEach(o => { if (o !== c) o.state = 'out'; }); api.sfx('pop'); }, 0.25); }
            }, 1.4);
            later(nextQuestion, 3.6);
          } else {
            feedback = { text: pick(KIND), color: '#ffd1f0', t: time };
            locked = false;
            const nxt = asteroids.findIndex(o => o.state === 'idle');
            if (nxt >= 0) sel = nxt;
          }
        }
      }
      function unlockPlanet() {
        planetsOwned++; newPlanets++;
        api.storage.set('planets', planetsOwned);
        banner = { text: 'Planet unlocked!', name: PLANETS[(planetsOwned - 1) % PLANETS.length], t: time, col: PCOL[planetsOwned % PCOL.length] };
        confetti(); api.sfx('level'); api.haptic(40);
      }
      function nextQuestion() {
        laser = null; feedback = null;
        qIndex++;
        if (qIndex >= 10) { endRound(); return; }
        spawnProblem();
      }
      function startRound() {
        api.sfx('click');
        level = api.storage.get('level' + band, 0) | 0;
        qIndex = 0; correct = 0; starsGot = 0; firstTry = 0; streak = 0; results = []; skills = {}; tables = new Set(); newPlanets = 0;
        particles = []; floats = []; queue = []; banner = null; showDots = band === 0;
        mode = 'play';
        clearOverlay();
        buildHud();
        spawnProblem();
      }
      function practisedList() {
        const out = [];
        for (const k of Object.keys(skills)) {
          if (k === 'times tables' && tables.size) {
            const t = [...tables].sort((a, b) => a - b);
            const contiguous = t.every((v, i) => i === 0 || v === t[i - 1] + 1);
            out.push('times tables ' + (t.length === 1 ? t[0] : contiguous ? t[0] + '–' + t[t.length - 1] : t.join(', ')));
          } else out.push(k);
        }
        return out.length ? out : ['number skills'];
      }
      function endRound() {
        mode = 'end'; asteroids = []; problem = null; laser = null;
        const acc = Math.round(100 * correct / 10);
        const score = starsGot * 10 + firstTry * 5;
        const coins = 10 + correct * 4 + starsGot * 2;
        const xp = 20 + correct * 10 + (correct === 10 ? 30 : 0);
        api.reward({ coins, xp, reason: 'Number Galaxy mission' });
        api.progress('correct_answers', correct);
        api.progress('rounds', 1);
        const rep = api.reportScore(score) || { best: score, isNewBest: false };
        api.sfx('win'); confetti();
        clearHud();
        const ov = overlay();
        ov.innerHTML = `
          <div class="ng-title" style="font-size:clamp(32px,8vw,52px)">Mission complete! 🎉</div>
          <div class="ng-stars">⭐ ${starsGot}</div>
          <div class="ng-card">
            <div class="ng-stat">🎯 You got <b>${correct}</b> out of 10 (${acc}%)</div>
            <div class="ng-stat">🧠 You practised: <b>${practisedList().join(', ')}</b></div>
            ${newPlanets ? `<div class="ng-stat">🪐 Planets unlocked: <b>${newPlanets}</b> (you own ${planetsOwned}!)</div>` : ''}
            <div class="ng-stat">🏆 Score ${score} · Best ${rep.best}${rep.isNewBest ? ' — new best!' : ''}</div>
          </div>
          <div class="ng-sub">${correct >= 8 ? 'You are a math superstar! 🌟' : correct >= 5 ? 'Great flying, space cadet! 🚀' : 'Every mission makes your brain stronger! 💪'}</div>
          <div class="ng-row"><button class="ng-btn ng-big" data-a="again">▶ Play again</button><button class="ng-btn" data-a="exit">🏠 Exit</button></div>`;
        ov.querySelector('[data-a="again"]').onclick = (e) => { e.stopPropagation(); startRound(); };
        ov.querySelector('[data-a="exit"]').onclick = (e) => { e.stopPropagation(); api.sfx('click'); api.exit(); };
      }

      // ---------- DOM overlays ----------
      let ovEl = null, hudEls = [];
      function overlay() { clearOverlay(); ovEl = document.createElement('div'); ovEl.className = 'ng-ov'; ovEl.style.pointerEvents = 'auto'; ui.appendChild(ovEl); return ovEl; }
      function clearOverlay() { if (ovEl) { ovEl.remove(); ovEl = null; } }
      function clearHud() { hudEls.forEach(e => e.remove()); hudEls = []; }
      function hudBtn(txt, css, fn, title) {
        const b = document.createElement('button'); b.className = 'ng-hud'; b.textContent = txt; b.title = title; b.style.cssText = css + ';pointer-events:auto';
        b.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(b); });
        ui.appendChild(b); hudEls.push(b); return b;
      }
      function buildHud() {
        clearHud();
        hudBtn('✕', 'right:12px;top:12px', () => { api.sfx('click'); api.exit(); }, 'Exit');
        if (band === 0) {
          const hb = hudBtn('💡', 'left:12px;top:12px', (b) => { showDots = !showDots; b.classList.toggle('on', showDots); layoutSlots(); api.sfx('pop'); }, 'Dot hints');
          hb.classList.toggle('on', showDots);
        }
      }
      function showStart() {
        mode = 'start'; clearHud();
        const ov = overlay();
        const owned = Math.min(planetsOwned, 12);
        ov.innerHTML = `
          <div style="font-size:64px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.4))">🚀</div>
          <div class="ng-title">Number Galaxy</div>
          <div class="ng-sub">Solve the sum, then tap the planet with the right answer to blast it! ✨<br><span style="opacity:.75;font-size:.85em">Keys: ← → to aim, Space to fire</span></div>
          <div class="ng-sub" style="font-weight:800">How old are you?</div>
          <div class="ng-row" id="ng-bands">${BANDS.map((b, i) => `<button class="ng-btn${i === band ? ' on' : ''}" data-b="${i}">${b}</button>`).join('')}</div>
          <button class="ng-btn ng-big" data-a="go">▶ Tap to start</button>
          ${owned ? `<div class="ng-sub" style="font-size:16px">Your planets: ${'🪐'.repeat(owned)} (${planetsOwned})</div>` : '<div class="ng-sub" style="font-size:16px">Unlock a new planet every 5 right answers!</div>'}`;
        ov.querySelectorAll('[data-b]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            band = +btn.dataset.b; api.storage.set('band', band); api.sfx('pop');
            ov.querySelectorAll('[data-b]').forEach(x => x.classList.toggle('on', +x.dataset.b === band));
          });
        });
        ov.addEventListener('click', () => startRound());
      }

      // ---------- pointer & keys ----------
      on(cv, 'pointerdown', (e) => {
        if (mode !== 'play') return;
        const r = cv.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        let best = -1, bd = 1e9;
        asteroids.forEach((a, i) => { if (a.state !== 'idle') return; const d = Math.hypot(a.x - x, a.y - y); if (d < a.r + 18 && d < bd) { bd = d; best = i; } });
        if (best >= 0) fire(best);
      });
      on(window, 'keydown', (e) => {
        if (mode === 'start' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startRound(); return; }
        if (mode !== 'play') return;
        const live = asteroids.map((a, i) => a.state === 'idle' ? i : -1).filter(i => i >= 0);
        if (!live.length) return;
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter'].includes(e.key)) e.preventDefault();
        let pos = live.indexOf(sel); if (pos < 0) pos = 0;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { sel = live[(pos - 1 + live.length) % live.length]; api.sfx('click'); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { sel = live[(pos + 1) % live.length]; api.sfx('click'); }
        else if (e.key === ' ' || e.key === 'Enter') fire(live.includes(sel) ? sel : live[0]);
        else if (/^[1-4]$/.test(e.key) && asteroids[+e.key - 1]) fire(+e.key - 1);
        if (asteroids[sel]) ship.tx = asteroids[sel].tx;
      });
      let paused = false;
      on(document, 'visibilitychange', () => {
        if (document.hidden) { paused = true; cancelAnimationFrame(raf); raf = 0; }
        else if (paused && !dead) { paused = false; last = performance.now(); raf = requestAnimationFrame(loop); }
      });
      on(window, 'resize', resize);

      // ---------- drawing ----------
      function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
      function drawBg(dt) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#1a0d4a'); g.addColorStop(0.55, '#2b1470'); g.addColorStop(1, '#0d2a5c');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (const n of nebulae) {
          const rg = ctx.createRadialGradient(n.x * W, n.y * H, 0, n.x * W, n.y * H, n.r * Math.max(W, H));
          rg.addColorStop(0, n.c); rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
        }
        for (const s of stars) {
          s.y += dt * 0.03 * s.z * (mode === 'play' ? 1.6 : 1); if (s.y > 1) { s.y -= 1; s.x = Math.random(); }
          const tw = 0.5 + 0.5 * Math.sin(time * 3 + s.t);
          ctx.globalAlpha = 0.35 + 0.65 * tw * s.z;
          ctx.fillStyle = s.z > 0.85 ? '#ffe9a8' : '#fff';
          const sz = s.z * 2.2;
          ctx.beginPath(); ctx.arc(s.x * W, s.y * H, sz, 0, 7); ctx.fill();
        }
        ctx.globalAlpha = 1;
        // small decorative planet
        const px = W * 0.88, py = H * 0.2 + Math.sin(time * 0.4) * 6;
        const pg = ctx.createRadialGradient(px - 10, py - 10, 4, px, py, 34);
        pg.addColorStop(0, '#ffd1f0'); pg.addColorStop(1, '#a23d8f');
        ctx.globalAlpha = 0.5; ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, 30, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,230,255,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(px, py, 48, 12, -0.3, 0, 7); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      function drawShip() {
        const x = ship.x, y = ship.y + Math.sin(time * 2.4) * 4;
        // flame
        for (let i = 0; i < 2; i++) particles.push({ x: x + (Math.random() - 0.5) * 14, y: y + 34, vx: (Math.random() - 0.5) * 30, vy: 120 + Math.random() * 80, life: 0, max: 0.35, c: pick(['#ffd84d', '#ff9a4d', '#ff6ad5']), size: 3 + Math.random() * 3, type: 'spark' });
        ctx.save(); ctx.translate(x, y);
        ctx.shadowColor = shipColor; ctx.shadowBlur = 24;
        // wings
        ctx.fillStyle = shipColor;
        ctx.beginPath(); ctx.moveTo(-18, 6); ctx.quadraticCurveTo(-52, 22, -48, 40); ctx.lineTo(-14, 28); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(18, 6); ctx.quadraticCurveTo(52, 22, 48, 40); ctx.lineTo(14, 28); ctx.closePath(); ctx.fill();
        // body
        const bg = ctx.createLinearGradient(-26, -40, 26, 40);
        bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#c9d4ff');
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.moveTo(0, -50); ctx.bezierCurveTo(30, -36, 30, 20, 20, 36); ctx.lineTo(-20, 36); ctx.bezierCurveTo(-30, 20, -30, -36, 0, -50); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = shipColor; rr(-20, 26, 40, 10, 5); ctx.fill();
        // bubble cockpit
        const cg = ctx.createRadialGradient(-6, -14, 2, 0, -6, 24);
        cg.addColorStop(0, 'rgba(200,240,255,.95)'); cg.addColorStop(1, 'rgba(90,160,255,.75)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, -6, 22, 0, 7); ctx.fill();
        ctx.font = `28px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(ch.emoji || '🦊', 0, -4);
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(-9, -17, 6, 3.5, -0.6, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, -6, 22, 0, 7); ctx.stroke();
        ctx.restore();
      }
      function drawAsteroid(a, i) {
        ctx.save();
        ctx.globalAlpha = a.alpha;
        const wob = a.wob > 0 ? Math.sin(time * 40) * 7 * a.wob : 0;
        const bob = a.state === 'idle' || a.state === 'wrong' ? Math.sin(time * 1.8 + i * 1.7) * 5 : 0;
        const x = a.x + wob, y = a.y + bob, r = a.r;
        a.dx = x; a.dy = y;
        if (mode === 'play' && i === sel && a.state === 'idle' && !locked) {
          ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3; ctx.setLineDash([8, 8]); ctx.lineDashOffset = -time * 30;
          ctx.beginPath(); ctx.arc(x, y, r + 10, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        }
        if (worked && a.value === problem.answer && a.state !== 'hit') { ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 30 + Math.sin(time * 8) * 10; }
        else { ctx.shadowColor = a.col[0]; ctx.shadowBlur = 18; }
        const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, a.col[0]); g.addColorStop(1, a.col[1]);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(0,0,0,.12)';
        for (let k = 0; k < 3; k++) { const an = a.spin + k * 2.1; ctx.beginPath(); ctx.arc(x + Math.cos(an) * r * 0.55, y + Math.sin(an) * r * 0.55, r * (0.12 + k * 0.03), 0, 7); ctx.fill(); }
        if (a.ring) { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y, r * 1.35, r * 0.32, -0.25, 0.1, Math.PI - 0.1); ctx.stroke(); }
        const label = a.value < 0 ? '−' + Math.abs(a.value) : String(a.value);
        const fs = Math.min(r * 0.85, (r * 1.7) / Math.max(1, label.length * 0.62));
        ctx.font = `900 ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(40,10,80,.75)'; ctx.strokeText(label, x, y + 2);
        ctx.fillStyle = '#fff'; ctx.fillText(label, x, y + 2);
        ctx.restore();
      }
      function drawPanel() {
        const pw = Math.min(W - 32, 540), px = (W - pw) / 2, py = 76, ph = 84;
        // mission progress
        const dotW = W < 560 ? Math.min(28, (W - 40) / 10) : Math.min(26, (W - 150) / 10);
        for (let i = 0; i < 10; i++) {
          const cx = W / 2 + (i - 4.5) * dotW, cy = W < 560 ? 76 + 84 + 18 : 40;
          const r = results[i];
          ctx.font = `${dotW * 0.8}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          if (r === true) ctx.fillText('⭐', cx, cy);
          else if (r === false) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(cx, cy, dotW * 0.22, 0, 7); ctx.fill(); }
          else { const cur = i === qIndex; ctx.fillStyle = cur ? '#ffd84d' : 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.arc(cx, cy, dotW * (cur ? 0.28 + Math.sin(time * 6) * 0.05 : 0.2), 0, 7); ctx.fill(); }
        }
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
        const g = ctx.createLinearGradient(0, py, 0, py + ph);
        g.addColorStop(0, worked ? '#fff3c2' : '#ffffff'); g.addColorStop(1, worked ? '#ffd86b' : '#e3dcff');
        ctx.fillStyle = g; rr(px, py, pw, ph, 28); ctx.fill();
        ctx.restore();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (problem) {
          const txt = worked ? worked.text : problem.text + (problem.text.includes('?') ? '' : ' = ?');
          let fs = worked ? 30 : 46;
          ctx.font = `900 ${fs}px ${FONT}`;
          while (ctx.measureText(txt).width > pw - 30 && fs > 16) { fs -= 2; ctx.font = `900 ${fs}px ${FONT}`; }
          ctx.fillStyle = worked ? '#7a3d00' : '#3a1a8a';
          ctx.fillText(txt, W / 2, py + ph / 2 + 2);
        }
        // stars pill
        ctx.font = `800 20px ${FONT}`;
        const st = '⭐ ' + starsGot, sw = ctx.measureText(st).width + 30;
        const sx = band === 0 ? 78 : 12;
        ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(sx, 18, sw, 40, 20); ctx.fill();
        ctx.fillStyle = '#ffd84d'; ctx.textAlign = 'left'; ctx.fillText(st, sx + 15, 39);
        ctx.textAlign = 'center';
      }
      function drawDots() {
        if (!(showDots && problem && problem.dots)) return;
        const d = problem.dots, y0 = 76 + 92 + 4 + extraY();
        const ds = 13, gap = 4, cols = 5;
        const groupW = (n) => Math.min(n, cols) * (ds + gap);
        const total = d.op === '+' ? groupW(d.a) + 40 + groupW(d.b) : groupW(d.a);
        let x = (W - total) / 2;
        const drawGroup = (n, color, crossFrom) => {
          for (let i = 0; i < n; i++) {
            const cx = x + (i % cols) * (ds + gap) + ds / 2, cy = y0 + Math.floor(i / cols) * (ds + gap) + ds / 2;
            const crossed = crossFrom !== undefined && i >= crossFrom;
            ctx.globalAlpha = crossed ? 0.35 : 1;
            ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, ds / 2, 0, 7); ctx.fill();
            ctx.globalAlpha = 1;
            if (crossed) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx - 6, cy - 6); ctx.lineTo(cx + 6, cy + 6); ctx.stroke(); }
          }
          x += groupW(n);
        };
        ctx.fillStyle = 'rgba(255,255,255,.1)'; rr((W - total) / 2 - 12, y0 - 6, total + 24, Math.ceil(Math.max(d.a, d.op === '+' ? d.b : 0) / cols) * (ds + gap) + 10, 14); ctx.fill();
        if (d.op === '+') {
          drawGroup(d.a, '#ff7ad9');
          ctx.fillStyle = '#fff'; ctx.font = `900 24px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('+', x + 18, y0 - 4); x += 40;
          drawGroup(d.b, '#7bdcff');
        } else drawGroup(d.a, '#ffd84d', d.a - d.b);
      }
      function drawLaser() {
        if (!laser) return;
        const a = asteroids[laser.target]; if (!a) return;
        const sx = ship.x, sy = ship.y - 50, tx = a.dx || a.x, ty = a.dy || a.y;
        const al = Math.max(0, 1 - laser.t / 0.45);
        ctx.save(); ctx.globalAlpha = al; ctx.lineCap = 'round';
        ctx.strokeStyle = '#ff7ad9'; ctx.lineWidth = 14; ctx.shadowColor = '#ff7ad9'; ctx.shadowBlur = 24;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.shadowBlur = 0; ctx.stroke();
        ctx.restore();
        if (Math.random() < 0.8) { const t = Math.random(); particles.push({ x: lerp(sx, tx, t), y: lerp(sy, ty, t), vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0, max: 0.5, c: pick(['#fff', '#ffd84d', '#7bdcff']), size: 3, type: 'star' }); }
      }
      function drawParticles(dt) {
        particles = particles.filter(p => (p.life += dt) < p.max);
        for (const p of particles) {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.type === 'confetti') { p.vy += 220 * dt; p.vx *= 0.99; p.rot += p.vr * dt; } else { p.vx *= 0.96; p.vy *= 0.96; }
          ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
          ctx.fillStyle = p.c;
          if (p.type === 'confetti') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore(); }
          else if (p.type === 'star') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(time * 4); ctx.fillRect(-p.size, -0.8, p.size * 2, 1.6); ctx.fillRect(-0.8, -p.size, 1.6, p.size * 2); ctx.restore(); }
          else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); }
        }
        ctx.globalAlpha = 1;
        if (particles.length > 600) particles.splice(0, particles.length - 600);
      }
      function drawFloats(dt) {
        floats = floats.filter(f => (f.life += dt) < f.max);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const f of floats) {
          const t = f.life / f.max, sc = t < 0.2 ? easeOutBack(t / 0.2) : 1;
          ctx.globalAlpha = 1 - Math.max(0, (t - 0.6) / 0.4);
          ctx.font = `900 ${f.size * sc}px ${FONT}`;
          ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(30,10,70,.8)';
          const y = f.y - t * 50;
          ctx.strokeText(f.text, f.x, y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, y);
        }
        ctx.globalAlpha = 1;
      }
      function drawFeedback() {
        if (!feedback || mode !== 'play') return;
        const t = time - feedback.t, sc = Math.min(1, easeOutBack(Math.min(1, t / 0.35)));
        ctx.save(); ctx.translate(W / 2, ship.y - 86); ctx.scale(sc, sc);
        let fs = 26; ctx.font = `900 ${fs}px ${FONT}`;
        while (ctx.measureText(feedback.text).width > W - 40 && fs > 14) { fs -= 2; ctx.font = `900 ${fs}px ${FONT}`; }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(30,10,70,.85)'; ctx.strokeText(feedback.text, 0, 0);
        ctx.fillStyle = feedback.color; ctx.fillText(feedback.text, 0, 0);
        ctx.restore();
      }
      function drawBanner() {
        if (!banner) return;
        const t = time - banner.t; if (t > 2.4) { banner = null; return; }
        const sc = t < 0.5 ? easeOutBack(t / 0.5) : t > 2 ? 1 - (t - 2) / 0.4 : 1;
        ctx.save(); ctx.translate(W / 2, H * 0.48); ctx.scale(sc, sc);
        ctx.fillStyle = 'rgba(20,8,60,.85)'; rr(-150, -95, 300, 190, 30); ctx.fill();
        ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 4; ctx.stroke();
        const g = ctx.createRadialGradient(-12, -30, 4, 0, -20, 42);
        g.addColorStop(0, '#fff'); g.addColorStop(0.3, banner.col[0]); g.addColorStop(1, banner.col[1]);
        ctx.save(); ctx.rotate(Math.sin(time * 2) * 0.1);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -22, 38, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(0, -22, 60, 14, -0.2, 0.1, Math.PI - 0.1); ctx.stroke();
        ctx.restore();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd84d'; ctx.font = `900 26px ${FONT}`; ctx.fillText(banner.text, 0, 40);
        ctx.fillStyle = '#fff'; ctx.font = `800 20px ${FONT}`; ctx.fillText('🪐 ' + banner.name, 0, 70);
        ctx.restore();
      }

      // ---------- loop ----------
      let raf = 0, last = performance.now(), dead = false, lastW = 0, lastH = 0;
      function loop(now) {
        if (dead) return;
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
        if (root.clientWidth !== lastW || root.clientHeight !== lastH) { lastW = root.clientWidth; lastH = root.clientHeight; resize(); }
        // scheduled events
        if (queue.length) { const due = queue.filter(q => q.at <= time); queue = queue.filter(q => q.at > time); due.forEach(q => q.fn()); }
        if (laser) laser.t += dt;
        // ship easing
        if (mode !== 'play') ship.tx = W / 2 + Math.sin(time * 0.8) * W * 0.2;
        ship.x += (ship.tx - ship.x) * Math.min(1, dt * 8);
        // asteroid motion
        for (const a of asteroids) {
          if (a.state === 'in') {
            const t = clamp((time - a.born) / 0.8, 0, 1);
            a.x = lerp(a.sx, a.tx, easeOutBack(t)); a.y = lerp(a.sy, a.ty, easeOutBack(t));
            if (t >= 1) a.state = 'idle';
          } else if (a.state === 'idle' || a.state === 'wrong') {
            a.x += (a.tx - a.x) * Math.min(1, dt * 6); a.y += (a.ty - a.y) * Math.min(1, dt * 6);
            if (a.state === 'wrong') { a.wob = Math.max(0, a.wob - dt * 2); a.alpha = Math.max(0.35, a.alpha - dt * 1.5); }
          } else if (a.state === 'out') { a.y -= dt * 500; a.alpha = Math.max(0, a.alpha - dt * 2); }
          else if (a.state === 'hit') { a.alpha = 0; }
          a.spin += dt * 0.3;
        }
        shake = Math.max(0, shake - dt * 30);
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        drawBg(dt);
        if (mode === 'play') { drawPanel(); drawDots(); asteroids.forEach(drawAsteroid); drawLaser(); }
        drawShip();
        drawParticles(dt);
        drawFloats(dt);
        drawFeedback();
        drawBanner();
        ctx.restore();
      }

      resize();
      ship.x = ship.tx = W / 2;
      showStart();
      raf = requestAnimationFrame(loop);

      return {
        destroy() {
          dead = true;
          cancelAnimationFrame(raf); raf = 0;
          queue = []; particles = []; floats = []; asteroids = [];
          listeners.forEach(([t, ev, fn, opt]) => t.removeEventListener(ev, fn, opt));
          listeners.length = 0;
          wrap.remove();
        }
      };
    }
  });
})();
