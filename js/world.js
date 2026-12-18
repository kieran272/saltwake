// Maps, world generation, terrain sampling and pathfinding. No rendering here.
let N = 112, NN = N * N, HALF = N / 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hyp = (x, z) => Math.sqrt(x * x + z * z);
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
function makeRng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// size: cells per side. pos: start positions. kind: filter in the menu.
// water: lakes (ponds), isles (one island each), ring (central sea), spokes (land bridges), coast (sea all round), none.
const MAPS = [
  { n: 'Two Meadows', kind: 'land', size: 112, pos: 2, water: 'lakes', biome: 'grass', hills: 0, seed: 1017 },
  { n: 'Quarry Road', kind: 'land', size: 96, pos: 2, water: 'none', biome: 'desert', hills: .03, seed: 12 },
  { n: 'Frost Hollow', kind: 'land', size: 112, pos: 2, water: 'lakes', biome: 'snow', hills: .02, seed: 223 },
  { n: 'Three Farms', kind: 'land', size: 128, pos: 3, water: 'lakes', biome: 'autumn', hills: 0, seed: 437 },
  { n: 'Four Winds', kind: 'land', size: 128, pos: 4, water: 'lakes', biome: 'grass', hills: 0, seed: 445 },
  { n: 'Dry Basin', kind: 'land', size: 136, pos: 4, water: 'none', biome: 'desert', hills: .01, seed: 52 },
  { n: 'Timberline', kind: 'land', size: 144, pos: 4, water: 'lakes', biome: 'snow', hills: .03, seed: 366 },
  { n: 'Harvest Plain', kind: 'land', size: 152, pos: 6, water: 'none', biome: 'autumn', hills: -.02, seed: 71 },
  { n: 'Grand Steppe', kind: 'land', size: 176, pos: 8, water: 'lakes', biome: 'grass', hills: -.02, seed: 388 },
  { n: 'Mill Street', kind: 'city', size: 96, pos: 2, water: 'none', biome: 'grass', city: 1, seed: 102 },
  { n: 'Old Quarter', kind: 'city', size: 120, pos: 2, water: 'none', biome: 'autumn', city: 1, seed: 113 },
  { n: 'Ring Road', kind: 'city', size: 128, pos: 4, water: 'none', biome: 'grass', city: 1, seed: 124 },
  { n: 'Winter District', kind: 'city', size: 144, pos: 4, water: 'none', biome: 'snow', city: 1, seed: 135 },
  { n: 'Dockside', kind: 'city', size: 144, pos: 4, water: 'ring', biome: 'grass', city: 1, seed: 146 },
  { n: 'Sandstone Blocks', kind: 'city', size: 152, pos: 6, water: 'none', biome: 'desert', city: 1, seed: 157 },
  { n: 'Metropolis', kind: 'city', size: 176, pos: 8, water: 'none', biome: 'grass', city: 1, seed: 168 },
  { n: 'Narrow Strait', kind: 'sea', size: 112, pos: 2, water: 'isles', biome: 'grass', seed: 201 },
  { n: 'Causeway', kind: 'sea', size: 120, pos: 2, water: 'spokes', biome: 'autumn', seed: 212 },
  { n: 'Trident Bay', kind: 'sea', size: 136, pos: 3, water: 'isles', biome: 'desert', seed: 223 },
  { n: 'Inland Sea', kind: 'sea', size: 136, pos: 4, water: 'ring', biome: 'grass', seed: 234 },
  { n: 'Four Harbours', kind: 'sea', size: 144, pos: 4, water: 'isles', biome: 'grass', seed: 245 },
  { n: 'Ice Coast', kind: 'sea', size: 152, pos: 4, water: 'coast', biome: 'snow', seed: 256 },
  { n: 'Crossing Point', kind: 'sea', size: 152, pos: 6, water: 'spokes', biome: 'grass', seed: 368 },
  { n: 'Archipelago', kind: 'sea', size: 176, pos: 8, water: 'isles', biome: 'desert', seed: 278 },
];
const isSea = m => ['isles', 'ring', 'spokes', 'coast'].includes(m.water);

