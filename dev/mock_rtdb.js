// Minimal Firebase RTDB REST + streaming mock: node dev/mock_rtdb.js 8787
const http = require('http'); const db = {}; const subs = {}; let n = 0;
http.createServer((q, r) => {
  r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', '*'); r.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,OPTIONS');
  if (q.method === 'OPTIONS') return r.end();
  const path = q.url.split('?')[0].replace(/\.json$/, '');
  db[path] = db[path] || {};
  if (q.method === 'POST') { let b = ''; q.on('data', (c) => b += c); q.on('end', () => {
    const m = JSON.parse(b); if (m.at) m.at = Date.now(); const k = '-K' + String(++n).padStart(8, '0'); db[path][k] = m;
    (subs[path] || []).forEach((s) => s.write(`event: put\ndata: ${JSON.stringify({ path: '/' + k, data: m })}\n\n`));
    r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify({ name: k })); }); return; }
  if (q.method === 'PUT') { let b = ''; q.on('data', (c) => b += c); q.on('end', () => {   // PUT /a/b/KEY -> stored under parent path, streamed to parent subscribers
    const v = JSON.parse(b), i = path.lastIndexOf('/'), par = path.slice(0, i), k = path.slice(i + 1); db[par] = db[par] || {}; db[par][k] = v;
    (subs[par] || []).forEach((s) => s.write(`event: put\ndata: ${JSON.stringify({ path: '/' + k, data: v })}\n\n`));
    r.setHeader('Content-Type', 'application/json'); r.end(b); }); return; }
  if ((q.headers.accept || '').includes('text/event-stream')) {
    r.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    r.write(`event: put\ndata: ${JSON.stringify({ path: '/', data: Object.keys(db[path]).length ? db[path] : null })}\n\n`);
    (subs[path] = subs[path] || []).push(r); q.on('close', () => subs[path] = subs[path].filter((x) => x !== r)); return; }
  r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(Object.keys(db[path]).length ? db[path] : null));
}).listen(+process.argv[2] || 8787);
