/* ARCADIA online play: rooms, invites, live move relay, spectators.
 * Transport 1 (production): Firebase Realtime Database over REST + EventSource streaming (no SDK).
 *   Set ARCADIA_CONFIG.firebaseDb = "https://<project>-default-rtdb.firebaseio.com" (or the region URL).
 * Transport 2 (fallback, no config): same-browser tabs via BroadcastChannel + localStorage (for local testing).
 *
 * Game-facing API (window.ArcadiaNet):
 *   ArcadiaNet.lobby({ game, title, name, char, code?, seats? })  -> Promise<Room|null>   full UI; seats 2-4 (default 2)
 *   ArcadiaNet.takeInvite(gameId)                  -> { code } | null      invite from ?join=CODE&g=<game>
 *   ArcadiaNet.online()                            -> true when a real cross-device backend is configured
 * Room:
 *   room.code, room.seat (0 | 1 | 'spec'), room.seed (uint32 shared by both players), room.players [{name,char}, {name,char}]
 *   room.history  -> messages already in the room before you joined (in order), for replay
 *   room.send(type, data)            room.on(type, fn(data, msg))  ('*' gets everything)
 *   room.close()                     (sends 'leave')
 * Messages are totally ordered (Firebase push ids / local sequence), so both clients apply moves in the same order.
 */