// Height field covers a margin outside the playable map.
const HSTEP = 0.75, WATER_Y = -0.42;
let HG = 0, HORG = 0;

const World = { seed: 0, def: MAPS[0], sea: false, linked: true, bases: [], fields: [], wrecks: [], blocks: [] };
const PF = { id: 0 };
function setSize(n) {
  if (HG && n === N) return;
  N = n; NN = n * n; HALF = n / 2; HG = Math.round((n + 80) / HSTEP) + 1; HORG = HALF - (HG - 1) * HSTEP / 2;
  Object.assign(World, {
    height: new Float32Array(HG * HG), mesa: new Float32Array(HG * HG), pool: new Float32Array(HG * HG),
    solid: new Uint8Array(NN),       // 0 free, 1 rock or city block, 2 water, 3 building
    deep: new Uint8Array(NN),        // open water wide enough for ships
    comp: new Int16Array(NN),        // which connected piece of land or sea a cell belongs to
    salt: new Float32Array(NN), saltMax: new Float32Array(NN),
  });
  Object.assign(PF, { g: new Float32Array(NN), f: new Float32Array(NN), from: new Int32Array(NN), st: new Int32Array(NN), done: new Int32Array(NN), id: 0, heap: new Int32Array(NN * 8) });
}

const cellOf = (x, z) => (z | 0) * N + (x | 0);
const inMap = (x, z) => x >= 1 && z >= 1 && x < N - 1 && z < N - 1;
// mode: 0 land, 1 amphibious, 2 ship
const passable = (x, z, mode) => {
  if (!inMap(x, z)) return false;
  const c = cellOf(x, z), s = World.solid[c];
  return mode === 2 ? s === 2 && World.deep[c] === 1 : s === 0 || (!!mode && s === 2);
};

function hAt(x, z) {
  const fx = clamp((x - HORG) / HSTEP, 0, HG - 1.001), fz = clamp((z - HORG) / HSTEP, 0, HG - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, H = World.height, k = j * HG + i;
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + HG] * (1 - u) + H[k + HG + 1] * u) * v;
}

