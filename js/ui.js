// Interface, input, sound and the main loop.
const $ = s => document.querySelector(s), REDUCE = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get(k, d) { try { return localStorage.getItem('saltwake-' + k) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('saltwake-' + k, v); } catch (e) { } } };
const UI = { sel: new Set(), mode: null, tab: 'base', drag: null, mx: 0, my: 0, inside: false, keys: new Set(), groups: {}, alert: null, paused: false, speed: 1, menu: true, thumbs: {}, flash: null, tip: null };
const view = $('#view'), over = $('#over'), octx = over.getContext('2d'), mapC = $('#map'), mctx = mapC.getContext('2d');

// ---- Sound: everything is synthesised ----
const Snd = {
  on: store.get('mute', '0') !== '1', last: {},
  start() {
    if (this.c) { this.c.resume(); return; }
    try {
      const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), comp = c.createDynamicsCompressor();
      this.out = c.createGain(); this.out.gain.value = this.on ? .55 : 0; comp.connect(this.out); this.out.connect(c.destination); this.bus = comp;
      const b = this.nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.drone();
    } catch (e) { this.c = null; }
  },
  set(v) { this.on = v; store.set('mute', v ? '0' : '1'); if (this.c) this.out.gain.setTargetAtTime(v ? .55 : 0, this.c.currentTime, .05); $('#mute').textContent = v ? 'Sound on' : 'Sound off'; $('#mute').setAttribute('aria-pressed', !v); },
  noise(v, d, f0, f1, type = 'lowpass', q = 1, at = 0) {
    const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d);
    s.connect(f).connect(g).connect(this.bus); s.start(t, Math.random()); s.stop(t + d);
  },
  tone(v, d, f0, f1, type = 'sine', at = 0) {
    const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    g.gain.setValueAtTime(.0008, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(this.bus); o.start(t); o.stop(t + d);
  },
  // Slow generative bed: random notes from one open chord.
  drone() {
    const notes = [73.4, 110, 146.8, 164.8, 220, 246.9, 329.6];
    setInterval(() => {
      if (!this.on || document.hidden) return; const f = notes[Math.random() * notes.length | 0], c = this.c, t = c.currentTime, o = c.createOscillator(), o2 = c.createOscillator(), l = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 1.004; l.type = 'lowpass'; l.frequency.setValueAtTime(180, t); l.frequency.linearRampToValueAtTime(620, t + 3); l.frequency.linearRampToValueAtTime(150, t + 7);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.045, t + 2.5); g.gain.linearRampToValueAtTime(0, t + 7); o.connect(l); o2.connect(l); l.connect(g).connect(this.bus); o.start(t); o2.start(t); o.stop(t + 7); o2.stop(t + 7);
    }, 2300);
  },
  play(n, x, z) {
    if (!this.c || !this.on || this.c.state !== 'running') return; const now = performance.now(); if (now - (this.last[n] || 0) < 55) return; this.last[n] = now; let v = 1;
    if (x !== undefined) { const d = hyp(x - cam.x, z - cam.z); v = clamp(1.15 - d / 42, 0, 1) * clamp(34 / cam.dist, .5, 1.2); if (v < .05) return; }
    const B = (a, ...r) => this.noise(a * v, ...r), T = (a, ...r) => this.tone(a * v, ...r);
    const S = {
      rifle() { B(.16, .09, 3200, 700); }, twin() { B(.14, .07, 4200, 900, 'bandpass'); }, spear() { B(.22, .3, 700, 2400, 'bandpass', 2); T(.1, .15, 300, 90); },
      rocket() { B(.22, .35, 600, 2600, 'bandpass', 1.5); }, missile() { B(.26, .5, 500, 3200, 'bandpass', 1.2); T(.1, .2, 240, 70); }, salvo() { B(.24, .4, 500, 2800, 'bandpass', 1.2); }, bomb() { T(.12, .7, 1300, 380); }, dartbomb() { T(.1, .6, 1400, 460); }, torpedo() { B(.2, .6, 300, 900, 'bandpass', 2); }, titan() { B(.55, .5, 1600, 60); T(.45, .3, 115, 30); }, hail() { B(.18, .22, 900, 3000, 'bandpass', 2); }, rail() { B(.5, .45, 1800, 70); T(.4, .25, 130, 34); },
      needle() { B(.42, .35, 2200, 90); T(.3, .2, 150, 40); }, mortar() { T(.5, .3, 150, 38); B(.24, .25, 900, 120); }, hit() { B(.26, .25, 1400, 120); }, pop() { B(.2, .18, 1800, 260); },
      boom() { B(.6, .8, 1300, 60); T(.5, .5, 110, 28); }, collapse() { B(.9, 1.9, 900, 45); T(.6, 1.1, 80, 24); B(.4, 1.2, 2600, 200, 'bandpass', 1, .2); },
      charge() { B(.8, 1.4, 500, 40); T(.6, .8, 70, 24); B(.12, 2.4, 2600, 500, 'bandpass', 4, .8); }, 
      click() { T(.08, .06, 900, 600, 'square'); }, order() { T(.08, .07, 520, 780, 'triangle'); T(.08, .08, 780, 1040, 'triangle', .07); }, sel() { T(.08, .09, 440, 660, 'triangle'); },
      place() { B(.35, .35, 500, 90); T(.25, .25, 130, 55); }, good() { T(.14, .25, 523, 523, 'triangle'); T(.14, .35, 784, 784, 'triangle', .12); }, bad() { T(.14, .16, 392, 370, 'square'); T(.14, .24, 294, 277, 'square', .18); }, info() { T(.07, .12, 660, 660, 'triangle'); },
    }; if (S[n]) S[n]();
  },
};
hooks.sound = (n, x, z) => { if (!UI.menu) Snd.play(n, x, z); };
hooks.say = (msg, x, z, kind) => {
  if (UI.menu) return; kind = ['good', 'bad'].includes(kind) ? kind : 'info'; if (x) UI.alert = { x, z }; Snd.play(kind);
  const f = $('#feed'), b = document.createElement('button'); b.className = kind; b.textContent = msg; if (x) b.onclick = () => { cam.tx = x; cam.tz = z; };
  f.append(b); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => b.remove(), 6500);
};
hooks.selectGone = e => { UI.sel.delete(e); if (UI.hover === e) UI.hover = null; };
hooks.end = win => {
  if (UI.menu) return; FOW.on.value = 0; UI.mode = null; const me = win === teams[G.ME].ally, T = teams[G.ME];
  $('#pTitle').textContent = win < 0 ? 'Match over' : me ? 'Victory' : 'Defeat';
  $('#pText').textContent = `${win < 0 ? '' : me ? 'Every enemy base is destroyed. ' : 'Your side lost its bases. '}Match time ${Math.floor(G.t / 60)} min ${Math.floor(G.t % 60)} s. Destroyed ${T.kills}, lost ${T.lost}, units built ${T.built}, salt mined ${Math.round(T.mined)}.`;
  $('#resume').hidden = true; $('#quit').textContent = 'Back to title'; $('#pause').hidden = false; Snd.play(me ? 'good' : 'bad');
};

