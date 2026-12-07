// Ayo — Ayọ̀ Ọlọ́pọ́n, the Yoruba seed-sowing game from Nigeria, for ARCADIA (teen zone)
// Ruleset: Ayo "fours" (as commonly played in Nigeria, cf. Anan-anan) — counter-clockwise sowing, origin pit skipped on laps (12+),
// ANY pit that reaches exactly 4 during sowing is captured at once: by the owner of that row, or by the sower on the last seed.
// When a capture leaves 4 or fewer seeds, the capturer takes them too. Feeding obligation, 25+ wins, 24–24 draw, 50-turn stall split.
(() => {
  'use strict';
  const ID = 'ayo';

  // ===== ENGINE-START (pure rules + AI, no DOM; extracted by dev/ayo_rules_test.js) =====
  const Engine = (() => {
    // Pits 0–5 belong to player 0 (left→right from their seat), 6–11 to player 1.
    // Sowing goes 0→1→…→11→0, which is counter-clockwise on screen.
    const STALL = 50;      // turns in a row without a capture -> each side banks the seeds on its own row
    const WIN = 25;        // more than half of the 48 seeds
    const CAP = 4;         // any pit reaching exactly 4 is captured (row owner, or the sower on the last seed)
    const own = (i) => (i < 6 ? 0 : 1);
    const sideSum = (b, p) => { let t = 0; for (let k = p * 6; k < p * 6 + 6; k++) t += b[k]; return t; };
    function init(first, board) {
      return { b: board ? board.slice() : [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], st: [0, 0], turn: first || 0, noCap: 0, ply: 0, over: false, winner: -1, reason: '', last: -1 };
    }
    function clone(s) {
      return { b: s.b.slice(), st: s.st.slice(), turn: s.turn, noCap: s.noCap, ply: s.ply, over: s.over, winner: s.winner, reason: s.reason, last: s.last };
    }
    // Sow one seed per pit from the next pit on (origin pit skipped on laps when it held 12+).
    // FOURS RULE: every time a drop makes ANY pit exactly 4, those 4 seeds are captured on the spot:
    //   - by the player who owns that row, or
    //   - by the sower if it was the LAST seed of the move (wherever it lands).
    // Endgame: when a capture leaves 4 or fewer seeds on the board, the capturer takes those too.
    // RELAY SOWING: if the last seed lands in a pit that already had seeds (and does not make 4),
    // lift that whole pit and keep sowing from the next pit. The turn ends when the last seed lands
    // in an EMPTY pit, or when it makes a 4 (which the sower captures).
    function sow(s, pit, ev) {
      const b = s.b, me = s.turn;
      let seeds = b[pit], origin = pit, pos = pit, n = 0, lastWho = -1, drops = 0;
      b[pit] = 0; if (ev) ev.push({ t: 'pick', pit, n: seeds });
      while (seeds > 0) {
        pos = (pos + 1) % 12;
        if (pos === origin) { if (ev) ev.push({ t: 'skip', pit: pos }); continue; }
        b[pos]++; seeds--; drops++; if (ev) ev.push({ t: 'drop', pit: pos });
        if (b[pos] === CAP) {
          const who = seeds === 0 ? me : own(pos);
          b[pos] = 0; s.st[who] += CAP; n += CAP; lastWho = who;
          if (ev) ev.push({ t: 'cap', pits: [pos], who, n: CAP, last: seeds === 0 });
        } else if (seeds === 0 && b[pos] > 1 && drops < 1500) {
          seeds = b[pos]; b[pos] = 0; origin = pos;
          if (ev) ev.push({ t: 'pick', pit: pos, n: seeds, relay: true });
        }
      }
      if (lastWho >= 0) {
        let left = 0; for (let k = 0; k < 12; k++) left += b[k];
        if (left > 0 && left <= CAP) {
          const pits = []; for (let k = 0; k < 12; k++) if (b[k]) { pits.push(k); b[k] = 0; }
          s.st[lastWho] += left; n += left;
          if (ev) ev.push({ t: 'cap', pits, who: lastWho, n: left, sweep: true });
          s.swept = true;
        } else if (left === 0) s.swept = true;
      }
      return n;
    }
    function simulate(s0, pit, ev) {
      const s = clone(s0), me = s.turn;
      const cap = sow(s, pit, ev);
      s.noCap = cap ? 0 : s.noCap + 1; s.ply++; s.last = pit; s.turn = 1 - me;
      return s;
    }
    function rawMoves(s) { const r = [], base = s.turn * 6; for (let k = 0; k < 6; k++) if (s.b[base + k] > 0) r.push(base + k); return r; }
    // Feeding: if the opponent's row is empty you must choose a move that gives them seeds.
    function legalMoves(s) {
      if (s.over) return [];
      const ms = rawMoves(s), opp = 1 - s.turn;
      if (!ms.length || sideSum(s.b, opp) > 0) return ms;
      return ms.filter((m) => sideSum(simulate(s, m).b, opp) > 0);
    }
    // Bank every seed still on the board to the owner of its row.
    function finish(s, reason, ev) {
      for (let i = 0; i < 12; i++) if (s.b[i]) { if (ev) ev.push({ t: 'bank', pit: i, who: own(i), n: s.b[i] }); s.st[own(i)] += s.b[i]; s.b[i] = 0; }
      s.over = true; s.reason = reason;
      s.winner = s.st[0] > s.st[1] ? 0 : s.st[1] > s.st[0] ? 1 : -1;
    }
    function play(s0, pit, ev) {
      if (s0.over) throw new Error('game over');
      if (!legalMoves(s0).includes(pit)) throw new Error('illegal move ' + pit);
      const s = simulate(s0, pit, ev);
      if (s.swept) { delete s.swept; s.over = true; s.reason = 'sweep'; s.winner = s.st[0] > s.st[1] ? 0 : s.st[1] > s.st[0] ? 1 : -1; }
      else if (s.st[0] >= WIN || s.st[1] >= WIN) { // decided: seeds left on the board stay where they are
        s.over = true; s.reason = 'majority'; s.winner = s.st[0] >= WIN ? 0 : 1;
      }
      else if (s.st[0] === 24 && s.st[1] === 24) finish(s, 'draw', ev);
      else if (!legalMoves(s).length) {
        // The player to move has no legal move. Either their row is empty, or the opponent's row is
        // empty and no move can feed it: the game ends and the player to move takes the remaining
        // seeds (they are all on their own row, so banking each row to its owner does exactly that).
        finish(s, sideSum(s.b, s.turn) ? 'nofeed' : 'empty', ev);
      } else if (s.noCap >= STALL) finish(s, 'stall', ev);
      return s;
    }
    function evaluate(s, p) {
      const q = 1 - p, b = s.b, d = s.st[p] - s.st[q];
      if (s.over) return s.winner === p ? 1000 + d : s.winner === -1 ? 0 : -1000 + d;
      let v = d * 4 + (sideSum(b, p) - sideSum(b, q)) * 0.35;
      for (let k = 0; k < 6; k++) {
        const i = p * 6 + k, j = q * 6 + k;
        if (b[i] === CAP - 1) v += 0.15; // a 3 on your row pays you if the opponent sows through it
        if (b[j] === CAP - 1) v -= 0.15;
        if (b[i] > 11) v += 1.0;                // a loaded pit that can sweep the board
        if (b[j] > 11) v -= 1.0;
      }
      if (s.st[p] >= 20) v += (s.st[p] - 19) * 0.8; // near the winning line
      if (s.st[q] >= 20) v -= (s.st[q] - 19) * 0.8;
      return v;
    }
    // Cheap move ordering: captures first, then larger pits.
    function ordered(s) {
      const ms = legalMoves(s);
      if (ms.length < 2) return ms;
      return ms.map((m) => { const t = simulate(s, m); return { m, k: (t.st[s.turn] - s.st[s.turn]) * 10 + s.b[m] * 0.01 }; }).sort((x, y) => y.k - x.k).map((o) => o.m);
    }
    function* negamax(s, d, a, bt, ctx) {
      if ((++ctx.nodes & 127) === 0) yield;
      if (s.over || d <= 0) return evaluate(s, s.turn);
      const ms = ordered(s);
      if (!ms.length) return evaluate(s, s.turn);
      let best = -Infinity;
      for (let i = 0; i < ms.length; i++) {
        const v = -(yield* negamax(play(s, ms[i]), d - 1, -bt, -a, ctx));
        if (v > best) best = v;
        if (v > a) a = v;
        if (a >= bt) break;
      }
      return best;
    }
    // Iterative deepening; ctx.best always holds the best move of the last completed depth
    // and is always a member of legalMoves(s).
    function* think(s, maxDepth, ctx) {
      ctx.nodes = 0;
      const noise = ctx.noise || 0;
      const ms = ordered(s).map((m) => ({ m, v: 0, j: noise * Math.random() }));
      ctx.best = ms.length ? ms[0].m : -1; ctx.depth = 0; ctx.scores = ms;
      if (ms.length < 2) return;
      for (let d = 1; d <= maxDepth; d++) {
        for (const o of ms) o.v = -(yield* negamax(play(s, o.m), d - 1, -Infinity, Infinity, ctx)) + o.j;
        ms.sort((x, y) => y.v - x.v);
        ctx.best = ms[0].m; ctx.bestV = ms[0].v; ctx.depth = d;
        if (Math.abs(ms[0].v - ms[0].j) > 900) break;
      }
    }
    function bestMoveSync(s, depth, noise) { const ctx = { noise }; const g = think(s, depth, ctx); while (!g.next().done); return ctx.best; }
    return { init, clone, play, simulate, legalMoves, evaluate, think, bestMoveSync, own, sideSum, STALL, WIN, CAP };
  })();
  // ===== ENGINE-END =====

  // ===== ARCADIA-KIT (portraits via window.ArcadiaArt + PvP staking via window.ArcadiaWager; both optional) =====
  function makeKit(api, gameId) {
    const me = api.character || {};
    const myId = me.id != null ? me.id : null;
    const art = () => (typeof window !== 'undefined' && window.ArcadiaArt) || null;
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function ids() { try { const A = art(); return A && Array.isArray(A.ids) ? A.ids.slice() : []; } catch (e) { return []; } }
    // n distinct character ids that are not the player's own, chosen deterministically from `seed`
    function others(n, seed) {
      const all = ids().filter((x) => String(x) !== String(myId)), out = [];
      if (!all.length) { for (let i = 0; i < n; i++) out.push(null); return out; }
      for (let i = 0; i < n; i++) out.push(all[((seed || 0) + i * 3) % all.length]);
      return out;
    }
    // DOM portrait: SVG art when available, else the emoji in a tinted disc
    function html(id, emoji, size, pose, color) {
      try { const A = art(); if (A && A.svg && id != null) return `<span style="display:inline-block;width:${size}px;height:${size}px;line-height:0;vertical-align:middle">${A.svg(id, { size, pose: pose || 'idle', bg: false })}</span>`; } catch (e) { /* fall back */ }
      return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;background:radial-gradient(circle at 35% 30%,${color || '#ffd36e'}55,${color || '#ffd36e'}18 70%);font-size:${Math.round(size * 0.58)}px;line-height:1;vertical-align:middle">${esc(emoji || '🙂')}</span>`;
    }
    const imgCache = {};
    function img(id, size) {
      if (id == null) return null;
      const k = id + ':' + size; if (k in imgCache) return imgCache[k];
      let im = null; try { const A = art(); if (A && A.image) im = A.image(id, size); } catch (e) { im = null; }
      imgCache[k] = im; return im;
    }
    // Canvas portrait inside a circle of radius r centred at (x,y)
    function draw(ctx, id, emoji, x, y, r, ring) {
      ctx.save();
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      const im = img(id, 128);
      if (im && im.complete && im.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r * 0.96, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(im, x - r * 1.05, y - r * 1.0, r * 2.1, r * 2.1); ctx.restore(); }
      else { ctx.font = `${Math.round(r * 1.15)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(emoji || '🙂', x, y + r * 0.06); }
      if (ring) { ctx.lineWidth = Math.max(2, r * 0.12); ctx.strokeStyle = ring; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
    }
    // ---- staking
    const wager = {
      match: null, pending: false,
      available() { try { return !api.isKids && !!(window.ArcadiaWager && window.ArcadiaWager.open); } catch (e) { return false; } },
      async open(players) {
        this.match = null;
        if (!this.available()) return null;
        this.pending = true;
        try { this.match = (await window.ArcadiaWager.open({ game: gameId, players })) || null; } catch (e) { this.match = null; }
        this.pending = false;
        return this.match;
      },
      chip(el) { try { if (this.match && el && window.ArcadiaWager && window.ArcadiaWager.chip) { el.innerHTML = ''; window.ArcadiaWager.chip(el); return true; } } catch (e) { /* optional */ } return false; },
      label() { const m = this.match; if (!m) return ''; const s = +m.stake || 0; return `${s} ${m.token || 'ARB'} each · pot ${+(s * 2).toFixed(4)} ${m.token || 'ARB'}`; },
      settle(winner) {
        const m = this.match; this.match = null;
        if (!m) return Promise.resolve();
        try { const W = window.ArcadiaWager; if (W && W.settle) return Promise.resolve(W.settle(m.id, winner === 0 || winner === 1 ? winner : null)).catch(() => {}); } catch (e) { /* ignore */ }
        return Promise.resolve();
      },
    };
    return { myId, others, html, img, draw, wager, esc };
  }
  // ===== ARCADIA-KIT-END =====

  const PHRASES = {
    welcome: 'Ẹ káàbọ̀!', good: 'O ṣe dáadáa!', great: 'Ó ga jù!', win: 'Oríire!', wellDone: 'Ẹ kú iṣẹ́!', sorry: 'Ẹ pẹ̀lẹ́', thanks: 'Ẹ ṣé',
  };

  ArcadeGames.register({
    id: ID,
    title: 'Ayo',
    zone: 'teen',
    tagline: 'Sow, capture, outwit — the Yoruba seed game from Nigeria.',
    icon: '🫘',
    color: '#d9a441',

    create(root, api) {
      const S = api.storage;
      const settings = Object.assign({ mode: 'cpu', diff: 'medium', flip: true }, S.get('settings', {}));
      delete settings.rules; // older builds stored a ruleset choice; only the standard ruleset remains
      const stats = Object.assign({ played: 0, wins: 0, losses: 0, draws: 0, streak: 0, best: 0, diff: { easy: [0, 0], medium: [0, 0], hard: [0, 0] } }, S.get('stats', {}));
      const DIFF = {
        easy: { depth: 2, budget: 200, rand: 0.25, noise: 3, coins: 25, xp: 40, bonus: 0, label: 'Easy' },
        medium: { depth: 4, budget: 600, rand: 0.04, noise: 0.8, coins: 60, xp: 90, bonus: 20, label: 'Medium' },
        hard: { depth: 12, budget: 1600, rand: 0, noise: 0.05, coins: 120, xp: 170, bonus: 45, label: 'Hard' },
      };
      if (!DIFF[settings.diff]) settings.diff = 'medium';
      if (settings.mode !== 'cpu' && settings.mode !== 'pvp' && settings.mode !== 'online') settings.mode = 'cpu';
      for (const k of Object.keys(DIFF)) if (!Array.isArray(stats.diff[k])) stats.diff[k] = [0, 0];
      const charEmoji = (api.character && api.character.emoji) || '🙂';
      const kit = makeKit(api, ID), wager = kit.wager;
      const cpuIds = kit.others(3, 1), p2Id = kit.others(1, 6)[0];
      const CPU_NAMES = { easy: 'Baba Ayo', medium: 'Iya Oloja', hard: 'Oba Ayo' };
      const charId = (p) => online() ? ((net.room.players[p] && net.room.players[p].char) != null ? net.room.players[p].char : (p === net.seat ? kit.myId : p2Id)) : p === 0 ? kit.myId : settings.mode === 'pvp' ? p2Id : cpuIds[['easy', 'medium', 'hard'].indexOf(settings.diff)];
      const charColor = (p) => p === 0 ? ((api.character && api.character.color) || '#ffb347') : settings.mode === 'pvp' ? '#7fc8ff' : '#ff8a6a';
      let destroyed = false;
      // ---- online play (ArcadiaNet): net = { room, seat: 0|1|'spec', game: n, inbox: [], offs: [] }
      let net = null;
      const online = () => !!net;
      const netAvail = () => !!window.ArcadiaNet && !api.isKids;
      const playerName = () => (api.character && api.character.name) || 'Player';

      // ------------------------------------------------------------- DOM
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:#140a05;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#f6e3bd;user-select:none;-webkit-user-select:none;touch-action:none;';
      const style = document.createElement('style');
      style.textContent = `
.ayo-bar{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 10px;pointer-events:none}
.ayo-bar>*{pointer-events:auto}
.ayo-btn{font:700 14px system-ui,sans-serif;color:#f8e2b0;background:linear-gradient(#4a2c14,#2a170a);border:1px solid #b8862b;border-radius:12px;padding:9px 13px;box-shadow:inset 0 1px 0 rgba(255,220,150,.28),0 3px 10px rgba(0,0,0,.45);cursor:pointer;min-width:44px;transition:transform .08s,filter .15s}
.ayo-btn:active{transform:scale(.95)} .ayo-btn:disabled{opacity:.38;cursor:default}
.ayo-btn.ayo-gold{background:linear-gradient(#f5cf6e,#b7802a);color:#2b1606;border-color:#ffe6a3;text-shadow:0 1px 0 rgba(255,255,255,.4)}
.ayo-pill{font:700 14px system-ui,sans-serif;background:rgba(20,10,4,.72);border:1px solid rgba(214,166,72,.55);border-radius:999px;padding:7px 14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:62vw;box-shadow:0 2px 10px rgba(0,0,0,.4)}
.ayo-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(40,20,8,.78),rgba(8,4,2,.93));z-index:5}
.ayo-panel{width:min(430px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;box-sizing:border-box;padding:18px 18px 16px;border-radius:24px;border:1px solid rgba(232,184,92,.75);background:radial-gradient(120% 80% at 50% 0%,rgba(255,200,120,.16),rgba(0,0,0,0) 60%),linear-gradient(165deg,#5e3518,#341b0b 55%,#1f0f06);box-shadow:inset 0 1px 0 rgba(255,225,160,.35),inset 0 0 0 6px rgba(0,0,0,.12),inset 0 0 0 7px rgba(232,184,92,.25),0 30px 80px rgba(0,0,0,.7);text-align:center}
.ayo-title{font:700 46px 'Palatino Linotype','Book Antiqua',Georgia,serif;letter-spacing:1px;background:linear-gradient(#fff2c4,#e0a944 60%,#a86c1c);-webkit-background-clip:text;background-clip:text;color:transparent;margin:0;line-height:1.05;filter:drop-shadow(0 3px 2px rgba(0,0,0,.6))}
.ayo-sub{font:italic 15px Georgia,serif;color:#e9c98a;margin:4px 0 12px}
.ayo-lbl{font:700 11px system-ui;letter-spacing:1.5px;text-transform:uppercase;color:#c99c55;margin:10px 0 5px}
.ayo-seg{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
.ayo-seg button{flex:1 1 0;min-width:0;font:700 13px system-ui;color:#f1d9a8;background:rgba(0,0,0,.28);border:1px solid rgba(184,134,43,.55);border-radius:10px;padding:9px 6px;cursor:pointer}
.ayo-seg button.ayo-on{background:linear-gradient(#f2c862,#b47c25);color:#2a1505;border-color:#ffe3a0}
.ayo-big{display:block;width:100%;margin:16px 0 6px;font:800 20px system-ui;padding:14px;border-radius:14px}
.ayo-small{font-size:12.5px;color:#d9bc88;line-height:1.45;margin:6px 0 0}
.ayo-rules{text-align:left;font-size:13.5px;line-height:1.5;color:#f3dfb8} .ayo-rules h3{font:700 17px Georgia,serif;color:#f4c766;margin:12px 0 4px} .ayo-rules li{margin:3px 0}
.ayo-card{position:absolute;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:8px 16px 8px 8px;border-radius:999px;background:linear-gradient(180deg,rgba(62,34,14,.92),rgba(24,12,5,.92));border:1px solid rgba(214,166,72,.45);box-shadow:0 10px 28px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,220,150,.22);transition:box-shadow .35s,border-color .35s,opacity .35s,transform .35s;pointer-events:none;white-space:nowrap;z-index:2}
.ayo-card .ayo-pt{width:54px;height:54px;border-radius:50%;overflow:hidden;flex:none;background:radial-gradient(circle at 35% 30%,#7a4a22,#2a1508);box-shadow:inset 0 0 0 2px rgba(255,214,120,.55),0 3px 8px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center}
.ayo-card .ayo-pt svg{width:100%;height:100%}
.ayo-card .ayo-nm{font:700 15px Georgia,'Palatino Linotype',serif;color:#ffe9be;letter-spacing:.3px}
.ayo-card .ayo-st{font:600 11px system-ui;letter-spacing:1.2px;text-transform:uppercase;color:#c99c55;margin-top:2px}
.ayo-card .ayo-ct{font:800 26px Georgia,serif;color:#ffd36e;min-width:34px;text-align:right;margin-left:6px;text-shadow:0 2px 0 rgba(0,0,0,.5)}
.ayo-card .ayo-bar2{height:4px;border-radius:3px;background:rgba(255,255,255,.08);margin-top:5px;overflow:hidden;width:110px}.ayo-card .ayo-bar2 i{display:block;height:100%;background:linear-gradient(90deg,#b7802a,#ffe08a);transition:width .5s}
.ayo-card.ayo-act{border-color:#ffd36e;box-shadow:0 0 0 2px rgba(255,211,110,.35),0 0 30px rgba(255,190,80,.35),0 10px 28px rgba(0,0,0,.55)}
.ayo-card.ayo-act .ayo-st{color:#ffe08a}
.ayo-stake{position:absolute;top:56px;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:linear-gradient(90deg,rgba(18,40,70,.92),rgba(30,20,60,.92));border:1px solid rgba(120,190,255,.55);color:#cfe8ff;font:700 12px system-ui;white-space:nowrap;z-index:3;box-shadow:0 4px 14px rgba(0,0,0,.45)}
.ayo-face{display:flex;justify-content:center;align-items:flex-end;gap:18px;margin:6px 0 4px}.ayo-face>div{display:flex;flex-direction:column;align-items:center;font:700 13px system-ui;color:#e2c48e}.ayo-face b{font:800 28px Georgia,serif;color:#ffe2a0}
.ayo-face .ayo-w{filter:drop-shadow(0 0 14px rgba(255,210,110,.7))}.ayo-face .ayo-l{opacity:.75;filter:grayscale(.3)}
.ayo-stat{display:flex;justify-content:space-around;margin:10px 0;font-size:13px;color:#e2c48e} .ayo-stat b{display:block;font-size:22px;color:#ffe2a0}
`;
      wrap.appendChild(style);
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
      wrap.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      const topBar = document.createElement('div');
      topBar.className = 'ayo-bar'; topBar.style.top = '8px'; topBar.style.height = '42px'; topBar.style.justifyContent = 'space-between';
      const btnMenu = mkBtn('☰', () => (phase === 'menu' || phase === 'over' ? openMenu() : openPause()));
      const pill = document.createElement('div'); pill.className = 'ayo-pill';
      const btnRules = mkBtn('📜', () => openRules());
      topBar.append(btnMenu, pill, btnRules);
      const botBar = document.createElement('div');
      botBar.className = 'ayo-bar'; botBar.style.bottom = '10px'; botBar.style.height = '48px';
      const btnUndo = mkBtn('↶ Undo', () => undo());
      const btnHint = mkBtn('💡 Hint', () => hint());
      const btnFlip = mkBtn('⟳ Flip', () => { if (phase === 'input' && !flipAnim) startFlip(); });
      botBar.append(btnUndo, btnHint, btnFlip);
      const tip = document.createElement('div');
      tip.style.cssText = 'position:absolute;left:12px;right:12px;text-align:center;font:italic 13.5px Georgia,serif;color:#d9b880;opacity:.85;pointer-events:none;transition:opacity .5s';
      const TIPS = ['Seeds always travel counter-clockwise.', 'Any pit that reaches 4 is captured on the spot.', 'A 4 on your row is yours, even when your opponent makes it.', 'Your last seed takes a 4 anywhere, even on your own row.', 'Pits holding 3 are loaded: one more seed makes a 4.', 'A pit with 12+ seeds laps the board and skips its starting pit.', 'Relay: last seed in a full pit? Lift it and keep sowing.', 'Your turn ends in an empty pit or on a 4.', 'Tap during sowing to speed it up.', 'If your opponent runs dry, you must feed them.'];
      let tipI = 0, tipT = 0;
      const overlay = document.createElement('div'); overlay.className = 'ayo-ov'; overlay.style.display = 'none';
      const cards = [0, 1].map(() => { const d = document.createElement('div'); d.className = 'ayo-card'; d.innerHTML = '<div class="ayo-pt"></div><div><div class="ayo-nm"></div><div class="ayo-st"></div><div class="ayo-bar2"><i></i></div></div><div class="ayo-ct">0</div>'; return d; });
      const stakeBar = document.createElement('div'); stakeBar.className = 'ayo-stake';
      const stakeTxt = document.createElement('span'), chipHost = document.createElement('span'); stakeBar.append(stakeTxt, chipHost);
      wrap.append(tip, cards[0], cards[1], stakeBar, topBar, botBar, overlay);
      root.appendChild(wrap);
      function mkBtn(txt, fn) { const b = document.createElement('button'); b.className = 'ayo-btn'; b.textContent = txt; b.addEventListener('click', (e) => { e.stopPropagation(); ac(); fn(); }); return b; }

      // ------------------------------------------------------------- audio
      let actx = null, noiseBuf = null;
      function ac() {
        if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { try { actx = new AC(); } catch (e) { actx = null; } } }
        if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
        if (actx && !noiseBuf) { noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.2, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
        return actx;
      }
      function tok(pitch = 1, vol = 0.5, when = 0) {
        const a = ac(); if (!a) return;
        try {
          const t = a.currentTime + when;
          const o = a.createOscillator(), g = a.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(620 * pitch, t); o.frequency.exponentialRampToValueAtTime(190 * pitch, t + 0.07);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32 * vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
          o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.13);
          const n = a.createBufferSource(), f = a.createBiquadFilter(), g2 = a.createGain();
          n.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 2400 * pitch; f.Q.value = 4;
          g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.002); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
          n.connect(f).connect(g2).connect(a.destination); n.start(t); n.stop(t + 0.05);
        } catch (e) { /* audio is optional */ }
      }
      function marimba(freq, when = 0, vol = 0.25) {
        const a = ac(); if (!a) return;
        try {
          const t = a.currentTime + when;
          [1, 4].forEach((h, i) => {
            const o = a.createOscillator(), g = a.createGain();
            o.type = 'sine'; o.frequency.value = freq * h;
            g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol / (i * 3 + 1), t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + (i ? 0.25 : 0.9));
            o.connect(g).connect(a.destination); o.start(t); o.stop(t + 1);
          });
        } catch (e) { /* optional */ }
      }
      const rattle = (n) => { for (let i = 0; i < Math.min(n, 14); i++) tok(0.8 + Math.random() * 0.7, 0.35, i * 0.035 + Math.random() * 0.02); };
      const fanfare = () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => marimba(f, i * 0.11, 0.22));
      const sadTune = () => [392, 330, 294, 262].forEach((f, i) => marimba(f, i * 0.18, 0.18));

      // ------------------------------------------------------------- state
      let state = Engine.init(0);
      let starter = 0, bottomP = 0, phase = 'menu', history = [], lastMove = [-1, -1], hintPit = -1, cursor = 0;
      let queue = [], qTimer = 0, fast = false, settleT = 0, aiTimer = null, aiCtx = null, paused = false;
      let flipAnim = null, shake = 0, celebrate = 0, flash = [];
      const seeds = { pits: [], stores: [[], []], hand: [] };
      const floats = [], parts = [], motes = [], waves = [];
      let W = 0, H = 0, dpr = 1, L = null, boardImg = null, seedImgs = [];
      for (let i = 0; i < 26; i++) motes.push({ x: Math.random(), y: Math.random(), s: Math.random() * 1.6 + 0.4, v: Math.random() * 0.012 + 0.004, p: Math.random() * 6 });
      const isHuman = (p) => online() ? p === net.seat : settings.mode === 'pvp' || p === 0;
      const name = (p) => online() ? (p === net.seat ? 'You' : ((net.room.players[p] && net.room.players[p].name) || `Player ${p + 1}`)) : settings.mode === 'pvp' ? `Player ${p + 1}` : p === 0 ? 'You' : CPU_NAMES[settings.diff] || 'CPU';
      const avatar = (p) => online() ? (p === net.seat ? charEmoji : '🧑🏾') : settings.mode === 'pvp' ? (p === 0 ? charEmoji : '🧑🏾') : p === 0 ? charEmoji : '🤖';

      // ------------------------------------------------------------- layout & pre-render
      function resize() {
        W = wrap.clientWidth || 380; H = wrap.clientHeight || 700; dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        const portrait = W < 640 || W / H < 1;
        const cardH = 70, topH = 58 + (wager.match ? 26 : 0), botH = 66, availW = W - 16, availH = H - topH - botH - cardH * 2 - 30;
        let P;
        if (portrait) P = Math.min(availW / 6.5, availH / 4.5, 104); else P = Math.min(availW / 9.1, availH / 3.0, 140);
        P = Math.max(P, 30);
        const bw = portrait ? P * 6.5 : P * 9.0, bh = portrait ? P * 4.4 : P * 2.75;
        const cx = W / 2, cy = topH + (H - topH - botH) / 2;
        const L2 = { P, portrait, cx, cy, bw, bh, bx: cx - bw / 2, by: cy - bh / 2, pitR: P * 0.42, seedR: P * 0.098, rowDy: P * 0.56 };
        if (portrait) {
          const sw = P * 5.9, sh = P * 0.8;
          L2.store = [{ x: cx - sw / 2, y: cy + P * 1.16, w: sw, h: sh }, { x: cx - sw / 2, y: cy - P * 1.16 - sh, w: sw, h: sh }];
        } else {
          const sw = P * 1.1, sh = P * 2.1;
          L2.store = [{ x: cx + P * 3.12, y: cy - sh / 2, w: sw, h: sh }, { x: cx - P * 3.12 - sw, y: cy - sh / 2, w: sw, h: sh }];
        }
        L = L2;
        L.cardTop = Math.max(topH + 4, L.by - cardH - 14); L.cardBot = Math.min(H - botH - cardH, L.by + L.bh + 14);
        tip.style.top = Math.round(L.cardBot + cardH + 8) + 'px'; tip.style.display = H - botH - (L.cardBot + cardH) > 40 ? '' : 'none'; tip.textContent = TIPS[tipI];
        buildBoard(); buildSeeds(); buildBg(); placeCards();
      }
      // slot centre for a pit, given which player sits at the bottom
      function pitXY(pit, bp = bottomP) {
        const owner = pit < 6 ? 0 : 1, k = pit % 6, col = owner === bp ? k : 5 - k;
        return { x: L.cx + (col - 2.5) * L.P, y: L.cy + (owner === bp ? L.rowDy : -L.rowDy) };
      }
      const storeRect = (p) => L.store[p === bottomP ? 0 : 1];

      function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
      function gold(c, x0, y0, x1, y1) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, '#fff0b8'); g.addColorStop(0.35, '#d9a441'); g.addColorStop(0.6, '#8f5f1c'); g.addColorStop(1, '#f2c75c'); return g; }
      function buildBoard() {
        const m = 30, P = L.P, w = L.bw + m * 2, h = L.bh + m * 2;
        const cv = document.createElement('canvas'); cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
        const c = cv.getContext('2d'); c.scale(dpr, dpr);
        const ox = m, oy = m, R = P * 0.36;
        // drop shadow
        c.save(); c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 26; c.shadowOffsetY = 12; rr(c, ox, oy, L.bw, L.bh, R); c.fillStyle = '#3a1d0b'; c.fill(); c.restore();
        // wood body
        rr(c, ox, oy, L.bw, L.bh, R); c.save(); c.clip();
        let g = c.createLinearGradient(0, oy, 0, oy + L.bh); g.addColorStop(0, '#8e4f26'); g.addColorStop(0.5, '#a3602f'); g.addColorStop(1, '#6a3617'); c.fillStyle = g; c.fillRect(ox, oy, L.bw, L.bh);
        const rnd = mul(1234);
        for (let i = 0; i < 90; i++) {
          const y0 = oy + rnd() * L.bh, ph = rnd() * 9, ph2 = rnd() * 9, amp = 2 + rnd() * 7, dark = rnd() < 0.7;
          c.strokeStyle = dark ? `rgba(48,20,6,${0.06 + rnd() * 0.14})` : `rgba(255,196,130,${0.04 + rnd() * 0.08})`;
          c.lineWidth = 0.5 + rnd() * 2.2; c.beginPath();
          for (let x = ox - 5; x <= ox + L.bw + 5; x += 5) { const y = y0 + Math.sin(x * 0.011 + ph) * amp + Math.sin(x * 0.047 + ph2) * 1.6; x === ox - 5 ? c.moveTo(x, y) : c.lineTo(x, y); }
          c.stroke();
        }
        for (let k = 0; k < 2; k++) { // knots
          const kx = ox + L.bw * (0.2 + 0.6 * rnd()), ky = oy + L.bh * (0.15 + 0.7 * rnd());
          for (let r = 2; r < 16; r += 2.2) { c.strokeStyle = `rgba(50,22,8,${0.18 - r * 0.008})`; c.lineWidth = 1; c.beginPath(); c.ellipse(kx, ky, r * 2.4, r * 0.8, 0, 0, Math.PI * 2); c.stroke(); }
        }
        for (let i = 0; i < 2200; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,220,170,.04)'; c.fillRect(ox + rnd() * L.bw, oy + rnd() * L.bh, 1, 1); }
        g = c.createLinearGradient(0, oy, 0, oy + L.bh); g.addColorStop(0, 'rgba(255,235,200,.2)'); g.addColorStop(0.35, 'rgba(255,235,200,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = g; c.fillRect(ox, oy, L.bw, L.bh);
        c.restore();
        // bevel + brass inlay
        rr(c, ox + 1, oy + 1, L.bw - 2, L.bh - 2, R); g = c.createLinearGradient(0, oy, 0, oy + L.bh); g.addColorStop(0, 'rgba(255,215,160,.55)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); c.strokeStyle = g; c.lineWidth = 2; c.stroke();
        const ins = P * 0.13;
        rr(c, ox + ins, oy + ins, L.bw - ins * 2, L.bh - ins * 2, R * 0.7); c.strokeStyle = gold(c, ox, oy, ox + L.bw, oy + L.bh); c.lineWidth = Math.max(1.5, P * 0.035); c.stroke();
        rr(c, ox + ins * 1.5, oy + ins * 1.5, L.bw - ins * 3, L.bh - ins * 3, R * 0.6); c.strokeStyle = 'rgba(240,190,90,.35)'; c.lineWidth = 1; c.stroke();
        const sx = ox - L.bx, sy = oy - L.by; // board-space -> canvas offset
        // centre brass divider with diamonds
        c.strokeStyle = gold(c, L.cx - 3 * P + sx, 0, L.cx + 3 * P + sx, 0); c.lineWidth = Math.max(1.2, P * 0.025);
        c.beginPath(); c.moveTo(L.cx - 3 * P + sx, L.cy + sy); c.lineTo(L.cx + 3 * P + sx, L.cy + sy); c.stroke();
        for (let k = 0; k <= 6; k++) { const dx = L.cx + (k - 3) * P + sx, dy = L.cy + sy, d = P * 0.07; c.beginPath(); c.moveTo(dx, dy - d); c.lineTo(dx + d, dy); c.lineTo(dx, dy + d); c.lineTo(dx - d, dy); c.closePath(); c.fillStyle = gold(c, dx - d, dy - d, dx + d, dy + d); c.fill(); }
        [[ox + ins, oy + ins], [ox + L.bw - ins, oy + ins], [ox + ins, oy + L.bh - ins], [ox + L.bw - ins, oy + L.bh - ins]].forEach(([x, y]) => { const r = P * 0.075; const rg = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r); rg.addColorStop(0, '#fff5c8'); rg.addColorStop(0.5, '#d29a3a'); rg.addColorStop(1, '#6e4512'); c.fillStyle = rg; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); });
        // carved pits & stores
        const carve = (path, x, y, top, bot) => {
          c.save(); path(1.05); c.fillStyle = 'rgba(30,12,3,.35)'; c.fill();
          path(1); const rg = c.createRadialGradient(x, y + (bot - top) * 0.22, 0, x, y, (bot - top) * 0.7); rg.addColorStop(0, '#4d2812'); rg.addColorStop(1, '#170902'); c.fillStyle = rg; c.fill();
          c.clip(); const lg = c.createLinearGradient(0, top, 0, bot); lg.addColorStop(0, 'rgba(0,0,0,.7)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(255,190,120,.16)'); c.fillStyle = lg; c.fill();
          c.restore();
          path(1); const eg = c.createLinearGradient(0, top, 0, bot); eg.addColorStop(0, 'rgba(20,8,2,.9)'); eg.addColorStop(1, 'rgba(255,205,150,.5)'); c.strokeStyle = eg; c.lineWidth = Math.max(1.2, P * 0.03); c.stroke();
        };
        for (let pit = 0; pit < 12; pit++) {
          const q = pitXY(pit, 0), x = q.x + sx, y = q.y + sy, r = L.pitR;
          carve((s) => { c.beginPath(); c.arc(x, y, r * s, 0, Math.PI * 2); }, x, y, y - r, y + r);
        }
        L.store.forEach((s) => { const x = s.x + sx, y = s.y + sy; carve((k) => rr(c, x - (k - 1) * 4, y - (k - 1) * 4, s.w + (k - 1) * 8, s.h + (k - 1) * 8, Math.min(s.w, s.h) * 0.48), x + s.w / 2, y + s.h / 2, y, y + s.h); });
        boardImg = { cv, x: L.bx - m, y: L.by - m, w, h };
      }
      // Indigo adire cloth under a warm lamp: pre-rendered once per resize
      let bgImg = null;
      function buildBg() {
        const cv = document.createElement('canvas'); cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
        const c = cv.getContext('2d'); c.scale(dpr, dpr);
        let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a1426'); g.addColorStop(1, '#0d0a16'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        const rnd = mul(99), u = Math.max(38, Math.min(W, H) / 9);
        c.lineWidth = 1.4;
        for (let y = -u; y < H + u; y += u) for (let x = -u; x < W + u; x += u) {
          const ox = ((y / u) & 1) ? u / 2 : 0, cx = x + ox, cy = y, k = rnd();
          c.strokeStyle = `rgba(120,150,230,${0.07 + rnd() * 0.05})`;
          if (k < 0.5) { for (let r = u * 0.12; r < u * 0.42; r += u * 0.1) { c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke(); } }
          else { c.beginPath(); for (let a = 0; a < 8; a++) { const t = a * Math.PI / 4; c.moveTo(cx + Math.cos(t) * u * 0.08, cy + Math.sin(t) * u * 0.08); c.lineTo(cx + Math.cos(t) * u * 0.36, cy + Math.sin(t) * u * 0.36); } c.stroke(); c.fillStyle = 'rgba(140,170,240,.08)'; c.beginPath(); c.arc(cx, cy, u * 0.06, 0, Math.PI * 2); c.fill(); }
        }
        for (let i = 0; i < 2500; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(160,180,255,.03)'; c.fillRect(rnd() * W, rnd() * H, 1, 1 + rnd() * 2); }
        g = c.createRadialGradient(W / 2, L.cy, Math.min(W, H) * 0.1, W / 2, L.cy, Math.max(W, H) * 0.75);
        g.addColorStop(0, 'rgba(255,170,90,.20)'); g.addColorStop(0.45, 'rgba(60,30,20,.15)'); g.addColorStop(1, 'rgba(0,0,0,.82)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        bgImg = cv;
      }
      function placeCards() {
        if (!L) return;
        for (let p = 0; p < 2; p++) { const bottom = p === bottomP; cards[p].style.top = Math.round(bottom ? L.cardBot : L.cardTop) + 'px'; }
      }
      const cardCache = ['', ''];
      function updateCards() {
        for (let p = 0; p < 2; p++) {
          const c = cards[p], n = seeds.stores[p] ? seeds.stores[p].length : 0;
          const key = charId(p) + '|' + name(p) + '|' + settings.mode + settings.diff;
          if (cardCache[p] !== key) { cardCache[p] = key; c.querySelector('.ayo-pt').innerHTML = kit.html(charId(p), avatar(p), 54, 'idle', charColor(p)); c.querySelector('.ayo-nm').textContent = name(p); }
          const active = inGame() && !state.over && state.turn === p;
          const sub = active ? (phase === 'remote' ? 'Thinking…' : phase === 'think' ? 'Thinking…' : phase === 'anim' || phase === 'settle' ? 'Sowing…' : 'Your move') : settings.mode === 'cpu' && p === 1 ? DIFF[settings.diff].label + ' CPU' : 'Waiting';
          const st = c.querySelector('.ayo-st'); if (st.textContent !== sub) st.textContent = sub;
          const ct = c.querySelector('.ayo-ct'); if (ct.textContent !== String(n)) { ct.textContent = String(n); c.querySelector('.ayo-bar2 i').style.width = Math.min(100, n / 25 * 100) + '%'; }
          c.classList.toggle('ayo-act', active);
          c.style.opacity = phase === 'menu' ? '0' : '1';
        }
      }
      function mul(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
      function buildSeeds() {
        const cols = [['#c9c8bf', '#8b8b82', '#4a4a44'], ['#bdc2a6', '#7f8665', '#3f4430'], ['#d8c8a4', '#a08a62', '#5a4528'], ['#b7b1a4', '#7c766a', '#3d3a33'], ['#9c7c5e', '#6a4a30', '#2e1d10'], ['#dcdad2', '#a3a198', '#595851']];
        const r = L.seedR, s = Math.ceil(r * 2.6 * dpr);
        seedImgs = cols.map(([hi, mid, lo]) => {
          const cv = document.createElement('canvas'); cv.width = cv.height = s; const c = cv.getContext('2d'); c.scale(s / 2.6, s / 2.6); c.translate(1.3, 1.3);
          const g = c.createRadialGradient(-0.35, -0.38, 0.05, 0, 0, 1.05); g.addColorStop(0, hi); g.addColorStop(0.55, mid); g.addColorStop(1, lo);
          c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 1, 0.86, 0, 0, Math.PI * 2); c.fill();
          c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 0.05; c.beginPath(); c.ellipse(0.1, 0.05, 0.62, 0.48, 0.3, 0.4, 2.2); c.stroke();
          c.fillStyle = 'rgba(40,25,12,.55)'; c.beginPath(); c.ellipse(0.55, 0.28, 0.12, 0.07, 0.6, 0, Math.PI * 2); c.fill();
          c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(-0.38, -0.42, 0.26, 0.14, -0.6, 0, Math.PI * 2); c.fill();
          c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.ellipse(0.35, 0.5, 0.25, 0.08, -0.3, 0, Math.PI * 2); c.fill();
          return cv;
        });
      }

      // ------------------------------------------------------------- seed sprites
      function newSeed() { return { x: L ? L.cx : 0, y: L ? L.cy : 0, v: (Math.random() * seedImgs.length) | 0, rot: Math.random() * 6.28, jx: Math.random() - 0.5, jy: Math.random() - 0.5, fly: null, lift: 0 }; }
      function rebuildSeeds(snap) {
        seeds.pits = []; seeds.hand = []; seeds.stores = [[], []];
        for (let i = 0; i < 12; i++) { seeds.pits.push([]); for (let k = 0; k < state.b[i]; k++) seeds.pits[i].push(newSeed()); }
        for (let p = 0; p < 2; p++) for (let k = 0; k < state.st[p]; k++) seeds.stores[p].push(newSeed());
        if (snap) forEachSeed((sd, tx, ty) => { sd.x = tx; sd.y = ty; sd.fly = null; });
      }
      function pitSlot(pit, i, n) {
        const c = pitXY(pit), r = L.seedR, R = L.pitR - r * 1.1;
        const sp = Math.min(r * 1.08, R / Math.sqrt(Math.max(n, 1)));
        const a = i * 2.39996, d = sp * Math.sqrt(i + 0.5);
        const layer = d > R ? Math.floor(i / 14) : 0;
        const dd = Math.min(d, R);
        return { x: c.x + Math.cos(a) * dd, y: c.y + Math.sin(a) * dd - layer * r * 0.25 };
      }
      function storeCells(p) {
        const key = p === bottomP ? 0 : 1;
        if (L.cells && L.cells[key]) return L.cells[key];
        const s = storeRect(p), r = L.seedR, pad = r * 1.7, cells = [], rnd = mul(77 + key);
        const cols = Math.max(1, Math.floor((s.w - pad * 2) / (r * 1.8)) + 1), rows = Math.max(1, Math.floor((s.h - pad * 2) / (r * 1.6)) + 1);
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          const px = s.x + pad + (cols > 1 ? x * (s.w - pad * 2) / (cols - 1) : s.w / 2 - pad), py = s.y + pad + (rows > 1 ? y * (s.h - pad * 2) / (rows - 1) : s.h / 2 - pad);
          cells.push({ x: px, y: py, d: Math.pow(px - s.x - s.w / 2, 2) + Math.pow((py - s.y - s.h / 2) * 1.5, 2) + rnd() * r * r * 2 });
        }
        cells.sort((a, b) => a.d - b.d);
        L.cells = L.cells || []; L.cells[key] = cells; return cells;
      }
      function storeSlot(p, i) {
        const cells = storeCells(p), c = cells[i % cells.length], layer = Math.floor(i / cells.length);
        return { x: c.x + layer * L.seedR * 0.7, y: c.y - layer * L.seedR * 0.45 };
      }
      let handPos = { x: 0, y: 0, tx: 0, ty: 0 };
      function forEachSeed(fn) {
        const j = L.seedR * 0.35;
        for (let i = 0; i < 12; i++) { const a = seeds.pits[i]; for (let k = 0; k < a.length; k++) { const q = pitSlot(i, k, a.length); fn(a[k], q.x + a[k].jx * j, q.y + a[k].jy * j, 0); } }
        for (let p = 0; p < 2; p++) { const a = seeds.stores[p]; for (let k = 0; k < a.length; k++) { const q = storeSlot(p, k); fn(a[k], q.x + a[k].jx * j * 2, q.y + a[k].jy * j * 2, 0); } }
        const hd = seeds.hand; for (let k = 0; k < hd.length; k++) { const a = k * 2.39996, d = L.seedR * 1.1 * Math.sqrt(k + 0.5); fn(hd[k], handPos.x + Math.cos(a) * d, handPos.y + Math.sin(a) * d * 0.7, 1); }
      }
      function launch(sd, delay, dur, h) { sd.fly = { t: -(delay || 0), dur: dur || 0.3, sx: sd.x, sy: sd.y, h: h == null ? L.P * 0.55 : h, landed: false }; }

      // ------------------------------------------------------------- game flow
      function netStart(room) {
        net = { room, seat: room.seat, game: 0, inbox: [], offs: [] };
        settings.mode = 'online';
        // Replay anything that happened before we arrived (spectators, reloads)
        const past = [];
        for (const m of room.history) {
          if (m.t === 'rematch' && m.data && m.data.game > net.game) { net.game = m.data.game; past.length = 0; }
          else if (m.t === 'move' && m.data && m.data.game === net.game) past.push(m.data);
        }
        net.offs.push(room.on('move', (d, m) => { if (m.mine || !d) return; net.inbox.push(d); netPump(); }));
        net.offs.push(room.on('rematch', (d) => { if (!d || d.game <= net.game) return; netSettle(null); net.game = d.game; net.inbox = []; beginGame(true); }));
        net.offs.push(room.on('leave', (d, m) => {
          if (m.mine || (m.seat !== 0 && m.seat !== 1)) return;
          const who = (room.players[m.seat] && room.players[m.seat].name) || 'Your opponent';
          if (net.seat === 'spec') { api.toast && api.toast(who + ' left the match'); return; }
          netSettle(null); stopAI(); phase = 'over'; updateUI();
          showOverlay(`<div class="ayo-title" style="font-size:30px">${kit.esc(who)} left</div><div class="ayo-sub">The match has ended.</div>
            <button class="ayo-btn ayo-gold ayo-big" data-a="newroom">New online match</button>
            <div class="ayo-seg"><button data-a="menu">Menu</button><button data-a="exit">Exit</button></div>`);
        }));
        net.offs.push(room.on('hello', () => { cardCache[0] = cardCache[1] = ''; }));
        beginGame(false);
        if (past.length) {
          for (const d of past) { if (state.over) break; if (d.ply === state.ply && Engine.legalMoves(state).includes(d.pit)) { state = Engine.play(state, d.pit); lastMove[1 - state.turn] = d.pit; } }
          queue = []; rebuildSeeds(true); phase = 'settle'; settleT = 0.2;
        }
        if (net.seat === 'spec') floatText(L.cx, L.cy - L.P, 'Watching live', '#9fd4ff', 20);
        else floatText(L.cx, L.cy - L.P, (state.turn === net.seat ? 'You start' : name(state.turn) + ' starts'), '#9fd4ff', 18, 0.9);
        updateUI();
      }
      function netPump() {
        if (!online() || phase !== 'remote') return;
        while (net.inbox.length) {
          const d = net.inbox[0];
          if (d.game !== net.game || d.ply < state.ply) { net.inbox.shift(); continue; }
          if (d.ply > state.ply) return; // wait for the missing move
          net.inbox.shift();
          if (!Engine.legalMoves(state).includes(d.pit)) continue;
          playMove(d.pit); return;
        }
      }
      function netWager() {
        const W2 = window.ArcadiaWager;
        if (!online() || net.seat === 'spec' || !W2 || !W2.online) return Promise.resolve(null);
        const g = net.game;
        return Promise.resolve().then(() => W2.online({ room: net.room, game: ID, title: 'Ayo', players: [0, 1].map((k) => (net.room.players[k] && net.room.players[k].name) || 'Player ' + (k + 1)) }))
          .catch(() => null).then((m) => { if (net && net.game === g) net.wm = m || null; return m; });
      }
      function netSettle(winnerSeat) {
        if (!net || !net.wm) return Promise.resolve();
        const m = net.wm; net.wm = null;
        try { return Promise.resolve(window.ArcadiaWager.settle(m, winnerSeat)).catch(() => {}); } catch (e) { return Promise.resolve(); }
      }
      function netLeave() {
        if (!net) return;
        netSettle(null);
        net.offs.forEach((f) => f()); try { net.room.close(); } catch (e) { /* ignore */ }
        net = null; cardCache[0] = cardCache[1] = '';
      }
      function startGame(again) {
        if (settings.mode === 'online' && netAvail()) {
          if (online()) { if (net.seat !== 'spec') net.room.send('rematch', { game: net.game + 1 }); return; }
          stopAI(); overlay.style.display = 'none'; phase = 'wager'; updateUI(); pill.textContent = 'Finding an opponent…';
          const inv = window.ArcadiaNet.takeInvite && window.ArcadiaNet.takeInvite(ID);
          window.ArcadiaNet.lobby({ game: ID, title: 'Ayo', name: playerName(), char: kit.myId, code: inv && inv.code }).then((room) => {
            if (destroyed) { if (room) room.close(); return; }
            if (!room) { openMenu(); return; }
            netStart(room);
          });
          return;
        }
        if (settings.mode === 'pvp' && wager.available()) {
          if (wager.pending) return;
          if (wager.match) wager.settle(null);
          stopAI(); overlay.style.display = 'none'; phase = 'wager'; updateUI(); pill.textContent = 'Agreeing the stakes…';
          wager.open([name(0), name(1)]).then(() => { if (destroyed) { wager.settle(null); return; } beginGame(again); });
          return;
        }
        beginGame(again);
      }
      function showStake() {
        if (wager.match) { stakeTxt.textContent = '🔒 Staked match · ' + wager.label(); stakeBar.style.display = 'flex'; wager.chip(chipHost); }
        else { stakeBar.style.display = 'none'; chipHost.innerHTML = ''; }
        resize();
      }
      function abandonStake() { if (wager.match) { wager.settle(null); showStake(); } }
      function beginGame(again) {
        stopAI(); overlay.style.display = 'none'; showStake();
        starter = online() ? (net.room.seed + net.game) % 2 : again ? 1 - starter : 0; // alternate who opens on rematches
        state = Engine.init(starter);
        history = []; lastMove = [-1, -1]; hintPit = -1; queue = []; floats.length = 0; parts.length = 0; celebrate = 0;
        bottomP = online() ? (net.seat === 1 ? 1 : 0) : settings.mode === 'pvp' && settings.flip ? starter : 0;
        cursor = bottomP * 6; resize(); rebuildSeeds(false);
        forEachSeed((sd, tx, ty) => { sd.x = L.cx + (Math.random() - 0.5) * L.bw; sd.y = -40 - Math.random() * 200; launch(sd, Math.random() * 0.5, 0.55, 0); });
        floatText(L.cx, L.cy, PHRASES.welcome + ' Welcome!', '#ffe08a', 26);
        for (let i = 0; i < 6; i++) tok(0.9 + Math.random() * 0.5, 0.25, 0.25 + i * 0.07);
        phase = 'settle'; settleT = 0.7; paused = false; updateUI();
        if (online() && net.seat !== 'spec' && window.ArcadiaWager && window.ArcadiaWager.online) {
          phase = 'wager'; updateUI(); pill.textContent = 'Agreeing the stakes…';
          const g = net.game;
          netWager().then(() => { if (destroyed || !online() || net.game !== g || phase !== 'wager') return; phase = 'settle'; settleT = 0.2; updateUI(); });
        }
      }
      function nextTurn(afterMove) {
        hintPit = -1;
        if (state.over) return endGame();
        if (afterMove && settings.mode === 'pvp' && settings.flip && bottomP !== state.turn) { startFlip(); return; }
        if (isHuman(state.turn)) { phase = 'input'; const ms = Engine.legalMoves(state); if (!ms.includes(cursor)) cursor = ms[0]; if (Engine.sideSum(state.b, 1 - state.turn) === 0) floatText(L.cx, L.cy, 'Feed your opponent!', '#ffd27a', 18); }
        else if (online()) { phase = 'remote'; updateUI(); netPump(); return; }
        else startAI();
        updateUI();
      }
      function playMove(pit) {
        if (state.over) return;
        if (isHuman(state.turn) && !online()) history.push({ s: Engine.clone(state), last: lastMove.slice() });
        if (online() && isHuman(state.turn)) net.room.send('move', { pit, ply: state.ply, game: net.game });
        const ev = [], who = state.turn;
        state = Engine.play(state, pit, ev);
        lastMove[who] = pit; hintPit = -1;
        const drops = ev.filter((e) => e.t === 'drop').length;
        queue = ev.map((e) => Object.assign(e, { drops }));
        phase = 'anim'; qTimer = 0; fast = false; updateUI();
      }
      function runEvent(e) {
        const sp = fast ? 0.3 : 1, P = L.P;
        if (e.t === 'pick') {
          const a = seeds.pits[e.pit]; seeds.hand.push(...a); seeds.pits[e.pit] = [];
          const c = pitXY(e.pit); handPos.tx = c.x; handPos.ty = c.y - P * 0.55; handPos.x = c.x; handPos.y = c.y - P * 0.3;
          a.forEach((sd) => launch(sd, 0, 0.22 * sp, P * 0.2));
          tok(0.7, 0.35); flash.push({ pit: e.pit, t: 0.5, c: '#ffd36e' });
          if (e.relay) floatText(c.x, c.y - P * 0.6, 'Relay +' + a.length, '#9fe3ff', 15); else if (a.length >= 12) floatText(c.x, c.y - P * 0.6, a.length + ' seeds — full lap!', '#9fe3ff', 14);
          return 0.22 * sp;
        }
        if (e.t === 'skip') { // 12+ seeds: the hand passes over the pit it emptied
          const c = pitXY(e.pit); handPos.tx = c.x; handPos.ty = c.y - P * 0.7;
          flash.push({ pit: e.pit, t: 0.45, c: '#7fd9ff' }); floatText(c.x, c.y - P * 0.55, 'skip', '#9fe3ff', 13);
          return 0.16 * (fast ? 0.3 : 1);
        }
        if (e.t === 'drop') {
          const sd = seeds.hand.shift() || newSeed(); const c = pitXY(e.pit);
          handPos.tx = c.x; handPos.ty = c.y - P * 0.55;
          seeds.pits[e.pit].push(sd); launch(sd, 0, 0.26 * sp, P * 0.45); sd.tok = 0.9 + Math.random() * 0.35;
          const base = e.drops > 30 ? 0.085 : e.drops > 14 ? 0.12 : 0.17;
          return base * sp;
        }
        if (e.t === 'cap') {
          const hum = isHuman(e.who), s = storeRect(e.who); let i = 0;
          e.pits.forEach((p) => { flash.push({ pit: p, t: 1.0, c: '#ff8a3d' }); seeds.pits[p].forEach((sd) => { seeds.stores[e.who].push(sd); launch(sd, 0.3 * sp + i * 0.03 * sp, 0.55 * sp, P * 0.9); i++; }); seeds.pits[p] = []; });
          e.pits.forEach((p, k) => { const q = pitXY(p); waves.push({ x: q.x, y: q.y, r0: L.pitR * 0.6, r1: L.pitR * 2.1, t: -k * 0.08, life: 0.7, c: '#ffb04a', lw: 6 }); sparkle(q.x, q.y, 14); });
          setTimeoutSafe(() => { rattle(e.n); burst(s.x + s.w / 2, s.y + s.h / 2, '#ffd36e', 26 + e.n * 2); waves.push({ x: s.x + s.w / 2, y: s.y + s.h / 2, r0: 10, r1: Math.max(s.w, s.h) * 0.7, t: 0, life: 0.8, c: '#ffe08a', lw: 8 }); if (e.pits.length > 1) floatText(L.cx, L.cy + L.P * 0.45, 'Chain ×' + e.pits.length, '#ffd36e', 22); }, 450 * sp);
          floatText(s.x + s.w / 2, s.y + s.h / 2, '+' + e.n, e.who === 0 ? '#ffe28a' : '#ffb18a', 30);
          const msg = e.n >= 6 ? PHRASES.great + ' Excellent!' : PHRASES.good + ' Good job!';
          if (settings.mode === 'pvp' || hum) floatText(L.cx, L.cy - L.P * 0.05, msg, '#fff1c2', 20, 0.4);
          else floatText(L.cx, L.cy, (online() ? name(e.who) : 'CPU') + ' captures ' + e.n, '#ffb894', 18, 0.4);
          shake = Math.min(10, 3 + e.n * 0.6); api.haptic && api.haptic(30);
          return (e.last || e.sweep ? 1.0 : 0.6) * sp;
        }
        if (e.t === 'slam') { (e.pits || []).forEach((p) => flash.push({ pit: p, t: 1.0, c: '#7fd9ff' })); floatText(L.cx, L.cy, 'Grand slam — would take every seed, so nothing is captured', '#9fe3ff', Math.max(12, Math.min(17, W / 30))); tok(0.5, 0.4); return 1.1 * sp; }
        if (e.t === 'bank') {
          seeds.pits[e.pit].forEach((sd, i) => { seeds.stores[e.who].push(sd); launch(sd, i * 0.02, 0.6 * sp, P * 0.6); });
          seeds.pits[e.pit] = []; flash.push({ pit: e.pit, t: 0.8, c: '#9fe3ff' }); rattle(e.n);
          return 0.18 * sp;
        }
        return 0.05;
      }
      function verifySync() {
        let bad = false; for (let i = 0; i < 12; i++) if (seeds.pits[i].length !== state.b[i]) bad = true;
        if (seeds.stores[0].length !== state.st[0] || seeds.stores[1].length !== state.st[1] || seeds.hand.length) bad = true;
        if (bad) rebuildSeeds(true);
      }

      // ------------------------------------------------------------- AI (chunked so the UI never blocks)
      function stopAI() { if (aiTimer) clearTimeout(aiTimer); aiTimer = null; aiCtx = null; }
      function search(s, depth, budget, noise, done) {
        stopAI();
        const c = { noise }, gen = Engine.think(s, depth, c), t0 = performance.now();
        aiCtx = c;
        const step = () => {
          aiTimer = null; if (aiCtx !== c) return;
          if (paused) { aiTimer = setTimeout(step, 100); return; }
          const ts = performance.now(); let r = { done: false };
          while (performance.now() - ts < 9) { r = gen.next(); if (r.done) break; }
          if (r.done || performance.now() - t0 > budget) { aiCtx = null; done(c); } else aiTimer = setTimeout(step, 0);
        };
        aiTimer = setTimeout(step, 16);
      }
      function startAI() {
        phase = 'think'; updateUI();
        const D = DIFF[settings.diff], t0 = performance.now();
        search(state, D.depth, D.budget, D.noise, (c) => {
          let mv = c.best; const ms = Engine.legalMoves(state);
          if (Math.random() < D.rand) mv = ms[(Math.random() * ms.length) | 0];
          const wait = Math.max(0, 550 - (performance.now() - t0));
          setTimeoutSafe(() => { if (phase === 'think') playMove(mv); }, wait);
        });
      }
      function hint() {
        if (phase !== 'input') return;
        btnHint.disabled = true;
        search(state, 12, 700, 0, (c) => { hintPit = c.best; btnHint.disabled = false; const q = pitXY(hintPit); floatText(q.x, q.y - L.P * 0.6, 'Try this pit', '#9dffb0', 15); tok(1.3, 0.3); updateUI(); });
      }
      function undo() {
        if (wager.match || !history.length || (phase !== 'input' && phase !== 'think')) return;
        stopAI(); const h = history.pop(); state = h.s; lastMove = h.last; hintPit = -1;
        if (settings.mode === 'pvp' && settings.flip) bottomP = state.turn;
        rebuildSeeds(true); tok(0.6, 0.3); nextTurn();
      }
      const timers = new Set();
      function setTimeoutSafe(fn, ms) { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; }

      // ------------------------------------------------------------- end of round
      function endGame() {
        phase = 'over'; stopAI(); updateUI();
        const w = state.winner, D = DIFF[settings.diff], cpu = settings.mode === 'cpu';
        stats.played++;
        let title, sub, reward = null, score;
        if (cpu) {
          const won = w === 0;
          score = state.st[0] + (won ? D.bonus + 10 : 0);
          if (won) { stats.wins++; stats.streak++; stats.diff[settings.diff][0]++; title = `${PHRASES.win} You win!`; sub = `${PHRASES.wellDone} Well done — ${D.label} CPU beaten.`; reward = { coins: D.coins + Math.min(30, stats.streak * 5), xp: D.xp, reason: `Ayo win (${D.label})` }; }
          else if (w === 1) { stats.losses++; stats.streak = 0; stats.diff[settings.diff][1]++; title = 'CPU wins'; sub = `${PHRASES.sorry} — hard luck. Try again!`; reward = { coins: 5, xp: 15, reason: 'Ayo round' }; }
          else { stats.draws++; title = 'Draw — 24 : 24'; sub = 'Perfectly balanced.'; reward = { coins: Math.round(D.coins / 3), xp: Math.round(D.xp / 2), reason: 'Ayo draw' }; }
        } else if (online()) {
          const me = net.seat, spec = me === 'spec';
          score = spec ? 0 : state.st[me];
          if (spec) { title = w === -1 ? 'Draw!' : `${name(w)} wins!`; sub = 'Thanks for watching.'; }
          else if (w === me) { stats.wins++; stats.streak++; title = `${PHRASES.win} You win!`; sub = `You beat ${name(1 - me)} online.`; reward = { coins: 80, xp: 120, reason: 'Ayo online win' }; }
          else if (w === -1) { stats.draws++; title = 'Draw — 24 : 24'; sub = 'Perfectly balanced.'; reward = { coins: 25, xp: 50, reason: 'Ayo online draw' }; }
          else { stats.losses++; stats.streak = 0; title = `${name(w)} wins`; sub = `${PHRASES.sorry} — ask for a rematch!`; reward = { coins: 10, xp: 30, reason: 'Ayo online' }; }
        } else {
          score = Math.max(state.st[0], state.st[1]);
          title = w === -1 ? 'Draw!' : `${PHRASES.win} Player ${w + 1} wins!`; sub = w === -1 ? 'Shared honours.' : `${PHRASES.wellDone} Well played, both.`;
          reward = { coins: 15, xp: 30, reason: 'Ayo 2-player' };
        }
        const reason = { majority: 'More than half the seeds (25+) captured.', sweep: 'The last seeds on the board were swept up with the final capture.', draw: 'All 48 seeds split evenly.', stall: `${Engine.STALL} turns in a row with no capture — each player kept the seeds on their own row.`, nofeed: 'The empty row could not be fed — the player to move took the remaining seeds.', empty: 'A player had no move — the remaining seeds were taken.' }[state.reason] || '';
        if (w !== -1 && (online() ? w === net.seat : cpu ? w === 0 : true)) { api.progress('board_wins', 1); celebrate = 4; fanfare(); confetti(); } else if (cpu && w === 1) sadTune();
        api.progress('rounds', 1);
        if (reward) api.reward(reward);
        const rs = (online() && net.seat === 'spec') ? { best: stats.best, isNewBest: false } : (api.reportScore(score) || { best: score, isNewBest: false });
        stats.best = Math.max(stats.best, score); S.set('stats', stats);
        const staked = !!wager.match, pot = wager.label();
        const settled = online() ? netSettle(w === -1 ? null : w) : staked ? new Promise((res) => setTimeoutSafe(res, 1300)).then(() => wager.settle(w === -1 ? null : w)) : Promise.resolve();
        const face = (p) => `<div class="${w === -1 ? '' : w === p ? 'ayo-w' : 'ayo-l'}">${kit.html(charId(p), avatar(p), w === p ? 92 : 70, w === -1 ? 'idle' : w === p ? 'win' : 'sad', charColor(p))}${kit.esc(name(p))}<b>${state.st[p]}</b></div>`;
        settled.then(() => { if (destroyed) return; showStake(); setTimeoutSafe(() => showOverlay(`
          <div class="ayo-face">${face(0)}<div style="align-self:center;font:800 22px Georgia;color:#c99c55">vs</div>${face(1)}</div>
          <div class="ayo-title" style="font-size:34px">${title}</div>${staked ? `<div class="ayo-small" style="color:#9fd4ff">🔒 Stake settled · ${pot}${w === -1 ? ' · refunded' : ''}</div>` : ''}
          <div class="ayo-sub">${sub}</div>
          <div class="ayo-small">${reason}</div>
          <div class="ayo-stat"><div>Score<b>${score}</b></div><div>Best<b>${rs.best != null ? rs.best : stats.best}${rs.isNewBest ? ' 🏆' : ''}</b></div>${cpu ? `<div>Streak<b>${stats.streak}</b></div>` : ''}</div>
          ${reward ? `<div class="ayo-small">+${reward.coins} 🪙 · +${reward.xp} XP</div>` : ''}
          ${online() && net.seat === 'spec' ? '' : `<button class="ayo-btn ayo-gold ayo-big" data-a="again">${online() ? 'Rematch' : 'Play again'}</button>`}
          <div class="ayo-seg"><button data-a="menu">Menu</button><button data-a="exit">Exit</button></div>
          <div class="ayo-small" style="margin-top:12px">${PHRASES.thanks} — thank you for playing.</div>`), staked ? 50 : 1500); });
      }
      function confetti() { const cols = ['#ffd36e', '#f29e4c', '#fff3c4', '#9a9c94', '#c94f2a']; for (let i = 0; i < 110; i++) parts.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.6, y: -10 - Math.random() * H * 0.3, vx: (Math.random() - 0.5) * 120, vy: 60 + Math.random() * 160, life: 3 + Math.random() * 2, t: 0, c: cols[i % cols.length], s: 3 + Math.random() * 4, rot: Math.random() * 6, g: 60, conf: true }); }

      // ------------------------------------------------------------- overlays
      function showOverlay(html) {
        overlay.innerHTML = `<div class="ayo-panel">${html}</div>`; overlay.style.display = 'flex';
        overlay.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); ac(); tok(1.1, 0.3); act(b.dataset.a, b); }));
      }
      function act(a, b) {
        if (a === 'start' || a === 'again') startGame(a === 'again');
        else if (a === 'newroom') { netLeave(); settings.mode = 'online'; startGame(false); }
        else if (a === 'menu') { abandonStake(); netLeave(); openMenu(); }
        else if (a === 'exit') { abandonStake(); netLeave(); api.exit(); }
        else if (a === 'rules') openRules();
        else if (a === 'back') { if (phase === 'menu') openMenu(); else resume(); }
        else if (a === 'resume') resume();
        else if (a.startsWith('set:')) { const [, k, v] = a.split(':'); settings[k] = v === 'true' ? true : v === 'false' ? false : v; S.set('settings', settings); openMenu(); }
      }
      function seg(key, opts) { return `<div class="ayo-seg">${opts.map(([v, t]) => `<button data-a="set:${key}:${v}" class="${String(settings[key]) === String(v) ? 'ayo-on' : ''}">${t}</button>`).join('')}</div>`; }
      const inGame = () => phase !== 'menu' && phase !== 'over' && phase !== 'wager';
      function resume() { overlay.style.display = 'none'; paused = false; lastT = performance.now(); }
      function openPause() {
        if (!inGame()) return;
        paused = true;
        showOverlay(`<div class="ayo-title" style="font-size:34px">Paused</div><div class="ayo-sub">The seeds will wait for you.</div>
          <div class="ayo-face"><div>${kit.html(charId(0), avatar(0), 64, 'idle', charColor(0))}${kit.esc(name(0))}<b>${state.st[0]}</b></div><div style="align-self:center;font:800 20px Georgia;color:#c99c55">vs</div><div>${kit.html(charId(1), avatar(1), 64, 'idle', charColor(1))}${kit.esc(name(1))}<b>${state.st[1]}</b></div></div>${wager.match ? `<div class="ayo-small" style="color:#9fd4ff">🔒 Staked match · leaving now refunds both stakes</div>` : ''}
          <button class="ayo-btn ayo-gold ayo-big" data-a="resume">Resume</button>
          <div class="ayo-seg"><button data-a="rules">📜 Rules</button><button data-a="menu">New game</button><button data-a="exit">Exit</button></div>`);
      }
      function openMenu() {
        stopAI(); paused = false;
        phase = 'menu'; updateUI();
        const d = stats.diff;
        showOverlay(`
          <div style="font-size:40px;line-height:1">🫘</div>
          <h1 class="ayo-title">Ayo</h1>
          <div class="ayo-sub">Ayọ̀ Ọlọ́pọ́n · the Yoruba seed game · ${PHRASES.welcome}</div>
          <div class="ayo-lbl">Mode</div>${seg('mode', [['cpu', '🤖 vs CPU'], ['online', '🌐 Online'], ['pvp', '👥 Same device']])}
          ${settings.mode === 'online' ? `<div class="ayo-small" style="color:#9fd4ff">Play a friend on their own phone. Create a room, share the invite link or code, and the match starts when they join. Others can join the same code to watch.</div>` : settings.mode === 'cpu' ? `<div class="ayo-lbl">Difficulty</div>${seg('diff', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']])}` : `<div class="ayo-lbl">Pass &amp; play</div>${seg('flip', [['true', 'Flip board each turn'], ['false', 'Keep board fixed']])}${wager.available() ? '<div class="ayo-small" style="color:#9fd4ff">🔒 Optional ARB stake before the match. Spectators can back a side.</div>' : ''}`}
          <button class="ayo-btn ayo-gold ayo-big" data-a="start">${settings.mode === 'online' ? 'Create or join a match' : 'Tap to start'}</button>
          <div class="ayo-small">Tap a pit on your side to sow counter-clockwise. Last seed in a full pit? Lift it and keep sowing (relay). Any pit that reaches 4 is captured on the spot. First to 25 seeds wins.</div>
          <div class="ayo-stat"><div>Wins<b>${stats.wins}</b></div><div>Easy<b>${d.easy[0]}</b></div><div>Medium<b>${d.medium[0]}</b></div><div>Hard<b>${d.hard[0]}</b></div><div>Best<b>${stats.best}</b></div></div>
          <div class="ayo-seg"><button data-a="rules">📜 Rules</button><button data-a="exit">Exit</button></div>`);
      }
      function openRules() {
        if (inGame()) paused = true; // freeze sowing / CPU thinking while the rules are open
        showOverlay(`
          <div class="ayo-title" style="font-size:30px">How to play</div>
          <div class="ayo-rules">
          <p><b>Ayọ̀</b> with the <b>fours</b> rule. The board has 2 rows of 6 pits with 4 seeds in each (48 seeds). The near row is yours. Seeds you capture go to your store.</p>
          <h3>Your turn</h3><ul>
          <li>Pick one of your pits that has seeds. Lift them all and sow one seed into each pit <b>counter-clockwise</b>, starting with the next pit.</li>
          <li><b>Big pits:</b> if the pit holds 12 or more seeds, the sowing goes all the way round. The pit you started from is <b>skipped</b> and stays empty.</li>
          <li><b>Relay:</b> if your last seed lands in a pit that already has seeds (and doesn't make 4), lift <b>all</b> of that pit and keep sowing from the next pit.</li>
          <li>Your turn ends when your last seed drops into an <b>empty</b> pit, or when it makes a 4 (you capture it).</li></ul>
          <h3>Capturing: the fours rule</h3><ul>
          <li>Whenever a seed you drop makes <b>any pit exactly 4</b>, those 4 seeds are captured straight away, even in the middle of your move.</li>
          <li>The pit's <b>owner</b> takes them: a 4 on your row is yours, a 4 on your opponent's row is theirs.</li>
          <li><b>Last seed bonus:</b> if your <b>last seed</b> makes a pit 4, <b>you</b> take it, whichever row it is on.</li>
          <li>The same works when your opponent sows: if they make a 4 on your row, you take it.</li>
          <li><b>Clean-up:</b> when a capture leaves 4 or fewer seeds on the board, the player who made it takes those too and the game ends.</li></ul>
          <h3>Feeding</h3><ul>
          <li>If your opponent's row is empty, you <b>must</b> make a move that gives them seeds.</li>
          <li>If no move can feed them, the game ends and each player keeps the seeds on their own row.</li></ul>
          <h3>End of the game</h3><ul>
          <li>The first player to capture <b>25 or more</b> seeds wins. 24–24 is a draw.</li>
          <li>The game also ends when the player to move has no legal move. The remaining seeds go as described above.</li>
          <li><b>Endless endgames:</b> if <b>${Engine.STALL} turns in a row</b> pass without a capture, the seeds are just going round in circles. The game ends and each player keeps the seeds on their own row. The pill at the top shows the countdown for the last 10 turns.</li></ul>
          <h3>Controls</h3><p>Tap a glowing pit, or press keys <b>1–6</b> (numbered from your left), or use <b>←/→</b> then <b>Enter</b>. Press <b>H</b> for a hint, <b>U</b> to undo and <b>Esc</b> to pause. Tap during sowing to speed it up.</p>
          <h3>Yoruba corner</h3><p>Ẹ káàbọ̀: welcome · O ṣe dáadáa: good job · Ó ga jù: excellent · Oríire: congratulations · Ẹ kú iṣẹ́: well done · Ẹ pẹ̀lẹ́: sorry / sympathy · Ẹ ṣé: thank you.</p>
          </div>
          <button class="ayo-btn ayo-gold ayo-big" data-a="back">Got it</button>`);
      }

      // ------------------------------------------------------------- UI text
      function updateUI() {
        let t = '';
        if (phase === 'menu') t = 'Ayo';
        else if (phase === 'over') t = state.winner === -1 ? 'Draw' : `${name(state.winner)} ${settings.mode === 'cpu' && state.winner === 0 ? 'win' : 'wins'}!`;
        else if (phase === 'think') t = '🤖 CPU is thinking…';
        else if (phase === 'anim' || phase === 'settle') t = 'Sowing…';
        else if (phase === 'flip') t = 'Passing the board…';
        else if (phase === 'remote') t = net && net.seat === 'spec' ? `👀 ${name(state.turn)} to move` : `⏳ ${name(state.turn)} is thinking…`;
        else if (online()) t = '🌐 Your move';
        else t = settings.mode === 'cpu' ? `${charEmoji} Your turn` : `${avatar(state.turn)} Player ${state.turn + 1}'s turn`;
        const left = Engine.STALL - state.noCap;
        if (inGame() && phase !== 'settle' && !state.over && left <= 10) t += ` · ${left} to split`;
        pill.textContent = t;
        btnUndo.disabled = online() || !history.length || !!wager.match || !(phase === 'input' || phase === 'think');
        btnHint.disabled = phase !== 'input';
        btnFlip.style.display = settings.mode === 'pvp' ? '' : 'none';
        botBar.style.visibility = phase === 'menu' ? 'hidden' : 'visible';
      }

      // ------------------------------------------------------------- effects
      function floatText(x, y, text, color, size, delay) { floats.push({ x, y, text, color, size: size || 18, t: -(delay || 0), life: 1.6 }); }
      function burst(x, y, color, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 40 + Math.random() * 160; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.6 + Math.random() * 0.6, t: 0, c: color, s: 1.5 + Math.random() * 2.5, g: 220 }); } }
      function startFlip() { flipAnim = { t: 0 }; phase = 'flip'; tok(0.5, 0.25); updateUI(); }

      // ------------------------------------------------------------- input
      function pitAt(x, y) {
        for (let i = 0; i < 12; i++) { const q = pitXY(i); if (Math.hypot(x - q.x, y - q.y) < L.pitR * 1.2) return i; }
        return -1;
      }
      function tryPlay(pit) {
        if (phase !== 'input' || !isHuman(state.turn)) return;
        const ms = Engine.legalMoves(state);
        if (ms.includes(pit)) { stopAI(); btnHint.disabled = false; tok(1.15, 0.45); playMove(pit); return; }
        if (Engine.own(pit) !== state.turn) { floatText(L.cx, L.cy, 'Pick a pit on your side', '#ffcf9a', 15); }
        else if (state.b[pit] === 0) floatText(pitXY(pit).x, pitXY(pit).y, 'Empty', '#ffcf9a', 14);
        else floatText(L.cx, L.cy, 'You must give your opponent seeds!', '#ffcf9a', 15);
        tok(0.45, 0.3); shake = 3;
      }
      function onDown(e) {
        ac(); if (paused || !L) return;
        const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        if (phase === 'anim' || phase === 'settle') { fast = true; return; }
        const pit = pitAt(x, y); if (pit >= 0) { cursor = pit; tryPlay(pit); }
      }
      function onKey(e) {
        if (overlay.style.display !== 'none') {
          if (e.target && e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return; // native button activation
          if ((e.key === 'Enter' || e.key === ' ') && (phase === 'menu' || phase === 'over')) { e.preventDefault(); ac(); startGame(phase === 'over'); }
          else if ((e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') && inGame()) { e.preventDefault(); resume(); }
          return;
        }
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (inGame()) openPause(); return; }
        if (phase === 'anim' || phase === 'settle') { fast = true; return; }
        if (phase !== 'input') return;
        const me = state.turn, k = e.key;
        const col = (p) => (Engine.own(p) === bottomP ? p % 6 : 5 - (p % 6));
        if (k >= '1' && k <= '6') { const p = me * 6 + (+k - 1); cursor = p; tryPlay(p); }
        else if (k === 'ArrowLeft' || k === 'ArrowRight') {
          e.preventDefault();
          const c0 = Engine.own(cursor) === me ? col(cursor) : 0, c = Math.max(0, Math.min(5, c0 + (k === 'ArrowRight' ? 1 : -1)));
          cursor = me * 6 + (me === bottomP ? c : 5 - c); tok(1.6, 0.12);
        } else if (k === 'Enter' || k === ' ') { e.preventDefault(); tryPlay(cursor); }
        else if (k === 'h' || k === 'H') hint();
        else if (k === 'u' || k === 'U') undo();
      }
      function onVis() { if (document.hidden && !paused && inGame() && overlay.style.display === 'none') openPause(); }

      // ------------------------------------------------------------- loop
      let raf = 0, lastT = performance.now(), time = 0;
      function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
        if (paused || !L) return;
        time += dt; update(dt); draw();
      }
      function update(dt) {
        if (phase === 'anim') {
          qTimer -= dt;
          while (qTimer <= 0 && queue.length) qTimer += runEvent(queue.shift());
          if (!queue.length && qTimer <= 0) { phase = 'settle'; settleT = 0.25; }
        }
        if (phase === 'settle') {
          let flying = false; forEachSeed((sd) => { if (sd.fly) flying = true; });
          if (!flying) { settleT -= dt; if (settleT <= 0) { verifySync(); nextTurn(true); } }
        }
        if (flipAnim) {
          flipAnim.t += dt / 0.7;
          if (flipAnim.t >= 1) { flipAnim = null; bottomP = 1 - bottomP; forEachSeed((sd) => { sd.x = 2 * L.cx - sd.x; sd.y = 2 * L.cy - sd.y; if (sd.fly) { sd.fly.sx = 2 * L.cx - sd.fly.sx; sd.fly.sy = 2 * L.cy - sd.fly.sy; } }); handPos.x = 2 * L.cx - handPos.x; handPos.y = 2 * L.cy - handPos.y; buildBoard(); placeCards(); if (phase === 'flip') nextTurn(); }
        }
        handPos.x += (handPos.tx - handPos.x) * Math.min(1, dt * 14); handPos.y += (handPos.ty - handPos.y) * Math.min(1, dt * 14);
        forEachSeed((sd, tx, ty) => {
          if (sd.fly) {
            const f = sd.fly; f.t += dt;
            if (f.t < 0) return;
            const p = Math.min(1, f.t / f.dur), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2, arc = Math.sin(Math.PI * p);
            sd.x = f.sx + (tx - f.sx) * e; sd.y = f.sy + (ty - f.sy) * e - f.h * arc; sd.lift = f.h * arc;
            if (p >= 1) { sd.fly = null; sd.lift = 0; if (sd.tok) { tok(sd.tok, 0.45); dust(tx, ty); sd.tok = 0; } }
          } else { sd.x += (tx - sd.x) * Math.min(1, dt * 12); sd.y += (ty - sd.y) * Math.min(1, dt * 12); sd.lift = 0; }
        });
        for (let i = floats.length - 1; i >= 0; i--) { floats[i].t += dt; if (floats[i].t > floats[i].life) floats.splice(i, 1); }
        for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; if (p.conf) { p.vx *= 0.99; p.rot += dt * 5; } if (p.t > p.life) parts.splice(i, 1); }
        for (let i = waves.length - 1; i >= 0; i--) { waves[i].t += dt; if (waves[i].t > waves[i].life) waves.splice(i, 1); }
        for (let i = flash.length - 1; i >= 0; i--) { flash[i].t -= dt; if (flash[i].t <= 0) flash.splice(i, 1); }
        shake = Math.max(0, shake - dt * 30);
        tipT += dt; if (tipT > 9) { tipT = 0; tipI = (tipI + 1) % TIPS.length; tip.textContent = TIPS[tipI]; }
        if (celebrate > 0) { celebrate -= dt; if (Math.random() < dt * 6) burst(Math.random() * W, H * (0.2 + Math.random() * 0.4), ['#ffd36e', '#fff3c4', '#f29e4c'][(Math.random() * 3) | 0], 18); }
      }
      function sparkle(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 140; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.5 + Math.random() * 0.5, t: 0, c: ['#fff1b8', '#ffc552', '#ff8a3d'][i % 3], s: 1.2 + Math.random() * 2, g: 120 }); } }
      function dust(x, y) { for (let i = 0; i < 4; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 50, vy: -Math.random() * 40, life: 0.35, t: 0, c: 'rgba(255,220,170,.8)', s: 1.2, g: 80 }); }

      function draw() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (bgImg) ctx.drawImage(bgImg, 0, 0, W, H); else { ctx.fillStyle = '#120d1c'; ctx.fillRect(0, 0, W, H); }
        updateCards();
        for (const m of motes) { m.y -= m.v * 0.016; if (m.y < -0.02) m.y = 1.02; ctx.fillStyle = `rgba(255,210,140,${0.1 + 0.08 * Math.sin(time * 1.3 + m.p)})`; ctx.beginPath(); ctx.arc(m.x * W + Math.sin(time * 0.4 + m.p) * 10, m.y * H, m.s, 0, 6.28); ctx.fill(); }
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        if (flipAnim) { const a = Math.PI * (flipAnim.t < 0.5 ? 2 * flipAnim.t * flipAnim.t : 1 - Math.pow(-2 * flipAnim.t + 2, 2) / 2); ctx.translate(L.cx, L.cy); ctx.rotate(a); ctx.translate(-L.cx, -L.cy); }
        ctx.drawImage(boardImg.cv, boardImg.x, boardImg.y, boardImg.w, boardImg.h);
        drawHighlights();
        const fl = [];
        forEachSeed((sd, tx, ty, inHand) => { if (sd.fly || inHand) fl.push(sd); else drawSeed(sd, 1); });
        drawCounts();
        seeds.hand.forEach((sd) => { if (!sd.fly) sd.lift = L.P * 0.35; });
        fl.sort((a, b) => a.lift - b.lift).forEach((sd) => drawSeed(sd, 1 + Math.min(0.35, sd.lift / (L.P * 2.2))));
        drawLabels();
        ctx.restore();
        for (const p of parts) {
          const a = Math.max(0, 1 - p.t / p.life); ctx.globalAlpha = a; ctx.fillStyle = p.c;
          if (p.conf) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.s, -p.s * 0.4, p.s * 2, p.s * 0.8); ctx.restore(); }
          else { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.28); ctx.fill(); }
        }
        ctx.globalAlpha = 1;
        for (const w of waves) {
          if (w.t < 0) continue;
          const p = w.t / w.life, e = 1 - Math.pow(1 - p, 3);
          ctx.save(); ctx.globalAlpha = (1 - p) * 0.9; ctx.strokeStyle = w.c; ctx.lineWidth = w.lw * (1 - p) + 1; ctx.shadowColor = w.c; ctx.shadowBlur = 18;
          ctx.beginPath(); ctx.arc(w.x, w.y, w.r0 + (w.r1 - w.r0) * e, 0, 6.28); ctx.stroke(); ctx.restore();
        }
        for (const f of floats) {
          if (f.t < 0) continue;
          const p = f.t / f.life, a = p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.6) / 0.4), sc = 1 + 0.25 * Math.max(0, 1 - p * 6);
          ctx.globalAlpha = Math.max(0, a); ctx.font = `800 ${Math.round(f.size * sc)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(30,12,4,.85)'; ctx.strokeText(f.text, f.x, f.y - p * 30); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - p * 30);
        }
        ctx.globalAlpha = 1;
      }
      function drawSeed(sd, sc) {
        const r = L.seedR * sc, img = seedImgs[sd.v]; if (!img) return;
        const lift = sd.lift || 0;
        ctx.fillStyle = `rgba(0,0,0,${0.38 * Math.max(0.25, 1 - lift / (L.P * 1.4))})`;
        ctx.beginPath(); ctx.ellipse(sd.x + r * 0.25 + lift * 0.15, sd.y + r * 0.5 + lift * 0.9, r * 1.0, r * 0.55, 0, 0, 6.28); ctx.fill();
        ctx.save(); ctx.translate(sd.x, sd.y); ctx.rotate(sd.rot); ctx.drawImage(img, -r * 1.3, -r * 1.3, r * 2.6, r * 2.6); ctx.restore();
      }
      function drawHighlights() {
        const pulse = 0.5 + 0.5 * Math.sin(time * 5), R = L.pitR;
        if (phase === 'input' && isHuman(state.turn)) {
          Engine.legalMoves(state).forEach((p) => { const q = pitXY(p); ring(q.x, q.y, R * 1.06, `rgba(255,210,110,${0.35 + 0.35 * pulse})`, 2.5, 14 * pulse); });
          const q = pitXY(cursor); ctx.setLineDash([5, 4]); ring(q.x, q.y, R * 1.18, 'rgba(255,255,255,.75)', 2, 0); ctx.setLineDash([]);
        }
        if (hintPit >= 0 && phase === 'input') { const q = pitXY(hintPit); ring(q.x, q.y, R * 1.12 + pulse * 3, `rgba(120,255,150,${0.6 + 0.4 * pulse})`, 3.5, 18); }
        for (let p = 0; p < 2; p++) if (lastMove[p] >= 0) { // last-move marker: small brass arrow on the outer edge of the pit
          const q = pitXY(lastMove[p]), top = Engine.own(lastMove[p]) !== bottomP, y = q.y + (top ? -1 : 1) * (R + L.P * 0.07), s = L.P * 0.07;
          ctx.fillStyle = p === 0 ? '#ffd36e' : '#ff9e7a'; ctx.beginPath(); ctx.moveTo(q.x, y + (top ? s : -s)); ctx.lineTo(q.x - s, y + (top ? -s * 0.4 : s * 0.4)); ctx.lineTo(q.x + s, y + (top ? -s * 0.4 : s * 0.4)); ctx.closePath(); ctx.fill();
        }
        for (const f of flash) { const q = pitXY(f.pit); ctx.globalAlpha = Math.min(1, f.t * 2); ring(q.x, q.y, R * (1.05 + (1 - Math.min(1, f.t)) * 0.2), f.c, 3, 20); ctx.globalAlpha = 1; }
        if (phase !== 'menu' && !state.over) { const s = storeRect(state.turn); ctx.save(); ctx.shadowColor = 'rgba(255,200,90,.9)'; ctx.shadowBlur = 12 + 8 * pulse; rr(ctx, s.x - 3, s.y - 3, s.w + 6, s.h + 6, Math.min(s.w, s.h) * 0.5); ctx.strokeStyle = `rgba(255,214,120,${0.4 + 0.3 * pulse})`; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); }
      }
      function ring(x, y, r, col, lw, glow) { ctx.save(); if (glow) { ctx.shadowColor = col; ctx.shadowBlur = glow; } ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.stroke(); ctx.restore(); }
      function drawCounts() {
        const r = Math.max(8, L.P * 0.15), legal = phase === 'input' && isHuman(state.turn) ? Engine.legalMoves(state) : [];
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 ${Math.round(r * 1.15)}px system-ui,sans-serif`;
        for (let i = 0; i < 12; i++) {
          const q = pitXY(i), n = seeds.pits[i].length, top = Engine.own(i) !== bottomP;
          const x = q.x + L.pitR * 0.74, y = q.y + (top ? -1 : 1) * L.pitR * 0.74;
          ctx.fillStyle = legal.includes(i) ? '#f6c85a' : n ? 'rgba(25,12,4,.85)' : 'rgba(25,12,4,.5)';
          ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.fill(); ctx.strokeStyle = 'rgba(214,166,72,.8)'; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = legal.includes(i) ? '#2a1505' : n ? '#ffe7b0' : 'rgba(255,231,176,.4)'; ctx.fillText(String(n), x, y + 0.5);
        }
      }
      function drawLabels() {
        for (let p = 0; p < 2; p++) {
          const s = storeRect(p), n = seeds.stores[p].length, bottom = p === bottomP, active = !state.over && state.turn === p && phase !== 'menu';
          ctx.save();
          const fs = Math.max(13, Math.min(20, L.P * 0.3)); ctx.font = `800 ${fs}px system-ui,sans-serif`; ctx.textBaseline = 'middle';
          const txt = `${avatar(p)} ${name(p)}  ${n}`;
          let x, y;
          if (L.portrait) { x = L.cx; y = bottom ? L.by + L.bh + fs * 0.95 : L.by - fs * 0.95; }
          else { x = s.x + s.w / 2; y = bottom ? L.by + L.bh + fs * 0.95 : L.by - fs * 0.95; }
          if (flipAnim) { ctx.restore(); continue; }
          ctx.textAlign = 'center'; void x; void y; void txt; void active;
          // big brass numeral inside the store
          ctx.font = `800 ${Math.round(Math.min(s.h, s.w) * 0.5)}px Georgia,serif`; ctx.fillStyle = 'rgba(255,214,120,.16)';
          ctx.fillText(String(n), s.x + s.w / 2, s.y + s.h / 2 + 2);
          ctx.restore();
        }
      }

      // ------------------------------------------------------------- boot
      const onResize = () => { resize(); if (phase !== 'menu') forEachSeed((sd, tx, ty) => { if (!sd.fly) { sd.x = tx; sd.y = ty; } }); };
      window.addEventListener('resize', onResize);
      window.addEventListener('keydown', onKey);
      document.addEventListener('visibilitychange', onVis);
      canvas.addEventListener('pointerdown', onDown);
      let ro = null; if (window.ResizeObserver) { ro = new ResizeObserver(() => onResize()); ro.observe(wrap); }
      resize(); rebuildSeeds(true); openMenu();
      if (netAvail() && window.ArcadiaNet.peekInvite && window.ArcadiaNet.peekInvite(ID)) { settings.mode = 'online'; setTimeoutSafe(() => startGame(false), 300); }
      raf = requestAnimationFrame(frame);

      return {
        _dev: { finish(w) { // test hook (harness only): jump to an end position
          if (!inGame()) return; stopAI(); queue = []; state.b = Array(12).fill(0); state.st = w === 0 ? [27, 21] : w === 1 ? [19, 29] : [24, 24];
          state.over = true; state.winner = w; state.reason = w === -1 ? 'draw' : 'majority'; rebuildSeeds(true); endGame(); } },
        destroy() {
          destroyed = true; if (wager.match) wager.settle(null); netLeave();
          cancelAnimationFrame(raf); raf = 0; stopAI();
          timers.forEach((id) => clearTimeout(id)); timers.clear();
          window.removeEventListener('resize', onResize);
          window.removeEventListener('keydown', onKey);
          document.removeEventListener('visibilitychange', onVis);
          canvas.removeEventListener('pointerdown', onDown);
          if (ro) ro.disconnect();
          if (actx) { try { actx.close(); } catch (e) { /* ignore */ } actx = null; }
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
      };
    },
  });
})();
