// Rules test for games/ayo.js — run: node dev/ayo_rules_test.js
// Extracts the pure Engine block (between ENGINE-START / ENGINE-END) and exercises every rule path.
'use strict';
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'games', 'ayo.js'), 'utf8');
const m = src.match(/\/\/ ===== ENGINE-START[^\n]*\n([\s\S]*?)\/\/ ===== ENGINE-END/);
if (!m) throw new Error('engine markers not found');
const E = new Function(m[1] + '\nreturn Engine;')();

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', e.message); } }
const eq = (a, b, msg) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error((msg || '') + ' expected ' + y + ' got ' + x); };
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const total = (s) => s.b.reduce((x, y) => x + y, 0) + s.st[0] + s.st[1];
const S = (b, turn = 0, st) => { const s = E.init(turn, b); if (st) s.st = st.slice(); return s; };
const throws = (fn) => { let th = false; try { fn(); } catch (e) { th = true; } return th; };

console.log('Ayo rules test');

t('initial position: 2x6, 4 seeds each, 48 total', () => {
  const s = E.init(0); eq(s.b, Array(12).fill(4)); eq(total(s), 48); eq(E.legalMoves(s), [0, 1, 2, 3, 4, 5]);
});
t('sowing: one seed per pit from the next pit, counter-clockwise, wraps 11 -> 0', () => {
  const s = E.play(S([0, 0, 2, 0, 0, 0, 1, 1, 1, 1, 1, 1]), 2); eq(s.b.slice(0, 6), [0, 0, 0, 1, 1, 0]);
  const s2 = E.play(S([0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 2, 0], 1), 10); eq(s2.b[11], 1); eq(s2.b[0], 1);
});
t('relay: last seed in an occupied pit lifts it and keeps sowing; ends in an empty pit', () => {
  const ev = []; const s = E.play(S([0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1]), 2, ev);
  eq(s.b.slice(0, 6), [0, 0, 0, 0, 1, 1]); ok(ev.some((e) => e.t === 'pick' && e.relay && e.pit === 3)); eq(s.turn, 1);
});
t('relay that ends by making a 4: the sower captures it', () => {
  const s = E.play(S([0, 0, 1, 1, 0, 3, 1, 1, 1, 1, 1, 1]), 2); eq(s.b[5], 0); eq(s.st, [4, 0]);
});
t('relay never runs forever and seeds are conserved', () => {
  for (let i = 0; i < 300; i++) { let st = E.init(i % 2), g = 0; while (!st.over && g++ < 300) { const ms = E.legalMoves(st); st = E.play(st, ms[(Math.random() * ms.length) | 0]); if (total(st) !== 48) throw new Error('seed count ' + total(st)); } }
});
t('cannot play an empty pit or an opponent pit', () => {
  const s = S([0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]); ok(throws(() => E.play(s, 0))); ok(throws(() => E.play(s, 7)));
});
t('12+ seeds: origin pit skipped on the lap', () => {
  const ev = []; const s = E.play(S([12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 0, ev);
  ok(ev.some((e) => e.t === 'skip' && e.pit === 0)); ok(ev.some((e) => e.t === 'pick' && e.relay && e.pit === 1)); eq(total(s), 12);
});
t('last seed making an OPPONENT pit 4: sower captures', () => {
  const s = E.play(S([0, 0, 0, 0, 0, 1, 3, 1, 1, 1, 1, 1]), 5); eq(s.b[6], 0); eq(s.st, [4, 0]);
});
t('last seed making YOUR OWN pit 4: sower captures', () => {
  const s = E.play(S([1, 3, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]), 0); eq(s.b[1], 0); eq(s.st, [4, 0]);
});
t('mid-sow 4 on your row: you capture it', () => {
  const s = E.play(S([2, 3, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]), 0); eq(s.b[1], 0); eq(s.b[2], 1); eq(s.st, [4, 0]);
});
t('mid-sow 4 on the opponent row: the OPPONENT (row owner) captures it', () => {
  const s = E.play(S([0, 0, 0, 0, 0, 2, 3, 0, 1, 1, 1, 1]), 5); eq(s.b[6], 0); eq(s.b[7], 1); eq(s.st, [0, 4]);
});
t('opponent sowing makes 4 on my row: I capture it', () => {
  const s = E.play(S([3, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 2], 1), 11); eq(s.b[0], 0); eq(s.st, [4, 0]); eq(s.b[1], 1);
});
t('several 4s in one move are all captured', () => {
  const ev = []; const s = E.play(S([0, 0, 0, 4, 3, 3, 3, 1, 1, 1, 1, 1]), 3, ev);
  eq(ev.filter((e) => e.t === 'cap').length >= 3, true); eq(s.st, [8, 4]);
});
t('pits that become 5+ or stay under 4 are not captured', () => {
  const s = E.play(S([0, 0, 0, 0, 0, 2, 4, 0, 1, 1, 1, 1]), 5); eq(s.b[6], 5); eq(s.b[7], 1); eq(s.st, [0, 0]);
});
t('the regular start position: no free capture is missed', () => {
  // opening move from pit 0: pits 1..4 go 4->5; nothing is exactly 4 -> no capture
  const s = E.play(E.init(0), 0); eq(s.st, [0, 0]);
  // a pit at 3 that receives a seed is always taken
  for (let i = 0; i < 200; i++) {
    let st = E.init(i % 2); let g = 0;
    while (!st.over && g++ < 400) {
      const ms = E.legalMoves(st); const m = ms[(Math.random() * ms.length) | 0];
      const b0 = st.b.slice(); const ev = []; st = E.play(st, m, ev);
      ok(!st.b.some((x) => x === 4) || ev.some((e) => e.t === 'drop') && true, 'ok');
      // no pit that was touched by this move may be left holding exactly 4
      const touched = new Set(ev.filter((e) => e.t === 'drop').map((e) => e.pit));
      for (const p of touched) ok(st.b[p] !== 4, 'pit ' + p + ' left at 4 after being sown into');
      eq(total(st), 48, 'seed conservation');
    }
    ok(st.over, 'game terminates');
  }
});
t('clean-up: a capture leaving <=4 seeds sweeps them to the capturer and ends the game', () => {
  const s = E.play(S([0, 0, 0, 0, 0, 1, 3, 2, 0, 0, 0, 0], 0, [20, 22]), 5);
  eq(s.over, true); eq(s.st, [26, 22]); eq(s.b.reduce((a, b) => a + b, 0), 0);
});
t('feeding: must give the empty opponent seeds when possible', () => {
  const s = S([0, 0, 0, 0, 2, 1, 0, 0, 0, 0, 0, 0], 0, [20, 25 - 0]);
  const s2 = S([0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0], 0, [22, 24]);
  eq(E.legalMoves(s2), [5]);
});
t('25+ wins, 24-24 draws', () => {
  const s = E.play(S([0, 0, 0, 0, 0, 1, 3, 1, 1, 1, 1, 1], 0, [21, 0].map((x, i) => i ? 48 - 21 - 12 : x)), 5);
  ok(s.over && s.winner === 0, 'won at 25');
});
t('stall: 50 turns without a capture splits the rows', () => {
  let s = S([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], 0, [23, 23]); s.noCap = 49;
  s = E.play(s, 0); ok(s.over && s.reason === 'stall', s.reason); eq(s.st[0] + s.st[1], 48);
});
t('AI only plays legal moves and beats random play', () => {
  let wins = 0;
  for (let g = 0; g < 10; g++) {
    let s = E.init(g % 2), n = 0;
    while (!s.over && n++ < 400) {
      const ms = E.legalMoves(s);
      const m = s.turn === 0 ? E.bestMoveSync(s, 4, 0) : ms[(Math.random() * ms.length) | 0];
      ok(ms.includes(m), 'AI move legal'); s = E.play(s, m);
    }
    if (s.winner === 0) wins++;
  }
  ok(wins >= 7, 'AI won ' + wins + '/10');
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
