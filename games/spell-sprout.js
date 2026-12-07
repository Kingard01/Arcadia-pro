(() => {
  ArcadeGames.register({
    id: 'spell-sprout',
    title: 'Spell Sprout',
    zone: 'kids',
    tagline: 'Spell words to grow your magical garden!',
    icon: '🌱',
    color: '#3ccf6e',
    learns: 'Spelling & vocabulary',
    create(root, api) {
      // ---------- word banks ----------
      const W0 = 'cat🐱 dog🐶 sun☀️ hat🎩 bus🚌 pig🐷 bed🛏️ egg🥚 fox🦊 hen🐔 ant🐜 bee🐝 owl🦉 cow🐮 bat🦇 car🚗 map🗺️ web🕸️ net🥅 pen🖊️ box📦 bag👜 cup🥤 van🚐 log🪵 pan🍳 key🔑 toy🧸 jet✈️ fish🐟 frog🐸 duck🦆 milk🥛 cake🎂 moon🌙 star⭐ tree🌳 boat⛵ kite🪁 drum🥁 ship🚢 crab🦀 bell🔔 nest🪺 sock🧦 lamp💡 hand✋ ring💍 leaf🍃 corn🌽 rain🌧️ snow❄️ bird🐦 bear🐻 lion🦁 ball⚽';
      const W1 = 'apple🍎 house🏠 horse🐴 water💧 cloud☁️ plant🪴 train🚆 truck🚚 snake🐍 sheep🐑 whale🐳 tiger🐯 zebra🦓 mouse🐭 juice🧃 bread🍞 pizza🍕 lemon🍋 grape🍇 cherry🍒 banana🍌 carrot🥕 orange🍊 rocket🚀 guitar🎸 castle🏰 rabbit🐰 monkey🐒 turtle🐢 parrot🦜 spider🕷️ flower🌸 pencil✏️ school🏫 night🌃 thumb👍 write✍️ laugh😂 climb🧗 queen👸 pirate🏴‍☠️ dolphin🐬 penguin🐧 rainbow🌈 giraffe🦒 chicken🐔 teacher🧑‍🏫 picture🖼️ balloon🎈 present🎁 camera📷 circle⭕';
      const TRICKY = new Set(['night', 'thumb', 'write', 'laugh', 'climb', 'castle', 'queen', 'giraffe', 'juice', 'school', 'island', 'scissors', 'chameleon', 'mosquito']);
      const W2 = [
        ['volcano', '🌋', 'A mountain that can erupt with hot lava.'], ['telescope', '🔭', 'A tool that makes faraway stars look close.'],
        ['microscope', '🔬', 'A tool that makes tiny things look big.'], ['astronaut', '🧑‍🚀', 'A person trained to travel into space.'],
        ['dinosaur', '🦖', 'A giant reptile that lived millions of years ago.'], ['lightning', '⚡', 'A bright flash of electricity in a storm.'],
        ['skeleton', '🦴', 'The frame of bones inside your body.'], ['parachute', '🪂', 'A cloth canopy that slows a fall through the air.'],
        ['kangaroo', '🦘', 'An Australian animal that hops and has a pouch.'], ['octopus', '🐙', 'A sea creature with eight arms.'],
        ['compass', '🧭', 'A tool with a needle that always points north.'], ['magnet', '🧲', 'An object that pulls iron and steel towards it.'],
        ['satellite', '🛰️', 'A machine that circles the Earth in space.'], ['hurricane', '🌀', 'A huge storm with powerful spinning winds.'],
        ['chameleon', '🦎', 'A lizard that can change its colour.'], ['trophy', '🏆', 'A prize given to a winner.'],
        ['calendar', '📅', 'A chart showing the days, weeks and months.'], ['umbrella', '☂️', 'It keeps you dry in the rain.'],
        ['scientist', '🧑‍🔬', 'A person who studies the world with experiments.'], ['detective', '🕵️', 'A person who solves mysteries.'],
        ['gymnast', '🤸', 'An athlete who does flips, balances and tumbles.'], ['mosquito', '🦟', 'A small flying insect that bites.'],
        ['hedgehog', '🦔', 'A small animal covered in prickly spines.'], ['flamingo', '🦩', 'A pink bird that often stands on one leg.'],
        ['peacock', '🦚', 'A bird with a huge, colourful tail fan.'], ['chocolate', '🍫', 'A sweet treat made from cocoa beans.'],
        ['broccoli', '🥦', 'A green vegetable that looks like a tiny tree.'], ['avocado', '🥑', 'A green fruit with a big seed in the middle.'],
        ['pineapple', '🍍', 'A spiky tropical fruit that is sweet inside.'], ['cucumber', '🥒', 'A long green vegetable, cool and crunchy.'],
        ['spaghetti', '🍝', 'Long, thin strands of pasta.'], ['galaxy', '🌌', 'A huge group of billions of stars.'],
        ['comet', '☄️', 'An icy space rock with a glowing tail.'], ['glacier', '🏔️', 'A slow-moving river of ice.'],
        ['island', '🏝️', 'Land with water all around it.'], ['desert', '🏜️', 'A very dry place with very little rain.'],
        ['microphone', '🎤', 'It makes your voice sound louder.'], ['keyboard', '⌨️', 'Keys you press to type on a computer.'],
        ['battery', '🔋', 'It stores energy to power gadgets.'], ['envelope', '✉️', 'A paper cover for sending a letter.'],
        ['scissors', '✂️', 'A tool with two blades for cutting.'], ['lantern', '🏮', 'A light you can carry, often with a handle.'],
        ['dragon', '🐉', 'A fire-breathing creature from legends.'], ['unicorn', '🦄', 'A magical horse with one horn.'],
        ['orchestra', '🎻', 'A large group of musicians playing together.'], ['butterfly', '🦋', 'An insect with big, colourful wings.']
      ];
      const parse = (s) => s.split(' ').map(t => { const m = t.match(/^([a-z]+)(.+)$/); return { w: m[1], e: m[2] }; });
      const BANK = [parse(W0), parse(W1), W2.map(([w, e, d]) => ({ w, e, d }))];
      const tierOf = (b, w) => {
        const L = w.length;
        if (b === 0) return L <= 3 ? 0 : /sh|ck|ng|ll|ee|oo|ai|ir|ea|ow/.test(w) ? 2 : 1;
        if (b === 1) return TRICKY.has(w) || L >= 7 ? 2 : L === 6 ? 1 : 0;
        return TRICKY.has(w) || L >= 9 ? 2 : L === 8 ? 1 : 0;
      };
      BANK.forEach((list, b) => list.forEach(o => { o.t = tierOf(b, o.w); }));

      // ---------- helpers ----------
      const FONT = 'ui-rounded, "Nunito", "Baloo 2", "Trebuchet MS", system-ui, sans-serif';
      const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      const rnd = (a, b) => a + Math.random() * (b - a);
      const pick = (a) => a[Math.floor(Math.random() * a.length)];
      const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const easeOutBack = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
      const listeners = [];
      const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); listeners.push([t, ev, fn, opt]); };
      const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
      const PRAISE = ['Brilliant!', 'Wonderful!', 'You did it!', 'Super speller!', 'Amazing!', 'Fantastic!', 'Hooray!', 'Spot on!'];
      const NUDGE = ['Hmm, try another letter!', 'Almost! Look again 👀', 'Not that one — you can do it!', 'Have another go! 🌱'];

      // ---------- DOM ----------
      const wrap = document.createElement('div');
      wrap.style.cssText = `position:relative;width:100%;height:100%;overflow:hidden;font-family:${FONT};user-select:none;-webkit-user-select:none;touch-action:manipulation;background:#bdeaff;color:#2b2050;`;
      root.appendChild(wrap);
      const style = document.createElement('style');
      style.textContent = `
        .ss-ov{position:absolute;left:0;right:0;top:0;display:flex;flex-direction:column;align-items:center;gap:12px;padding:18px 16px;box-sizing:border-box;text-align:center;animation:ss-in .4s ease-out;pointer-events:auto}
        .ss-title{font-size:clamp(40px,10vw,66px);font-weight:900;line-height:1;color:#fff;-webkit-text-stroke:2px #2f9e57;text-shadow:0 5px 0 #2f9e57,0 10px 20px rgba(0,80,40,.3);animation:ss-bob 2.6s ease-in-out infinite}
        .ss-sub{font-size:clamp(17px,4.4vw,21px);max-width:540px;line-height:1.35;font-weight:700;color:#2b2050}
        .ss-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
        .ss-btn{min-height:60px;min-width:60px;padding:0 22px;border:none;border-radius:30px;font:800 20px ${FONT};color:#2b2050;background:linear-gradient(180deg,#fff,#e9f7ff);box-shadow:0 6px 0 #8fc3e0,0 10px 20px rgba(0,60,120,.18);cursor:pointer;transition:transform .15s cubic-bezier(.3,1.8,.5,1)}
        .ss-btn:active{transform:translateY(4px) scale(.97)}
        .ss-btn.on{background:linear-gradient(180deg,#fff27a,#ffc21f);box-shadow:0 6px 0 #d18e00,0 0 0 4px #fff}
        .ss-big{font-size:26px;min-height:72px;padding:0 40px;background:linear-gradient(180deg,#8dffb4,#2fcf6c);color:#08431f;box-shadow:0 7px 0 #1f9a4e,0 12px 26px rgba(0,80,40,.3);animation:ss-pulse 1.4s ease-in-out infinite}
        .ss-card{background:rgba(255,255,255,.88);border-radius:26px;padding:14px 18px;box-shadow:0 8px 24px rgba(0,60,120,.15);max-width:540px;width:100%;box-sizing:border-box}
        .ss-play{position:absolute;left:0;right:0;top:0;display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 12px;box-sizing:border-box;pointer-events:none}
        .ss-play > *{pointer-events:auto}
        .ss-bar{display:flex;align-items:center;justify-content:space-between;width:100%;max-width:640px;gap:8px}
        .ss-icon{width:56px;height:56px;border-radius:50%;border:none;font-size:26px;background:rgba(255,255,255,.9);box-shadow:0 4px 0 #8fc3e0;cursor:pointer;flex:none;transition:transform .15s cubic-bezier(.3,1.8,.5,1)}
        .ss-icon:active{transform:scale(.9)}
        .ss-seeds{display:flex;gap:2px;font-size:clamp(13px,3.6vw,20px);flex-wrap:nowrap;justify-content:center;min-width:0}
        .ss-pic{font-family:${EMOJI};line-height:1.1;animation:ss-pop .55s cubic-bezier(.3,1.8,.5,1),ss-bob 3s ease-in-out .55s infinite;filter:drop-shadow(0 8px 10px rgba(0,60,120,.25))}
        .ss-def{font-size:17px;font-weight:700;background:rgba(255,255,255,.85);border-radius:16px;padding:6px 14px;max-width:560px;text-align:center}
        .ss-slots,.ss-tiles{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;max-width:640px}
        .ss-slot{border-radius:14px;background:rgba(255,255,255,.55);border:3px dashed #7bbde0;display:flex;align-items:center;justify-content:center;font-weight:900;color:#2b2050;box-sizing:border-box}
        .ss-slot.ss-fill{background:#fff;border:3px solid #ffc21f;animation:ss-pop .35s cubic-bezier(.3,1.8,.5,1)}
        .ss-slot.ss-ghost{color:rgba(43,32,80,.25)}
        .ss-slot.ss-done{background:linear-gradient(180deg,#a6ffc4,#45d97e);border-color:#22a456;animation:ss-jump .6s cubic-bezier(.3,1.8,.5,1) both}
        .ss-tile{width:58px;height:58px;border-radius:16px;border:none;font:900 30px ${FONT};color:#5a2a00;background:linear-gradient(180deg,#fff6a8,#ffc94a);box-shadow:0 6px 0 #d18e00,0 8px 14px rgba(0,0,0,.15);cursor:grab;touch-action:none;transition:transform .2s cubic-bezier(.3,1.8,.5,1),opacity .2s;position:relative}
        .ss-tile.ss-used{transform:scale(0) !important;opacity:0;pointer-events:none}
        .ss-tile.ss-focus{outline:4px solid #6a5cff;outline-offset:3px}
        .ss-tile.ss-glow{box-shadow:0 6px 0 #d18e00,0 0 0 5px #7dffb0,0 0 22px #7dffb0}
        .ss-tile.ss-drag{transition:none;z-index:10;cursor:grabbing;box-shadow:0 14px 24px rgba(0,0,0,.25)}
        .ss-wiggle{animation:ss-wig .45s ease-in-out}
        .ss-msg{font-size:24px;font-weight:900;min-height:32px;color:#fff;-webkit-text-stroke:1px rgba(43,32,80,.4);text-shadow:0 3px 0 rgba(43,32,80,.35)}
        .ss-chip{display:inline-flex;align-items:center;gap:4px;background:#fff;border-radius:20px;padding:6px 12px;font-weight:800;font-size:18px;box-shadow:0 3px 0 #b7dff2}
        @keyframes ss-in{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:none}}
        @keyframes ss-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
        @keyframes ss-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
        @keyframes ss-pop{0%{transform:scale(.3)}100%{transform:scale(1)}}
        @keyframes ss-jump{0%{transform:translateY(0)}40%{transform:translateY(-16px) scale(1.1)}100%{transform:none}}
        @keyframes ss-wig{0%,100%{transform:rotate(0)}20%{transform:rotate(-12deg)}40%{transform:rotate(10deg)}60%{transform:rotate(-7deg)}80%{transform:rotate(4deg)}}
      `;
      wrap.appendChild(style);
      const cv = document.createElement('canvas');
      cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      wrap.appendChild(cv);
      const ctx = cv.getContext('2d');
      const ui = document.createElement('div');
      ui.style.cssText = 'position:absolute;inset:0;pointer-events:none';
      wrap.appendChild(ui);

      // ---------- persistent state ----------
      let band = clamp(api.storage.get('band', 0) | 0, 0, 2);
      const garden = api.storage.get('garden', null) || { plants: [], lastDay: 0, streak: 0, learned: [] };
      if (!Array.isArray(garden.plants)) garden.plants = [];
      if (!Array.isArray(garden.learned)) garden.learned = [];
      const d0 = today();
      const newDay = garden.lastDay !== d0;
      let magicTreePending = newDay;
      const streakDays = newDay ? (garden.lastDay === d0 - 1 ? (garden.streak || 0) + 1 : 1) : (garden.streak || 1);
      const saveGarden = () => { garden.lastDay = d0; garden.streak = streakDays; if (garden.learned.length > 400) garden.learned = garden.learned.slice(-400); api.storage.set('garden', garden); };
      let level = clamp(api.storage.get('level' + band, 0) | 0, 0, 2);

      // ---------- canvas ----------
      let W = 0, H = 0, DPR = 1;
      function resize() {
        W = Math.max(200, root.clientWidth || 400); H = Math.max(300, root.clientHeight || 700);
        DPR = Math.min(2.5, window.devicePixelRatio || 1);
        cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        if (mode === 'play' && current) renderWord(false);
      }
      const gardenTop = () => H - clamp(H * 0.3, 150, 250);
      let particles = [], time = 0, queue = [];
      const clouds = Array.from({ length: 4 }, (_, i) => ({ x: Math.random(), y: 0.05 + i * 0.07, s: 0.7 + Math.random() * 0.6, v: 0.008 + Math.random() * 0.01 }));
      const growAt = new Map();
      const later = (fn, d) => queue.push({ at: time + d, fn });

      // ---------- game state ----------
      let mode = 'start', current = null, filled = 0, tiles = [], focusIdx = 0;
      let roundWords = [], wordIdx = 0, wordMistakes = 0, wordHints = 0, starsTotal = 0, perfectStreak = 0, struggle = 0, showFirst = band === 0;
      let busy = false, used = new Set();
      let els = {};

      // ---------- speech ----------
      const canSpeak = typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
      function speak(text) {
        if (!canSpeak) return;
        try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.8; u.pitch = 1.15; window.speechSynthesis.speak(u); } catch (e) { /* ignore */ }
      }

      // ---------- word picking ----------
      function pickWord() {
        const list = BANK[band];
        const learned = new Set(garden.learned);
        const score = (o) => Math.abs(o.t - level) * 10 + (learned.has(o.w) ? 4 : 0) + (used.has(o.w) ? 100 : 0) + Math.random() * 3;
        const sorted = list.slice().sort((a, b) => score(a) - score(b));
        const o = sorted[0]; used.add(o.w); return o;
      }

      // ---------- overlays ----------
      let ovEl = null;
      function clearUI() { ui.innerHTML = ''; ovEl = null; els = {}; }
      function showStart() {
        mode = 'start'; clearUI();
        ovEl = document.createElement('div'); ovEl.className = 'ss-ov';
        const n = garden.plants.length;
        ovEl.innerHTML = `
          <div class="ss-title">Spell Sprout 🌱</div>
          <div class="ss-card"><div class="ss-sub">Tap the letters in order to spell the picture. Every word grows a flower in your magic garden! 🌷</div></div>
          <div class="ss-sub">How old are you?</div>
          <div class="ss-row">${['5–7', '8–10', '11–12'].map((b, i) => `<button class="ss-btn${i === band ? ' on' : ''}" data-b="${i}">${b}</button>`).join('')}</div>
          <button class="ss-btn ss-big" data-a="go">▶ Tap to start</button>
          <div class="ss-sub" style="font-size:16px;background:rgba(255,255,255,.75);border-radius:16px;padding:6px 12px">${n ? `Your garden has <b>${n}</b> plant${n === 1 ? '' : 's'} 🌼 · Day streak <b>${streakDays}</b> 🌞` : 'Your garden is waiting for its first seed! 🌱'}${magicTreePending && n ? '<br>✨ New day! Your first word grows a magic tree!' : ''}</div>`;
        ovEl.querySelectorAll('[data-b]').forEach(b => b.addEventListener('click', (e) => {
          e.stopPropagation(); band = +b.dataset.b; api.storage.set('band', band); api.sfx('pop');
          ovEl.querySelectorAll('[data-b]').forEach(x => x.classList.toggle('on', +x.dataset.b === band));
        }));
        ovEl.style.height = '100%';
        ovEl.addEventListener('click', startRound);
        ui.appendChild(ovEl);
      }
      function startRound() {
        api.sfx('click');
        level = clamp(api.storage.get('level' + band, 0) | 0, 0, 2);
        roundWords = []; wordIdx = 0; starsTotal = 0; perfectStreak = 0; struggle = 0; showFirst = band === 0; used = new Set();
        mode = 'play'; clearUI(); buildPlayUI(); nextWord();
      }
      function buildPlayUI() {
        const p = document.createElement('div'); p.className = 'ss-play';
        p.innerHTML = `
          <div class="ss-bar">
            <button class="ss-icon" data-a="exit" title="Exit">✕</button>
            <div class="ss-seeds" data-r="seeds"></div>
            <div style="display:flex;gap:8px">${canSpeak ? '<button class="ss-icon" data-a="say" title="Hear the word">🔊</button>' : ''}<button class="ss-icon" data-a="hint" title="Hint">💡</button></div>
          </div>
          <div class="ss-pic" data-r="pic"></div>
          <div class="ss-def" data-r="def"></div>
          <div class="ss-slots" data-r="slots"></div>
          <div class="ss-msg" data-r="msg"></div>
          <div class="ss-tiles" data-r="tiles"></div>`;
        ui.appendChild(p);
        p.querySelectorAll('[data-r]').forEach(e => { els[e.dataset.r] = e; });
        els.play = p;
        p.querySelector('[data-a="exit"]').addEventListener('click', () => { api.sfx('click'); api.exit(); });
        const say = p.querySelector('[data-a="say"]'); if (say) say.addEventListener('click', () => { api.sfx('pop'); speak(current ? current.w : ''); });
        p.querySelector('[data-a="hint"]').addEventListener('click', hint);
      }
      function updateSeeds() {
        let s = '';
        for (let i = 0; i < 8; i++) s += i < roundWords.length ? '🌸' : i === wordIdx ? '🌱' : '<span style="opacity:.35">🌱</span>';
        els.seeds.innerHTML = s;
      }
      function nextWord() {
        if (wordIdx >= 8) { endRound(); return; }
        current = pickWord();
        filled = 0; wordMistakes = 0; wordHints = 0; busy = false; focusIdx = 0;
        let letters = current.w.split('');
        let tries = 0;
        do { shuffle(letters); } while (letters.join('') === current.w && tries++ < 10);
        tiles = letters.map((l, i) => ({ l, i, used: false }));
        renderWord(true);
        updateSeeds();
        api.sfx('whoosh');
        if (band < 2) later(() => speak(current.w), 0.4);
      }
      function sizes() {
        const L = current.w.length, avail = Math.min(W, 640) - 24;
        const slot = clamp(Math.floor(avail / L) - 6, 28, 58);
        const picH = clamp((gardenTop() - 330) * 0.6, 56, 110);
        return { slot, picH };
      }
      function renderWord(fresh) {
        const { slot, picH } = sizes();
        if (fresh) { els.pic.textContent = current.e; els.pic.style.animation = 'none'; void els.pic.offsetWidth; els.pic.style.animation = ''; }
        els.pic.style.fontSize = picH + 'px';
        els.def.style.display = band === 2 ? '' : 'none';
        els.def.textContent = band === 2 ? current.d : '';
        if (band !== 2) { els.def.style.display = ''; els.def.textContent = band === 0 ? 'Spell the picture!' : 'Can you spell it?'; }
        els.slots.innerHTML = '';
        for (let i = 0; i < current.w.length; i++) {
          const s = document.createElement('div'); s.className = 'ss-slot';
          s.style.cssText = `width:${slot}px;height:${slot + 6}px;font-size:${Math.round(slot * 0.62)}px`;
          if (i < filled) { s.classList.add('ss-fill'); s.textContent = current.w[i]; s.style.animation = fresh ? '' : 'none'; }
          else if (i === filled && (i === 0 ? showFirst : false)) { s.classList.add('ss-ghost'); s.textContent = current.w[i]; }
          els.slots.appendChild(s);
        }
        els.tiles.innerHTML = '';
        tiles.forEach((t, k) => {
          const b = document.createElement('button'); b.className = 'ss-tile' + (t.used ? ' ss-used' : ''); b.textContent = t.l;
          t.el = b; attachTile(b, t);
          if (k === focusIdx && kbUsed) b.classList.add('ss-focus');
          els.tiles.appendChild(b);
        });
      }
      let kbUsed = false;
      function attachTile(b, t) {
        let sx = 0, sy = 0, drag = false, down = false, pid = null;
        b.addEventListener('pointerdown', (e) => {
          if (busy || t.used) return;
          down = true; drag = false; sx = e.clientX; sy = e.clientY; pid = e.pointerId;
          try { b.setPointerCapture(pid); } catch (er) { /* ignore */ }
        });
        b.addEventListener('pointermove', (e) => {
          if (!down) return;
          const dx = e.clientX - sx, dy = e.clientY - sy;
          if (!drag && Math.hypot(dx, dy) > 10) { drag = true; b.classList.add('ss-drag'); }
          if (drag) b.style.transform = `translate(${dx}px,${dy}px) scale(1.1)`;
        });
        const up = (e) => {
          if (!down) return; down = false;
          try { b.releasePointerCapture(pid); } catch (er) { /* ignore */ }
          if (drag) {
            b.classList.remove('ss-drag'); b.style.transform = '';
            const r = els.slots.getBoundingClientRect();
            if (e.type === 'pointerup' && e.clientX > r.left - 40 && e.clientX < r.right + 40 && e.clientY > r.top - 50 && e.clientY < r.bottom + 50) tryPlace(t);
          } else if (e.type === 'pointerup') tryPlace(t);
        };
        b.addEventListener('pointerup', up);
        b.addEventListener('pointercancel', up);
      }
      function relPos(el) {
        const r = el.getBoundingClientRect(), w = wrap.getBoundingClientRect();
        return { x: r.left - w.left + r.width / 2, y: r.top - w.top + r.height / 2 };
      }
      function setMsg(text, color) { if (!els.msg) return; els.msg.textContent = text; els.msg.style.color = color || '#fff'; els.msg.style.animation = 'none'; void els.msg.offsetWidth; els.msg.style.animation = 'ss-pop .35s cubic-bezier(.3,1.8,.5,1)'; }
      function tryPlace(t) {
        if (busy || t.used || mode !== 'play') return;
        const need = current.w[filled];
        if (t.l === need) placeTile(t);
        else {
          wordMistakes++;
          api.sfx('error'); api.haptic(10);
          t.el.classList.remove('ss-wiggle'); void t.el.offsetWidth; t.el.classList.add('ss-wiggle');
          setMsg(pick(NUDGE), '#fff');
          if (wordMistakes >= 2) glowNeeded();
        }
      }
      function glowNeeded() {
        tiles.forEach(x => x.el && x.el.classList.remove('ss-glow'));
        const n = tiles.find(x => !x.used && x.l === current.w[filled]);
        if (n && n.el) n.el.classList.add('ss-glow');
      }
      function placeTile(t) {
        t.used = true; t.el.classList.add('ss-used'); t.el.classList.remove('ss-glow', 'ss-focus');
        const slotEl = els.slots.children[filled];
        slotEl.classList.remove('ss-ghost'); slotEl.classList.add('ss-fill'); slotEl.textContent = t.l;
        const p = relPos(slotEl);
        sparkle(p.x, p.y, 10);
        filled++;
        api.sfx('pop');
        if (filled >= current.w.length) { wordDone(); return; }
        if (wordMistakes >= 2) glowNeeded();
        const nf = tiles.findIndex(x => !x.used); if (nf >= 0) focusIdx = nf;
        if (kbUsed) refreshFocus();
      }
      function hint() {
        if (busy || mode !== 'play') return;
        const n = tiles.find(x => !x.used && x.l === current.w[filled]);
        if (!n) return;
        wordHints++; api.sfx('power');
        setMsg('Here’s a little help! 💡', '#fff27a');
        placeTile(n);
      }
      function wordDone() {
        busy = true;
        const stars = clamp(3 - wordHints - Math.floor(wordMistakes / 2), 1, 3);
        starsTotal += stars;
        const perfect = wordHints === 0 && wordMistakes === 0;
        const struggled = wordHints > 0 || wordMistakes >= 2;
        roundWords.push({ w: current.w, e: current.e, stars });
        if (perfect) { perfectStreak++; struggle = 0; } else perfectStreak = 0;
        if (struggled) struggle++; else struggle = 0;
        if (perfectStreak >= 3) { perfectStreak = 0; if (level < 2) { level++; api.storage.set('level' + band, level); later(() => setMsg('Level up! Trickier words 🚀', '#fff27a'), 1.2); } showFirst = band === 0 && level === 0; }
        if (struggle >= 2) { struggle = 0; if (level > 0) { level--; api.storage.set('level' + band, level); } showFirst = true; }
        [...els.slots.children].forEach((s, i) => { s.classList.add('ss-done'); s.style.animationDelay = (i * 0.06) + 's'; });
        setMsg(`${pick(PRAISE)} ${'⭐'.repeat(stars)}`, '#fff27a');
        api.sfx('coin'); api.haptic(30);
        speak(current.w);
        const sp = relPos(els.slots);
        confetti(sp.x, sp.y);
        // grow a plant
        const kind = magicTreePending ? 'tree' : band === 2 && Math.random() < 0.3 ? 'tree' : pick(['daisy', 'tulip', 'sunflower', 'rose', 'daisy', 'tulip', 'bush', 'mushroom']);
        magicTreePending = false;
        const pl = { k: kind, x: +rnd(0.05, 0.95).toFixed(3), r: Math.floor(Math.random() * 3), h: Math.floor(Math.random() * 360), w: current.w, d: d0 };
        if (kind === 'tree') pl.r = 0;
        garden.plants.push(pl);
        if (!garden.learned.includes(current.w)) garden.learned.push(current.w);
        growAt.set(pl, time + 0.5);
        saveGarden();
        later(() => { const gp = plantPos(pl); sparkle(gp.x, gp.y - 30, 20); api.sfx('level'); }, 0.6);
        wordIdx++;
        later(nextWord, 2.1);
      }
      function endRound() {
        mode = 'end';
        const n = roundWords.length;
        const score = starsTotal * 10 + n * 5;
        const perfectWords = roundWords.filter(w => w.stars === 3).length;
        api.reward({ coins: 10 + n * 5 + perfectWords * 3, xp: 20 + n * 12 + perfectWords * 4, reason: 'Spell Sprout round' });
        api.progress('correct_answers', n);
        api.progress('rounds', 1);
        const rep = api.reportScore(score) || { best: score, isNewBest: false };
        api.sfx('win');
        confetti(W / 2, H * 0.3); confetti(W / 2, H * 0.3);
        clearUI();
        ovEl = document.createElement('div'); ovEl.className = 'ss-ov';
        ovEl.innerHTML = `
          <div class="ss-title" style="font-size:clamp(32px,8vw,52px)">Your garden grew! 🌸</div>
          <div class="ss-card">
            <div class="ss-sub">You learned ${n} words! ⭐ ${starsTotal}</div>
            <div class="ss-row" style="margin:10px 0">${roundWords.map(w => `<span class="ss-chip"><span style="font-family:${EMOJI}">${w.e}</span>${w.w}</span>`).join('')}</div>
            <div class="ss-sub" style="font-size:16px">🌼 Your garden has <b>${garden.plants.length}</b> plants · 🏆 Score ${score} · Best ${rep.best}${rep.isNewBest ? ' — new best!' : ''}</div>
            <div class="ss-sub" style="font-size:15px;opacity:.8">Come back tomorrow to grow a magic tree! 🌳</div>
          </div>
          <div class="ss-row"><button class="ss-btn ss-big" data-a="again">▶ Play again</button><button class="ss-btn" data-a="exit">🏠 Exit</button></div>`;
        ovEl.querySelector('[data-a="again"]').addEventListener('click', (e) => { e.stopPropagation(); startRound(); });
        ovEl.querySelector('[data-a="exit"]').addEventListener('click', (e) => { e.stopPropagation(); api.sfx('click'); api.exit(); });
        ui.appendChild(ovEl);
      }

      // ---------- keyboard ----------
      function refreshFocus() { tiles.forEach((t, k) => t.el && t.el.classList.toggle('ss-focus', k === focusIdx && !t.used)); }
      on(window, 'keydown', (e) => {
        if (mode === 'start' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startRound(); return; }
        if (mode !== 'play' || busy) return;
        const k = e.key.toLowerCase();
        if (/^[a-z]$/.test(k)) {
          kbUsed = true;
          const need = current.w[filled];
          const match = tiles.find(t => !t.used && t.l === k && k === need) || tiles.find(t => !t.used && t.l === k);
          if (match) tryPlace(match); else { wordMistakes++; api.sfx('error'); setMsg(pick(NUDGE)); els.slots.classList.remove('ss-wiggle'); void els.slots.offsetWidth; els.slots.classList.add('ss-wiggle'); }
          return;
        }
        const live = tiles.map((t, i) => t.used ? -1 : i).filter(i => i >= 0);
        if (!live.length) return;
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter'].includes(e.key)) e.preventDefault();
        kbUsed = true;
        let pos = live.indexOf(focusIdx); if (pos < 0) pos = 0;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') focusIdx = live[(pos - 1 + live.length) % live.length];
        else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') focusIdx = live[(pos + 1) % live.length];
        else if (e.key === ' ' || e.key === 'Enter') { const t = tiles[live.includes(focusIdx) ? focusIdx : live[0]]; tryPlace(t); }
        else if (e.key === '?' ) hint();
        refreshFocus();
      });
      let paused = false;
      on(document, 'visibilitychange', () => {
        if (document.hidden) { paused = true; cancelAnimationFrame(raf); raf = 0; if (canSpeak) try { window.speechSynthesis.cancel(); } catch (er) { /* ignore */ } }
        else if (paused && !dead) { paused = false; last = performance.now(); raf = requestAnimationFrame(loop); }
      });
      on(window, 'resize', resize);

      // ---------- particles ----------
      const CONF = ['#ff6fa8', '#ffd84d', '#6ad6ff', '#7dffb0', '#b28dff', '#ff9a4d'];
      function sparkle(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = rnd(60, 200); particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rnd(0.4, 0.9), c: pick(['#fff', '#ffd84d', '#7dffb0']), size: rnd(2, 4), type: 'star' }); } }
      function confetti(x, y) { for (let i = 0; i < 60; i++) { const a = rnd(-Math.PI * 0.9, -Math.PI * 0.1), s = rnd(200, 520); particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rnd(1.6, 2.6), c: pick(CONF), size: rnd(6, 11), type: 'conf', rot: rnd(0, 6), vr: rnd(-10, 10) }); } }

      // ---------- garden drawing ----------
      const ROWS = [0.22, 0.5, 0.8], RSCALE = [0.62, 0.8, 1];
      function plantPos(p) { const gt = gardenTop(); return { x: p.x * W, y: gt + (H - gt) * ROWS[p.r] + 10, s: RSCALE[p.r] * clamp(Math.min(H / 620, W / 360), 0.8, 1.4) }; }
      function hash(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
      function drawSky() {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#8fd8ff'); g.addColorStop(0.55, '#d4f1ff'); g.addColorStop(1, '#fff3d6');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        // sun
        const sx = W - 60, sy = 120;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(time * 0.2);
        ctx.fillStyle = 'rgba(255,214,80,.35)';
        for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-8, 70); ctx.lineTo(8, 70); ctx.fill(); }
        ctx.restore();
        const sg = ctx.createRadialGradient(sx, sy, 6, sx, sy, 40);
        sg.addColorStop(0, '#fff7b0'); sg.addColorStop(1, '#ffc93a');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 38, 0, 7); ctx.fill();
        for (const c of clouds) {
          c.x += c.v * 0.016; if (c.x > 1.3) c.x = -0.3;
          const x = c.x * W, y = c.y * H + 60, s = c.s * 30;
          ctx.fillStyle = 'rgba(255,255,255,.85)';
          ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.arc(x + s, y - s * 0.4, s * 1.1, 0, 7); ctx.arc(x + s * 2.1, y, s * 0.9, 0, 7); ctx.fill();
        }
      }
      function drawGround() {
        const gt = gardenTop();
        ctx.fillStyle = '#9be37a';
        ctx.beginPath(); ctx.moveTo(0, gt + 20);
        for (let x = 0; x <= W; x += 20) ctx.lineTo(x, gt + 10 + Math.sin(x * 0.012 + 1) * 14);
        ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
        const g2 = ctx.createLinearGradient(0, gt, 0, H);
        g2.addColorStop(0, '#6fd35a'); g2.addColorStop(1, '#3fae4a');
        ctx.fillStyle = g2;
        ctx.beginPath(); ctx.moveTo(0, gt + 40);
        for (let x = 0; x <= W; x += 20) ctx.lineTo(x, gt + 34 + Math.sin(x * 0.02 + 3) * 10);
        ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
        // meadow specks for older plants
        const old = Math.max(0, garden.plants.length - 45);
        for (let i = 0; i < Math.min(old * 2, 160); i++) {
          const x = hash(i + 1) * W, y = gt + 40 + hash(i + 7) * (H - gt - 50);
          ctx.fillStyle = CONF[i % CONF.length]; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
        }
        // grass tufts
        ctx.fillStyle = 'rgba(40,140,60,.5)';
        for (let i = 0; i < W / 26; i++) {
          const x = hash(i + 99) * W, y = gt + 50 + hash(i + 31) * (H - gt - 55), sw = Math.sin(time * 1.5 + i) * 1.5;
          for (const [dx, h] of [[-5, 9], [sw, 13], [5, 10]]) {
            ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.quadraticCurveTo(x + dx * 0.2 - 1, y - h * 0.6, x + dx + sw, y - h); ctx.quadraticCurveTo(x + dx * 0.2 + 1, y - h * 0.5, x + 2, y); ctx.fill();
          }
        }
      }
      function drawPlant(p, idx) {
        const pos = plantPos(p);
        let g = 1;
        if (growAt.has(p)) { const t = (time - growAt.get(p)) / 1.3; g = t <= 0 ? 0 : t >= 1 ? 1 : easeOutBack(t); if (t >= 1) growAt.delete(p); }
        if (g <= 0) return;
        const sway = Math.sin(time * 1.6 + idx * 1.3) * 0.06;
        ctx.save(); ctx.translate(pos.x, pos.y); ctx.scale(pos.s * g, pos.s * g); ctx.rotate(sway);
        const col = `hsl(${p.h},85%,65%)`, col2 = `hsl(${p.h},80%,52%)`;
        // shadow
        ctx.fillStyle = 'rgba(0,60,0,.18)'; ctx.beginPath(); ctx.ellipse(0, 2, 16, 5, 0, 0, 7); ctx.fill();
        const stem = (h) => { ctx.strokeStyle = '#2f9a3f'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6, -h / 2, 0, -h); ctx.stroke(); ctx.fillStyle = '#4cc65a'; ctx.beginPath(); ctx.ellipse(6, -h * 0.4, 9, 4, -0.6, 0, 7); ctx.fill(); };
        if (p.k === 'daisy') {
          stem(48); ctx.translate(0, -48);
          ctx.fillStyle = '#fff'; for (let i = 0; i < 10; i++) { ctx.rotate(Math.PI / 5); ctx.beginPath(); ctx.ellipse(0, -10, 4.5, 9, 0, 0, 7); ctx.fill(); }
          ctx.fillStyle = '#ffcc33'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill();
        } else if (p.k === 'tulip') {
          stem(52); ctx.translate(0, -52);
          ctx.fillStyle = col2; ctx.beginPath(); ctx.moveTo(-12, -4); ctx.quadraticCurveTo(-14, 14, 0, 14); ctx.quadraticCurveTo(14, 14, 12, -4); ctx.lineTo(6, 2); ctx.lineTo(0, -8); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
          ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 4, 6, 10, 0, 0, 7); ctx.fill();
        } else if (p.k === 'sunflower') {
          stem(66); ctx.translate(0, -66);
          ctx.fillStyle = '#ffc61a'; for (let i = 0; i < 14; i++) { ctx.rotate(Math.PI / 7); ctx.beginPath(); ctx.ellipse(0, -14, 4.5, 9, 0, 0, 7); ctx.fill(); }
          ctx.fillStyle = '#7a4a1a'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill();
          ctx.fillStyle = '#2b1a08'; ctx.beginPath(); ctx.arc(-3, -2, 1.6, 0, 7); ctx.arc(3, -2, 1.6, 0, 7); ctx.fill();
          ctx.strokeStyle = '#2b1a08'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 1, 4, 0.2, Math.PI - 0.2); ctx.stroke();
        } else if (p.k === 'rose') {
          stem(46); ctx.translate(0, -46);
          for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? col : col2; ctx.beginPath(); ctx.arc(Math.cos(i * 1.256) * 7, Math.sin(i * 1.256) * 7, 8, 0, 7); ctx.fill(); }
          ctx.fillStyle = col2; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, 4); ctx.stroke();
        } else if (p.k === 'bush') {
          ctx.fillStyle = '#3fb552'; ctx.beginPath(); ctx.arc(-12, -12, 14, 0, 7); ctx.arc(12, -12, 14, 0, 7); ctx.arc(0, -22, 16, 0, 7); ctx.fill();
          ctx.fillStyle = col; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(hash(idx * 9 + i) * 36 - 18, -hash(idx * 3 + i) * 30 - 4, 3.5, 0, 7); ctx.fill(); }
        } else if (p.k === 'mushroom') {
          ctx.fillStyle = '#fff2dc'; ctx.fillRect(-5, -18, 10, 18);
          ctx.fillStyle = '#ff4d5e'; ctx.beginPath(); ctx.ellipse(0, -18, 18, 13, 0, Math.PI, 0); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-7, -24, 3, 0, 7); ctx.arc(6, -26, 3.5, 0, 7); ctx.arc(1, -20, 2, 0, 7); ctx.fill();
        } else {
          // magic tree
          ctx.fillStyle = '#9a6233'; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-5, -60); ctx.lineTo(5, -60); ctx.lineTo(8, 0); ctx.fill();
          const tg = ctx.createRadialGradient(-10, -95, 6, 0, -80, 50);
          tg.addColorStop(0, '#9dff8a'); tg.addColorStop(1, '#2fa34a');
          ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, -80, 34, 0, 7); ctx.arc(-26, -62, 22, 0, 7); ctx.arc(26, -62, 22, 0, 7); ctx.fill();
          for (let i = 0; i < 6; i++) { ctx.fillStyle = `hsl(${(p.h + i * 50) % 360},90%,62%)`; ctx.beginPath(); ctx.arc(hash(idx + i * 3) * 64 - 32, -50 - hash(idx * 2 + i) * 50, 5, 0, 7); ctx.fill(); }
          if (Math.random() < 0.04) particles.push({ x: pos.x + rnd(-30, 30) * pos.s, y: pos.y - rnd(40, 110) * pos.s, vx: 0, vy: -20, life: 0, max: 1, c: '#fff8a8', size: 2.5, type: 'star' });
        }
        ctx.restore();
      }
      function drawButterflies() {
        const n = Math.min(7, Math.floor(garden.plants.length / 4));
        const gt = gardenTop();
        for (let i = 0; i < n; i++) {
          const x = (hash(i + 3) * W + time * (20 + i * 5) * (i % 2 ? 1 : -1) + W * 2) % W;
          const y = gt - 10 + Math.sin(time * 1.2 + i * 2) * 30 + hash(i) * 40;
          const f = Math.abs(Math.sin(time * 10 + i));
          ctx.save(); ctx.translate(x, y);
          ctx.fillStyle = CONF[(i + 2) % CONF.length];
          ctx.beginPath(); ctx.ellipse(-5 * f, 0, 6 * f + 1, 8, -0.4, 0, 7); ctx.ellipse(5 * f, 0, 6 * f + 1, 8, 0.4, 0, 7); ctx.fill();
          ctx.fillStyle = '#3a2a4a'; ctx.fillRect(-1, -6, 2, 12);
          ctx.restore();
        }
      }
      function drawGarden() {
        drawGround();
        const plants = garden.plants.slice(-45);
        const order = plants.map((p, i) => [p, i]).sort((a, b) => a[0].r - b[0].r || a[1] - b[1]);
        for (const [p, i] of order) drawPlant(p, i + garden.plants.length);
        drawButterflies();
        if (!garden.plants.length) {
          ctx.font = `800 18px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(20,80,30,.7)';
          ctx.fillText('Spell a word to plant your first flower!', W / 2, H - 30);
        } else {
          ctx.font = `800 15px ${FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.95)';
          ctx.fillText(`🌼 ${garden.plants.length}  ·  🌞 day ${streakDays}`, 12, H - 14);
        }
      }
      function drawParticles(dt) {
        particles = particles.filter(p => (p.life += dt) < p.max);
        for (const p of particles) {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.type === 'conf') { p.vy += 500 * dt; p.vx *= 0.985; p.rot += p.vr * dt; } else { p.vx *= 0.95; p.vy *= 0.95; }
          ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
          ctx.fillStyle = p.c;
          ctx.save(); ctx.translate(p.x, p.y);
          if (p.type === 'conf') { ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); }
          else { ctx.rotate(time * 3); ctx.fillRect(-p.size * 1.5, -1, p.size * 3, 2); ctx.fillRect(-1, -p.size * 1.5, 2, p.size * 3); }
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        if (particles.length > 500) particles.splice(0, particles.length - 500);
      }

      // ---------- loop ----------
      let raf = 0, last = performance.now(), dead = false, lw = 0, lh = 0;
      function loop(now) {
        if (dead) return;
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
        if (root.clientWidth !== lw || root.clientHeight !== lh) { lw = root.clientWidth; lh = root.clientHeight; resize(); }
        if (queue.length) { const due = queue.filter(q => q.at <= time); queue = queue.filter(q => q.at > time); due.forEach(q => { if (!dead) q.fn(); }); }
        drawSky();
        drawGarden();
        drawParticles(dt);
      }
      resize();
      showStart();
      raf = requestAnimationFrame(loop);

      return {
        destroy() {
          dead = true;
          cancelAnimationFrame(raf); raf = 0;
          queue = []; particles = [];
          if (canSpeak) { try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
          listeners.forEach(([t, ev, fn, opt]) => t.removeEventListener(ev, fn, opt));
          listeners.length = 0;
          wrap.remove();
        }
      };
    }
  });
})();
