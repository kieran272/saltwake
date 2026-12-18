// Rules and simulation. Runs in full on the host (or in solo play); a guest only runs visuals.
// Every player action goes through exec(team, command), which is what makes two-player work.
const WEP = {
  rifle: { dmg: 9, rof: .55, range: 5.5, kind: 'gun', spd: 34, my: .7, mf: .5, air: 1 },
  spear: { dmg: 42, rof: 2.1, range: 7, kind: 'pierce', spd: 17, my: .8, mf: .7, air: 1, trail: 1 },
  twin: { dmg: 11, rof: .32, range: 6, kind: 'gun', spd: 36, my: .88, mf: 1, air: 1 },
  rail: { dmg: 52, rof: 1.5, range: 7, kind: 'shell', spd: 30, my: .94, mf: 2.2, big: 1 },
  mortar: { dmg: 95, rof: 3.6, range: 13.5, min: 3, kind: 'mortar', spd: 11, my: 2.1, mf: 2, arc: 4, splash: 1.9, big: 1.5, trail: 1 },
  rocket: { dmg: 44, rof: 1.15, range: 6, kind: 'pierce', spd: 15, my: -.1, mf: .8, trail: 1, big: .7 },
  needle: { dmg: 58, rof: 1.2, range: 8.5, kind: 'shell', spd: 42, my: .9, mf: 1.5, big: .8 },
  deck: { dmg: 13, rof: .28, range: 6.5, kind: 'gun', spd: 36, my: .95, mf: .9, air: 1 },
  naval: { dmg: 64, rof: 1.5, range: 9, kind: 'shell', spd: 34, my: .95, mf: 1.9, big: 1 },
  barrage: { dmg: 120, rof: 3.4, range: 16, min: 3, kind: 'mortar', spd: 13, my: 1.4, mf: 2.2, arc: 4.5, splash: 2.2, big: 1.8, trail: 1 },
  missile: { dmg: 80, rof: .7, range: 8.5, kind: 'pierce', spd: 22, my: .3, mf: .6, air: 1, trail: 1, big: .7 },
  bomb: { dmg: 120, rof: .17, range: 2.8, kind: 'bomb', fall: .8, my: -.1, mf: 0, splash: 2.3, big: 1.6 },
  dartbomb: { dmg: 62, rof: .22, range: 2.6, kind: 'bomb', fall: .75, my: -.1, mf: 0, splash: 1.8, big: 1.2 },
  strike: { dmg: 0, rof: .7, range: 26, kind: 'bomb' },
  salvo: { dmg: 46, rof: .2, clip: 8, re: 6.5, range: 16, min: 4, kind: 'mortar', spd: 15, my: 1.5, mf: .4, arc: 4.5, splash: 1.7, spread: 1.5, big: 1.1, trail: 1 },
  titan: { dmg: 62, rof: .34, clip: 2, re: 1.7, range: 7.5, kind: 'shell', spd: 30, my: 1.25, mf: 2.6, big: 1.3 },
  torpedo: { dmg: 150, rof: 3, range: 8.5, kind: 'torp', spd: 7, my: .05, mf: 1.2, sea: 1, trail: 1, big: 1.2 },
  hail: { dmg: 30, rof: .45, range: 10, kind: 'flak', spd: 22, my: 1.6, mf: .7, air: 2, splash: 1.2, trail: 1 },
};
const WK = Object.keys(WEP); WK.forEach(k => WEP[k].id = k);
// Damage multiplier by weapon kind and target armour.
const DMG = { gun: { inf: 1, veh: .34, bld: .22, air: .7, sea: .4 }, pierce: { inf: .3, veh: 1, bld: .55, air: 1.1, sea: .8 }, shell: { inf: .45, veh: 1, bld: .75, air: 0, sea: .9 }, mortar: { inf: 1, veh: .7, bld: 1.35, air: 0, sea: .6 }, bomb: { inf: 1, veh: .85, bld: 1.45, air: 0, sea: .9 }, torp: { inf: 0, veh: 0, bld: .9, air: 0, sea: 1 }, flak: { inf: 0, veh: 0, bld: 0, air: 1, sea: 0 } };

const DEF = {
  anchor: { n: 'Headquarters', bld: 1, w: 4, d: 4, hp: 3200, cost: 3000, time: 40, pow: 30, see: 11, h: 4, hide: 1, tip: 'Command base. Lose every building and you lose the war.' },
  turbine: { n: 'Wind Turbine', bld: 1, w: 2, d: 2, hp: 650, cost: 300, time: 6, pow: 100, see: 6, h: 4.6, tip: 'Supplies 100 power.' },
  saltworks: { n: 'Saltworks', bld: 1, w: 4, d: 3, hp: 1500, cost: 1500, time: 12, use: 30, see: 7, h: 3.2, req: ['turbine'], tip: 'Processes salt into funds. Comes with a Salt Hauler.' },
  muster: { n: 'Barracks', bld: 1, w: 3, d: 2, hp: 850, cost: 400, time: 8, use: 15, see: 6, h: 1.7, req: ['turbine'], tip: 'Trains infantry.' },
  drydock: { n: 'Vehicle Works', bld: 1, w: 4, d: 3, hp: 1500, cost: 1200, time: 14, use: 30, see: 6, h: 2.8, req: ['saltworks'], tip: 'Builds vehicles.' },
  sentry: { n: 'Gun Bunker', bld: 1, w: 1, d: 1, hp: 720, cost: 500, time: 8, use: 20, see: 9, h: 1.7, wep: 'needle', req: ['muster'], tip: 'Strong against vehicles. Needs power.' },
  hailbox: { n: 'Flak Gun', bld: 1, w: 1, d: 1, hp: 620, cost: 450, time: 7, use: 15, see: 10, h: 1.7, wep: 'hail', req: ['muster'], tip: 'Shoots aircraft only. Needs power.' },
  beacon: { n: 'Radar Station', bld: 1, w: 2, d: 2, hp: 750, cost: 800, time: 12, use: 35, see: 17, h: 4.4, req: ['drydock'], tip: 'Sees far. Unlocks aircraft, Howitzers, the Siege Gun and advanced buildings.' },
  roost: { n: 'Helipad', bld: 1, w: 3, d: 3, hp: 950, cost: 1000, time: 12, use: 35, see: 7, h: 3, req: ['beacon'], tip: 'Builds helicopters.' },
  sunlance: { n: 'Siege Gun', bld: 1, w: 3, d: 3, hp: 1300, cost: 2500, time: 28, use: 100, see: 6, h: 3.8, req: ['beacon'], max: 1, tip: 'Shells any spot on the map every 3 minutes.' },

  wader: { n: 'Rifleman', from: 'muster', cls: 'inf', hp: 95, cost: 100, time: 3, spd: 2.1, r: .26, see: 7, h: 1.2, wep: 'rifle', tip: 'Cheap. Good against infantry.' },
  piercer: { n: 'Rocket Soldier', from: 'muster', cls: 'inf', hp: 105, cost: 280, time: 5, spd: 1.85, r: .26, see: 7, h: 1.2, wep: 'spear', tip: 'Good against vehicles and aircraft.' },
  rake: { n: 'Salt Hauler', from: 'drydock', cls: 'veh', hp: 950, cost: 1200, time: 11, spd: 2.6, r: .85, see: 5, h: 1.4, turn: 3, load: 700, tip: 'Collects salt and trucks it to a Saltworks.' },
  skimmer: { n: 'Scout Car', from: 'drydock', cls: 'veh', hp: 260, cost: 500, time: 5, spd: 4.9, r: .6, see: 9, h: 1, turn: 6, wep: 'twin', hover: 1, tip: 'Fast and amphibious. Crosses lakes.' },
  bulwark: { n: 'Battle Tank', from: 'drydock', cls: 'veh', hp: 540, cost: 850, time: 8, spd: 2.7, r: .78, see: 7.5, h: 1.3, turn: 3.2, wep: 'rail', tip: 'Main tank with a long cannon.' },
  mender: { n: 'Repair Truck', from: 'drydock', cls: 'veh', hp: 320, cost: 600, time: 7, spd: 3, r: .65, see: 6, h: 1.6, turn: 4, heal: 1, tip: 'Repairs nearby units and buildings.' },
  strider: { n: 'Howitzer', from: 'drydock', cls: 'veh', hp: 400, cost: 1300, time: 12, spd: 1.75, r: .8, see: 8, h: 2.3, turn: 3, wep: 'mortar', req: ['beacon'], tip: 'Long-range artillery. Keep it guarded.' },
  kestrel: { n: 'Gunship', from: 'roost', cls: 'air', hp: 290, cost: 950, time: 9, spd: 5.4, r: .8, see: 8, h: 1, turn: 4, wep: 'rocket', fly: 1, tip: 'Rocket helicopter. Ignores terrain.' },

  slip: { n: 'Shipyard', bld: 1, w: 4, d: 4, hp: 1400, cost: 1000, time: 12, use: 25, see: 8, h: 2.6, water: 1, req: ['saltworks'], tip: 'Builds warships. Place it on open water near your base.' },
  cutter: { n: 'Patrol Boat', from: 'slip', cls: 'sea', sea: 1, hp: 330, cost: 450, time: 5, spd: 4.4, r: .8, see: 9, h: 1.2, turn: 3.4, wep: 'deck', tip: 'Fast gunboat. Good against aircraft and infantry.' },
  warden: { n: 'Destroyer', from: 'slip', cls: 'sea', sea: 1, hp: 900, cost: 1200, time: 11, spd: 3, r: 1.2, see: 9, h: 2, turn: 1.9, wep: 'naval', tip: 'Main warship. Strong against ships and vehicles.' },
  thunder: { n: 'Cruiser', from: 'slip', cls: 'sea', sea: 1, hp: 1250, cost: 2200, time: 18, spd: 2.2, r: 1.5, see: 9, h: 2.4, turn: 1.4, wep: 'barrage', req: ['beacon'], tip: 'Shells bases far inland. Needs escorts.' },
  lighter: { n: 'Landing Craft', from: 'slip', cls: 'sea', sea: 1, hp: 700, cost: 600, time: 7, spd: 3.4, r: 1.1, see: 7, h: 1.2, turn: 2.6, hold: 8, tip: 'Carries troops over water. Order units onto it, then click the far shore to land them.' },

  airfield: { n: 'Airfield', bld: 1, w: 6, d: 4, hp: 1400, cost: 1500, time: 15, use: 40, see: 8, h: 2.4, req: ['beacon'], tip: 'Builds jets and bombers. Each one parks and rearms four aircraft.' },
  falcon: { n: 'Fighter Jet', from: 'airfield', cls: 'air', hp: 270, cost: 1200, time: 10, spd: 9.5, r: .75, see: 9, h: 1, turn: 2.5, wep: 'missile', fly: 1, jet: 1, ammo: 4, arm: 7, tip: 'Very fast. Good against aircraft and vehicles. Returns to rearm after four missiles.' },
  bomber: { n: 'Bomber', from: 'airfield', cls: 'air', hp: 520, cost: 1800, time: 14, spd: 6.4, r: .95, see: 8, h: 1, turn: 1.6, wep: 'bomb', fly: 1, jet: 1, ammo: 6, arm: 12, tip: 'Drops six heavy bombs. Devastating against buildings. Cannot hit aircraft.' },
  uplink: { n: 'Satellite Radar', bld: 1, w: 2, d: 2, hp: 800, cost: 2000, time: 18, use: 60, see: 8, h: 3, max: 1, req: ['beacon'], tip: 'Uncovers the whole map while it has power.' },
  lab: { n: 'Science Centre', bld: 1, w: 3, d: 3, hp: 1200, cost: 2500, time: 22, use: 60, see: 7, h: 2.6, req: ['beacon'], tip: 'Unlocks Rocket Artillery and the Super Heavy Tank.' },
  salvo: { n: 'Rocket Artillery', from: 'drydock', cls: 'veh', hp: 360, cost: 1600, time: 13, spd: 2.5, r: .85, see: 8, h: 1.8, turn: 3, wep: 'salvo', req: ['lab'], tip: 'Fires eight rockets at long range, then reloads. Keep it guarded.' },
  mammoth: { n: 'Super Heavy Tank', from: 'drydock', cls: 'veh', hp: 1600, cost: 2400, time: 18, spd: 1.7, r: 1.15, see: 8, h: 1.9, turn: 1.9, wep: 'titan', req: ['lab'], tip: 'Twin cannons and very thick armour. Slow. Repairs itself up to half health.' },
  wharf: { n: 'Advanced Shipyard', bld: 1, w: 5, d: 5, hp: 2000, cost: 2000, time: 18, use: 50, see: 9, h: 3, water: 1, req: ['slip', 'beacon'], tip: 'Builds every ship, plus Submarines and Aircraft Carriers. Place it on open water near your base.' },
  sub: { n: 'Submarine', from: 'wharf', cls: 'sea', sea: 1, sub: 1, hp: 560, cost: 1300, time: 12, spd: 2.8, r: 1.1, see: 8, h: .8, turn: 1.9, wep: 'torpedo', tip: 'Hidden from enemies until it fires or they come close. Torpedoes hit ships and shipyards only.' },
  carrier: { n: 'Aircraft Carrier', from: 'wharf', cls: 'sea', sea: 1, wing: 4, hp: 1900, cost: 3200, time: 24, spd: 1.9, r: 1.9, see: 10, h: 2, turn: 1, wep: 'strike', tip: 'Sends four planes to bomb ships and nearby land. Lost planes are replaced. Needs escorts.' },
  dart: { n: 'Carrier Plane', hide: 1, cls: 'air', hp: 150, cost: 0, time: 1, spd: 8, r: .55, see: 6, h: .7, turn: 2.6, wep: 'dartbomb', fly: 1, jet: 1, deck: 1, ammo: 2, arm: 10, tip: 'Flies from an Aircraft Carrier.' },
};
const TYPES = Object.keys(DEF); TYPES.forEach((k, i) => { DEF[k].id = k; DEF[k].i = i; DEF[k].pm = DEF[k].sea ? 2 : DEF[k].hover ? 1 : 0; if (DEF[k].bld) DEF[k].cls = 'bld'; });