// Where everything sits on a map, plus functions for hills and water. Also used to draw menu previews.
const BLOCK = 14;   // city grid: 10 cells of buildings, 4 of street
function layout(def, seed) {
  const n = def.size, H = n / 2, P = def.pos, S = Math.PI * 2 / P, A0 = -Math.PI * .75, at = (a, r) => ({ x: H + Math.cos(a) * r, z: H + Math.sin(a) * r });
  const rb = def.water === 'coast' ? H * .62 : P === 2 || P === 4 ? H * 1.41421 - 28.3 : H - 18, ang = Array.from({ length: P }, (_, i) => A0 + i * S), bases = ang.map(a => at(a, rb));
  // Value noise from a shuffled table, which is several times faster than hashing.
  const T = new Uint8Array(512), V = new Float32Array(256), rg = makeRng(seed * 7 + 3); for (let i = 0; i < 256; i++) { T[i] = i; V[i] = rg(); } for (let i = 255; i > 0; i--) { const j = rg() * (i + 1) | 0, t = T[i]; T[i] = T[j]; T[j] = t; } T.copyWithin(256, 0, 256);
  const hsh = (i, j, s) => V[T[T[(i + s * 37) & 255] + (j & 255)]];
  const vn = (x, z, s) => {
    const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), p = T[(i + s * 37) & 255], q = T[(i + 1 + s * 37) & 255], c = j & 255, d = (j + 1) & 255;
    const k = V[T[p + c]], l = V[T[p + d]]; return (k + (V[T[q + c]] - k) * a) * (1 - b) + (l + (V[T[q + d]] - l) * a) * b;
  };
  const fbm = (x, z, s) => vn(x, z, s) * .55 + vn(x * 2.1, z * 2.1, s + 1) * .29 + vn(x * 4.3, z * 4.3, s + 2) * .16;
  // Every start position gets the same terrain, turned round the centre.
  const sym = (x, z, f, s) => {
    const r = hyp(x - H, z - H); let t = (Math.atan2(z - H, x - H) - A0 + S / 2) % S; if (t < 0) t += S;
    const b = Math.min(S * .5, 8 / Math.max(r, .01)), w = sstep(0, b, t), q = a => fbm((H + Math.cos(a) * r) * f, (H + Math.sin(a) * r) * f, s);
    return (w > 0 ? q(t + A0 - S / 2) * w : 0) + (w < 1 ? q(t + A0 + S / 2) * (1 - w) : 0);
  };

  const fields = [], addF = (p, r) => { if (p.x > 8 && p.z > 8 && p.x < n - 8 && p.z < n - 8 && fields.every(f => hyp(f.x - p.x, f.z - p.z) > f.r + r) && bases.every(b => hyp(b.x - p.x, b.z - p.z) > r + 5)) fields.push({ x: p.x, z: p.z, r }); };
  const isles = def.water === 'isles', ring = def.water === 'ring', spokes = def.water === 'spokes', coast = def.water === 'coast', sea = isles || ring || spokes || coast;
  bases.forEach((b, i) => { const a = ang[i] + Math.PI, o = (k, d) => ({ x: b.x + Math.cos(a + k) * d, z: b.z + Math.sin(a + k) * d }); if (isles) { addF(o(1.1, 13), 4.6); addF(o(-1.1, 13), 4.6); addF(o(0, 13.5), 4.2); } else { addF(o(1, 16.5), 4.6); addF(o(-1, 16.5), 4.4); } });
  if (!isles) ang.forEach(a => { if (ring) addF(at(a + S / 2, Math.min(rb, H - 10)), 4.6); else if (spokes) addF(at(a, rb * .44), 4.2); else { addF(at(a + S / 2, H * (coast ? .36 : .6)), def.city ? 3.8 : 4.8); if (P < 6 && !coast && !def.city) addF(at(a, H * .32), 4.2); } });
  if (!isles && !ring) addF({ x: H, z: H }, 5);

  const wrecks = []; if (!def.city && !sea && P < 6) ang.forEach(a => { const p = at(a + S * .27, H * .66); if (fields.every(f => hyp(f.x - p.x, f.z - p.z) > f.r + 8) && bases.every(b => hyp(b.x - p.x, b.z - p.z) > 24)) wrecks.push({ ...p, a: 1.2 - a }); });
  const clear = [...bases.map(b => ({ ...b, r: isles ? 16 : 17 })), ...fields.map(f => ({ x: f.x, z: f.z, r: f.r + 2.5 })), ...wrecks.map(w => ({ ...w, r: 8 }))];
  const open = (x, z, w) => { let c = 1; for (const s of clear) { const a = x - s.x, b = z - s.z, d = a * a + b * b, e = s.r + w; if (d < e * e) c = Math.min(c, sstep(s.r, e, Math.sqrt(d))); } return c; };

  const water = (x, z, m, out) => {
    if (def.water === 'none') return 0;
    if (!sea) return sstep(.63, .68, sym(x, z, .05, 17) - (1 - open(x, z, 7)) * .5 - sstep(0, 3, out) * .5 - sstep(.5, .56, m) * .4);
    const r = hyp(x - H, z - H), w = sym(x, z, .06, 23) - .5; let p;
    if (isles) { let d = r - 8; bases.forEach((b, i) => { const q = at(ang[i] + S / 2, rb * (P === 2 ? .8 : .62)); d = Math.min(d, hyp(x - b.x, z - b.z) - 20, hyp(x - q.x, z - q.z) - 6); }); p = sstep(0, 2.5, d + w * 15); }
    else if (ring) p = Math.min(1 - sstep(-1.5, 1.5, r - rb + 17 + w * 12), sstep(6, 9, r + w * 8));
    else if (coast) p = sstep(-1.5, 1.5, r - rb - 15 + w * 12);
    else { let d = r - 15; for (const a of ang) { const u = (x - H) * Math.cos(a) + (z - H) * Math.sin(a); if (u > 0) d = Math.min(d, Math.abs((z - H) * Math.cos(a) - (x - H) * Math.sin(a)) - 12); } p = sstep(0, 2.5, d + w * 13); }
    return Math.min(p, open(x, z, 4));
  };
  const at2 = (x, z) => {
    const out = Math.max(0, -x, -z, x - n, z - n); let m = 0;
    if (!def.city) m = sym(x, z, .062, 3) - (1 - open(x, z, 7)) * .5 + sstep(-2, 12, out) * .4 + (def.hills || 0);
    const p = water(x, z, m, out); if (sea) m -= p * .7 + (out > 0 ? .4 : 0) - .02;
    return { m: sstep(.592, .628, m), p, out };
  };

  // City blocks: buildings, walled parks (both block movement) or open squares.
  const blocks = []; if (def.city) for (let i = -10; i < 10; i++) for (let j = -10; j < 10; j++) {
    const x = H + (i + .5) * BLOCK, z = H + (j + .5) * BLOCK; if (Math.min(x, z) < -22 || Math.max(x, z) > n + 22) continue;
    const a = Math.abs(i + .5), b = Math.abs(j + .5), h = hsh(Math.min(a, b) * 2, Math.max(a, b) * 2, 61), gap = s => hyp(Math.max(0, Math.abs(x - s.x) - 5), Math.max(0, Math.abs(z - s.z) - 5));
    if (bases.some(s => gap(s) < 12.5) || fields.some(f => gap(f) < f.r + .6)) continue;
    if (sea) { let wet = 0; for (let u = -6; u <= 6; u += 2) for (let v = -6; v <= 6; v += 2) wet = Math.max(wet, at2(x + u, z + v).p); if (wet > .02) continue; }
    blocks.push({ x, z, t: h < .12 ? 'park' : h < .18 ? 'square' : 'build', h });
  }
  return { bases, fields, wrecks, blocks, sea, open, at: at2, fbm, sym, rb };
}

