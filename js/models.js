// Every model is built here from code. Parts merge into one geometry per moving node,
// with colour, metalness, roughness and glow stored per vertex, so all share one material.
const lin = h => new THREE.Color(h).convertSRGBToLinear();
// One look per army: muted military paint plus a bright marking colour.
const COL_NAME = ['orange', 'violet', 'blue', 'green', 'yellow', 'teal', 'pink', 'white'];
const TEAM_COL = ['#f0921e', '#a35cf0', '#4a90f2', '#5cc653', '#efdc3c', '#33cfc6', '#f07ab4', '#f4f4f0'];
const PAL = [
  ['#77744a', '#4a4930', '#948c69', '#6d6950', '#e0821a', '#b9ad93', '#6b5f4c'],
  ['#555d63', '#33393e', '#737b80', '#4b5257', '#8b45d8', '#a3a6a6', '#42484e'],
  ['#56646c', '#323c44', '#74828a', '#4a575f', '#2f74dc', '#a9afb0', '#48545c'],
  ['#4d5c3c', '#2f3a26', '#6b7a55', '#465238', '#3fae38', '#a8a98f', '#4c523c'],
  ['#8a7c52', '#574d33', '#a89a70', '#776c4c', '#dcc41e', '#c2b591', '#75684a'],
  ['#4f6260', '#2f3e3d', '#6d817e', '#445654', '#1fb3aa', '#a2acaa', '#425250'],
  ['#6c5c58', '#433836', '#8a7873', '#5d4f4b', '#e0609e', '#b3a6a0', '#5c4c48'],
  ['#70726f', '#454745', '#8e908c', '#606260', '#ecece6', '#b4b5b0', '#565856'],
].map(([main, deep, hull, trim, mark, wall, roof]) => ({ main, deep, hull, trim, mark, wall, roof }));
const DK = '#24262a', ST = '#6f747a', RB = '#1b1c1e', GL = '#1a262c', CC = '#9b988f', WN = '#ffe6b0', WH = '#d9d8d2';

// Chamfered block, base at y=0. taper shrinks the top.
function blockGeo(w, h, d, taper = 1, ch = .12) {
  // Bevels on thin parts are invisible at game distance, so those are plain boxes.
  if (Math.min(w, h, d) < .13) { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(0, h / 2, 0); if (taper !== 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = lerp(1, taper, clamp(p.getY(i) / h, 0, 1)); p.setX(i, p.getX(i) * t); p.setZ(i, p.getZ(i) * t); } } return g; }
  const c = Math.min(ch, w * .3, d * .3, h * .45), a = w / 2 - c, b = d / 2 - c, k = c * .9, s = new THREE.Shape();
  s.moveTo(-a + k, -b); s.lineTo(a - k, -b); s.lineTo(a, -b + k); s.lineTo(a, b - k); s.lineTo(a - k, b); s.lineTo(-a + k, b); s.lineTo(-a, b - k); s.lineTo(-a, -b + k);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 1 });
  g.translate(0, 0, c); g.rotateX(-Math.PI / 2);
  if (taper !== 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = lerp(1, taper, clamp(p.getY(i) / h, 0, 1)); p.setX(i, p.getX(i) * t); p.setZ(i, p.getZ(i) * t); } }
  return g;
}

class Model {
  constructor() { this.parts = []; }
  add(g, col, o = {}) {
    if (g.index) g = g.toNonIndexed();
    if (!o.smooth) g.computeVertexNormals();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1));
    g.applyMatrix4(m); this.parts.push({ g, c: lin(col), m: o.m ?? .25, r: o.r ?? .5, e: o.e || 0 }); return this;
  }
  b(w, h, d, x, y, z, col, o = {}) { return this.add(blockGeo(w, h, d, o.t, o.ch), col, { ...o, x, y, z }); }
  c(rt, rb, h, x, y, z, col, o = {}) { const g = new THREE.CylinderGeometry(rt, rb, h, o.seg || 14); if (!o.mid) g.translate(0, h / 2, 0); return this.add(g, col, { ...o, x, y, z }); }
  s(r, x, y, z, col, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg || 14, 10, 0, 6.2832, 0, o.arc || Math.PI), col, { smooth: true, ...o, x, y, z }); }
  t(r, w, x, y, z, col, o = {}) { return this.add(new THREE.TorusGeometry(r, w, 8, o.seg || 22, o.arc || 6.2832), col, { smooth: true, ...o, x, y, z }); }
  // Side profile [z, y] extruded to width w.
  pr(pts, w, x, y, z, col, o = {}) {
    const h = new THREE.Shape(); pts.forEach(([a, b], i) => i ? h.lineTo(a, b) : h.moveTo(a, b)); const c = o.ch ?? .03;
    const g = new THREE.ExtrudeGeometry(h, { depth: w - 2 * c, bevelEnabled: c > 0, bevelThickness: c, bevelSize: c, bevelSegments: 1 }); g.translate(0, 0, -w / 2 + c); g.rotateY(-Math.PI / 2);
    if (o.t) { const p = g.attributes.position; let lo = 9, hi = -9; for (let i = 0; i < p.count; i++) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)); } for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * lerp(1, o.t, (p.getY(i) - lo) / (hi - lo))); }
    return this.add(g, col, { ...o, x, y, z });
  }
  wheel(r, w, x, y, z) { return this.c(r, r, w, x, y, z, RB, { rz: Math.PI / 2, mid: 1, seg: 16, r: .95, m: 0 }).c(r * .55, r * .55, w + .03, x, y, z, ST, { rz: Math.PI / 2, mid: 1, seg: 10, r: .7, m: .4 }); }
  track(x, w, l, h, n = 6) {
    const a = l / 2, p = [[-a * .74, 0], [a * .74, 0], [a * .96, h * .42], [a, h * .72], [a * .9, h], [-a * .9, h], [-a, h * .72], [-a * .96, h * .42]]; this.pr(p, w, x, 0, 0, RB, { ch: .02, r: .95, m: .1 });
    for (let i = 0; i < n; i++) this.c(h * .3, h * .3, w + .05, x, h * .36, (i / (n - 1) - .5) * l * .72, ST, { rz: Math.PI / 2, mid: 1, seg: 12, r: .8, m: .3 });
    for (const k of [-1, 1]) this.c(h * .22, h * .22, w + .05, x, h * .68, k * a * .84, ST, { rz: Math.PI / 2, mid: 1, seg: 10, r: .8, m: .3 });
    for (let i = 0; i < l * 7; i++) this.b(w + .03, .03, .05, x, h - .01, (i / (l * 7) - .5) * l * .88, '#303236', { ch: .004, r: .9 }); return this;
  }
  build() {
    let n = 0; for (const p of this.parts) n += p.g.attributes.position.count;
    const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n * 3); let k = 0;
    for (const p of this.parts) {
      const a = p.g.attributes.position, b = p.g.attributes.normal;
      for (let i = 0; i < a.count; i++, k++) {
        const y = a.getY(i), ao = p.e ? 1 : .68 + .32 * clamp(y / 1.1, 0, 1);   // cheap grounding shade
        P.set([a.getX(i), y, a.getZ(i)], k * 3); Q.set([b.getX(i), b.getY(i), b.getZ(i)], k * 3);
        C.set([p.c.r * ao, p.c.g * ao, p.c.b * ao], k * 3); A.set([p.m, p.r, p.e], k * 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aM', new THREE.BufferAttribute(A, 3));
    return g;
  }
}

const pad = (m, w, d, p) => { m.b(w - .06, 1.2, d - .06, 0, -1.08, 0, CC, { r: .95, m: 0, ch: .04 }).b(w * .55, .02, .07, 0, .125, d / 2 - .16, p.mark, { ch: .004, r: .8, m: 0 }); };
const windows = (m, n, w, x, y, z, ry = 0, h = .22) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * w, X = x + Math.cos(ry) * o, Z = z - Math.sin(ry) * o; m.b(w * .66, h + .06, .05, X, y - .03, Z, WH, { ry, ch: .008, m: 0, r: .8 }).b(w * .55, h, .075, X, y, Z, GL, { ry, ch: .008, m: .8, r: .12 }); } };
const rails = (m, w, d, y) => { for (const [x, z, a, l] of [[0, d / 2, 0, w], [0, -d / 2, 0, w], [w / 2, 0, 1, d], [-w / 2, 0, 1, d]]) m.b(a ? .02 : l, .02, a ? l : .02, x, y + .16, z, ST, { ch: .003, m: .6 }); };
const fence = (m, w, h, x, y, z, p) => m.b(w, h, .1, x, y, z, '#8d7c57', { r: 1, m: 0, ch: .04 });