const UNIT_CAP = n => n > 6 ? 40 : n > 4 ? 50 : 70;
const G = { on: false, t: 0, auth: true, ME: 0, mp: false, ended: false, ev: [], saltEv: new Set(), diff: 1, nid: 1, lances: [] };
let E = [], byId = new Map(), shots = [], teams = [], pathQ = [];
const newTeam = () => ({ cr: 4500, pow: 0, use: 0, low: false, lance: 0, kills: 0, lost: 0, built: 0, mined: 0, ai: null });
const hooks = { say() { }, sound() { }, selectGone() { }, end() { } };

const side = t => teams[t].face;                      // building fronts face their owner's camera
const foot = (d, x, z) => ({ x0: Math.round(x - d.w / 2), z0: Math.round(z - d.d / 2) });
const snap = (d, x, z) => { const f = foot(d, x, z); return { x: f.x0 + d.w / 2, z: f.z0 + d.d / 2 }; };
const edist = (a, b) => hyp(a.x - b.x, a.z - b.z) - (b.bld ? b.rad : b.rad * .5);
const alive = e => e && !e.dead;
const aloft = e => !!e.def.fly && !e.gnd;              // a parked jet can be hit like a vehicle
const armour = e => e.gnd ? 'veh' : e.def.cls;
const foe = (a, b) => teams[a].ally !== teams[b].ally;    // alliance numbers decide who fights whom
const seenBy = e => !foe(e.team, G.ME) || !FOW.on.value || !e.hid && (e.bld ? FOW.seen[cellOf(e.x, e.z)] && (e.spot || FOW.vis[cellOf(e.x, e.z)]) : FOW.vis[cellOf(e.x, e.z)]);
const hasB = (t, type) => E.some(e => e.team === t && e.type === type && e.prog >= 1);
// An Advanced Shipyard can build everything a Shipyard can.
const makes = (type, d) => type === d.from || (type === 'wharf' && d.from === 'slip');
const hasMaker = (t, d) => E.some(e => e.team === t && e.bld && e.prog >= 1 && makes(e.type, d));
const reqOk = (t, d) => (!d.req || d.req.every(r => hasB(t, r))) && (!d.from || hasMaker(t, d));
const mission = (team, msg, x, z, kind = 'info') => { if (team === G.ME) hooks.say(msg, x, z, kind); else if (G.mp && G.auth && team === 1) G.ev.push([3, msg, Math.round(x || 0), Math.round(z || 0), kind]); };

function spawn(type, team, x, z, o = {}) {
  const d = DEF[type], e = { id: o.id || G.nid++, type, def: d, team, bld: !!d.bld, x, z, y: 0, rot: o.rot ?? (d.bld ? (side(team) > 0 ? 0 : Math.PI) : Math.atan2(HALF - x, HALF - z)), hp: d.hp, max: d.hp, rad: d.bld ? Math.min(d.w, d.d) / 2 : d.r, prog: o.prog ?? 1, cd: 0, scan: rand(.4), tgt: null, ord: null, path: null, pi: 0, v: 0, load: 0, rank: 0, kills: 0, q: [], qt: 0, rally: null, cargo: [], anim: rand(6), mv: false, recoil: 0, hit: -99, gnd: false, hid: false, ammo: d.ammo || 0 };
  e.tur = d.bld ? 0 : e.rot; e.y = d.fly ? 5 : hAt(x, z);
  if (d.bld) { const f = foot(d, x, z); e.y = 0; let n = 0; for (let j = 0; j < d.d; j++) for (let i = 0; i < d.w; i++) { World.solid[(f.z0 + j) * N + f.x0 + i] = 3; e.y += hAt(f.x0 + i + .5, f.z0 + j + .5); n++; } e.y = d.water ? WATER_Y : e.y / n; }
  e.m = makeModel(type, team, R3.mat); if (d.cls === 'inf') e.m.scale.setScalar(.92); R3.ents.add(e.m);
  E.push(e); byId.set(e.id, e); if (o.prog === 0) e.hp = d.hp * .25; return e;
}
function removeEnt(e) {
  if (e.dead) return; e.dead = true; R3.ents.remove(e.m); byId.delete(e.id); E.splice(E.indexOf(e), 1);
  if (e.bld) { const f = foot(e.def, e.x, e.z); for (let j = 0; j < e.def.d; j++) for (let i = 0; i < e.def.w; i++) World.solid[(f.z0 + j) * N + f.x0 + i] = e.def.water ? 2 : 0; }
  hooks.selectGone(e);
}
function deathFx(e) {
  const v = FOW.vis[cellOf(e.x, e.z)] || !FOW.on.value || !foe(e.team, G.ME); if (!v) return;
  if (e.bld) { for (let i = 0; i < e.def.w * e.def.d * .6 + 1; i++) setTimeout(() => fx.boom(e.x + rand(-.5, .5) * e.def.w, e.y + rand(1.5), e.z + rand(-.5, .5) * e.def.d, rand(.9, 1.5)), i * 70); cam.shake = Math.max(cam.shake, REDUCE ? 0 : .5); fx.decal(e.x, e.z, e.def.w * 1.7); hooks.sound('collapse', e.x, e.z); }
  else if (e.def.cls === 'inf') { fx.puff(e.x, e.y + .4, e.z, .5, 4, [.42, .36, .3], .6); hooks.sound('pop', e.x, e.z); }
  else { fx.boom(e.x, e.y + .4, e.z, 1.25); hooks.sound('boom', e.x, e.z); }
}
function kill(e, by) {
  if (e.dead) return; deathFx(e); if (G.mp) G.ev.push([1, e.id]); teams[e.team].lost += 1 + e.cargo.length; if (by !== undefined && foe(by, e.team)) teams[by].kills++;
  if (e.bld) mission(e.team, `${e.def.n} destroyed`, e.x, e.z, 'bad'); else if (e.type === 'rake') mission(e.team, 'Salt Hauler lost', e.x, e.z, 'bad');
  removeEnt(e); if (e.def.wing) for (const p of E.filter(p => p.home === e)) kill(p, by);
}
function hurt(e, n, kind, src, team) {
  if (!G.auth || e.dead || (e.def.deck && e.gnd)) return; n *= DMG[kind] ? DMG[kind][armour(e)] : 1; if (src && src.rank) n *= 1 + src.rank * .2; if (n <= 0) return;
  e.hp -= n; const quiet = G.t - e.hit > 9; e.hit = G.t;
  if (quiet && e.bld) mission(e.team, 'Base under attack', e.x, e.z, 'bad'); else if (quiet && e.type === 'rake') mission(e.team, 'Salt Hauler under attack', e.x, e.z, 'bad');
  if (alive(src) && !e.bld && !e.def.jet && e.def.wep && !e.ord && !e.tgt && canHit(WEP[e.def.wep], src)) e.ord = { t: 'attack', e: src, auto: 1, hx: e.x, hz: e.z };
  if (teams[e.team].ai && alive(src)) aiAlarm(e.team, e, src);
  if (e.hp <= 0) { if (src) { src.kills++; if (!src.bld && src.rank < 2 && src.kills >= (src.rank + 1) * 4) { src.rank++; src.hp = Math.min(src.max, src.hp + src.max * .4); mission(src.team, `${src.def.n} promoted`, src.x, src.z); } } kill(e, team); }
}