function genWorld(map) {
  const def = World.def = MAPS[map] || MAPS[0]; setSize(def.size);
  for (let tries = 0; tries < 40; tries++) { World.tries = tries; if (tryWorld(def, def.seed + tries * 101)) return true; } return false;
}

function tryWorld(def, seed) {
  const L = layout(def, seed), { bases, fields } = L; World.seed = seed; World.noise = L.fbm; World.sea = L.sea; Object.assign(World, { bases, fields, wrecks: L.wrecks, blocks: L.blocks, grid: new Map(L.blocks.map(b => [Math.floor((b.x - HALF) / BLOCK) + ',' + Math.floor((b.z - HALF) / BLOCK), b])) });
  for (let j = 0; j < HG; j++) for (let i = 0; i < HG; i++) {
    const x = HORG + i * HSTEP, z = HORG + j * HSTEP, k = j * HG + i, { m, p, out } = L.at(x, z); let flat = 1; for (const b of bases) flat = Math.min(flat, sstep(12, 26, hyp(x - b.x, z - b.z)));
    World.mesa[k] = m; World.pool[k] = p;
    const und = def.city ? 0 : (L.sym(x, z, .11, 31) - .35) * 1.5 * (.12 + .88 * flat) * (L.sea ? .6 : 1);
    const step = m > 0 ? Math.round(L.fbm(x * .05, z * .05, 47) * 5) / 5 : 0;
    World.height[k] = und * (1 - p) + (m > 0 ? m * (2.6 + step * 3.2 + L.fbm(x * .35, z * .35, 51) * 1.1) : 0) - p * (L.sea ? 2 : 1.5) + (def.city || L.sea ? 0 : sstep(6, 40, out) * 5);
  }

  const { solid, deep, comp, salt, saltMax } = World;
  solid.fill(0); deep.fill(0); comp.fill(0); salt.fill(0); saltMax.fill(0);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = Math.round((x + .5 - HORG) / HSTEP), j = Math.round((z + .5 - HORG) / HSTEP), k = j * HG + i, c = z * N + x;
    if (World.mesa[k] > .06) solid[c] = 1; else if (World.pool[k] > .22) solid[c] = 2;
  }
  for (const b of World.blocks) if (b.t !== 'square') for (let z = -5; z < 5; z++) for (let x = -5; x < 5; x++) { const a = b.x + x, d = b.z + z; if (a >= 0 && d >= 0 && a < N && d < N) solid[cellOf(a, d)] = 1; }
  for (const w of World.wrecks) for (let t = -6; t <= 6; t += .4) for (let s = -1.6; s <= 1.6; s += .4)
    solid[cellOf(w.x + Math.sin(w.a) * t + Math.cos(w.a) * s, w.z + Math.cos(w.a) * t - Math.sin(w.a) * s)] = 1;
  const R = makeRng(seed), rich = def.water === 'isles' ? 1.8 : 1;
  for (const f of fields) for (let z = -7; z <= 7; z++) for (let x = -7; x <= 7; x++) {
    const d = hyp(x, z), c = cellOf(f.x + x, f.z + z);
    if (d < f.r - R() * 1.3 && !solid[c]) salt[c] = saltMax[c] = Math.round((420 + 460 * (1 - d / f.r)) * rich);
  }

  // Label connected pieces. Small unreachable pockets are closed off.
  for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) { let ok = 1; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (solid[(z + j) * N + x + i] !== 2) ok = 0; deep[z * N + x] = ok; }
  let id = 0; const flood = (c0, mode) => {
    const q = [c0]; comp[c0] = ++id;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % N, z = (c / N) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = (z + b) * N + x + a; if (passable(x + a, z + b, mode) && !comp[m]) { comp[m] = id; q.push(m); } } } return q;
  };
  const home = bases.map(b => { const c = cellOf(b.x, b.z); if (!comp[c] && !solid[c]) flood(c, 0); return comp[c]; });
  for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) { const c = z * N + x; if (comp[c]) continue; if (!solid[c]) { const q = flood(c, 0); if (q.length < 50) q.forEach(k => { solid[k] = 1; comp[k] = 0; }); } else if (deep[c]) { const q = flood(c, 2); if (q.length < 200) q.forEach(k => { deep[k] = 0; comp[k] = 0; }); } }
  World.linked = home.every(h => h && h === home[0]);
  let wet = 0, rock = 0; for (let c = 0; c < NN; c++) { wet += solid[c] === 2; rock += solid[c] === 1; }
  if (def.water === 'lakes' && (wet < NN * .035 || wet > NN * .16)) return false; if (def.kind === 'land' && (rock < NN * .07 || rock > NN * .3)) return false;
  return home.every(Boolean) && (def.water === 'isles' || World.linked) && fields.every(f => home.includes(comp[cellOf(f.x, f.z)]));
}

