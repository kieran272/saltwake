// Two-player link. The host simulates and streams snapshots; the guest sends commands.
// Transport: on claude.ai, the artifact's live room. On any other website, a direct
// browser-to-browser link (PeerJS), matched by the game name in the address after #.
// On localhost, BroadcastChannel links tabs of one browser for testing (?net=peer overrides).
const Net = {
  lobby: null, room: null, role: null, me: null, other: null, code: null, frame: 0, last: 0, acc: 0, seen: new Map(), hosts: [], onHosts() { }, onStart() { }, onGone() { }, ready: false, failed: false,
  async init() {
    let r = null;
    try { if (window.claude && claude.use) r = await claude.use('room'); else if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/net=peer/.test(location.search)) r = localRoom(); else { r = await peerRoom(gameName()); this.web = true; } } catch (e) { r = null; }
    if (!r) { this.failed = true; this.onHosts([]); return; }
    this.lobby = r; this.ready = true;
    const dead = () => { this.failed = true; this.onHosts([]); };
    r.onPeers(c => {
      const me = c.peers.find(p => p.sameTab); if (me) this.me = me.peer;
      this.hosts = c.peers.filter(p => !p.sameTab && p.presence && typeof p.presence.code === 'string' && /^[a-z0-9]{6}$/.test(p.presence.code)).map(p => ({ peer: p.peer, code: p.presence.code })); this.onHosts(this.hosts);
    }, dead);
  },
  async enter(code) {
    const R = this.room = await this.lobby.join('m-' + code); this.code = code; this.last = performance.now();
    R.on('sw', m => { if (m.sameTab || !m.data) return; this.recv(m.peer, m.data); });
    R.onPeers(c => { if (this.other && c.left.some(p => p.peer === this.other)) this.leftAt = performance.now(); if (this.other && c.peers.some(p => p.peer === this.other)) this.leftAt = 0; });
  },
  async host() {
    this.role = 'host'; this.other = null; const a = 'abcdefghjkmnpqrstuvwxyz23456789', code = Array.from({ length: 6 }, () => a[Math.random() * a.length | 0]).join('');
    await this.enter(code); await this.lobby.presence({ code });
  },
  async join(h) { this.role = 'guest'; this.other = h.peer; await this.enter(h.code); this.hello = setInterval(() => this.send({ t: 'hi' }), 700); this.send({ t: 'hi' }); },
  send(d) { if (this.room) this.room.emit('sw', d).catch(() => { }); },
  async leave() { clearInterval(this.hello); const r = this.room; this.room = null; this.role = null; this.other = null; this.leftAt = 0; this.frame = 0; this.seen.clear(); try { this.lobby && await this.lobby.presence({ code: null }); r && await r.leave(); } catch (e) { } },
  recv(peer, d) {
    if (this.role === 'host') {
      if (d.t === 'hi' && (!this.other || this.other === peer)) { if (!this.other) { this.other = peer; this.cfg = this.makeCfg(); this.lobby.presence({ code: null }).catch(() => { }); this.onStart('host', this.cfg); } this.send({ t: 'go', cfg: this.cfg, to: peer }); }
      else if (peer === this.other) { this.last = performance.now(); this.leftAt = 0; if (d.t === 'c') exec(1, d.c); }
    } else if (this.role === 'guest' && peer === this.other) {
      this.last = performance.now(); this.leftAt = 0;
      if (d.t === 'go' && d.to === this.me && this.hello) { const cfg = cleanCfg(d.cfg); if (!cfg) return; clearInterval(this.hello); this.hello = null; this.onStart('guest', cfg); }
      else if (d.t === 'f' && G.on) applyFrame(d); else if (d.t === 'e' && G.on) applyEvents(d.e);
    }
  },
  tick(dt) {   // called every frame while a match runs
    if (!this.role || !G.on || !this.other) return;
    // Both sides send at least once a second, so five quiet seconds means the link is gone.
    if (!this.leftAt && performance.now() - this.last > 5000) this.leftAt = performance.now(); if (this.leftAt && performance.now() - this.leftAt > 8000) { this.leftAt = 0; this.onGone(); return; }
    this.acc += dt; if (this.role === 'host') { if (this.acc > (this.web ? .07 : .125) * Math.max(1, E.length / (this.web ? 240 : 330))) { this.acc = 0; sendFrame(); } } else if (this.acc > 1) { this.acc = 0; this.send({ t: 'ping' }); }
  },
};
// A match description that arrived over the link is checked before use.
function cleanCfg(c) {
  if (!c || !MAPS[c.map] || !Array.isArray(c.pl) || c.pl.length < 2 || c.pl.length > MAPS[c.map].pos) return null; const pl = c.pl.map(p => ({ a: clamp(p && p.a | 0, 1, 8), d: clamp(p && p.d | 0, -1, LEVELS.length - 1) }));
  return pl[0].d < 0 && pl[1].d < 0 && (c.sb || new Set(pl.map(p => p.a)).size > 1) ? { map: c.map | 0, rot: clamp(c.rot | 0, 0, 7), pl, sb: c.sb ? 1 : 0 } : null;
}
const cmd = c => { if (G.auth) exec(G.ME, c); else Net.send({ t: 'c', c }); };