// ---- Weapons ----
const canHit = (w, t) => w.sea ? !!(t.def.sea || t.def.water) : aloft(t) ? !!w.air : w.air !== 2;
const canSee = (team, t) => !(t.hid && foe(t.team, team)) && (team !== G.ME || !FOW.on.value || !foe(t.team, team) || !!FOW.vis[cellOf(t.x, t.z)]);
function findTarget(e, range) {
  const w = WEP[e.def.wep]; let best = null, bs = 1e9;
  for (const t of E) {
    if (!foe(t.team, e.team) || !canHit(w, t) || (t.def.deck && t.gnd) || (t.bld && t.prog < .05)) continue; const d = edist(e, t); if (d > range || (w.min && d < w.min) || !canSee(e.team, t)) continue;
    const s = d + (t.bld && !t.def.wep ? 7 : 0) - DMG[w.kind][armour(t)] * 3 + (t.def.wep ? 0 : 1.5); if (s < bs) { bs = s; best = t; }
  } return best;
}
function fire(e, t) { const w = WEP[e.def.wep]; e.cd = w.rof * rand(.92, 1.08); if (e.def.wing) return launch(e, t); if (w.clip) { e.clip = (e.clip || w.clip) - 1; if (!e.clip) e.cd = w.re; } e.shotAt = G.t; if (G.mp) G.ev.push([0, e.id, t.id]); shoot(e, t, w); }
function shoot(e, t, w) {
  const a = e.def.bld || e.m.nodes.turret ? e.tur : e.rot, dx = Math.sin(a), dz = Math.cos(a), x = e.x + dx * w.mf, z = e.z + dz * w.mf, y = e.y + w.my, d = hyp(t.x - x, t.z - z);
  const f = w.fall ? .6 : 1, j = w.fall ? .8 : w.spread || 0;   // bombs fall ahead of the plane; rockets scatter
  shots.push({ w, src: e, team: e.team, t, x0: x, y0: y, z0: z, x, y, z, tx: lerp(x, t.x, f) + rand(-j, j), ty: w.sea ? y : t.y + (t.bld ? .8 : .45), tz: lerp(z, t.z, f) + rand(-j, j), k: 0, dur: w.fall || Math.max(.04, d / w.spd), sm: 0 });
  e.recoil = 1; if (seenBy(e) && (w.fall || w.sea)) hooks.sound(w.id, e.x, e.z); else if (seenBy(e)) { fx.muzzle(x, y, z, dx, dz, .5 + (w.big || 0) * .5, undefined); hooks.sound(w.id, e.x, e.z); if (w.big) flash(x, y, z, 2.2, '#ffb060'); }
}
function tickShots(dt) {
  shots = shots.filter(s => {
    if (alive(s.t) && s.w.kind !== 'mortar' && !s.w.fall) { s.tx = s.t.x; s.tz = s.t.z; if (!s.w.sea) s.ty = s.t.y + (s.t.bld ? .8 : .45); }
    s.k += dt / s.dur; const k = Math.min(1, s.k); s.px = s.x; s.py = s.y; s.pz = s.z; s.x = lerp(s.x0, s.tx, k); s.z = lerp(s.z0, s.tz, k); s.y = lerp(s.y0, s.ty, s.w.fall ? k * k : k) + (s.w.arc || 0) * 4 * k * (1 - k);
    const vis = inMap(s.x, s.z) && (!FOW.on.value || FOW.vis[cellOf(s.x, s.z)]); s.vis = vis;
    if (s.w.trail && vis && (s.sm -= dt) < 0) { s.sm = .03; FX.smoke.put(s.x, s.y, s.z, 0, .15, 0, .5, .12, .4, .75, .68, .7, .45); }
    if (k < 1) return true;
    if (vis) {
      if (s.w.splash) { fx.boom(s.x, s.y, s.z, s.w.kind === 'flak' ? .45 : 1.1); hooks.sound(s.w.kind === 'flak' ? 'pop' : 'boom', s.x, s.z); }
      else if (s.w.big || s.w.trail) { fx.boom(s.x, s.y, s.z, .42); hooks.sound('hit', s.x, s.z); } else fx.spark(s.x, s.y, s.z, 3, 3);
    }
    if (G.auth) {
      if (s.w.splash) { for (const e of [...E]) { if (!foe(e.team, s.team) || aloft(e) !== (s.w.kind === 'flak')) continue; const d = Math.max(0, hyp(e.x - s.tx, e.z - s.tz) - e.rad * .7); if (d < s.w.splash) hurt(e, s.w.dmg * (1 - .6 * d / s.w.splash), s.w.kind, s.src, s.team); } }
      else if (alive(s.t)) hurt(s.t, s.w.dmg, s.w.kind, s.src, s.team);
    } return false;
  });
}

// ---- Movement ----
function go(u, x, z) { if (u.def.jet) return; if (u.def.fly) { u.path = [{ x: clamp(x, 1, N - 2), z: clamp(z, 1, N - 2) }]; u.pi = 0; } else if (!u.want) { u.want = { x, z }; pathQ.push(u); } else { u.want.x = x; u.want.z = z; } u.gx = x; u.gz = z; u.stuck = 0; u.tries = 0; }
function halt(u) { u.path = null; if (u.want) { u.want = null; } }
function tickPaths() {
  const t0 = performance.now(); while (pathQ.length && performance.now() - t0 < 4) { const u = pathQ.shift(); if (!u.want || u.dead) continue; u.path = findPath(u.x, u.z, u.want.x, u.want.z, u.def.pm); u.pi = 0; u.want = null; }
}
function move(u, dt) {
  const d = u.def; u.mv = false; if (!u.path) { u.v = 0; return; }
  const w = u.path[u.pi], dx = w.x - u.x, dz = w.z - u.z, dist = hyp(dx, dz), last = u.pi === u.path.length - 1;
  if (dist < (last ? .22 : .6)) { if (last) u.path = null; else u.pi++; return; }
  const want = Math.atan2(dx, dz), df = angDiff(u.rot, want); u.rot += d.turn ? clamp(df, -d.turn * dt, d.turn * dt) : df * Math.min(1, dt * 12);
  const tv = d.spd * clamp(Math.cos(df) * 1.3 - .2, 0, 1) * (last && dist < 1 && d.fly ? .5 : 1); u.v += clamp(tv - u.v, -d.spd * 4 * dt, d.spd * 2.5 * dt);
  const s = Math.min(u.v * dt, dist); step(u, Math.sin(u.rot) * s, Math.cos(u.rot) * s); u.mv = true;
  u.stuck += dt; if (u.stuck > .9) { const p = hyp(u.x - (u.lx ?? 1e3), u.z - (u.lz ?? 1e3)); u.lx = u.x; u.lz = u.z; u.stuck = 0; if (p < d.spd * .22) { const g = hyp(u.x - u.gx, u.z - u.gz); if (++u.tries > 5 || (g < 3 && u.tries > 1)) halt(u); else if (!d.fly) { const t = u.tries; go(u, u.gx, u.gz); u.tries = t; } } else u.tries = Math.max(0, u.tries - 1); }
}
function step(u, dx, dz) {
  const f = u.def.fly, h = u.def.pm, inside = !f && !passable(u.x, u.z, h), x = clamp(u.x + dx, 1, N - 1.01), z = clamp(u.z + dz, 1, N - 1.01);
  if (f || inside || passable(x, u.z, h)) u.x = x; if (f || inside || passable(u.x, z, h)) u.z = z;
}
let hHead = new Int32Array(NN); const hNext = new Int32Array(4000);
function separate() {
  const U = []; hHead.fill(-1); for (const e of E) if (!e.bld && !e.def.jet) { const c = cellOf(e.x, e.z); if (U.length > 3990) break; hNext[U.length] = hHead[c]; hHead[c] = U.length; U.push(e); }
  for (let i = 0; i < U.length; i++) { const a = U[i], cx = a.x | 0, cz = a.z | 0; for (let j = Math.max(0, cz - 2); j <= Math.min(N - 1, cz + 2); j++) for (let k = Math.max(0, cx - 2); k <= Math.min(N - 1, cx + 2); k++) for (let n = hHead[j * N + k]; n >= 0; n = hNext[n]) {
    if (n <= i) continue; const b = U[n]; if (!!a.def.fly !== !!b.def.fly) continue; const R = a.rad + b.rad, dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz); if (d >= R) continue;
    const p = (R - d) * .35, ux = d > .01 ? dx / d : Math.sin(i), uz = d > .01 ? dz / d : Math.cos(i), ma = a.rad * a.rad * (a.path ? 1 : 1.6), mb = b.rad * b.rad * (b.path ? 1 : 1.6), wa = mb / (ma + mb), ox = a.path && b.path ? -uz * p * .5 : 0, oz = a.path && b.path ? ux * p * .5 : 0;
    step(a, -ux * p * wa + ox * wa, -uz * p * wa + oz * wa); step(b, ux * p * (1 - wa) - ox * (1 - wa), uz * p * (1 - wa) - oz * (1 - wa));
  } }
}