// Each builder returns {node: {g: Model, at:[x,y,z]}}. Units face +z.
const BUILDERS = {
  soldier(p, gun) {
    const b = new Model(), l = new Model(), K = { r: .95, m: 0 };
    b.b(.3, .34, .2, 0, .5, 0, p.main, { ...K, ch: .06, t: .92 }).b(.32, .24, .24, 0, .55, 0, p.deep, { ...K, ch: .05 }).b(.26, .3, .13, 0, .54, -.17, p.trim, { ...K, ch: .05 }).b(.3, .05, .22, 0, .48, 0, '#3a3226', { ...K, ch: .015 });
    for (const k of [-1, 1]) b.b(.09, .1, .06, k * .09, .5, .13, p.deep, { ...K, ch: .02 }).b(.1, .05, .1, k * .17, .77, 0, p.mark, { ...K, ch: .015 });
    b.c(.045, .05, .07, 0, .82, 0, '#b98662', { ...K, seg: 8 }).s(.095, 0, .95, .01, '#b98662', { ...K, seg: 10 }).s(.125, 0, .955, -.005, p.deep, { ...K, seg: 12, arc: 1.75 }).c(.135, .14, .025, 0, .955, 0, p.deep, { ...K, seg: 12 });
    b.b(.095, .28, .1, -.17, .56, .1, p.main, { ...K, rx: -1.1, rz: -.35, ch: .025 }).b(.095, .26, .1, .18, .56, .05, p.main, { ...K, rx: -.9, ch: .025 }).s(.045, -.06, .67, .33, '#b98662', { ...K, seg: 6 });
    if (gun) b.c(.055, .055, .95, .17, .82, -.36, p.deep, { rx: Math.PI / 2, seg: 10, r: .7 }).c(.085, .055, .12, .17, .82, -.44, DK, { rx: Math.PI / 2, seg: 10 }).c(.01, .07, .2, .17, .82, .56, '#555a3a', { rx: Math.PI / 2, seg: 8 }).b(.03, .12, .04, .17, .71, .12, DK, { ch: .008 });
    else b.b(.04, .08, .34, .06, .66, .2, DK, { ch: .01, m: .5 }).c(.014, .014, .3, .06, .715, .36, DK, { rx: Math.PI / 2, seg: 6, m: .7 }).b(.035, .13, .05, .06, .57, .24, DK, { ch: .008, rx: .2 }).b(.04, .1, .18, .06, .63, -.03, '#4a3826', { ...K, ch: .012 });
    l.b(.12, .26, .14, 0, -.24, 0, p.main, { ...K, ch: .035 }).b(.1, .24, .12, 0, -.44, 0, p.main, { ...K, ch: .03 }).b(.11, .1, .2, 0, -.5, .03, '#2a231c', { ...K, ch: .025 });
    return { body: { g: b, at: [0, 0, 0] }, legL: { g: l, at: [-.08, .52, 0] }, legR: { g: l, at: [.08, .52, 0] } };
  },
  wader: p => BUILDERS.soldier(p, 0),
  piercer: p => BUILDERS.soldier(p, 1),

  bulwark(p) {
    const b = new Model(), t = new Model(), P = { r: .72, m: .15 };
    for (const k of [-1, 1]) b.track(k * .6, .32, 2.5, .5, 7).pr([[-1.22, .46], [1.1, .46], [1.24, .56], [1.1, .6], [-1.22, .6]], .38, k * .6, 0, 0, p.main, P).pr([[-1.1, .26], [.95, .26], [.95, .5], [-1.1, .5]], .04, k * .79, 0, 0, p.hull, P);
    b.pr([[-1.15, .18], [.9, .18], [1.22, .44], [.6, .68], [-1.2, .7]], .9, 0, 0, 0, p.hull, P).pr([[.72, .655], [1.12, .49], [1.12, .52], [.72, .69]], .5, 0, 0, 0, p.main, P);
    b.b(.74, .05, .6, 0, .68, -.82, p.deep, { ...P, ch: .015 }); for (let i = 0; i < 5; i++) b.b(.64, .02, .05, 0, .73, -1.02 + i * .1, DK, { ch: .005 });
    for (const k of [-1, 1]) b.c(.05, .05, .05, k * .36, .5, 1.1, WN, { rx: Math.PI / 2, e: .8, seg: 10 }).b(.12, .05, .05, k * .4, .52, -1.2, '#7a1512', { e: .3, ch: .01 }).c(.06, .06, .5, k * .35, .56, -1.22, DK, { seg: 8, rx: Math.PI / 2 });
    t.c(.44, .46, .08, 0, -.02, 0, p.deep, { seg: 20, ...P }).pr([[-.75, .06], [.42, .06], [.62, .2], [.36, .4], [-.7, .42]], .96, 0, 0, 0, p.hull, { ...P, t: .78, ch: .04 }).pr([[-.95, .12], [-.74, .12], [-.74, .36], [-.95, .34]], .72, 0, 0, 0, p.main, P);
    t.b(.3, .22, .22, 0, .1, .56, p.main, { ...P, ch: .04 }).c(.052, .065, 1.5, 0, .22, .66, p.main, { rx: Math.PI / 2, seg: 14, ...P }).c(.078, .078, .34, 0, .22, 1.25, p.trim, { rx: Math.PI / 2, seg: 14, ...P }).c(.075, .075, .16, 0, .22, 2.1, DK, { rx: Math.PI / 2, seg: 12, m: .5 });
    t.c(.15, .17, .1, -.2, .41, -.2, p.main, { seg: 14, ...P }).c(.12, .12, .025, -.2, .51, -.2, p.deep, { seg: 14, ...P }).c(.12, .13, .05, .22, .41, -.1, p.main, { seg: 14, ...P }).b(.05, .07, .34, .22, .54, .02, DK, { ch: .01, m: .6 }).c(.014, .014, .34, .22, .575, .16, DK, { rx: Math.PI / 2, seg: 6, m: .7 }).c(.008, .012, .95, .3, .38, -.62, DK, { seg: 4 }).b(.01, .12, .34, .45, .17, -.35, p.mark, { ch: .002, r: .9, m: 0 }).b(.01, .12, .34, -.45, .17, -.35, p.mark, { ch: .002, r: .9, m: 0 });
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) t.c(.03, .03, .12, k * .44, .22, .12 + i * .08, DK, { rx: 1, rz: -k * .5, seg: 6 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .72, -.05] } };
  },

  // Six-wheeled amphibious scout car.
  skimmer(p) {
    const b = new Model(), t = new Model(), P = { r: .72, m: .15 };
    for (const k of [-1, 1]) for (const z of [-.68, .02, .72]) b.wheel(.24, .2, k * .5, .24, z);
    b.pr([[-1.05, .3], [-.95, .2], [.8, .2], [1.16, .46], [1.1, .54], [.62, .76], [-.95, .78], [-1.08, .6]], .84, 0, 0, 0, p.hull, { ...P, t: .78, ch: .04 });
    for (const k of [-1, 1]) b.b(.1, .07, 2.0, k * .46, .5, -.02, p.main, { ...P, ch: .02 }).b(.2, .1, .05, k * .17, .64, .83, GL, { rx: -1.05, ch: .01, m: .8, r: .12 }).c(.045, .045, .05, k * .3, .5, 1.06, WN, { rx: Math.PI / 2, e: .8, seg: 10 }).b(.02, .1, .3, k * .405, .58, -.5, p.mark, { ch: .003, r: .9, m: 0 }).c(.09, .09, .12, k * .26, .3, -1.12, DK, { rx: Math.PI / 2, seg: 10 });
    b.b(.4, .04, .4, 0, .77, -.62, p.deep, { ...P, ch: .01 }).c(.12, .12, .12, 0, .42, -1.12, RB, { rx: Math.PI / 2, seg: 14 });
    t.c(.24, .3, .17, 0, 0, 0, p.main, { seg: 12, ...P }).c(.028, .032, .78, 0, .09, .2, DK, { rx: Math.PI / 2, seg: 10, m: .6 }).b(.12, .12, .16, 0, .03, .22, p.deep, { ...P, ch: .02 }).b(.08, .1, .1, -.12, .16, .04, DK, { ch: .015 }).c(.007, .01, .8, .16, .14, -.14, DK, { seg: 4 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .79, .02] } };
  },

  // Salt hauler: tipper truck with a rotary pick-up at the front.
  rake(p) {
    const b = new Model(), d = new Model(), s = new Model(), P = { r: .75, m: .12 };
    for (const k of [-1, 1]) { for (const z of [-.95, -.35, .72]) b.wheel(.31, .26, k * .56, .31, z); b.b(.3, .04, .8, k * .56, .66, -.65, DK, { ch: .01 }); }
    b.b(.5, .16, 2.7, 0, .36, -.05, DK, { ch: .03 }).pr([[.42, .5], [1.12, .5], [1.2, .86], [1.02, 1.36], [.42, 1.4]], 1.16, 0, 0, 0, p.mark, { ...P, t: .92, ch: .04 });
    b.b(.96, .34, .04, 0, .94, 1.13, GL, { rx: -.32, ch: .01, m: .85, r: .1 }); for (const k of [-1, 1]) b.b(.04, .3, .38, k * .55, .95, .76, GL, { ch: .01, m: .85, r: .1 }).b(.18, .1, .05, k * .4, .62, 1.2, WN, { e: .7, ch: .01 }).b(.05, .24, .12, k * .72, .9, 1.06, DK, { ch: .01 }).b(.07, .56, 1.75, k * .62, .68, -.6, p.main, { ...P, rz: -k * .1, ch: .02 });
    for (const k of [-1, 1]) for (let i = 0; i < 5; i++) b.b(.04, .52, .05, k * .69, .7, -1.35 + i * .37, p.deep, { ...P, rz: -k * .1, ch: .01 });
    b.b(1.24, .08, 1.8, 0, .64, -.6, p.deep, { ...P, ch: .02 }).b(1.26, .56, .07, 0, .68, -1.47, p.main, { ...P, ch: .02 }).b(1.26, .74, .07, 0, .68, .28, p.main, { ...P, ch: .02 }).c(.05, .05, 1.0, .52, .7, .36, ST, { seg: 8, m: .6 });
    for (const k of [-1, 1]) b.b(.07, .1, .7, k * .45, .34, 1.42, DK, { ch: .02 }).b(.06, .5, .5, k * .72, .1, 1.72, p.mark, { ...P, ch: .02 }); b.b(1.44, .5, .06, 0, .12, 1.5, p.mark, { ...P, ch: .02 });
    d.c(.07, .07, 1.36, 0, 0, 0, ST, { rz: Math.PI / 2, mid: 1, seg: 8, m: .6 }); for (let i = 0; i < 18; i++) { const a = i * 1.05; d.b(.05, .2, .1, (i / 17 - .5) * 1.28, 0, 0, ST, { rx: a, ch: .008, m: .6 }); }
    for (const [x, y, z, r] of [[0, .1, -.45, .46], [-.24, .02, -.1, .4], [.22, .05, .05, .42], [0, .05, .42, .42], [.2, .02, -.6, .36], [-.22, .02, .55, .34]]) s.s(r, x, y, z, '#e4e1d8', { sy: .7, seg: 9, r: 1, m: 0 });
    return { body: { g: b, at: [0, 0, 0] }, drum: { g: d, at: [0, .3, 1.74] }, load: { g: s, at: [0, .74, -.6] } };
  },

  // Repair truck with a jib crane.
  mender(p) {
    const b = new Model(), t = new Model(), P = { r: .75, m: .12 };
    for (const k of [-1, 1]) for (const z of [-.78, -.28, .74]) b.wheel(.25, .2, k * .46, .25, z);
    b.b(.4, .14, 2.3, 0, .32, 0, DK, { ch: .02 }).pr([[.4, .42], [1.16, .42], [1.18, .72], [.98, .78], [.82, 1.14], [.4, 1.16]], .96, 0, 0, 0, p.hull, { ...P, t: .92, ch: .03 }).b(.78, .28, .03, 0, .82, .91, GL, { rx: -.42, ch: .008, m: .85, r: .1 });
    for (const k of [-1, 1]) b.b(.03, .24, .26, k * .455, .82, .6, GL, { ch: .006, m: .85, r: .1 }).b(.14, .08, .04, k * .32, .54, 1.18, WN, { e: .7, ch: .01 }).b(.03, .26, .26, k * .49, .6, -.3, WH, { ch: .004, m: 0 }).b(.035, .18, .06, k * .49, .64, -.3, '#b3231c', { ch: .003, m: 0 }).b(.035, .06, .18, k * .49, .7, -.3, '#b3231c', { ch: .003, m: 0 });
    b.b(.96, .46, 1.4, 0, .46, -.44, p.main, { ...P, ch: .03 }).b(.8, .04, .04, 0, .95, .1, ST, { ch: .01 }); for (const k of [-1, 1]) b.b(.2, .16, .5, k * .32, .92, -.78, p.deep, { ...P, ch: .02 });
    t.c(.13, .16, .2, 0, 0, 0, p.mark, { seg: 12, ...P }).b(.11, .13, 1.1, 0, .2, .4, p.mark, { ...P, rx: -.45, ch: .02 }).c(.01, .01, .5, 0, .06, .9, DK, { seg: 4 }).b(.07, .09, .07, 0, 0, .9, DK, { ch: .015 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .92, -.25] } };
  },

  // Self-propelled howitzer.
  strider(p) {
    const b = new Model(), t = new Model(), P = { r: .74, m: .14 };
    for (const k of [-1, 1]) b.track(k * .58, .3, 2.4, .46, 7).pr([[-1.18, .44], [1.1, .44], [1.14, .52], [-1.18, .56]], .34, k * .58, 0, 0, p.main, P);
    b.pr([[-1.15, .18], [.9, .18], [1.18, .42], [.5, .68], [-1.16, .68]], .88, 0, 0, 0, p.hull, P).b(.5, .03, .36, -.16, .6, .78, p.deep, { ...P, rx: .36, ch: .008 }).b(1.0, .34, .07, 0, .14, -1.28, p.deep, { ...P, rx: -.3, ch: .02 });
    for (const k of [-1, 1]) b.c(.05, .05, .05, k * .36, .46, 1.08, WN, { rx: Math.PI / 2, e: .8, seg: 10 });
    t.pr([[-.85, 0], [.5, 0], [.62, .22], [.4, .62], [-.85, .64]], 1.14, 0, 0, 0, p.hull, { ...P, t: .84, ch: .04 }).b(.5, .4, .05, 0, .1, -.87, p.main, { ...P, ch: .02 }).b(.34, .3, .2, 0, .2, .5, p.main, { ...P, ch: .04 });
    t.c(.07, .09, 2.1, 0, .36, .45, p.main, { rx: 1.0, seg: 14, ...P }).c(.11, .11, .24, 0, 1.46, 2.17, DK, { rx: 1.0, seg: 12, m: .5 }).c(.11, .11, .5, 0, .5, .66, p.trim, { rx: 1.0, seg: 14, ...P });
    t.c(.16, .17, .08, .26, .62, -.2, p.main, { seg: 14, ...P }).b(.012, .16, .42, .545, .22, -.3, p.mark, { ch: .002, r: .9, m: 0 }).b(.012, .16, .42, -.545, .22, -.3, p.mark, { ch: .002, r: .9, m: 0 }).c(.008, .012, 1.0, -.36, .6, -.7, DK, { seg: 4 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .68, -.25] } };
  },

  // Gunship helicopter.
  kestrel(p) {
    const b = new Model(), r = new Model(), q = new Model(), P = { r: .65, m: .15 };
    b.pr([[-.55, -.22], [.5, -.26], [.98, -.12], [1.06, .0], [.7, .12], [.42, .36], [-.2, .42], [-.7, .26], [-.9, .08]], .5, 0, 0, 0, p.main, { ...P, t: .7, ch: .07 }).pr([[.46, .34], [.72, .13], [.98, .02], [.76, .02], [.3, .12], [.22, .38]], .4, 0, .02, 0, GL, { t: .72, m: .9, r: .08, ch: .03 });
    b.c(.05, .15, 1.45, 0, .12, -.7, p.main, { rx: -Math.PI / 2, seg: 12, ...P }).pr([[-2.28, .1], [-1.98, .1], [-2.1, .62], [-2.3, .64]], .06, 0, 0, 0, p.main, { ...P, ch: .01 }).b(.7, .03, .18, 0, .14, -1.9, p.deep, { ...P, ch: .008 }).b(.065, .1, .2, 0, .42, -2.22, p.mark, { ch: .004, r: .9, m: 0 });
    b.b(.3, .16, .7, 0, .36, -.12, p.deep, { ...P, ch: .04 }).c(.04, .05, .2, 0, .5, -.05, ST, { seg: 8 });
    for (const k of [-1, 1]) b.b(.62, .05, .22, k * .42, .0, -.05, p.deep, { ...P, ch: .015, rz: -k * .06 }).c(.1, .1, .5, k * .56, -.1, -.22, DK, { rx: Math.PI / 2, seg: 10 }).c(.08, .08, .34, k * .16, .42, -.4, DK, { rx: -Math.PI / 2, seg: 8 }).c(.02, .02, 1.3, k * .3, -.44, -.5, DK, { rx: Math.PI / 2, seg: 6 }).b(.03, .24, .03, k * .27, -.44, .3, DK, { rz: k * .25, ch: .004 }).b(.03, .24, .03, k * .27, -.44, -.2, DK, { rz: k * .25, ch: .004 }).b(.012, .1, .3, k * .245, .0, -.35, p.mark, { ch: .002, r: .9, m: 0 });
    b.s(.09, 0, -.24, .78, DK, { seg: 8 }).c(.018, .018, .4, 0, -.28, .8, DK, { rx: Math.PI / 2, seg: 6, m: .6 });
    r.b(3.3, .018, .1, 0, 0, 0, '#26282a', { ch: .004 }).b(.1, .018, 3.3, 0, 0, 0, '#26282a', { ch: .004 }).c(.08, .08, .08, 0, -.04, 0, ST, { seg: 8 }); q.b(.015, .56, .06, 0, -.28, 0, '#26282a', { ch: .003 }).b(.015, .06, .56, 0, -.03, 0, '#26282a', { ch: .003 });
    return { body: { g: b, at: [0, 0, 0] }, rotorL: { g: r, at: [0, .72, -.05] }, rotorR: { g: q, at: [.07, .48, -2.16] } };
  },

  // Swept planform [x, z], mirrored, used for wings and tails.
  wing(b, pts, th, y, col, o = {}) { for (const k of [-1, 1]) { const s = new THREE.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x * k, z) : s.moveTo(x * k, z)); const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); g.rotateX(Math.PI / 2); b.add(g, col, { y, r: .6, m: .2, ...o }); } },
  falcon(p) {
    const b = new Model(), P = { r: .58, m: .25 };
    b.pr([[-.95, .22], [.35, .2], [.78, .26], [1.15, .33], [.8, .42], [.2, .5], [-.95, .46]], .3, 0, 0, 0, p.main, { ...P, t: .72, ch: .05 }).pr([[.16, .48], [.66, .42], [.5, .56], [.28, .6], [.02, .5]], .18, 0, 0, 0, GL, { t: .6, m: .9, r: .08, ch: .03 }).c(.008, .012, .24, 0, .33, 1.14, DK, { rx: Math.PI / 2, seg: 5 });
    BUILDERS.wing(b, [[.1, .42], [.7, -.38], [.7, -.6], [.1, -.62]], .04, .36, p.hull); BUILDERS.wing(b, [[.1, -.66], [.42, -.98], [.42, -1.12], [.1, -1.04]], .035, .34, p.hull); BUILDERS.wing(b, [[.4, .02], [.7, -.38], [.7, -.47], [.4, -.08]], .012, .375, p.mark, { r: .9, m: 0 });
    for (const k of [-1, 1]) b.b(.1, .16, .66, k * .19, .22, .02, p.deep, { ...P, ch: .03 }).b(.085, .1, .03, k * .19, .25, .36, DK, { ch: .008 }).pr([[-1.1, .44], [-.62, .44], [-.98, .88], [-1.14, .88]], .03, k * .14, 0, 0, p.main, { ...P, ch: .006, rz: -k * .18 }).c(.03, .03, .62, k * .68, .35, -.72, WH, { rx: Math.PI / 2, seg: 8 }).c(.028, .028, .5, k * .44, .27, -.42, WH, { rx: Math.PI / 2, seg: 8 }).c(.055, .055, .05, k * .2, .055, -.3, RB, { rz: Math.PI / 2, mid: 1, seg: 10, r: .9 }).b(.025, .2, .025, k * .2, .06, -.3, ST, { ch: .004 });
    b.c(.1, .13, .16, 0, .34, -1.08, DK, { rx: Math.PI / 2, seg: 12, m: .6 }).c(.05, .05, .05, 0, .05, .6, RB, { rz: Math.PI / 2, mid: 1, seg: 10, r: .9 }).b(.025, .2, .025, 0, .06, .6, ST, { ch: .004 });
    return { body: { g: b, at: [0, 0, 0] } };
  },
  bomber(p) {
    const b = new Model(), P = { r: .62, m: .2 };
    b.pr([[-1.3, .34], [-.9, .22], [.85, .2], [1.2, .3], [1.3, .4], [1.0, .52], [.6, .58], [-.9, .56], [-1.3, .48]], .36, 0, 0, 0, p.main, { ...P, t: .74, ch: .07 }).pr([[.78, .52], [1.08, .44], [1.0, .53], [.8, .6], [.62, .56]], .25, 0, 0, 0, GL, { t: .7, m: .9, r: .08, ch: .025 });
    BUILDERS.wing(b, [[.12, .46], [1.0, -.3], [1.0, -.52], [.12, -.22]], .055, .46, p.hull); BUILDERS.wing(b, [[.05, -.98], [.5, -1.24], [.5, -1.38], [.05, -1.26]], .04, .46, p.hull); BUILDERS.wing(b, [[.74, -.08], [1.0, -.3], [1.0, -.52], [.74, -.43]], .014, .472, p.mark, { r: .9, m: 0 });
    b.pr([[-1.36, .5], [-.86, .52], [-1.2, 1.06], [-1.4, 1.06]], .05, 0, 0, 0, p.main, { ...P, ch: .01 }).b(.056, .1, .16, 0, .92, -1.29, p.mark, { ch: .004, r: .9, m: 0 }).b(.2, .02, .7, 0, .17, 0, DK, { ch: .004 });
    for (const k of [-1, 1]) b.c(.1, .1, .5, k * .42, .33, -.14, p.deep, { rx: Math.PI / 2, seg: 12, ...P }).c(.08, .1, .06, k * .42, .33, .36, DK, { rx: Math.PI / 2, seg: 12, m: .6 }).c(.085, .065, .1, k * .42, .33, -.24, DK, { rx: Math.PI / 2, seg: 10, m: .6 }).c(.065, .065, .09, k * .24, .065, -.25, RB, { rz: Math.PI / 2, mid: 1, seg: 10, r: .9 }).b(.03, .24, .03, k * .22, .08, -.25, ST, { ch: .004 });
    b.c(.055, .055, .07, 0, .055, .8, RB, { rz: Math.PI / 2, mid: 1, seg: 10, r: .9 }).b(.03, .2, .03, 0, .06, .8, ST, { ch: .004 });
    return { body: { g: b, at: [0, 0, 0] } };
  },
  dart(p) {
    const b = new Model(), P = { r: .6, m: .2 };
    b.pr([[-.55, .12], [.3, .1], [.62, .17], [.4, .24], [-.55, .24]], .16, 0, 0, 0, p.main, { ...P, t: .75, ch: .03 }).pr([[.06, .24], [.32, .22], [.2, .3], [.02, .28]], .1, 0, 0, 0, GL, { t: .6, m: .9, r: .1, ch: .015 });
    BUILDERS.wing(b, [[.06, .2], [.46, -.2], [.46, -.32], [.06, -.28]], .03, .19, p.hull); BUILDERS.wing(b, [[.3, -.04], [.46, -.2], [.46, -.28], [.3, -.14]], .01, .2, p.mark, { r: .9, m: 0 }); BUILDERS.wing(b, [[.04, -.36], [.22, -.52], [.22, -.6], [.04, -.56]], .025, .19, p.hull);
    b.pr([[-.6, .22], [-.34, .22], [-.52, .46], [-.62, .46]], .025, 0, 0, 0, p.main, { ...P, ch: .005 }); for (const [x, z] of [[-.12, -.15], [.12, -.15], [0, .32]]) b.c(.035, .035, .03, x, .035, z, RB, { rz: Math.PI / 2, mid: 1, seg: 8, r: .9 });
    return { body: { g: b, at: [0, 0, 0] } };
  },
  airfield(p) {
    const b = new Model(), W = { r: .95, m: 0 }; pad(b, 6, 4, p);
    b.b(5.94, .02, 1.14, 0, .12, 1.25, '#3f4243', { ch: .003, ...W }); for (let i = 0; i < 8; i++) b.b(.36, .008, .06, -2.4 + i * .69, .14, 1.25, WH, { ch: .002, ...W }); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) b.b(.3, .008, .07, k * 2.72, .14, .87 + i * .25, WH, { ch: .002, ...W });
    for (const x of [-1.55, -.2, 1.15, 2.45]) b.b(.05, .008, 1.7, x, .122, -.35, '#d9b44a', { ch: .002, ...W }).b(.5, .008, .05, x, .122, -1.2, '#d9b44a', { ch: .002, ...W }); b.b(5.2, .008, .05, .3, .122, .5, '#d9b44a', { ch: .002, ...W });
    b.b(.62, 1.5, .62, -2.6, .12, -1.6, p.wall, { ...W, ch: .03 }).b(.86, .4, .86, -2.55, 1.6, -1.55, GL, { m: .85, r: .1, ch: .03, t: 1.06 }).b(.98, .07, .98, -2.55, 2.0, -1.55, p.roof, { ...W, ch: .02 }).b(.64, .1, .64, -2.6, 1.2, -1.6, p.mark, { ch: .004, ...W }).c(.01, .015, .5, -2.7, 2.06, -1.7, DK, { seg: 4 });
    b.b(.7, .5, 1.1, -2.6, .12, -.45, p.wall, { ...W, ch: .03 }).b(.8, .06, 1.2, -2.6, .62, -.45, p.roof, { ...W, ch: .02 }).b(.04, .32, .3, -2.24, .12, -.3, DK, { ch: .006 });
    for (const x of [-1.2, -.75]) b.c(.17, .17, .42, x, .12, -1.78, '#b9bab4', { seg: 14, m: .4 }); for (let i = 0; i < 9; i++) for (const z of [.62, 1.88]) b.c(.025, .03, .05, -2.8 + i * .7, .13, z, '#ffcf70', { e: .9, seg: 6 });
    b.c(.02, .02, 1.0, 2.8, .12, -1.8, ST, { seg: 6 }).add(new THREE.ConeGeometry(.1, .5, 10, 1), '#d8662a', { x: 2.8, y: 1.08, z: -1.56, rx: 1.45 });
    return { body: { g: b, at: [0, 0, 0] } };
  },
  uplink(p) {
    const b = new Model(), s = new Model(), W = { r: .92, m: 0 }; pad(b, 2, 2, p);
    b.c(.5, .62, .7, .1, .12, -.1, p.wall, { seg: 12, ...W }).c(.56, .56, .08, .1, .82, -.1, p.roof, { seg: 12, ...W }).c(.18, .24, .5, .1, .9, -.1, ST, { seg: 12, m: .5 }).b(.5, .42, .34, -.62, .12, .62, p.trim, { ch: .02 }).b(.5, .08, .02, -.62, .4, .8, p.mark, { ch: .002, ...W }).b(.26, .4, .04, .1, .12, .5, DK, { ch: .008 }).b(.34, .5, .3, .72, .12, .68, p.trim, { ch: .02 });
    const dish = m => { const g = new THREE.SphereGeometry(1.15, 20, 6, 0, 6.2832, 0, .95); g.rotateX(Math.PI); g.translate(0, 1.15, 0); if (m) g.scale(-.985, 1, .985); return g; };
    s.add(dish(0), '#c9cac4', { rx: .75, y: .1, m: .3, r: .55 }).add(dish(1), '#e4e4de', { rx: .75, y: .115, m: .2, r: .5 }); for (const a of [0, 2.09, 4.19]) s.c(.014, .014, .95, Math.sin(a) * .3, .55, .5 + Math.cos(a) * .3, DK, { rx: .75, seg: 5 }); s.s(.1, 0, .95, .86, p.mark, { seg: 8 }).b(.3, .3, .3, 0, 0, 0, DK, { ch: .04 });
    return { body: { g: b, at: [0, 0, 0] }, spin: { g: s, at: [.1, 1.4, -.1] } };
  },
  lab(p) {
    const b = new Model(), W = { r: .9, m: 0 }; pad(b, 3, 3, p);
    b.b(2.6, .9, 1.3, 0, .12, -.6, p.wall, { ...W, ch: .03 }).b(2.7, .09, 1.4, 0, 1.02, -.6, p.roof, { ...W, ch: .02 }); windows(b, 5, .48, 0, .5, .06, 0, .3); b.b(1.1, .72, .9, -.6, .12, .5, p.wall, { ...W, ch: .03 }).b(1.2, .08, 1.0, -.6, .84, .5, p.roof, { ...W, ch: .02 }); windows(b, 2, .44, -.6, .42, .96, 0, .26);
    b.c(.72, .76, .36, .55, 1.1, -.62, p.wall, { seg: 20, ...W }).s(.7, .55, 1.44, -.62, '#b7bcbc', { seg: 22, arc: 1.5708, m: .55, r: .3 }).t(.72, .035, .55, 1.46, -.62, p.mark, { rx: Math.PI / 2, seg: 24, m: 0, r: .9 }).b(.16, .1, .72, .55, 1.95, -.36, DK, { rx: .62, ch: .01 });
    for (const x of [.55, 1.02]) b.c(.2, .2, .9, x, .12, .72, '#c4c5bf', { seg: 16, m: .5, r: .35 }).s(.2, x, 1.02, .72, '#c4c5bf', { seg: 14, arc: 1.5708, m: .5, r: .35 }); b.c(.03, .03, .5, .78, .9, .72, ST, { rz: Math.PI / 2, mid: 1, seg: 6 }).c(.012, .02, 1.1, -1.05, 1.1, -.9, DK, { seg: 5 }).b(.5, .34, .34, -.85, 1.11, -.6, p.trim, { ch: .02 }).b(.3, .48, .04, .0, .12, .07, DK, { ch: .008 });
    return { body: { g: b, at: [0, 0, 0] } };
  },
  salvo(p) {
    const b = new Model(), t = new Model(), P = { r: .72, m: .15 };
    for (const z of [.86, -.2, -.82]) for (const k of [-1, 1]) b.wheel(.25, .2, k * .46, .25, z);
    b.b(.7, .14, 2.5, 0, .3, 0, p.deep, { ...P, ch: .02 }).pr([[.5, .4], [1.28, .4], [1.3, .72], [1.12, 1.08], [.5, 1.12]], .92, 0, 0, 0, p.main, { ...P, t: .9, ch: .04 }).b(.74, .26, .04, 0, .74, 1.2, GL, { rx: -.5, m: .85, r: .1, ch: .01 }).b(.9, .12, .1, 0, .38, 1.3, p.trim, { ch: .02 }).b(1.0, .1, 1.7, 0, .44, -.42, p.hull, { ...P, ch: .02 });
    for (const k of [-1, 1]) b.b(.02, .24, .3, k * .455, .62, .78, p.mark, { ch: .003, r: .9, m: 0 }).b(.16, .2, .5, k * .42, .54, .1, p.trim, { ch: .02 }).b(.1, .05, .02, k * .32, .52, 1.36, WN, { e: .5, ch: .004 });
    t.c(.3, .34, .12, 0, 0, 0, p.deep, { seg: 14 }); const q = -.5, c = Math.cos(q), s = Math.sin(q); t.b(.94, .5, 1.5, 0, .12, -.05, p.main, { ...P, rx: q, ch: .02 }).b(.96, .08, .3, 0, .12 + .5 * c + .4 * -s, -.05 + .5 * s + .4 * c, p.mark, { rx: q, ch: .004, r: .9, m: 0 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const y = .14 + j * .22, z = .765; t.c(.085, .085, .03, -.33 + i * .22, .12 + y * c - z * s, -.05 + y * s + z * c, DK, { rx: Math.PI / 2 + q, seg: 10 }).c(.03, .06, .05, -.33 + i * .22, .12 + y * c - z * s, -.05 + y * s + z * c, '#b5482a', { rx: Math.PI / 2 + q, seg: 8 }); }
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .54, -.5] } };
  },
  mammoth(p) {
    const b = new Model(), t = new Model(), P = { r: .74, m: .15 };
    for (const k of [-1, 1]) b.track(k * .82, .5, 3.3, .66, 8).pr([[-1.6, .6], [1.46, .6], [1.62, .72], [1.46, .8], [-1.6, .8]], .56, k * .82, 0, 0, p.main, P).pr([[-1.45, .3], [1.25, .3], [1.25, .64], [-1.45, .64]], .06, k * 1.1, 0, 0, p.hull, P).b(.02, .2, .6, k * 1.135, .38, -.7, p.mark, { ch: .003, r: .9, m: 0 });
    b.pr([[-1.5, .24], [1.2, .24], [1.6, .58], [.85, .92], [-1.55, .94]], 1.16, 0, 0, 0, p.hull, P).b(.96, .06, .8, 0, .92, -1.06, p.deep, { ...P, ch: .015 }); for (let i = 0; i < 6; i++) b.b(.84, .02, .06, 0, .98, -1.36 + i * .12, DK, { ch: .005 }); for (const k of [-1, 1]) b.c(.1, .1, .5, k * .62, .86, -1.6, DK, { rx: Math.PI / 2, seg: 10, m: .5 }).b(.14, .07, .04, k * .42, .72, 1.34, WN, { e: .5, ch: .006 });
    t.c(.62, .68, .1, 0, 0, 0, p.deep, { seg: 20 }).pr([[-.95, .1], [.62, .1], [.92, .28], [.58, .58], [-.82, .62], [-1.02, .44]], 1.3, 0, 0, 0, p.main, { ...P, t: .78, ch: .06 }).b(1.0, .2, .3, 0, .22, -1.02, p.trim, { ch: .03 }).b(.6, .012, .36, 0, .635, -.5, p.mark, { ch: .002, r: .9, m: 0 });
    for (const k of [-1, 1]) t.b(.24, .28, .34, k * .25, .2, .72, p.deep, { ...P, ch: .04 }).c(.06, .085, 1.75, k * .25, .34, .9, p.main, { rx: Math.PI / 2, seg: 14, ...P }).c(.095, .095, .24, k * .25, .34, 2.5, DK, { rx: Math.PI / 2, seg: 12, m: .5 }).b(.2, .26, .5, k * .72, .24, -.3, p.hull, { ...P, ch: .03 });
    t.c(.18, .2, .12, -.28, .62, -.12, p.hull, { seg: 14 }).c(.16, .16, .03, -.28, .74, -.12, p.deep, { seg: 14 }).b(.16, .16, .2, .3, .62, .1, DK, { ch: .02 }).c(.008, .012, 1.1, .5, .6, -.7, DK, { seg: 4 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .94, -.05] } };
  },
  wharf(p) {
    const b = new Model(), c = new Model(), W = { r: .92, m: 0 };
    for (const k of [-1, 1]) { b.b(.95, .9, 4.9, k * 1.98, -.5, 0, CC, { ...W, ch: .04 }).b(.06, .06, 4.6, k * 1.62, .4, 0, ST, { ch: .006, m: .5 }); for (let i = 0; i < 5; i++) b.c(.06, .07, .16, k * 1.56, .4, -1.9 + i * .95, DK, { seg: 8 }).b(.08, .3, .3, k * 1.49, .0, -1.9 + i * .95, RB, { ch: .03, r: 1 }); }
    b.b(4.9, .9, 1.1, 0, -.5, -1.92, CC, { ...W, ch: .04 }).b(3.3, 1.5, 1.0, 0, .4, -1.94, p.wall, { ...W, ch: .03 }).pr([[-.6, 0], [.6, 0], [0, .42]], 3.4, 0, 1.9, -1.94, p.roof, { ...W, ch: .02 }).b(1.8, 1.15, .05, 0, .42, -1.43, DK, { ch: .01 }).b(3.32, .14, .03, 0, 1.68, -1.43, p.mark, { ch: .003, ...W }); for (let i = 0; i < 5; i++) b.b(1.8, .02, .02, 0, .6 + i * .2, -1.4, ST, { ch: .002 });
    b.b(.7, .8, 1.0, 1.98, .4, 1.5, p.wall, { ...W, ch: .03 }).b(.8, .07, 1.1, 1.98, 1.2, 1.5, p.roof, { ...W, ch: .02 }); windows(b, 2, .4, 1.62, .78, 1.5, -Math.PI / 2, .2); for (const [x, z, h] of [[-2.05, 1.9, '#a8482e'], [-2.05, 1.35, '#3d6076'], [-2.05, .5, '#c7a13c']]) b.b(.5, .42, .42, x, .4, z, h, { ch: .02, r: .8 });
    for (const k of [-1, 1]) for (const z of [-.45, .45]) c.b(.12, 2.5, .12, k * 1.98, .4, z, '#d9a326', { ch: .015, m: .3, r: .6 }); for (const z of [-.45, .45]) c.b(4.3, .18, .14, 0, 2.85, z, '#d9a326', { ch: .015, m: .3, r: .6 }); c.b(.5, .24, .9, .3, 3.0, 0, p.deep, { ch: .03 }).c(.015, .015, 1.3, .3, 1.7, 0, DK, { seg: 4 }).b(.16, .16, .16, .3, 1.6, 0, DK, { ch: .02 }).b(.4, .34, .4, -1.98, 2.3, 0, GL, { m: .85, r: .1, ch: .02 });
    return { body: { g: b, at: [0, 0, 0] }, crane: { g: c, at: [0, 0, -.6] } };
  },
  carrier(p) {
    const b = new Model(), P = { r: .62, m: .22 }, D = { r: .95, m: 0, ch: .002 }; BUILDERS.hull(b, p, 5.4, 1.5, .66, .2);
    b.b(1.86, .1, 4.7, 0, .68, -.15, '#4a4d4e', { r: .95, m: .05, ch: .02 }).b(1.2, .1, .6, -.1, .68, 2.4, '#4a4d4e', { r: .95, m: .05, ch: .02 }).b(.05, .008, 4.7, -.12, .782, .1, WH, D); for (const k of [-1, 1]) b.b(.04, .008, 4.4, k * .56 - .12, .782, -.1, '#d9b44a', D).b(.14, .12, 4.4, k * .84, .56, -.15, p.deep, { ...P, ch: .02 }).b(.025, .2, 1.1, k * .74, .3, -1.7, p.mark, D); for (let i = 0; i < 3; i++) b.b(1.1, .008, .03, -.12, .784, -1.9 + i * .16, WH, D);
    b.b(.34, .5, .95, .74, .78, .15, p.main, { ...P, ch: .03 }).b(.42, .2, .6, .74, 1.28, .25, p.hull, { ...P, ch: .02 }).b(.44, .1, .5, .74, 1.34, .34, GL, { m: .85, r: .1, ch: .01 }).b(.2, .3, .26, .74, 1.28, -.2, DK, { ch: .03, t: .8 }).b(.05, .8, .05, .74, 1.48, .1, ST, { ch: .006 }).b(.36, .04, .05, .74, 1.95, .1, DK, { ch: .006 }).b(.3, .16, .04, .74, 1.75, .18, p.trim, { ch: .006, rx: -.2 }).c(.008, .01, .5, .84, 1.48, -.1, DK, { seg: 4 });
    return { body: { g: b, at: [0, 0, 0] } };
  },
  sub(p) {
    const b = new Model(), K = { r: .55, m: .3 }; b.c(.3, .3, 2.3, 0, .02, -1.0, p.deep, { rx: Math.PI / 2, seg: 16, ...K }).s(.3, 0, .02, 1.3, p.deep, { seg: 16, sz: 1.5, ...K }).c(.3, .06, .75, 0, .02, -1.75, p.deep, { rx: Math.PI / 2, seg: 16, ...K });
    b.b(.26, .03, 2.2, 0, .3, .0, DK, { ch: .008, r: .9 }).pr([[-.36, 0], [.34, 0], [.3, .42], [-.3, .42]], .2, 0, .28, .25, p.main, { ...K, ch: .05 }).b(.21, .08, .22, 0, .54, .22, p.mark, { ch: .004, r: .9, m: 0 }).c(.018, .018, .34, 0, .68, .34, DK, { seg: 6, m: .6 }).c(.012, .012, .24, .05, .68, .18, DK, { seg: 5 }).b(.72, .03, .2, 0, .46, .25, p.deep, { ...K, ch: .008 }).b(.04, .5, .24, 0, -.06, -1.6, p.deep, { ...K, ch: .01 }).b(.7, .03, .22, 0, .02, -1.6, p.deep, { ...K, ch: .008 });
    return { body: { g: b, at: [0, 0, 0] } };
  },

  // Ships. The waterline is y = 0, so hulls start below it.
  hull(b, p, l, w, h, bow = .3) {
    const L = l / 2, H = (y0, y1, k0, k1, c) => {   // plan outline, narrower at the waterline than at the deck
      const s = new THREE.Shape(), W = w / 2; s.moveTo(-W * .82, -L); s.lineTo(W * .82, -L); s.lineTo(W, -L * .6); s.lineTo(W, L * (1 - bow * 2)); s.quadraticCurveTo(W * .8, L * .82, 0, L); s.quadraticCurveTo(-W * .8, L * .82, -W, L * (1 - bow * 2)); s.lineTo(-W, -L * .6);
      const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 6 }), q = g.attributes.position; g.rotateX(Math.PI / 2);
      for (let i = 0; i < q.count; i++) { const t = -q.getY(i), k = lerp(k1, k0, t), z = q.getZ(i); q.setXYZ(i, q.getX(i) * k, lerp(y1, y0, t) + (t < .5 ? Math.max(0, z / L) ** 2 * h * .35 : 0), z * lerp(1, .93, t)); }
      b.add(g, c, { r: .6, m: .25 });
    };
    H(-.35, .06, .7, .84, '#5a2a22'); H(.05, .12, .84, .86, DK); H(.12, h, .86, 1, p.hull);
  },
  cutter(p) {
    const b = new Model(), t = new Model(), P = { r: .65, m: .2 }; BUILDERS.hull(b, p, 2.6, .86, .42);
    b.b(.56, .36, .8, 0, .4, -.1, p.main, { ...P, t: .86, ch: .03 }).b(.5, .13, .06, 0, .58, .28, GL, { rx: -.3, m: .85, r: .1, ch: .01 }).b(.6, .04, .66, 0, .76, -.14, p.deep, { ...P, ch: .01 }).b(.04, .6, .04, 0, .78, -.3, ST, { ch: .005 }).b(.4, .05, .06, 0, 1.18, -.3, DK, { ch: .01 }).c(.008, .01, .5, .1, 1.1, -.34, DK, { seg: 4 });
    for (const k of [-1, 1]) b.b(.02, .13, .5, k * .42, .22, -.5, p.mark, { ch: .003, m: 0, r: .9 }).c(.06, .06, .3, k * .2, .42, -.95, DK, { rx: Math.PI / 2, seg: 10 }).b(.02, .16, 1.5, k * .4, .42, -.3, ST, { ch: .003 }); b.b(.42, .12, .4, 0, .42, -.82, p.trim, { ...P, ch: .02 });
    t.c(.17, .2, .12, 0, 0, 0, p.deep, { seg: 14, ...P }).b(.24, .18, .26, 0, .1, 0, p.hull, { ...P, ch: .03 }); for (const k of [-1, 1]) t.c(.022, .026, .6, k * .06, .2, .1, DK, { rx: Math.PI / 2, seg: 8, m: .6 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .48, .62] } };
  },
  warden(p) {
    const b = new Model(), t = new Model(), P = { r: .65, m: .2 }; BUILDERS.hull(b, p, 4.3, 1.05, .52, .34);
    b.b(.78, .34, 1.7, 0, .5, -.25, p.main, { ...P, t: .94, ch: .03 }).b(.66, .34, .62, 0, .84, .28, p.hull, { ...P, t: .88, ch: .03 }).b(.6, .1, .05, 0, 1.0, .58, GL, { m: .85, r: .1, ch: .008 }).b(.7, .05, .7, 0, 1.18, .26, p.deep, { ...P, ch: .01 });
    b.c(.14, .19, .5, 0, .82, -.5, p.trim, { seg: 14, ...P }).c(.145, .145, .1, 0, 1.25, -.5, DK, { seg: 14 }).b(.05, 1.0, .05, 0, 1.2, .1, ST, { ch: .006 }).b(.56, .04, .04, 0, 1.75, .1, ST, { ch: .005 }).b(.36, .16, .05, 0, 1.95, .12, ST, { ch: .01 }).c(.012, .012, .5, 0, 2.1, .1, DK, { seg: 4 });
    b.b(.4, .22, .5, 0, .52, -1.3, p.trim, { ...P, ch: .03 }); for (let i = 0; i < 4; i++) b.c(.05, .05, .5, -.15 + i * .1, .72, -1.3, DK, { rx: 1.3, mid: 1, seg: 8 });
    for (const k of [-1, 1]) b.b(.02, .18, .7, k * .515, .25, -1.0, p.mark, { ch: .003, m: 0, r: .9 }).b(.012, .012, 3.0, k * .48, .68, -.3, ST, { ch: .002 }).b(.16, .1, .5, k * .46, .72, -.4, '#c8c4b6', { ch: .04 }); for (let i = 0; i < 12; i++) for (const k of [-1, 1]) b.b(.012, .16, .012, k * .48, .52, -1.7 + i * .26, ST, { ch: .002 });
    t.c(.24, .26, .08, 0, 0, 0, p.deep, { seg: 16, ...P }).b(.4, .26, .5, 0, .07, 0, p.hull, { ...P, t: .8, ch: .05 }).c(.035, .045, 1.0, 0, .22, .2, p.trim, { rx: Math.PI / 2, seg: 10, ...P }).c(.05, .05, .1, 0, .22, 1.12, DK, { rx: Math.PI / 2, seg: 10 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .56, 1.05] } };
  },
  thunder(p) {
    const b = new Model(), t = new Model(), P = { r: .65, m: .2 }; BUILDERS.hull(b, p, 5.6, 1.4, .6, .34);
    b.b(1.04, .4, 2.5, 0, .58, -.65, p.main, { ...P, t: .95, ch: .04 }).b(.84, .5, .9, 0, .98, .08, p.hull, { ...P, t: .86, ch: .04 }).b(.76, .12, .05, 0, 1.22, .52, GL, { m: .85, r: .1, ch: .008 }).b(.9, .06, 1.0, 0, 1.46, .06, p.deep, { ...P, ch: .01 }).b(.44, .3, .44, 0, 1.5, -.05, p.main, { ...P, t: .85, ch: .03 });
    for (const z of [-.65, -1.15]) b.c(.17, .23, .6, 0, .95, z, p.trim, { seg: 16, ...P }).c(.175, .175, .12, 0, 1.46, z, DK, { seg: 16 }); b.b(.06, .9, .06, 0, 1.8, -.05, ST, { ch: .006 }).b(.7, .05, .05, 0, 2.3, -.05, ST, { ch: .005 }).b(.5, .22, .06, 0, 2.5, -.02, ST, { ch: .01 });
    b.b(.5, .24, .56, 0, .6, -2.2, p.hull, { ...P, t: .82, ch: .05 }); for (const k of [-1, 1]) b.c(.04, .05, .8, k * .12, .74, -2.4, p.trim, { rx: -Math.PI / 2 + .2, seg: 10 }).b(.02, .2, .9, k * .69, .28, -1.4, p.mark, { ch: .003, m: 0, r: .9 }).b(.2, .13, .6, k * .62, .82, -.7, '#c8c4b6', { ch: .05 }).b(.012, .012, 3.8, k * .62, .78, -.5, ST, { ch: .002 }).c(.12, .13, .14, k * .4, .98, -.35, p.deep, { seg: 10 }).c(.016, .02, .36, k * .4, 1.08, -.3, DK, { rx: .9, seg: 6 });
    t.c(.36, .4, .12, 0, 0, 0, p.deep, { seg: 18, ...P }).b(.66, .36, .82, 0, .1, -.04, p.hull, { ...P, t: .82, ch: .07 }); for (const k of [-1, 0, 1]) t.c(.04, .056, 1.3, k * .17, .28, .3, p.trim, { rx: 1.15, seg: 12, ...P }).c(.056, .056, .12, k * .17, .81, 1.5, DK, { rx: 1.15, seg: 10 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .64, 1.32] } };
  },
  lighter(p) {
    const b = new Model(), s = new Model(), P = { r: .75, m: .2 };
    b.b(1.3, .5, 3.0, 0, -.3, -.05, '#5a2a22', { t: 1.04, ch: .08 }).b(1.4, .14, 3.1, 0, .16, -.05, p.hull, { ...P, ch: .04 }).b(1.1, .03, 2.3, 0, .29, .2, '#4b4d4c', { ch: .005 }); for (const k of [-1, 1]) b.b(.13, .46, 2.9, k * .64, .26, -.1, p.hull, { ...P, ch: .03 }).b(.02, .18, .7, k * .712, .42, -.6, p.mark, { ch: .003, m: 0, r: .9 }).c(.09, .09, .05, k * .73, .4, .4, RB, { rz: Math.PI / 2, mid: 1, seg: 12 }).c(.09, .09, .05, k * .73, .4, 1.0, RB, { rz: Math.PI / 2, mid: 1, seg: 12 });
    b.b(1.2, .72, .08, 0, .22, 1.46, p.main, { ...P, rx: .22, ch: .02 }); for (let i = 0; i < 4; i++) b.b(1.1, .03, .03, 0, .36 + i * .14, 1.54 + i * .03, p.deep, { ch: .005 }); b.b(1.2, .5, .62, 0, .28, -1.22, p.main, { ...P, ch: .03 }).b(.6, .46, .46, 0, .76, -1.24, p.hull, { ...P, t: .9, ch: .03 }).b(.52, .13, .05, 0, .98, -1.0, GL, { m: .85, r: .1, ch: .008 }).b(.66, .05, .54, 0, 1.2, -1.24, p.deep, { ch: .01 }).c(.01, .014, .6, .2, 1.24, -1.3, DK, { seg: 4 });
    for (const [x, z] of [[-.26, .5], [.26, .5], [-.26, -.2], [.26, -.2]]) s.b(.42, .34, .5, x, 0, z, '#6f6a44', { ch: .06, r: 1, m: 0 }); return { body: { g: b, at: [0, 0, 0] }, load: { g: s, at: [0, .31, .25] } };
  },
  // Shipyard: a pier with a covered slip and a gantry crane. Stands on open water.
  slip(p) {
    const b = new Model(), c = new Model(), W = { r: .92, m: 0 }; for (const x of [-1.6, 0, 1.6]) for (const z of [-1.6, -.5, .6, 1.7]) b.c(.09, .09, 1.6, x * .98, -1.4, z, '#5b4a38', { seg: 8, r: 1, m: 0 });
    b.b(1.1, .18, 3.9, -1.42, .12, 0, CC, { ...W, ch: .03 }).b(3.9, .18, .9, 0, .12, -1.5, CC, { ...W, ch: .03 }).b(.5, .18, 3.9, 1.7, .12, 0, CC, { ...W, ch: .03 }); for (let i = 0; i < 6; i++) for (const x of [-1.96, -.87]) b.b(.06, .24, .22, x, .02, -1.6 + i * .62, RB, { ch: .02 });
    b.pr([[-1.9, .3], [.1, .3], [.1, 1.3], [-.9, 1.75], [-1.9, 1.3]], .9, -1.42, 0, 0, p.wall, { ...W, ch: .02 }).pr([[-1.98, 1.27], [-.9, 1.77], [.18, 1.27], [.18, 1.35], [-.9, 1.86], [-1.98, 1.35]], 1.02, -1.42, 0, 0, p.roof, { ...W, ch: .01 }); windows(b, 3, .5, -.96, .8, -.9, Math.PI / 2, .22); b.b(.02, .16, 1.6, -.94, 1.12, -.9, p.mark, { ch: .003, ...W }).b(.5, .6, .04, -1.42, .3, .14, DK, { ch: .008 });
    for (const x of [-.75, 1.7]) for (const z of [-1.1, 1.1]) b.b(.1, 2.0, .1, x, .28, z, ST, { ch: .01, m: .5 }); for (const x of [-.75, 1.7]) b.b(.14, .12, 2.6, x, 2.24, 0, '#c99a2a', { ch: .02 });
    for (const [x, z, k] of [[-1.5, 1.1, '#7a3b22'], [-1.5, 1.55, '#3d4f5e'], [-1.1, 1.3, '#6b6f4a']]) b.b(.34, .3, .4, x, .3, z, k, { ch: .01, ...W });
    c.b(2.6, .14, .14, 0, 0, 0, '#c99a2a', { ch: .02 }).b(.3, .18, .3, .2, -.14, 0, DK, { ch: .02 }).c(.012, .012, .8, .2, -.9, 0, DK, { seg: 4 }).b(.1, .12, .06, .2, -1.0, 0, DK, { ch: .01 }); return { body: { g: b, at: [0, 0, 0] }, crane: { g: c, at: [.47, 2.36, 0] } };
  },

  // Buildings. Fronts are +z; the game turns them to face the camera.
  anchor(p) {
    const b = new Model(), s = new Model(), W = { r: .92, m: 0 }; pad(b, 4, 4, p);
    b.b(3.3, 1.15, 2.3, 0, .1, -.4, p.wall, { ...W, ch: .04 }).b(3.42, .12, 2.42, 0, 1.24, -.4, CC, { ...W, ch: .03 }).b(1.9, .95, 1.6, -.5, 1.34, -.55, p.wall, { ...W, ch: .04 }).b(2.02, .1, 1.72, -.5, 2.28, -.55, CC, { ...W, ch: .03 });
    windows(b, 6, .5, 0, .6, .76, 0, .26); windows(b, 4, .42, -.5, 1.75, .26, 0, .26); windows(b, 3, .5, 1.66, .6, -.4, Math.PI / 2, .26); windows(b, 3, .5, -1.66, .6, -.4, Math.PI / 2, .26);
    b.b(.9, .1, .6, 0, .78, 1.0, CC, { ...W, ch: .02 }).b(.5, .6, .07, 0, .12, .76, DK, { ch: .01 }); for (const k of [-1, 1]) b.c(.04, .04, .68, k * .38, .12, 1.22, ST, { seg: 8 });
    b.b(.5, .26, .4, 1.1, 1.36, -.9, ST, { ch: .02 }).b(.4, .22, .4, 1.1, 1.36, -.2, ST, { ch: .02 }).c(.12, .12, .05, 1.1, 1.62, -.9, DK, { seg: 10 }).b(2.4, .02, .1, 0, 1.1, .765, p.mark, { ch: .003, ...W, rx: Math.PI / 2 });
    for (let i = 0; i < 4; i++) { const q = i * Math.PI / 2 + .78; b.b(.025, 1.7, .025, -.95 + Math.sin(q) * .12, 2.36, -.8 + Math.cos(q) * .12, ST, { ch: .003, m: .5 }); } for (let i = 0; i < 6; i++) b.b(.2, .02, .2, -.95, 2.5 + i * .28, -.8, ST, { ch: .003, m: .5 }); b.c(.01, .014, .8, -.95, 4.0, -.8, DK, { seg: 4 });
    b.c(.022, .03, 2.1, 1.55, .12, 1.4, WH, { seg: 8 }).b(.66, .4, .015, 1.89, 1.78, 1.4, p.mark, { ch: .002, ...W }); fence(b, 1.1, .34, -1.2, .12, 1.6, p); fence(b, .7, .34, 1.0, .12, 1.65, p); b.pr([[-.5, .12], [.5, .12], [.5, .3], [.1, .46], [-.5, .46]], .4, -1.5, 0, 1.0, p.main, { ch: .02 });
    s.c(.04, .05, .26, 0, 0, 0, ST, { seg: 8 }).s(.36, 0, .34, 0, WH, { arc: 1.1, rx: 1.2, r: .7 }).c(.01, .01, .3, 0, .34, .02, DK, { rx: 1.2, seg: 4 });
    return { body: { g: b, at: [0, 0, 0] }, spin: { g: s, at: [0, 2.38, -.3] } };
  },
  turbine(p) {
    const b = new Model(), r = new Model(); pad(b, 2, 2, p);
    b.c(.36, .44, .12, 0, .1, 0, CC, { seg: 18, r: .95, m: 0 }).c(.075, .17, 3.6, 0, .2, 0, WH, { seg: 16, r: .6, m: .1 }).b(.24, .24, .74, 0, 3.72, .02, WH, { ch: .06, r: .6 }).b(.24, .07, .742, 0, 3.8, .02, p.mark, { ch: .004, r: .7 }).b(.46, .42, .36, -.62, .1, .5, p.trim, { ch: .02 }).b(.36, .3, .02, -.62, .16, .69, DK, { ch: .003 }).c(.03, .03, .5, -.4, .14, .3, DK, { rx: 1.2, seg: 6 }).b(.16, .34, .04, 0, .3, .17, DK, { ch: .01 });
    r.c(.03, .11, .2, 0, 0, 0, WH, { rx: Math.PI / 2, seg: 12 }); for (let i = 0; i < 3; i++) { const a = i * 2.0944; r.b(.17, 1.62, .04, -Math.sin(a) * .06, Math.cos(a) * .06, .07, WH, { rz: a, t: .32, ch: .012, r: .55 }).b(.07, .12, .044, -Math.sin(a) * 1.52, Math.cos(a) * 1.52, .07, '#b5382a', { rz: a, ch: .004 }); }
    return { body: { g: b, at: [0, 0, 0] }, rotor: { g: r, at: [0, 3.84, .42] } };
  },
  saltworks(p) {
    const b = new Model(), W = { r: .9, m: .05 }, Z = { r: .5, m: .55 }; pad(b, 4, 3, p);
    for (const x of [-1.35, -.35]) { b.c(.46, .46, 1.75, x, .12, -.7, '#a9aba8', { seg: 22, ...Z }).c(.06, .48, .28, x, 1.87, -.7, '#94978f', { seg: 22, ...Z }); for (let i = 0; i < 5; i++) b.c(.47, .47, .025, x, .35 + i * .34, -.7, ST, { seg: 22, ...Z }); b.b(.06, 1.7, .04, x + .2, .12, -.27, ST, { ch: .004 }); }
    b.pr([[-1.0, .12], [1.0, .12], [1.0, 1.2], [0, 1.62], [-1.0, 1.2]], 1.3, 1.2, 0, -.35, p.wall, { ...W, ch: .02 }).pr([[-1.08, 1.17], [0, 1.64], [1.08, 1.17], [1.08, 1.23], [0, 1.71], [-1.08, 1.23]], 1.42, 1.2, 0, -.35, p.roof, { ...W, ch: .01 });
    b.b(.7, .7, .05, 1.2, .12, .66, DK, { ch: .01 }); for (let i = 0; i < 5; i++) b.b(.68, .012, .02, 1.2, .22 + i * .13, .69, ST, { ch: .002 }); windows(b, 3, .5, .54, .8, -.35, Math.PI / 2, .2);
    b.b(.24, .06, 2.0, -.15, 1.0, .25, DK, { rx: .62, ch: .01 }).b(.3, .04, 2.0, -.15, .95, .25, ST, { rx: .62, ch: .01 }); for (const z of [-.2, .5]) b.b(.04, 1.1 - (z + .2) * .75, .04, -.15, .1, z, ST, { ch: .004 });
    b.add(new THREE.ConeGeometry(.55, .5, 14), '#e6e3da', { x: -1.2, y: .36, z: .75, r: 1, m: 0 }).add(new THREE.ConeGeometry(.38, .34, 12), '#dedad0', { x: -.6, y: .28, z: 1.0, r: 1, m: 0 });
    b.c(.1, .13, 1.4, 1.55, 1.4, -.8, ST, { seg: 12, ...Z }).c(.12, .12, .05, 1.55, 2.78, -.8, DK, { seg: 12 }).b(.02, .26, .9, 1.87, .72, -.35, p.mark, { ch: .003, r: .9, m: 0 });
    return { body: { g: b, at: [0, 0, 0] } };
  },
  muster(p) {
    const b = new Model(), W = { r: .9, m: .05 }; pad(b, 3, 2, p);
    const half = (x, z, l, r) => { const g = new THREE.CylinderGeometry(r, r, l, 20, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(-Math.PI / 2); b.add(g, p.main, { x, y: .12, z, r: .8, m: .2 }); for (let i = 0; i < l * 6; i++) b.add(new THREE.TorusGeometry(r, .014, 4, 18, Math.PI), p.deep, { x: x + (i / (l * 6 - 1) - .5) * l * .98, y: .12, z, ry: Math.PI / 2, smooth: true }); };
    half(-.15, -.3, 2.3, .62); b.b(.04, .5, .34, 1.02, .12, -.3, DK, { ch: .008 }); for (const x of [-.9, -.2, .5]) b.b(.34, .26, .2, x, .36, .22, p.deep, { ch: .02 }).b(.24, .17, .02, x, .41, .325, GL, { ch: .004, m: .8, r: .12 });
    b.b(.62, .44, .46, -1.0, .12, .62, p.wall, { ...W, ch: .02 }).b(.72, .05, .56, -1.0, .55, .62, p.roof, { ...W, ch: .015 }); windows(b, 1, .3, -1.0, .28, .86, 0, .14); fence(b, .9, .26, .2, .12, .78, p); fence(b, .6, .26, 1.0, .12, .78, p);
    b.c(.015, .02, 1.5, 1.3, .12, .5, WH, { seg: 6 }).b(.46, .28, .012, 1.06, 1.3, .5, p.mark, { ch: .002, ...W }); for (let i = 0; i < 3; i++) b.b(.24, .18, .2, 1.25, .12 + (i > 1 ? .18 : 0), -.75 + (i % 2) * .24 + (i > 1 ? .12 : 0), '#6b5a38', { ch: .01, ...W });
    return { body: { g: b, at: [0, 0, 0] } };
  },
  drydock(p) {
    const b = new Model(), W = { r: .9, m: .05 }; pad(b, 4, 3, p);
    b.b(3.5, 1.25, 2.1, 0, .12, -.35, p.wall, { ...W, ch: .03 }); for (let i = 0; i < 4; i++) { const g = new THREE.Shape(); g.moveTo(-.44, 0); g.lineTo(.44, 0); g.lineTo(.44, .46); const e = new THREE.ExtrudeGeometry(g, { depth: 2.16, bevelEnabled: false }); b.add(e, p.roof, { x: -1.32 + i * .88, y: 1.36, z: -1.43, ...W }).b(.03, .34, 1.9, -.865 + i * .88, 1.41, -.35, GL, { ch: .004, m: .8, r: .15 }); }
    for (const x of [-.92, .92]) { b.b(1.3, .95, .05, x, .12, .7, '#50565a', { ch: .01, m: .3 }); for (let i = 0; i < 8; i++) b.b(1.28, .012, .02, x, .18 + i * .11, .73, DK, { ch: .002 }); b.b(1.4, .07, .1, x, 1.07, .72, p.mark, { ch: .01, ...W }); }
    windows(b, 4, .46, 1.77, .75, -.4, Math.PI / 2, .24); windows(b, 4, .46, -1.77, .75, -.4, Math.PI / 2, .24); b.c(.09, .1, .9, -1.55, 1.4, -1.15, ST, { seg: 10, m: .5 }).c(.09, .1, .7, -1.3, 1.4, -1.15, ST, { seg: 10, m: .5 });
    for (let i = 0; i < 4; i++) b.c(.09, .09, .26, 1.72, .12, .85 + i * .14 - .1, ['#7a3b22', '#3d4f5e'][i % 2], { seg: 12 }); b.b(.46, .2, .34, -1.6, .12, 1.15, '#6b5a38', { ch: .01, ...W }); for (let i = 0; i < 3; i++) b.wheel(.15, .1, 0, .27, 1.02 + i * .11);
    return { body: { g: b, at: [0, 0, 0] } };
  },
  roost(p) {
    const b = new Model(), W = { r: .92, m: 0 }; pad(b, 3, 3, p);
    b.c(1.08, 1.12, .07, .3, .1, .25, '#4b4d4e', { seg: 32, ...W }).t(.92, .025, .3, .172, .25, '#e8d9a0', { rx: Math.PI / 2, seg: 40 }).b(.09, .012, .74, .06, .17, .25, WH, { ch: .003 }).b(.09, .012, .74, .54, .17, .25, WH, { ch: .003 }).b(.42, .012, .09, .3, .17, .25, WH, { ch: .003 });
    for (let i = 0; i < 10; i++) { const a = i * .628; b.c(.025, .03, .05, .3 + Math.sin(a) * 1.03, .17, .25 + Math.cos(a) * 1.03, '#ffcf70', { e: .9, seg: 6 }); }
    b.b(.62, 1.75, .62, -1.05, .12, -1.05, p.wall, { ...W, ch: .03 }).b(.92, .42, .92, -1.05, 1.86, -1.05, GL, { m: .85, r: .1, ch: .03, t: 1.06 }).b(.92, .08, .92, -1.05, 1.8, -1.05, CC, { ...W, ch: .02 }).b(1.04, .08, 1.04, -1.05, 2.28, -1.05, p.roof, { ...W, ch: .02 }).c(.01, .015, .7, -1.25, 2.35, -1.2, DK, { seg: 4 }).b(.64, .1, .64, -1.05, 1.4, -1.05, p.mark, { ch: .004, ...W });
    b.c(.2, .2, .9, .75, .34, -1.1, '#b9bab4', { rz: Math.PI / 2, mid: 1, seg: 16, m: .4 }).b(.1, .1, .4, .45, .1, -1.1, DK, { ch: .01 }).b(.1, .1, .4, 1.05, .1, -1.1, DK, { ch: .01 }).c(.02, .02, 1.0, -1.2, .12, .9, ST, { seg: 6 }).add(new THREE.ConeGeometry(.1, .5, 10, 1), '#d8662a', { x: -1.2, y: 1.08, z: 1.14, rx: 1.45 });
    return { body: { g: b, at: [0, 0, 0] } };
  },
  beacon(p) {
    const b = new Model(), s = new Model(), W = { r: .92, m: 0 }; pad(b, 2, 2, p);
    b.b(1.1, .62, .9, -.25, .12, -.35, p.wall, { ...W, ch: .03 }).b(1.2, .08, 1.0, -.25, .73, -.35, p.roof, { ...W, ch: .02 }); windows(b, 2, .4, -.35, .36, .11, 0, .18); b.b(.24, .42, .04, .12, .12, .11, DK, { ch: .008 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.b(.05, 2.5, .05, .25 + x * .26, .8, -.35 + z * .26, ST, { ch: .006, m: .5, rx: -z * .045, rz: x * .045 }); for (let i = 0; i < 7; i++) { const w = .56 - i * .03; b.b(w, .03, .03, .25, .95 + i * .36, -.35 + w / 2, ST, { ch: .003, m: .5, rz: i % 2 ? .0 : .0 }).b(w, .03, .03, .25, .95 + i * .36, -.35 - w / 2, ST, { ch: .003, m: .5 }).b(.03, .03, w, .25 + w / 2, .95 + i * .36, -.35, ST, { ch: .003, m: .5 }).b(.03, .03, w, .25 - w / 2, .95 + i * .36, -.35, ST, { ch: .003, m: .5 }); }
    b.b(.6, .06, .6, .25, 3.28, -.35, p.deep, { ch: .01 }).b(.4, .34, .34, -.7, .12, .6, p.trim, { ch: .02 }).b(.5, .3, .02, -.25, .42, .12, p.mark, { ch: .002, ...W });
    s.c(.07, .09, .22, 0, 0, 0, DK, { seg: 10 }); const g = new THREE.CylinderGeometry(1.0, 1.0, .56, 16, 1, true, -.72, 1.44); g.translate(0, .5, -.8); s.add(g, '#b4b6b0', { m: .4, r: .6 }); const h = new THREE.CylinderGeometry(.985, .985, .55, 16, 1, true, -.72, 1.44); h.scale(-1, 1, 1); h.translate(0, .5, -.8); s.add(h, '#8d9089', { m: .4, r: .6 }); s.b(.04, .04, .6, 0, .46, .1, DK, { ch: .004 }).b(.1, .14, .1, 0, .42, -.2, DK, { ch: .01 });
    return { body: { g: b, at: [0, 0, 0] }, spin: { g: s, at: [.25, 3.34, -.35] } };
  },
  sentry(p) {
    const b = new Model(), t = new Model(), W = { r: .95, m: 0 };
    b.c(.48, .54, 1.5, 0, -.9, 0, CC, { seg: 8, ry: Math.PI / 8, ...W }).c(.52, .5, .1, 0, .58, 0, '#858279', { seg: 8, ry: Math.PI / 8, ...W }); for (let i = 0; i < 12; i++) { const a = i * .5236; b.b(.26, .13, .15, Math.sin(a) * .52, .02 + (i % 2) * .0, Math.cos(a) * .52, '#8d7c57', { ry: a, ch: .04, ...W }).b(.26, .13, .15, Math.sin(a + .26) * .5, .14, Math.cos(a + .26) * .5, '#83734f', { ry: a + .26, ch: .04, ...W }); }
    t.c(.3, .36, .1, 0, 0, 0, p.deep, { seg: 16 }).pr([[-.4, .06], [.28, .06], [.4, .2], [.22, .38], [-.36, .38]], .62, 0, 0, 0, p.hull, { t: .8, ch: .04, r: .75 }).c(.04, .055, 1.15, 0, .22, .3, p.main, { rx: Math.PI / 2, seg: 12 }).c(.06, .06, .14, 0, .22, 1.4, DK, { rx: Math.PI / 2, seg: 10, m: .5 }).b(.01, .1, .3, .3, .16, -.1, p.mark, { ch: .002, ...W }).b(.01, .1, .3, -.3, .16, -.1, p.mark, { ch: .002, ...W }).c(.1, .12, .06, -.08, .38, -.14, p.main, { seg: 12 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .68, 0] } };
  },
  hailbox(p) {
    const b = new Model(), t = new Model(), W = { r: .95, m: 0 };
    b.c(.4, .46, 1.2, 0, -.95, 0, CC, { seg: 14, ...W }); for (let i = 0; i < 12; i++) { const a = i * .5236; if (i === 6) continue; b.b(.26, .14, .16, Math.sin(a) * .46, .06, Math.cos(a) * .46, '#8d7c57', { ry: a, ch: .04, ...W }).b(.26, .13, .15, Math.sin(a + .26) * .45, .19, Math.cos(a + .26) * .45, '#83734f', { ry: a + .26, ch: .04, ...W }); }
    b.c(.14, .2, .42, 0, .22, 0, p.deep, { seg: 12 }); t.b(.3, .14, .34, 0, 0, -.06, p.main, { ch: .03 }).b(.08, .3, .3, -.2, .04, .02, p.main, { ch: .02 }).b(.08, .3, .3, .2, .04, .02, p.main, { ch: .02 }).b(.66, .34, .03, 0, .1, .22, p.hull, { ch: .01, rx: -.2 }).b(.2, .06, .032, 0, .36, .16, p.mark, { ch: .002, rx: -.2, ...W });
    for (const x of [-.11, .11]) t.c(.02, .028, 1.0, x, .26, .05, DK, { rx: .62, seg: 8, m: .6 }).c(.035, .03, .1, x, 1.07, .63, DK, { rx: .62, seg: 8, m: .6 }).b(.07, .12, .3, x, .2, -.08, DK, { rx: -.9, ch: .015 }); t.b(.16, .12, .18, .34, .12, -.02, '#555a3a', { ch: .015 });
    return { body: { g: b, at: [0, 0, 0] }, turret: { g: t, at: [0, .64, 0] } };
  },
  // Heavy coastal gun.
  sunlance(p) {
    const b = new Model(), t = new Model(), W = { r: .94, m: 0 }; pad(b, 3, 3, p);
    b.c(1.2, 1.38, .5, 0, .1, 0, CC, { seg: 20, ...W }).c(1.02, 1.02, .05, 0, .6, 0, DK, { seg: 24 }).b(.6, .5, .1, 0, .1, 1.33, DK, { ch: .01 }); for (let i = 0; i < 9; i++) { const a = i * .698 + .35; b.b(.34, .16, .2, Math.sin(a) * 1.36, .1, Math.cos(a) * 1.36, '#8d7c57', { ry: a, ch: .05, ...W }).b(.34, .16, .2, Math.sin(a) * 1.34, .25, Math.cos(a) * 1.34, '#83734f', { ry: a + .1, ch: .05, ...W }); }
    for (let i = 0; i < 3; i++) b.c(.06, .06, .34, -1.15 + i * .16, .1, 1.2, '#7c6a35', { seg: 10, m: .6 }).c(0, .06, .16, -1.15 + i * .16, .44, 1.2, '#3a3b34', { seg: 10 });
    t.c(.7, .78, .16, 0, 0, 0, p.deep, { seg: 20 }).pr([[-.9, .12], [.4, .12], [.66, .4], [.4, .92], [-.6, 1.0], [-.9, .7]], 1.15, 0, 0, 0, p.hull, { t: .84, ch: .05, r: .78 }).b(.44, .4, .2, 0, .4, .5, p.main, { ch: .04 }).b(.02, .22, .7, .56, .4, -.25, p.mark, { ch: .003, ...W }).b(.02, .22, .7, -.56, .4, -.25, p.mark, { ch: .003, ...W });
    t.c(.11, .17, 2.7, 0, .6, .4, p.main, { rx: .95, seg: 18, r: .65, m: .3 }).c(.2, .2, .6, 0, .72, .58, p.trim, { rx: .95, seg: 18, r: .65 }).c(.15, .15, .22, 0, 2.05, 2.42, DK, { rx: .95, seg: 14, m: .5 });
    return { body: { g: b, at: [0, 0, 0] }, spin: { g: t, at: [0, .66, 0] } };
  },
};

const geoCache = {};
function modelNodes(type, team) {
  const k = type + team; if (geoCache[k]) return geoCache[k];
  const src = BUILDERS[type](PAL[team]), out = {}, seen = new Map();
  for (const n in src) { if (!seen.has(src[n].g)) seen.set(src[n].g, src[n].g.build()); out[n] = { g: seen.get(src[n].g), at: src[n].at, ry: src[n].ry || 0 }; }
  return geoCache[k] = out;
}
function makeModel(type, team, mat) {
  const root = new THREE.Group(), nodes = modelNodes(type, team); root.nodes = {};
  for (const n in nodes) {
    const m = new THREE.Mesh(nodes[n].g, mat); m.position.set(...nodes[n].at); m.rotation.y = nodes[n].ry; m.castShadow = m.receiveShadow = true;
    root.add(m); root.nodes[n] = m;
  }
  return root;
}

// Scenery
function rough(g, R, k, sy = 1) { const p = g.attributes.position, seen = {}; for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join(), s = seen[q] ??= 1 - k / 2 + R() * k; p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * sy, p.getZ(i) * s); } return g; }
function saltGeo() {   // raw salt heaps: low, pointed, slumped
  const m = new Model(), R = makeRng(3); [[0, 0, .62, .36], [.42, .24, .44, .24], [-.36, .3, .48, .27]].forEach(([x, z, r, h], i) => {
    const g = new THREE.ConeGeometry(r, h, 8, 1, true), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = p.getY(k) / h + .5, j = 1 + (R() - .5) * .1; p.setX(k, p.getX(k) * (1 + (1 - t) * .12) * j); p.setZ(k, p.getZ(k) * (1 + (1 - t) * .12) * j); p.setY(k, p.getY(k) - (t > .9 ? h * .1 : 0)); }
    m.add(g, ['#cdc9bb', '#bfbaa9', '#d6d2c6'][i], { x, y: h / 2 - .05, z, r: 1, m: 0, smooth: true }); }); return m.build();
}
function pineGeo(R, col) {
  const m = new Model(), c = new THREE.Color(col); m.c(.05, .1, 1.1, 0, -.2, 0, '#4a3524', { seg: 7, r: 1, m: 0 });
  for (let i = 0; i < 7; i++) { const t = i / 6, r = lerp(.72, .16, t), g = new THREE.ConeGeometry(r, .62 - t * .16, 11, 1, true), p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const j = 1 + (k % 2 ? .2 : -.22) + (R() - .5) * .16; p.setX(k, p.getX(k) * j); p.setZ(k, p.getZ(k) * j); p.setY(k, p.getY(k) - (k % 2 ? .06 : 0)); } m.add(g, '#' + c.clone().offsetHSL(0, 0, t * .05 - .015).getHexString(), { y: .62 + i * .3, ry: R() * 6, r: 1, m: 0 }); } return m.build();
}
function leafGeo(R, col) {
  const m = new Model(), c = new THREE.Color(col); m.c(.06, .12, 1.0, 0, -.2, 0, '#544130', { seg: 7, r: 1, m: 0 }).c(.03, .05, .5, .1, .55, 0, '#544130', { seg: 5, rz: -.7, r: 1, m: 0 }).c(.03, .05, .5, -.1, .5, .05, '#544130', { seg: 5, rz: .7, r: 1, m: 0 });
  for (let i = 0; i < 6; i++) { const a = R() * 6.28, d = i ? .22 + R() * .34 : 0, y = 1.05 + R() * .62, r = .37 + R() * .19; m.add(rough(new THREE.IcosahedronGeometry(r, 1), R, .42, .85), '#' + c.clone().offsetHSL((R() - .5) * .02, 0, (y - 1.35) * .1 + (R() - .5) * .035).getHexString(), { x: Math.sin(a) * d, y, z: Math.cos(a) * d, r: 1, m: 0 }); } return m.build();
}
function bushGeo(R, col) { const m = new Model(); for (let i = 0; i < 3; i++) m.add(rough(new THREE.IcosahedronGeometry(.24 + R() * .12, 1), R, .4, .8), col, { x: (R() - .5) * .5, y: .12 + R() * .1, z: (R() - .5) * .5, r: 1, m: 0 }); return m.build(); }
function tuftGeo(R, B) {   // a clump of grass blades
  const P = [], C = [], Q = [], A = [], a = lin(B.tuft[0]), t = lin(B.tuft[1]); for (let i = 0; i < 9; i++) { const an = R() * 6.28, d = R() * .16, x = Math.sin(an) * d, z = Math.cos(an) * d, h = .13 + R() * .17, b = R() * 6.28, w = .016, lx = (R() - .5) * .16, lz = (R() - .5) * .16; P.push(x - Math.cos(b) * w, 0, z - Math.sin(b) * w, x + Math.cos(b) * w, 0, z + Math.sin(b) * w, x + lx, h, z + lz); C.push(a.r, a.g, a.b, a.r, a.g, a.b, t.r, t.g, t.b); for (let k = 0; k < 3; k++) { Q.push(0, 1, 0); A.push(0, 1, 0); } }
  const g = new THREE.BufferGeometry(); for (const [n, v] of [['position', P], ['normal', Q], ['color', C], ['aM', A]]) g.setAttribute(n, new THREE.Float32BufferAttribute(v, 3)); return g;
}
function boulderGeo(R, col = '#85807a') { const m = new Model(); m.add(rough(new THREE.IcosahedronGeometry(.6, 1), R, .3, .7), col, { r: .95, m: 0 }).add(rough(new THREE.IcosahedronGeometry(.3, 1), R, .3, .7), col, { x: .62, y: -.12, z: .2, r: .95, m: 0 }); return m.build(); }
// An abandoned farm: house, barn and shed in a row.
function farmGeo() {
  const m = new Model(), W = { r: .95, m: 0 }, house = (z, l, w, h, rise, wall, roof) => { const a = w / 2, g = new THREE.Shape(); g.moveTo(-a, 0); g.lineTo(a, 0); g.lineTo(a, h); g.lineTo(0, h + rise); g.lineTo(-a, h); const e = new THREE.ExtrudeGeometry(g, { depth: l, bevelEnabled: false }); m.add(e, wall, { y: -.4, z: z - l / 2, ...W }); const s = Math.hypot(a, rise) + .16, q = Math.atan2(rise, a); for (const k of [-1, 1]) { m.b(s, .07, l + .3, k * (a / 2 + .04), h + rise / 2 - .42, z, roof, { rz: -k * q, ch: .01, ...W }); for (let i = 0; i < 6; i++) m.b(s, .085, .02, k * (a / 2 + .04), h + rise / 2 - .42, z - l / 2 + (i + .5) * l / 6, '#3c2c25', { rz: -k * q, ch: .003, ...W }); } };
  house(3.6, 3.4, 2.6, 1.9, 1.0, '#cfc4ad', '#7a4232'); house(-1.1, 4.2, 3.0, 2.0, 1.3, '#7d3327', '#57534c'); house(-4.9, 1.9, 1.9, 1.4, .6, '#8a7a5e', '#6b4a38');
  m.b(.4, 1.2, .4, .5, 2.1, 4.3, '#8a5646', { ch: .02, ...W }); for (const k of [-1, 1]) windows(m, 3, .95, k * 1.31, .75, 3.6, Math.PI / 2, .5); m.b(.06, 1.2, .55, 1.31, -.3, 4.85, '#4a3524', { ch: .01 }).b(.08, 1.5, 1.5, 1.5, -.3, -1.1, '#5a241b', { ch: .02, ...W }).b(.1, .08, 1.9, 1.52, 0, -1.1, '#d8d0c0', { rx: .75, ch: .01, ...W }).b(.1, .08, 1.9, 1.52, 0, -1.1, '#d8d0c0', { rx: -.75, ch: .01, ...W }); for (let i = 0; i < 4; i++) m.c(.28, .28, .5, -1.75, .1, -2.4 + i * .62, '#b89a52', { rz: Math.PI / 2, mid: 1, seg: 14, ...W });
  return m.build();
}