const REC = 13, PER = 120;
function sendFrame() {
  const f = ++Net.frame, n = Math.max(1, Math.ceil(E.length / PER)), T = teams[1];
  const st = [Math.round(T.cr), T.pow, T.use, +T.lance.toFixed(3), +G.t.toFixed(2), T.kills, T.lost, T.built, Math.round(T.mined), teams.reduce((n, t, i) => n | (t.out ? 1 << i : 0), 0)], q = E.filter(e => e.team === 1 && (e.q.length || e.rally)).map(e => [e.id, +e.qt.toFixed(2), e.rally ? [Math.round(e.rally.x), Math.round(e.rally.z)] : 0, ...e.q.map(k => DEF[k].i)]);
  // Events go first, so the guest sees an explosion before the unit leaves the snapshot.
  const ev = G.ev.splice(0, 90); let k = 0; for (const c of G.saltEv) { if (k++ > 40) break; ev.push([6, c, Math.round(World.salt[c])]); G.saltEv.delete(c); }
  // Resend a few salt cells in rotation, so a dropped message heals itself.
  const all = [...R3.slot.keys()]; for (let j = 0; j < 8; j++) { const c = all[(f * 8 + j) % all.length]; ev.push([6, c, Math.round(World.salt[c])]); }
  for (let j = 0; j < ev.length; j += 60) Net.send({ t: 'e', e: ev.slice(j, j + 60) });
  for (let i = 0; i < n; i++) {
    const L = E.slice(i * PER, (i + 1) * PER), b = new DataView(new ArrayBuffer(L.length * REC));
    L.forEach((e, j) => { const o = j * REC, ang = a => Math.round(((a % 6.28319 + 6.28319) % 6.28319) / 6.28319 * 255); b.setUint16(o, e.id); b.setUint8(o + 2, e.def.i); b.setUint8(o + 3, (e.gnd ? 1 : 0) | (e.hid ? 128 : 0) | (e.mv ? 2 : 0) | (e.mine ? 4 : 0) | (e.fix ? 8 : 0) | (e.rank << 4) | (e.load > 10 ? 64 : 0)); b.setUint16(o + 4, e.x * 360); b.setUint16(o + 6, e.z * 360); b.setUint8(o + 8, ang(e.rot)); b.setUint8(o + 9, ang(e.tur)); b.setUint8(o + 10, Math.max(1, Math.round(e.hp / e.max * 255))); b.setUint8(o + 11, Math.round((e.bld ? e.prog : e.load / 700) * 255)); b.setUint8(o + 12, e.team); });
    let s = ''; const u = new Uint8Array(b.buffer); for (let k = 0; k < u.length; k++) s += String.fromCharCode(u[k]); Net.send({ t: 'f', f, i, n, b: btoa(s), ...(i ? {} : { st, q }) });
  }
}
function applyFrame(d) {
  if (d.f < Net.frame - 2 || typeof d.b !== 'string') return; Net.frame = Math.max(Net.frame, d.f); const raw = atob(d.b), b = new DataView(Uint8Array.from(raw, c => c.charCodeAt(0)).buffer), now = performance.now();
  for (let o = 0; o + REC <= b.byteLength; o += REC) {
    const id = b.getUint16(o), type = TYPES[b.getUint8(o + 2)], fl = b.getUint8(o + 3), x = b.getUint16(o + 4) / 360, z = b.getUint16(o + 6) / 360; if (!type || !teams[b.getUint8(o + 12)] || Net.gone && Net.gone.has(id)) continue; let e = byId.get(id);
    const rot = b.getUint8(o + 8) / 255 * 6.28319, tur = b.getUint8(o + 9) / 255 * 6.28319; if (!e) { e = spawn(type, b.getUint8(o + 12), x, z, { id, rot }); e.n = null; }
    Object.assign(e, { gnd: !!(fl & 1), hid: !!(fl & 128), mv: !!(fl & 2), mine: !!(fl & 4), fix: !!(fl & 8), rank: fl >> 4 & 3, frame: d.f }); const hp = b.getUint8(o + 10) / 255 * e.max; if (hp < e.hp - .6 * e.max / 255) e.hit = G.t; e.hp = hp; const x8 = b.getUint8(o + 11) / 255; if (e.bld) e.prog = x8; else e.load = x8 * 700;
    e.n = { x0: e.x, z0: e.z, r0: e.rot, u0: e.tur, x, z, r: rot, u: tur, t: now, d: clamp(e.n ? lerp(e.n.d, now - e.n.t, .2) : 130, 60, 400) };
  }
  if (d.st) { const T = teams[1], s = d.st; [T.cr, T.pow, T.use, T.lance, G.t, T.kills, T.lost, T.built, T.mined] = s; teams.forEach((t, i) => t.out = !!(s[9] >> i & 1)); T.low = T.use > T.pow; for (const e of E) if (e.team === 1 && e.bld) { e.q = []; e.qt = 0; } for (const [id, qt, r, ...k] of d.q || []) { const e = byId.get(id); if (e) { e.q = k.map(i => TYPES[i]).filter(Boolean); e.qt = qt; e.rally = r ? { x: r[0], z: r[1] } : null; } } }
  const got = Net.seen.get(d.f) || new Set(); got.add(d.i); Net.seen.set(d.f, got); if (got.size >= d.n) { for (const e of [...E]) if (e.frame < d.f) removeEnt(e); for (const k of Net.seen.keys()) if (k <= d.f) Net.seen.delete(k); }
}
function applyEvents(L) {
  if (!Array.isArray(L)) return;
  for (const v of L) {
    if (v[0] === 0) { const a = byId.get(v[1]), t = byId.get(v[2]); if (a && t && a.def.wep) shoot(a, t, WEP[a.def.wep]); }
    else if (v[0] === 1 || v[0] === 4) { const e = byId.get(v[1]); (Net.gone ||= new Set()).add(v[1]); if (e) { v[0] === 1 ? deathFx(e) : fx.puff(e.x, e.y + .5, e.z, 2, 14, [.8, .7, .65], .6); removeEnt(e); } }
    else if (v[0] === 7) { const e = byId.get(v[1]); (Net.gone ||= new Set()).add(v[1]); if (e) removeEnt(e); }
    else if (v[0] === 2 && teams[v[1]]) startLance(v[1], +v[2], +v[3]); else if (v[0] === 3) hooks.say(String(v[1]).slice(0, 80), +v[2], +v[3], v[4]);
    else if (v[0] === 5) finish(v[1] | 0); else if (v[0] === 6 && R3.slot.has(v[1])) { if (Math.abs(World.salt[v[1]] - v[2]) > 8) { World.salt[v[1]] = +v[2]; drawSalt(v[1]); } }
  }
}
// The guest glides units between the last two snapshots.
function guestStep() { const now = performance.now(); for (const e of E) { const n = e.n; if (!n) continue; const k = Math.min(1.25, (now - n.t) / (n.d * 1.15)), c = Math.min(1, k); e.x = lerp(n.x0, n.x, e.mv ? k : c); e.z = lerp(n.z0, n.z, e.mv ? k : c); e.rot = n.r0 + angDiff(n.r0, n.r) * c; e.tur = n.u0 + angDiff(n.u0, n.u) * c; } }