// ---- Units ----
function updUnit(u, dt) {
  if (u.def.jet) return updJet(u, dt); if (u.def.wing) tickDeck(u, dt); if (u.def.sub) tickSub(u, dt);
  const d = u.def, w = d.wep && WEP[d.wep]; u.cd -= dt; if (u.type === 'mammoth' && u.hp < u.max * .5 && G.t - u.hit > 5) u.hp += u.max * dt / 60;
  if (u.ord && u.ord.t === 'board') return board(u, dt);
  if (d.load) return harvest(u, dt);
  if (d.hold && u.ord && u.ord.t === 'land' && !u.path && !u.want) { const o = u.ord; u.ord = null; unload(u, o); }
  if (d.heal && (u.scan -= dt) < 0) { u.scan = .5; for (const e of E) if (!foe(e.team, u.team) && e !== u && e.hp < e.max && e.prog >= 1 && edist(u, e) < 4) { e.hp = Math.min(e.max, e.hp + (e.bld ? 12 : 9)); if (seenBy(e)) FX.fire.put(e.x + rand(-.4, .4), e.y + .6, e.z + rand(-.4, .4), 0, 1, 0, .7, .25, .05, .5, 3, 1.4, 1); } }
  if (w) {
    const o = u.ord; let t = null, chase = false;
    if (o && o.t === 'attack') { if (!alive(o.e) || !canHit(w, o.e)) { u.ord = null; if (o.auto) go(u, o.hx, o.hz); else halt(u); } else if (o.auto && hyp(u.x - o.hx, u.z - o.hz) > 9) { u.ord = null; go(u, o.hx, o.hz); } else { t = o.e; chase = true; } }
    if (!t) { if (!alive(u.tgt) || edist(u, u.tgt) > w.range) u.tgt = null; if ((u.scan -= dt) < 0) { u.scan = .35; u.tgt = findTarget(u, w.range); if (!u.tgt && !u.ord && !u.path && !u.want) { const f = findTarget(u, w.range + 2.5); if (f) u.ord = { t: 'attack', e: f, auto: 1, hx: u.x, hz: u.z }; } } t = u.tgt; }
    if (t) {
      const r = edist(u, t), inR = r <= w.range && !(w.min && r < w.min) && (canSee(u.team, t) || (d.wing && chase)), a = Math.atan2(t.x - u.x, t.z - u.z), tur = !!u.m.nodes.turret;
      if (chase || (o && o.t === 'amove')) { if (inR) { if (u.path || u.want) halt(u); } else if (chase && ((u.re = (u.re || 0) - dt) < 0 || (!u.path && !u.want))) { u.re = 1; if (w.min && r < w.min) go(u, u.x - Math.sin(a) * 4, u.z - Math.cos(a) * 4); else go(u, t.x, t.z); } }
      if (inR) { if (tur) u.tur += clamp(angDiff(u.tur, a), -5 * dt, 5 * dt); else if (!u.path && !d.wing) u.rot += clamp(angDiff(u.rot, a), -7 * dt, 7 * dt); if (u.cd <= 0 && (d.wing || Math.abs(angDiff(tur ? u.tur : u.rot, a)) < (tur ? .2 : u.path ? 1.2 : .25))) fire(u, t); }
    } else { u.tur += clamp(angDiff(u.tur, u.rot), -3 * dt, 3 * dt); if (o && o.t === 'amove' && !u.path && !u.want) { if (hyp(u.x - o.x, u.z - o.z) > 4 && (o.n = (o.n || 0) + 1) < 6) go(u, o.x, o.z); else u.ord = null; } }
  }
  if (u.ord && u.ord.t === 'move' && !u.path && !u.want) u.ord = null;
  move(u, dt);
}
// ---- Jets and bombers ----
// Planes live at an airfield: taxi, take off along the runway, strike, then land to rearm.
// They cannot hover, so over a target they make passes and over open ground they circle.
// Carrier planes work the same way, with the ship as their airfield.
const BAYS = [-1.55, -.2, 1.15, 2.45], RUN_Z = 1.25, FIELD_CAP = 4;
const spot = (b, x, z) => { const s = side(b.team); return { x: b.x + x * s, z: b.z + z * s }; };
const deckSpot = (b, i) => { const f = -1.75 + i * .95, s = Math.sin(b.rot), c = Math.cos(b.rot); return { x: b.x + s * f - c * .12, z: b.z + c * f + s * .12 }; };
const jetsAt = b => E.filter(e => e.def.jet && e.home === b);
const fieldRoom = t => E.reduce((n, e) => n + (e.team !== t ? 0 : e.type === 'airfield' && e.prog >= 1 ? FIELD_CAP - e.q.length : e.def.jet && !e.def.deck ? -1 : 0), 0);
const freeBay = b => { const used = jetsAt(b).map(e => e.bay); return [0, 1, 2, 3].find(i => !used.includes(i)); };
function homeOf(u, want) {
  if (u.def.deck) return alive(u.home) ? u.home : null;
  const ok = b => alive(b) && b.prog >= 1 && b.team === u.team; if (!want && ok(u.home)) return u.home; u.home = null; let best = null, bd = 1e9;
  for (const b of E) if (b.type === 'airfield' && ok(b) && jetsAt(b).length < FIELD_CAP) { const d = b === want ? -1 : hyp(b.x - u.x, b.z - u.z); if (d < bd) { bd = d; best = b; } }
  if (best) { u.bay = freeBay(best); u.home = best; } return u.home;
}
function steer(u, p, spd, turn, dt) {
  u.rot += clamp(angDiff(u.rot, Math.atan2(p.x - u.x, p.z - u.z)), -turn * dt, turn * dt); u.v += clamp(spd - u.v, -9 * dt, 6 * dt);
  u.x = clamp(u.x + Math.sin(u.rot) * u.v * dt, 1, N - 2); u.z = clamp(u.z + Math.cos(u.rot) * u.v * dt, 1, N - 2); u.tur = u.rot; u.mv = true; return hyp(p.x - u.x, p.z - u.z);
}
function updJet(u, dt) {
  const d = u.def, w = WEP[d.wep], h = homeOf(u), leg = u.leg || 'air'; u.cd -= dt; u.mv = false; u.load = u.ammo / d.ammo * 700; if (d.deck && !h) return kill(u);
  if (u.ord && u.ord.t === 'attack' && (!alive(u.ord.e) || !canHit(w, u.ord.e))) u.ord = null; const o = u.ord;
  if (!h && leg !== 'air') { u.leg = 'air'; u.gnd = false; return; }
  if (leg === 'park') {
    const p = d.deck ? deckSpot(h, u.bay) : spot(h, BAYS[u.bay], -.55); u.gnd = true; u.v = 0; u.x = p.x; u.z = p.z; u.rot = d.deck ? h.rot : u.rot + angDiff(u.rot, h.rot) * Math.min(1, dt * 3); u.tur = u.rot; u.tgt = null;
    if (u.ammo < d.ammo) u.ammo = Math.min(d.ammo, u.ammo + d.ammo / d.arm * dt * (!d.deck && teams[u.team].low ? .4 : 1)); if (u.hp < u.max) u.hp = Math.min(u.max, u.hp + u.max * dt / 25);
    if (o && u.ammo >= d.ammo) { if (d.deck) { u.leg = 'air'; u.gnd = false; u.out = 0; u.v = 4; } else u.leg = 'taxi'; } return;
  }
  if (leg === 'taxi') { if (!o) u.leg = 'in'; else if (steer(u, spot(h, -2.6, RUN_Z), 2, 7, dt) < .4) u.leg = 'roll'; return; }
  if (leg === 'roll') { steer(u, spot(h, 14, RUN_Z), d.spd, 4, dt); if ((u.x - h.x) * side(h.team) > 2.5) { u.leg = 'air'; u.gnd = false; u.out = 0; } return; }
  if (leg === 'app' && d.deck) { const r = hyp(h.x - u.x, h.z - u.z); steer(u, h, r < 6 ? 4.5 : d.spd, r < 6 ? 5 : d.turn, dt); if (r < 1.5) { u.leg = 'park'; u.ord = null; } return; }
  if (leg === 'app') { if (o && u.ammo >= 1) u.leg = 'air'; else if (steer(u, spot(h, -11, RUN_Z), d.spd, d.turn, dt) < 3 || ((u.x - h.x) * side(h.team) < -5 && Math.abs(u.z - spot(h, 0, RUN_Z).z) < 2)) u.leg = 'land'; return; }
  if (leg === 'land') { const r = steer(u, spot(h, -2.4, RUN_Z), d.spd * .5, 5, dt); if (r < 4.8) u.gnd = true; if (r < .7) u.leg = 'out'; return; }
  if (leg === 'out') { if (steer(u, spot(h, 2.4, RUN_Z), 1.8, 6, dt) < .6) u.leg = 'in'; return; }
  if (leg === 'in') { if (steer(u, spot(h, BAYS[u.bay], -.55), 1.5, 8, dt) < .25) u.leg = 'park'; return; }
  if (h && (!o || u.ammo < 1)) { u.leg = 'app'; u.tgt = null; return; }
  let t = o && o.t === 'attack' ? o.e : null;
  if (!t && u.ammo >= 1) { if (!alive(u.tgt) || !canHit(w, u.tgt) || hyp(u.tgt.x - u.x, u.tgt.z - u.z) > 16) u.tgt = null; if (!u.tgt && (u.scan -= dt) < 0) { u.scan = .4; u.tgt = findTarget(u, 9); } t = u.tgt; }
  if (t && u.ammo >= 1) {
    const r = hyp(t.x - u.x, t.z - u.z), a = Math.abs(angDiff(u.rot, Math.atan2(t.x - u.x, t.z - u.z)));
    if (u.out > 0) { u.out -= dt; steer(u, { x: clamp(u.x + Math.sin(u.rot) * 8, 5, N - 6), z: clamp(u.z + Math.cos(u.rot) * 8, 5, N - 6) }, d.spd, d.turn, dt); }
    else { steer(u, t, d.spd, d.turn, dt); if (r < 1.2 || (r < d.spd / d.turn * 2.1 && a > 1)) u.out = 10 / d.spd; }
    if (u.cd <= 0 && (w.fall ? r < w.range + t.rad * .5 && (a < .6 || r < 1.6) : r <= w.range && a < .4) && canSee(u.team, t)) { fire(u, t); u.ammo--; } u.idle = 0; return;
  }
  const cx = o ? o.x : HALF, cz = o ? o.z : HALF, a = Math.atan2(u.x - cx, u.z - cz) + .9, R = o ? 5.5 : 9; steer(u, { x: cx + Math.sin(a) * R, z: cz + Math.cos(a) * R }, d.spd * .85, d.turn, dt);
  if (o && teams[u.team].ai && hyp(u.x - o.x, u.z - o.z) < 8 && (u.idle = (u.idle || 0) + dt) > 5) { u.idle = 0; u.ord = null; }
}
// A carrier attacks by sending its planes, one after another.
function launch(u, t) { const p = jetsAt(u).find(p => p.leg === 'park' && !p.ord && p.ammo >= p.def.ammo); if (p) p.ord = { t: 'attack', e: t }; }
function tickDeck(u, dt) {
  if (jetsAt(u).length >= u.def.wing || (u.wt = (u.wt || 0) - dt) > 0) return; if (u.full) u.wt = 14; const i = freeBay(u), q = deckSpot(u, i), p = spawn('dart', u.team, q.x, q.z, { rot: u.rot }); Object.assign(p, { home: u, bay: i, leg: 'park', gnd: true }); if (i === u.def.wing - 1) { u.full = true; u.wt = 14; }
}
// A submarine is hidden unless it fired just now or an enemy is close. Ships and Gunships notice it from further away.
function tickSub(u, dt) {
  if ((u.ping = (u.ping || 0) - dt) > 0) return; u.ping = .3;
  u.hid = G.t - (u.shotAt ?? -9) > 3 && !E.some(e => foe(e.team, u.team) && !e.def.jet && hyp(e.x - u.x, e.z - u.z) < (e.def.sea || e.type === 'kestrel' ? 5.5 : 3));
}
// ---- Landing craft ----
const weight = t => DEF[t].cls === 'inf' ? 1 : 2, held = b => b.cargo.reduce((n, c) => n + weight(c.type), 0);
function board(u, dt) {
  const b = u.ord.e; if (!alive(b) || held(b) + weight(u.type) > b.def.hold) { u.ord = null; return halt(u); }
  if (hyp(u.x - b.x, u.z - b.z) < 4.2) { b.cargo.push({ type: u.type, hp: u.hp, rank: u.rank, kills: u.kills, load: u.load }); b.load = held(b) * 80; if (G.mp) G.ev.push([7, u.id]); if (seenBy(b)) hooks.sound('order', b.x, b.z); return removeEnt(u); }
  if ((u.re = (u.re || 0) - dt) < 0) { u.re = 1.5; go(u, b.x, b.z); } move(u, dt);
}
function unload(b, at) {
  const p = nearestFree(at.x, at.z, 0, b.x, b.z), q = hyp(p.x - b.x, p.z - b.z) < 6 ? p : nearestFree(b.x, b.z, 0); if (!b.cargo.length) return;
  if (!passable(q.x, q.z, 0) || hyp(q.x - b.x, q.z - b.z) > 6) return mission(b.team, 'Too far from shore to land troops', b.x, b.z, 'bad');
  const isle = World.comp[cellOf(q.x, q.z)]; b.cargo.forEach((c, i) => { const s = slots[i], k = nearestFree(q.x + s[0] * 1.1, q.z + s[1] * 1.1, 0, q.x, q.z, isle), e = spawn(c.type, b.team, k.x, k.z); e.hp = c.hp; e.rank = c.rank; e.kills = c.kills; e.load = c.load; }); b.cargo = []; b.load = 0;
}
const dockOf = b => ({ x: b.x - .55 * -side(b.team), z: b.z + side(b.team) * (b.def.d / 2 + 1) });
function bestSalt(u, from) {
  let b = -1, bs = 1e9; const isle = World.comp[cellOf(u.x, u.z)], claimed = new Set(E.filter(e => e.type === 'rake' && e !== u && e.cell >= 0).map(e => e.cell));
  for (const [c] of R3.slot) { if (World.salt[c] < 20 || claimed.has(c) || World.solid[c] || (isle && World.comp[c] !== isle)) continue; const x = c % N + .5, z = ((c / N) | 0) + .5, s = hyp(x - u.x, z - u.z) + hyp(x - from.x, z - from.z) * .6; if (s < bs) { bs = s; b = c; } } return b;
}
function harvest(u, dt) {
  const o = u.ord; if (o && o.t === 'move') { u.cell = -1; if (!u.path && !u.want) u.ord = null; return move(u, dt); }
  u.mine = false;
  if (u.load >= u.def.load || u.back) {
    u.back = true; u.cell = -1;
    if (!alive(u.home) || u.home.prog < 1) { u.home = null; let bd = 1e9; for (const b of E) if (b.team === u.team && b.type === 'saltworks' && b.prog >= 1) { const d = hyp(b.x - u.x, b.z - u.z); if (d < bd) { bd = d; u.home = b; } } u.path = null; if (!u.home) return; }
    const k = dockOf(u.home);
    if (hyp(u.x - k.x, u.z - k.z) < 1.7) { if (u.path) halt(u); const n = Math.min(u.load, 420 * dt); u.load -= n; const T = teams[u.team], g = n * (T.ai ? T.ai.eco : 1); T.cr += g; T.mined += g; u.dump = true; if (u.load <= 0) { u.load = 0; u.back = false; u.dump = false; } return; }
    if (!u.path && !u.want) go(u, k.x, k.z); return move(u, dt);
  }
  if (!(u.cell >= 0) || World.salt[u.cell] < 1) {
    if (u.load > 0 && u.cell >= 0 && false) return; if ((u.scan -= dt) > 0) return move(u, dt); u.scan = .5;
    const at = o && o.t === 'harvest' ? o : alive(u.home) ? u.home : u; u.cell = bestSalt(u, at); if (u.cell < 0) { if (u.load > 0) u.back = true; return; }
    u.sx = u.cell % N + .5; u.sz = ((u.cell / N) | 0) + .5; go(u, u.sx, u.sz);
  }
  if (hyp(u.x - u.sx, u.z - u.sz) < 1.2) {
    if (u.path) halt(u); u.mine = true; const n = Math.min(World.salt[u.cell], 85 * dt, u.def.load - u.load); World.salt[u.cell] -= n; u.load += n; G.saltEv.add(u.cell); if (World.salt[u.cell] < 1) { World.salt[u.cell] = 0; } if ((u.dr = (u.dr || 0) - dt) < 0) { u.dr = .4; drawSalt(u.cell); }
    u.rot += clamp(angDiff(u.rot, Math.atan2(u.sx - u.x, u.sz - u.z)), -dt, dt);
  } else { if (!u.path && !u.want) { if ((u.miss = (u.miss || 0) + 1) > 2) { u.miss = 0; u.cell = -1; } else go(u, u.sx, u.sz); } move(u, dt); }
}