(() => {
  'use strict';
  const CFG = window.ARCADIA_CONFIG || {};
  const DB = (CFG.firebaseDb || '').replace(/\/+$/, '');
  const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const genCode = () => { let s = ''; const r = crypto.getRandomValues(new Uint32Array(5)); for (const x of r) s += ALPH[x % ALPH.length]; return s; };
  const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const myId = (() => { try { let v = sessionStorage.getItem('arcadia.net.id'); if (!v) { v = genCode() + genCode(); sessionStorage.setItem('arcadia.net.id', v); } return v; } catch { return genCode() + genCode(); } })();

  // ───────────────────────── transports ─────────────────────────
  // Each transport: open(code) -> { post(msg) -> Promise, subscribe(fn(list of {k,m})) -> unsub, fetchAll() -> Promise<[{k,m}]> }
  function firebaseTransport(code) {
    const base = `${DB}/arcadia/rooms/${code}/log`;
    return {
      async fetchAll() {
        const r = await fetch(`${base}.json`); if (!r.ok) throw new Error('Network error ' + r.status);
        const o = (await r.json()) || {}; return Object.keys(o).sort().map((k) => ({ k, m: o[k] }));
      },
      async post(m) {
        const r = await fetch(`${base}.json`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...m, at: { '.sv': 'timestamp' } }) });
        if (!r.ok) throw new Error('Send failed ' + r.status);
      },
      subscribe(fn) {
        let es = null, closed = false, retry = 0;
        const open = () => {
          if (closed) return;
          es = new EventSource(`${base}.json`);
          const handle = (ev) => {
            let d; try { d = JSON.parse(ev.data); } catch { return; }
            if (!d) return;
            if (d.path === '/') { const o = d.data || {}; fn(Object.keys(o).sort().map((k) => ({ k, m: o[k] }))); }
            else { const k = d.path.replace(/^\//, '').split('/')[0]; if (d.data && d.path.split('/').length === 2) fn([{ k, m: d.data }]); }
          };
          es.addEventListener('put', handle); es.addEventListener('patch', handle);
          es.onopen = () => { retry = 0; };
          es.onerror = () => { if (closed) return; try { es.close(); } catch { } setTimeout(open, Math.min(8000, 500 * 2 ** retry++)); };
        };
        open();
        return () => { closed = true; try { es && es.close(); } catch { } };
      }
    };
  }
  function localTransport(code) {
    const key = 'arcadia.room.' + code;
    const read = () => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
    const bc = 'BroadcastChannel' in window ? new BroadcastChannel(key) : null;
    return {
      async fetchAll() { return read(); },
      async post(m) {
        const list = read(); const k = String(Date.now()).padStart(14, '0') + '-' + String(list.length).padStart(6, '0');
        list.push({ k, m: { ...m, at: Date.now() } }); localStorage.setItem(key, JSON.stringify(list));
        if (bc) bc.postMessage('x'); window.dispatchEvent(new CustomEvent('arcadia-local-room', { detail: key }));
      },
      subscribe(fn) {
        const tick = () => fn(read());
        const onLocal = (e) => { if (e.detail === key) tick(); };
        const onStore = (e) => { if (e.key === key) tick(); };
        if (bc) bc.onmessage = tick;
        window.addEventListener('arcadia-local-room', onLocal); window.addEventListener('storage', onStore);
        tick();
        return () => { window.removeEventListener('arcadia-local-room', onLocal); window.removeEventListener('storage', onStore); if (bc) bc.onmessage = null; };
      }
    };
  }
  const transport = (code) => (DB ? firebaseTransport(code) : localTransport(code));

  // ───────────────────────── room core ─────────────────────────
  // Seats are decided by the first 'hello' for each seat in log order, so races resolve identically everywhere.
  // Optional seats (2-4) come from the host's hello; rooms without it are classic 2-seat rooms.
  const seatCount = (list) => { const h = list.find(({ m }) => m && m.t === 'hello' && m.seat === 0); return h && h.m.seats >= 2 && h.m.seats <= 4 ? h.m.seats | 0 : 2; };
  const isSeat = (s, n) => Number.isInteger(s) && s >= 0 && s < n;
  function seatsFrom(list) {
    const n = seatCount(list), players = new Array(n).fill(null);
    for (const { m } of list) if (m && m.t === 'hello' && isSeat(m.seat, n) && !players[m.seat]) players[m.seat] = m;
    return players;
  }
  async function connect(code, game, me, want, seatsWanted) {
    const tr = transport(code);
    let list = await tr.fetchAll();
    let players = seatsFrom(list);
    if (want === 'host') {
      if (list.length) throw new Error('Room code already used, try again');
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const hello = { t: 'hello', seat: 0, id: myId, name: me.name, char: me.char, game, seed };
      if (seatsWanted > 2) hello.seats = Math.min(4, seatsWanted | 0);
      await tr.post(hello);
    } else {
      if (!players[0]) throw new Error('No room with that code');
      if (players[0].game !== game) throw new Error(`That code is for ${players[0].game}, not ${game}`);
      const mine = players.findIndex((p) => p && p.id === myId);
      const free = players.findIndex((p) => !p);
      if (mine < 0 && want === 'join' && free > 0) await tr.post({ t: 'hello', seat: free, id: myId, name: me.name, char: me.char });
      else if (mine < 0) await tr.post({ t: 'watch', id: myId, name: me.name });
    }
    list = await tr.fetchAll(); players = seatsFrom(list);
    const seatIdx = players.findIndex((p) => p && p.id === myId);
    const nSeats = players.length;
    const room = {
      code, game, seats: nSeats, seat: seatIdx >= 0 ? seatIdx : 'spec', seed: players[0].seed >>> 0,
      players: players.map((p) => p && { name: p.name, char: p.char }),
      history: [], _seen: new Set(), _h: {}, _unsub: null, closed: false,
      on(t, fn) { (this._h[t] = this._h[t] || []).push(fn); return () => { this._h[t] = this._h[t].filter((f) => f !== fn); }; },
      send(t, data) { if (this.closed) return Promise.resolve(); return tr.post({ t, id: myId, seat: this.seat, data: data === undefined ? null : data }).catch((e) => { toast('Connection problem: ' + e.message); }); },
      close() { if (this.closed) return; this.send('leave'); this.closed = true; if (this._unsub) this._unsub(); },
      _emit(m) { (this._h[m.t] || []).concat(this._h['*'] || []).forEach((f) => { try { f(m.data, m); } catch (e) { console.error(e); } }); }
    };
    for (const it of list) { room._seen.add(it.k); room.history.push(it.m); }
    room._unsub = tr.subscribe((items) => {
      items.sort((a, b) => (a.k < b.k ? -1 : 1));
      for (const { k, m } of items) {
        if (room._seen.has(k) || !m) continue; room._seen.add(k);
        if (m.t === 'hello' && isSeat(m.seat, nSeats) && !room.players[m.seat]) room.players[m.seat] = { name: m.name, char: m.char };
        m.mine = m.id === myId;
        room._emit(m);
      }
    });
    room.history.forEach((m) => { m.mine = m.id === myId; });
    return room;
  }

  // ───────────────────────── UI ─────────────────────────
  function toast(t) { try { if (window.ArcadiaShell && ArcadiaShell.toast) return ArcadiaShell.toast(t); } catch { } console.log(t); }
  function inviteLink(code, game) { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('join', code); u.searchParams.set('g', game); return u.toString(); }
  function qrSVG(text, size) {
    // Decorative-but-scannable fallback is out of scope; we render a stylised code tile instead of a real QR.
    return `<div class="an-code-tile" style="width:${size}px">${esc(text)}</div>`;
  }
  let css = false;
  function injectCSS() {
    if (css) return; css = true;
    const s = document.createElement('style');
    s.textContent = `
.an-wrap{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(5,4,14,.72);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Inter,system-ui,sans-serif;animation:anIn .25s ease}
@keyframes anIn{from{opacity:0}to{opacity:1}}
.an-card{width:min(420px,calc(100vw - 28px));background:linear-gradient(180deg,#1b1530,#110d20);border:1px solid rgba(255,214,140,.22);border-radius:22px;padding:22px 20px 18px;color:#f4ecff;box-shadow:0 30px 80px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06);animation:anUp .3s cubic-bezier(.2,.9,.3,1.2)}
@keyframes anUp{from{transform:translateY(18px) scale(.97);opacity:0}to{transform:none;opacity:1}}
.an-h{font-size:22px;font-weight:800;letter-spacing:-.01em;margin:0 0 4px}
.an-sub{font-size:13.5px;color:#b9adcf;margin:0 0 16px;line-height:1.45}
.an-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:rgba(255,255,255,.05);padding:4px;border-radius:14px;margin-bottom:16px}
.an-tabs button{border:0;border-radius:10px;padding:10px;font-weight:700;font-size:14px;font-family:inherit;color:#cfc4e6;background:transparent;cursor:pointer}
.an-tabs button.on{background:linear-gradient(180deg,#ffd77a,#f0a93b);color:#2a1700;box-shadow:0 4px 14px rgba(240,169,59,.35)}
.an-btn{width:100%;border:0;border-radius:14px;padding:14px;font-weight:800;font-size:15px;font-family:inherit;cursor:pointer;margin-top:10px;transition:transform .12s}
.an-btn:active{transform:scale(.98)}
.an-gold{background:linear-gradient(180deg,#ffd77a,#f0a93b);color:#2a1700;box-shadow:0 8px 22px rgba(240,169,59,.3)}
.an-ghost{background:rgba(255,255,255,.07);color:#e9defd;border:1px solid rgba(255,255,255,.1)}
.an-in{width:100%;box-sizing:border-box;border-radius:14px;border:1px solid rgba(255,214,140,.3);background:rgba(0,0,0,.35);color:#fff;font:800 26px ui-monospace,Menlo,monospace;letter-spacing:.35em;text-align:center;padding:14px 10px;text-transform:uppercase;outline:none}
.an-in:focus{border-color:#ffd77a;box-shadow:0 0 0 3px rgba(255,215,122,.18)}
.an-code-tile{margin:4px auto 10px;padding:16px 0;border-radius:16px;text-align:center;font:900 40px ui-monospace,Menlo,monospace;letter-spacing:.28em;color:#ffe3a3;background:radial-gradient(120% 140% at 50% 0%,rgba(255,215,122,.16),rgba(255,215,122,.03));border:1px dashed rgba(255,215,122,.45);text-shadow:0 0 18px rgba(255,200,90,.35)}
.an-wait{display:flex;align-items:center;gap:10px;justify-content:center;color:#cbbfe4;font-size:14px;margin:8px 0 2px}
.an-dot{width:9px;height:9px;border-radius:50%;background:#7dffb0;box-shadow:0 0 0 0 rgba(125,255,176,.6);animation:anPulse 1.4s infinite}
@keyframes anPulse{0%{box-shadow:0 0 0 0 rgba(125,255,176,.55)}100%{box-shadow:0 0 0 12px rgba(125,255,176,0)}}
.an-row{display:flex;gap:8px}.an-row .an-btn{margin-top:8px}
.an-err{color:#ff9d8a;font-size:13px;min-height:18px;margin-top:8px;text-align:center}
.an-note{font-size:12px;color:#8f84a8;text-align:center;margin-top:12px;line-height:1.4}
.an-vs{display:flex;align-items:center;justify-content:space-around;margin:6px 0 4px}
.an-vs div{text-align:center;font-weight:700;font-size:14px}.an-vs b{display:block;font-size:12px;color:#a99cc4;font-weight:600;margin-top:2px}
.an-vs i{font-style:normal;font:900 18px Georgia,serif;color:#ffd77a}
.an-av{width:58px;height:58px;border-radius:50%;margin:0 auto 6px;overflow:hidden;background:rgba(255,255,255,.06);display:flex;align-items:center;justify-content:center;font-size:30px;border:2px solid rgba(255,215,122,.35)}
.an-av svg{width:100%;height:100%}
.an-banner{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:9998;background:rgba(20,15,36,.92);border:1px solid rgba(255,214,140,.25);color:#f4ecff;border-radius:999px;padding:7px 14px;font:700 12.5px -apple-system,system-ui,sans-serif;display:flex;gap:8px;align-items:center;pointer-events:none}
`;
    document.head.appendChild(s);
  }
  function avatar(ch, emoji) {
    try { if (window.ArcadiaArt && ch != null) return ArcadiaArt.svg(ch, { size: 58 }); } catch { }
    return esc(emoji || '🙂');
  }
  function modal(html) {
    injectCSS();
    const w = document.createElement('div'); w.className = 'an-wrap'; w.innerHTML = `<div class="an-card">${html}</div>`;
    document.body.appendChild(w); return w;
  }

  // Full lobby flow. Resolves with a Room once both seats are filled (or for spectators immediately), null on cancel.
  function lobby(opts) {
    const { game, title = game, name = 'Player', char = null, code: preCode = null } = opts || {};
    const seats = Math.max(2, Math.min(4, (opts && opts.seats) | 0 || 2));
    return new Promise((resolve) => {
      let room = null, done = false, tab = preCode ? 'join' : 'create';
      const w = modal('');
      const card = w.firstChild;
      const finish = (r) => { if (done) return; done = true; w.remove(); resolve(r); };
      const cancel = () => { if (room) room.close(); finish(null); };
      const me = { name, char };
      const ready = (r) => {
        const p = r.players;
        const who = (i) => `<div><div class="an-av">${avatar(p[i] && p[i].char, '🙂')}</div>${esc(p[i] ? p[i].name : '?')}<b>${r.seat === i ? 'You' : i === 0 ? 'Host' : 'Guest'}</b></div>`;
        card.innerHTML = `<div class="an-h">Match found</div><div class="an-vs">
          ${p.map((_, i) => who(i)).join('<i>VS</i>')}</div>
          <div class="an-wait"><span class="an-dot"></span>Starting…</div>`;
        setTimeout(() => finish(r), 900);
      };
      const render = () => {
        if (tab === 'create') {
          card.innerHTML = `<div class="an-h">Play ${esc(title)} online</div>
            <div class="an-sub">Create a room and send the invite. Your friend plays from their own phone or laptop.</div>
            <div class="an-tabs"><button class="on" data-t="create">Create room</button><button data-t="join">Join with code</button></div>
            <div id="an-body"><div class="an-wait"><span class="an-dot"></span>Creating room…</div></div>
            <div class="an-err" id="an-err"></div>
            <button class="an-btn an-ghost" data-x>Cancel</button>
            <div class="an-note">${DB ? 'Live online play' : 'Offline test mode: invites only work between tabs of this browser. Add firebaseDb to config for real online play.'}</div>`;
          create();
        } else {
          card.innerHTML = `<div class="an-h">Join a match</div>
            <div class="an-sub">Enter the 5-character code your friend shared.</div>
            <div class="an-tabs"><button data-t="create">Create room</button><button class="on" data-t="join">Join with code</button></div>
            <input class="an-in" id="an-code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" value="${esc(preCode || '')}">
            <div class="an-row"><button class="an-btn an-gold" data-join>Join as player</button></div>
            <button class="an-btn an-ghost" data-watch>Watch as spectator</button>
            <div class="an-err" id="an-err"></div>
            <button class="an-btn an-ghost" data-x>Cancel</button>`;
          const inp = card.querySelector('#an-code'); setTimeout(() => inp.focus(), 50);
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin('join'); });
          if (preCode && !render._auto) { render._auto = true; setTimeout(() => doJoin('join'), 200); }
        }
        card.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { if (room && tab === 'create') { room.close(); room = null; } tab = b.dataset.t; render(); });
        card.querySelector('[data-x]').onclick = cancel;
        const j = card.querySelector('[data-join]'); if (j) j.onclick = () => doJoin('join');
        const wb = card.querySelector('[data-watch]'); if (wb) wb.onclick = () => doJoin('watch');
      };
      const err = (t) => { const e = card.querySelector('#an-err'); if (e) e.textContent = t; };
      async function create() {
        try {
          let code, tries = 0;
          for (; ;) { code = genCode(); try { room = await connect(code, game, me, 'host', seats); break; } catch (e) { if (++tries > 3) throw e; } }
          if (done || tab !== 'create') { room.close(); return; }
          const link = inviteLink(room.code, game);
          const body = card.querySelector('#an-body');
          body.innerHTML = `${qrSVG(room.code, 300)}
            <div class="an-row"><button class="an-btn an-gold" data-share>${navigator.share ? 'Share invite' : 'Copy invite link'}</button><button class="an-btn an-ghost" data-copy style="max-width:120px">Copy code</button></div>
            <div class="an-wait"><span class="an-dot"></span><span id="an-wt">${room.seats > 2 ? `Waiting for players… 1/${room.seats}` : 'Waiting for your opponent to join…'}</span></div>`;
          body.querySelector('[data-share]').onclick = async () => {
            const text = `Play ${title} with me on ARCADIA. Code ${room.code}`;
            try { if (navigator.share) { await navigator.share({ title: 'ARCADIA', text, url: link }); return; } } catch { return; }
            try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { prompt('Copy this link', link); }
          };
          body.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(room.code); toast('Code copied'); } catch { } };
          const full = () => room.players.every(Boolean);
          const off = room.on('hello', () => {
            if (full()) { off(); ready(room); return; }
            const wt = card.querySelector('#an-wt'); if (wt) wt.textContent = `Waiting for players… ${room.players.filter(Boolean).length}/${room.seats}`;
          });
          if (full()) ready(room);
        } catch (e) { err(e.message || 'Could not create room'); }
      }
      async function doJoin(how) {
        const inp = card.querySelector('#an-code'); const code = cleanCode(inp && inp.value);
        if (code.length < 4) return err('Enter the room code');
        err(''); card.querySelectorAll('button').forEach((b) => b.disabled = true);
        try {
          const r = await connect(code, game, me, how);
          if (r.seat === 'spec') { toast(how === 'join' ? 'Match is full, you are watching' : 'Watching live'); finish(r); return; }
          room = r;
          if (!r.players.every(Boolean)) {
            card.innerHTML = `<div class="an-h">Joined ${esc(r.code)}</div><div class="an-wait"><span class="an-dot"></span><span id="an-wt">Waiting for players… ${r.players.filter(Boolean).length}/${r.seats}</span></div><button class="an-btn an-ghost" data-x>Cancel</button>`;
            card.querySelector('[data-x]').onclick = cancel;
            const off = r.on('hello', () => { if (r.players.every(Boolean)) { off(); ready(r); } else { const wt = card.querySelector('#an-wt'); if (wt) wt.textContent = `Waiting for players… ${r.players.filter(Boolean).length}/${r.seats}`; } });
            return;
          }
          ready(r);
        } catch (e) { card.querySelectorAll('button').forEach((b) => b.disabled = false); err(e.message || 'Could not join'); }
      }
      render();
    });
  }

  // Invite links: ?join=CODE&g=game. The shell launches the game; the game calls takeInvite(id) on create.
  let invite = null;
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('join') && q.get('g')) {
      invite = { code: cleanCode(q.get('join')), game: q.get('g') };
      const u = new URL(location.href); u.searchParams.delete('join'); u.searchParams.delete('g'); history.replaceState(null, '', u.toString());
    }
  } catch { }
  function takeInvite(game) { if (invite && invite.game === game) { const i = invite; invite = null; return i; } return null; }
  function bootInvite() {
    if (!invite) return;
    const tryLaunch = (n) => {
      const S = window.ArcadiaShell;
      if (!S || !S.launch) { if (n < 60) setTimeout(() => tryLaunch(n + 1), 100); return; }
      try { const st = S.state(); if (st && st.ageOk) { st.ageOk.teen = true; } } catch { }
      S.launch(invite.game);
    };
    tryLaunch(0);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(bootInvite, 300)); else setTimeout(bootInvite, 300);

  window.ArcadiaNet = { lobby, takeInvite, peekInvite: (g) => !!(invite && invite.game === g), online: () => !!DB, connect, _myId: myId };
})();