// ---- Build menu ----
const TABS = [['base', 'Base', ['turbine', 'saltworks', 'muster', 'drydock', 'beacon', 'roost', 'airfield', 'uplink', 'lab']], ['def', 'Defence', ['sentry', 'hailbox', 'sunlance']], ['inf', 'Infantry', ['wader', 'piercer']], ['veh', 'Vehicles', ['rake', 'skimmer', 'bulwark', 'mender', 'strider', 'salvo', 'mammoth']], ['air', 'Air', ['kestrel', 'falcon', 'bomber']], ['sea', 'Navy', ['slip', 'wharf', 'cutter', 'warden', 'thunder', 'lighter', 'sub', 'carrier']]];
function setTab(id) {
  UI.tab = id; $('#tabs').innerHTML = TABS.filter(t => t[0] !== 'sea' || World.sea).map(([k, n]) => `<button data-k="${k}" aria-selected="${k === id}">${n}</button>`).join('');
  $('#cards').innerHTML = TABS.find(t => t[0] === id)[2].map(k => `<button class="card" data-k="${k}" title="${DEF[k].tip}"><img alt="" src="${UI.thumbs[k] || ''}"><span>${DEF[k].n}<b></b></span><em hidden></em><u></u></button>`).join(''); refresh();
}
$('#tabs').onclick = e => { const k = e.target.dataset.k; if (k) { Snd.play('click'); setTab(k); } };
$('#cards').onclick = e => {
  const c = e.target.closest('.card'); if (!c) return; const d = DEF[c.dataset.k], T = teams[G.ME]; Snd.play('click');
  if (!reqOk(G.ME, d)) return flashHint('Needs ' + needs(d)); if (T.cr < d.cost) return flashHint(`${d.n} costs ${d.cost} salt`);
  if (d.bld) UI.mode = UI.mode && UI.mode.k === d.id ? null : { t: 'place', k: d.id }; else for (let i = 0; i < (e.shiftKey ? 5 : 1); i++) cmd({ t: 'train', k: d.id }); refresh();
};
$('#cards').oncontextmenu = e => { e.preventDefault(); const c = e.target.closest('.card'); if (c && !DEF[c.dataset.k].bld) cmd({ t: 'untrain', k: c.dataset.k }); };
$('#cards').onmouseover = e => { const c = e.target.closest('.card'); UI.tip = c ? DEF[c.dataset.k].tip : null; };
$('#cards').onmouseleave = () => UI.tip = null;
const needs = d => [...(d.req || []), ...(d.from && !hasMaker(G.ME, d) ? [d.from] : [])].filter(k => !hasB(G.ME, k)).map(k => DEF[k].n).join(' and ');
let hintT = 0;
const note = (s, ms = 1200) => { UI.flash = s; clearTimeout(hintT); hintT = setTimeout(() => UI.flash = null, ms); };
const flashHint = s => { note(s, 2200); Snd.play('bad'); };
const txt = (el, s) => { if (el.textContent !== s) el.textContent = s; };
let selKey = '';
const ids = () => [...UI.sel].filter(e => e.team === G.ME).map(e => e.id);
function refresh() {
  if (!teams.length || UI.menu) return; const T = teams[G.ME], mine = E.filter(e => e.team === G.ME);
  txt($('#salt b'), T.cr > 9e5 ? 'No limit' : String(Math.floor(T.cr))); $('#power').classList.toggle('low', T.low); $('#power i').style.width = clamp(T.use / Math.max(T.pow, 1) * 100, 0, 100) + '%'; txt($('#power b'), `${T.use} / ${T.pow}`);
  txt($('#clock'), `${Math.floor(G.t / 60)}:${String(Math.floor(G.t % 60)).padStart(2, '0')}`);
  const L = $('#lance'); L.hidden = !mine.some(e => e.type === 'sunlance' && e.prog >= 1); L.disabled = T.lance < 1; txt(L.querySelector('b'), T.lance >= 1 ? 'ready' : Math.ceil((1 - T.lance) * LANCE_TIME) + ' s'); L.classList.toggle('on', !!UI.mode && UI.mode.t === 'lance');
  for (const c of $('#cards').children) {
    const d = DEF[c.dataset.k], ok = reqOk(G.ME, d); c.classList.toggle('lock', !ok); c.classList.toggle('poor', T.cr < d.cost); c.classList.toggle('on', !!UI.mode && UI.mode.k === d.id); txt(c.querySelector('b'), ok ? d.cost + ' salt' : 'Needs ' + needs(d));
    let n = 0, p = 0;
    if (d.bld) { for (const e of mine) if (e.type === d.id && e.prog < 1) { n++; p = Math.max(p, e.prog); } }
    else for (const b of mine) { n += b.q.filter(k => k === d.id).length; if (b.q[0] === d.id) p = Math.max(p, b.qt); }
    const em = c.querySelector('em'); em.hidden = !n; txt(em, String(n)); c.querySelector('u').style.width = p * 100 + '%';
  }
  const S = [...UI.sel], box = $('#sel'), own = S.filter(e => e.team === G.ME); let key = S.map(e => e.id + (e.fix ? 'f' : '')).join();
  if (S.length === 1) key += '|' + Math.round(S[0].hp) + '|' + S[0].rank + '|' + Math.round(S[0].load / 20);
  if (key !== selKey) {
    selKey = key;
    if (!S.length) box.innerHTML = '<p>Click or drag to select units. Then left click to move, or click an enemy to attack.</p>';
    else if (S.length === 1) { const e = S[0], d = e.def; box.innerHTML = `<h3>${e.rank ? ['', 'Veteran ', 'Elite '][e.rank] : ''}${d.n}</h3><div class="bar"><i style="width:${e.hp / e.max * 100}%"></i></div><p>${Math.ceil(e.hp)} of ${e.max} hull. ${d.load ? `Carrying ${Math.round(e.load)} salt. ` : d.hold ? `${Math.round(e.load / 80)} of ${d.hold} places full. ` : d.jet ? `${Math.floor(e.load / 700 * d.ammo + .01)} of ${d.ammo} ${e.type === 'bomber' ? 'bombs' : 'missiles'} left. ` : ''}${d.tip}</p>`; }
    else { const m = {}; S.forEach(e => m[e.def.n] = (m[e.def.n] || 0) + 1); box.innerHTML = `<h3>${S.length} selected</h3><ul>${Object.entries(m).map(([k, v]) => `<li>${v} ${k}</li>`).join('')}</ul>`; }
    if (own.length) {
      const r = document.createElement('div'); r.className = 'row'; const add = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onpointerdown = f; b.onkeydown = e => { if (e.key === 'Enter') f(); }; r.append(b); };
      if (own[0].bld) { if (PRODUCERS.includes(own[0].type)) add('Set waypoint', () => UI.mode = { t: 'rally' }); add(own[0].fix ? 'Stop repair' : 'Repair', () => cmd({ t: 'fix', ids: ids() })); add('Sell', () => cmd({ t: 'sell', ids: ids() })); }
      else { if (own.some(e => e.def.wep)) add('Attack-move', () => UI.mode = { t: 'amove' }); add(own.every(e => e.def.jet) ? 'Return to base' : 'Stop', () => cmd({ t: 'stop', ids: ids() })); if (own.some(e => e.def.hold)) add('Unload', () => cmd({ t: 'unload', ids: ids() })); } box.append(r);
    }
  }
  const M = UI.mode; txt($('#hint'), UI.flash || (M ? { place: `Click to place the ${M.k ? DEF[M.k].n : ''}. Right click cancels.`, amove: 'Click where to attack-move.', rally: 'Click where new units should go. Right click cancels.', lance: 'Click where to shell. Right click cancels.' }[M.t] : UI.tip || (Net.leftAt ? 'The other computer lost its connection. Waiting.' : '')));
}
$('#lance').onclick = () => { UI.mode = UI.mode && UI.mode.t === 'lance' ? null : { t: 'lance' }; };

