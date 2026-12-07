// Chess for ARCADIA (teen zone) — full FIDE rules engine, CPU (alpha-beta, 3 levels), same-device 2P and 🌐 Online (ArcadiaNet) with optional clocks + staking.
(() => {
  'use strict';
  const ID = 'chess';

  // ===== ENGINE-START (pure rules + AI, no DOM; extracted by dev/chess_rules_test.js) =====
  const Engine = (() => {
    // Board: 64 squares, index 0 = a8 … 63 = h1 (FEN order). Pieces 'PNBRQK' white, 'pnbrqk' black, null empty.
    const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const DG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], OR = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const colorOf = (p) => (p === p.toUpperCase() ? 'w' : 'b');
    const sqName = (i) => 'abcdefgh'[i & 7] + (8 - (i >> 3));
    const sqIdx = (n) => (8 - +n[1]) * 8 + 'abcdefgh'.indexOf(n[0]);
    function fromFEN(fen) {
      const [pl, turn, cas, ep, half, full] = fen.trim().split(/\s+/);
      const b = []; for (const ch of pl) { if (ch === '/') continue; if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) b.push(null); else b.push(ch); }
      const s = { b, turn: turn || 'w', castle: cas && cas !== '-' ? cas : '', ep: ep && ep !== '-' ? sqIdx(ep) : -1, half: +half || 0, full: +full || 1, rep: [] };
      return s;
    }
    function toFEN(s) {
      let o = ''; for (let r = 0; r < 8; r++) { let e = 0; for (let c = 0; c < 8; c++) { const p = s.b[r * 8 + c]; if (!p) e++; else { if (e) o += e; e = 0; o += p; } } if (e) o += e; if (r < 7) o += '/'; }
      return `${o} ${s.turn} ${s.castle || '-'} ${s.ep >= 0 ? sqName(s.ep) : '-'} ${s.half} ${s.full}`;
    }
    function attacked(b, sq, by) {
      const r = sq >> 3, c = sq & 7, W = by === 'w';
      const at = (rr, cc) => (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 ? b[rr * 8 + cc] : undefined);
      const pr = W ? r + 1 : r - 1, P = W ? 'P' : 'p';
      if (at(pr, c - 1) === P || at(pr, c + 1) === P) return true;
      const N = W ? 'N' : 'n', K = W ? 'K' : 'k';
      for (const [dr, dc] of KN) if (at(r + dr, c + dc) === N) return true;
      for (const [dr, dc] of KG) if (at(r + dr, c + dc) === K) return true;
      const Q = W ? 'Q' : 'q';
      for (const [dirs, X] of [[DG, W ? 'B' : 'b'], [OR, W ? 'R' : 'r']]) for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const p = b[rr * 8 + cc]; if (p) { if (p === X || p === Q) return true; break; } rr += dr; cc += dc; }
      }
      return false;
    }
    const kingSq = (b, col) => b.indexOf(col === 'w' ? 'K' : 'k');
    const inCheck = (s, col = s.turn) => attacked(s.b, kingSq(s.b, col), col === 'w' ? 'b' : 'w');
    function pseudo(s, capsOnly) {
      const b = s.b, me = s.turn, op = me === 'w' ? 'b' : 'w', out = [];
      const add = (f, t, fl, pr) => out.push({ from: f, to: t, piece: b[f], cap: fl === 'e' ? (me === 'w' ? 'p' : 'P') : b[t], flag: fl || '', promo: pr || '' });
      for (let i = 0; i < 64; i++) {
        const p = b[i]; if (!p || colorOf(p) !== me) continue;
        const r = i >> 3, c = i & 7, t = p.toLowerCase();
        if (t === 'p') {
          const d = me === 'w' ? -1 : 1, r1 = r + d, last = me === 'w' ? 0 : 7, st = me === 'w' ? 6 : 1;
          const push = (to, fl) => { if (r1 === last) for (const q of 'qrbn') add(i, to, fl, q); else add(i, to, fl); };
          if (r1 >= 0 && r1 < 8) {
            if (!b[r1 * 8 + c] && (!capsOnly || r1 === last)) { push(r1 * 8 + c, ''); if (r === st && !b[(r + 2 * d) * 8 + c] && !capsOnly) add(i, (r + 2 * d) * 8 + c, 'd'); }
            for (const dc of [-1, 1]) { const cc = c + dc; if (cc < 0 || cc > 7) continue; const to = r1 * 8 + cc; if (b[to] && colorOf(b[to]) === op) push(to, 'c'); else if (to === s.ep) add(i, to, 'e'); }
          }
          continue;
        }
        const steps = t === 'n' ? KN : t === 'k' ? KG : null;
        if (steps) for (const [dr, dc] of steps) { const rr = r + dr, cc = c + dc; if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue; const q = b[rr * 8 + cc]; if (!q) { if (!capsOnly) add(i, rr * 8 + cc); } else if (colorOf(q) === op) add(i, rr * 8 + cc, 'c'); }
        else for (const [dr, dc] of t === 'b' ? DG : t === 'r' ? OR : DG.concat(OR)) {
          let rr = r + dr, cc = c + dc;
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const q = b[rr * 8 + cc]; if (!q) { if (!capsOnly) add(i, rr * 8 + cc); } else { if (colorOf(q) === op) add(i, rr * 8 + cc, 'c'); break; } rr += dr; cc += dc; }
        }
        if (t === 'k' && !capsOnly) {
          const W = me === 'w', home = W ? 60 : 4, cs = s.castle;
          if (i === home) {
            if (cs.includes(W ? 'K' : 'k') && b[home + 3] === (W ? 'R' : 'r') && !b[home + 1] && !b[home + 2] && !attacked(b, home, op) && !attacked(b, home + 1, op) && !attacked(b, home + 2, op)) add(i, home + 2, 'k');
            if (cs.includes(W ? 'Q' : 'q') && b[home - 4] === (W ? 'R' : 'r') && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home, op) && !attacked(b, home - 1, op) && !attacked(b, home - 2, op)) add(i, home - 2, 'q');
          }
        }
      }
      return out;
    }
    function key(s) {
      let ep = '-';
      if (s.ep >= 0) { const P = s.turn === 'w' ? 'P' : 'p', r = s.turn === 'w' ? (s.ep >> 3) + 1 : (s.ep >> 3) - 1, c = s.ep & 7; if ((c > 0 && s.b[r * 8 + c - 1] === P) || (c < 7 && s.b[r * 8 + c + 1] === P)) ep = s.ep; }
      return s.b.map((p) => p || '.').join('') + s.turn + s.castle + ep;
    }
    function make(s, m, light) {
      const b = s.b.slice(), W = s.turn === 'w', p = b[m.from];
      b[m.to] = m.promo ? (W ? m.promo.toUpperCase() : m.promo) : p; b[m.from] = null;
      if (m.flag === 'e') b[(m.from & ~7) | (m.to & 7)] = null;
      if (m.flag === 'k') { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = null; }
      if (m.flag === 'q') { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = null; }
      let cs = s.castle;
      if (cs) {
        if (p === 'K') cs = cs.replace(/[KQ]/g, ''); if (p === 'k') cs = cs.replace(/[kq]/g, '');
        for (const [sq, f] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === sq || m.to === sq) cs = cs.replace(f, '');
      }
      const n = { b, turn: W ? 'b' : 'w', castle: cs, ep: m.flag === 'd' ? (m.from + m.to) >> 1 : -1, half: (p === 'P' || p === 'p' || m.cap) ? 0 : s.half + 1, full: s.full + (W ? 0 : 1), rep: null };
      if (!light) n.rep = n.half === 0 ? [key(s)] : s.rep.concat([key(s)]);
      return n;
    }
    function legal(s) {
      if (s._legal) return s._legal;
      const me = s.turn, op = me === 'w' ? 'b' : 'w';
      return (s._legal = pseudo(s).filter((m) => { const n = make(s, m, true); return !attacked(n.b, kingSq(n.b, me), op); }));
    }
    function insufficient(b) {
      const minors = []; let other = 0;
      for (let i = 0; i < 64; i++) { const p = b[i]; if (!p || p === 'K' || p === 'k') continue; const t = p.toLowerCase(); if (t === 'n' || t === 'b') minors.push([t, ((i >> 3) + (i & 7)) & 1, colorOf(p)]); else other++; }
      if (other) return false;
      if (minors.length <= 1) return true;
      return minors.every((m) => m[0] === 'b' && m[1] === minors[0][1]); // bishops all on one colour
    }
    // can `col` still possibly mate? (for flag-fall: timeout vs insufficient material = draw)
    function canMate(b, col) { let n = 0; for (const p of b) { if (!p || colorOf(p) !== col || p.toLowerCase() === 'k') continue; if ('pqr'.includes(p.toLowerCase())) return true; n++; } return n >= 2; }
    function status(s) {
      const ms = legal(s);
      if (!ms.length) return inCheck(s) ? { over: true, winner: s.turn === 'w' ? 'b' : 'w', reason: 'checkmate' } : { over: true, winner: null, reason: 'stalemate' };
      if (s.half >= 100) return { over: true, winner: null, reason: 'fifty' };
      if (insufficient(s.b)) return { over: true, winner: null, reason: 'material' };
      const k = key(s); let c = 1; for (const x of s.rep || []) if (x === k) c++;
      if (c >= 3) return { over: true, winner: null, reason: 'threefold' };
      return { over: false, check: inCheck(s) };
    }
    function san(s, m) {
      let o;
      if (m.flag === 'k') o = 'O-O'; else if (m.flag === 'q') o = 'O-O-O';
      else {
        const t = m.piece.toUpperCase(), cap = !!m.cap;
        if (t === 'P') o = (cap ? 'abcdefgh'[m.from & 7] + 'x' : '') + sqName(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
        else {
          const amb = legal(s).filter((x) => x.piece === m.piece && x.to === m.to && x.from !== m.from);
          let d = '';
          if (amb.length) { const f = m.from & 7, r = m.from >> 3; d = !amb.some((x) => (x.from & 7) === f) ? 'abcdefgh'[f] : !amb.some((x) => (x.from >> 3) === r) ? String(8 - r) : sqName(m.from); }
          o = t + d + (cap ? 'x' : '') + sqName(m.to);
        }
      }
      const n = make(s, m, true); n.rep = []; const st = status(n);
      return o + (st.reason === 'checkmate' ? '#' : inCheck(n) ? '+' : '');
    }
    function perft(s, d) { if (d === 0) return 1; const ms = legal(s); if (d === 1) return ms.length; let n = 0; for (const m of ms) n += perft(make(s, m, true), d - 1); return n; }
    function find(s, from, to, promo) { return legal(s).find((m) => m.from === from && m.to === to && (m.promo || '') === (promo || '')) || null; }

    // ---- AI: negamax alpha-beta + quiescence, PST eval, iterative deepening, generator so callers can time-slice
    const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    const T = (str) => str.trim().split(/\s+/).map(Number);
    const PST = {
      p: T('0 0 0 0 0 0 0 0 50 50 50 50 50 50 50 50 10 10 20 30 30 20 10 10 5 5 10 25 25 10 5 5 0 0 0 20 20 0 0 0 5 -5 -10 0 0 -10 -5 5 5 10 10 -20 -20 10 10 5 0 0 0 0 0 0 0 0'),
      n: T('-50 -40 -30 -30 -30 -30 -40 -50 -40 -20 0 0 0 0 -20 -40 -30 0 10 15 15 10 0 -30 -30 5 15 20 20 15 5 -30 -30 0 15 20 20 15 0 -30 -30 5 10 15 15 10 5 -30 -40 -20 0 5 5 0 -20 -40 -50 -40 -30 -30 -30 -30 -40 -50'),
      b: T('-20 -10 -10 -10 -10 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 10 10 5 0 -10 -10 5 5 10 10 5 5 -10 -10 0 10 10 10 10 0 -10 -10 10 10 10 10 10 10 -10 -10 5 0 0 0 0 5 -10 -20 -10 -10 -10 -10 -10 -10 -20'),
      r: T('0 0 0 0 0 0 0 0 5 10 10 10 10 10 10 5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 0 0 0 5 5 0 0 0'),
      q: T('-20 -10 -10 -5 -5 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 5 5 5 0 -10 -5 0 5 5 5 5 0 -5 0 0 5 5 5 5 0 -5 -10 5 5 5 5 5 0 -10 -10 0 5 0 0 0 0 -10 -20 -10 -10 -5 -5 -10 -10 -20'),
      k: T('-30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -20 -30 -30 -40 -40 -30 -30 -20 -10 -20 -20 -20 -20 -20 -20 -10 20 20 0 0 0 0 20 20 20 30 10 0 0 10 30 20'),
      ke: T('-50 -40 -30 -20 -20 -30 -40 -50 -30 -20 -10 0 0 -10 -20 -30 -30 -10 20 30 30 20 -10 -30 -30 -10 30 40 40 30 -10 -30 -30 -10 30 40 40 30 -10 -30 -30 -10 20 30 30 20 -10 -30 -30 -30 0 0 0 0 -30 -30 -50 -30 -30 -30 -30 -30 -30 -50'),
    };
    function evaluate(s) { // from side-to-move perspective
      let sc = 0, mat = 0;
      for (const p of s.b) if (p && p !== 'K' && p !== 'k' && p.toLowerCase() !== 'p') mat += VAL[p.toLowerCase()];
      const end = mat <= 2600;
      for (let i = 0; i < 64; i++) {
        const p = s.b[i]; if (!p) continue;
        const t = p.toLowerCase(), w = p !== t, tb = t === 'k' && end ? PST.ke : PST[t];
        const v = VAL[t] + tb[w ? i : i ^ 56];
        sc += w ? v : -v;
      }
      return s.turn === 'w' ? sc : -sc;
    }
    const MATE = 100000;
    const order = (ms, best) => ms.map((m) => ({ m, o: (best && m.from === best.from && m.to === best.to && m.promo === best.promo ? 1e6 : 0) + (m.cap ? 10 * VAL[m.cap.toLowerCase()] - VAL[m.piece.toLowerCase()] / 10 + 1000 : 0) + (m.promo ? VAL[m.promo] : 0) })).sort((a, b) => b.o - a.o).map((x) => x.m);
    function* search(s0, opts) {
      // opts: {maxDepth, timeMs, noise}; yields periodically; returns {move, score, depth}
      const ctx = { nodes: 0, stop: false, t0: Date.now(), tm: opts.timeMs || 1500 };
      const me = (s) => s.turn, op = (s) => (s.turn === 'w' ? 'b' : 'w');
      function* qs(s, a, b, d) {
        if (++ctx.nodes % 1500 === 0) { yield; if (Date.now() - ctx.t0 > ctx.tm) ctx.stop = true; }
        if (ctx.stop) return 0;
        const sp = evaluate(s); if (sp >= b) return sp; if (sp > a) a = sp; if (d <= 0) return a;
        for (const m of order(pseudo(s, true))) {
          const n = make(s, m, true); if (attacked(n.b, kingSq(n.b, me(s)), op(s))) continue;
          const v = -(yield* qs(n, -b, -a, d - 1)); if (ctx.stop) return 0;
          if (v >= b) return v; if (v > a) a = v;
        }
        return a;
      }
      function* ab(s, d, a, b, ply, best) {
        if (++ctx.nodes % 1500 === 0) { yield; if (Date.now() - ctx.t0 > ctx.tm) ctx.stop = true; }
        if (ctx.stop) return { v: 0 };
        if (ply && s.half >= 100) return { v: 0 };
        if (d <= 0) return { v: yield* qs(s, a, b, 6) };
        let any = false, bm = null, bv = -Infinity;
        for (const m of order(pseudo(s), best)) {
          const n = make(s, m, true); if (attacked(n.b, kingSq(n.b, me(s)), op(s))) continue;
          any = true;
          let v = -(yield* ab(n, d - 1, -b, -a, ply + 1, null)).v; if (ctx.stop) return { v: 0 };
          if (ply === 0 && opts.noise) v += (Math.random() - 0.5) * opts.noise;
          if (v > bv) { bv = v; bm = m; } if (v > a) a = v; if (a >= b) break;
        }
        if (!any) return { v: inCheck(s) ? -MATE + ply : 0 };
        return { v: bv, m: bm };
      }
      let res = { move: legal(s0)[0] || null, score: 0, depth: 0 };
      for (let d = 1; d <= (opts.maxDepth || 4); d++) {
        const r = yield* ab(s0, d, -Infinity, Infinity, 0, res.move);
        if (ctx.stop) break;
        if (r.m) res = { move: r.m, score: r.v, depth: d };
        if (Math.abs(r.v) > MATE - 100) break;
      }
      return res;
    }
    function bestSync(s, opts) { const g = search(s, opts); let r; do { r = g.next(); } while (!r.done); return r.value; }
    return { START, fromFEN, toFEN, legal, make, status, san, perft, find, inCheck, sqName, sqIdx, colorOf, search, bestSync, canMate, insufficient, VAL };
  })();
  // ===== ENGINE-END =====

  // ===== vector Staunton pieces (own drawings, 45x45 viewBox) =====
  const BASE = '<path d="M10 39.5C10 37.6 11.4 36.6 13.4 36.4H31.6C33.6 36.6 35 37.6 35 39.5V41H10Z"/><path d="M12.5 36.4C13 35 14 34.4 15.5 34.3H29.5C31 34.4 32 35 32.5 36.4Z"/>';
  const BODY_QK = '<path d="M15.6 34.3C16.4 29.5 18.4 26 19.6 23H25.4C26.6 26 28.6 29.5 29.4 34.3Z"/>';
  const SHAPES = {
    p: BASE + '<path d="M17.5 34.3C18 29 19.6 25 20.6 22.6H24.4C25.4 25 27 29 27.5 34.3Z"/><ellipse cx="22.5" cy="21.8" rx="5.3" ry="1.6"/><circle cx="22.5" cy="15.5" r="5.2"/>',
    r: BASE + '<path d="M15 34.3L16.3 20H28.7L30 34.3Z"/><path d="M14.6 20H30.4V18.2H14.6Z"/><path d="M14 18.2V10.5H17.6V13.2H20.6V10.5H24.4V13.2H27.4V10.5H31V18.2Z"/><path class="d" d="M16.4 22.4H28.6M16.9 31.6H28.1"/>',
    b: BASE + '<path d="M16.5 34.3C17 30 19.2 27 20.3 24.5H24.7C25.8 27 28 30 28.5 34.3Z"/><ellipse cx="22.5" cy="23.6" rx="6" ry="1.7"/><path d="M22.5 7.6C17.6 11.2 15.9 15.6 17.6 19.6C18.6 21.9 26.4 21.9 27.4 19.6C29.1 15.6 27.4 11.2 22.5 7.6Z"/><path class="d" d="M25 12.2L21.4 17"/><circle cx="22.5" cy="6.3" r="1.9"/>',
    n: BASE + '<path d="M14.6 34.3C14.4 30 16 27.2 19.4 24.6C20.6 23.7 20.8 22.6 20 22C18.4 23.4 16.4 23.9 14.2 23.8C12.6 23.7 11.6 22.4 12.1 21C13 18.6 15.2 16.6 16.8 13.8C17.6 12.4 17.8 10.8 17.6 8.4L19.8 10.2L20.8 7L22.8 9.6C28.4 10.4 32.6 15 32.4 22.6C32.3 27.4 31.2 30.6 30.6 34.3Z"/><path class="d" d="M23.6 10.6C28.2 12.6 30.6 17.2 30.2 23.4"/><ellipse class="e" cx="19.3" cy="14.6" rx="1.3" ry="0.9"/><circle class="e" cx="13.9" cy="21.2" r="0.6"/>',
    q: BASE + BODY_QK + '<ellipse cx="22.5" cy="22.6" rx="7.2" ry="1.8"/><path d="M15.2 21.4L12.4 12.4L17.6 17L17.8 10L21.2 15.6L22.5 8.4L23.8 15.6L27.2 10L27.4 17L32.6 12.4L29.8 21.4Z"/><circle cx="12.4" cy="11.6" r="1.6"/><circle cx="17.8" cy="9.2" r="1.6"/><circle cx="22.5" cy="7.4" r="1.7"/><circle cx="27.2" cy="9.2" r="1.6"/><circle cx="32.6" cy="11.6" r="1.6"/><path class="d" d="M16.2 19.4Q22.5 17.6 28.8 19.4"/>',
    k: BASE + BODY_QK + '<ellipse cx="22.5" cy="22.6" rx="7.2" ry="1.8"/><path d="M15.4 21.4C12.6 16.4 15.6 12.2 20 13.6C21 13.9 21.9 14.6 22.5 15.6C23.1 14.6 24 13.9 25 13.6C29.4 12.2 32.4 16.4 29.6 21.4Z"/><path d="M21.3 4.2H23.7V6.9H26.2V9.3H23.7V13.4H21.3V9.3H18.8V6.9H21.3Z"/><path class="d" d="M16.2 19.4Q22.5 17.6 28.8 19.4"/>',
  };
  function pieceSVG(p) {
    const w = p === p.toUpperCase(), t = p.toLowerCase();
    const g = w ? '<stop offset="0" stop-color="#fffdf5"/><stop offset=".55" stop-color="#efe4cb"/><stop offset="1" stop-color="#b9a47e"/>' : '<stop offset="0" stop-color="#6b6470"/><stop offset=".45" stop-color="#2c2830"/><stop offset="1" stop-color="#0b0a0d"/>';
    const st = w ? '#2a1c10' : '#000', det = w ? 'rgba(60,40,20,.55)' : 'rgba(255,240,220,.28)', eye = w ? '#2a1c10' : '#d8c8b0';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">${g}</linearGradient></defs><style>path,circle,ellipse{fill:url(#g);stroke:${st};stroke-width:1.25;stroke-linejoin:round}.d{fill:none;stroke:${det};stroke-width:1}.e{fill:${eye};stroke:none}</style>${SHAPES[t]}</svg>`;
  }
  const IMG = {}; const IMGURL = {};
  for (const p of 'PNBRQKpnbrqk') { IMGURL[p] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pieceSVG(p)); if (typeof Image !== 'undefined') { const im = new Image(); im.src = IMGURL[p]; IMG[p] = im; } }

  ArcadeGames.register({
    id: ID, title: 'Chess', zone: 'teen', genre: 'Board/Strategy', icon: '♞', color: '#c8955a',
    tagline: 'The royal game — CPU, pass & play, or a friend online.',

    create(root, api) {
      const S = api.storage;
      const settings = Object.assign({ mode: 'cpu', level: 'medium', color: 'w', clock: '0' }, S.get('settings', {}));
      const stats = Object.assign({ played: 0, wins: 0, losses: 0, draws: 0, best: 0, lv: { easy: 0, medium: 0, hard: 0 } }, S.get('stats', {}));
      const LV = {
        easy: { maxDepth: 1, timeMs: 300, noise: 220, coins: 30, xp: 50, score: 100, label: 'Easy' },
        medium: { maxDepth: 3, timeMs: 900, noise: 30, coins: 80, xp: 120, score: 250, label: 'Medium' },
        hard: { maxDepth: 6, timeMs: 2200, noise: 0, coins: 160, xp: 220, score: 500, label: 'Hard' },
      };
      if (!LV[settings.level]) settings.level = 'medium';
      const netAvail = () => !!window.ArcadiaNet && !api.isKids;
      if (settings.mode === 'online' && !netAvail()) settings.mode = 'cpu';
      const me0 = api.character || {}, myEmoji = me0.emoji || '🙂', playerName = () => me0.name || 'Player';
      const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const E = Engine;

      // ---------------- DOM
      const wrap = document.createElement('div'); wrap.className = 'ch-wrap';
      const style = document.createElement('style');
      style.textContent = `
.ch-wrap{position:absolute;inset:0;overflow:hidden;background:radial-gradient(120% 80% at 50% 0%,#3a2516,#170e08 60%,#0c0705);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#f3e4c8;user-select:none;-webkit-user-select:none;touch-action:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
.ch-wrap.ch-land{flex-direction:row;gap:18px}
.ch-col{display:flex;flex-direction:column;gap:6px;align-items:stretch}
.ch-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ch-btn{font:700 14px system-ui;color:#f8e2b0;background:linear-gradient(#4a2c14,#2a170a);border:1px solid #a87a2e;border-radius:11px;padding:8px 12px;box-shadow:inset 0 1px 0 rgba(255,220,150,.25),0 3px 10px rgba(0,0,0,.45);cursor:pointer;min-width:42px}
.ch-btn:active{transform:scale(.95)}.ch-btn:disabled{opacity:.35}
.ch-gold{background:linear-gradient(#f5cf6e,#b7802a);color:#2b1606;border-color:#ffe6a3}
.ch-pill{flex:1;text-align:center;font:700 14px system-ui;background:rgba(0,0,0,.4);border:1px solid rgba(214,166,72,.45);border-radius:999px;padding:7px 12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ch-pill.ch-chk{color:#ffb4a0;border-color:#ff6a50;box-shadow:0 0 14px rgba(255,80,50,.4)}
.ch-card{display:flex;align-items:center;gap:9px;padding:5px 8px;border-radius:14px;background:linear-gradient(180deg,rgba(62,36,16,.85),rgba(26,14,6,.85));border:1px solid rgba(214,166,72,.3);transition:box-shadow .3s,border-color .3s;min-height:44px}
.ch-card.ch-act{border-color:#ffd36e;box-shadow:0 0 0 1px rgba(255,211,110,.35),0 0 22px rgba(255,190,80,.25)}
.ch-av{width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:22px;background:radial-gradient(circle at 35% 30%,#7a4a22,#2a1508);box-shadow:inset 0 0 0 2px rgba(255,214,120,.5);flex:none;position:relative}
.ch-av i{position:absolute;right:-3px;bottom:-3px;width:14px;height:14px;border-radius:50%;border:1.5px solid #c9a060}
.ch-nm{font:700 14.5px Georgia,serif;color:#ffe9be;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px}
.ch-cap{display:flex;align-items:center;min-height:16px;flex-wrap:wrap}.ch-cap img{width:17px;height:17px;margin-right:-6px;filter:drop-shadow(0 1px 1px rgba(0,0,0,.6))}.ch-cap b{margin-left:9px;font:700 11px system-ui;color:#c9a466}
.ch-clk{margin-left:auto;font:800 19px ui-monospace,Menlo,monospace;padding:4px 9px;border-radius:9px;background:#140b05;border:1px solid rgba(214,166,72,.35);color:#cdb48a;min-width:62px;text-align:center}
.ch-clk.ch-run{background:#f3e3c0;color:#1d1006}.ch-clk.ch-low{background:#b9261b;color:#fff}
.ch-bx{position:relative;border-radius:10px;box-shadow:0 18px 50px rgba(0,0,0,.65)}
.ch-bx canvas{display:block;border-radius:10px;touch-action:none}
.ch-moves{display:flex;gap:4px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;padding:2px 0;min-height:28px;align-items:center}
.ch-moves::-webkit-scrollbar{display:none}
.ch-land .ch-moves{flex-wrap:wrap;overflow-y:auto;align-content:flex-start;max-height:none;flex:1;min-height:60px}
.ch-moves span{font:600 13px ui-monospace,Menlo,monospace;color:#d9c29a;padding:3px 6px;border-radius:7px;white-space:nowrap}
.ch-moves span.n{color:#8f7552;padding:3px 0 3px 4px}.ch-moves span.cur{background:#e9c26a;color:#2a1505}
.ch-ctl{display:flex;gap:6px;justify-content:center}
.ch-ov{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(40,22,8,.78),rgba(6,3,1,.93));z-index:5}
.ch-panel{width:min(420px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;box-sizing:border-box;padding:18px;border-radius:22px;border:1px solid rgba(232,184,92,.7);background:radial-gradient(120% 80% at 50% 0%,rgba(255,200,120,.15),transparent 60%),linear-gradient(165deg,#4e2c14,#2a160a 60%,#170b04);box-shadow:inset 0 1px 0 rgba(255,225,160,.3),0 30px 80px rgba(0,0,0,.7);text-align:center}
.ch-title{font:700 44px 'Palatino Linotype','Book Antiqua',Georgia,serif;background:linear-gradient(#fff2c4,#e0a944 60%,#a86c1c);-webkit-background-clip:text;background-clip:text;color:transparent;margin:0;line-height:1.1}
.ch-sub{font:italic 15px Georgia,serif;color:#e9c98a;margin:4px 0 10px}
.ch-lbl{font:700 11px system-ui;letter-spacing:1.5px;text-transform:uppercase;color:#c99c55;margin:10px 0 5px}
.ch-seg{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
.ch-seg button{flex:1 1 0;min-width:0;font:700 13px system-ui;color:#f1d9a8;background:rgba(0,0,0,.28);border:1px solid rgba(184,134,43,.55);border-radius:10px;padding:9px 6px;cursor:pointer}
.ch-seg button.ch-on{background:linear-gradient(#f2c862,#b47c25);color:#2a1505;border-color:#ffe3a0}
.ch-big{display:block;width:100%;margin:14px 0 6px;font:800 19px system-ui;padding:13px;border-radius:14px}
.ch-small{font-size:12.5px;color:#d9bc88;line-height:1.45;margin:6px 0 0}
.ch-stat{display:flex;justify-content:space-around;margin:10px 0;font-size:12.5px;color:#e2c48e}.ch-stat b{display:block;font-size:21px;color:#ffe2a0}
.ch-hero{display:flex;justify-content:center;gap:2px;margin-bottom:2px}.ch-hero img{width:44px;height:44px;filter:drop-shadow(0 3px 3px rgba(0,0,0,.6))}
.ch-promo{position:absolute;display:none;flex-direction:column;z-index:4;background:linear-gradient(#f6ead0,#d8c39a);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.7),0 0 0 2px #e9c26a}
.ch-promo button{background:none;border:0;padding:0;cursor:pointer;border-radius:8px}.ch-promo button:hover{background:rgba(233,194,106,.5)}.ch-promo img{display:block}
.ch-stake{display:none;align-items:center;justify-content:center;gap:8px;padding:4px 10px;border-radius:999px;background:linear-gradient(90deg,rgba(18,40,70,.92),rgba(30,20,60,.92));border:1px solid rgba(120,190,255,.55);color:#cfe8ff;font:700 12px system-ui}
`;
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
      const bx = document.createElement('div'); bx.className = 'ch-bx'; bx.appendChild(canvas);
      const promoEl = document.createElement('div'); promoEl.className = 'ch-promo'; bx.appendChild(promoEl);
      const mkBtn = (txt, fn, cls) => { const b = document.createElement('button'); b.className = 'ch-btn ' + (cls || ''); b.textContent = txt; b.addEventListener('click', (e) => { e.stopPropagation(); ac(); fn(); }); return b; };
      const top = document.createElement('div'); top.className = 'ch-top';
      const pill = document.createElement('div'); pill.className = 'ch-pill';
      const btnMenu = mkBtn('☰', () => (phase === 'menu' || phase === 'over' ? openMenu() : openPause()));
      const btnFlip = mkBtn('⇅', () => { flipped = !flipped; renderBoardBg(); });
      top.append(btnMenu, pill, btnFlip);
      const mkCard = () => { const d = document.createElement('div'); d.className = 'ch-card'; d.innerHTML = '<div class="ch-av"><span></span><i></i></div><div style="min-width:0"><div class="ch-nm"></div><div class="ch-cap"></div></div><div class="ch-clk"></div>'; return d; };
      const cardTop = mkCard(), cardBot = mkCard();
      const stakeBar = document.createElement('div'); stakeBar.className = 'ch-stake'; const stakeTxt = document.createElement('span'), chipHost = document.createElement('span'); stakeBar.append(stakeTxt, chipHost);
      const movesEl = document.createElement('div'); movesEl.className = 'ch-moves';
      const ctl = document.createElement('div'); ctl.className = 'ch-ctl';
      const btnUndo = mkBtn('↶ Undo', () => undo()), btnResign = mkBtn('⚐ Resign', () => resign());
      ctl.append(btnUndo, btnResign);
      const colA = document.createElement('div'); colA.className = 'ch-col';
      const colB = document.createElement('div'); colB.className = 'ch-col';
      const overlay = document.createElement('div'); overlay.className = 'ch-ov';
      wrap.append(style, colA, colB, overlay); root.appendChild(wrap);

      // ---------------- state
      let state = E.fromFEN(E.START), hist = [], phase = 'menu', flipped = false, sel = -1, drag = null, anims = [], parts = [], fades = [];
      let res = null, aiJob = null, destroyed = false, raf = 0, lastT = 0, paused = false, clocks = null, flagSent = false, cpuColor = 'b';
      let W = 390, H = 760, SZ = 360, M = 16, SQ = 41, dpr = 1, bg = null, land = false;
      const timers = new Set();
      const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

      // ---------------- online
      let net = null, match = null;
      const online = () => !!net;
      const whiteSeat = () => (net.room.seed + net.game) % 2;
      const seatOf = (col) => (col === 'w' ? whiteSeat() : 1 - whiteSeat());
      const myColor = () => (online() ? (net.seat === 'spec' ? null : net.seat === whiteSeat() ? 'w' : 'b') : settings.mode === 'cpu' ? (cpuColor === 'w' ? 'b' : 'w') : state.turn);
      const isHuman = (col) => (online() ? col === myColor() : settings.mode === 'pvp' || col !== cpuColor);
      const nameOf = (col) => {
        if (online()) { const s = seatOf(col); if (s === net.seat) return 'You'; const p = net.room.players[s]; return (p && p.name) || (col === 'w' ? 'White' : 'Black'); }
        if (settings.mode === 'cpu') return col === cpuColor ? `CPU · ${LV[settings.level].label}` : 'You';
        return col === 'w' ? 'White' : 'Black';
      };
      const avOf = (col) => (online() ? (seatOf(col) === net.seat ? myEmoji : '🧑🏽') : settings.mode === 'cpu' ? (col === cpuColor ? '🤖' : myEmoji) : col === 'w' ? '♔' : '♚');

      // ---------------- audio
      let actx = null;
      function ac() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { actx = null; } }
      function thock(vol = 0.5, pitch = 1, when = 0) {
        if (!actx) return; const t = actx.currentTime + when;
        const len = 0.09, buf = actx.createBuffer(1, actx.sampleRate * len | 0, actx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
        const src = actx.createBufferSource(); src.buffer = buf; const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 * pitch; f.Q.value = 1.4;
        const g = actx.createGain(); g.gain.value = vol; src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t);
        const o = actx.createOscillator(), og = actx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(240 * pitch, t); o.frequency.exponentialRampToValueAtTime(90 * pitch, t + 0.08);
        og.gain.setValueAtTime(vol * 0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(og); og.connect(actx.destination); o.start(t); o.stop(t + 0.12);
      }
      function bell(freq, when = 0, vol = 0.18, dur = 0.6) {
        if (!actx) return; const t = actx.currentTime + when;
        for (const [m, v] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = freq * m; g.gain.setValueAtTime(vol * v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur); }
      }
      const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => bell(f, i * 0.12, 0.16, 0.9));

      // ---------------- layout + board art
      function resize() {
        W = wrap.clientWidth || 390; H = wrap.clientHeight || 760; land = W > H * 1.05 && W >= 640;
        wrap.classList.toggle('ch-land', land);
        colA.innerHTML = ''; colB.innerHTML = '';
        if (land) { SZ = Math.floor(Math.min(H - 24, W - 330)); colA.style.width = SZ + 'px'; colA.append(bx); colB.append(top, cardTop, stakeBar, movesEl, cardBot, ctl); colB.style.width = Math.min(340, W - SZ - 40) + 'px'; colB.style.height = SZ + 'px'; colB.style.display = 'flex'; }
        else { SZ = Math.floor(Math.min(W - 10, H - 250, 720)); colA.append(top, cardTop, stakeBar, bx, cardBot, movesEl, ctl); colA.style.width = SZ + 'px'; colB.style.display = 'none'; colB.style.height = ''; }
        dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = SZ * dpr; canvas.height = SZ * dpr; canvas.style.width = canvas.style.height = SZ + 'px';
        M = Math.round(SZ * 0.042); SQ = (SZ - 2 * M) / 8;
        renderBoardBg(); updateUI();
      }
      function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
      function grain(c, x, y, w, h, base, dark, seed, dens) {
        const r = rng(seed); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = base; c.fillRect(x, y, w, h);
        const n = Math.round(dens * h / 3);
        for (let i = 0; i < n; i++) {
          const yy = y + r() * h, amp = 0.5 + r() * 2.2, ph = r() * 6.28, fr = (1.5 + r() * 3) / w;
          c.strokeStyle = dark.replace('A', (0.04 + r() * 0.12).toFixed(3)); c.lineWidth = 0.4 + r() * 1.3; c.beginPath();
          for (let xx = 0; xx <= w; xx += 4) { const py = yy + Math.sin(ph + xx * fr * 6.28) * amp; xx ? c.lineTo(x + xx, py) : c.moveTo(x, py); }
          c.stroke();
        }
        c.restore();
      }
      function renderBoardBg() {
        bg = document.createElement('canvas'); bg.width = canvas.width; bg.height = canvas.height;
        const c = bg.getContext('2d'); c.scale(dpr, dpr);
        // walnut frame
        grain(c, 0, 0, SZ, SZ, '#3b2111', 'rgba(10,4,0,A)', 7, 1.2);
        const fg = c.createLinearGradient(0, 0, SZ, SZ); fg.addColorStop(0, 'rgba(255,200,130,.16)'); fg.addColorStop(0.5, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = fg; c.fillRect(0, 0, SZ, SZ);
        c.strokeStyle = 'rgba(233,194,106,.75)'; c.lineWidth = 1.2; c.strokeRect(M - 3.5, M - 3.5, SZ - 2 * M + 7, SZ - 2 * M + 7);
        for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
          const light = (r + f) % 2 === 0, x = M + f * SQ, y = M + r * SQ;
          if (light) grain(c, x, y, SQ + 0.5, SQ + 0.5, '#e8cf9e', 'rgba(150,95,40,A)', 100 + r * 8 + f, 0.9);
          else grain(c, x, y, SQ + 0.5, SQ + 0.5, '#8b5a33', 'rgba(40,18,4,A)', 300 + r * 8 + f, 1.1);
        }
        const sh = c.createRadialGradient(SZ / 2, SZ * 0.35, SZ * 0.1, SZ / 2, SZ / 2, SZ * 0.75); sh.addColorStop(0, 'rgba(255,240,210,.10)'); sh.addColorStop(1, 'rgba(0,0,0,.22)'); c.fillStyle = sh; c.fillRect(M, M, SZ - 2 * M, SZ - 2 * M);
        c.fillStyle = 'rgba(240,205,140,.8)'; c.font = `600 ${Math.max(8, M * 0.52)}px Georgia,serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let i = 0; i < 8; i++) { const f = flipped ? 7 - i : i, rk = flipped ? i + 1 : 8 - i; c.fillText('abcdefgh'[f], M + (i + 0.5) * SQ, SZ - M / 2); c.fillText(String(rk), M / 2, M + (i + 0.5) * SQ); }
      }
      const sqXY = (i) => { let r = i >> 3, c = i & 7; if (flipped) { r = 7 - r; c = 7 - c; } return [M + c * SQ, M + r * SQ]; };
      const hitSq = (x, y) => { let c = Math.floor((x - M) / SQ), r = Math.floor((y - M) / SQ); if (c < 0 || c > 7 || r < 0 || r > 7) return -1; if (flipped) { r = 7 - r; c = 7 - c; } return r * 8 + c; };

      // ---------------- drawing
      function drawPiece(p, x, y, s, lift) {
        const im = IMG[p]; if (!im || !im.complete) return;
        ctx.save(); ctx.fillStyle = 'rgba(0,0,0,' + (lift ? 0.25 : 0.32) + ')'; ctx.beginPath(); ctx.ellipse(x + s * 0.5 + (lift ? s * 0.06 : 0), y + s * 0.88 + (lift ? s * 0.06 : 0), s * 0.3, s * 0.08, 0, 0, 6.28); ctx.fill(); ctx.restore();
        const k = lift ? 1.12 : 0.94, o = (s - s * k) / 2; ctx.drawImage(im, x + o, y + o - (lift ? s * 0.08 : 0), s * k, s * k);
      }
      function draw(now) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, SZ, SZ); if (bg) ctx.drawImage(bg, 0, 0, SZ, SZ);
        const last = hist.length ? hist[hist.length - 1].m : null;
        const fill = (i, col) => { const [x, y] = sqXY(i); ctx.fillStyle = col; ctx.fillRect(x, y, SQ, SQ); };
        if (last) { fill(last.from, 'rgba(255,214,80,.32)'); fill(last.to, 'rgba(255,214,80,.42)'); }
        if (sel >= 0) fill(sel, 'rgba(120,200,120,.45)');
        if (!res && E.inCheck(state)) { const k = state.b.indexOf(state.turn === 'w' ? 'K' : 'k'), [x, y] = sqXY(k); const g = ctx.createRadialGradient(x + SQ / 2, y + SQ / 2, SQ * 0.1, x + SQ / 2, y + SQ / 2, SQ * 0.7); const pul = 0.75 + 0.25 * Math.sin(now / 160); g.addColorStop(0, `rgba(255,40,20,${0.95 * pul})`); g.addColorStop(0.55, 'rgba(255,40,20,.35)'); g.addColorStop(1, 'rgba(255,40,20,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, SQ, SQ); }
        if (res && res.winner) { const k = state.b.indexOf(res.winner === 'w' ? 'K' : 'k'); if (k >= 0) { const [x, y] = sqXY(k); ctx.save(); ctx.shadowColor = '#ffd36e'; ctx.shadowBlur = 18; ctx.strokeStyle = '#ffd36e'; ctx.lineWidth = 3; ctx.strokeRect(x + 2, y + 2, SQ - 4, SQ - 4); ctx.restore(); } }
        if (sel >= 0) for (const m of E.legal(state)) if (m.from === sel) {
          const [x, y] = sqXY(m.to); ctx.fillStyle = 'rgba(20,40,20,.38)'; ctx.beginPath();
          if (state.b[m.to] || m.flag === 'e') { ctx.lineWidth = SQ * 0.08; ctx.strokeStyle = 'rgba(20,40,20,.45)'; ctx.arc(x + SQ / 2, y + SQ / 2, SQ * 0.44, 0, 6.28); ctx.stroke(); } else { ctx.arc(x + SQ / 2, y + SQ / 2, SQ * 0.15, 0, 6.28); ctx.fill(); }
        }
        const moving = new Set(anims.map((a) => a.to)); if (drag && drag.moved) moving.add(drag.sq);
        for (let i = 0; i < 64; i++) { const p = state.b[i]; if (!p || moving.has(i)) continue; const [x, y] = sqXY(i); drawPiece(p, x, y, SQ); }
        for (const f of fades) { const [x, y] = sqXY(f.sq); ctx.globalAlpha = Math.max(0, 1 - f.t / 0.25); drawPiece(f.p, x, y, SQ); ctx.globalAlpha = 1; }
        for (const a of anims) { const [fx, fy] = sqXY(a.from), [tx, ty] = sqXY(a.to), k = Math.min(1, a.t / a.dur), e = 1 - Math.pow(1 - k, 3); drawPiece(a.p, fx + (tx - fx) * e, fy + (ty - fy) * e, SQ, k < 1); }
        if (drag && drag.moved) drawPiece(state.b[drag.sq], drag.x - SQ / 2, drag.y - SQ * 0.6, SQ, true);
        for (const q of parts) { ctx.globalAlpha = Math.max(0, 1 - q.t / q.life); ctx.fillStyle = q.c; ctx.fillRect(q.x, q.y, q.s, q.s); } ctx.globalAlpha = 1;
      }
      function burst(sq, cols) { const [x, y] = sqXY(sq); for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = 40 + Math.random() * 140; parts.push({ x: x + SQ / 2, y: y + SQ / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: 0.5 + Math.random() * 0.5, s: 2 + Math.random() * 2.5, c: cols[i % cols.length] }); } }
      function frame(now) {
        raf = requestAnimationFrame(frame); const dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now;
        for (const a of anims) a.t += dt; const was = anims.length; anims = anims.filter((a) => a.t < a.dur); if (was && !anims.length) afterAnim();
        for (const f of fades) f.t += dt; fades = fades.filter((f) => f.t < 0.25);
        for (const q of parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 260 * dt; } parts = parts.filter((q) => q.t < q.life);
        if (clocks && !res && !paused && hist.length && (phase === 'input' || phase === 'think' || phase === 'remote' || phase === 'anim' || phase === 'promo')) {
          clocks[state.turn] -= dt * 1000; checkFlag();
          if ((now / 250 | 0) !== (frame.k | 0)) { frame.k = now / 250 | 0; updateClocks(); }
        }
        draw(now);
      }

      // ---------------- UI text
      const fmt = (ms) => { ms = Math.max(0, ms); const s = Math.ceil(ms / 1000); return s < 20 && ms < 20000 ? (ms / 1000).toFixed(1) : `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
      function captured(col) { // pieces of colour `col` that have been captured
        const out = []; for (const h of hist) if (h.m.cap && E.colorOf(h.m.cap) === col) out.push(h.m.cap); return out.sort((a, b) => E.VAL[b.toLowerCase()] - E.VAL[a.toLowerCase()]);
      }
      function fillCard(el, col) {
        el.querySelector('.ch-av span').textContent = avOf(col);
        el.querySelector('.ch-av i').style.background = col === 'w' ? '#f3e8d0' : '#1a1718';
        el.querySelector('.ch-nm').textContent = nameOf(col);
        const opp = col === 'w' ? 'b' : 'w', caps = captured(opp);
        const mat = (c) => captured(c).reduce((s, p) => s + E.VAL[p.toLowerCase()], 0), diff = Math.round((mat(opp) - mat(col)) / 100);
        el.querySelector('.ch-cap').innerHTML = caps.map((p) => `<img src="${IMGURL[p]}">`).join('') + (diff > 0 ? `<b>+${diff}</b>` : '');
        el.classList.toggle('ch-act', !res && phase !== 'menu' && state.turn === col);
      }
      function updateClocks() {
        for (const [el, col] of [[cardTop, flipped ? 'w' : 'b'], [cardBot, flipped ? 'b' : 'w']]) {
          const c = el.querySelector('.ch-clk'); if (!clocks) { c.style.display = 'none'; continue; }
          c.style.display = ''; c.textContent = fmt(clocks[col]);
          c.classList.toggle('ch-run', !res && state.turn === col && hist.length > 0); c.classList.toggle('ch-low', clocks[col] < 20000);
        }
      }
      function updateUI() {
        fillCard(cardTop, flipped ? 'w' : 'b'); fillCard(cardBot, flipped ? 'b' : 'w'); updateClocks();
        let t = '';
        const st = res ? null : E.inCheck(state);
        if (phase === 'menu') t = 'Chess';
        else if (phase === 'wager') t = online() && !net.room ? '' : 'Agreeing the stakes…';
        else if (res) t = res.winner ? `${nameOf(res.winner)} ${nameOf(res.winner) === 'You' ? 'win' : 'wins'} · ${REASON[res.reason] || res.reason}` : `Draw · ${REASON[res.reason] || res.reason}`;
        else if (phase === 'think') t = '🤖 CPU is thinking…';
        else if (phase === 'remote') t = net && net.seat === 'spec' ? `👀 ${nameOf(state.turn)} to move` : `⏳ ${nameOf(state.turn)} is thinking…`;
        else t = (st ? 'Check! ' : '') + (isHuman(state.turn) && settings.mode !== 'pvp' ? 'Your move' : `${state.turn === 'w' ? 'White' : 'Black'} to move`);
        if (phase === 'wait') t = pill.textContent;
        pill.textContent = t; pill.classList.toggle('ch-chk', !!st && !res && phase !== 'menu');
        let h = ''; hist.forEach((x, i) => { if (i % 2 === 0) h += `<span class="n">${i / 2 + 1}.</span>`; h += `<span class="${i === hist.length - 1 ? 'cur' : ''}">${x.san}</span>`; });
        if (movesEl.innerHTML !== h) { movesEl.innerHTML = h || '<span class="n">Moves will appear here</span>'; if (land) movesEl.scrollTop = 1e6; else movesEl.scrollLeft = 1e6; }
        btnUndo.style.display = online() ? 'none' : ''; btnUndo.disabled = !hist.length || !!res || phase === 'promo' || phase === 'menu';
        btnResign.disabled = !!res || phase === 'menu' || phase === 'wager' || (online() && net.seat === 'spec');
        btnFlip.disabled = phase === 'menu';
      }
      const REASON = { checkmate: 'checkmate', stalemate: 'stalemate', fifty: '50-move rule', threefold: 'threefold repetition', material: 'insufficient material', resign: 'resignation', time: 'on time', timeDraw: 'time out vs insufficient material', left: 'opponent left' };

      // ---------------- game flow
      function beginGame() {
        stopAI(); overlay.style.display = 'none'; promoEl.style.display = 'none';
        state = E.fromFEN(E.START); hist = []; res = null; sel = -1; drag = null; anims = []; parts = []; fades = []; flagSent = false; paused = false;
        if (!online()) cpuColor = settings.mode === 'cpu' ? (settings.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.color === 'w' ? 'b' : 'w') : 'x';
        const clk = online() ? net.clock : settings.clock;
        clocks = clk && clk !== '0' ? { w: +clk * 60000, b: +clk * 60000 } : null;
        flipped = online() ? (net.seat === 'spec' ? whiteSeat() === 1 : myColor() === 'b') : settings.mode === 'cpu' ? cpuColor === 'w' : false;
        renderBoardBg(); showStake();
        for (let i = 0; i < 4; i++) thock(0.25, 0.8 + Math.random() * 0.6, i * 0.06);
        nextTurn();
      }
      function nextTurn() {
        if (res) return;
        sel = -1;
        if (online()) phase = state.turn === myColor() ? 'input' : 'remote';
        else if (settings.mode === 'cpu' && state.turn === cpuColor) { phase = 'think'; later(startAI, 350); }
        else phase = 'input';
        updateUI(); if (phase === 'remote') netPump();
      }
      function doMove(m, opts) {
        opts = opts || {};
        const san = E.san(state, m), mover = state.turn;
        if (online() && mover === myColor() && !opts.remote) net.room.send('move', { from: E.sqName(m.from), to: E.sqName(m.to), promo: m.promo || '', ply: hist.length, game: net.game, left: clocks ? Math.max(0, Math.round(clocks[mover])) : null });
        if (opts.left != null && clocks) clocks[mover] = opts.left;
        hist.push({ m, san, prev: state, clk: clocks ? { ...clocks } : null });
        if (m.cap) fades.push({ p: m.cap, sq: m.flag === 'e' ? (m.from & ~7) | (m.to & 7) : m.to, t: 0 });
        state = E.make(state, m); sel = -1;
        if (!opts.instant) {
          if (!opts.dropped) anims.push({ p: state.b[m.to], from: m.from, to: m.to, t: 0, dur: 0.2 });
          if (m.flag === 'k') anims.push({ p: state.b[m.to - 1], from: m.to + 1, to: m.to - 1, t: 0, dur: 0.24 });
          if (m.flag === 'q') anims.push({ p: state.b[m.to + 1], from: m.to - 2, to: m.to + 1, t: 0, dur: 0.24 });
          if (m.cap) { thock(0.7, 1.25); thock(0.45, 0.8, 0.05); burst(m.to, ['#ffd36e', '#fff1c4', '#e08a3a']); api.haptic && api.haptic(20); } else thock(0.55, 1);
          if (m.flag === 'k' || m.flag === 'q') thock(0.4, 1.1, 0.1);
          if (E.inCheck(state)) bell(880, 0.05);
          phase = 'anim'; updateUI();
          if (!anims.length) afterAnim();
        }
      }
      function afterAnim() {
        if (phase !== 'anim') return;
        const st = E.status(state);
        if (st.over) return endGame({ winner: st.winner, reason: st.reason });
        nextTurn();
      }
      function userMove(from, to, dropped) {
        const cands = E.legal(state).filter((m) => m.from === from && m.to === to);
        if (!cands.length) return false;
        if (cands.length > 1) { showPromo(cands, dropped); return true; }
        doMove(cands[0], { dropped }); return true;
      }
      function showPromo(cands, dropped) {
        phase = 'promo'; const to = cands[0].to, [x, y] = sqXY(to), down = y > SZ / 2, col = state.turn;
        promoEl.innerHTML = ''; promoEl.style.left = x + 'px'; promoEl.style.top = (down ? y - SQ * 3 : y) + 'px'; promoEl.style.flexDirection = down ? 'column-reverse' : 'column';
        for (const q of 'qnrb') {
          const b = document.createElement('button'); const im = document.createElement('img'); im.src = IMGURL[col === 'w' ? q.toUpperCase() : q]; im.width = im.height = SQ; b.appendChild(im);
          b.dataset.p = q; b.addEventListener('click', (e) => { e.stopPropagation(); promoEl.style.display = 'none'; phase = 'input'; doMove(cands.find((m) => m.promo === q), { dropped }); });
          promoEl.appendChild(b);
        }
        promoEl.style.display = 'flex'; updateUI();
      }
      function stopAI() { if (aiJob) aiJob.dead = true; aiJob = null; }
      function startAI() {
        if (res || phase !== 'think' || destroyed) return;
        const L = LV[settings.level], job = { dead: false, gen: E.search(state, L), t0: Date.now() }; aiJob = job;
        const step = () => {
          if (job.dead || destroyed) return;
          if (paused) { later(step, 100); return; }
          const until = performance.now() + 12; let r;
          do { r = job.gen.next(); } while (!r.done && performance.now() < until);
          if (!r.done) { later(step, 0); return; }
          aiJob = null; let m = r.value.move;
          if (settings.level === 'easy' && Math.random() < 0.2) { const ms = E.legal(state); m = ms[(Math.random() * ms.length) | 0]; }
          const wait = Math.max(0, 450 - (Date.now() - job.t0));
          later(() => { if (!job.dead && phase === 'think' && m) doMove(m); }, wait);
        };
        step();
      }
      function undo() {
        if (online() || !hist.length || res) return;
        stopAI(); anims = []; promoEl.style.display = 'none';
        let n = settings.mode === 'cpu' ? (state.turn === cpuColor ? 1 : 2) : 1; n = Math.min(n, hist.length);
        for (let i = 0; i < n; i++) { const h = hist.pop(); state = h.prev; if (clocks && h.clk) clocks = h.clk; }
        thock(0.3, 0.7); nextTurn();
      }
      function resign() {
        if (res || phase === 'menu') return;
        if (online()) { if (net.seat !== 'spec') net.room.send('resign', { game: net.game, seat: net.seat }); return; }
        const loser = settings.mode === 'cpu' ? (cpuColor === 'w' ? 'b' : 'w') : state.turn;
        endGame({ winner: loser === 'w' ? 'b' : 'w', reason: 'resign' });
      }
      function checkFlag() {
        const col = state.turn; if (clocks[col] > 0) return;
        if (!online()) { clocks[col] = 0; const win = col === 'w' ? 'b' : 'w'; stopAI(); endGame(E.canMate(state.b, win) ? { winner: win, reason: 'time' } : { winner: null, reason: 'timeDraw' }); return; }
        if (flagSent || net.seat === 'spec') return;
        // my own flag falls → report it; opponent's flag (2.5s grace for latency) → claim it
        if (col === myColor() || clocks[col] < -2500) { flagSent = true; net.room.send('flag', { game: net.game, color: col }); }
      }
      function endGame(r) {
        if (res) return; res = r; stopAI(); phase = 'over'; sel = -1; promoEl.style.display = 'none'; updateUI(); updateClocks();
        const mine = myColor(), spec = online() && net.seat === 'spec', cpu = settings.mode === 'cpu' && !online();
        const L = LV[settings.level]; let title, sub, reward = null, score = 0;
        const won = r.winner && (online() || cpu ? r.winner === mine : true);
        if (spec) { title = r.winner ? `${nameOf(r.winner)} wins` : 'Draw'; sub = 'Thanks for watching.'; }
        else if (!online() && !cpu) { title = r.winner ? `${r.winner === 'w' ? 'White' : 'Black'} wins!` : 'Draw'; sub = 'Well played, both.'; reward = { coins: 15, xp: 30, reason: 'Chess 2-player' }; score = 50; }
        else if (won) { stats.wins++; title = 'You win!'; const plies = hist.length; score = (online() ? 400 : L.score) + Math.max(0, 120 - plies); sub = online() ? `You beat ${esc(nameOf(mine === 'w' ? 'b' : 'w'))}.` : `${L.label} CPU defeated.`; reward = online() ? { coins: 100, xp: 160, reason: 'Chess online win' } : { coins: L.coins, xp: L.xp, reason: `Chess win (${L.label})` }; if (cpu) stats.lv[settings.level] = (stats.lv[settings.level] || 0) + 1; }
        else if (!r.winner) { stats.draws++; title = 'Draw'; sub = 'A hard-fought half point.'; score = 60; reward = { coins: 25, xp: 50, reason: 'Chess draw' }; }
        else { stats.losses++; title = online() ? `${esc(nameOf(r.winner))} wins` : 'CPU wins'; sub = 'Study the moves and try again.'; score = 10; reward = { coins: 5, xp: 20, reason: 'Chess game' }; }
        if (!spec) stats.played++;
        if (won) { api.progress('board_wins', 1); fanfare(); for (let i = 0; i < 6; i++) later(() => burst((Math.random() * 64) | 0, ['#ffd36e', '#fff', '#f29e4c']), i * 120); } else if (r.winner) bell(330, 0, 0.18, 1.2);
        if (!spec) api.progress('rounds', 1);
        if (reward) api.reward(reward);
        const rs = spec ? { best: stats.best, isNewBest: false } : (api.reportScore(score) || { best: score, isNewBest: false });
        stats.best = Math.max(stats.best, score); S.set('stats', stats);
        const staked = !!match; let settled = Promise.resolve();
        if (staked) { const m = match; match = null; settled = Promise.resolve(window.ArcadiaWager.settle(m, r.winner ? seatOf(r.winner) : null)).catch(() => {}); }
        settled.then(() => { if (destroyed) return; showStake(); later(() => showOverlay(`
          <div class="ch-hero"><img src="${IMGURL[r.winner === 'b' ? 'k' : 'K']}"><img src="${IMGURL[r.winner === 'b' ? 'q' : 'Q']}"></div>
          <div class="ch-title" style="font-size:36px">${title}</div>
          <div class="ch-sub">${REASON[r.reason] ? 'by ' + REASON[r.reason] : ''} · ${hist.length} plies</div>
          <div class="ch-small">${sub}</div>${staked ? `<div class="ch-small" style="color:#9fd4ff">🔒 Stake settled${r.winner ? '' : ' · refunded'}</div>` : ''}
          ${spec ? '' : `<div class="ch-stat"><div>Score<b>${score}</b></div><div>Best<b>${rs.best != null ? rs.best : stats.best}${rs.isNewBest ? ' 🏆' : ''}</b></div><div>Wins<b>${stats.wins}</b></div></div>`}
          ${reward ? `<div class="ch-small">+${reward.coins} 🪙 · +${reward.xp} XP</div>` : ''}
          ${spec ? '' : `<button class="ch-btn ch-gold ch-big" data-a="again">${online() ? 'Rematch (swap colours)' : 'Play again'}</button>`}
          <div class="ch-seg"><button data-a="review">Review board</button><button data-a="menu">Menu</button><button data-a="exit">Exit</button></div>`), staked ? 50 : 1100); });
      }

      // ---------------- online plumbing
      function netStart(room) {
        net = { room, seat: room.seat, game: 0, inbox: [], offs: [], clock: '0' };
        settings.mode = 'online';
        let past = [], ends = [];
        for (const m of room.history) {
          if (m.t === 'cfg' && m.data) net.clock = String(m.data.clock || '0');
          else if (m.t === 'rematch' && m.data && m.data.game > net.game) { net.game = m.data.game; past = []; ends = []; }
          else if (m.t === 'move' && m.data && m.data.game === net.game) past.push(m.data);
          else if ((m.t === 'resign' || m.t === 'flag') && m.data && m.data.game === net.game) ends.push(m);
        }
        if (net.seat === 0 && !room.history.some((m) => m.t === 'cfg')) { net.clock = settings.clock; room.send('cfg', { clock: settings.clock }); }
        const on = (t, fn) => net.offs.push(room.on(t, fn));
        on('cfg', (d) => { if (d && !hist.length) { net.clock = String(d.clock || '0'); clocks = net.clock !== '0' ? { w: +net.clock * 60000, b: +net.clock * 60000 } : null; updateClocks(); } });
        on('move', (d, m) => { if (m.mine || !d) return; net.inbox.push(d); netPump(); });
        on('rematch', (d) => { if (!d || d.game <= net.game) return; net.game = d.game; net.inbox = []; netBegin(); });
        on('resign', (d) => { if (d && d.game === net.game && !res) endGame({ winner: d.seat === whiteSeat() ? 'b' : 'w', reason: 'resign' }); });
        on('flag', (d) => { if (d && d.game === net.game && !res) { const win = d.color === 'w' ? 'b' : 'w'; if (clocks) clocks[d.color] = 0; endGame(E.canMate(state.b, win) ? { winner: win, reason: 'time' } : { winner: null, reason: 'timeDraw' }); } });
        on('leave', (d, m) => {
          if (m.mine || (m.seat !== 0 && m.seat !== 1)) return;
          const who = (room.players[m.seat] && room.players[m.seat].name) || 'Your opponent';
          if (net.seat === 'spec') { api.toast && api.toast(who + ' left the match'); return; }
          stopAI(); if (match) { const mm = match; match = null; Promise.resolve(window.ArcadiaWager.settle(mm, null)).catch(() => {}); }
          if (!res) { res = { winner: null, reason: 'left' }; phase = 'over'; }
          updateUI(); showStake();
          showOverlay(`<div class="ch-title" style="font-size:30px">${esc(who)} left</div><div class="ch-sub">The match has ended.</div>
            <button class="ch-btn ch-gold ch-big" data-a="newroom">New online match</button><div class="ch-seg"><button data-a="menu">Menu</button><button data-a="exit">Exit</button></div>`);
        });
        on('hello', () => updateUI());
        beginGame(); // replay what we missed (spectators / late join), then kick off staking for seated players
        for (const d of past) { if (d.ply !== hist.length) continue; const mv = E.find(state, E.sqIdx(d.from), E.sqIdx(d.to), d.promo); if (!mv) break; doMove(mv, { remote: true, instant: true, left: d.left }); }
        if (past.length) { const st = E.status(state); if (st.over) { endGame({ winner: st.winner, reason: st.reason }); return; } }
        for (const m of ends) { if (res) break; if (m.t === 'resign') endGame({ winner: m.data.seat === whiteSeat() ? 'b' : 'w', reason: 'resign' }); else endGame({ winner: m.data.color === 'w' ? 'b' : 'w', reason: 'time' }); }
        if (!res) { nextTurn(); netStake(); }
        if (net.seat === 'spec') api.toast && api.toast('Watching live');
      }
      function netBegin() { beginGame(); netStake(); }
      function netStake() {
        if (!online() || net.seat === 'spec' || hist.length || !window.ArcadiaWager || !window.ArcadiaWager.online || api.isKids) return;
        const keep = phase; phase = 'wager'; updateUI(); const g = net.game;
        const names = [0, 1].map((s) => (net.room.players[s] && net.room.players[s].name) || `Player ${s + 1}`);
        Promise.resolve(window.ArcadiaWager.online({ room: net.room, game: ID, title: 'Chess', players: names })).catch(() => null).then((m) => {
          if (destroyed || !online() || net.game !== g) { if (m && window.ArcadiaWager.settle) window.ArcadiaWager.settle(m, null); return; }
          match = m || null; showStake(); if (phase === 'wager') { phase = keep; nextTurn(); }
        });
      }
      function showStake() {
        if (match) { stakeTxt.textContent = '🔒 Staked match' + (match.label ? ' · ' + match.label : ''); stakeBar.style.display = 'flex'; try { chipHost.innerHTML = ''; window.ArcadiaWager.chip && window.ArcadiaWager.chip(chipHost); } catch (e) { /* optional */ } }
        else { stakeBar.style.display = 'none'; chipHost.innerHTML = ''; }
      }
      function netPump() {
        if (!online() || phase !== 'remote' || res) return;
        while (net.inbox.length) {
          const d = net.inbox[0];
          if (d.game !== net.game || d.ply < hist.length) { net.inbox.shift(); continue; }
          if (d.ply > hist.length) { net.inbox.sort((a, b) => a.ply - b.ply); if (net.inbox[0].ply !== hist.length) return; continue; }
          net.inbox.shift();
          const mv = E.find(state, E.sqIdx(d.from), E.sqIdx(d.to), d.promo); if (!mv) continue;
          doMove(mv, { remote: true, left: d.left }); return;
        }
      }
      function netLeave() { if (!net) return; net.offs.forEach((f) => f()); try { net.room.close(); } catch (e) { /* ignore */ } net = null; }
      function abandonStake() { if (match) { const m = match; match = null; try { window.ArcadiaWager.settle(m, null); } catch (e) { /* ignore */ } showStake(); } }
      function startGame() {
        if (settings.mode === 'online' && netAvail()) {
          if (online()) { if (net.seat !== 'spec') net.room.send('rematch', { game: net.game + 1 }); return; }
          overlay.style.display = 'none'; phase = 'wait'; pill.textContent = 'Finding an opponent…'; updateUI();
          const inv = window.ArcadiaNet.takeInvite && window.ArcadiaNet.takeInvite(ID);
          window.ArcadiaNet.lobby({ game: ID, title: 'Chess', name: playerName(), char: me0.id != null ? me0.id : null, code: inv && inv.code }).then((room) => {
            if (destroyed) { if (room) room.close(); return; }
            if (!room) { openMenu(); return; }
            netStart(room);
          });
          return;
        }
        beginGame();
      }

      // ---------------- overlays
      function showOverlay(html) {
        overlay.innerHTML = `<div class="ch-panel">${html}</div>`; overlay.style.display = 'flex';
        overlay.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); ac(); thock(0.3, 1.4); act(b.dataset.a); }));
      }
      function act(a) {
        if (a === 'start' || a === 'again') startGame();
        else if (a === 'newroom') { netLeave(); settings.mode = 'online'; startGame(); }
        else if (a === 'menu') { abandonStake(); netLeave(); openMenu(); }
        else if (a === 'exit') { abandonStake(); netLeave(); api.exit(); }
        else if (a === 'resume') { overlay.style.display = 'none'; paused = false; }
        else if (a === 'review') overlay.style.display = 'none';
        else if (a === 'resign') { overlay.style.display = 'none'; paused = false; resign(); }
        else if (a.startsWith('set:')) { const [, k, v] = a.split(':'); settings[k] = v; S.set('settings', settings); openMenu(); }
      }
      const seg = (k, opts) => `<div class="ch-seg">${opts.map(([v, t]) => `<button data-a="set:${k}:${v}" class="${String(settings[k]) === v ? 'ch-on' : ''}">${t}</button>`).join('')}</div>`;
      function openMenu() {
        stopAI(); paused = false; phase = 'menu'; res = null; promoEl.style.display = 'none'; updateUI();
        const modes = [['cpu', '🤖 vs CPU']]; if (netAvail()) modes.push(['online', '🌐 Online']); modes.push(['pvp', '👥 Same device']);
        const m = settings.mode;
        showOverlay(`<div class="ch-hero">${'RNKQB'.split('').map((p, i) => `<img src="${IMGURL[i % 2 ? p.toLowerCase() : p]}">`).join('')}</div>
          <h1 class="ch-title">Chess</h1><div class="ch-sub">The royal game</div>
          <div class="ch-lbl">Mode</div>${seg('mode', modes)}
          ${m === 'cpu' ? `<div class="ch-lbl">CPU level</div>${seg('level', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']])}<div class="ch-lbl">You play</div>${seg('color', [['w', '♔ White'], ['b', '♚ Black'], ['r', '🎲 Random']])}` : ''}
          <div class="ch-lbl">Clock${m === 'online' ? ' (host decides)' : ''}</div>${seg('clock', [['0', 'No clock'], ['5', '5+0 Blitz'], ['10', '10+0 Rapid']])}
          ${m === 'online' ? '<div class="ch-small" style="color:#9fd4ff">Create a room and share the code or invite link. Colours swap on every rematch. Friends can join the code to watch.</div>' : ''}
          <button class="ch-btn ch-gold ch-big" data-a="start">${m === 'online' ? 'Create or join a match' : 'Start game'}</button>
          <div class="ch-stat"><div>Played<b>${stats.played}</b></div><div>Wins<b>${stats.wins}</b></div><div>Hard wins<b>${stats.lv.hard || 0}</b></div><div>Best<b>${stats.best}</b></div></div>
          <div class="ch-seg"><button data-a="exit">Exit</button></div>`);
      }
      function openPause() {
        if (res || phase === 'menu') return; paused = settings.mode !== 'online';
        showOverlay(`<div class="ch-title" style="font-size:32px">${online() ? 'Menu' : 'Paused'}</div><div class="ch-sub">${online() ? 'The game continues while this is open.' : 'The pieces will wait.'}</div>${match ? '<div class="ch-small" style="color:#9fd4ff">🔒 Staked match · leaving refunds both stakes</div>' : ''}
          <button class="ch-btn ch-gold ch-big" data-a="resume">Resume</button>
          <div class="ch-seg">${online() && net.seat === 'spec' ? '' : '<button data-a="resign">⚐ Resign</button>'}<button data-a="menu">${online() ? 'Leave' : 'New game'}</button><button data-a="exit">Exit</button></div>`);
      }

      // ---------------- input
      const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      const mineToMove = () => phase === 'input' && !res && isHuman(state.turn) && !(online() && net.seat === 'spec');
      function onDown(e) {
        ac(); if (!mineToMove()) return; e.preventDefault();
        const [x, y] = pos(e), sq = hitSq(x, y); if (sq < 0) return;
        const p = state.b[sq];
        if (sel >= 0 && sel !== sq && (!p || E.colorOf(p) !== state.turn)) { if (userMove(sel, sq)) return; sel = -1; return; }
        if (p && E.colorOf(p) === state.turn) { const again = sel === sq; sel = sq; drag = { sq, x, y, x0: x, y0: y, moved: false, again }; try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } thock(0.12, 1.8); }
        else sel = -1;
      }
      function onMove(e) { if (!drag) return; const [x, y] = pos(e); drag.x = x; drag.y = y; if (Math.hypot(x - drag.x0, y - drag.y0) > 6) drag.moved = true; }
      function onUp(e) {
        if (!drag) return; const d = drag; drag = null; const [x, y] = pos(e);
        if (d.moved) { const sq = hitSq(x, y); if (sq >= 0 && sq !== d.sq && mineToMove() && userMove(d.sq, sq, true)) return; }
        else if (d.again) sel = -1;
      }
      function onKey(e) { if (e.key === 'Escape') { if (overlay.style.display === 'flex' && phase !== 'menu' && !res) act('resume'); else if (phase !== 'menu') openPause(); } }
      canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', () => { drag = null; });
      window.addEventListener('keydown', onKey); window.addEventListener('resize', resize);
      let ro = null; if (window.ResizeObserver) { ro = new ResizeObserver(() => resize()); ro.observe(wrap); }
      resize(); openMenu(); raf = requestAnimationFrame(frame);
      for (const p in IMG) IMG[p].onload = () => updateUI();
      if (netAvail() && window.ArcadiaNet.peekInvite && window.ArcadiaNet.peekInvite(ID)) { settings.mode = 'online'; later(() => startGame(), 300); }

      return {
        _dev: { // harness test hooks
          fen: () => E.toFEN(state), phase: () => phase, result: () => res,
          myTurn: () => mineToMove(),
          legal: () => E.legal(state).map((m) => [E.sqName(m.from), E.sqName(m.to), m.promo]),
          move(f, t, pr) { const m = E.find(state, E.sqIdx(f), E.sqIdx(t), pr || ''); if (!m || !mineToMove()) return false; doMove(m); return true; },
          load(fen) { state = E.fromFEN(fen); hist = []; res = null; nextTurn(); },
          sqCenter(n) { const [x, y] = sqXY(E.sqIdx(n)); const r = canvas.getBoundingClientRect(); return [r.left + x + SQ / 2, r.top + y + SQ / 2]; },
        },
        destroy() {
          destroyed = true; abandonStake(); netLeave(); stopAI(); cancelAnimationFrame(raf);
          timers.forEach((id) => clearTimeout(id)); timers.clear();
          window.removeEventListener('keydown', onKey); window.removeEventListener('resize', resize); if (ro) ro.disconnect();
          if (actx) { try { actx.close(); } catch (e) { /* ignore */ } actx = null; }
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
      };
    },
  });
})();