// The game name lives in the address, so one saved link always leads to the same table.
function gameName() {
  const ok = s => /^[a-z0-9-]{4,40}$/.test(s); let n = location.hash.slice(1).toLowerCase(); if (!ok(n)) n = store.get('table', '');
  if (!ok(n)) { const a = 'abcdefghjkmnpqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(10)); n = 'game-' + [...b].map(v => a[v % a.length]).join(''); }
  store.set('table', n); if (location.hash.slice(1) !== n) history.replaceState(null, '', '#' + n); return n;
}
async function peerRoom(table) {
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const HUB = 'saltwake-v3-' + table, id = Math.random().toString(36).slice(2, 12), rooms = new Map(); let hub = null, cli = null, conn = null, live = [], trying = false;
  const ship = m => live.forEach(c => { if (c.open) c.send(m); });
  const room = name => {
    if (rooms.has(name)) return rooms.get(name); const P = new Map(), on = {}, ps = []; let mine = {}; const me = () => ({ peer: id, sameTab: true, isMe: true, presence: mine });
    const tell = (joined = [], left = []) => ps.forEach(f => f({ peers: [me(), ...P.values()], joined, left, updated: [] })), hi = () => ship({ r: name, k: 'p', id, p: mine });
    const R = {
      hi, drop() { const left = [...P.values()]; P.clear(); if (left.length) tell([], left); },
      recv(m) { if (m.k === 'p') { const fresh = !P.has(m.id), p = { peer: m.id, sameTab: false, isMe: false, presence: m.p || {} }; P.set(m.id, p); if (fresh) hi(); tell(fresh ? [p] : []); } else if (m.k === 'x') { const p = P.get(m.id); P.delete(m.id); if (p) tell([], [p]); } else if (m.k === 'e') (on[m.t] || []).forEach(f => f({ peer: m.id, sameTab: false, isMe: false, topic: m.t, data: m.d })); },
      emit: async (t, d) => ship({ r: name, k: 'e', id, t, d }), on: (t, f) => { (on[t] ||= []).push(f); }, onPeers: f => { ps.push(f); setTimeout(() => tell([me()]), 0); },
      presence: async p => { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; if (name === 'lobby' && mine.code && !hub) await open(); hi(); tell(); },
      leave: async () => { ship({ r: name, k: 'x', id }); rooms.delete(name); setTimeout(() => { if (hub) { hub.destroy(); hub = null; live = []; } if (conn) { conn.close(); conn = null; live = []; } rooms.forEach(q => q.drop()); }, 300); },
      join: async n => { const q = room(n); setTimeout(q.hi, 0); return q; },
    }; rooms.set(name, R); return R;
  };
  const wire = c => {
    c.on('open', () => { live.push(c); rooms.forEach(q => q.hi()); }); c.on('data', m => { if (m && typeof m.r === 'string' && rooms.has(m.r)) rooms.get(m.r).recv(m); });
    const gone = () => { if (!live.includes(c) && c !== conn) return; live = live.filter(x => x !== c); if (c === conn) conn = null; if (!live.length) rooms.forEach(q => q.drop()); }; c.on('close', gone); c.on('error', gone);
    c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') gone(); });
  };
  // The player who opens a match claims the table's address.
  const open = () => new Promise((ok, no) => {
    const p = new Peer(HUB, { debug: 0 }); const t = setTimeout(() => { p.destroy(); no(new Error('timeout')); }, 12000); p.on('open', () => { clearTimeout(t); hub = p; ok(); });
    p.on('connection', c => { if (live.length > 2) c.close(); else wire(c); }); p.on('disconnected', () => { if (hub === p && !p.destroyed) setTimeout(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }, 2000); }); p.on('error', e => { if (hub !== p) { clearTimeout(t); p.destroy(); no(e); } });
  });
  // Everyone else keeps looking for it while on the title screen.
  const look = () => {
    if (hub || conn || trying || Net.role || document.hidden) return; trying = true; setTimeout(() => trying = false, 9000);
    const dial = () => { trying = true; conn = cli.connect(HUB, { reliable: true, serialization: 'json' }); const c = conn; wire(c); c.on('open', () => trying = false); setTimeout(() => { if (conn === c && !c.open) { c.close(); conn = null; } }, 8500); };
    if (cli && !cli.destroyed && !cli.disconnected) return dial(); if (cli) cli.destroy();
    cli = new Peer({ debug: 0 }); cli.on('open', dial); cli.on('error', e => { if (e.type === 'peer-unavailable') { conn = null; trying = false; } });
  };
  look(); setInterval(look, 3000); addEventListener('pagehide', () => { ship({ r: 'lobby', k: 'x', id }); rooms.forEach((q, n) => ship({ r: n, k: 'x', id })); hub && hub.destroy(); cli && cli.destroy(); });
  return room('lobby');
}