// ---- Picking and orders ----
function pick(x, y) {
  let best = null, bs = 1e9;
  for (const e of E) {
    if (!seenBy(e) || (e.def.deck && (e.gnd || e.team === G.ME))) continue; const s = toScreen(e.x, e.y + e.def.h * .4, e.z); if (!s.in) continue;
    const px = R3.h / (cam.dist * .62) * Math.max(e.bld ? e.rad * .95 : e.rad * 1.25, .5), d = hyp(s.x - x, s.y - y), k = d / px + (e.bld ? 1 : 0); if (d < px && k < bs) { bs = k; best = e; }
  }
  if (best && !best.bld) return best; const g = toGround(x, y);
  for (const e of E) if (e.bld && seenBy(e) && Math.abs(g.x - e.x) <= e.def.w / 2 && Math.abs(g.z - e.z) <= e.def.d / 2) return e; return best;
}
const PRODUCERS = ['muster', 'drydock', 'roost', 'slip', 'airfield', 'wharf', 'hub'];
const isFoe = e => foe(e.team, G.ME), canBoard = e => e && e.team === G.ME && e.def.hold && [...UI.sel].some(u => u.team === G.ME && !u.bld && !u.def.sea && !u.def.fly);
const canDock = e => e && e.team === G.ME && [...UI.sel].some(u => u.team === G.ME && (e.type === 'saltworks' ? u.def.load : e.type === 'airfield' && u.def.jet));
const canAttack = t => [...UI.sel].some(u => u.team === G.ME && !u.bld && u.def.wep && canHit(WEP[u.def.wep], t));
function order(x, y, at) {
  const own = ids(); if (!own.length) return false; const t = at ? null : pick(x, y), g = at || toGround(x, y), S = [...UI.sel];
  if (S[0].bld) { if (!PRODUCERS.includes(S[0].type)) return false; cmd({ t: 'rally', ids: own, x: g.x, z: g.z }); UI.mark = { ...g, t: .6, c: '#8ef0a8' }; }
  else if (t && isFoe(t)) { cmd({ t: 'attack', ids: own, id: t.id }); UI.mark = { x: t.x, z: t.z, t: .6, c: '#ff5a4e' }; }
  else if (canBoard(t)) { cmd({ t: 'board', ids: own, id: t.id }); UI.mark = { x: t.x, z: t.z, t: .6, c: '#8ec8f0' }; }
  else if (canDock(t)) cmd({ t: 'dock', ids: own, id: t.id });
  else { cmd({ t: 'move', ids: own, x: g.x, z: g.z }); UI.mark = { ...g, t: .6, c: '#8ef0a8' }; }
  Snd.play('order'); return true;
}
function clickAt(x, y, o = {}) {
  const M = UI.mode, g = toGround(x, y);
  if (M) {
    if (M.t === 'place') { const d = DEF[M.k], p = snap(d, g.x, g.z); if (!canPlace(G.ME, d, p.x, p.z)) return flashHint(d.water ? 'Place it on open water near your base' : 'Place it on flat, open ground near your base'); cmd({ t: 'build', k: M.k, x: p.x, z: p.z }); Snd.play('place'); if (!o.shift) UI.mode = null; }
    else { if (M.t === 'amove') { cmd({ t: 'amove', ids: ids(), x: g.x, z: g.z }); UI.mark = { ...g, t: .6, c: '#ffb04a' }; Snd.play('order'); } else if (M.t === 'rally') { cmd({ t: 'rally', ids: ids(), x: g.x, z: g.z }); UI.mark = { ...g, t: .6, c: '#8ef0a8' }; Snd.play('order'); } else cmd({ t: 'lance', x: g.x, z: g.z }); UI.mode = null; } return;
  }
  const e = pick(x, y), units = [...UI.sel].some(u => u.team === G.ME && !u.bld), dock = canBoard(e) || canDock(e);
  if (!o.shift && !o.dbl && (units || (o.touch && ids().length)) && (!e || e.team !== G.ME || dock)) { if (e && isFoe(e) && !canAttack(e)) return flashHint(aloft(e) ? 'These units cannot hit aircraft' : 'These units cannot attack that'); if (order(x, y)) return; }
  if (!o.shift) UI.sel.clear(); if (!e) return;
  if (o.dbl && e.team === G.ME) { for (const u of E) if (u.team === G.ME && u.type === e.type) { const s = toScreen(u.x, u.y, u.z); if (s.x > 0 && s.x < R3.w && s.y > 0 && s.y < R3.h) UI.sel.add(u); } }
  else if (o.shift && UI.sel.has(e)) UI.sel.delete(e); else { if (e.team !== G.ME) UI.sel.clear(); UI.sel.add(e); }
  if (e.team === G.ME) { Snd.play('sel'); const tab = { muster: 'inf', drydock: 'veh', roost: 'air', airfield: 'air', slip: 'sea', wharf: 'sea' }[e.type]; if (tab && !o.shift) setTab(tab); }
}
function boxSelect(a, b, add) {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  let L = E.filter(e => { if (e.team !== G.ME || e.bld || e.def.deck) return false; const s = toScreen(e.x, e.y + .4, e.z); return s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1; });
  if (L.some(e => e.def.wep)) L = L.filter(e => !e.def.load); if (!add) UI.sel.clear(); L.forEach(e => UI.sel.add(e)); if (L.length) Snd.play('sel');
}
let lastClick = { t: 0, x: 0, y: 0 }, pinch = 0; const ptr = new Map();
view.addEventListener('contextmenu', e => e.preventDefault());
view.addEventListener('pointerdown', e => {
  if (UI.menu) return; try { view.setPointerCapture(e.pointerId); } catch (x) { } const touch = e.pointerType === 'touch'; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); UI.mx = e.clientX; UI.my = e.clientY;
  if (ptr.size === 2) { UI.drag = null; pinch = 0; return; } UI.drag = { b: e.button, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, moved: false, touch };
});
view.addEventListener('pointermove', e => {
  UI.mx = e.clientX; UI.my = e.clientY; UI.inside = e.pointerType !== 'touch'; if (ptr.has(e.pointerId)) ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = hyp(a.x - b.x, a.y - b.y); if (pinch) cam.tdist = clamp(cam.tdist * pinch / d, 16, 64); pinch = d; return; }
  const D = UI.drag; if (!D) return; if (hyp(e.clientX - D.x, e.clientY - D.y) > (D.touch ? 10 : 5)) D.moved = true;
  if (D.moved && (D.b === 1 || D.b === 2 || D.touch)) { const k = cam.dist * .75 / R3.h; pan(-(e.clientX - D.px) * k, (e.clientY - D.py) * k * 1.2); } D.px = e.clientX; D.py = e.clientY;
});
const endPtr = e => {
  ptr.delete(e.pointerId); const D = UI.drag; UI.drag = null; if (!D || UI.menu || e.type === 'pointercancel') return; const x = e.clientX, y = e.clientY;
  if (D.b === 2) { if (!D.moved) { if (UI.mode) UI.mode = null; else if (![...UI.sel].some(u => u.team === G.ME && u.bld) || !order(x, y)) UI.sel.clear(); } }
  else if (D.b === 0) {
    if (D.moved && !D.touch && !UI.mode) boxSelect(D, { x, y }, e.shiftKey);
    else if (!D.moved || (!D.touch && UI.mode)) { const n = performance.now(), dbl = n - lastClick.t < 320 && hyp(x - lastClick.x, y - lastClick.y) < 12; lastClick = { t: n, x, y }; clickAt(x, y, { shift: e.shiftKey, dbl, touch: D.touch }); }
  } refresh();
};
view.addEventListener('pointerup', endPtr); view.addEventListener('pointercancel', endPtr);
document.addEventListener('pointerover', e => { if (e.target !== view) UI.inside = false; }); document.documentElement.addEventListener('pointerleave', () => UI.inside = false);
view.addEventListener('wheel', e => { e.preventDefault(); if (!UI.menu) cam.tdist = clamp(cam.tdist * Math.exp(clamp(e.deltaY, -120, 120) * .0016), 16, 64); }, { passive: false });
function pan(r, f) { const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); cam.tx = clamp(cam.tx - c * r + s * f, 2, N - 2); cam.tz = clamp(cam.tz + s * r + c * f, 2, N - 2); }
const centre = a => { cam.tx = a.reduce((s, u) => s + u.x, 0) / a.length; cam.tz = a.reduce((s, u) => s + u.z, 0) / a.length; };
addEventListener('keydown', e => {
  if (UI.menu || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code;
  if (k === 'Escape' || k === 'KeyP') { if (UI.mode) UI.mode = null; else if (!G.ended) setPause(!UI.paused); return; }
  if (UI.paused) return; UI.keys.add(k); if (/^Arrow|^Space/.test(k)) e.preventDefault(); if (e.repeat) return; const D = /^Digit([1-9])$/.exec(k);
  if (D) {
    const n = D[1]; if (e.shiftKey) { UI.groups[n] = ids(); note(`Group ${n} saved`); }
    else { UI.sel.clear(); (UI.groups[n] || []).forEach(i => byId.get(i) && UI.sel.add(byId.get(i))); if (UI.lastG === n && performance.now() - UI.lastGt < 350 && UI.sel.size) centre([...UI.sel]); UI.lastG = n; UI.lastGt = performance.now(); }
  } else if (k === 'KeyF') { if (ids().length) UI.mode = { t: 'amove' }; }
  else if (k === 'KeyX') cmd({ t: 'stop', ids: ids() });
  else if (k === 'KeyE') { UI.sel.clear(); E.forEach(u => u.team === G.ME && !u.bld && !u.def.deck && u.def.wep && UI.sel.add(u)); Snd.play('sel'); }
  else if (k === 'KeyQ') cam.tyaw += Math.PI / 4; else if (k === 'KeyR') cam.tyaw -= Math.PI / 4;
  else if (k === 'KeyH') { const b = E.find(u => u.team === G.ME && u.type === 'anchor') || E.find(u => u.team === G.ME && u.bld); if (b) centre([b]); }
  else if (k === 'Space' && UI.alert) centre([UI.alert]); refresh();
});
addEventListener('keyup', e => UI.keys.delete(e.code)); addEventListener('blur', () => UI.keys.clear());
function cameraKeys(dt) {
  const K = UI.keys, v = cam.dist * .72 * dt; let r = (K.has('KeyD') || K.has('ArrowRight')) - (K.has('KeyA') || K.has('ArrowLeft')), f = (K.has('KeyW') || K.has('ArrowUp')) - (K.has('KeyS') || K.has('ArrowDown'));
  if (UI.inside && !UI.drag) {
    const h = R3.h, zx = Math.min(150, R3.w * .18), zr = Math.min(90, zx), zy = Math.min(110, h * .22), k = d => Math.pow(clamp(d, 0, 1), 1.6);
    r += k((UI.mx - (R3.w - zr)) / zr) - k((zx - UI.mx) / zx); f += k((zy - UI.my) / zy) - k((UI.my - (h - zy)) / zy);
    r = clamp(r, -1, 1); f = clamp(f, -1, 1);
  } if (r || f) pan(r * v, f * v);
}

// ---- Minimap: a round sonar plot that turns with the camera ----
const mapImg = document.createElement('canvas'), mix = mapImg.getContext('2d'); let mdata = null;
function drawMap() {
  if (!mdata || mdata.width !== N) { mapImg.width = mapImg.height = N; mdata = mix.createImageData(N, N); } const d = mdata.data, fog = FOW.on.value, base = BIOMES[World.def.biome].map, dark = base.map(v => v * .55), city = World.def.city;
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
    const c = z * N + x, k = ((N - 1 - x) * N + z) * 4, s = World.solid[c]; let [r, g, b] = city ? [92, 92, 90] : base;
    if (s === 1) [r, g, b] = city ? [172, 160, 142] : dark; else if (s === 2) { r = 44; g = 82; b = 98; } if (World.salt[c] > 20) { r = 238; g = 234; b = 220; }
    const l = fog ? (FOW.seen[c] ? (FOW.vis[c] ? 1 : .5) : .12) : 1; d[k] = r * l; d[k + 1] = g * l; d[k + 2] = b * l; d[k + 3] = 255;
  }
  mix.putImageData(mdata, 0, 0); const W = mapC.width, S = W / (N * 1.3); mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.fillStyle = '#15181a'; mctx.fillRect(0, 0, W, W); mctx.translate(W / 2, W / 2); mctx.rotate(cam.yaw - Math.PI / 2); mctx.scale(S, S); mctx.imageSmoothingEnabled = false; mctx.drawImage(mapImg, -HALF, -HALF);
  for (const e of E) { if (!seenBy(e)) continue; const s = e.bld ? Math.max(2.4, e.def.w) : 2.1 * N / 112; mctx.fillStyle = G.t - e.hit < 1 && (G.t * 6 | 0) % 2 ? '#fff' : TEAM_COL[e.team]; mctx.fillRect(e.z - HALF - s / 2, HALF - e.x - s / 2, s, s); }
  for (const l of G.lances) { mctx.strokeStyle = '#ffe08a'; mctx.lineWidth = 1; mctx.beginPath(); mctx.arc(l.z - HALF, HALF - l.x, 6, 0, 7); mctx.stroke(); }
  const t = 0, h = R3.h; mctx.strokeStyle = '#fff'; mctx.lineWidth = N / 125; mctx.beginPath(); [[0, t], [R3.w, t], [R3.w, h], [0, h]].forEach(p => { const g = toGround(...p); mctx.lineTo(g.z - HALF, HALF - g.x); }); mctx.closePath(); mctx.stroke();
}
function mapPos(e) {
  const b = mapC.getBoundingClientRect(), u = ((e.clientX - b.left) / b.width - .5) * N * 1.3, v = ((e.clientY - b.top) / b.height - .5) * N * 1.3, a = Math.PI / 2 - cam.yaw;
  return { x: clamp(HALF - (u * Math.sin(a) + v * Math.cos(a)), 1, N - 2), z: clamp(HALF + u * Math.cos(a) - v * Math.sin(a), 1, N - 2) };
}
mapC.oncontextmenu = e => e.preventDefault();
mapC.onpointerdown = e => {
  const g = mapPos(e); if (e.button === 2) { order(0, 0, g); return; } const M = UI.mode;
  if (M && M.t !== 'place') { cmd(M.t === 'amove' || M.t === 'rally' ? { t: M.t, ids: ids(), ...g } : { t: 'lance', ...g }); UI.mode = null; return; }
  try { mapC.setPointerCapture(e.pointerId); } catch (x) { } centre([g]);
};
mapC.onpointermove = e => { if (e.buttons & 1) centre([mapPos(e)]); };

