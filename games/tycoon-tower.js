// Tycoon Tower — idle crypto empire builder for ARCADIA (adult zone)
(() => {
  const ID = 'tycoon-tower';

  ArcadeGames.register({
    id: ID,
    title: 'Tycoon Tower',
    zone: 'adult',
    tagline: 'Mine, build, automate, Hard Fork. Your crypto empire never sleeps.',
    icon: '💰',
    color: '#ffc83d',

    create(root, api) {
      // ---------------------------------------------------------------- data
      // name, emoji, base cost, base revenue per cycle, cycle seconds, manager cost, hue
      const TIERS = [
        ['Lemonade Node', '🍋', 4, 1, 0.6, 1e3, 52],
        ['Mining Rig', '⛏️', 60, 60, 2, 15e3, 20],
        ['DEX Stall', '🔄', 720, 540, 4, 1e5, 190],
        ['Validator Farm', '🛡️', 8640, 4320, 8, 5e5, 140],
        ['L2 Rollup', '🌀', 103680, 51840, 15, 1.2e6, 270],
        ['NFT Studio', '🖼️', 1244160, 622080, 30, 1e7, 320],
        ['Lending Protocol', '🏦', 14929920, 7464960, 60, 1.11e8, 210],
        ['Oracle Network', '🔮', 179159040, 89579520, 120, 5.55e8, 290],
        ['Cross-chain Bridge', '🌉', 2149908480, 1074954240, 240, 1e10, 170],
        ['Galactic Exchange', '🪐', 25798901760, 29668737024, 480, 1e11, 35],
      ];
      const MILESTONES = [25, 50, 100, 200, 300, 400, 500];
      const GROWTH = 1.15;
      const TOKEN_BONUS = 0.05;          // +5% income per Hard Fork token
      const SESSION_COIN_CAP = 100, SESSION_XP_CAP = 300;
      const OFFLINE_CAP = 8 * 3600;      // seconds
      const charEmoji = (api.character && api.character.emoji) || '🧑‍💼';

      // ---------------------------------------------------------------- helpers
      const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
      const easeOut = (t) => 1 - Math.pow(1 - t, 3);
      const SUF = ['', 'K', 'M', 'B', 'T'];
      function fmt(n) {
        if (!isFinite(n)) return '∞';
        if (n < 0) return '-' + fmt(-n);
        if (n < 1000) return n < 100 && n % 1 ? (Math.floor(n * 10) / 10).toFixed(1) : String(Math.floor(n));
        const e = Math.floor(Math.log10(n) / 3);
        let suf;
        if (e < SUF.length) suf = SUF[e];
        else { const k = e - SUF.length; suf = String.fromCharCode(97 + (Math.floor(k / 26) % 26)) + String.fromCharCode(97 + (k % 26)); }
        let v = n / Math.pow(1000, e);
        v = v < 10 ? Math.floor(v * 100) / 100 : v < 100 ? Math.floor(v * 10) / 10 : Math.floor(v);
        return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : String(v)) + suf;
      }
      const fmtTime = (s) => (s < 1 ? s.toFixed(1) + 's' : s < 60 ? Math.round(s) + 's' : s < 3600 ? Math.round(s / 60) + 'm' : (s / 3600).toFixed(1) + 'h');
      const tokensFor = (allTime) => Math.floor(2 * Math.sqrt(Math.max(0, allTime) / 1e7));
      const lifetimeForTokens = (k) => Math.pow(k / 2, 2) * 1e7;

      // ---------------------------------------------------------------- state & save
      function fresh() {
        return {
          credits: 0, runEarned: 0, allTime: 0, tokens: 0, tokensEarned: 0, forks: 0,
          tiers: TIERS.map((_, i) => ({ l: i === 0 ? 1 : 0, m: false, p: 0, run: false })),
          savedAt: Date.now(),
        };
      }
      let S = fresh();
      const saved = api.storage.get('save', null);
      if (saved && saved.tiers && saved.tiers.length === TIERS.length) {
        S = Object.assign(fresh(), saved);
        S.tiers = saved.tiers.map((t) => ({ l: t.l | 0, m: !!t.m, p: +t.p || 0, run: !!t.run }));
      }
      let offlineGain = 0, offlineSecs = 0;
      let best = api.storage.get('best', 0) || 0;
      let sessionCoins = 0, sessionXp = 0, sessionMilestones = 0, reportedScore = -1;
      let buyMode = 0; // 0:x1 1:x10 2:x100 3:max
      const BUY_LABEL = ['×1', '×10', '×100', 'MAX'];
      let boostUntil = 0, time = 0, started = false;
      let airdrop = null, nextAirdrop = 25 + Math.random() * 20;

      function save() {
        S.savedAt = Date.now();
        try { api.storage.set('save', JSON.parse(JSON.stringify(S))); } catch (e) { /* ignore */ }
      }

      // ---------------------------------------------------------------- economy
      const milestoneMult = (l) => { let m = 1; for (const x of MILESTONES) if (l >= x) m *= 2; return m; };
      const nextMilestone = (l) => MILESTONES.find((x) => x > l) || null;
      const tokenMult = () => 1 + S.tokens * TOKEN_BONUS;
      const boostMult = () => (time < boostUntil ? 7 : 1);
      function revenue(i, withBoost = true) {
        const t = S.tiers[i];
        return TIERS[i][3] * t.l * milestoneMult(t.l) * tokenMult() * (withBoost ? boostMult() : 1);
      }
      function passiveRate(withBoost = true) {
        let r = 0;
        for (let i = 0; i < TIERS.length; i++) if (S.tiers[i].l > 0 && S.tiers[i].m) r += revenue(i, withBoost) / TIERS[i][4];
        return r;
      }
      function activeRate() {
        let r = 0;
        for (let i = 0; i < TIERS.length; i++) {
          const t = S.tiers[i];
          if (t.l > 0 && (t.m || t.run)) r += revenue(i) / TIERS[i][4];
        }
        return r;
      }
      function costFor(i, n) {
        const b = TIERS[i][2] * Math.pow(GROWTH, S.tiers[i].l);
        return b * (Math.pow(GROWTH, n) - 1) / (GROWTH - 1);
      }
      function maxAffordable(i) {
        const b = TIERS[i][2] * Math.pow(GROWTH, S.tiers[i].l);
        return Math.max(0, Math.floor(Math.log(1 + (S.credits * (GROWTH - 1)) / b) / Math.log(GROWTH)));
      }
      function buyCount(i) {
        if (buyMode === 3) return Math.max(1, maxAffordable(i));
        return [1, 10, 100][buyMode];
      }
      function earn(v) { S.credits += v; S.runEarned += v; S.allTime += v; }
      const tapValue = () => Math.max(1, activeRate() * 0.04 + 1) * (time < boostUntil ? 7 : 1);

      if (saved && saved.savedAt) {
        offlineSecs = clamp((Date.now() - saved.savedAt) / 1000, 0, OFFLINE_CAP);
        offlineGain = offlineSecs < 10 ? 0 : passiveRate(false) * offlineSecs;
      }

      // ---------------------------------------------------------------- shell rewards (capped per session)
      function shellReward(coins, xp, reason) {
        const c = Math.min(coins, SESSION_COIN_CAP - sessionCoins);
        const x = Math.min(xp, SESSION_XP_CAP - sessionXp);
        if (c > 0 || x > 0) {
          sessionCoins += Math.max(0, c); sessionXp += Math.max(0, x);
          api.reward({ coins: Math.max(0, c), xp: Math.max(0, x), reason });
        }
      }

      // ---------------------------------------------------------------- DOM
      const wrap = document.createElement('div');
      wrap.className = 'tycoon-tower-wrap';
      const style = document.createElement('style');
      style.textContent = `
.tycoon-tower-wrap{position:relative;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;background:#120a2a;color:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.tycoon-tower-top{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:8px 10px;background:linear-gradient(180deg,#22124a,#1a0e3a);border-bottom:1px solid rgba(255,255,255,.08);z-index:2}
.tycoon-tower-money{flex:1;min-width:0;text-align:center;line-height:1.05}
.tycoon-tower-money b{display:block;font-size:26px;font-weight:900;color:#ffd84d;text-shadow:0 2px 0 #7a4b00,0 0 18px rgba(255,200,60,.35);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transform-origin:50% 60%}
.tycoon-tower-money span{font-size:12px;opacity:.8;font-weight:700}
.tycoon-tower-tb{border:0;border-radius:12px;padding:9px 11px;font:800 13px system-ui,sans-serif;color:#fff;cursor:pointer;background:rgba(255,255,255,.12);white-space:nowrap;min-width:54px}
.tycoon-tower-tb.fork{background:linear-gradient(180deg,#b06bff,#6a2bd9);box-shadow:0 3px 0 #41178c}
.tycoon-tower-tb.fork.ready{animation:tycoon-tower-glow 1.2s ease-in-out infinite}
.tycoon-tower-body{flex:1;min-height:0;display:flex;flex-direction:column}
.tycoon-tower-stage{position:relative;flex:0 0 auto;height:clamp(210px,40%,360px);touch-action:manipulation}
.tycoon-tower-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:pointer}
.tycoon-tower-panel{flex:1;min-height:0;display:flex;flex-direction:column;background:#160c32}
.tycoon-tower-ph{display:flex;align-items:center;justify-content:space-between;padding:6px 10px;font-size:12px;font-weight:700;opacity:.95;border-bottom:1px solid rgba(255,255,255,.06)}
.tycoon-tower-list{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 8px 14px;overscroll-behavior:contain}
.tycoon-tower-row{display:flex;align-items:center;gap:8px;padding:7px;margin-bottom:6px;border-radius:14px;background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.035));border:1px solid rgba(255,255,255,.07)}
.tycoon-tower-row.locked{opacity:.45;filter:grayscale(1)}
.tycoon-tower-icon{position:relative;flex:0 0 52px;height:52px;border-radius:14px;border:0;font-size:28px;cursor:pointer;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.35),rgba(255,255,255,.05));box-shadow:inset 0 -3px 0 rgba(0,0,0,.25);transition:transform .08s}
.tycoon-tower-icon:active{transform:scale(.92)}
.tycoon-tower-icon.idle{animation:tycoon-tower-nudge 1.4s ease-in-out infinite}
.tycoon-tower-icon i{position:absolute;right:-4px;bottom:-4px;font-style:normal;font-size:11px;font-weight:900;background:#ffd84d;color:#3a2600;border-radius:99px;padding:1px 6px;min-width:12px}
.tycoon-tower-mid{flex:1;min-width:0}
.tycoon-tower-name{font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tycoon-tower-bar{position:relative;height:18px;border-radius:9px;background:rgba(0,0,0,.4);overflow:hidden;margin:4px 0 3px}
.tycoon-tower-fill{position:absolute;inset:0;transform-origin:0 50%;transform:scaleX(0);background:linear-gradient(90deg,#3ee08f,#a6ff5c)}
.tycoon-tower-fill.fast{transform:scaleX(1);background:repeating-linear-gradient(-45deg,#3ee08f 0 10px,#7cf7a8 10px 20px);background-size:28px 28px;animation:tycoon-tower-stripe .5s linear infinite}
.tycoon-tower-rev{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;text-shadow:0 1px 2px #000}
.tycoon-tower-sub{display:flex;align-items:center;gap:6px;font-size:10.5px;opacity:.85;white-space:nowrap;overflow:hidden}
.tycoon-tower-mgr{border:0;border-radius:8px;padding:2px 7px;font:800 10.5px system-ui,sans-serif;color:#2a1600;background:#ffd84d;cursor:pointer}
.tycoon-tower-mgr:disabled{background:rgba(255,255,255,.18);color:rgba(255,255,255,.6)}
.tycoon-tower-buy{flex:0 0 82px;height:52px;border:0;border-radius:12px;cursor:pointer;color:#fff;font:800 14px system-ui,sans-serif;background:linear-gradient(180deg,#ffb23d,#ff7a1a);box-shadow:0 3px 0 #a3470a;line-height:1.1;padding:2px}
.tycoon-tower-buy small{display:block;font-size:10px;opacity:.9}
.tycoon-tower-buy:disabled{background:#3a3158;box-shadow:0 3px 0 #241d3d;color:rgba(255,255,255,.55)}
.tycoon-tower-buy:not(:disabled):active{transform:translateY(2px);box-shadow:0 1px 0 #a3470a}
.tycoon-tower-mode{border:0;border-radius:8px;padding:5px 12px;font:900 12px system-ui,sans-serif;background:#ffd84d;color:#2a1600;cursor:pointer}
.tycoon-tower-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(8,4,24,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);z-index:5}
.tycoon-tower-card{width:min(330px,88%);background:linear-gradient(180deg,#2a1660,#1b0e40);border:1px solid rgba(255,255,255,.15);border-radius:22px;padding:20px 18px 16px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.5);animation:tycoon-tower-pop .4s cubic-bezier(.2,1.5,.4,1)}
.tycoon-tower-card h2{margin:0 0 6px;font-size:30px;font-weight:900;letter-spacing:1px;background:linear-gradient(180deg,#fff3b0,#ffc83d 55%,#ff8a1a);-webkit-background-clip:text;background-clip:text;color:transparent}
.tycoon-tower-card p{margin:6px 0;font-size:13.5px;opacity:.88;line-height:1.4}
.tycoon-tower-card .big{font-size:34px;font-weight:900;color:#ffd84d;margin:6px 0}
.tycoon-tower-btn{display:block;width:100%;border:0;border-radius:14px;padding:12px;margin-top:9px;font:800 15px system-ui,sans-serif;color:#fff;cursor:pointer;background:linear-gradient(180deg,#ffb23d,#ff7a1a);box-shadow:0 4px 0 #a3470a}
.tycoon-tower-btn.purple{background:linear-gradient(180deg,#b06bff,#6a2bd9);box-shadow:0 4px 0 #41178c}
.tycoon-tower-btn.ghost{background:rgba(255,255,255,.12);box-shadow:none}
.tycoon-tower-btn:disabled{opacity:.45}
.tycoon-tower-stats{display:flex;justify-content:space-around;margin:10px 0;font-size:12px;opacity:.9}
.tycoon-tower-stats b{display:block;font-size:18px}
.tycoon-tower-tap{margin-top:12px;font-weight:900;letter-spacing:3px;animation:tycoon-tower-pulse 1.1s ease-in-out infinite}
@keyframes tycoon-tower-pop{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes tycoon-tower-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.65;transform:scale(1.06)}}
@keyframes tycoon-tower-glow{0%,100%{box-shadow:0 3px 0 #41178c,0 0 0 rgba(176,107,255,0)}50%{box-shadow:0 3px 0 #41178c,0 0 18px rgba(176,107,255,.9)}}
@keyframes tycoon-tower-stripe{to{background-position:28px 0}}
@keyframes tycoon-tower-nudge{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
@media (min-width:760px){.tycoon-tower-body{flex-direction:row}.tycoon-tower-stage{flex:1;height:auto}.tycoon-tower-panel{flex:0 0 400px;border-left:1px solid rgba(255,255,255,.08)}.tycoon-tower-money b{font-size:32px}}`;
      wrap.innerHTML = `
        <div class="tycoon-tower-top">
          <button class="tycoon-tower-tb" data-act="exit">✕ Exit</button>
          <div class="tycoon-tower-money"><b>0</b><span>0 / sec</span></div>
          <button class="tycoon-tower-tb fork" data-act="fork">⑂ Fork</button>
        </div>
        <div class="tycoon-tower-body">
          <div class="tycoon-tower-stage"><canvas></canvas></div>
          <div class="tycoon-tower-panel">
            <div class="tycoon-tower-ph"><span class="tycoon-tower-info"></span><button class="tycoon-tower-mode" data-act="mode">BUY ×1</button></div>
            <div class="tycoon-tower-list"></div>
          </div>
        </div>`;
      wrap.insertBefore(style, wrap.firstChild);
      root.appendChild(wrap);
      const $ = (s) => wrap.querySelector(s);
      const moneyEl = $('.tycoon-tower-money b'), rateEl = $('.tycoon-tower-money span');
      const forkBtn = $('.tycoon-tower-tb.fork'), modeBtn = $('.tycoon-tower-mode'), infoEl = $('.tycoon-tower-info');
      const stage = $('.tycoon-tower-stage'), cv = $('canvas'), ctx = cv.getContext('2d');
      const list = $('.tycoon-tower-list');

      // rows
      const rows = TIERS.map((T, i) => {
        const r = document.createElement('div');
        r.className = 'tycoon-tower-row';
        r.innerHTML = `<button class="tycoon-tower-icon" data-act="run" data-i="${i}">${T[1]}<i>0</i></button>
          <div class="tycoon-tower-mid"><div class="tycoon-tower-name">${T[0]}</div>
          <div class="tycoon-tower-bar"><div class="tycoon-tower-fill"></div><div class="tycoon-tower-rev"></div></div>
          <div class="tycoon-tower-sub"><span class="tycoon-tower-ms"></span><button class="tycoon-tower-mgr" data-act="mgr" data-i="${i}"></button></div></div>
          <button class="tycoon-tower-buy" data-act="buy" data-i="${i}"><small>Buy ×1</small><span>0</span></button>`;
        list.appendChild(r);
        return {
          el: r, icon: r.querySelector('.tycoon-tower-icon'), lvl: r.querySelector('.tycoon-tower-icon i'),
          fill: r.querySelector('.tycoon-tower-fill'), rev: r.querySelector('.tycoon-tower-rev'), ms: r.querySelector('.tycoon-tower-ms'),
          mgr: r.querySelector('.tycoon-tower-mgr'), buy: r.querySelector('.tycoon-tower-buy'), buyS: r.querySelector('.tycoon-tower-buy small'),
          buyC: r.querySelector('.tycoon-tower-buy span'), cache: {},
        };
      });
      const setTxt = (row, key, el, v) => { if (row.cache[key] !== v) { row.cache[key] = v; el.textContent = v; } };
      const setAttr = (row, key, fn, v) => { if (row.cache[key] !== v) { row.cache[key] = v; fn(v); } };

      // overlay
      const ov = document.createElement('div');
      ov.className = 'tycoon-tower-ov';
      ov.style.display = 'none';
      wrap.appendChild(ov);
      let ovKind = null;
      function showOv(kind, html) { ovKind = kind; ov.innerHTML = `<div class="tycoon-tower-card">${html}</div>`; ov.style.display = 'flex'; }
      function hideOv() { ovKind = null; ov.style.display = 'none'; ov.innerHTML = ''; }

      function showStart() {
        const back = offlineGain > 0;
        showOv('start', `<h2>TYCOON TOWER</h2>
          <p>Tap the core to mine credits, buy businesses, hire managers to automate them. Hard Fork for permanent boosts.</p>
          ${back ? `<p style="margin-top:12px">While you were away (${fmtTime(offlineSecs)}) you earned</p><div class="big">💰 ${fmt(offlineGain)}</div>` : ''}
          ${S.tokens ? `<p>⑂ ${S.tokens} fork tokens · ×${tokenMult().toFixed(2)} income</p>` : ''}
          <div class="tycoon-tower-tap">${back ? 'TAP TO COLLECT' : 'TAP TO START'}</div>`);
      }
      function beginPlay() {
        if (started) return;
        started = true;
        hideOv();
        if (offlineGain > 0) {
          earn(offlineGain);
          burstCoins(SW * 0.5, SH * 0.5, 40);
          addPop(SW * 0.5, SH * 0.35, '+' + fmt(offlineGain), '#ffd84d', 28);
          api.sfx('coin');
          offlineGain = 0;
        } else api.sfx('whoosh');
      }
      function currentScore() { return Math.round(Math.log10(1 + S.allTime) * 10); }
      function showSummary() {
        save();
        const sc = currentScore();
        if (sc > reportedScore) {
          const r = api.reportScore(sc) || {};
          reportedScore = sc;
          best = Math.max(best, sc, r.best || 0);
          api.storage.set('best', best);
          api.progress('rounds', 1);
        }
        showOv('summary', `<h2>EMPIRE REPORT</h2>
          <p>Lifetime earnings</p><div class="big">💰 ${fmt(S.allTime)}</div>
          <div class="tycoon-tower-stats"><div>Score<b>${sc}</b></div><div>Best<b>${best}</b></div><div>Tokens<b>⑂${S.tokens}</b></div></div>
          <p>This session: ${sessionMilestones} milestones · +${sessionCoins} 🪙</p>
          <button class="tycoon-tower-btn" data-act="close">▶ Keep building</button>
          <button class="tycoon-tower-btn ghost" data-act="reallyexit">Exit</button>`);
      }
      function showFork() {
        const claim = Math.max(0, tokensFor(S.allTime) - S.tokensEarned);
        const nextAt = lifetimeForTokens(S.tokensEarned + claim + 1);
        showOv('fork', `<h2>⑂ HARD FORK</h2>
          <p>Reset your businesses, credits and managers. Keep your fork tokens: each one is a permanent <b>+5%</b> income.</p>
          <div class="tycoon-tower-stats"><div>Tokens<b>⑂${S.tokens}</b></div><div>Claim<b style="color:#c9a2ff">+${claim}</b></div><div>New mult<b>×${(1 + (S.tokens + claim) * TOKEN_BONUS).toFixed(2)}</b></div></div>
          <p style="font-size:12px">Next token at ${fmt(nextAt)} lifetime earnings (now ${fmt(S.allTime)})</p>
          <button class="tycoon-tower-btn purple" data-act="dofork" ${claim < 1 ? 'disabled' : ''}>Hard Fork for +${claim} ⑂</button>
          <button class="tycoon-tower-btn ghost" data-act="close">Not yet</button>`);
      }
      function doFork() {
        const claim = Math.max(0, tokensFor(S.allTime) - S.tokensEarned);
        if (claim < 1) return;
        S.tokens += claim; S.tokensEarned += claim; S.forks++;
        S.credits = 0; S.runEarned = 0;
        S.tiers = TIERS.map((_, i) => ({ l: i === 0 ? 1 : 0, m: false, p: 0, run: false }));
        floorAnim.fill(0); floorAnim[0] = 0.01;
        hideOv();
        api.sfx('win'); api.haptic(60);
        shake = 10; flashT = 1;
        burstCoins(SW * 0.5, SH * 0.5, 60, 280);
        api.toast(`⑂ Hard Fork! +${claim} tokens · ×${tokenMult().toFixed(2)} income`);
        sessionMilestones++;
        api.progress('tycoon_milestones', 1);
        shellReward(25, 60, 'Tycoon Tower: Hard Fork');
        save();
      }

      // ---------------------------------------------------------------- actions
      let lastTapSfx = 0;
      function tapCore(x, y) {
        const v = tapValue();
        earn(v);
        coreKick = 1;
        moneyBump = Math.min(1, moneyBump + 0.35);
        addPop(x + (Math.random() - 0.5) * 70, y - 10 - Math.random() * 30, '+' + fmt(v), time < boostUntil ? '#ffe066' : '#9dffcf', 20);
        burstCoins(x, y, 6, 140);
        const now = performance.now();
        if (now - lastTapSfx > 70) { api.sfx('pop'); lastTapSfx = now; }
        api.haptic(6);
      }
      function runTier(i) {
        const t = S.tiers[i];
        if (t.l <= 0) { buy(i); return; }
        if (!t.run && !t.m) { t.run = true; t.p = 0; api.sfx('click'); }
      }
      function buy(i) {
        const n = buyCount(i), c = costFor(i, n);
        if (S.credits < c || n < 1) { api.sfx('error'); return; }
        const t = S.tiers[i], before = t.l;
        S.credits -= c; t.l += n;
        if (before === 0) { floorAnim[i] = 0.01; api.sfx('level'); api.toast(`${TIERS[i][1]} ${TIERS[i][0]} unlocked!`); }
        else api.sfx('coin');
        api.haptic(10);
        const row = rows[i];
        row.buy.animate && row.buy.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' });
        floorPulse[i] = 1;
        for (const m of MILESTONES) {
          if (before < m && t.l >= m) {
            api.sfx('level');
            api.toast(`${TIERS[i][1]} ${TIERS[i][0]} hit ${m}! Profits ×2`);
            addPop(SW * 0.5, SH * 0.25, `${TIERS[i][1]} ×2 PROFIT`, '#ffd84d', 24);
            burstCoins(towerX(), floorY(i), 30, 220);
            sessionMilestones++;
            api.progress('tycoon_milestones', 1);
            shellReward(8, 20, `Tycoon Tower: ${TIERS[i][0]} ${m}`);
          }
        }
      }
      function hireManager(i) {
        const t = S.tiers[i], c = TIERS[i][5];
        if (t.m || t.l <= 0) return;
        if (S.credits < c) { api.sfx('error'); return; }
        S.credits -= c; t.m = true;
        if (!t.run) { t.run = true; t.p = 0; }
        api.sfx('power'); api.haptic(20);
        api.toast(`👔 Manager hired for ${TIERS[i][0]}`);
        burstCoins(towerX(), floorY(i), 20, 160);
      }
      function catchAirdrop() {
        boostUntil = Math.max(time, boostUntil) + 20;
        api.sfx('win'); api.haptic(40);
        addPop(airdrop.x, airdrop.y - 20, 'AIRDROP! ×7 for 20s', '#ffe066', 22);
        burstCoins(airdrop.x, airdrop.y, 40, 240, true);
        flashT = 0.6;
        airdrop = null;
        nextAirdrop = time + 45 + Math.random() * 45;
      }

      // ---------------------------------------------------------------- input
      function onWrapClick(e) {
        const b = e.target.closest('button[data-act]');
        if (!b) {
          if (ovKind === 'start') beginPlay();
          return;
        }
        const act = b.getAttribute('data-act'), i = +b.getAttribute('data-i');
        if (ovKind === 'start') { beginPlay(); return; }
        switch (act) {
          case 'run': runTier(i); break;
          case 'buy': buy(i); break;
          case 'mgr': hireManager(i); break;
          case 'mode': buyMode = (buyMode + 1) % 4; modeBtn.textContent = 'BUY ' + BUY_LABEL[buyMode]; api.sfx('click'); break;
          case 'fork': api.sfx('click'); showFork(); break;
          case 'dofork': doFork(); break;
          case 'exit': api.sfx('click'); showSummary(); break;
          case 'close': api.sfx('click'); hideOv(); break;
          case 'reallyexit': save(); api.exit(); break;
        }
      }
      function onStageDown(e) {
        if (ovKind) return;
        const r = cv.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        if (airdrop && Math.hypot(x - airdrop.x, y - airdrop.y) < 40) { catchAirdrop(); return; }
        const c = core();
        if (Math.hypot(x - c.x, y - c.y) < c.r * 1.35) tapCore(x, y);
        else if (x < SW * 0.5) { tapCore(c.x, c.y); }
      }
      function onKey(e) {
        if (e.repeat && e.code !== 'Space') return;
        if (ovKind === 'start') { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); beginPlay(); } return; }
        if (e.code === 'Escape') { if (ovKind) hideOv(); else showSummary(); return; }
        if (ovKind) return;
        if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); const c = core(); tapCore(c.x, c.y); }
        else if (/^Digit[0-9]$/.test(e.code)) { const d = +e.code.slice(5), i = d === 0 ? 9 : d - 1; if (e.shiftKey) runTier(i); else buy(i); }
        else if (e.code === 'KeyM') { buyMode = (buyMode + 1) % 4; modeBtn.textContent = 'BUY ' + BUY_LABEL[buyMode]; }
        else if (e.code === 'KeyA' && airdrop) catchAirdrop();
        else if (e.code === 'KeyF') showFork();
      }
      let hiddenAt = 0;
      function onVis() {
        if (document.hidden) { hiddenAt = Date.now(); save(); }
        else if (hiddenAt) {
          const secs = clamp((Date.now() - hiddenAt) / 1000, 0, OFFLINE_CAP);
          hiddenAt = 0; last = performance.now();
          const g = passiveRate(false) * secs;
          if (secs > 3 && g > 0) { earn(g); api.toast(`Welcome back! Managers earned ${fmt(g)}`); }
        }
      }
      wrap.addEventListener('click', onWrapClick);
      cv.addEventListener('pointerdown', onStageDown);
      window.addEventListener('keydown', onKey);
      document.addEventListener('visibilitychange', onVis);

      // ---------------------------------------------------------------- canvas FX state
      let SW = 1, SH = 1, DPR = 1;
      let coreKick = 0, moneyBump = 0, shake = 0, flashT = 0;
      const parts = [], pops = [];
      const floorAnim = S.tiers.map((t) => (t.l > 0 ? 1 : 0));
      const floorPulse = S.tiers.map(() => 0);
      const floorCoinT = S.tiers.map(() => 0);
      const stars = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random() * 0.7, p: Math.random() * 6.28, r: Math.random() * 1.2 + 0.4 }));
      const skyline = Array.from({ length: 22 }, (_, i) => ({ x: i / 22, w: 0.03 + Math.random() * 0.04, h: 0.08 + Math.random() * 0.22 }));
      function resizeStage() {
        SW = Math.max(1, stage.clientWidth); SH = Math.max(1, stage.clientHeight);
        DPR = Math.min(window.devicePixelRatio || 1, 2.5);
        cv.width = Math.round(SW * DPR); cv.height = Math.round(SH * DPR);
      }
      const towerW = () => clamp(SW * 0.3, 96, 210);
      const towerX = () => (SW < 520 ? SW * 0.27 : SW * 0.3);
      const groundY = () => SH - 16;
      function floorLayout() {
        const owned = [];
        for (let i = 0; i < TIERS.length; i++) if (floorAnim[i] > 0) owned.push(i);
        const avail = SH - 16 - 22 - 60;
        const fh = clamp(avail / Math.max(5, owned.length), 9, 44);
        return { owned, fh };
      }
      function floorY(i) {
        const { owned, fh } = floorLayout();
        let y = groundY() - 22;
        for (const k of owned) { const h = fh * easeOut(floorAnim[k]); if (k === i) return y - h / 2; y -= h; }
        return y;
      }
      function core() {
        const r = clamp(Math.min(SW * 0.17, SH * 0.27), 44, 105);
        return { x: SW < 520 ? SW * 0.7 : SW * 0.66, y: SH * 0.5, r };
      }
      function addPop(x, y, text, color, size) { pops.push({ x, y, text, color, size, t: 0 }); if (pops.length > 40) pops.shift(); }
      function burstCoins(x, y, n, spd = 160, gold) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, s = spd * (0.3 + Math.random() * 0.8);
          parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, t: 0, life: 0.6 + Math.random() * 0.6, gold: gold || Math.random() < 0.7, r: 2 + Math.random() * 3 });
        }
        if (parts.length > 400) parts.splice(0, parts.length - 400);
      }

      // ---------------------------------------------------------------- update
      function update(dt) {
        time += dt;
        if (started) {
          for (let i = 0; i < TIERS.length; i++) {
            const t = S.tiers[i];
            if (t.l <= 0 || !t.run) continue;
            const ct = TIERS[i][4];
            t.p += dt / ct;
            if (t.p >= 1) {
              const cycles = Math.floor(t.p);
              earn(revenue(i) * (t.m ? cycles : 1));
              floorPulse[i] = 1;
              if (time - floorCoinT[i] > 0.35) {
                floorCoinT[i] = time;
                const fy = floorY(i);
                parts.push({ x: towerX() + towerW() * 0.5, y: fy, vx: 60 + Math.random() * 40, vy: -120 - Math.random() * 60, t: 0, life: 0.8, gold: true, r: 3 });
                moneyBump = Math.min(1, moneyBump + 0.15);
              }
              if (t.m) t.p -= cycles; else { t.p = 0; t.run = false; }
            }
          }
          if (!airdrop && time > nextAirdrop) {
            airdrop = { x: -30, y0: SH * (0.18 + Math.random() * 0.35), y: 0, vx: Math.max(60, SW / 8), t: 0 };
            api.sfx('whoosh');
          }
        }
        if (airdrop) {
          airdrop.t += dt; airdrop.x += airdrop.vx * dt;
          airdrop.y = airdrop.y0 + Math.sin(airdrop.t * 2.2) * 14;
          if (airdrop.x > SW + 40) { airdrop = null; nextAirdrop = time + 40 + Math.random() * 40; }
        }
        for (let i = 0; i < floorAnim.length; i++) {
          if (floorAnim[i] > 0 && floorAnim[i] < 1) floorAnim[i] = Math.min(1, floorAnim[i] + dt * 2.5);
          floorPulse[i] *= Math.exp(-dt * 4);
        }
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i]; p.t += dt;
          p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.t > p.life) parts.splice(i, 1);
        }
        for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt; p.y -= 50 * dt; if (p.t > 1) pops.splice(i, 1); }
        coreKick *= Math.exp(-dt * 10);
        moneyBump *= Math.exp(-dt * 8);
        shake *= Math.exp(-dt * 8);
        flashT *= Math.exp(-dt * 3);
      }

      // ---------------------------------------------------------------- UI refresh (throttled)
      let uiT = 0;
      function refreshUI(force) {
        moneyEl.textContent = '💰 ' + fmt(S.credits);
        const rate = activeRate();
        const boosting = time < boostUntil;
        rateEl.textContent = `${fmt(rate)} / sec${boosting ? `  ·  🪂 ×7 ${Math.ceil(boostUntil - time)}s` : ''}`;
        rateEl.style.color = boosting ? '#ffe066' : '';
        const claim = Math.max(0, tokensFor(S.allTime) - S.tokensEarned);
        forkBtn.textContent = claim > 0 ? `⑂ +${claim}` : '⑂ Fork';
        forkBtn.classList.toggle('ready', claim > 0);
        infoEl.textContent = S.tokens ? `⑂ ${S.tokens} tokens · ×${tokenMult().toFixed(2)}` : 'Tap 🍋 to run · hire 👔 to automate';
        let maxOwned = 0;
        for (let i = 0; i < TIERS.length; i++) if (S.tiers[i].l > 0) maxOwned = i;
        for (let i = 0; i < TIERS.length; i++) {
          const row = rows[i], t = S.tiers[i], T = TIERS[i];
          const visible = i <= maxOwned + 2;
          setAttr(row, 'vis', (v) => { row.el.style.display = v ? '' : 'none'; }, visible);
          if (!visible) continue;
          const locked = t.l === 0;
          setAttr(row, 'locked', (v) => row.el.classList.toggle('locked', v), locked && i > maxOwned + 1);
          setTxt(row, 'lvl', row.lvl, String(t.l));
          const fast = T[4] < 0.35 && t.m;
          setAttr(row, 'fast', (v) => row.fill.classList.toggle('fast', v), fast && t.l > 0);
          setAttr(row, 'idle', (v) => row.icon.classList.toggle('idle', v), t.l > 0 && !t.m && !t.run);
          const per = revenue(i);
          setTxt(row, 'rev', row.rev, locked ? `Unlock for ${fmt(costFor(i, 1))}` : `${fmt(per || T[3])} / ${fmtTime(T[4])}${t.m ? ' · auto' : ''}`);
          const nm = nextMilestone(t.l);
          setTxt(row, 'ms', row.ms, nm ? `Lv ${nm}: ×2 profit` : 'Max milestones');
          if (t.m) {
            setTxt(row, 'mgr', row.mgr, '👔 Managed');
            setAttr(row, 'mgrd', (v) => { row.mgr.disabled = v; }, true);
          } else {
            setTxt(row, 'mgr', row.mgr, `Hire 👔 ${fmt(T[5])}`);
            setAttr(row, 'mgrd', (v) => { row.mgr.disabled = v; }, locked || S.credits < T[5]);
          }
          const n = buyCount(i), c = costFor(i, n);
          setTxt(row, 'bs', row.buyS, buyMode === 3 ? `Buy ×${n}` : `Buy ${BUY_LABEL[buyMode]}`);
          setTxt(row, 'bc', row.buyC, fmt(c));
          setAttr(row, 'bd', (v) => { row.buy.disabled = v; }, S.credits < c);
        }
      }
      function refreshBars() {
        for (let i = 0; i < TIERS.length; i++) {
          const t = S.tiers[i], row = rows[i];
          if (row.cache.fast) continue;
          const v = t.l > 0 && t.run ? clamp(t.p, 0, 1) : 0;
          row.fill.style.transform = `scaleX(${v.toFixed(3)})`;
        }
        const b = 1 + moneyBump * 0.12;
        moneyEl.style.transform = b > 1.002 ? `scale(${b.toFixed(3)})` : '';
      }

      // ---------------------------------------------------------------- render
      function render() {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        const boosting = time < boostUntil;
        const g = ctx.createLinearGradient(0, 0, 0, SH);
        g.addColorStop(0, boosting ? '#3a2470' : '#1d1048'); g.addColorStop(1, boosting ? '#6b3a1a' : '#3a1c6b');
        ctx.fillStyle = g; ctx.fillRect(0, 0, SW, SH);
        ctx.save();
        if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        // stars
        ctx.fillStyle = '#fff';
        for (const s of stars) { ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(time * 1.3 + s.p)); ctx.fillRect(s.x * SW, s.y * SH, s.r, s.r); }
        ctx.globalAlpha = 1;
        // skyline
        ctx.fillStyle = 'rgba(80,50,150,0.55)';
        for (const b of skyline) ctx.fillRect(b.x * SW, groundY() - b.h * SH, b.w * SW, b.h * SH);
        ctx.fillStyle = '#0d0722'; ctx.fillRect(0, groundY(), SW, SH);
        ctx.fillStyle = 'rgba(255,200,80,0.25)'; ctx.fillRect(0, groundY(), SW, 2);
        drawTower();
        drawCore();
        if (airdrop) drawAirdrop();
        // particles
        for (const p of parts) {
          const a = 1 - p.t / p.life;
          ctx.globalAlpha = a;
          ctx.fillStyle = p.gold ? '#ffd84d' : '#7dffcf';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
        }
        ctx.globalAlpha = 1;
        // pops
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const p of pops) {
          const k = p.t, s = k < 0.12 ? 0.6 + easeOut(k / 0.12) * 0.6 : 1.2 - Math.min(0.2, k - 0.12);
          ctx.globalAlpha = 1 - k * k;
          ctx.font = `900 ${Math.round(p.size * s)}px system-ui,sans-serif`;
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.5)';
          ctx.strokeText(p.text, p.x, p.y);
          ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
        }
        ctx.globalAlpha = 1;
        ctx.restore();
        if (flashT > 0.02) { ctx.fillStyle = `rgba(255,230,140,${flashT * 0.35})`; ctx.fillRect(0, 0, SW, SH); }
        if (boosting) {
          ctx.strokeStyle = `rgba(255,216,77,${0.5 + 0.3 * Math.sin(time * 6)})`; ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, SW - 4, SH - 4);
        }
      }

      function drawTower() {
        const tx = towerX(), tw = towerW(), x0 = tx - tw / 2;
        const { owned, fh } = floorLayout();
        let y = groundY();
        // lobby
        ctx.fillStyle = '#2b2150'; ctx.fillRect(x0 - 6, y - 22, tw + 12, 22);
        ctx.fillStyle = '#ffd84d'; ctx.fillRect(tx - 9, y - 16, 18, 16);
        ctx.fillStyle = 'rgba(255,216,77,0.25)'; ctx.fillRect(tx - 20, y - 2, 40, 2);
        y -= 22;
        for (const i of owned) {
          const h = fh * easeOut(floorAnim[i]);
          const hue = TIERS[i][6], pulse = floorPulse[i];
          const fg = ctx.createLinearGradient(x0, 0, x0 + tw, 0);
          fg.addColorStop(0, `hsl(${hue},55%,${30 + pulse * 18}%)`);
          fg.addColorStop(1, `hsl(${hue},60%,${18 + pulse * 12}%)`);
          ctx.fillStyle = fg; ctx.fillRect(x0, y - h, tw, h);
          ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x0, y - 1.5, tw, 1.5);
          // windows
          if (h > 8) {
            const cols = Math.floor((tw - 30) / 12), wh = Math.max(3, h * 0.42), wy = y - h / 2 - wh / 2;
            const step = Math.floor(time * 1.2);
            for (let c = 0; c < cols; c++) {
              const lit = ((c * 7 + i * 13 + step * (c % 3 + 1)) % 6) !== 0;
              ctx.fillStyle = lit ? `rgba(255,${210 + pulse * 40},${120 + pulse * 100},${0.55 + pulse * 0.45})` : 'rgba(20,10,40,0.7)';
              ctx.fillRect(x0 + 26 + c * 12, wy, 7, wh);
            }
            ctx.font = `${Math.round(clamp(h * 0.7, 9, 18))}px system-ui,sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
            ctx.fillText(TIERS[i][1], x0 + 13, y - h / 2 + 1);
          }
          if (S.tiers[i].m) { ctx.fillStyle = '#7dffb2'; ctx.fillRect(x0 + tw - 4, y - h + 2, 2, h - 4); }
          y -= h;
        }
        // roof + antenna + character
        ctx.fillStyle = '#3a2d6b'; ctx.fillRect(x0 - 4, y - 6, tw + 8, 6);
        ctx.strokeStyle = '#9b8fd0'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x0 + tw * 0.78, y - 6); ctx.lineTo(x0 + tw * 0.78, y - 34); ctx.stroke();
        const blink = Math.sin(time * 4) > 0;
        ctx.fillStyle = blink ? '#ff4d6d' : '#5a1a2a';
        ctx.beginPath(); ctx.arc(x0 + tw * 0.78, y - 36, 3.5, 0, 6.29); ctx.fill();
        if (blink) { ctx.fillStyle = 'rgba(255,77,109,0.25)'; ctx.beginPath(); ctx.arc(x0 + tw * 0.78, y - 36, 9, 0, 6.29); ctx.fill(); }
        ctx.font = '24px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#fff';
        ctx.fillText(charEmoji, x0 + tw * 0.35, y - 5 + Math.sin(time * 3) * -1.5);
      }

      function drawCore() {
        const c = core();
        const pulse = 1 + Math.sin(time * 2.5) * 0.025;
        const s = pulse * (1 - coreKick * 0.12);
        const boosting = time < boostUntil;
        // glow
        const gg = ctx.createRadialGradient(c.x, c.y, c.r * 0.3, c.x, c.y, c.r * 2);
        gg.addColorStop(0, boosting ? 'rgba(255,210,80,0.55)' : 'rgba(110,200,255,0.45)');
        gg.addColorStop(1, 'rgba(110,80,255,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 2, 0, 6.29); ctx.fill();
        // rotating rings
        ctx.save(); ctx.translate(c.x, c.y);
        ctx.lineWidth = 3;
        for (let k = 0; k < 2; k++) {
          ctx.save(); ctx.rotate(time * (k ? -0.8 : 0.5));
          ctx.strokeStyle = k ? 'rgba(255,216,77,0.7)' : 'rgba(125,255,207,0.7)';
          ctx.setLineDash([c.r * 0.35, c.r * 0.2]);
          ctx.beginPath(); ctx.arc(0, 0, c.r * (1.18 + k * 0.16) * (1 + coreKick * 0.08), 0, 6.29); ctx.stroke();
          ctx.restore();
        }
        ctx.setLineDash([]);
        // hex coin
        ctx.scale(s, s);
        ctx.rotate(Math.sin(time * 0.7) * 0.08);
        const hex = (r) => { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); };
        const cg = ctx.createLinearGradient(-c.r, -c.r, c.r, c.r);
        cg.addColorStop(0, '#fff3a8'); cg.addColorStop(0.45, '#ffc83d'); cg.addColorStop(1, '#d9741a');
        hex(c.r); ctx.fillStyle = cg; ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = '#8a4a00'; ctx.stroke();
        hex(c.r * 0.72); ctx.fillStyle = 'rgba(138,74,0,0.25)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
        // diamond glyph
        ctx.fillStyle = '#fffbe0';
        ctx.beginPath(); ctx.moveTo(0, -c.r * 0.42); ctx.lineTo(c.r * 0.26, 0); ctx.lineTo(0, c.r * 0.42); ctx.lineTo(-c.r * 0.26, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(138,74,0,0.35)';
        ctx.beginPath(); ctx.moveTo(0, -c.r * 0.42); ctx.lineTo(c.r * 0.26, 0); ctx.lineTo(0, c.r * 0.08); ctx.closePath(); ctx.fill();
        // shine sweep
        const sx = ((time * 0.6) % 2) * c.r * 3 - c.r * 1.5;
        ctx.save(); hex(c.r); ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.moveTo(sx - 10, -c.r); ctx.lineTo(sx + 12, -c.r); ctx.lineTo(sx - 8, c.r); ctx.lineTo(sx - 30, c.r); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.restore();
        if (started && S.allTime < 30) {
          ctx.font = '800 13px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.fillStyle = `rgba(255,255,255,${0.6 + 0.4 * Math.sin(time * 5)})`;
          ctx.fillText('TAP TO MINE', c.x, c.y + c.r * 1.42);
        }
      }

      function drawAirdrop() {
        const a = airdrop;
        ctx.save(); ctx.translate(a.x, a.y);
        ctx.rotate(Math.sin(a.t * 2.2) * 0.15);
        const gg = ctx.createRadialGradient(0, 0, 4, 0, 0, 40);
        gg.addColorStop(0, 'rgba(255,230,120,0.8)'); gg.addColorStop(1, 'rgba(255,200,60,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, 40, 0, 6.29); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-12, -6); ctx.lineTo(-16, -26); ctx.moveTo(12, -6); ctx.lineTo(16, -26); ctx.stroke();
        ctx.fillStyle = '#ff5fa2';
        ctx.beginPath(); ctx.arc(0, -26, 20, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd84d'; ctx.strokeStyle = '#8a4a00'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.rect(-12, -8, 24, 20); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#8a4a00'; ctx.fillRect(-2, -8, 4, 20);
        ctx.font = '900 10px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff'; ctx.fillText('×7', 0, 22);
        ctx.restore();
      }

      // ---------------------------------------------------------------- loop
      let alive = true, raf = 0, last = performance.now(), lw = 0, lh = 0;
      function frame(now) {
        if (!alive) return;
        raf = requestAnimationFrame(frame);
        if (stage.clientWidth !== lw || stage.clientHeight !== lh) { lw = stage.clientWidth; lh = stage.clientHeight; resizeStage(); }
        const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
        last = now;
        update(dt);
        uiT -= dt;
        if (uiT <= 0) { uiT = 0.1; refreshUI(); }
        refreshBars();
        render();
      }
      const autosave = setInterval(save, 4000);

      resizeStage();
      refreshUI(true);
      showStart();
      raf = requestAnimationFrame(frame);

      return {
        destroy() {
          alive = false;
          cancelAnimationFrame(raf);
          clearInterval(autosave);
          save();
          wrap.removeEventListener('click', onWrapClick);
          cv.removeEventListener('pointerdown', onStageDown);
          window.removeEventListener('keydown', onKey);
          document.removeEventListener('visibilitychange', onVis);
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
      };
    },
  });
})();