function localRoom() {
  const id = Math.random().toString(36).slice(2, 12);
  const mk = name => {
    const bc = new BroadcastChannel('saltwake-' + name), P = new Map(), on = {}, ps = []; let mine = {}; const me = () => ({ peer: id, sameTab: true, isMe: true, presence: mine });
    const tell = (joined = [], left = []) => ps.forEach(f => f({ peers: [me(), ...P.values()], joined, left, updated: [] }));
    const hi = () => bc.postMessage({ k: 'p', id, p: mine }); const iv = setInterval(hi, 1000), bye = () => bc.postMessage({ k: 'x', id }); addEventListener('pagehide', bye);
    bc.onmessage = ({ data: m }) => { if (m.k === 'p') { const fresh = !P.has(m.id), p = { peer: m.id, sameTab: false, isMe: true, presence: m.p }; P.set(m.id, p); if (fresh) hi(); tell(fresh ? [p] : []); } else if (m.k === 'x') { const p = P.get(m.id); P.delete(m.id); if (p) tell([], [p]); } else if (m.k === 'e') (on[m.t] || []).forEach(f => f({ peer: m.id, sameTab: false, isMe: true, topic: m.t, data: m.d })); };
    hi(); return { emit: async (t, d) => { const s = JSON.stringify(d); if (s.length > 4096) { console.error('message too big', s.length); return; } bc.postMessage({ k: 'e', id, t, d: JSON.parse(s) }); }, on: (t, f) => { (on[t] ||= []).push(f); }, presence: async p => { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; hi(); tell(); }, onPeers: f => { ps.push(f); setTimeout(() => tell([me()]), 0); }, leave: async () => { bye(); clearInterval(iv); bc.close(); }, join: async n => mk(n) };
  };
  return mk('lobby');
}