// ---- In-world overlays ----
let ghost = null;
const dropGhost = () => { if (ghost) { R3.scene.remove(ghost); ghost = null; } };
// The enemy under the mouse turns red, and the cursor becomes a red crosshair if the selection can attack it.
function setHover(e) {
  if (UI.hover === e) return; const paint = (t, m) => t && t.m.children.forEach(c => c.material = m); paint(UI.hover, R3.mat); UI.hover = e; if (!e || !isFoe(e)) return;
  if (!R3.hot) { R3.hot = R3.mat.clone(); R3.hot.defines = { ...R3.mat.defines }; R3.hot.onBeforeCompile = R3.mat.onBeforeCompile; R3.hot.customProgramCacheKey = R3.mat.customProgramCacheKey; R3.hot.emissive.setRGB(.42, .01, .005); R3.hot.color.setRGB(1, .3, .22); } paint(e, R3.hot);
}
function tickHover() {
  const e = UI.inside && !(UI.drag && UI.drag.moved) && !UI.paused && !G.ended && !(UI.mode && UI.mode.t === 'place') ? pick(UI.mx, UI.my) : null; setHover(e);
  const bad = e && isFoe(e), armed = [...UI.sel].some(u => u.team === G.ME && !u.bld), c = UI.mode ? 'aim' : bad && armed ? (canAttack(e) ? 'attack' : 'no') : canBoard(e) || canDock(e) ? 'go' : e && e.team === G.ME ? 'own' : armed ? 'go' : ''; if (view.dataset.cur !== c) view.dataset.cur = c;
  if (bad) ring(e.x, (e.def.fly ? hAt(e.x, e.z) : e.y) + .12, e.z, e.bld ? Math.max(e.def.w, e.def.d) * .72 : e.rad * 1.4 + .1, '#ff2a1a', 2.2);
}
function overlays(dt) {
  tickHover();
  for (const e of UI.sel) {
    if (!seenBy(e)) continue; ring(e.x, (e.def.fly ? hAt(e.x, e.z) : e.y) + .1, e.z, e.bld ? Math.max(e.def.w, e.def.d) * .68 : e.rad * 1.2, e.team === G.ME ? '#8ef0a8' : isFoe(e) ? '#ff5a4e' : '#8ec8f0', 1.3);
    if (e.bld && e.def.wep) ring(e.x, e.y + .15, e.z, WEP[e.def.wep].range, '#ffffff', .35); if (e.rally && e.team === G.ME) ring(e.rally.x, hAt(e.rally.x, e.rally.z) + .12, e.rally.z, .5 + Math.sin(TIME.value * 5) * .08, '#8ef0a8', 1.6);
  }
  const M = UI.mark; if (M && (M.t -= dt) > 0) ring(M.x, hAt(M.x, M.z) + .15, M.z, .25 + M.t * 1.8, M.c, 2);
  const P = UI.mode, g = P && toGround(UI.mx, UI.my);
  if (P && P.t === 'place') {
    const d = DEF[P.k]; if (!ghost || ghost.k !== P.k) { dropGhost(); ghost = makeModel(P.k, G.ME, R3.ghost); ghost.k = P.k; ghost.traverse(o => o.castShadow = false); ghost.rotation.y = side(G.ME) > 0 ? 0 : Math.PI; R3.scene.add(ghost); }
    const p = snap(d, g.x, g.z); ghost.position.set(p.x, d.water ? WATER_Y : hAt(p.x, p.z), p.z); R3.ghost.color.set(canPlace(G.ME, d, p.x, p.z) ? '#5dffb0' : '#ff3b30'); if (d.wep) ring(p.x, hAt(p.x, p.z) + .2, p.z, WEP[d.wep].range, '#ffffff', .6);
  } else dropGhost();
  if (P && P.t === 'lance') ring(g.x, hAt(g.x, g.z) + .2, g.z, 4.5, '#ffd070', 2); if (P && (P.t === 'amove' || P.t === 'rally')) ring(g.x, hAt(g.x, g.z) + .2, g.z, .6, '#ffb04a', 2);
}
function drawOver() {
  const w = over.width, r = w / R3.w; octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, w, over.height); octx.scale(r, r); if (UI.menu) return;
  for (const e of E) {
    if (!seenBy(e) || !(UI.sel.has(e) || UI.hover === e || (e.hp < e.max * .995 && G.t - e.hit < 8) || e.prog < 1 || e.rank)) continue; const s = toScreen(e.x, e.y + e.def.h + .35, e.z); if (!s.in || s.x < -40 || s.x > R3.w + 40) continue;
    const W = e.bld ? 22 + e.def.w * 11 : e.def.cls === 'inf' ? 20 : 34, f = e.prog < 1 ? e.prog : e.hp / e.max, x = s.x - W / 2, y = s.y; octx.fillStyle = '#101214cc'; octx.fillRect(x - 1, y - 1, W + 2, 6); octx.fillStyle = UI.hover === e && isFoe(e) ? '#ff3b2a' : e.prog < 1 ? '#f4efe0' : f > .6 ? '#8ef0a8' : f > .3 ? '#ffcf5c' : '#ff5a4e'; octx.fillRect(x, y, W * f, 4);
    if (e.def.jet && !e.def.deck && e.team === G.ME) { octx.fillStyle = '#ffcf5c'; for (let i = 0; i < Math.floor(e.load / 700 * e.def.ammo + .01); i++) octx.fillRect(x + i * 6, y + 7, 4, 3); }
    octx.fillStyle = '#fff'; for (let i = 0; i < e.rank; i++) octx.fillRect(x + i * 6, y - 6, 4, 3);
  }
  // A dashed line and a flag show where a selected building sends its new units.
  for (const e of UI.sel) if (e.bld && e.rally && e.team === G.ME) {
    const a = toScreen(e.x, e.y + .5, e.z), y = hAt(e.rally.x, e.rally.z), b = toScreen(e.rally.x, y, e.rally.z), t = toScreen(e.rally.x, y + 1.6, e.rally.z); if (!a.in || !b.in) continue; octx.strokeStyle = '#8ef0a8'; octx.lineWidth = 2; octx.setLineDash([8, 6]); octx.beginPath(); octx.moveTo(a.x, a.y); octx.lineTo(b.x, b.y); octx.stroke(); octx.setLineDash([]);
    octx.strokeStyle = '#f4efe0'; octx.beginPath(); octx.moveTo(b.x, b.y); octx.lineTo(t.x, t.y); octx.stroke(); octx.fillStyle = '#8ef0a8'; octx.beginPath(); octx.moveTo(t.x, t.y); octx.lineTo(t.x + 18, t.y + 6); octx.lineTo(t.x, t.y + 12); octx.fill();
  }
  const D = UI.drag; if (D && D.moved && D.b === 0 && !D.touch && !UI.mode) { octx.fillStyle = '#f4efe01f'; octx.strokeStyle = '#f4efe0'; octx.lineWidth = 1.5; octx.fillRect(D.x, D.y, UI.mx - D.x, UI.my - D.y); octx.strokeRect(D.x, D.y, UI.mx - D.x, UI.my - D.y); }
}

