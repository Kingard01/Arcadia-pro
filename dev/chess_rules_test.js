// node dev/chess_rules_test.js — extracts the ENGINE block from games/chess.js and checks perft + rule edge cases
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../games/chess.js'), 'utf8');
const block = src.slice(src.indexOf('// ===== ENGINE-START'), src.indexOf('// ===== ENGINE-END'));
const Engine = new Function(block + '\nreturn Engine;')();
let fail = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const E = Engine, F = (f) => E.fromFEN(f);
let t = Date.now(); const p3 = E.perft(F(E.START), 3); ok(p3 === 8902, `perft start d3 = ${p3} (${Date.now() - t}ms)`);
t = Date.now(); const kp = E.perft(F('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 2); ok(kp === 2039, `perft kiwipete d2 = ${kp} (${Date.now() - t}ms)`);
const p4 = E.perft(F('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3); ok(p4 === 2812, `perft pos3 d3 = ${p4}`);
const p5 = E.perft(F('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 3); ok(p5 === 9467, `perft pos4 d3 = ${p5}`);
// mate / stalemate / draws
const play = (s, list) => { for (const a of list) { const m = E.legal(s).find((x) => E.san(s, x).replace(/[+#]/, '') === a.replace(/[+#]/, '')); if (!m) throw new Error('illegal ' + a); s = E.make(s, m); } return s; };
let s = play(F(E.START), ['f3', 'e5', 'g4', 'Qh4']); ok(E.status(s).reason === 'checkmate' && E.status(s).winner === 'b', 'fool\'s mate');
ok(E.status(F('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).reason === 'stalemate', 'stalemate');
ok(E.status(F('8/8/4k3/8/8/3NK3/8/8 w - - 0 1')).reason === 'material', 'K+N vs K insufficient');
ok(E.status(F('8/8/4k3/8/8/3RK3/8/8 w - - 0 1')).over === false, 'K+R vs K playable');
ok(E.status(F('8/8/4k3/8/8/4K3/8/R7 w - - 100 80')).reason === 'fifty', '50-move rule');
s = play(F(E.START), ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']); ok(E.status(s).reason === 'threefold', 'threefold repetition');
s = play(F(E.START), ['e4', 'Nf6', 'e5', 'd5']); const ep = E.legal(s).find((m) => m.flag === 'e'); ok(ep && E.san(s, ep) === 'exd6', 'en passant available exd6');
const pr = F('8/P6k/8/8/8/8/8/K7 w - - 0 1'); ok(E.legal(pr).filter((m) => m.promo).length === 4 && E.san(pr, E.find(pr, 8, 0, 'q')) === 'a8=Q', 'promotion x4, SAN a8=Q');
const ca = F('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'); ok(E.legal(ca).filter((m) => m.flag === 'k' || m.flag === 'q').length === 2, 'both castles');
const nc = F('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1'); ok(E.legal(nc).filter((m) => m.flag === 'k' || m.flag === 'q').length === 0, 'no castling out of check');
// AI finds mate in one
t = Date.now(); const ai = E.bestSync(F('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'), { maxDepth: 3, timeMs: 3000 }); ok(E.sqName(ai.move.to) === 'a8', `AI mate in 1 (${Date.now() - t}ms)`);
t = Date.now(); const ai2 = E.bestSync(F(E.START), { maxDepth: 4, timeMs: 2500 }); console.log('     AI start depth', ai2.depth, E.san(F(E.START), ai2.move), Date.now() - t, 'ms');
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