// own: only accept cells of this connected piece of land or sea.
function nearestFree(x, z, hover, px = x, pz = z, own = 0) {
  if (passable(x, z, hover) && (!own || World.comp[cellOf(x, z)] === own)) return { x, z };
  let best = null, bd = 1e9;
  for (let r = 1; r < 70; r++) {
    for (let a = -r; a <= r; a++) for (const [i, j] of [[a, -r], [a, r], [-r, a], [r, a]]) {
      const cx = (x | 0) + i + .5, cz = (z | 0) + j + .5;
      if (!passable(cx, cz, hover) || (own && World.comp[cellOf(cx, cz)] !== own)) continue;
      const d = hyp(cx - x, cz - z) + hyp(cx - px, cz - pz) * .35;
      if (d < bd) { bd = d; best = { x: cx, z: cz }; }
    }
    if (best) return best;
  }
  return { x: px, z: pz };
}

function clearLine(ax, az, bx, bz, hover) {
  const dx = bx - ax, dz = bz - az, d = hyp(dx, dz); if (d < .01) return true;
  const n = Math.ceil(d / .35), ox = -dz / d * .42, oz = dx / d * .42;
  for (let i = 0; i <= n; i++) {
    const x = ax + dx * i / n, z = az + dz * i / n;
    if (!passable(x + ox, z + oz, hover) || !passable(x - ox, z - oz, hover)) return false;
  }
  return true;
}
function findPath(sx, sz, tx, tz, hover) {
  const goal = nearestFree(tx, tz, hover, sx, sz, hover === 1 ? 0 : World.comp[cellOf(sx, sz)]); tx = goal.x; tz = goal.z;
  if (clearLine(sx, sz, tx, tz, hover)) return [{ x: tx, z: tz }];
  const { g, f, from, st, done, heap } = PF, id = ++PF.id, gx = tx | 0, gz = tz | 0, G = gz * N + gx, S = cellOf(sx, sz);
  const H = c => { const a = Math.abs(c % N - gx), b = Math.abs(((c / N) | 0) - gz); return Math.max(a, b) + .414 * Math.min(a, b); };
  let n = 0;
  const push = c => { let i = n++; while (i > 0) { const p = (i - 1) >> 1; if (f[heap[p]] <= f[c]) break; heap[i] = heap[p]; i = p; } heap[i] = c; };
  const pop = () => {
    const r = heap[0], c = heap[--n]; let i = 0;
    for (; ;) { let k = i * 2 + 1; if (k >= n) break; if (k + 1 < n && f[heap[k + 1]] < f[heap[k]]) k++; if (f[heap[k]] >= f[c]) break; heap[i] = heap[k]; i = k; }
    heap[i] = c; return r;
  };
  g[S] = 0; f[S] = H(S); st[S] = id; from[S] = -1; push(S);
  let best = S, bh = H(S), end = -1;
  while (n) {
    const c = pop(); if (done[c] === id) continue; done[c] = id;
    if (c === G) { end = c; break; }
    const h = H(c); if (h < bh) { bh = h; best = c; }
    const x = c % N, z = (c / N) | 0;
    for (let k = 0; k < 8; k++) {
      const a = [1, -1, 0, 0, 1, 1, -1, -1][k], b = [0, 0, 1, -1, 1, -1, 1, -1][k];
      if (!passable(x + a, z + b, hover)) continue;
      if (k > 3 && (!passable(x + a, z, hover) || !passable(x, z + b, hover))) continue;
      const m = c + a + b * N, v = g[c] + (k > 3 ? 1.414 : 1);
      if (done[m] === id || (st[m] === id && g[m] <= v)) continue;
      st[m] = id; g[m] = v; f[m] = v + H(m); from[m] = c; push(m);
    }
  }
  if (end < 0) end = best;
  const raw = []; for (let c = end; c >= 0; c = from[c]) raw.push({ x: c % N + .5, z: ((c / N) | 0) + .5 });
  raw.reverse(); if (end === G) raw[raw.length - 1] = { x: tx, z: tz };
  const out = []; let cur = { x: sx, z: sz }, i = 0;
  while (i < raw.length) {
    let j = Math.min(raw.length - 1, i + 24);
    while (j > i && !clearLine(cur.x, cur.z, raw[j].x, raw[j].z, hover)) j--;
    cur = raw[j]; out.push(cur); i = j + 1;
  }
  return out;
}