// ---- Match flow ----
function setPause(p) {
  UI.paused = p; UI.keys.clear(); $('#pause').hidden = !p; if (!p) return; gfxUi(); $('#gfxSlot').append($('#gfxRow'));
  $('#pTitle').textContent = G.mp ? 'Menu' : 'Paused'; $('#pText').textContent = G.mp ? 'The match keeps running while this is open.' : ''; $('#resume').hidden = false; $('#quit').textContent = 'Leave match';
}
// The title screen shows a real match between two computer players.
function attract() {
  UI.menu = true; UI.hover = null; document.body.className = 'menu'; UI.sel.clear(); UI.mode = null; dropGhost(); FOW.on.value = 0; resetMatch({ map: 0, rot: 0, pl: [{ a: 1, d: 2 }, { a: 2, d: 2 }] }, { auth: true, me: 0, mp: false });
  Object.assign(cam, { tx: 25, tz: 22, x: 25, z: 22, tdist: 30, dist: 30 }); $('#gfxHome').append($('#gfxRow')); resize(); lobbyUi();
}
function begin(o) {
  Net.gone = new Set(); Net.seen.clear(); Net.frame = 0; Net.acc = 0; UI.groups = {}; UI.hover = null; UI.sel.clear(); selKey = '?'; UI.mode = null; UI.alert = null; UI.speed = 1; $('#speed').textContent = '1×'; $('#speed').hidden = !!o.mp; $('#feed').textContent = ''; setPause(false);
  resetMatch(o.cfg, o); UI.menu = false; document.body.className = ''; resize(); FOW.on.value = 1; const b = teams[o.me].base, sx = b.x > HALF + 2 ? -1 : 1, sz = b.z > HALF ? -1 : 1, yaw = Math.atan2(sx, sz);
  Object.assign(cam, { tx: b.x + sx * 2, tz: b.z + sz * 2, x: b.x + sx * 2, z: b.z + sz * 2, tdist: 36, dist: 46, yaw, tyaw: yaw }); setTab('base'); fogT = 0; tickFog(1); for (let i = 0; i < 4; i++) FOW.blend(1);
  hooks.say(`${World.def.n}. Your army is ${COL_NAME[o.me]}. Build a Wind Turbine first, then a Saltworks.`, 0, 0, 'good'); if (G.cfg.sb) hooks.say('Sandbox: money is unlimited.', 0, 0, 'good'); if (!World.linked && !G.solo) hooks.say('Your enemies are on other islands. Build a Shipyard or an Airfield to reach them.', 0, 0, 'info');
}
$('#solo').onclick = () => { Snd.start(); if (Net.role) Net.leave(); const cfg = makeCfg(false), bad = cfgError(cfg); if (bad) return setupNote(bad); $('#solo').textContent = 'Loading map'; setTimeout(() => { begin({ cfg, auth: true, me: 0, mp: false }); $('#solo').textContent = 'Start solo match'; }, 30); };
$('#resume').onclick = () => setPause(false);
$('#quit').onclick = () => {
  if (G.mp && !G.ended) { if (G.auth) { exec(0, { t: 'quit' }); sendFrame(); } else cmd({ t: 'quit' }); } const linked = !!Net.role; G.mp = false; setPause(false); attract();
  if (linked) setTimeout(() => Net.leave().then(lobbyUi), 400);
};
$('#menuBtn').onclick = () => { if (!G.ended) setPause(!UI.paused); }; $('#mute').onclick = () => { Snd.start(); Snd.set(!Snd.on); };
$('#speed').onclick = () => { UI.speed = { 1: 1.5, 1.5: 2, 2: 1 }[UI.speed]; $('#speed').textContent = UI.speed + '×'; };
// ---- Match setup: map, opponents, difficulty and teams ----
const setup = (() => { const d = { map: 0, me: 1, p2: 2, ai: [{ d: 1, a: 2 }], sb: 0 }; try { const s = JSON.parse(store.get('setup', 'null')); if (s && MAPS[s.map] && Array.isArray(s.ai)) return { sb: s.sb ? 1 : 0, map: s.map | 0, me: clamp(s.me | 0, 1, 8), p2: clamp(s.p2 | 0, 1, 8), ai: s.ai.slice(0, 7).map(q => ({ d: clamp(q.d | 0, 0, LEVELS.length - 1), a: clamp(q.a | 0, 1, 8) })) }; } catch (e) { } return d; })();
let setupKind = 'all';
// With a second person, one start position goes to them, so a full map has one computer player fewer.
function makeCfg(two) { const room = MAPS[setup.map].pos - (two ? 2 : 1); return { map: setup.map, rot: Math.random() * MAPS[setup.map].pos | 0, pl: [{ a: setup.me, d: -1 }, ...(two ? [{ a: setup.p2, d: -1 }] : []), ...setup.ai.slice(0, room)], sb: setup.sb }; }
const cfgError = c => c.sb ? '' : c.pl.length < 2 ? 'Add at least one enemy.' : new Set(c.pl.map(p => p.a)).size < 2 ? 'Everyone is on the same team. Put at least one player on another team.' : '';
const setupNote = s => { $('#setupNote').textContent = s; };
// Small map pictures come from the same terrain functions the match uses.
function preview(i, c) {
  const def = MAPS[i], L = layout(def, def.seed), S = 72, x = c.getContext('2d'), im = x.createImageData(S, S), base = BIOMES[def.biome].map, dark = base.map(v => v * .55), n = def.size, grid = new Map(L.blocks.map(b => [Math.floor((b.x - n / 2) / BLOCK) + ',' + Math.floor((b.z - n / 2) / BLOCK), b])); c.width = c.height = S;
  for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
    const X = (a + .5) / S * n, Z = (b + .5) / S * n, q = L.at(X, Z); let k = q.p > .22 ? [44, 92, 112] : q.m > .06 ? dark : def.city ? [92, 92, 90] : base; if (def.city) { const b = grid.get(Math.floor((X - n / 2) / BLOCK) + ',' + Math.floor((Z - n / 2) / BLOCK)); if (b && b.t !== 'square' && Math.abs(X - b.x) < 5 && Math.abs(Z - b.z) < 5) k = b.t === 'park' ? dark : [186, 168, 142]; }
    for (const f of L.fields) if (hyp(f.x - X, f.z - Z) < f.r) k = [238, 234, 220]; im.data.set([...k, 255], ((S - 1 - a) * S + b) * 4);
  }
  x.putImageData(im, 0, 0); x.fillStyle = '#e0821a'; x.strokeStyle = '#15181a'; x.lineWidth = 1.5; for (const b of L.bases) { x.beginPath(); x.arc(b.z / n * S, S - b.x / n * S, 4, 0, 7); x.fill(); x.stroke(); }
}
const drawn = new Map(); let drawing = false;
function drawPreviews() {   // a few per tick, so the menu opens at once
  if (drawing) return; drawing = true; const next = () => { const c = [...document.querySelectorAll('#maps canvas')].find(c => !c.dataset.ok); if (!c) { drawing = false; return; } const i = +c.dataset.i; if (!drawn.has(i)) { const o = document.createElement('canvas'); o.width = o.height = 72; preview(i, o); drawn.set(i, o); } c.getContext('2d').drawImage(drawn.get(i), 0, 0); c.dataset.ok = 1; setTimeout(next, UI.menu ? 8 : 400); }; next();
}
function setupUi() {
  const m = MAPS[setup.map], sizeName = n => n < 110 ? 'Small' : n < 135 ? 'Medium' : n < 160 ? 'Large' : 'Huge';
  setup.ai = setup.ai.slice(0, m.pos - 1); $('#sandbox').checked = !!setup.sb; if (!setup.ai.length && !setup.sb) setup.ai.push({ d: 1, a: setup.me === 2 ? 1 : 2 }); store.set('setup', JSON.stringify(setup));
  $('#kinds').innerHTML = [['all', 'All'], ['land', 'Land'], ['city', 'City'], ['sea', 'Sea']].map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === setupKind}">${n}</button>`).join('');
  const key = setupKind; if ($('#maps').dataset.key !== key) { $('#maps').dataset.key = key; $('#maps').innerHTML = MAPS.map((q, i) => setupKind === 'all' || q.kind === setupKind ? `<button data-i="${i}"><canvas width="72" height="72" data-i="${i}"></canvas><b>${q.n}</b><span>${sizeName(q.size)}, ${q.pos} positions</span></button>` : '').join(''); drawPreviews(); }
  for (const b of $('#maps').children) b.setAttribute('aria-pressed', +b.dataset.i === setup.map);
  const team = (id, v) => `<select id="${id}" aria-label="Team">${Array.from({ length: 8 }, (_, i) => `<option value="${i + 1}" ${i + 1 === v ? 'selected' : ''}>Team ${i + 1}</option>`).join('')}</select>`, dot = i => `<i style="background:${TEAM_COL[i]}"></i>`;
  $('#enemies').innerHTML = Array.from({ length: m.pos }, (_, i) => i || setup.sb ? `<option value="${i}" ${i === setup.ai.length ? 'selected' : ''}>${i || 'None'}</option>` : '').join('');
  $('#players').innerHTML = `<li>${dot(0)}<b>You</b>${team('tMe', setup.me)}</li><li>${dot(1)}<b>Second person</b>${team('tP2', setup.p2)}<small>Two-computer matches only</small></li>` + setup.ai.map((q, i) => `<li>${dot(i + 1)}<b>Computer ${i + 1}</b><select id="d${i}" aria-label="Difficulty">${LEVELS.map((l, k) => `<option value="${k}" ${k === q.d ? 'selected' : ''}>${l.n}</option>`).join('')}</select>${team('t' + i, q.a)}</li>`).join('');
  setupNote(setup.ai.length > m.pos - 2 ? m.pos === 2 ? 'With two people, this map has no room for a computer player.' : `With two people, this map has room for ${m.pos - 2} computer ${m.pos === 3 ? 'player' : 'players'}.` : '');
}
$('#kinds').onclick = e => { if (e.target.dataset.k) { setupKind = e.target.dataset.k; setupUi(); } };
$('#maps').onclick = e => { const b = e.target.closest('button'); if (b) { setup.map = +b.dataset.i; setupUi(); } };
$('#sandbox').onchange = e => { setup.sb = e.target.checked ? 1 : 0; setupUi(); };
$('#enemies').onchange = e => { const n = +e.target.value; while (setup.ai.length < n) setup.ai.push({ ...(setup.ai[setup.ai.length - 1] || { d: 1, a: setup.me === 2 ? 1 : 2 }) }); setup.ai.length = n; setupUi(); };
$('#players').onchange = e => { const id = e.target.id, v = +e.target.value; if (id === 'tMe') setup.me = v; else if (id === 'tP2') setup.p2 = v; else setup.ai[+id.slice(1)][id[0] === 'd' ? 'd' : 'a'] = v; setupUi(); const q = document.getElementById(id); q && q.focus(); };
function lobbyUi() {
  const box = $('#mp'); box.textContent = ''; const p = s => { const e = document.createElement('p'); e.textContent = s; box.append(e); };
  const b = (s, f) => { const e = document.createElement('button'); e.textContent = s; e.onclick = async () => { Snd.start(); e.disabled = true; try { await f(); if (UI.menu) lobbyUi(); } catch (x) { console.error(x); await Net.leave(); lobbyUi(); p('That did not connect. Try again.'); } }; box.append(e); };
  if (Net.failed) return p(window.claude ? 'Two-player needs both computers signed in to Claude, with this page open from its claude.ai link.' : 'Two-player could not start. Check the internet connection and reload.');
  if (!Net.ready) return p('Connecting.');
  if (Net.role) { p(Net.role === 'host' ? 'Match open. On the other computer, open this same link and press Join match.' : 'Joining.'); return b('Cancel', () => Net.leave()); }
  Net.hosts.slice(0, 4).forEach((h, i) => b(Net.hosts.length > 1 ? `Join match ${i + 1}` : 'Join match', () => Net.join(h))); b('Open a match with this setup', () => { const bad = cfgError(makeCfg(true)); if (bad) { setupNote(bad); return; } return Net.host(); });
  if (!Net.hosts.length) p(Net.web ? 'Open this same link on both computers. Open a match on one; a Join button appears on the other.' : 'Open a match on one computer, then join it from the other.');
  if (Net.web) b('Copy link for the other player', async () => { const url = location.href; try { await navigator.clipboard.writeText(url); } catch (e) { } setTimeout(() => p('Link: ' + url), 0); });
}
let hostKey = '';
Net.onHosts = L => { const k = L.map(h => h.code).join() + Net.ready + Net.failed; if (UI.menu && k !== hostKey) lobbyUi(); hostKey = k; };
Net.makeCfg = () => makeCfg(true);
Net.onStart = (role, cfg) => begin({ cfg, auth: role === 'host', me: role === 'host' ? 0 : 1, mp: true });
Net.onGone = () => {
  if (G.ended) return;
  if (G.auth) { hooks.say('The other player left. The computer takes over.', 0, 0, 'bad'); G.mp = false; teams[1].human = false; if (!teams[1].out) { teams[1].ai = makeAI(1); teams[1].ai.at = G.t + 90; } Net.leave(); } else { finish(teams[1].ally); $('#pText').textContent = 'The other player left the match.'; }
};

