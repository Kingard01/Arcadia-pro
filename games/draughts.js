// Draughts — International 10×10 (as played in Nigeria) and English 8×8 checkers, for ARCADIA (teen zone)
// Rules engine + alpha-beta AI (iterative deepening, run in small slices so the UI never freezes) + canvas UI.
(() => {
  'use strict';
  const ID = 'draughts';

  // ===== ENGINE-START (pure rules + AI, no DOM; extracted by tests) =====
  const Engine = (() => {
    const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]]; // 0,1 = "up" (side 0 forward); 2,3 = "down" (side 1 forward)
    const VAR = {
      intl: { N: 10, rows: 4, flying: true, menBack: true, maxRule: true, king: 330, name: 'International 10×10' },
      eng: { N: 8, rows: 3, flying: false, menBack: false, maxRule: false, king: 240, name: 'English 8×8' },
    };
    const G = {};
    function geom(N) {
      if (G[N]) return G[N];
      const rays = [], dark = [], num = new Array(N * N).fill(0);
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const sq = r * N + c; rays[sq] = [];
        if ((r + c) % 2 === 1) dark.push(sq);
        for (let d = 0; d < 4; d++) { const ray = []; let rr = r + DIRS[d][0], cc = c + DIRS[d][1]; while (rr >= 0 && rr < N && cc >= 0 && cc < N) { ray.push(rr * N + cc); rr += DIRS[d][0]; cc += DIRS[d][1]; } rays[sq][d] = ray; }
      }
      dark.forEach((sq, i) => { num[sq] = N === 10 ? i + 1 : dark.length - i; }); // FMJD 1–50 / English 1–32 (Black's back row = 1–4)
      return (G[N] = { rays, dark, num });
    }
    const sideOf = (p) => (p > 0 ? 0 : 1);
    const isKing = (p) => p === 2 || p === -2;
    function init(v) {
      const V = VAR[v], N = V.N, b = new Int8Array(N * N);
      for (const sq of geom(N).dark) { const r = (sq / N) | 0; if (r < V.rows) b[sq] = -1; else if (r >= N - V.rows) b[sq] = 1; }
      const s = { v, N, b, turn: 0, quiet: 0, eg: 0, egSig: '', hist: [], over: false, winner: -1, reason: '', ply: 0, last: null };
      s.hist.push(key(s));
      return s;
    }
    function clone(s) { return Object.assign({}, s, { b: s.b.slice(), hist: s.hist.slice() }); }
    // ---- move generation: returns [{from, to, path:[landings], caps:[squares]}]
    function genMoves(b, side, v) {
      const V = VAR[v], N = V.N, g = geom(N), out = [];
      const own = side === 0 ? (p) => p > 0 : (p) => p < 0, enemy = side === 0 ? (p) => p < 0 : (p) => p > 0;
      const back = side === 0 ? 0 : N - 1, fwd0 = side === 0 ? 0 : 2;
      for (const from of g.dark) {
        const p = b[from]; if (!p || !own(p)) continue;
        const king = isKing(p);
        b[from] = 0;
        const path = [], caps = [];
        const dfs = (sq) => {
          let ext = false;
          for (let d = 0; d < 4; d++) {
            if (!king && !V.menBack && d !== fwd0 && d !== fwd0 + 1) continue;
            const ray = g.rays[sq][d];
            if (king && V.flying) {
              let i = 0; while (i < ray.length && b[ray[i]] === 0) i++;
              if (i >= ray.length - 1 || !enemy(b[ray[i]]) || caps.includes(ray[i])) continue;
              const e = ray[i];
              for (let j = i + 1; j < ray.length && b[ray[j]] === 0; j++) { ext = true; caps.push(e); path.push(ray[j]); dfs(ray[j]); caps.pop(); path.pop(); }
            } else {
              if (ray.length < 2) continue;
              const e = ray[0], l = ray[1];
              if (!enemy(b[e]) || caps.includes(e) || b[l] !== 0) continue;
              ext = true; caps.push(e); path.push(l);
              const crowned = !king && !V.menBack && ((l / N) | 0) === back; // English: reaching the king row ends the move
              if (crowned) out.push({ from, to: l, path: path.slice(), caps: caps.slice() }); else dfs(l);
              caps.pop(); path.pop();
            }
          }
          if (!ext && caps.length) out.push({ from, to: sq, path: path.slice(), caps: caps.slice() });
        };
        dfs(from);
        b[from] = p;
      }
      if (out.length) {
        if (!V.maxRule) return out;
        let mx = 0; for (const m of out) if (m.caps.length > mx) mx = m.caps.length;
        // drop duplicate sequences (same landing + same captured set, different order)
        const seen = new Set(), res = [];
        for (const m of out) { if (m.caps.length !== mx) continue; const k = m.from + ':' + m.to + ':' + m.caps.slice().sort((a, c) => a - c).join(','); if (!seen.has(k)) { seen.add(k); res.push(m); } }
        return res;
      }
      for (const from of g.dark) {
        const p = b[from]; if (!p || !own(p)) continue;
        const king = isKing(p);
        for (let d = 0; d < 4; d++) {
          if (!king && d !== fwd0 && d !== fwd0 + 1) continue;
          const ray = g.rays[from][d];
          for (let i = 0; i < ray.length && b[ray[i]] === 0; i++) { out.push({ from, to: ray[i], path: [ray[i]], caps: [] }); if (!king || !V.flying) break; }
        }
      }
      return out;
    }
    const legalMoves = (s) => (s.over ? [] : genMoves(s.b, s.turn, s.v));
    function promotes(b, m, v) { const p = b[m.from], N = VAR[v].N; return !isKing(p) && ((m.to / N) | 0) === (p > 0 ? 0 : N - 1); }
    function make(b, m, v) { // in place; returns undo record
      const p = b[m.from], capv = m.caps.map((c) => b[c]), pr = promotes(b, m, v);
      b[m.from] = 0; for (const c of m.caps) b[c] = 0; b[m.to] = pr ? p * 2 : p;
      return { p, capv, pr };
    }
    function unmake(b, m, u) { b[m.to] = 0; b[m.from] = u.p; m.caps.forEach((c, i) => { b[c] = u.capv[i]; }); }
    function counts(b) { const c = [0, 0, 0, 0]; for (let i = 0; i < b.length; i++) { const p = b[i]; if (p === 1) c[0]++; else if (p === 2) c[1]++; else if (p === -1) c[2]++; else if (p === -2) c[3]++; } return c; } // [men0,kings0,men1,kings1]
    const key = (s) => s.turn + String.fromCharCode.apply(null, Array.from(s.b, (x) => x + 70));
    // Full rules incl. game end + draw detection
    function play(s0, m) {
      const s = clone(s0), man = !isKing(s.b[m.from]);
      const u = make(s.b, m, s.v);
      s.last = { from: m.from, to: m.to, path: m.path, caps: m.caps, promoted: u.pr, side: s.turn };
      s.turn = 1 - s.turn; s.ply++;
      if (m.caps.length || man) { s.quiet = 0; s.hist = []; } else s.quiet++;
      const k = key(s); s.hist.push(k);
      const ms = genMoves(s.b, s.turn, s.v);
      if (!ms.length) { s.over = true; s.winner = 1 - s.turn; s.reason = 'nomoves'; return s; }
      if (s.hist.filter((x) => x === k).length >= 3) return draw(s, 'repetition');
      if (s.v === 'eng') { if (s.quiet >= 80) return draw(s, 'fortymove'); }
      else {
        if (s.quiet >= 50) return draw(s, 'kingmoves');
        const c = counts(s.b), n0 = c[0] + c[1], n1 = c[2] + c[3];
        let lim = 0;
        if (n0 === 1 && c[1] === 1 && n1 <= 3 && c[3] >= 1) lim = n1 <= 2 ? 10 : 32;
        else if (n1 === 1 && c[3] === 1 && n0 <= 3 && c[1] >= 1) lim = n0 <= 2 ? 10 : 32;
        const sig = c.join(',');
        if (lim) { s.eg = s.egSig === sig ? s.eg + 1 : 1; s.egSig = sig; if (s.eg >= lim) return draw(s, 'endgame'); } else { s.eg = 0; s.egSig = ''; }
      }
      return s;
    }
    function draw(s, why) { s.over = true; s.winner = -1; s.reason = why; return s; }
    // ---- evaluation (from `side`'s point of view)
    function evaluate(b, side, v) {
      const V = VAR[v], N = V.N, g = geom(N);
      let s0 = 0, s1 = 0, m0 = 0, m1 = 0, k0 = 0, k1 = 0;
      for (const sq of g.dark) {
        const p = b[sq]; if (!p) continue;
        const r = (sq / N) | 0, c = sq % N, cen = (c >= 2 && c <= N - 3 && r >= 2 && r <= N - 3) ? 5 : 0;
        if (p === 1) { m0++; const adv = N - 1 - r; s0 += 100 + adv * 3 + (adv >= N - 3 ? 12 : 0) + cen + (r === N - 1 ? 8 : 0) + (c === 0 || c === N - 1 ? -3 : 0); }
        else if (p === -1) { m1++; const adv = r; s1 += 100 + adv * 3 + (adv >= N - 3 ? 12 : 0) + cen + (r === 0 ? 8 : 0) + (c === 0 || c === N - 1 ? -3 : 0); }
        else if (p === 2) { k0++; s0 += V.king + cen + (r === c || r + c === N - 1 ? 8 : 0); }
        else { k1++; s1 += V.king + cen + (r === c || r + c === N - 1 ? 8 : 0); }
      }
      const tot = m0 + m1 + k0 + k1, startTot = V.rows * N; // simplify when ahead
      let d = s0 - s1; d += d * 0.25 * (1 - tot / startTot);
      return side === 0 ? d : -d;
    }
    // ---- search: negamax alpha-beta, TT move ordering, killers, capture extension; generator so the caller can run it in slices
    const WIN = 100000;
    function* negamax(b, side, depth, alpha, beta, ply, ctx) {
      if ((++ctx.nodes & 255) === 0) yield;
      const moves = genMoves(b, side, ctx.v);
      if (!moves.length) return -WIN + ply;
      const forced = moves[0].caps.length > 0;
      if ((depth <= 0 && !forced) || ply > 60) return evaluate(b, side, ctx.v) + (ctx.noise ? (Math.random() - 0.5) * ctx.noise : 0);
      const tk = ctx.hashKey(b, side), te = ctx.tt.get(tk), a0 = alpha;
      if (te && te.d >= depth) { if (te.f === 0) return te.v; if (te.f === 1 && te.v >= beta) return te.v; if (te.f === 2 && te.v <= alpha) return te.v; }
      if (moves.length > 1) order(moves, b, te ? te.m : -1, ctx.killers[ply]);
      let best = -Infinity, bm = -1;
      for (const m of moves) {
        const u = make(b, m, ctx.v);
        const v = -(yield* negamax(b, 1 - side, depth - (forced && moves.length === 1 ? 0 : 1), -beta, -alpha, ply + 1, ctx));
        unmake(b, m, u);
        if (v > best) { best = v; bm = m.from * 128 + m.to; }
        if (v > alpha) alpha = v;
        if (alpha >= beta) { if (!m.caps.length) ctx.killers[ply] = m.from * 128 + m.to; break; }
      }
      if (ctx.tt.size > 300000) ctx.tt.clear();
      ctx.tt.set(tk, { d: depth, v: best, f: best <= a0 ? 2 : best >= beta ? 1 : 0, m: bm });
      return best;
    }
    function order(moves, b, ttm, killer) {
      for (const m of moves) {
        const id = m.from * 128 + m.to; let sc = m.caps.length * 50;
        if (id === ttm) sc += 10000; else if (id === killer) sc += 5000;
        const p = b[m.from];
        if (!isKing(p)) sc += (p > 0 ? m.from - m.to : m.to - m.from) * 0.1;
        m._o = sc;
      }
      moves.sort((x, y) => y._o - x._o);
    }
    function makeHasher(N) {
      let seed = 0x9e3779b9; const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
      const Z = []; for (let i = 0; i < N * N * 5; i++) Z.push(rnd());
      return (b, side) => { let h = side ? 0x5bd1e995 : 0, h2 = side ? 7 : 3; for (let i = 0; i < b.length; i++) if (b[i]) { const z = Z[i * 5 + b[i] + 2]; h = (h ^ z) >>> 0; h2 = (Math.imul(h2, 31) + z + i) | 0; } return h + ':' + h2; };
    }
    // Iterative deepening. ctx: { maxDepth, noise } -> ctx.best (move), ctx.depth, ctx.score
    function* think(s, ctx) {
      ctx.v = s.v; ctx.nodes = 0; ctx.tt = new Map(); ctx.killers = []; ctx.hashKey = ctx.hashKey || makeHasher(s.N);
      const b = s.b.slice(), side = s.turn, root = genMoves(b, side, s.v);
      ctx.best = root[0] || null; ctx.depth = 0; ctx.score = 0;
      if (root.length < 2) return;
      const sc = new Map();
      for (let d = 1; d <= (ctx.maxDepth || 30); d++) {
        root.sort((x, y) => (sc.get(y) || 0) - (sc.get(x) || 0));
        let alpha = -Infinity, best = null;
        for (const m of root) {
          const u = make(b, m, s.v);
          const v = -(yield* negamax(b, 1 - side, d - 1, -Infinity, -alpha, 1, ctx));
          unmake(b, m, u);
          sc.set(m, v === -Infinity ? -WIN : v);
          if (v > alpha) { alpha = v; best = m; }
        }
        ctx.best = best; ctx.depth = d; ctx.score = alpha;
        if (Math.abs(alpha) > WIN - 1000) break; // forced result found
      }
    }
    function bestMoveSync(s, depth) { const c = { maxDepth: depth }; const g = think(s, c); while (!g.next().done); return c.best; }
    function notation(s, m) { const n = geom(s.N).num; return m.caps.length ? [m.from, ...m.path].map((q) => n[q]).join('x') : n[m.from] + '-' + n[m.to]; }
    return { VAR, geom, init, clone, genMoves, legalMoves, play, make, unmake, evaluate, think, bestMoveSync, notation, counts, sideOf, isKing, key };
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

  ArcadeGames.register({
    id: ID,
    title: 'Draughts',
    zone: 'teen',
    tagline: 'Nigeria\'s 10×10 classic — flying kings, huge combos. 8×8 checkers too.',
    icon: '⚫',
    color: '#c9a063',

    create(root, api) {
      const S = api.storage;
      const settings = Object.assign({ v: 'intl', mode: 'cpu', diff: 'medium', side: 0, flip: true }, S.get('settings', {}));
      const stats = Object.assign({ played: 0, wins: 0, losses: 0, draws: 0, streak: 0, best: 0, diff: { easy: [0, 0], medium: [0, 0], hard: [0, 0] } }, S.get('stats', {}));
      const DIFF = {
        easy: { depth: 2, budget: 250, noise: 70, rand: 0.25, coins: 25, xp: 40, bonus: 0, label: 'Easy' },
        medium: { depth: 4, budget: 700, noise: 14, rand: 0.04, coins: 60, xp: 90, bonus: 40, label: 'Medium' },
        hard: { depth: 30, budget: 1700, noise: 0, rand: 0, coins: 120, xp: 170, bonus: 90, label: 'Hard' },
      };
      const charEmoji = (api.character && api.character.emoji) || '🙂';
      const kit = makeKit(api, ID), wager = kit.wager;
      const cpuIds = kit.others(3, 2), p2Id = kit.others(1, 5)[0];
      const CPU_NAMES = { easy: 'Uncle Sola', medium: 'Coach Kunle', hard: 'Grandmaster Ade' };
      let destroyed = false;
      const COLORS = {
        light: { hi: '#fffaf0', mid: '#eadcbc', lo: '#b8a175', edge: '#8a7550', ring: 'rgba(120,95,55,.45)', name: 'Ivory' },
        dark: { hi: '#6a6a70', mid: '#2a2a2e', lo: '#0c0c0e', edge: '#000', ring: 'rgba(255,255,255,.14)', name: 'Ebony' },
        red: { hi: '#ff8f7d', mid: '#c4312c', lo: '#6c0f0f', edge: '#3d0606', ring: 'rgba(255,200,190,.25)', name: 'Crimson' },
      };
      const colorOf = (side) => (settings.v === 'intl' ? (side === 0 ? 'light' : 'dark') : (side === 0 ? 'red' : 'light'));

      // ------------------------------------------------------------- DOM
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:#120c08;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#f3e4c8;user-select:none;-webkit-user-select:none;touch-action:none;';
      const style = document.createElement('style');
      style.textContent = `
.draughts-bar{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 10px;pointer-events:none}
.draughts-bar>*{pointer-events:auto}
.draughts-btn{font:700 14px system-ui,sans-serif;color:#f6e6c6;background:linear-gradient(#4a3423,#2a1c12);border:1px solid #b99158;border-radius:12px;padding:9px 13px;box-shadow:inset 0 1px 0 rgba(255,230,180,.25),0 3px 10px rgba(0,0,0,.45);cursor:pointer;min-width:44px;transition:transform .08s}
.draughts-btn:active{transform:scale(.95)} .draughts-btn:disabled{opacity:.38;cursor:default}
.draughts-btn.draughts-gold{background:linear-gradient(#f3d58c,#b88a3c);color:#2b1a08;border-color:#ffecb8}
.draughts-pill{font:700 14px system-ui,sans-serif;background:rgba(18,12,8,.75);border:1px solid rgba(201,160,99,.55);border-radius:999px;padding:7px 14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:64vw;box-shadow:0 2px 10px rgba(0,0,0,.4);transition:background .2s,border-color .2s}
.draughts-pill.draughts-warn{background:rgba(120,24,18,.85);border-color:#ff7b5c;animation:draughts-pulse 1s infinite}
@keyframes draughts-pulse{50%{box-shadow:0 0 18px rgba(255,90,60,.7)}}
.draughts-hist{position:absolute;font:600 12.5px ui-monospace,Menlo,Consolas,monospace;color:#e6d2ad;background:rgba(18,12,8,.6);border:1px solid rgba(201,160,99,.35);border-radius:10px;overflow:auto;box-sizing:border-box}
.draughts-hist span{display:inline-block;padding:2px 6px;margin:1px;border-radius:6px;white-space:nowrap} .draughts-hist span.draughts-n{color:#a88c60;padding-right:0}
.draughts-hist span.draughts-last{background:rgba(243,200,110,.25);color:#fff1cf}
.draughts-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(36,24,14,.8),rgba(6,4,2,.94));z-index:5}
.draughts-panel{width:min(440px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;box-sizing:border-box;padding:18px 18px 16px;border-radius:24px;border:1px solid rgba(225,185,115,.75);background:radial-gradient(120% 80% at 50% 0%,rgba(255,210,140,.14),rgba(0,0,0,0) 60%),linear-gradient(165deg,#4f3725,#2a1d13 55%,#18100a);box-shadow:inset 0 1px 0 rgba(255,230,180,.3),inset 0 0 0 6px rgba(0,0,0,.12),inset 0 0 0 7px rgba(225,185,115,.22),0 30px 80px rgba(0,0,0,.7);text-align:center}
.draughts-title{font:700 42px 'Palatino Linotype','Book Antiqua',Georgia,serif;background:linear-gradient(#fff6dc,#e0b56a 60%,#9c6f2c);-webkit-background-clip:text;background-clip:text;color:transparent;margin:0;line-height:1.08;filter:drop-shadow(0 3px 2px rgba(0,0,0,.6))}
.draughts-sub{font:italic 15px Georgia,serif;color:#e4c996;margin:4px 0 10px}
.draughts-lbl{font:700 11px system-ui;letter-spacing:1.5px;text-transform:uppercase;color:#c5a26c;margin:10px 0 5px}
.draughts-seg{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
.draughts-seg button{flex:1 1 0;min-width:0;font:700 13px system-ui;color:#f0dfbf;background:rgba(0,0,0,.28);border:1px solid rgba(185,145,88,.55);border-radius:10px;padding:9px 6px;cursor:pointer}
.draughts-seg button.draughts-on{background:linear-gradient(#f0cf80,#b2853a);color:#2a1906;border-color:#ffe9b0}
.draughts-big{display:block;width:100%;margin:16px 0 6px;font:800 20px system-ui;padding:14px;border-radius:14px}
.draughts-small{font-size:12.5px;color:#d8c094;line-height:1.45;margin:6px 0 0}
.draughts-rules{text-align:left;font-size:13.5px;line-height:1.5;color:#f1e2c4} .draughts-rules h3{font:700 17px Georgia,serif;color:#f2c879;margin:12px 0 4px} .draughts-rules li{margin:3px 0}
.draughts-modes{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.draughts-modes button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:11px 6px;border-radius:14px;border:1px solid rgba(185,145,88,.55);background:rgba(0,0,0,.28);color:#f0dfbf;cursor:pointer;font:800 14px system-ui}
.draughts-modes button small{font:600 11px system-ui;opacity:.8}
.draughts-modes button.draughts-on{background:linear-gradient(#f0cf80,#b2853a);color:#2a1906;border-color:#ffe9b0;box-shadow:0 0 18px rgba(240,200,110,.35)}
.draughts-modes button.draughts-pvp small{color:#7fc4ff}.draughts-modes button.draughts-pvp.draughts-on small{color:#173a66}
.draughts-stake{position:absolute;top:54px;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:linear-gradient(90deg,rgba(18,40,70,.92),rgba(30,20,60,.92));border:1px solid rgba(120,190,255,.55);color:#cfe8ff;font:700 12px system-ui;white-space:nowrap;z-index:3}
.draughts-face{display:flex;justify-content:center;align-items:flex-end;gap:18px;margin:4px 0}.draughts-face>div{display:flex;flex-direction:column;align-items:center;font:700 13px system-ui;color:#e0c793}.draughts-face b{font:800 24px Georgia,serif;color:#ffe7b0}
.draughts-face .draughts-w{filter:drop-shadow(0 0 14px rgba(255,210,110,.7))}.draughts-face .draughts-l{opacity:.75}
.draughts-stat{display:flex;justify-content:space-around;margin:10px 0;font-size:13px;color:#e0c793} .draughts-stat b{display:block;font-size:22px;color:#ffe7b0}
`;
      wrap.appendChild(style);
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
      wrap.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      const topBar = document.createElement('div'); topBar.className = 'draughts-bar'; topBar.style.cssText = 'top:8px;height:42px;justify-content:space-between';
      const btnMenu = mkBtn('☰', () => (wager.match && phase !== 'over' && phase !== 'menu' ? openStakePause() : openMenu())), pill = document.createElement('div'), btnRules = mkBtn('📜', () => openRules());
      pill.className = 'draughts-pill'; topBar.append(btnMenu, pill, btnRules);
      const botBar = document.createElement('div'); botBar.className = 'draughts-bar'; botBar.style.cssText = 'bottom:10px;height:48px';
      const btnUndo = mkBtn('↶ Undo', () => undo()), btnHint = mkBtn('💡 Hint', () => hint()), btnFlip = mkBtn('⟳ Flip', () => { viewFlip = !viewFlip; buildBoard(); tick(0.6); });
      botBar.append(btnUndo, btnHint, btnFlip);
      const histEl = document.createElement('div'); histEl.className = 'draughts-hist';
      const overlay = document.createElement('div'); overlay.className = 'draughts-ov'; overlay.style.display = 'none';
      const stakeBar = document.createElement('div'); stakeBar.className = 'draughts-stake';
      const stakeTxt = document.createElement('span'), chipHost = document.createElement('span'); stakeBar.append(stakeTxt, chipHost);
      wrap.append(histEl, stakeBar, topBar, botBar, overlay);
      root.appendChild(wrap);
      function mkBtn(txt, fn) { const b = document.createElement('button'); b.className = 'draughts-btn'; b.textContent = txt; b.addEventListener('click', (e) => { e.stopPropagation(); ac(); fn(); }); return b; }

      // ------------------------------------------------------------- audio
      let actx = null, noiseBuf = null;
      function ac() {
        if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { try { actx = new AC(); } catch (e) { actx = null; } } }
        if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
        if (actx && !noiseBuf) { noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.3, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
        return actx;
      }
      function knock(pitch = 1, vol = 0.5, when = 0, len = 0.09) {
        const a = ac(); if (!a) return;
        try {
          const t = a.currentTime + when;
          const o = a.createOscillator(), g = a.createGain();
          o.type = 'triangle'; o.frequency.setValueAtTime(330 * pitch, t); o.frequency.exponentialRampToValueAtTime(110 * pitch, t + len);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4 * vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len * 1.6);
          o.connect(g).connect(a.destination); o.start(t); o.stop(t + len * 2);
          const n = a.createBufferSource(), f = a.createBiquadFilter(), g2 = a.createGain();
          n.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 1500 * pitch; f.Q.value = 2.5;
          g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.6 * vol, t + 0.002); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
          n.connect(f).connect(g2).connect(a.destination); n.start(t); n.stop(t + 0.07);
        } catch (e) { /* optional */ }
      }
      function whoosh(when = 0) {
        const a = ac(); if (!a) return;
        try {
          const t = a.currentTime + when, n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
          n.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.25);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
          n.connect(f).connect(g).connect(a.destination); n.start(t); n.stop(t + 0.3);
        } catch (e) { /* optional */ }
      }
      function bell(freq, when = 0, vol = 0.18, dur = 1.2) {
        const a = ac(); if (!a) return;
        try {
          const t = a.currentTime + when;
          [1, 2.76, 5.4].forEach((h, i) => { const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = freq * h; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol / (i * 2 + 1), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (i + 1)); o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur); });
        } catch (e) { /* optional */ }
      }
      const tick = (p) => knock(2.2 * (p || 1), 0.18, 0, 0.04);
      const fanfare = () => [523, 659, 784, 1047, 1319].forEach((f, i) => bell(f, i * 0.12, 0.14));
      const sadTune = () => [392, 349, 311, 262].forEach((f, i) => bell(f, i * 0.2, 0.1, 0.8));

      // ------------------------------------------------------------- state
      let state = Engine.init(settings.v), legal = [], phase = 'menu', humanSide = 0, viewFlip = false;
      let sel = -1, pathSoFar = [], cursor = -1, drag = null, hintMove = null, history = [], notes = [];
      let anim = null, flyers = [], parts = [], floats = [], waves = [], shake = 0, crownPop = null, celebrate = 0, paused = false;
      let dispB = state.b.slice(), aiTimer = null, aiCtx = null;
      const timers = new Set();
      function later(fn, ms) { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; }
      // ---- online play (ArcadiaNet): side 0 (moves first) is seat (seed+game)%2
      let net = null;
      const online = () => !!net;
      const netAvail = () => !!window.ArcadiaNet && !api.isKids;
      const seatOfSide = (side) => side ^ ((net.room.seed + net.game) % 2);
      const seatPl = (side) => net.room.players[seatOfSide(side)] || {};
      const playerName = () => (api.character && api.character.name) || 'Player';
      const isHuman = (side) => online() ? net.seat !== 'spec' && side === humanSide : settings.mode === 'pvp' || side === humanSide;
      const sideName = (side) => online() ? (net.seat !== 'spec' && side === humanSide ? 'You' : seatPl(side).name || COLORS[colorOf(side)].name) : settings.mode === 'pvp' ? COLORS[colorOf(side)].name : side === humanSide ? 'You' : CPU_NAMES[settings.diff] || 'CPU';
      const charId = (side) => online() ? (seatPl(side).char != null ? seatPl(side).char : p2Id) : settings.mode === 'pvp' ? (side === 0 ? kit.myId : p2Id) : side === humanSide ? kit.myId : cpuIds[['easy', 'medium', 'hard'].indexOf(settings.diff)];
      const avatar = (side) => online() ? (isHuman(side) ? charEmoji : '🧑🏾') : settings.mode === 'pvp' ? (side === 0 ? charEmoji : '🧑🏾') : side === humanSide ? charEmoji : '🤖';
      const bottomSide = () => (viewFlip ? 1 : 0);

      // ------------------------------------------------------------- layout
      let W = 0, H = 0, dpr = 1, L = null, boardImg = null, sprites = {};
      function resize() {
        W = wrap.clientWidth || 380; H = wrap.clientHeight || 700; dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        const wide = W >= 760 && W / H > 1.15, topH = 56 + (wager.match ? 26 : 0), botH = 64, tray = wide ? 50 : Math.max(34, Math.min(66, (H - topH - botH - 44 - (W - 10)) / 2));
        let size, bx, by, hist;
        if (wide) {
          const panel = Math.min(240, W * 0.22);
          size = Math.min(H - topH - botH - tray * 2 - 8, W - panel - 48);
          bx = (W - size - panel - 16) / 2; by = topH + tray + (H - topH - botH - tray * 2 - size) / 2;
          hist = { x: bx + size + 16, y: by, w: panel, h: size };
        } else {
          const histH = 34;
          size = Math.min(W - 10, H - topH - botH - tray * 2 - histH - 10);
          bx = (W - size) / 2; by = topH + tray + Math.max(0, (H - topH - botH - tray * 2 - histH - 10 - size) / 2);
          hist = { x: bx, y: by + size + tray + 4, w: size, h: histH };
        }
        size = Math.max(200, size);
        const N = state.N, frame = Math.max(8, size * 0.035), cell = (size - frame * 2) / N;
        L = { wide, size, bx, by, frame, cell, N, ox: bx + frame, oy: by + frame, R: cell * 0.42, tray };
        Object.assign(histEl.style, { left: hist.x + 'px', top: hist.y + 'px', width: hist.w + 'px', height: hist.h + 'px', whiteSpace: wide ? 'normal' : 'nowrap', padding: wide ? '8px' : '5px 6px', overflowX: wide ? 'hidden' : 'auto', overflowY: wide ? 'auto' : 'hidden' });
        buildBoard(); buildSprites(); buildBg();
      }
      function sqXY(sq) { const N = L.N; let r = (sq / N) | 0, c = sq % N; if (viewFlip) { r = N - 1 - r; c = N - 1 - c; } return { x: L.ox + (c + 0.5) * L.cell, y: L.oy + (r + 0.5) * L.cell }; }
      function sqAt(x, y) { const N = L.N; let c = Math.floor((x - L.ox) / L.cell), r = Math.floor((y - L.oy) / L.cell); if (r < 0 || c < 0 || r >= N || c >= N) return -1; if (viewFlip) { r = N - 1 - r; c = N - 1 - c; } return r * N + c; }
      function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
      function mul(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
      function grain(c, x, y, w, h, rnd, dark, n, vertical) {
        c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
        for (let i = 0; i < n; i++) {
          const o = rnd() * (vertical ? w : h), ph = rnd() * 9, amp = 0.6 + rnd() * 2.2;
          c.strokeStyle = rnd() < 0.7 ? `rgba(${dark},${0.05 + rnd() * 0.12})` : `rgba(255,240,210,${0.04 + rnd() * 0.07})`;
          c.lineWidth = 0.4 + rnd() * 1.3; c.beginPath();
          const len = vertical ? h : w;
          for (let t = -4; t <= len + 4; t += 4) { const d = o + Math.sin(t * 0.05 + ph) * amp + Math.sin(t * 0.17 + ph * 2) * 0.5; if (vertical) (t === -4 ? c.moveTo(x + d, y + t) : c.lineTo(x + d, y + t)); else (t === -4 ? c.moveTo(x + t, y + d) : c.lineTo(x + t, y + d)); }
          c.stroke();
        }
        c.restore();
      }
      function buildBoard() {
        const m = 28, w = L.size + m * 2, cv = document.createElement('canvas'); cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(w * dpr);
        const c = cv.getContext('2d'); c.scale(dpr, dpr);
        const x0 = m, y0 = m, S = L.size, F = L.frame, N = L.N, cell = L.cell, rnd = mul(99 + N);
        c.save(); c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 30; c.shadowOffsetY = 14; rr(c, x0, y0, S, S, F * 0.8); c.fillStyle = '#2a170b'; c.fill(); c.restore();
        // frame: dark walnut
        rr(c, x0, y0, S, S, F * 0.8); let g = c.createLinearGradient(x0, y0, x0 + S, y0 + S); g.addColorStop(0, '#6b3f22'); g.addColorStop(0.5, '#4a2914'); g.addColorStop(1, '#2e180a'); c.fillStyle = g; c.fill();
        grain(c, x0, y0, S, S, rnd, '20,8,2', 60, false);
        rr(c, x0 + 1, y0 + 1, S - 2, S - 2, F * 0.8); g = c.createLinearGradient(0, y0, 0, y0 + S); g.addColorStop(0, 'rgba(255,220,170,.5)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); c.strokeStyle = g; c.lineWidth = 1.5; c.stroke();
        // squares
        const ox = x0 + F, oy = y0 + F;
        for (let r = 0; r < N; r++) for (let cc = 0; cc < N; cc++) {
          const dark = (r + cc) % 2 === 1, x = ox + cc * cell, y = oy + r * cell;
          g = c.createLinearGradient(x, y, x + cell, y + cell);
          if (dark) { g.addColorStop(0, '#6e4426'); g.addColorStop(1, '#4b2c16'); } else { g.addColorStop(0, '#f1d9ae'); g.addColorStop(1, '#d9b984'); }
          c.fillStyle = g; c.fillRect(x, y, cell + 0.5, cell + 0.5);
          grain(c, x, y, cell, cell, rnd, dark ? '25,10,2' : '120,70,25', dark ? 5 : 4, (r + cc) % 4 < 2);
        }
        // numbers on dark squares (notation)
        const num = Engine.geom(N).num; c.font = `700 ${Math.max(7, cell * 0.2)}px system-ui,sans-serif`; c.fillStyle = 'rgba(255,225,180,.28)'; c.textAlign = 'left'; c.textBaseline = 'top';
        for (const sq of Engine.geom(N).dark) { const q = sqXY(sq); c.fillText(String(num[sq]), q.x - L.bx + x0 - cell * 0.45, q.y - L.by + y0 - cell * 0.45); }
        // inner bevel + brass inlay
        c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 2; c.strokeRect(ox - 1, oy - 1, cell * N + 2, cell * N + 2);
        const gg = c.createLinearGradient(ox, oy, ox + cell * N, oy + cell * N); gg.addColorStop(0, '#fff0bd'); gg.addColorStop(0.4, '#d3a24a'); gg.addColorStop(0.7, '#8a5b1c'); gg.addColorStop(1, '#f0c862');
        c.strokeStyle = gg; c.lineWidth = Math.max(1.5, F * 0.16); c.strokeRect(ox - F * 0.45, oy - F * 0.45, cell * N + F * 0.9, cell * N + F * 0.9);
        [[x0 + F * 0.5, y0 + F * 0.5], [x0 + S - F * 0.5, y0 + F * 0.5], [x0 + F * 0.5, y0 + S - F * 0.5], [x0 + S - F * 0.5, y0 + S - F * 0.5]].forEach(([x, y]) => { const r = F * 0.28, rg = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r); rg.addColorStop(0, '#fff5c8'); rg.addColorStop(0.5, '#d29a3a'); rg.addColorStop(1, '#6e4512'); c.fillStyle = rg; c.beginPath(); c.arc(x, y, r, 0, 6.29); c.fill(); });
        // lighting: soft lamp from top-left + varnish
        const lg = c.createRadialGradient(ox + cell * N * 0.3, oy + cell * N * 0.2, 0, ox + cell * N * 0.5, oy + cell * N * 0.5, cell * N * 0.85);
        lg.addColorStop(0, 'rgba(255,240,210,.16)'); lg.addColorStop(0.6, 'rgba(255,240,210,0)'); lg.addColorStop(1, 'rgba(0,0,0,.28)');
        c.fillStyle = lg; c.fillRect(ox, oy, cell * N, cell * N);
        boardImg = { cv, x: L.bx - m, y: L.by - m, w };
      }
      let bgImg = null;
      function buildBg() { // dark walnut planks under a warm pendant lamp
        const cv = document.createElement('canvas'); cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
        const c = cv.getContext('2d'); c.scale(dpr, dpr); const rnd = mul(7);
        const pw = Math.max(90, W / 6);
        for (let x = 0, i = 0; x < W; x += pw, i++) {
          const g = c.createLinearGradient(x, 0, x + pw, 0); const t = 0.8 + rnd() * 0.4;
          g.addColorStop(0, `rgb(${46 * t | 0},${28 * t | 0},${16 * t | 0})`); g.addColorStop(1, `rgb(${36 * t | 0},${22 * t | 0},${12 * t | 0})`);
          c.fillStyle = g; c.fillRect(x, 0, pw, H); grain(c, x, 0, pw, H, rnd, '10,4,0', 26, true);
          c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(x, 0, 2, H); c.fillStyle = 'rgba(255,210,160,.05)'; c.fillRect(x + 2, 0, 1, H);
        }
        const cy = L ? L.by + L.size / 2 : H / 2;
        const g = c.createRadialGradient(W / 2, cy, Math.min(W, H) * 0.1, W / 2, cy, Math.max(W, H) * 0.72);
        g.addColorStop(0, 'rgba(255,190,110,.18)'); g.addColorStop(0.5, 'rgba(30,15,5,.25)'); g.addColorStop(1, 'rgba(0,0,0,.85)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        bgImg = cv;
      }
      function buildSprites() {
        sprites = {};
        const R = L.R, s = Math.ceil(R * 2.8 * dpr);
        for (const col of ['light', 'dark', 'red']) for (const king of [false, true]) {
          const cv = document.createElement('canvas'); cv.width = s; cv.height = s; const c = cv.getContext('2d');
          c.scale(s / 2.8, s / 2.8); c.translate(1.4, king ? 1.52 : 1.42);
          const C = COLORS[col];
          const disc = (dy) => {
            // edge / thickness
            c.fillStyle = C.edge; c.beginPath(); c.ellipse(0, dy + 0.13, 1, 0.97, 0, 0, 6.29); c.fill();
            let g = c.createLinearGradient(-1, 0, 1, 0); g.addColorStop(0, C.lo); g.addColorStop(0.45, C.mid); g.addColorStop(1, C.lo);
            c.fillStyle = g; c.beginPath(); c.ellipse(0, dy + 0.08, 0.99, 0.95, 0, 0, 6.29); c.fill();
            // top face
            g = c.createRadialGradient(-0.35, dy - 0.4, 0.05, 0, dy, 1.0); g.addColorStop(0, C.hi); g.addColorStop(0.6, C.mid); g.addColorStop(1, C.lo);
            c.fillStyle = g; c.beginPath(); c.ellipse(0, dy - 0.02, 0.95, 0.91, 0, 0, 6.29); c.fill();
            // bevel grooves
            [[0.74, 0.07], [0.48, 0.05]].forEach(([r, lw]) => {
              c.lineWidth = lw; c.strokeStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(0, dy - 0.02, r, r * 0.96, 0, Math.PI * 0.9, Math.PI * 2.1); c.stroke();
              c.strokeStyle = C.ring; c.beginPath(); c.ellipse(0, dy, r, r * 0.96, 0, Math.PI * 0.05, Math.PI * 0.95); c.stroke();
            });
            // gloss
            g = c.createRadialGradient(-0.35, dy - 0.45, 0, -0.35, dy - 0.45, 0.6); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
            c.fillStyle = g; c.beginPath(); c.ellipse(0, dy - 0.02, 0.95, 0.91, 0, 0, 6.29); c.fill();
          };
          if (king) { disc(0.06); disc(-0.2); } else disc(0);
          if (king) { // gold crown
            const y = -0.24; c.save(); c.translate(0, y); c.scale(0.5, 0.5);
            c.beginPath(); c.moveTo(-0.9, 0.45); c.lineTo(-1, -0.45); c.lineTo(-0.5, 0); c.lineTo(0, -0.7); c.lineTo(0.5, 0); c.lineTo(1, -0.45); c.lineTo(0.9, 0.45); c.closePath();
            const g = c.createLinearGradient(0, -0.7, 0, 0.45); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#e9b440'); g.addColorStop(1, '#9a6512');
            c.fillStyle = g; c.fill(); c.lineWidth = 0.08; c.strokeStyle = 'rgba(70,40,5,.8)'; c.stroke();
            [[-1, -0.45], [0, -0.7], [1, -0.45]].forEach(([x, yy]) => { c.fillStyle = '#fff7cf'; c.beginPath(); c.arc(x, yy, 0.13, 0, 6.29); c.fill(); });
            c.fillStyle = '#d63a3a'; c.beginPath(); c.arc(0, 0.12, 0.12, 0, 6.29); c.fill();
            c.restore();
          }
          sprites[col + (king ? 'K' : '')] = cv;
        }
      }
      function drawPiece(p, x, y, scale = 1, lift = 0, alpha = 1) {
        if (!p) return;
        const side = p > 0 ? 0 : 1, R = L.R * scale, img = sprites[colorOf(side) + (Engine.isKing(p) ? 'K' : '')];
        ctx.globalAlpha = alpha * 0.45; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x + R * 0.1 + lift * 0.3, y + R * 0.28 + lift, R * 1.02, R * 0.8, 0, 0, 6.29); ctx.fill();
        ctx.globalAlpha = alpha; ctx.drawImage(img, x - R * 1.4, y - R * 1.4 - lift, R * 2.8, R * 2.8); ctx.globalAlpha = 1;
      }

      // ------------------------------------------------------------- game flow
      function netStart(room) {
        net = { room, seat: room.seat, game: 0, inbox: [], offs: [], wm: null };
        settings.mode = 'online';
        const past = [];
        for (const m of room.history) {
          if (m.t === 'rematch' && m.data && m.data.game > net.game) { net.game = m.data.game; past.length = 0; }
          else if (m.t === 'move' && m.data && m.data.game === net.game) past.push(m.data);
        }
        net.offs.push(room.on('move', (d, m) => { if (m.mine || !d) return; net.inbox.push(d); netPump(); }));
        net.offs.push(room.on('rematch', (d) => { if (!d || d.game <= net.game) return; netSettle(null); net.game = d.game; net.inbox = []; beginGame(); }));
        net.offs.push(room.on('leave', (d, m) => {
          if (m.mine || (m.seat !== 0 && m.seat !== 1)) return;
          const who = (room.players[m.seat] && room.players[m.seat].name) || 'Your opponent';
          if (net.seat === 'spec') { api.toast && api.toast(who + ' left the match'); return; }
          netSettle(null); stopAI(); anim = null; phase = 'over'; updateUI();
          showOverlay(`<div class="draughts-title" style="font-size:30px">${kit.esc(who)} left</div><div class="draughts-sub">The match has ended.</div>
            <button class="draughts-btn draughts-gold draughts-big" data-a="newroom">New online match</button>
            <div class="draughts-seg"><button data-a="menu">Menu</button><button data-a="exit">Exit</button></div>`);
        }));
        beginGame();
        if (past.length) {
          for (const d of past) { if (state.over) break; const m = findMove(d); if (d.ply === state.ply && m) { notes.push(Engine.notation(state, m)); state = Engine.play(state, m); } }
          dispB = state.b.slice(); renderHist(); legal = Engine.legalMoves(state);
          if (state.over) { endGame(); return; }
          nextTurn();
        }
        floatText(W / 2, L.oy + L.cell * L.N / 2 - L.cell, net.seat === 'spec' ? 'Watching live' : humanSide === 0 ? 'You move first' : sideName(0) + ' moves first', '#9fd4ff', 18);
      }
      function findMove(d) { return Engine.legalMoves(state).find((m) => m.from === d.from && m.path.length === d.path.length && m.path.every((q, i) => q === d.path[i])); }
      function netPump() {
        if (!online() || phase !== 'remote') return;
        while (net.inbox.length) {
          const d = net.inbox[0];
          if (d.game !== net.game || d.ply < state.ply) { net.inbox.shift(); continue; }
          if (d.ply > state.ply) return;
          net.inbox.shift();
          const m = findMove(d); if (!m) continue;
          commit(m); return;
        }
      }
      // Staking for online matches: both seated players call it before the first move of every game
      function netWager() {
        const W2 = window.ArcadiaWager;
        if (!online() || net.seat === 'spec' || !W2 || !W2.online) return Promise.resolve(null);
        const g = net.game;
        return Promise.resolve().then(() => W2.online({ room: net.room, game: ID, title: 'Draughts', players: [0, 1].map((k) => (net.room.players[k] && net.room.players[k].name) || 'Player ' + (k + 1)) }))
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
        net = null;
      }
      function startGame() {
        if (settings.mode === 'online' && netAvail()) {
          if (online()) { if (net.seat !== 'spec') net.room.send('rematch', { game: net.game + 1 }); return; }
          stopAI(); overlay.style.display = 'none'; phase = 'wager'; updateUI(); pill.textContent = 'Finding an opponent…';
          const inv = window.ArcadiaNet.takeInvite && window.ArcadiaNet.takeInvite(ID);
          window.ArcadiaNet.lobby({ game: ID, title: 'Draughts', name: playerName(), char: kit.myId, code: inv && inv.code }).then((room) => {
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
          wager.open([sideName(0), sideName(1)]).then(() => { if (!destroyed) beginGame(); else wager.settle(null); });
          return;
        }
        beginGame();
      }
      function showStake() {
        if (wager.match) { stakeTxt.textContent = '🔒 Staked match · ' + wager.label(); stakeBar.style.display = 'flex'; wager.chip(chipHost); }
        else { stakeBar.style.display = 'none'; chipHost.innerHTML = ''; }
        if (L) { resize(); renderHist(); }
      }
      function abandonStake() { if (wager.match) { wager.settle(null); showStake(); } }
      function openStakePause() {
        paused = true;
        showOverlay(`<div class="draughts-title" style="font-size:32px">Paused</div><div class="draughts-sub">Staked match in progress</div>
          <div class="draughts-small" style="color:#9fd4ff">🔒 ${kit.esc(wager.label())}<br>Leaving now cancels the match and refunds both stakes.</div>
          <button class="draughts-btn draughts-gold draughts-big" data-a="resume">Resume</button>
          <div class="draughts-seg"><button data-a="menu">Cancel match</button><button data-a="exit">Exit</button></div>`);
      }
      function beginGame() {
        stopAI(); overlay.style.display = 'none'; showStake(); paused = false;
        state = Engine.init(settings.v);
        humanSide = online() ? (net.seat === 'spec' ? -1 : seatOfSide(0) === net.seat ? 0 : 1) : settings.mode === 'cpu' ? +settings.side : 0;
        viewFlip = online() ? humanSide === 1 : settings.mode === 'cpu' ? humanSide === 1 : false;
        resize();
        dispB = state.b.slice(); history = []; notes = []; sel = -1; pathSoFar = []; hintMove = null; anim = null; flyers = []; parts = []; floats = []; celebrate = 0;
        cursor = Engine.geom(state.N).dark[Math.floor(Engine.geom(state.N).dark.length * (viewFlip ? 0.3 : 0.7))];
        renderHist();
        floatText(W / 2, L.oy + L.cell * L.N / 2, settings.v === 'intl' ? 'International 10×10' : 'English 8×8', '#ffe7b0', 22);
        for (let i = 0; i < 5; i++) knock(1 + Math.random() * 0.4, 0.25, i * 0.06);
        if (online() && net.seat !== 'spec' && window.ArcadiaWager && window.ArcadiaWager.online) {
          phase = 'wager'; updateUI(); pill.textContent = 'Stakes…';
          const g = net.game;
          netWager().then(() => { if (destroyed || !online() || net.game !== g || phase !== 'wager') return; phase = 'start'; nextTurn(); });
          return;
        }
        phase = 'start'; nextTurn();
      }
      function nextTurn() {
        if (phase === 'menu') return;
        legal = Engine.legalMoves(state); sel = -1; pathSoFar = []; hintMove = null;
        if (state.over) return endGame();
        if (settings.mode === 'pvp' && settings.flip) { const want = state.turn === 1; if (viewFlip !== want) { viewFlip = want; buildBoard(); } }
        if (isHuman(state.turn)) phase = 'input'; else if (online()) { phase = 'remote'; updateUI(); netPump(); return; } else startAI();
        updateUI();
      }
      function commit(m) {
        if (phase !== 'input' && phase !== 'think' && phase !== 'remote') return;
        if (online() && isHuman(state.turn)) net.room.send('move', { from: m.from, path: m.path, ply: state.ply, game: net.game });
        if (isHuman(state.turn) && !online()) history.push({ s: Engine.clone(state), notes: notes.slice() });
        const prev = state.b.slice(), side = state.turn, piece = prev[m.from];
        notes.push(Engine.notation(state, m));
        state = Engine.play(state, m);
        sel = -1; pathSoFar = []; hintMove = null; drag = null;
        // animation: piece glides along its path; captured pieces stay (Turkish strike) until the end
        dispB = prev.slice(); dispB[m.from] = 0;
        const pts = [m.from].concat(m.path).map(sqXY), segs = [];
        for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) / L.cell; segs.push(m.caps.length ? 0.2 + d * 0.035 : 0.14 + d * 0.04); }
        anim = { m, piece, pts, segs, i: 0, t: 0, side, promoted: state.last.promoted };
        phase = 'anim'; renderHist(); updateUI();
        knock(1.2, 0.2);
      }
      function finishAnim() {
        const a = anim; anim = null;
        dispB = state.b.slice();
        const end = a.pts[a.pts.length - 1];
        knock(a.m.caps.length ? 0.8 : 1, 0.55);
        if (a.m.caps.length) {
          a.m.caps.forEach((c, i) => {
            const q = sqXY(c);
            flyers.push({ p: a.capv[i], x: q.x, y: q.y, sx: q.x, sy: q.y, t: -i * 0.07, dur: 0.55, to: a.side });
            burst(q.x, q.y, a.side === humanSide || settings.mode === 'pvp' ? '#ffd27a' : '#ff8a6a', 18); waves.push({ x: q.x, y: q.y, t: -i * 0.07, life: 0.6, r0: L.R * 0.5, r1: L.cell * 1.3, c: '#ffb04a' });
            knock(0.6 + i * 0.08, 0.4, i * 0.07);
          });
          whoosh(0.05);
          const n = a.m.caps.length;
          if (n >= 2) floatText(end.x, end.y - L.cell * 0.6, n >= 4 ? `${n}× MEGA COMBO!` : `${n}× combo!`, '#ffdf7a', 18 + n * 2);
          shake = Math.min(12, 3 + n * 2); api.haptic && api.haptic(20 + n * 10);
        }
        if (a.promoted) { crownPop = { x: end.x, y: end.y, t: 0, sq: a.m.to }; bell(880, 0.05); bell(1320, 0.15, 0.12); burst(end.x, end.y, '#ffe9a0', 30); floatText(end.x, end.y - L.cell * 0.7, 'Crowned!', '#ffe9a0', 20); }
        later(() => nextTurn(), a.m.caps.length ? 260 : 120);
      }
      function lostCount(side) { const c = Engine.counts(state.b), start = Engine.VAR[state.v].rows * state.N / 2; return start - (side === 0 ? c[0] + c[1] : c[2] + c[3]); }

      // ------------------------------------------------------------- AI (generator search, run in ~9ms slices)
      function stopAI() { if (aiTimer) clearTimeout(aiTimer); aiTimer = null; aiCtx = null; }
      function search(s, depth, budget, noise, done) {
        stopAI();
        const c = { maxDepth: depth, noise }, gen = Engine.think(s, c), t0 = performance.now();
        aiCtx = c;
        const step = () => {
          aiTimer = null; if (aiCtx !== c) return;
          if (paused) { aiTimer = setTimeout(step, 100); return; }
          const ts = performance.now(); let r = { done: false };
          while (performance.now() - ts < 9) { r = gen.next(); if (r.done) break; }
          if (r.done || performance.now() - t0 > budget) { aiCtx = null; done(c); } else aiTimer = setTimeout(step, 0);
        };
        aiTimer = setTimeout(step, 30);
      }
      function startAI() {
        phase = 'think'; updateUI();
        const D = DIFF[settings.diff], t0 = performance.now();
        search(state, D.depth, D.budget, D.noise, (c) => {
          let mv = c.best || legal[0];
          if (Math.random() < D.rand) mv = legal[(Math.random() * legal.length) | 0];
          later(() => { if (phase === 'think') commit(mv); }, Math.max(0, 450 - (performance.now() - t0)));
        });
      }
      function hint() {
        if (phase !== 'input' || online()) return;
        btnHint.disabled = true; pill.textContent = '💡 Thinking…';
        search(state, 30, 900, 0, (c) => { hintMove = c.best; btnHint.disabled = false; sel = hintMove ? hintMove.from : -1; pathSoFar = []; if (hintMove) { cursor = hintMove.to; const q = sqXY(hintMove.to); floatText(q.x, q.y - L.cell * 0.6, 'Try this', '#9dffb0', 15); } tick(1.3); updateUI(); });
      }
      function undo() {
        if (online() || wager.match || !history.length || (phase !== 'input' && phase !== 'think')) return;
        stopAI(); const h = history.pop(); state = h.s; notes = h.notes; dispB = state.b.slice(); renderHist(); knock(0.7, 0.3); nextTurn();
      }

      // ------------------------------------------------------------- end of game
      function endGame() {
        phase = 'over'; stopAI(); updateUI();
        const w = state.winner, D = DIFF[settings.diff], cpu = settings.mode === 'cpu';
        stats.played++;
        let title, sub, reward, score;
        const myCaps = lostCount(1 - humanSide);
        if (cpu) {
          const won = w === humanSide;
          score = myCaps * 10 + (won ? D.bonus + 50 : 0);
          if (won) { stats.wins++; stats.streak++; stats.diff[settings.diff][0]++; title = 'Victory!'; sub = `${D.label} CPU defeated — well played!`; reward = { coins: D.coins + Math.min(30, stats.streak * 5), xp: D.xp, reason: `Draughts win (${D.label})` }; }
          else if (w === -1) { stats.draws++; title = 'Draw'; sub = 'A hard-fought draw.'; reward = { coins: Math.round(D.coins / 3), xp: Math.round(D.xp / 2), reason: 'Draughts draw' }; }
          else { stats.losses++; stats.streak = 0; stats.diff[settings.diff][1]++; title = 'CPU wins'; sub = 'Study the hint and strike back!'; reward = { coins: 5, xp: 15, reason: 'Draughts round' }; }
        } else if (online()) {
          const spec = net.seat === 'spec';
          score = spec ? 0 : lostCount(1 - humanSide) * 10 + (w === humanSide ? 100 : 0);
          if (spec) { title = w === -1 ? 'Draw' : `${sideName(w)} wins`; sub = 'Thanks for watching.'; reward = { coins: 0, xp: 5, reason: 'Draughts spectator' }; }
          else if (w === humanSide) { stats.wins++; stats.streak++; title = 'Victory!'; sub = `You beat ${sideName(1 - humanSide)} online.`; reward = { coins: 80, xp: 120, reason: 'Draughts online win' }; }
          else if (w === -1) { stats.draws++; title = 'Draw'; sub = 'Honours even.'; reward = { coins: 25, xp: 50, reason: 'Draughts online draw' }; }
          else { stats.losses++; stats.streak = 0; title = `${sideName(w)} wins`; sub = 'Ask for a rematch!'; reward = { coins: 10, xp: 30, reason: 'Draughts online' }; }
          netSettle(w === -1 ? null : seatOfSide(w));
        } else {
          score = Math.max(lostCount(0), lostCount(1)) * 10;
          title = w === -1 ? 'Draw!' : `${COLORS[colorOf(w)].name} wins!`; sub = w === -1 ? 'Honours even.' : 'Great game, both of you.';
          reward = { coins: 15, xp: 30, reason: 'Draughts 2-player' };
        }
        const reason = { nomoves: 'No legal moves left.', repetition: 'Draw by threefold repetition.', kingmoves: 'Draw: 25 moves each with only kings, no captures.', fortymove: 'Draw: 40 moves each without a capture or man move.', endgame: 'Draw: lone king held out (16/5-move rule).' }[state.reason] || '';
        if (w !== -1 && ((!cpu && !online()) || w === humanSide)) { api.progress('board_wins', 1); celebrate = 4; fanfare(); confetti(); } else if (cpu && w !== -1) sadTune();
        api.progress('rounds', 1);
        api.reward(reward);
        const rs = (online() && net.seat === 'spec' ? null : api.reportScore(score)) || { best: score, isNewBest: false };
        const g0 = online() ? net.game : -1;
        stats.best = Math.max(stats.best, score); S.set('stats', stats);
        const staked = !!wager.match, pot = wager.label();
        const settled = staked ? new Promise((res) => later(res, 1200)).then(() => wager.settle(w === -1 ? null : w)) : Promise.resolve();
        const face = (sd) => `<div class="${w === -1 ? '' : w === sd ? 'draughts-w' : 'draughts-l'}">${kit.html(charId(sd), avatar(sd), w === sd ? 88 : 66, w === -1 ? 'idle' : w === sd ? 'win' : 'sad')}${kit.esc(sideName(sd))}<b>${lostCount(1 - sd)}</b><span style="font-size:11px;opacity:.7">captured</span></div>`;
        settled.then(() => { if (destroyed) return; showStake(); later(() => (online() ? net.game === g0 && phase === 'over' : true) && showOverlay(`
          <div class="draughts-face">${face(0)}<div style="align-self:center;font:800 20px Georgia;color:#c5a26c">vs</div>${face(1)}</div>
          <div class="draughts-title" style="font-size:36px">${title}</div>${staked ? `<div class="draughts-small" style="color:#9fd4ff">🔒 Stake settled · ${pot}${w === -1 ? ' · refunded' : ''}</div>` : ''}
          <div class="draughts-sub">${sub}</div>
          <div class="draughts-small">${reason}</div>
          <div class="draughts-stat"><div>Score<b>${score}</b></div><div>Best<b>${rs.best != null ? rs.best : stats.best}${rs.isNewBest ? ' 🏆' : ''}</b></div>${cpu ? `<div>Streak<b>${stats.streak}</b></div>` : ''}<div>Moves<b>${Math.ceil(state.ply / 2)}</b></div></div>
          <div class="draughts-small">+${reward.coins} 🪙 · +${reward.xp} XP</div>
          ${online() && net.seat === 'spec' ? '' : `<button class="draughts-btn draughts-gold draughts-big" data-a="start">${online() ? 'Rematch' : 'Play again'}</button>`}
          <div class="draughts-seg"><button data-a="menu">Menu</button><button data-a="exit">Exit</button></div>`), staked ? 50 : 1300); });
      }
      function confetti() { const cols = ['#ffd27a', '#fff3d0', '#c9a063', '#e8503f', '#ffffff']; for (let i = 0; i < 120; i++) parts.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.7, y: -10 - Math.random() * H * 0.3, vx: (Math.random() - 0.5) * 120, vy: 60 + Math.random() * 160, life: 3 + Math.random() * 2, t: 0, c: cols[i % cols.length], s: 3 + Math.random() * 4, rot: Math.random() * 6, g: 60, conf: true }); }

      // ------------------------------------------------------------- overlays
      function showOverlay(html) {
        overlay.innerHTML = `<div class="draughts-panel">${html}</div>`; overlay.style.display = 'flex';
        overlay.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); ac(); tick(); act(b.dataset.a); }));
      }
      function act(a) {
        if (a === 'start') startGame();
        else if (a === 'menu') { abandonStake(); netLeave(); openMenu(); }
        else if (a === 'exit') { abandonStake(); netLeave(); api.exit(); }
        else if (a === 'newroom') { netLeave(); settings.mode = 'online'; startGame(); }
        else if (a === 'rules') openRules();
        else if (a === 'back') { if (phase === 'menu') openMenu(); else overlay.style.display = 'none'; }
        else if (a === 'resume') { overlay.style.display = 'none'; paused = false; }
        else if (a.startsWith('set:')) { const [, k, v] = a.split(':'); settings[k] = v === 'true' ? true : v === 'false' ? false : /^\d$/.test(v) ? +v : v; S.set('settings', settings); if (k === 'v') { state = Engine.init(settings.v); dispB = state.b.slice(); resize(); } openMenu(); }
      }
      function seg(key, opts) { return `<div class="draughts-seg">${opts.map(([v, t]) => `<button data-a="set:${key}:${v}" class="${String(settings[key]) === String(v) ? 'draughts-on' : ''}">${t}</button>`).join('')}</div>`; }
      function openMenu() {
        stopAI(); anim = null; phase = 'menu'; updateUI();
        const d = stats.diff, f = settings.v === 'intl' ? ['Ivory', 'Ebony'] : ['Crimson', 'Ivory'];
        showOverlay(`
          <div style="font-size:38px;line-height:1">⚫⚪</div>
          <h1 class="draughts-title">Draughts</h1>
          <div class="draughts-sub">The board game of Lagos street corners and champions</div>
          <div class="draughts-lbl">Board</div>${seg('v', [['intl', 'International 10×10 (Nigerian style)'], ['eng', 'English 8×8 checkers']])}
          <div class="draughts-lbl">Mode</div><div class="draughts-modes"><button data-a="set:mode:cpu" class="${settings.mode === 'cpu' ? 'draughts-on' : ''}">🤖 Play the CPU<small>Easy · Medium · Hard</small></button>${netAvail() ? `<button data-a="set:mode:online" class="draughts-pvp ${settings.mode === 'online' ? 'draughts-on' : ''}">🌐 Play a friend online<small>Stake ARB (optional)</small></button>` : ''}<button data-a="set:mode:pvp" class="draughts-pvp ${settings.mode === 'pvp' ? 'draughts-on' : ''}" ${netAvail() ? 'style="grid-column:1/-1"' : ''}>👥 Same device<small>Pass &amp; play · Stake ARB (optional)</small></button></div>
          ${settings.mode === 'online' ? `<div class="draughts-small" style="color:#9fd4ff">Each player uses their own phone. Create a room, share the code or link; friends can join the same code to watch and back a side.</div>` : settings.mode === 'cpu' ? `<div class="draughts-lbl">Difficulty</div>${seg('diff', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']])}<div class="draughts-lbl">Play as</div>${seg('side', [['0', `${f[0]} · moves first`], ['1', `${f[1]} · second`]])}` : `<div class="draughts-lbl">Pass &amp; play</div>${seg('flip', [['true', 'Flip board each turn'], ['false', 'Keep board fixed']])}<div class="draughts-small" style="color:#9fd4ff">${wager.available() ? '🔒 Before the match you can both stake the same ARB amount; spectators can back a side. Skip to play for fun.' : 'Two players on one device.'}</div>`}
          <button class="draughts-btn draughts-gold draughts-big" data-a="start">${settings.mode === 'online' ? 'Create or join a match' : 'Tap to start'}</button>
          <div class="draughts-small">Tap (or drag) a piece, then tap where it goes. Captures are compulsory — wipe out or block every enemy piece.</div>
          <div class="draughts-stat"><div>Wins<b>${stats.wins}</b></div><div>Easy<b>${d.easy[0]}</b></div><div>Medium<b>${d.medium[0]}</b></div><div>Hard<b>${d.hard[0]}</b></div><div>Best<b>${stats.best}</b></div></div>
          <div class="draughts-seg"><button data-a="rules">📜 Rules</button><button data-a="exit">Exit</button></div>`);
      }
      function openRules() {
        showOverlay(`
          <div class="draughts-title" style="font-size:30px">How to play</div>
          <div class="draughts-rules">
          <p>Pieces sit on the dark squares. Men step one square diagonally forward. Captures are made by jumping an enemy piece diagonally onto an empty square beyond — and <b>capturing is compulsory</b>, including every follow-up jump. You win when your opponent has no legal move (no pieces left, or all blocked).</p>
          <h3>International 10×10 (Nigerian style)</h3><ul>
          <li>20 men each; Ivory moves first.</li>
          <li>Men capture <b>forwards and backwards</b>.</li>
          <li><b>Flying kings:</b> move any distance along a diagonal and capture from afar, landing on any empty square beyond.</li>
          <li><b>Majority rule:</b> you must take the sequence that captures the <b>most pieces</b> (kings count the same as men).</li>
          <li>Captured pieces come off only after the move; no piece may be jumped twice.</li>
          <li>A man is crowned only if its move <b>ends</b> on the far row — passing through mid-capture doesn't count.</li>
          <li>Draws: same position 3 times; 25 moves each of only king moves without captures; a lone king vs 3 pieces (with a king) survives 16 moves each, vs 2 or fewer: 5 moves each.</li></ul>
          <h3>English 8×8 checkers</h3><ul>
          <li>12 men each; Crimson (dark) moves first.</li>
          <li>Men move and capture <b>forward only</b>. Kings move and capture one square in any diagonal direction.</li>
          <li>Capturing is compulsory but you may choose <b>any</b> sequence — you just have to finish it.</li>
          <li>A man that reaches the far row is crowned and its move ends there.</li>
          <li>Draws: same position 3 times, or 40 moves each with no capture and no man move.</li></ul>
          <h3>Controls</h3><p>Tap or drag pieces · arrow keys move the cursor, <b>Enter</b>/<b>Space</b> selects &amp; moves, <b>Esc</b> cancels · <b>H</b> hint · <b>U</b> undo. Squares are numbered for the move list.</p>
          </div>
          <button class="draughts-btn draughts-gold draughts-big" data-a="back">Got it</button>`);
      }

      // ------------------------------------------------------------- UI text / history
      function updateUI() {
        let t = '', warn = false;
        const forced = phase === 'input' && legal.length && legal[0].caps.length;
        if (phase === 'menu') t = 'Draughts';
        else if (phase === 'over') t = state.winner === -1 ? 'Draw' : `${sideName(state.winner)} ${settings.mode === 'cpu' && state.winner === humanSide ? 'win' : 'wins'}!`;
        else if (phase === 'think') t = '🤖 CPU is thinking…';
        else if (phase === 'remote') t = net && net.seat === 'spec' ? `👀 ${sideName(state.turn)} to move` : `⏳ ${sideName(state.turn)} is thinking…`;
        else if (phase === 'anim') t = '…';
        else if (forced) { const mx = Math.max(...legal.map((m) => m.caps.length)); t = `⚔ Capture required${state.v === 'intl' && mx > 1 ? ` — take ${mx}!` : '!'}`; warn = true; }
        else t = settings.mode === 'cpu' || online() ? `${charEmoji} Your move` : `${avatar(state.turn)} ${COLORS[colorOf(state.turn)].name} to move`;
        if (phase !== 'anim') { pill.textContent = t; pill.classList.toggle('draughts-warn', warn); }
        btnUndo.disabled = online() || !history.length || !!wager.match || !(phase === 'input' || phase === 'think');
        btnHint.disabled = phase !== 'input' || online();
        btnFlip.style.display = settings.mode === 'pvp' ? '' : 'none';
        botBar.style.visibility = histEl.style.visibility = phase === 'menu' ? 'hidden' : 'visible';
      }
      function renderHist() {
        if (!notes.length) { histEl.innerHTML = '<span class="draughts-n">Moves will appear here</span>'; return; }
        let h = '';
        for (let i = 0; i < notes.length; i += 2) {
          h += `<span class="draughts-n">${i / 2 + 1}.</span><span class="${i === notes.length - 1 ? 'draughts-last' : ''}">${notes[i]}</span>`;
          if (notes[i + 1]) h += `<span class="${i + 1 === notes.length - 1 ? 'draughts-last' : ''}">${notes[i + 1]}</span>`;
          if (L && L.wide) h += '<br>';
        }
        histEl.innerHTML = h;
        if (L && L.wide) histEl.scrollTop = histEl.scrollHeight; else histEl.scrollLeft = histEl.scrollWidth;
      }

      // ------------------------------------------------------------- effects
      function floatText(x, y, text, color, size) { floats.push({ x, y, text, color, size: size || 18, t: 0, life: 1.5 }); }
      function burst(x, y, color, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 50 + Math.random() * 170; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.5 + Math.random() * 0.6, t: 0, c: color, s: 1.5 + Math.random() * 2.5, g: 240 }); } }

      // ------------------------------------------------------------- selection & input
      const sameCaps = (a, b) => a.caps.length === b.caps.length && a.caps.slice().sort().join() === b.caps.slice().sort().join();
      const candidates = () => legal.filter((m) => m.from === sel && pathSoFar.every((q, i) => m.path[i] === q));
      function nextTargets() { const t = new Set(); for (const m of candidates()) if (m.path[pathSoFar.length] != null) t.add(m.path[pathSoFar.length]); return t; }
      function attempt(sq) {
        // Destination first: a tap on a square where a legal move ENDS plays that move (unambiguous case),
        // even if another legal capture merely passes through that square. Only when several moves with
        // different captured pieces end on sq does the player step through the jumps one by one.
        const c = candidates();
        const fin = c.filter((m) => m.to === sq);
        if (fin.length && fin.every((m) => sameCaps(m, fin[0]))) { commit(fin[0]); return true; }
        const next = c.filter((m) => m.path[pathSoFar.length] === sq && m.to !== sq);
        if (!next.length) { if (fin.length) { floatText(sqXY(sq).x, sqXY(sq).y - L.cell * 0.6, 'Several captures end here: tap each jump', '#ffd27a', 14); } return false; }
        if (next.every((m) => m.to === next[0].to && sameCaps(m, next[0]))) { commit(next[0]); return true; }
        pathSoFar = pathSoFar.concat(sq); tick(1.2); return true;
      }
      const movable = (sq) => legal.some((m) => m.from === sq);
      function tapSquare(sq) {
        if (phase !== 'input' || sq < 0) return;
        if (sel >= 0 && attempt(sq)) return;
        const p = state.b[sq];
        if (p && Engine.sideOf(p) === state.turn) {
          if (movable(sq)) { sel = sq; pathSoFar = []; tick(); }
          else if (legal.length && legal[0].caps.length) { floatText(sqXY(sq).x, sqXY(sq).y - L.cell * 0.6, 'Capture is compulsory!', '#ff9f80', 15); flashForced = 1; knock(0.4, 0.3); shake = 3; }
          else { knock(0.45, 0.25); flashForced = 0.6; }
          return;
        }
        if (sel >= 0) { if (pathSoFar.length) pathSoFar = []; else sel = -1; tick(0.8); }
      }
      let flashForced = 0;
      function pt(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
      function onDown(e) {
        ac(); if (paused || !L || phase !== 'input') return;
        const { x, y } = pt(e), sq = sqAt(x, y); if (sq < 0) return;
        cursor = sq;
        const wasTarget = sel >= 0 && (nextTargets().has(sq) || candidates().some((m) => m.to === sq));
        tapSquare(sq);
        if (!wasTarget && sel === sq && pathSoFar.length === 0) { drag = { sq, sx: x, sy: y, x, y, active: false, id: e.pointerId }; try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } }
      }
      function onMove(e) { if (!drag) return; const { x, y } = pt(e); drag.x = x; drag.y = y; if (!drag.active && Math.hypot(x - drag.sx, y - drag.sy) > 8) drag.active = true; }
      function onUp(e) {
        if (!drag) return; const d = drag; drag = null;
        if (!d.active) return;
        const { x, y } = pt(e), sq = sqAt(x, y);
        if (sq >= 0 && sq !== d.sq && phase === 'input') { if (!attempt(sq)) { knock(0.45, 0.25); } }
      }
      function onKey(e) {
        if (overlay.style.display !== 'none') {
          if ((e.key === 'Enter' || e.key === ' ') && (phase === 'menu' || phase === 'over')) { e.preventDefault(); ac(); startGame(); }
          else if ((e.key === 'Enter' || e.key === ' ') && paused) act('resume');
          return;
        }
        if (phase !== 'input') return;
        const N = state.N, k = e.key;
        const dirs = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
        if (dirs[k]) {
          e.preventDefault(); let [dr, dc] = dirs[k]; if (viewFlip) { dr = -dr; dc = -dc; }
          if (cursor < 0) cursor = 0;
          const r = Math.max(0, Math.min(N - 1, ((cursor / N) | 0) + dr)), c = Math.max(0, Math.min(N - 1, (cursor % N) + dc));
          cursor = r * N + c; tick(1.5);
        } else if (k === 'Enter' || k === ' ') { e.preventDefault(); tapSquare(cursor); }
        else if (k === 'Escape') { sel = -1; pathSoFar = []; }
        else if (k === 'h' || k === 'H') hint();
        else if (k === 'u' || k === 'U') undo();
      }
      function onVis() { if (document.hidden && !paused) { if (overlay.style.display !== 'none') return; paused = true; showOverlay(`<div class="draughts-title" style="font-size:34px">Paused</div><div class="draughts-sub">The board will wait.</div><button class="draughts-btn draughts-gold draughts-big" data-a="resume">Tap to resume</button>`); } }

      // ------------------------------------------------------------- loop
      let raf = 0, lastT = performance.now(), time = 0;
      function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
        if (paused || !L) return;
        time += dt; update(dt); draw();
      }
      function update(dt) {
        if (anim) {
          anim.t += dt;
          while (anim && anim.t >= anim.segs[anim.i]) { anim.t -= anim.segs[anim.i]; anim.i++; if (anim.i < anim.segs.length) knock(1.1 + anim.i * 0.06, 0.35); if (anim.i >= anim.segs.length) { finishAnimPrep(); } }
        }
        for (let i = flyers.length - 1; i >= 0; i--) {
          const f = flyers[i]; f.t += dt; if (f.t < 0) continue;
          const p = Math.min(1, f.t / f.dur), e = 1 - Math.pow(1 - p, 3), tp = trayPos(f.to, lostCount(1 - f.to) - flyers.filter((o) => o.to === f.to && o !== f).length - 1);
          f.x = f.sx + (tp.x - f.sx) * e; f.y = f.sy + (tp.y - f.sy) * e - Math.sin(Math.PI * p) * L.cell * 1.2; f.sc = 1 - 0.45 * e;
          if (p >= 1) { flyers.splice(i, 1); knock(1.6, 0.2); }
        }
        for (let i = waves.length - 1; i >= 0; i--) { waves[i].t += dt; if (waves[i].t > waves[i].life) waves.splice(i, 1); }
        if (crownPop) { crownPop.t += dt; if (crownPop.t > 0.8) crownPop = null; }
        for (let i = floats.length - 1; i >= 0; i--) { floats[i].t += dt; if (floats[i].t > floats[i].life) floats.splice(i, 1); }
        for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; if (p.conf) { p.vx *= 0.99; p.rot += dt * 5; } if (p.t > p.life) parts.splice(i, 1); }
        shake = Math.max(0, shake - dt * 30); flashForced = Math.max(0, flashForced - dt);
        if (celebrate > 0) { celebrate -= dt; if (Math.random() < dt * 6) burst(Math.random() * W, H * (0.2 + Math.random() * 0.4), ['#ffd27a', '#fff3d0', '#e8503f'][(Math.random() * 3) | 0], 18); }
      }
      function finishAnimPrep() { const a = anim; a.capv = a.m.caps.map((c) => dispB[c]); finishAnim(); }
      function trayPos(side, idx) { // tray of `side` holds the pieces it captured
        const bottom = side === bottomSide(), r = Math.min(11, L.cell * 0.3), step = r * 1.15, T = L.tray;
        const y = bottom ? L.by + L.size + T / 2 + 2 : L.by - T / 2 - 2;
        return { x: L.bx + 10 + r + Math.max(0, idx) * step, y, r };
      }
      function draw() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (bgImg) ctx.drawImage(bgImg, 0, 0, W, H); else { ctx.fillStyle = '#140c07'; ctx.fillRect(0, 0, W, H); }
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        ctx.drawImage(boardImg.cv, boardImg.x, boardImg.y, boardImg.w, boardImg.w);
        const C = L.cell, pulse = 0.5 + 0.5 * Math.sin(time * 6);
        const cellRect = (sq, fill) => { const q = sqXY(sq); ctx.fillStyle = fill; ctx.fillRect(q.x - C / 2, q.y - C / 2, C, C); };
        if (state.last && phase !== 'menu') { cellRect(state.last.from, 'rgba(255,214,110,.22)'); cellRect(state.last.to, 'rgba(255,214,110,.32)'); }
        const forced = phase === 'input' && legal.length && legal[0].caps.length;
        if (phase === 'input') {
          const froms = new Set(legal.map((m) => m.from));
          froms.forEach((sq) => { if (sq === sel) return; const q = sqXY(sq); ctx.strokeStyle = forced ? `rgba(255,95,60,${0.45 + 0.45 * Math.max(pulse, flashForced)})` : `rgba(255,230,160,${0.12 + 0.2 * flashForced})`; ctx.lineWidth = forced ? 3 : 2; ctx.strokeRect(q.x - C / 2 + 2, q.y - C / 2 + 2, C - 4, C - 4); });
        }
        if (hintMove && phase === 'input') { [hintMove.from, ...hintMove.path].forEach((sq, i) => cellRect(sq, `rgba(110,255,150,${(i ? 0.22 : 0.3) + 0.15 * pulse})`)); }
        // pieces
        const hide = new Set(); if (anim) hide.add(anim.m.from); if (drag && drag.active) hide.add(drag.sq); if (sel >= 0 && pathSoFar.length) hide.add(sel);
        const B = anim ? dispB : (phase === 'menu' ? dispB : state.b);
        const capSet = new Set();
        if (sel >= 0 && phase === 'input') candidates().forEach((m) => m.caps.slice(0, Math.max(pathSoFar.length, 0)).forEach((c) => capSet.add(c)));
        for (const sq of Engine.geom(L.N).dark) {
          if (!B[sq] || hide.has(sq)) continue;
          const q = sqXY(sq); let sc = 1;
          if (crownPop && crownPop.sq === sq) sc = 1 + 0.35 * Math.sin(Math.min(1, crownPop.t / 0.5) * Math.PI) ;
          drawPiece(B[sq], q.x, q.y, sc, 0, capSet.has(sq) ? 0.45 : 1);
          if (anim && anim.m.caps.slice(0, anim.i).includes(sq)) { ctx.strokeStyle = 'rgba(255,80,60,.9)'; ctx.lineWidth = 3; const s = C * 0.18; ctx.beginPath(); ctx.moveTo(q.x - s, q.y - s); ctx.lineTo(q.x + s, q.y + s); ctx.moveTo(q.x + s, q.y - s); ctx.lineTo(q.x - s, q.y + s); ctx.stroke(); }
        }
        // selection + targets
        if (sel >= 0 && phase === 'input') {
          const at = pathSoFar.length ? pathSoFar[pathSoFar.length - 1] : sel, q = sqXY(at);
          ctx.save(); ctx.shadowColor = '#ffd36e'; ctx.shadowBlur = 16; ctx.strokeStyle = '#ffd36e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q.x, q.y, L.R * 1.12, 0, 6.29); ctx.stroke(); ctx.restore();
          if (pathSoFar.length) drawPiece(state.b[sel], q.x, q.y, 1.05, 4);
          const finals = new Set(candidates().map((m) => m.to));
          nextTargets().forEach((sq) => { const t = sqXY(sq); ctx.fillStyle = forced ? `rgba(255,120,80,${0.55 + 0.3 * pulse})` : `rgba(255,225,140,${0.55 + 0.3 * pulse})`; ctx.beginPath(); ctx.arc(t.x, t.y, C * (finals.has(sq) ? 0.16 : 0.11), 0, 6.29); ctx.fill(); });
          finals.forEach((sq) => { const t = sqXY(sq); ctx.strokeStyle = 'rgba(255,240,190,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(t.x, t.y, C * 0.3, 0, 6.29); ctx.stroke(); });
        }
        if (cursor >= 0 && phase === 'input') { const q = sqXY(cursor); ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.strokeRect(q.x - C / 2 + 1, q.y - C / 2 + 1, C - 2, C - 2); ctx.setLineDash([]); }
        if (anim) {
          const a = anim, i = Math.min(a.i, a.segs.length - 1), p = Math.min(1, a.t / a.segs[i]), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          const A = a.pts[i], Bp = a.pts[i + 1], jump = a.m.caps.length > 0;
          const x = A.x + (Bp.x - A.x) * e, y = A.y + (Bp.y - A.y) * e, lift = (jump ? C * 0.45 : C * 0.12) * Math.sin(Math.PI * p);
          drawPiece(a.piece, x, y, 1 + lift / (C * 3), lift);
        }
        if (drag && drag.active) drawPiece(state.b[drag.sq], drag.x, drag.y - 6, 1.12, 10);
        for (const f of flyers) if (f.t >= 0) drawPiece(f.p, f.x, f.y, f.sc || 1, 6); else drawPiece(f.p, f.sx, f.sy);
        drawTrays();
        ctx.restore();
        for (const p of parts) {
          const a = Math.max(0, 1 - p.t / p.life); ctx.globalAlpha = a; ctx.fillStyle = p.c;
          if (p.conf) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.s, -p.s * 0.4, p.s * 2, p.s * 0.8); ctx.restore(); }
          else { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.28); ctx.fill(); }
        }
        ctx.globalAlpha = 1;
        for (const w of waves) { if (w.t < 0) continue; const p = w.t / w.life, e = 1 - Math.pow(1 - p, 3); ctx.save(); ctx.globalAlpha = 1 - p; ctx.strokeStyle = w.c; ctx.lineWidth = 5 * (1 - p) + 1; ctx.shadowColor = w.c; ctx.shadowBlur = 16; ctx.beginPath(); ctx.arc(w.x, w.y, w.r0 + (w.r1 - w.r0) * e, 0, 6.29); ctx.stroke(); ctx.restore(); }
        for (const f of floats) {
          const p = f.t / f.life, a = p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.6) / 0.4), sc = 1 + 0.25 * Math.max(0, 1 - p * 6);
          ctx.globalAlpha = Math.max(0, a); ctx.font = `800 ${Math.round(f.size * sc)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,10,4,.85)'; ctx.strokeText(f.text, f.x, f.y - p * 28); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - p * 28);
        }
        ctx.globalAlpha = 1;
      }
      function drawTrays() {
        if (phase === 'menu') return;
        for (let side = 0; side < 2; side++) {
          const n = Math.max(0, lostCount(1 - side) - flyers.filter((f) => f.to === side).length), tp = trayPos(side, 0), r = tp.r;
          const active = !state.over && state.turn === side;
          // player plate on the right: portrait + name + status
          const pr = Math.min(L.tray * 0.4, 24), px = L.bx + L.size - pr - 4, label = sideName(side);
          const sub = active ? (phase === 'think' ? 'Thinking…' : phase === 'over' ? '' : isHuman(side) ? 'To move' : '…') : COLORS[colorOf(side)].name;
          ctx.font = `700 ${Math.round(Math.min(16, 11 + pr * 0.2))}px Georgia,'Palatino Linotype',serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
          const tw = Math.max(ctx.measureText(label).width, 60) + pr * 2 + 30, ph = pr * 2 + 8;
          ctx.save(); rr(ctx, px + pr + 4 - tw, tp.y - ph / 2, tw, ph, ph / 2);
          ctx.fillStyle = active ? 'rgba(70,44,20,.95)' : 'rgba(20,12,6,.78)'; if (active) { ctx.shadowColor = 'rgba(255,200,100,.6)'; ctx.shadowBlur = 14 + 6 * Math.sin(time * 4); } ctx.fill(); ctx.shadowBlur = 0;
          ctx.strokeStyle = active ? '#ffd36e' : 'rgba(201,160,99,.4)'; ctx.lineWidth = active ? 2 : 1; ctx.stroke(); ctx.restore();
          kit.draw(ctx, charId(side), avatar(side), px, tp.y, pr, active ? '#ffd36e' : 'rgba(201,160,99,.6)');
          ctx.fillStyle = active ? '#fff1cf' : 'rgba(235,215,175,.8)'; ctx.fillText(label, px - pr - 10, tp.y - (pr > 14 ? 7 : 0));
          if (pr > 14) { ctx.font = '600 10.5px system-ui,sans-serif'; ctx.fillStyle = active ? '#ffd36e' : 'rgba(200,170,120,.7)'; ctx.fillText(sub.toUpperCase(), px - pr - 10, tp.y + 9); }
          const enemyPiece = side === 0 ? -1 : 1, maxShow = Math.max(0, Math.floor((L.size - tw - 40) / (r * 1.15)));
          for (let i = 0; i < Math.min(n, maxShow); i++) { const q = trayPos(side, i); drawPiece(enemyPiece, q.x, q.y, r / L.R, 0); }
          if (n) { ctx.textAlign = 'left'; ctx.fillStyle = '#ffe7b0'; const q = trayPos(side, Math.min(n, maxShow)); ctx.fillText(`×${n}`, q.x - r * 0.2, q.y); }
        }
      }

      // ------------------------------------------------------------- boot
      const onResize = () => { resize(); renderHist(); };
      window.addEventListener('resize', onResize);
      window.addEventListener('keydown', onKey);
      document.addEventListener('visibilitychange', onVis);
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      let ro = null; if (window.ResizeObserver) { ro = new ResizeObserver(() => onResize()); ro.observe(wrap); }
      resize(); renderHist(); openMenu();
      if (netAvail() && window.ArcadiaNet.peekInvite && window.ArcadiaNet.peekInvite(ID)) { settings.mode = 'online'; later(() => startGame(), 300); }
      raf = requestAnimationFrame(frame);

      return {
        _dev: {
          net() { return { seat: net ? net.seat : null, game: net ? net.game : -1, phase, ply: state.ply, b: Array.from(state.b).join(''), over: state.over, winner: state.winner, anim: !!anim }; },
          playRandom() { if (phase !== 'input' || anim) return false; const ms = Engine.legalMoves(state); if (!ms.length) return false; commit(ms[Math.floor(Math.random() * ms.length)]); return true; },
          finish(w) { if (phase === 'menu' || phase === 'over' || phase === 'wager') return; stopAI(); anim = null; state.over = true; state.winner = w; state.reason = 'nomoves'; endGame(); } },
        destroy() {
          destroyed = true; if (wager.match) wager.settle(null); netLeave();
          cancelAnimationFrame(raf); raf = 0; stopAI();
          timers.forEach((id) => clearTimeout(id)); timers.clear();
          window.removeEventListener('resize', onResize);
          window.removeEventListener('keydown', onKey);
          document.removeEventListener('visibilitychange', onVis);
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerup', onUp);
          canvas.removeEventListener('pointercancel', onUp);
          if (ro) ro.disconnect();
          if (actx) { try { actx.close(); } catch (e) { /* ignore */ } actx = null; }
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
      };
    },
  });
})();