// ---- City ----
// Plain boxes keep the street fronts light: a whole block is about as heavy as one tank.
const boxy = (m, w, h, d, x, y, z, col, o = {}) => m.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), col, { r: .92, m: 0, ...o, x, y, z });
function cityGeo(R, w, d, floors, style) {
  const m = new Model(), fl = .82, h = .5 + floors * fl, S = CITY[style], wall = S.wall[R() * S.wall.length | 0]; boxy(m, w, h, d, 0, 0, 0, wall); boxy(m, w + .1, .3, d + .1, 0, 0, 0, S.base);
  for (let f = 0; f < floors; f++) {
    const y = .62 + f * fl, shop = !f && S.shops;
    for (const [L, D, ry] of [[w, d, 0], [w, d, Math.PI], [d, w, Math.PI / 2], [d, w, -Math.PI / 2]]) {
      const n = Math.max(1, Math.round(L / (shop ? 1.3 : S.gap))), put = (a, b, c, o, yy, col, e = {}) => { const g = new THREE.BoxGeometry(a, b, c); g.translate(o, b / 2, D / 2); g.rotateY(ry); m.add(g, col, { y: yy, r: .92, m: 0, ...e }); };
      if (S.band) { put(L * .94, .42, .06, 0, y, GL, { m: .85, r: .12 }); for (let i = 0; i <= n; i++) put(.05, .46, .1, (i / n - .5) * L * .94, y - .02, S.trim); }
      else for (let i = 0; i < n; i++) { const o = ((i + .5) / n - .5) * L * .94, lit = R() < .06; if (shop) { put(1.0, .5, .05, o, .34, GL, { m: .8, r: .12 }); put(1.1, .05, .34, o, .88, S.awn[i % S.awn.length]); } else { put(.36, .5, .05, o, y, lit ? WN : GL, lit ? { e: .25 } : { m: .8, r: .12 }); put(.44, .05, .1, o, y - .05, S.trim); if (S.balc && (i + f) % 2) put(.56, .2, .22, o, y - .08, S.trim); } }
      if (f === floors - 1) put(L + .16, .12, .12, 0, h - .06, S.trim);
    }
  }
  if (S.pitch) { const g = new THREE.Shape(), a = w / 2 + .12, r = Math.min(1.1, w * .36); g.moveTo(-a, 0); g.lineTo(a, 0); g.lineTo(0, r); m.add(new THREE.ExtrudeGeometry(g, { depth: d + .2, bevelEnabled: false }), S.roof[R() * S.roof.length | 0], { y: h + .04, z: -d / 2 - .1, r: .95, m: 0 }); boxy(m, .26, .8, .3, w * .24, h + .3, d * .2, '#7d5a4a'); }
  else { boxy(m, w - .2, .04, d - .2, 0, h, 0, S.roof[0]); for (const [a, b, c, e] of [[w, .1, 0, d / 2], [w, .1, 0, -d / 2], [.1, d, w / 2, 0], [.1, d, -w / 2, 0]]) boxy(m, a, .22, b, c, h, e, S.trim); for (let i = 0; i < 4; i++) boxy(m, .3 + R() * .5, .2 + R() * .3, .3 + R() * .4, (R() - .5) * (w - 1), h, (R() - .5) * (d - 1), ['#8e9290', '#6f7472'][i % 2], { m: .3, r: .7 }); boxy(m, .7, .55, .6, (R() - .5) * w * .3, h, (R() - .5) * d * .3, wall); }
  return m.build();
}
const CITY = {
  brick: { wall: ['#8c5442', '#9a6650', '#7c4a3c'], base: '#6d675f', trim: '#c9c0ae', roof: ['#59504a', '#6b3d30'], shops: 1, awn: ['#7a2f28', '#2f5a48', '#c7b48a'], gap: .72, pitch: 1 },
  stucco: { wall: ['#c9b892', '#bfa98a', '#b9b7a8', '#c4a27c'], base: '#7d786e', trim: '#ddd6c4', roof: ['#77706a', '#8a4f3a'], shops: 1, awn: ['#3c5a78', '#8a3b2c'], gap: .75, balc: 1, pitch: 1 },
  flat: { wall: ['#a39d90', '#8f8d86', '#b0a893'], base: '#66645f', trim: '#bcb8ac', roof: ['#5f605e'], gap: .68, balc: 1 },
  office: { wall: ['#7f878a', '#8b8d8a'], base: '#55595b', trim: '#a9adab', roof: ['#5b5e5f'], gap: .9, band: 1 },
  sand: { wall: ['#c2a273', '#b8976a', '#cdb389'], base: '#9a7f58', trim: '#dcc8a0', roof: ['#b59a70'], gap: .85 },
};
function slabGeo(w, d, col) { const m = new Model(); boxy(m, w, .5, d, 0, -.38, 0, col); boxy(m, w + .14, .44, d + .14, 0, -.38, 0, '#8f8c84'); return m.build(); }
function lampGeo() { const m = new Model(); m.c(.03, .05, 2.1, 0, 0, 0, '#3b4042', { seg: 6, m: .4 }).b(.05, .05, .6, 0, 2.06, .26, '#3b4042', { ch: .005 }).b(.12, .05, .26, 0, 2.02, .5, '#fff1cf', { e: .5, ch: .01 }); return m.build(); }
function carGeo(R, col) { const m = new Model(), K = { m: .4, r: .3 }; m.b(.52, .2, 1.2, 0, .12, 0, col, { ...K, ch: .05 }).b(.46, .18, .62, 0, .31, -.06, GL, { m: .85, r: .1, t: .8, ch: .03 }).b(.38, .03, .44, 0, .48, -.06, col, { ...K, ch: .01 }); for (const k of [-1, 1]) for (const z of [-.38, .38]) m.c(.11, .11, .08, k * .24, .11, z, RB, { rz: Math.PI / 2, mid: 1, seg: 10 }); return m.build(); }