// ---- Main loop ----
// The map fills everything the control panel does not cover: left of it, or above it on a narrow upright phone.
function resize() {
  let w = innerWidth, h = innerHeight; if (!w || !h) return; const d = $('#dock'), dw = d.offsetWidth; if (dw >= w) h -= d.offsetHeight; else w -= dw; if (w < 50 || h < 50) return;
  for (const c of [view, over]) { c.style.width = w + 'px'; c.style.height = h + 'px'; } const S = document.documentElement.style; S.setProperty('--gw', w + 'px'); S.setProperty('--gh', h + 'px'); resizeRender(w, h); const r = Math.min(devicePixelRatio || 1, 1.5); over.width = w * r; over.height = h * r;
}
addEventListener('resize', () => R3.r && resize());
function advance(dt) {
  if (!G.on || (UI.paused && !G.mp)) return 0; if (!UI.menu) dt *= UI.speed;
  if (!G.ended) { if (G.auth) { const n = Math.ceil(dt / .04); for (let i = 0; i < n && !G.ended; i++) simStep(dt / n); } else { G.t += dt; guestStep(); } }
  tickShots(dt); tickLance(dt); tickFog(dt); Net.tick(dt); return dt;
}
let frameMs = 16, gfx = ['0', '1', '2'].includes(store.get('gfx', 'auto')) ? +store.get('gfx') : 'auto';
// Automatic graphics start at Medium, then follow the real frame rate. A level that proved too slow is not tried again.
let gfxTop = 2, smooth = 0;
function autoTier() { gfxTop = 2; smooth = 0; setTier(1); }
function watchSpeed(raw) {
  if (raw > .5 || document.hidden) { slow = smooth = 0; return; } frameMs += (raw * 1000 - frameMs) * .05; slow = raw > .024 ? slow + (raw > .05 ? 3 : 1) : Math.max(0, slow - 1); smooth = raw < .0185 ? smooth + raw : Math.max(0, smooth - raw * 4);
  if (slow > 60) { slow = smooth = 0; if (gfx === 'auto' && R3.tier > 0) { gfxTop = R3.tier - 1; setTier(gfxTop); resize(); } else if (R3.quality > .6) { R3.quality -= .15; resize(); } }
  else if (gfx === 'auto' && smooth > 8 && R3.tier < gfxTop) { smooth = 0; setTier(R3.tier + 1); resize(); }
}
function gfxUi() {
  const x = R3.r.getContext(), e = x.getExtension('WEBGL_debug_renderer_info'), name = e ? x.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; $('#gfx').value = String(gfx);
  txt($('#gfxInfo'), /swiftshader|llvmpipe|basic render|software/i.test(name) ? 'This browser is drawing without the graphics chip, so the game will be slow. Turn on hardware acceleration in the browser settings and restart the browser.' : `${gfx === 'auto' ? `Using ${TIERS[R3.tier].n}. ` : ''}${UI.menu ? '' : Math.round(1000 / frameMs) + ' frames per second.'}`);
}
$('#gfx').onchange = e => { gfx = e.target.value === 'auto' ? 'auto' : +e.target.value; store.set('gfx', gfx); if (gfx === 'auto') autoTier(); else setTier(gfx); resize(); slow = 0; gfxUi(); };
let prev = 0, uiT = 0, mapT = 0, slow = 0;
let lastFrame = 0;
function frame(now) {
  requestAnimationFrame(frame); lastFrame = performance.now(); const raw = (now - prev) / 1000; prev = now; const dt = clamp(raw, 0, .1); TIME.value += dt; RING.k = 0;
  if (UI.menu) { if (!REDUCE) cam.tyaw += dt * .035; if (G.ended) attract(); } else if (!UI.paused) cameraKeys(dt);
  const s = advance(dt); updateCamera(dt); animate(s); tickFx(s); if (!UI.menu) overlays(dt); FX.ring.count = RING.k; FX.ring.instanceMatrix.needsUpdate = FX.ring.instanceColor.needsUpdate = true; renderFrame(); drawOver();
  if ((uiT -= dt) < 0) { uiT = .15; refresh(); } if ((mapT -= dt) < 0 && !UI.menu) { mapT = R3.tier ? .15 : .3; drawMap(); }
  watchSpeed(raw);
}
// A hidden or covered window gets few frames, so a worker clock keeps a two-player match running.
function hiddenClock() {
  try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); let last = performance.now(); w.onmessage = () => { const n = performance.now(), dt = clamp((n - last) / 1000, 0, .2); last = n; if (G.mp && n - lastFrame > 250) { RING.k = 0; advance(dt); FX.debris.length = 0; } }; } catch (e) { }
}
async function boot() {
  const bar = (p, s) => { $('#load i').style.width = p + '%'; $('#load span').textContent = s; return new Promise(r => setTimeout(r, 16)); };
  try {
    if (!window.THREE) throw new Error('The 3D library did not load. Check the connection and reload.');
    await bar(15, 'Surveying the coast'); initRender(view); await bar(45, 'Assembling vehicles'); UI.thumbs = makeThumbs(TYPES.filter(k => !DEF[k].hide)); await bar(70, 'Planting trees');
    setupUi();
    Snd.set(Snd.on); resize(); attract(); gfx === 'auto' ? autoTier() : setTier(gfx); resize(); gfxUi(); await bar(100, ''); $('#load').hidden = true; $('#choose').hidden = false; hiddenClock(); requestAnimationFrame(t => { prev = t; frame(t); }); Net.init().then(lobbyUi);
  } catch (e) { console.error(e); $('#load span').textContent = /WebGL/i.test(e.message) ? 'This browser has 3D graphics (WebGL) turned off. Turn it on and reload.' : e.message; }
}
boot();