// ---- Buildings ----
function updBld(b, dt) {
  const d = b.def, T = teams[b.team];
  if (b.prog < 1) { const k = dt / d.time * (T.low ? .5 : 1); b.prog = Math.min(1, b.prog + k); b.hp = Math.min(b.max, b.hp + b.max * .75 * k); if (b.prog >= 1) { mission(b.team, `${d.n} online`, b.x, b.z, 'good'); if (b.type === 'saltworks') { const k = dockOf(b), p = nearestFree(k.x, k.z + side(b.team)), r = spawn('rake', b.team, p.x, p.z); r.home = b; } } return; }
  if (b.fix) { const c = d.cost * .25 * dt / 12; if (b.hp >= b.max) b.fix = false; else if (T.cr > c) { T.cr -= c; b.hp = Math.min(b.max, b.hp + b.max * dt / 12); } }
  if (d.wep && !T.low) {
    b.cd -= dt; if (!alive(b.tgt) || edist(b, b.tgt) > WEP[d.wep].range) b.tgt = null; if ((b.scan -= dt) < 0) { b.scan = .3; b.tgt = findTarget(b, WEP[d.wep].range); }
    if (b.tgt) { const a = Math.atan2(b.tgt.x - b.x, b.tgt.z - b.z); b.tur += clamp(angDiff(b.tur, a), -4 * dt, 4 * dt); if (b.cd <= 0 && Math.abs(angDiff(b.tur, a)) < .15) fire(b, b.tgt); }
  }
  if (b.q.length) {
    const u = DEF[b.q[0]]; b.qt += dt / u.time * (T.low ? .5 : 1);
    if (b.qt >= 1) { b.qt = 0; b.q.shift(); const s = side(b.team), p = u.fly ? { x: b.x, z: b.z } : nearestFree(b.x, b.z + s * (d.d / 2 + .9), u.pm), e = spawn(u.id, b.team, p.x, p.z, { rot: s > 0 ? 0 : Math.PI }); T.built++; const r = b.rally || { x: b.x + rand(-1.5, 1.5), z: b.z + s * (d.d / 2 + 3) }; if (u.jet) { homeOf(e, b); e.leg = 'park'; e.gnd = true; } if (u.jet ? b.rally : !u.load || b.rally) { go(e, r.x, r.z); e.ord = { t: 'move', x: r.x, z: r.z }; } mission(b.team, `${u.n} ready`, b.x, b.z); }
  }
}
function canPlace(team, d, x, z, gap = 0) {
  const f = foot(d, x, z); let lo = 9, hi = -9, open = 0;
  for (let j = -gap; j < d.d + gap; j++) for (let i = -gap; i < d.w + gap; i++) { const a = f.x0 + i, b = f.z0 + j, c = b * N + a; if (a < 2 || b < 2 || a > N - 3 || b > N - 3 || World.solid[c] !== (d.water ? 2 : 0)) return false; if (d.water) { open += World.deep[c]; if (team === G.ME && FOW.on.value && !FOW.seen[c]) return false; continue; } if (World.saltMax[c] && i >= 0 && j >= 0 && i < d.w && j < d.d) return false; if (team === G.ME && FOW.on.value && !FOW.seen[c]) return false; const h = hAt(a + .5, b + .5); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  if (d.water ? open < 6 : hi - lo > 1) return false;
  return E.some(e => e.team === team && e.bld && e.prog >= 1 && hyp(e.x - x, e.z - z) < (d.water ? (e.type === 'anchor' ? 24 : 12) : e.type === 'anchor' ? 13 : 8.5)) && !E.some(e => e.team !== team && !e.def.fly && !e.bld && Math.abs(e.x - x) < d.w / 2 + .5 && Math.abs(e.z - z) < d.d / 2 + .5);
}

// ---- Commands: the only way a player or the AI changes the world ----
const slots = []; for (let r = 0; slots.length < 220; r++) for (let a = 0; a < Math.max(1, r * 6); a++) slots.push([Math.sin(a / Math.max(1, r * 6) * 6.283) * r, Math.cos(a / Math.max(1, r * 6) * 6.283) * r]);
function exec(team, c) {
  const T = teams[team]; if (!T || G.ended || !c) return; const num = v => typeof v === 'number' && isFinite(v), pos = num(c.x) && num(c.z) ? { x: clamp(c.x, 1, N - 2), z: clamp(c.z, 1, N - 2) } : null;
  const own = (Array.isArray(c.ids) ? c.ids : []).map(i => byId.get(i)).filter(e => e && e.team === team && !e.def.deck);
  if (c.t === 'move' || c.t === 'amove') {
    if (!pos) return; const us = own.filter(e => !e.bld), gap = us.some(u => u.def.cls !== 'inf') ? 1.75 : .85;
    us.sort((a, b) => hyp(a.x - pos.x, a.z - pos.z) - hyp(b.x - pos.x, b.z - pos.z)).forEach((u, i) => { const s = slots[i % slots.length], p = u.def.fly ? { x: pos.x + s[0] * gap, z: pos.z + s[1] * gap } : nearestFree(pos.x + s[0] * (u.def.sea ? 2.6 : gap), pos.z + s[1] * (u.def.sea ? 2.6 : gap), u.def.pm, u.x, u.z, u.def.pm === 1 ? 0 : World.comp[cellOf(u.x, u.z)]); u.tgt = null; if (u.def.hold && u.cargo.length && passable(pos.x, pos.z, 0)) { u.ord = { t: 'land', ...pos }; go(u, p.x, p.z); return; } if (u.def.load) { const cell = cellOf(pos.x, pos.z); if (World.salt[cell] > 0) { u.ord = { t: 'harvest', ...pos }; u.cell = -1; u.back = false; u.scan = 0; return; } } u.ord = { t: c.t === 'amove' && u.def.wep ? 'amove' : 'move', ...p }; go(u, p.x, p.z); });
  } else if (c.t === 'attack') { const t = byId.get(c.id); if (t && foe(t.team, team)) own.forEach(u => { if (!u.bld && u.def.wep && canHit(WEP[u.def.wep], t)) { u.ord = { t: 'attack', e: t }; u.re = 0; } }); }
  else if (c.t === 'stop') own.forEach(u => { if (!u.bld) { halt(u); u.ord = null; u.tgt = null; } });
  else if (c.t === 'dock') { const b = byId.get(c.id); own.forEach(u => { if (u.def.jet && b && b.team === team && b.type === 'airfield') { u.ord = null; u.tgt = null; if (u.home !== b && !u.gnd && jetsAt(b).length < FIELD_CAP) homeOf(u, b); } if (u.def.load && b && b.team === team && b.type === 'saltworks') { u.home = b; u.ord = null; u.back = true; halt(u); } }); }
  else if (c.t === 'board') { const b = byId.get(c.id); if (b && b.team === team && b.def.hold) own.forEach(u => { if (!u.bld && !u.def.fly && !u.def.sea) { halt(u); u.ord = { t: 'board', e: b }; u.re = 0; u.cell = -1; } }); }
  else if (c.t === 'unload') own.forEach(u => { if (u.def.hold) { halt(u); u.ord = null; unload(u, u); } });
  else if (c.t === 'build') { const d = Object.prototype.hasOwnProperty.call(DEF, c.k) && DEF[c.k]; if (!d || !d.bld || d.hide || !pos) return; const p = snap(d, pos.x, pos.z); if (T.cr < d.cost || !reqOk(team, d) || (d.max && E.filter(e => e.team === team && e.type === c.k).length >= d.max) || !canPlace(team, d, p.x, p.z)) return mission(team, 'Cannot build there', p.x, p.z, 'bad'); T.cr -= d.cost; const b = spawn(c.k, team, p.x, p.z, { prog: 0 }); for (const u of E) if (!u.bld && !u.def.fly && World.solid[cellOf(u.x, u.z)] === 3) { const q = nearestFree(u.x, u.z, u.def.pm); u.x = q.x; u.z = q.z; } return b; }
  else if (c.t === 'train') { const d = Object.prototype.hasOwnProperty.call(DEF, c.k) && DEF[c.k]; if (!d || d.bld || d.hide || !reqOk(team, d)) return; if (T.cr < d.cost) return mission(team, 'Not enough salt', 0, 0, 'bad'); if (d.jet && fieldRoom(team) < 1) return mission(team, 'Airfields are full. Build another Airfield.', 0, 0, 'bad'); if (E.reduce((n, e) => n + (e.team === team && !e.def.deck ? (e.bld ? e.q.length : 1 + e.cargo.length) : 0), 0) >= UNIT_CAP(teams.length)) return mission(team, `Unit limit reached (${UNIT_CAP(teams.length)})`, 0, 0, 'bad'); const b = E.filter(e => e.team === team && makes(e.type, d) && e.prog >= 1 && e.q.length < 12).sort((a, b) => a.q.length - b.q.length)[0]; if (b) { T.cr -= d.cost; b.q.push(c.k); } }
  else if (c.t === 'untrain') { const b = E.filter(e => e.team === team && e.q.includes(c.k)).sort((a, b) => b.q.length - a.q.length)[0]; if (b) { const i = b.q.lastIndexOf(c.k); b.q.splice(i, 1); if (!i) b.qt = 0; T.cr += DEF[c.k].cost; } }
  else if (c.t === 'rally') own.forEach(b => { if (b.bld && pos) b.rally = pos; });
  else if (c.t === 'sell') own.forEach(b => { if (b.bld) { T.cr += b.def.cost * .5 * (b.hp / b.max); b.q.forEach(k => T.cr += DEF[k].cost); fx.puff(b.x, b.y + .5, b.z, 2, 14, [.8, .7, .65], .6); if (G.mp) G.ev.push([4, b.id]); removeEnt(b); } });
  else if (c.t === 'fix') own.forEach(b => { if (b.bld) b.fix = !b.fix; });
  else if (c.t === 'lance') { if (T.lance >= 1 && pos && hasB(team, 'sunlance')) { T.lance = 0; startLance(team, pos.x, pos.z); if (G.mp) G.ev.push([2, team, pos.x, pos.z]); } }
  else if (c.t === 'quit') { if (team === 0 || !teams.some(t => t.ai)) finish((teams.find(t => t.ally !== T.ally) || { ally: -1 }).ally); }
}
const LANCE_TIME = 180;
function startLance(team, x, z) { G.lances.push({ team, x, z, t: -3.2 }); const ours = !foe(team, G.ME); hooks.say(ours ? 'Siege Gun firing' : 'Siege Gun barrage incoming', x, z, ours ? 'good' : 'bad'); hooks.sound('charge'); }
function tickLance(dt) {
  G.lances = G.lances.filter(l => {
    l.t += dt; const y = hAt(l.x, l.z); if (l.t < 0) { ring(l.x, y + .15, l.z, 4.5, '#ff5a30', 1.2 + Math.sin(l.t * 14) * .6); return true; }
    // Nine heavy shells over three seconds. The first lands on the mark.
    l.n = l.n || 0; while (l.n < 9 && l.t >= l.n * .34) {
      const a = l.n * 2.4, q = l.n ? 1.2 + (l.n % 4) * .75 : 0, x = l.x + Math.sin(a) * q, z = l.z + Math.cos(a) * q, h = hAt(x, z); l.n++;
      fx.boom(x, h + .2, z, 2.3); fx.boom(x, h + .6, z, 1.3); fx.puff(x, h + .6, z, 2.6, 8, [.2, .17, .14], .7); fx.decal(x, z, 5); flash(x, h + 1, z, 12); hooks.sound('collapse', x, z); if (!REDUCE && hyp(x - cam.x, z - cam.z) < 34) cam.shake = Math.max(cam.shake, .4);
      if (G.auth) for (const e of [...E]) { if (aloft(e)) continue; const d = Math.max(0, hyp(e.x - x, e.z - z) - e.rad * .6); if (d < 3.2) hurt(e, 340 * (1 - d / 4.6), 'siege', null, l.team); }
    } return l.n < 9;
  });
}
function finish(win) { if (G.ended) return; G.ended = true; if (G.mp && G.auth) G.ev.push([5, win]); hooks.end(win); }

// ---- AI ----
const PLANS = ['turbine', 'saltworks', 'muster', 'drydock', 'turbine', 'sentry', 'saltworks', 'beacon', 'turbine', 'hailbox', 'sentry', 'roost', 'drydock', 'turbine', 'sentry', 'airfield', 'turbine', 'lab', 'turbine', 'sunlance', 'turbine', 'hailbox', 'sentry', 'saltworks', 'turbine', 'hailbox'];
// Used where the enemy can only be reached by sea or air.
const PLANS_SEA = ['turbine', 'saltworks', 'muster', 'slip', 'turbine', 'drydock', 'sentry', 'saltworks', 'beacon', 'turbine', 'hailbox', 'roost', 'wharf', 'turbine', 'airfield', 'turbine', 'sunlance', 'turbine', 'hailbox', 'sentry', 'turbine', 'roost'];
// The computer gives up on these if its base has no room for them.
const OPTIONAL = ['airfield', 'lab', 'wharf'];
const LEVELS = [{ n: 'Calm', eco: .75, first: 330, every: 170, wave: 5, think: 4 }, { n: 'Steady', eco: 1, first: 230, every: 125, wave: 7, think: 2 }, { n: 'Fierce', eco: 1.45, first: 150, every: 90, wave: 9, think: 1 }, { n: 'Brutal', eco: 2.1, first: 110, every: 65, wave: 11, think: .7 }];
function makeAI(l) { return { ...LEVELS[l], next: 1, wave: LEVELS[l].wave, at: LEVELS[l].first, alarm: -99 }; }
function aiAlarm(team, e, src) { const a = teams[team].ai; if (G.t - a.alarm < 4 || (!e.bld && e.type !== 'rake')) return; a.alarm = G.t; const ids = E.filter(u => u.team === team && u.def.wep && !u.bld && !u.raid && hyp(u.x - src.x, u.z - src.z) < 45).map(u => u.id); if (ids.length) exec(team, { t: 'amove', ids, x: src.x, z: src.z }); }
function aiThink(team, dt) {
  const T = teams[team], a = T.ai; if ((a.next -= dt) > 0) return; a.next = a.think;
  const mine = E.filter(e => e.team === team), cnt = k => mine.filter(e => e.type === k).length + mine.reduce((n, b) => n + b.q.filter(q => q === k).length, 0), home = mine.find(e => e.type === 'anchor') || mine.find(e => e.bld); if (!home) return;
  const en = E.filter(e => foe(e.team, team)), near = en.filter(e => e.bld).sort((p, q) => hyp(p.x - home.x, p.z - home.z) - hyp(q.x - home.x, q.z - home.z)), rival = near[0]; if (!rival) return; const isle = World.comp[cellOf(T.base.x, T.base.z)], building = mine.filter(e => e.bld && e.prog < 1).length;
  if (building < 2) {
    let want = null; if (T.use + 25 > T.pow && cnt('turbine')) want = 'turbine'; else { const have = {}; for (const k of World.linked ? PLANS : PLANS_SEA) { have[k] = (have[k] || 0) + 1; if (cnt(k) < have[k] && !(OPTIONAL.includes(k) && a.no && a.no[k] > 6)) { want = k; break; } } }
    if (World.sea && World.linked && want && cnt('saltworks') > 1 && !cnt('slip')) want = 'slip';
    const d = want && DEF[want]; a.save = 0; if (d && reqOk(team, d)) { if (T.cr >= d.cost) {
      const def = !!d.wep; for (let i = 0; i < (d.water ? 220 : 60); i++) { const dir = Math.atan2(rival.x - home.x, rival.z - home.z), an = def ? dir + rand(-1, 1) : rand(6.283), r = d.water ? rand(13, 23) : def ? rand(7, 12) : rand(4, 5 + i * .15); let bx = home.x, bz = home.z; if (want === 'saltworks') { const f = World.fields.filter(f => World.comp[cellOf(f.x, f.z)] === isle).sort((p, q) => hyp(p.x - home.x, p.z - home.z) - hyp(q.x - home.x, q.z - home.z))[cnt('saltworks') % 2]; const l = hyp(f.x - bx, f.z - bz), k = Math.min(9, l - 6); bx += (f.x - bx) / l * k; bz += (f.z - bz) / l * k; } const rr = want === 'saltworks' ? rand(0, 1 + i * .12) : r, p = snap(d, bx + Math.sin(an) * rr, bz + Math.cos(an) * rr); if (canPlace(team, d, p.x, p.z, d.water || want === 'airfield' ? 0 : 1)) { exec(team, { t: 'build', k: want, ...p }); break; } if (i === (d.water ? 219 : 59)) { a.no = a.no || {}; a.no[want] = (a.no[want] || 0) + 1; } }
    } else a.save = d.cost; }
  }
  for (const b of mine) if (b.bld && b.hp < b.max * .7 && !b.fix && T.cr > 300) b.fix = true;
  const spare = T.cr - (a.save > 1500 ? (mine.length > 34 ? a.save * .9 : 0) : a.save ? Math.min(a.save, 900) * .6 : 0), works = cnt('saltworks'), q = k => mine.filter(b => b.type === k && b.q.length < 2).length;
  if (works && cnt('rake') < Math.min(6, works * 2) && q('drydock') && spare > 1200) exec(team, { t: 'train', k: 'rake' });
  else {
    const ground = mine.filter(e => !e.bld && e.def.wep && !e.def.pm && !e.def.fly).length, hold = !World.linked && ground > 9;
    if (q('wharf') && spare > 1500 && Math.random() < .5) { const k = cnt('sub') < 3 && cnt('sub') <= cnt('carrier') ? 'sub' : cnt('carrier') < 3 ? 'carrier' : null; if (k && spare > DEF[k].cost) exec(team, { t: 'train', k }); }
    if (q('slip') && spare > 600) { const r = Math.random(); exec(team, { t: 'train', k: r < .35 ? 'cutter' : r < .75 || !hasB(team, 'beacon') ? 'warden' : 'thunder' }); }
    if (q('muster') && !hold && spare > 500) exec(team, { t: 'train', k: Math.random() < .5 ? 'wader' : 'piercer' });
    if (hold) { if (q('drydock') && spare > 1400 && cnt('skimmer') < 5) exec(team, { t: 'train', k: 'skimmer' }); }
    else if (q('drydock') && spare > 2600 && hasB(team, 'lab') && Math.random() < .5) exec(team, { t: 'train', k: cnt('salvo') < 4 && Math.random() < .4 ? 'salvo' : 'mammoth' });
    else if (q('drydock') && spare > 1000) { const r = Math.random(); exec(team, { t: 'train', k: r < .6 ? 'bulwark' : r < .75 ? 'skimmer' : r < .93 && hasB(team, 'beacon') ? 'strider' : cnt('mender') < 2 ? 'mender' : 'bulwark' }); }
    if (q('roost') && spare > 1500 && cnt('kestrel') < 8) exec(team, { t: 'train', k: 'kestrel' });
    if (q('airfield') && spare > 1900 && fieldRoom(team) > 0) exec(team, { t: 'train', k: cnt('falcon') <= cnt('bomber') ? 'falcon' : 'bomber' });
  }
  const army = mine.filter(e => !e.bld && e.def.wep && !e.def.deck && (World.linked || e.def.pm || e.def.fly)), idle = army.filter(u => !u.raid);
  if (G.t > a.at && idle.length >= a.wave) { a.at = G.t + a.every; a.wave = Math.min(34, a.wave * 1.3 + 1); const t = near, goal = t[(Math.random() * Math.min(3, t.length)) | 0]; if (goal) { idle.forEach(u => u.raid = 1); exec(team, { t: 'amove', ids: idle.map(u => u.id), x: goal.x, z: goal.z }); } }
  const lost = army.filter(u => u.raid && !u.ord && !u.tgt && !u.path && !u.want); if (lost.length) { const g = en.filter(e => e.bld).sort((p, q) => hyp(p.x - lost[0].x, p.z - lost[0].z) - hyp(q.x - lost[0].x, q.z - lost[0].z))[0]; if (g) exec(team, { t: 'amove', ids: lost.map(u => u.id), x: g.x, z: g.z }); }
  if (T.lance >= 1) { const b = en.filter(e => e.bld); let best = null, bs = -1; for (const e of b) { const s = b.reduce((n, o) => n + (hyp(o.x - e.x, o.z - e.z) < 4.5 ? o.def.cost : 0), 0); if (s > bs) { bs = s; best = e; } } if (best) exec(team, { t: 'lance', x: best.x, z: best.z }); }
}

// ---- Match ----
// cfg: { map, rot, pl: [{ a: alliance, d: AI level or -1 for a person }] }. Player 0 hosts; in two-player, player 1 is the guest.
function resetMatch(cfg, o) {
  for (const e of E) R3.ents.remove(e.m); E = []; byId = new Map(); shots = []; pathQ = []; Object.assign(G, { t: 0, on: true, ended: false, nid: 1, ev: [], lances: [], auth: o.auth, ME: o.me, mp: o.mp, cfg }); G.saltEv.clear();
  genWorld(cfg.map); hHead = new Int32Array(NN); FOW.size(); buildTerrain(); clearFx();
  teams = cfg.pl.map(p => ({ ...newTeam(), ally: p.a, human: p.d < 0 })); G.solo = new Set(cfg.pl.map(p => p.a)).size < 2; fund();
  // Allies start next to each other, and everyone is spread as evenly as the map allows.
  const P = World.bases.length, n = teams.length; teams.map((t, i) => i).sort((a, b) => teams[a].ally - teams[b].ally || a - b).forEach((t, k) => { const b = World.bases[(cfg.rot + Math.floor(k * P / n)) % P]; teams[t].base = b; teams[t].face = b.z > HALF ? 1 : -1; });
  if (o.auth) {
    teams.forEach((T, t) => {
      const b = T.base, a = Math.atan2(HALF - b.x, HALF - b.z), put = (k, f, s) => { const p = nearestFree(b.x + Math.sin(a) * f + Math.cos(a) * s, b.z + Math.cos(a) * f - Math.sin(a) * s, 0); spawn(k, t, p.x, p.z); };
      spawn('anchor', t, b.x, b.z); for (let i = 0; i < 4; i++) put('wader', 5.4, -1.2 + i * .8); put('bulwark', 4.6, 3.2); put('skimmer', 4.6, -3.2); if (cfg.pl[t].d >= 0) T.ai = makeAI(cfg.pl[t].d);
    }); tickPower();
  }
}
// Sandbox: people never run out of money. Computer players keep the normal rules.
const UNLIMITED = 999999;
function fund() { if (G.cfg.sb) for (const T of teams) if (T.human) T.cr = UNLIMITED; }
function tickPower() { fund();  teams.forEach((T, t) => { let p = 0, u = 0; for (const e of E) if (e.team === t && e.bld && e.prog >= 1) { p += (e.def.pow || 0) * (.5 + .5 * e.hp / e.max); u += e.def.use || 0; } const low = u > p; if (low && !T.low) mission(t, 'Low power. Build a Wind Turbine.', 0, 0, 'bad'); Object.assign(T, { pow: Math.round(p), use: u, low }); }); }
// A player with no buildings is out. The match ends when one alliance is left, or when no person is.
function checkOut() {
  teams.forEach((T, t) => { if (T.out || E.some(e => e.team === t && e.bld)) return; T.out = true; T.ai = null; for (const e of E.filter(e => e.team === t)) kill(e); teams.forEach((q, i) => { if (q.human && i !== t) { mission(i, `${teams[t].human ? 'A player' : `The ${COL_NAME[t]} army`} is defeated`, 0, 0, foe(i, t) ? 'good' : 'bad'); } }); });
  const left = [...new Set(teams.filter(t => !t.out).map(t => t.ally))]; if (left.length < (G.solo ? 1 : 2)) finish(left[0] ?? -1); else if (teams.some(t => t.human) && !teams.some(t => t.human && !t.out)) finish(left[0]);
}
let powT = 0, winT = 0;
function simStep(dt) {
  G.t += dt; if ((powT -= dt) < 0) { powT = .25; tickPower(); }
  for (let t = 0; t < teams.length; t++) { const T = teams[t]; if (T.out) continue; if (T.ai) aiThink(t, dt); if (hasB(t, 'sunlance') && !T.low && T.lance < 1) { T.lance = Math.min(1, T.lance + dt / LANCE_TIME); if (T.lance >= 1) mission(t, 'Siege Gun ready', 0, 0, 'good'); } }
  tickPaths(); for (const e of [...E]) if (!e.dead) e.bld ? updBld(e, dt) : updUnit(e, dt); separate();
  if ((winT -= dt) < 0) { winT = 1; checkOut(); if (G.ended) return; for (const [c] of R3.slot) if (World.salt[c] < World.saltMax[c] * .9 && Math.random() < .06) { World.salt[c] += 9; G.saltEv.add(c); if (Math.random() < .3) drawSalt(c); } }
}

// ---- Fog and visuals shared by host and guest ----
let fogT = 0;
function tickFog(dt) {
  if ((fogT -= dt) < 0) { fogT = .18; const { vis, seen } = FOW; const sky = E.some(e => e.type === 'uplink' && e.prog >= 1 && !foe(e.team, G.ME) && !teams[e.team].low); vis.fill(sky ? 1 : 0); if (sky) seen.fill(1); else for (const e of E) { if (foe(e.team, G.ME)) continue; const r = e.prog < 1 ? 3 : e.def.see, cx = e.x | 0, cz = e.z | 0, R = Math.ceil(r); for (let j = -R; j <= R; j++) { const z = cz + j; if (z < 0 || z >= N) continue; const w = Math.sqrt(Math.max(0, r * r - j * j)) | 0; for (let x = Math.max(0, cx - w); x <= Math.min(N - 1, cx + w); x++) { vis[z * N + x] = 1; seen[z * N + x] = 1; } } } for (const e of E) if (e.bld && foe(e.team, G.ME) && vis[cellOf(e.x, e.z)]) e.spot = true; }
  FOW.blend(1 - Math.exp(-dt * 7));
}
// Parked planes stand on the concrete or the ship's deck, not on what is under it.
function fieldY(u) { let y = hAt(u.x, u.z) + .1; for (const b of E) if (u.def.deck ? b.def.wing && hyp(b.x - u.x, b.z - u.z) < 2.6 : b.type === 'airfield' && Math.abs(b.x - u.x) < 3.4 && Math.abs(b.z - u.z) < 2.4) y = b.y + (u.def.deck ? .8 : .13); return y; }
function animate(dt) {
  const t = TIME.value, boltK = [];
  for (const e of E) {
    const m = e.m, n = m.nodes, d = e.def, show = seenBy(e); m.visible = show; if (!show) continue;
    e.recoil *= Math.exp(-dt * 9);
    if (d.bld) {
      const T = teams[e.team], live = e.prog >= 1; m.position.set(e.x, e.y - (1 - e.prog) * d.h, e.z); m.rotation.y = e.rot; if (!live && Math.random() < dt * 14) fx.puff(e.x + rand(-.5, .5) * d.w, e.y + .2, e.z + rand(-.5, .5) * d.d, .8, 1, [.62, .55, .45], .5);
      if (n.rotor) { n.rotor.rotation.z += dt * 2.2 * live; } if (n.spin && !T.low) n.spin.rotation.y += dt * (e.type === 'sunlance' ? 0 : 1) * live; if (n.crane) n.crane.position.z = e.q.length ? Math.sin(t * 1.4) * .8 : lerp(n.crane.position.z, -.6, dt); if (n.turret) { n.turret.rotation.y = e.tur - e.rot; n.turret.position.y = (e.type === 'sentry' ? .68 : .64) - (T.low ? .1 : 0); }
      if (live && e.hp < e.max * .6 && Math.random() < dt * 6) { fx.puff(e.x + Math.sin(e.id) * d.w * .25, e.y + d.h * .5, e.z + Math.cos(e.id) * d.d * .25, .9, 1, [.1, .08, .09], .6); if (e.hp < e.max * .35) FX.fire.put(e.x + Math.sin(e.id) * d.w * .25, e.y + d.h * .45, e.z + Math.cos(e.id) * d.d * .25, 0, 1.6, 0, .5, .9, .2, 4, 1.4, .3, .8); }
      if (live && e.type === 'saltworks' && Math.random() < dt * 4) { const s = side(e.team); fx.puff(e.x + 1.55 * -s * -1, e.y + 2.9, e.z - .8 * s, .55, 1, [.9, .86, .88], .35); } if (e.fix && Math.random() < dt * 8) fx.spark(e.x + rand(-.5, .5) * d.w, e.y + rand(.5, 2), e.z + rand(-.5, .5) * d.d, 2, 2, [1, 4, 3]);
      continue;
    }
    const g = d.jet ? (e.gnd ? fieldY(e) : 5.6) : d.sub ? WATER_Y - (e.hid ? .2 : .02) : d.fly ? 4.6 + Math.sin(t * 1.5 + e.id) * .15 : d.sea ? WATER_Y + Math.sin(t * 1.3 + e.id) * .03 : d.hover ? Math.max(hAt(e.x, e.z), WATER_Y - .22) : hAt(e.x, e.z); e.y += d.jet ? (d.deck && e.gnd ? g - e.y : clamp(g - e.y, -5.5 * dt, 4 * dt)) : (g - e.y) * Math.min(1, dt * (d.sub ? 2 : 12)); m.position.set(e.x, e.y, e.z); m.rotation.order = 'YXZ'; m.rotation.y = e.rot;
    if (d.jet) {
      const turn = dt > 0 ? clamp(angDiff(e.pr ?? e.rot, e.rot) / dt, -3, 3) : 0; e.pr = e.rot; e.bank = lerp(e.bank || 0, e.gnd ? 0 : -turn * .34, Math.min(1, dt * 5)); m.rotation.z = e.bank; m.rotation.x = lerp(m.rotation.x, e.gnd ? 0 : clamp((e.y - g) * .08, -.35, .2), Math.min(1, dt * 4));
      if (!e.gnd && Math.random() < dt * 40) { const s = Math.sin(e.rot), c = Math.cos(e.rot), w = e.type === 'bomber' ? .34 : 0, k = Math.random() < .5 ? -w : w, L = d.deck ? .6 : 1.05; FX.fire.put(e.x - s * L + c * k, e.y + .34, e.z - c * L - s * k, -s * 2, 0, -c * 2, .12, .16, .03, 3, 1.7, .7, .7); FX.smoke.put(e.x - s * (L + .25) + c * k, e.y + .34, e.z - c * (L + .25) - s * k, 0, .05, 0, .8, .09, .35, .8, .82, .84, .16); }
    } else if (d.fly) { m.rotation.x = lerp(m.rotation.x, e.mv ? .22 : 0, dt * 4); n.rotorL.rotation.y += dt * 34; n.rotorR.rotation.x -= dt * 40; }
    else if (d.sea) { m.rotation.z = Math.sin(t * .9 + e.id) * .025; m.rotation.x = Math.sin(t * .7 + e.id * 2) * .015 - e.recoil * .02; if (e.mv && Math.random() < dt * 26) { const k = Math.random() < .5 ? -1 : 1, L = e.rad * 1.5; FX.smoke.put(e.x - Math.sin(e.rot) * L + Math.cos(e.rot) * k * .3, WATER_Y + .08, e.z - Math.cos(e.rot) * L - Math.sin(e.rot) * k * .3, Math.cos(e.rot) * k * .5, .05, -Math.sin(e.rot) * k * .5, 1.5, .35, 1.5, .8, .86, .88, .35); } }
    else if (d.cls === 'veh') { const s = Math.sin(e.rot) * .8, c = Math.cos(e.rot) * .8, p = Math.atan2(hAt(e.x - s, e.z - c) - hAt(e.x + s, e.z + c), 1.6), r = Math.atan2(hAt(e.x + c, e.z - s) - hAt(e.x - c, e.z + s), 1.6); m.rotation.x = lerp(m.rotation.x, clamp(p, -.5, .5) - e.recoil * .04, Math.min(1, dt * 8)); m.rotation.z = lerp(m.rotation.z, clamp(r, -.5, .5), Math.min(1, dt * 8)); }
    if (e.mv) e.anim += dt * d.spd * 3.6;
    if (n.legL) { const a = e.mv ? Math.sin(e.anim) * .7 : 0; n.legL.rotation.x = a; n.legR.rotation.x = -a; n.body.position.y = e.mv ? Math.abs(Math.cos(e.anim)) * .05 : 0; n.body.rotation.x = -e.recoil * .12; }
    if (n.leg0) for (let i = 0; i < 4; i++) { const a = e.anim * .55 + (i === 0 || i === 3 ? 0 : Math.PI); n['leg' + i].rotation.x = e.mv ? -Math.max(0, Math.sin(a)) * .3 : 0; n['leg' + i].rotation.y = [.7, -.7, 2.44, -2.44][i] + (e.mv ? Math.cos(a) * .22 : 0); }
    if (n.turret) { n.turret.rotation.y = d.heal ? Math.sin(t * .6) * .5 + Math.PI : e.tur - e.rot; if (e.type === 'bulwark' || e.type === 'mammoth') n.turret.position.z = -.05 - e.recoil * .07; }
    if (d.hold) { n.load.visible = e.load > 10; n.load.scale.y = .6 + e.load / 900; }
    if (n.drum) { if (e.mine) { n.drum.rotation.x += dt * 9; if (Math.random() < dt * 16) FX.fire.put(e.x + Math.sin(e.rot) * 1.8 + rand(-.6, .6), e.y + .3, e.z + Math.cos(e.rot) * 1.8 + rand(-.6, .6), rand(-1, 1), rand(1, 3), rand(-1, 1), .5, .16, .05, .8, .8, .76, 1, 6); } n.load.scale.y = .05 + e.load / d.load; n.load.visible = e.load > 10; }
    if (e.mv && d.cls === 'veh' && Math.random() < dt * 7) { const wet = World.solid[cellOf(e.x, e.z)] === 2; FX.smoke.put(e.x - Math.sin(e.rot) * .9 + rand(-.5, .5), e.y + .1, e.z - Math.cos(e.rot) * .9 + rand(-.5, .5), 0, .4, 0, 1.1, .3, 1.3, ...(wet ? [.75, .8, .82] : [.5, .43, .33]), .28); }
    if (e.hp < e.max * .4 && d.cls !== 'inf' && Math.random() < dt * 7) fx.puff(e.x, e.y + .7, e.z, .5, 1, [.1, .08, .09], .55);
  }
  let k = 0; for (const s of shots) { if (!s.vis || k > 399 || s.px === undefined) continue; const dx = s.x - s.px, dy = s.y - s.py, dz = s.z - s.pz, l = Math.hypot(dx, dy, dz) || 1, sh = s.w.kind === 'shell', len = s.w.trail ? .34 : sh ? .9 : .6, w = s.w.trail ? .11 : sh ? .07 : .04; _q.setFromUnitVectors(_v.set(0, 0, 1), _s.set(dx / l, dy / l, dz / l)); FX.bolt.setMatrixAt(k, _m.compose(_v.set(s.x, s.y, s.z), _q, _s.set(w, w, len))); FX.bolt.setColorAt(k++, sh ? _c.setRGB(7, 4, 1.4) : s.w.trail ? _c.setRGB(6, 3, 1) : _c.setRGB(7, 4.6, 1.6)); }
  FX.bolt.count = k; FX.bolt.instanceMatrix.needsUpdate = true; FX.bolt.instanceColor.needsUpdate = true;
}
