// Renderer: lighting, terrain, water, fog of war, particles and the bloom/tonemap pass.
const TIME = { value: 0 };
const FOW = {
  on: { value: 0 }, tex: { value: null }, n: { value: 1 },
  size() {
    if (this.n.value !== N) {
      this.n.value = N; Object.assign(this, { data: new Uint8Array(NN * 4), seen: new Uint8Array(NN), vis: new Uint8Array(NN), cur: new Float32Array(NN * 2) }); if (this.tex.value) this.tex.value.dispose();
      const t = this.tex.value = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    } this.reset();
  },
  reset() { this.seen.fill(0); this.vis.fill(0); this.cur.fill(0); },
  // Ease the texture towards the current vision so edges do not pop.
  blend(k) {
    const d = this.data, c = this.cur;
    for (let i = 0; i < NN; i++) {
      c[i * 2] += (this.seen[i] - c[i * 2]) * k; c[i * 2 + 1] += (this.vis[i] - c[i * 2 + 1]) * k;
      d[i * 4] = c[i * 2] * 255; d[i * 4 + 1] = c[i * 2 + 1] * 255; d[i * 4 + 3] = 255;
    }
    this.tex.value.needsUpdate = true;
  },
};

function patch(mat, key, ext = {}) {
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = s => {
    s.uniforms.uFow = FOW.tex; s.uniforms.uN = FOW.n; s.uniforms.uOn = FOW.on; s.uniforms.uTime = TIME;
    s.vertexShader = 'varying vec3 vW;\n' + (ext.vd || '') + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wP = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
      wP = instanceMatrix * wP;
      #endif
      vW = (modelMatrix * wP).xyz;` + (ext.v || ''));
    let f = 'varying vec3 vW;\nuniform sampler2D uFow; uniform float uOn; uniform float uN; uniform float uTime;\n' + (ext.fd || '') + s.fragmentShader;
    for (const [a, b] of ext.f || []) f = f.replace(a, b);
    s.fragmentShader = f.replace('#include <dithering_fragment>', `
      vec2 fq = vW.xz / uN;
      vec4 fv = texture2D(uFow, fq);
      vec2 eo = max(max(-fq, fq - 1.), 0.) * uN;
      float edge = 1. - smoothstep(0., 9., max(eo.x, eo.y));
      float seen = smoothstep(.1, .9, fv.r) * edge, vis = smoothstep(.1, .9, fv.g);
      vec3 base = gl_FragColor.rgb, grey = vec3(dot(base, vec3(.3, .5, .2))) * vec3(.82, .88, .95);
      vec3 shaded = mix(mix(base, grey, .45) * .42, base, vis);
      gl_FragColor.rgb = mix(mix(base, base * .35, 1. - edge), mix(vec3(.012, .015, .018), shaded, seen), uOn);`);
  };
  return mat;
}

const R3 = { w: 1, h: 1, quality: 1, tier: 1, tick: 0 };
const cam = { x: 24, z: 24, dist: 36, yaw: Math.PI / 4, pitch: .92, tx: 24, tz: 24, tdist: 36, tyaw: Math.PI / 4, shake: 0 };

function tileTexture(size, fn) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), im = x.createImageData(size, size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const v = fn(i / size, j / size), k = (j * size + i) * 4; im.data[k] = v[0]; im.data[k + 1] = v[1]; im.data[k + 2] = v[2]; im.data[k + 3] = 255; }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

function initRender(canvas) {
  const r = R3.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = true; r.setClearColor('#141719');
  const sc = R3.scene = new THREE.Scene(); R3.cam = new THREE.PerspectiveCamera(34, 1, 4, 260);
  FOW.size();

  // Image-based light from a tiny painted sky.
  const sky = new THREE.Scene(), sm = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;void main(){vec3 d=normalize(p);float h=d.y;vec3 c=mix(vec3(.78,.84,.9),vec3(.24,.42,.72),smoothstep(-.05,.65,h));c=mix(vec3(.16,.17,.11),c,smoothstep(-.12,.04,h));c+=vec3(9.,6.5,4.)*pow(max(dot(d,normalize(vec3(-.55,.62,.25))),0.),180.);gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}' });
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), sm));
  const pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(sky, .02).texture;

  const sun = R3.sun = new THREE.DirectionalLight('#fff0d8', 1.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
  sc.add(sun, sun.target, new THREE.HemisphereLight('#bcd2ea', '#5d5a40', .35));
  sc.fog = new THREE.Fog('#8fa3ad', 60, 190);
  R3.flash = [0, 1, 2].map(() => { const l = new THREE.PointLight('#ffb060', 0, 14, 2); sc.add(l); return l; }); R3.fi = 0;

  R3.mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true }), 'model', {
    vd: 'attribute vec3 aM; varying vec3 vM; varying vec3 vO;\n', v: 'vM = aM; vO = position;', fd: `varying vec3 vM; varying vec3 vO;
      float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
`,
    f: [['#include <color_fragment>', `#include <color_fragment>
      #ifdef LOWQ
      float gr = .5;
      #else
      float gr = n3(vO * 3.5) * .55 + n3(vO * 11. + 4.) * .45;
      #endif
      diffuseColor.rgb *= .74 + .46 * gr; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .15, .09), (1. - smoothstep(0., .5, vO.y)) * smoothstep(.35, .8, gr) * .55);`], ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vM.y + (gr - .5) * .25, .04, 1.);'], ['#include <metalnessmap_fragment>', 'float metalnessFactor = vM.x;'], ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor * vM.z;']],
  });
  R3.ghost = new THREE.MeshBasicMaterial({ color: '#7dffb8', transparent: true, opacity: .5, depthWrite: false });

  // Ground grain and water ripples, both tileable.
  const R = makeRng(5);
  const grain = Array.from({ length: 64 * 64 }, R), gr = (u, v) => grain[(v * 64 & 63) * 64 + (u * 64 & 63)];
  const sn = (u, v, f) => { const x = u * f, y = v * f, i = x | 0, j = y | 0, a = x - i, b = y - j, q = (m, n) => grain[(n % f) * 64 + (m % f)], s = t => t * t * (3 - 2 * t); return lerp(lerp(q(i, j), q(i + 1, j), s(a)), lerp(q(i, j + 1), q(i + 1, j + 1), s(a)), s(b)); };
  const turf = (u, v) => sn(u, v, 8) * .2 + sn(v, u, 16) * .25 + sn(u, v, 32) * .25 + gr(u, v) * .1 + gr(u * 4, v * 4) * .2;
  const detail = tileTexture(512, (u, v) => { const t = turf(u, v), c = 255 * clamp(.5 + t * .85, 0, 1); return [c, c, c * .96]; });
  const bump = tileTexture(512, (u, v) => { const c = 255 * clamp(turf(u, v), 0, 1); return [c, c, c]; });
  const wave = (u, v) => Math.sin((u * 3 + v) * 6.283) + Math.sin((u * -2 + v * 4) * 6.283 + 1) * .7 + Math.sin((u * 7 + v * 5) * 6.283) * .35 + sn(u, v, 16) * 2;
  R3.ripple = tileTexture(256, (u, v) => { const e = 1 / 256, a = wave(u, v), dx = (wave(u + e, v) - a) * 5, dy = (wave(u, v + e) - a) * 5; return [128 - dx * 90, 128 - dy * 90, 240]; });
  R3.terrainMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: .55, map: detail, bumpMap: bump, bumpScale: .09, roughness: 1, metalness: 0 }), 'terrain'); R3.bump = bump;
  R3.waterMat = patch(new THREE.MeshStandardMaterial({ color: lin('#24474d'), normalMap: R3.ripple, normalScale: new THREE.Vector2(.5, .5), roughness: .1, metalness: .05, transparent: true, opacity: .88 }), 'water', {
    f: [['#include <normal_fragment_maps>', `vec3 w1 = texture2D(normalMap, vUv * 22. + uTime * .016).xyz, w2 = texture2D(normalMap, vUv.yx * 15. - uTime * .012).xyz;
      vec3 wn = normalize(vec3((w1.xy + w2.xy - 1.) * .55, 1.)); normal = normalize((viewMatrix * vec4(wn.x, wn.z, wn.y, 0.)).xyz);`]],
  });
  initPost(); initFx();
  R3.world = new THREE.Group(); R3.ents = new THREE.Group(); sc.add(R3.world, R3.ents);
}

const BIOMES = {
  grass: { grass: '#66713a', dark: '#47562b', dry: '#918654', dirt: '#78634a', rockA: '#6f6a63', rockB: '#989188', sand: '#a3916b', pine: ['#2c3f24', '#344a28', '#263a26'], leaf: ['#4c5e2a', '#5b6a30', '#43552a'], bush: '#4d5c2c', tuft: ['#4c5a2a', '#8d9550'], trees: 1, tufts: 1, map: [108, 116, 66] },
  autumn: { grass: '#7d7440', dark: '#5f5c2f', dry: '#a08a50', dirt: '#7a5f43', rockA: '#6d665e', rockB: '#958b7f', sand: '#a08c66', pine: ['#37452a', '#424c2c', '#2f3f29'], leaf: ['#a3602a', '#b98432', '#8a4327'], bush: '#7d6a30', tuft: ['#6d6430', '#b09a58'], trees: 1.1, tufts: .9, map: [128, 112, 64] },
  desert: { grass: '#b0935f', dark: '#9a7c4e', dry: '#c6ac78', dirt: '#8f6f48', rockA: '#8a6a4c', rockB: '#b08f68', sand: '#c9b07e', pine: ['#5c6236'], leaf: ['#6c6d3a'], bush: '#7a7442', tuft: ['#7d6c3c', '#b8a468'], trees: .3, tufts: .3, map: [164, 138, 92] },
  snow: { grass: '#cfd4d6', dark: '#b4bdc2', dry: '#e2e5e5', dirt: '#8d8578', rockA: '#6d7073', rockB: '#a4a9ac', sand: '#a9adaa', pine: ['#4d6152', '#62756a', '#3e5446'], leaf: ['#7b7468'], bush: '#8b958e', tuft: ['#8a8668', '#c2bfa4'], trees: 1.05, tufts: .35, map: [186, 194, 198] },
};
const blockAt = (x, z) => World.grid.get(Math.floor((x - HALF) / BLOCK) + ',' + Math.floor((z - HALF) / BLOCK));
// Fills each city block with a pavement slab, buildings or a park, plus lamps, street trees, cars and lane paint.
function buildCity(R, place, B) {
  const UP = new THREE.Vector3(0, 1, 0), at = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(s, s, s)), dry = World.def.biome === 'desert';
  const st = dry ? ['sand', 'sand', 'flat'] : ['brick', 'stucco', 'flat', 'office'], kit = (w, d, f) => Array.from({ length: 5 }, (_, i) => { const s = st[i % st.length]; return { g: cityGeo(R, w, d, f[0] + (R() * (f[1] - f[0] + 1) | 0), s), L: [] }; });
  const small = kit(4.2, 4.2, dry ? [2, 3] : [3, 4]), row = kit(4.2, 8.9, dry ? [2, 3] : [3, 5]), tower = [5, 6].map(f => ({ g: cityGeo(R, 5.6, 5.6, f, dry ? 'flat' : 'office'), L: [] })), pick = k => k[R() * k.length | 0].L, slabs = [], lamps = [], trees = [], cars = [[], [], []], dash = [], squares = [];
  for (const b of World.blocks) {
    const { x, z } = b; if (b.t === 'square') { squares.push(at(x, 0, z)); continue; }
    if (b.t === 'park') { for (let i = 0; i < 11; i++) trees.push(at(x + (R() - .5) * 8.4, 0, z + (R() - .5) * 8.4, R() * 6, .9 + R() * .5)); } else {
      slabs.push(at(x, 0, z)); const q = R();
      if (q < .14) { pick(tower).push(at(x, .1, z)); for (const [i, j] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) trees.push(at(x + i * 3.9, .1, z + j * 3.9, R() * 6, .7 + R() * .25)); }
      else if (q < .5) { const t = R() < .5; for (const k of [-1, 1]) pick(row).push(t ? at(x + k * 2.35, .1, z) : at(x, .1, z + k * 2.35, Math.PI / 2)); }
      else for (const i of [-1, 1]) for (const j of [-1, 1]) pick(small).push(at(x + i * 2.35, .1, z + j * 2.35, (R() * 4 | 0) * Math.PI / 2));
    }
    for (const [i, j, a] of [[-4.75, -4.75, -2.36], [4.75, 4.75, .78]]) lamps.push(at(x + i, .08, z + j, a));
    for (let k = 0; k < 4; k++) if (R() < .42) { const a = k * Math.PI / 2, o = (R() - .5) * 6; cars[R() * 3 | 0].push(at(x + Math.sin(a) * 5.02 + Math.cos(a) * o, .08, z + Math.cos(a) * 5.02 - Math.sin(a) * o, a + Math.PI / 2, .8)); }
    // Lane paint in the middle of the two streets this block borders.
    for (let o = -4; o <= 4; o += 2) { if (inMap(x + 7, z + o) && !World.solid[cellOf(x + 7, z + o)] && !World.saltMax[cellOf(x + 7, z + o)]) dash.push(at(x + 7, .02, z + o)); if (inMap(x + o, z + 7) && !World.solid[cellOf(x + o, z + 7)] && !World.saltMax[cellOf(x + o, z + 7)]) dash.push(at(x + o, .02, z + 7, Math.PI / 2)); }
  }
  place(slabGeo(10, 10, '#98948a'), slabs, { flat: 1 }); for (const k of [...small, ...row, ...tower]) place(k.g, k.L); place(lampGeo(), lamps); place(B === BIOMES.snow ? pineGeo(R, B.pine[1]) : leafGeo(R, B.leaf[0]), trees);
  ['#7d2f28', '#d8d6cf', '#3a4654'].forEach((c, i) => place(carGeo(R, c), cars[i])); place(new Model().b(.1, .012, .9, 0, 0, 0, '#cfccc0', { ch: .002, r: .95, m: 0 }).build(), dash, { flat: 1 }); place(new Model().b(9.6, .03, 9.6, 0, -.012, 0, '#8d887d', { ch: .005, r: .95, m: 0 }).build(), squares, { flat: 1 });
}

function buildTerrain() {
  const g0 = R3.world; while (g0.children.length) { const c = g0.children[0]; g0.remove(c); c.geometry && c.geometry.dispose(); c.dispose && c.dispose(); } const B = BIOMES[World.def.biome], city = !!World.def.city;
  const g = new THREE.BufferGeometry(), P = new Float32Array(HG * HG * 3), C = new Float32Array(HG * HG * 3), U = new Float32Array(HG * HG * 2), I = new Uint32Array((HG - 1) * (HG - 1) * 6);
  const col = { grass: lin(B.grass), dark: lin(B.dark), dry: lin(B.dry), dirt: lin(B.dirt), rockA: lin(B.rockA), rockB: lin(B.rockB), sand: lin(B.sand), road: lin('#4d4e4f'), road2: lin('#5c5b58'), paved: lin('#86827a'), deep: lin('#26352f'), salt: lin('#cfcabb') }, c = new THREE.Color();
  for (let j = 0; j < HG; j++) for (let i = 0; i < HG; i++) {
    const k = j * HG + i, x = HORG + i * HSTEP, z = HORG + j * HSTEP, h = World.height[k], m = World.mesa[k], p = World.pool[k];
    const sx = World.height[j * HG + Math.min(i + 1, HG - 1)] - World.height[j * HG + Math.max(i - 1, 0)], sz = World.height[Math.min(j + 1, HG - 1) * HG + i] - World.height[Math.max(j - 1, 0) * HG + i], slope = hyp(sx, sz);
    const n = World.noise(x * .09, z * .09, 71), n2 = World.noise(x * .5, z * .5, 73);
    c.copy(col.grass).lerp(col.dark, sstep(.45, .7, n)).lerp(col.dry, sstep(.5, .3, n) * .75).lerp(col.dirt, sstep(.6, .78, n2 * .75 + (1 - n) * .25) * .75);
    if (city) { const bl = blockAt(x, z); c.lerp(col.road, 1 - p).lerp(col.road2, sstep(.45, .75, n2) * .8); if (bl && bl.t === 'park') c.copy(col.grass).lerp(col.dark, n2); }
    for (const w of World.bases) c.lerp(city ? col.paved : col.dirt, (1 - sstep(5, 13, hyp(x - w.x, z - w.z) + n2 * 5)) * .7);
    if (m > .01) { const s = sstep(.3, .7, Math.sin(h * 3.1 + n2 * 4) * .5 + .5); c.lerp(new THREE.Color().copy(col.rockA).lerp(col.rockB, s), sstep(.0, .25, m) * sstep(.45, 1.1, slope + n2 * .3)); }
    if (p > .001) c.lerp(col.sand, sstep(.0, .12, p) * .9).lerp(col.deep, sstep(.25, .8, p));
    for (const f of World.fields) { const d = hyp(x - f.x, z - f.z); if (d < f.r + 3) c.lerp(col.salt, (1 - sstep(f.r - 2.5, f.r + 2.5, d + n2 * 2 - 1)) * .8); }
    P.set([x, h, z], k * 3); C.set([c.r, c.g, c.b], k * 3); U.set([x / 13, z / 13], k * 2);
  }
  let q = 0; for (let j = 0; j < HG - 1; j++) for (let i = 0; i < HG - 1; i++) { const k = j * HG + i; I.set([k, k + HG, k + 1, k + 1, k + HG, k + HG + 1], q); q += 6; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals();
  // The ground is drawn in chunks, so parts outside the view cost nothing. Only chunks with hills cast shadows.
  const CH = 32; for (let z = 0; z < HG - 1; z += CH) for (let x = 0; x < HG - 1; x += CH) {
    const w = Math.min(CH, HG - 1 - x), d = Math.min(CH, HG - 1 - z), J = new Uint32Array(w * d * 6); let o = 0, hill = false;
    for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) { const k = j * HG + i; if (World.mesa[k] > .05) hill = true; J.set([k, k + HG, k + 1, k + 1, k + HG, k + HG + 1], o); o += 6; }
    const c = new THREE.BufferGeometry(); for (const n in g.attributes) c.setAttribute(n, g.attributes[n]); c.setIndex(new THREE.BufferAttribute(J, 1)); c.boundingSphere = new THREE.Sphere(new THREE.Vector3(HORG + (x + w / 2) * HSTEP, 2, HORG + (z + d / 2) * HSTEP), CH * HSTEP * .71 + 5);
    const t = new THREE.Mesh(c, R3.terrainMat); t.castShadow = hill; t.receiveShadow = true; g0.add(t);
  }
  const wg = new THREE.PlaneGeometry(N + 78, N + 78); wg.rotateX(-Math.PI / 2); { const a = wg.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * (N + 78) / 122, a.getY(i) * (N + 78) / 122); } const w = new THREE.Mesh(wg, R3.waterMat); w.position.set(HALF, WATER_Y, HALF); w.receiveShadow = true; g0.add(w);

  const R = makeRng(World.seed + 9), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const at = (x, z) => x < 1 || z < 1 || x > N - 1 || z > N - 1 ? 1 : World.solid[cellOf(x, z)], clearOf = (x, z) => World.wrecks.every(w => hyp(x - w.x, z - w.z) > 8);
  // Scenery is split into map tiles, so tiles outside the view are skipped.
  const TILE = 28, area = (N / 112) ** 2, place = (geo, L, o = {}) => {
    const tiles = new Map(); for (const m of L) { const key = Math.floor(m.elements[12] / TILE) + ',' + Math.floor(m.elements[14] / TILE); if (!tiles.has(key)) tiles.set(key, []); tiles.get(key).push(m); }
    for (const [key, L] of tiles) {
      const [i, j] = key.split(',').map(Number), g = new THREE.BufferGeometry(); for (const q in geo.attributes) g.setAttribute(q, geo.attributes[q]);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3((i + .5) * TILE, 3, (j + .5) * TILE), TILE * .71 + 6);
      const im = new THREE.InstancedMesh(g, R3.mat, L.length); L.forEach((m, q) => im.setMatrixAt(q, m)); im.castShadow = !o.flat && R3.tier > 0; im.userData.cast = !o.flat; im.userData.n = L.length; im.userData.thin = o.thin; if (o.thin !== undefined && !R3.tier) im.count = Math.ceil(L.length * o.thin); im.receiveShadow = true; g0.add(im);
    }
  }, scatter = (geo, n, ok, size, o = {}) => {
    const e = o.out || 0, L = []; let k = 0; n = Math.round(n * area);
    for (let a = 0; a < n * 30 && k < n; a++) {
      const x = -e + R() * (N + 2 * e), z = -e + R() * (N + 2 * e); if (!ok(x, z)) continue; k++; const s = size[0] + R() * (size[1] - size[0]);
      V.set(x, hAt(x, z) - (o.sink || 0) * s, z); Q.setFromAxisAngle(UP, R() * 6.28); S.set(s, s * (.85 + R() * .35), s);
      L.push(M.clone().compose(V, Q, S));
    } place(geo, L, o);
  };
  const steep = (x, z) => Math.abs(hAt(x + .5, z) - hAt(x - .5, z)) + Math.abs(hAt(x, z + .5) - hAt(x, z - .5)), far = (x, z) => World.bases.every(b => hyp(x - b.x, z - b.z) > 12), grove = (x, z) => World.noise(x * .12, z * .12, 91), hill = (x, z) => at(x, z) === 1 && clearOf(x, z) && steep(x, z) < 1.5, open = (x, z) => !at(x, z) && !World.saltMax[cellOf(x, z)];
  if (!city) {
    for (const c of B.pine) scatter(pineGeo(R, c), 520 * B.trees, (x, z) => hill(x, z) && grove(x, z) > .42, [.85, 1.7], { out: 26, thin: .55 });
    for (const c of B.leaf) scatter(leafGeo(R, c), 300 * B.trees, (x, z) => hill(x, z) && grove(x, z) < .54, [.8, 1.35], { out: 22, thin: .55 });
    scatter(bushGeo(R, B.bush), 260 * B.trees, (x, z) => hill(x, z) || (open(x, z) && far(x, z) && grove(x, z) > .58), [.45, 1.0]); scatter(boulderGeo(R, B.rockA), 130, (x, z) => at(x, z) === 1 && clearOf(x, z), [.5, 1.4], { sink: .15 }); scatter(boulderGeo(R, B.rockB), 110, (x, z) => open(x, z) && far(x, z), [.1, .28], { sink: .1 });
    for (let i = 0; i < 3; i++) scatter(tuftGeo(R, B), 2600 * B.tufts, (x, z) => (open(x, z) || hill(x, z)) && World.noise(x * .5, z * .5, 73) < .62, [.7, 1.4], { flat: 1, thin: .25 });
  } else buildCity(R, place, B);
  const fg = farmGeo(); World.wrecks.forEach(w => { const m = new THREE.Mesh(fg, R3.mat); m.position.set(w.x, hAt(w.x, w.z), w.z); m.rotation.y = w.a; m.castShadow = m.receiveShadow = true; g0.add(m); });

  // Salt heaps: three per cell, scaled by what is left.
  const cells = []; for (let i = 0; i < NN; i++) if (World.saltMax[i]) cells.push(i);
  const im = R3.crystals = new THREE.InstancedMesh(saltGeo(), R3.mat, cells.length * 3); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; g0.add(im);
  R3.slot = new Map(); cells.forEach((c, i) => R3.slot.set(c, { i, p: [0, 1, 2].map(() => [c % N + .15 + R() * .7, ((c / N) | 0) + .15 + R() * .7, R() * 6.28, .55 + R() * .65]) }));
  cells.forEach(drawSalt);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
function drawSalt(c) {
  const s = R3.slot.get(c); if (!s) return; const f = World.salt[c] / 880;
  s.p.forEach(([x, z, a, k], n) => { const on = f > n * .12 ? (.35 + f * .85) * k : 0; _v.set(x, hAt(x, z), z); _q.setFromAxisAngle(_up, a); _s.set(on, on * (.7 + f * .6), on); R3.crystals.setMatrixAt(s.i * 3 + n, _m.compose(_v, _q, _s)); });
  R3.crystals.instanceMatrix.needsUpdate = true;
}

// ---- Post: HDR scene, dual-filter bloom, filmic tonemap ----
function initPost() {
  const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (fs, un) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec2 px;' + fs, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...un }, depthTest: false, depthWrite: false });
  const box = 'vec3 S(vec2 o){return texture2D(t,u+o*px).rgb;}';
  const P = R3.post = {
    bright: mk(box + 'void main(){vec3 c=min((S(vec2(-.5))+S(vec2(.5))+S(vec2(.5,-.5))+S(vec2(-.5,.5)))*.25,vec3(12.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.15,2.6,l),1.);}'),
    down: mk(box + 'void main(){gl_FragColor=vec4(S(vec2(0.))*.5+(S(vec2(-1.))+S(vec2(1.))+S(vec2(1.,-1.))+S(vec2(-1.,1.)))*.125,1.);}'),
    up: mk(box + 'void main(){gl_FragColor=vec4((S(vec2(-1.,0.))+S(vec2(1.,0.))+S(vec2(0.,1.))+S(vec2(0.,-1.)))*.1667+(S(vec2(-.5))+S(vec2(.5))+S(vec2(.5,-.5))+S(vec2(-.5,.5)))*.0833,1.);}'),
    out: mk(`uniform sampler2D b;uniform float k;void main(){vec3 c=texture2D(t,u).rgb+texture2D(b,u).rgb*.22;c*=1.05;
      c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,.96);
      c=mix(c,c*vec3(.96,1.,1.03),(1.-l)*.5);vec2 d=u-.5;c*=1.-dot(d,d)*.4;c+=(fract(sin(dot(u,vec2(12.98,78.2))+k)*43758.5)-.5)*.012;gl_FragColor=vec4(c,1.);}`, { b: { value: null }, k: TIME }),
  };
  P.up.blending = THREE.AdditiveBlending; P.up.transparent = true;
  R3.qs = new THREE.Scene(); R3.qc = new THREE.Camera(); R3.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), P.out); R3.quad.frustumCulled = false; R3.qs.add(R3.quad);
}
// Graphics levels. px caps the pixels drawn, which matters most on high-resolution laptop screens.
const TIERS = [
  { n: 'Low', px: 8e5, msaa: 0, shadow: 1024, every: 3, bloom: 0 },
  { n: 'Medium', px: 1.5e6, msaa: 2, shadow: 1536, every: 2, bloom: 1 },
  { n: 'High', px: 2.8e6, msaa: 4, shadow: 2048, every: 2, bloom: 1 },
];
function setTier(t) {
  R3.tier = t; const q = TIERS[t], low = t === 0; R3.quality = 1; R3.r.shadowMap.autoUpdate = false;
  for (const m of [R3.mat, R3.hot]) if (m) { m.defines = { ...m.defines }; if (low) m.defines.LOWQ = 1; else delete m.defines.LOWQ; m.needsUpdate = true; }
  R3.terrainMat.bumpMap = low ? null : R3.bump; R3.terrainMat.needsUpdate = true; R3.flash.forEach((l, i) => l.visible = i < (low ? 1 : 3));
  const s = R3.sun.shadow; s.mapSize.set(q.shadow, q.shadow); if (s.map) { s.map.dispose(); s.map = null; }
  R3.world.children.forEach(c => { if (c.userData.cast !== undefined) c.castShadow = c.userData.cast && !low; if (c.userData.thin !== undefined) c.count = low ? Math.ceil(c.userData.n * c.userData.thin) : c.userData.n; }); if (innerWidth && innerHeight) resizeRender(innerWidth, innerHeight);
}
function resizeRender(w, h) {
  const q = TIERS[R3.tier], pr = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(q.px / (w * h))) * R3.quality; R3.w = w; R3.h = h; R3.r.setPixelRatio(pr); R3.r.setSize(w, h, false); R3.cam.aspect = w / h; R3.cam.updateProjectionMatrix();
  const W = Math.max(2, w * pr | 0), H = Math.max(2, h * pr | 0); if (R3.rt) [R3.rt, ...R3.mips].forEach(t => t.dispose());
  const ms = q.msaa && R3.r.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget; R3.rt = new (ms || THREE.WebGLRenderTarget)(W, H, { type: THREE.HalfFloatType }); if (ms) R3.rt.samples = q.msaa;
  R3.mips = []; for (let i = 1; i < 6; i++) R3.mips.push(new THREE.WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), { type: THREE.HalfFloatType, depthBuffer: false }));
  R3.pscale = H / (2 * Math.tan(R3.cam.fov * Math.PI / 360));
}
function blit(mat, src, dst) { mat.uniforms.t.value = src.texture; mat.uniforms.px.value.set(1 / src.width, 1 / src.height); R3.quad.material = mat; R3.r.setRenderTarget(dst); R3.r.render(R3.qs, R3.qc); }
function renderFrame() {
  const r = R3.r, P = R3.post, m = R3.mips; const q = TIERS[R3.tier]; r.shadowMap.needsUpdate = R3.tick++ % q.every === 0 || R3.r.info.programs.length === 0; r.setRenderTarget(R3.rt); r.render(R3.scene, R3.cam);
  if (!q.bloom) { P.out.uniforms.b.value = null; blit(P.out, R3.rt, null); return; }
  blit(P.bright, R3.rt, m[0]); for (let i = 1; i < m.length; i++) blit(P.down, m[i - 1], m[i]);
  r.autoClear = false; for (let i = m.length - 1; i > 0; i--) blit(P.up, m[i], m[i - 1]); r.autoClear = true;
  P.out.uniforms.b.value = m[0].texture; blit(P.out, R3.rt, null);
}

function updateCamera(dt) {
  const k = 1 - Math.exp(-dt * 12); cam.x += (cam.tx - cam.x) * k; cam.z += (cam.tz - cam.z) * k; cam.dist += (cam.tdist - cam.dist) * k; cam.yaw += (cam.tyaw - cam.yaw) * k;
  const c = R3.cam, y = 0, p = cam.pitch - (36 - Math.min(cam.dist, 36)) * .008, f = Math.cos(p) * cam.dist; cam.shake *= Math.exp(-dt * 6); const s = cam.shake;
  c.position.set(cam.x - Math.sin(cam.yaw) * f + rand(-s, s), y + Math.sin(p) * cam.dist + rand(-s, s), cam.z - Math.cos(cam.yaw) * f); c.lookAt(cam.x, y, cam.z); c.updateMatrixWorld();
  const e = cam.dist * .92 + 6, tx = 2 * e / 1024, sx = Math.round(cam.x / tx / 8) * tx * 8, sz = Math.round(cam.z / tx / 8) * tx * 8, u = R3.sun, o = u.shadow.camera;
  u.target.position.set(sx + Math.sin(cam.yaw) * 4, 0, sz + Math.cos(cam.yaw) * 4); u.position.set(u.target.position.x - 46, 52, u.target.position.z + 21);
  if (Math.abs(o.right - e) > .5) { o.left = o.bottom = -e; o.right = o.top = e; o.near = 5; o.far = 150; o.updateProjectionMatrix(); }
  R3.scene.fog.near = cam.dist * 1.5; R3.scene.fog.far = cam.dist * 4.5 + 40;
}
const _p = new THREE.Vector3();
function toScreen(x, y, z) { _p.set(x, y, z).project(R3.cam); return { x: (_p.x + 1) / 2 * R3.w, y: (1 - _p.y) / 2 * R3.h, in: _p.z < 1 }; }
function toGround(sx, sy) {
  _p.set(sx / R3.w * 2 - 1, 1 - sy / R3.h * 2, .5).unproject(R3.cam).sub(R3.cam.position); const o = R3.cam.position, d = _p; if (d.y > -.02) d.y = -.02; let h = 0, x = 0, z = 0;
  for (let i = 0; i < 5; i++) { const t = (h - o.y) / d.y; x = o.x + d.x * t; z = o.z + d.z * t; h = lerp(h, Math.max(hAt(x, z), WATER_Y), .8); } return { x, z };
}

// ---- Effects: CPU particles in two point clouds, plus instanced bolts, rings, decals, debris ----
class Cloud {
  constructor(n, add) {
    this.n = n; this.i = 0; this.P = new Float32Array(n * 3); this.C = new Float32Array(n * 4); this.S = new Float32Array(n); this.d = Array.from({ length: n }, () => ({ l: 0 }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('c', new THREE.BufferAttribute(this.C, 4)); g.setAttribute('s', new THREE.BufferAttribute(this.S, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { k: { value: 1 } },
      vertexShader: 'attribute vec4 c;attribute float s;varying vec4 v;uniform float k;void main(){v=c;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=s<=0.?0.:s*k/-p.z;}',
      fragmentShader: 'varying vec4 v;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=1.-r;gl_FragColor=vec4(v.rgb' + (add ? '' : '*(.8+.35*(-q.y))') + ',v.a*a*' + (add ? 'a' : 'sqrt(a)') + ');}' });
    this.m = new THREE.Points(g, this.mat); this.m.frustumCulled = false; this.m.renderOrder = add ? 6 : 5; R3.scene.add(this.m);
  }
  put(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 1) { const p = this.d[this.i]; this.P.set([x, y, z], this.i * 3); Object.assign(p, { vx, vy, vz, l: life, L: life, s0, s1, r, g, b, a, grav, drag }); this.i = (this.i + 1) % this.n; }
  tick(dt) {
    for (let i = 0; i < this.n; i++) {
      const p = this.d[i]; if (p.l <= 0) { this.S[i] = 0; continue; } p.l -= dt; const t = 1 - Math.max(p.l, 0) / p.L, k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
      this.P[i * 3] += p.vx * dt; this.P[i * 3 + 1] += p.vy * dt; this.P[i * 3 + 2] += p.vz * dt; this.S[i] = p.l > 0 ? lerp(p.s0, p.s1, Math.sqrt(t)) : 0; this.C.set([p.r, p.g, p.b, p.a * Math.min(1, t * 8) * (1 - t)], i * 4);
    }
    const a = this.m.geometry.attributes; a.position.needsUpdate = a.c.needsUpdate = a.s.needsUpdate = true; this.mat.uniforms.k.value = R3.pscale;
  }
}
const FX = { beams: [] };
function initFx() {
  FX.smoke = new Cloud(2200, false); FX.fire = new Cloud(2200, true);
  const inst = (g, m, n, o = 4) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.renderOrder = o; i.setColorAt(0, new THREE.Color()); i.count = 0; R3.scene.add(i); return i; };
  FX.bolt = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false }), 400);
  const ring = new THREE.RingGeometry(.86, 1, 36); ring.rotateX(-Math.PI / 2); FX.ring = inst(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: .9, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 300, 3);
  const dc = document.createElement('canvas'); dc.width = dc.height = 64; const x = dc.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(14,8,12,.85)'); gr.addColorStop(.55, 'rgba(22,12,16,.5)'); gr.addColorStop(1, 'rgba(22,12,16,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const dg = new THREE.PlaneGeometry(1, 1); dg.rotateX(-Math.PI / 2); FX.decal = new THREE.InstancedMesh(dg, patch(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'decal'), 160); FX.decal.count = 0; FX.di = 0; FX.decal.frustumCulled = false; FX.decal.renderOrder = 1; R3.scene.add(FX.decal);
  FX.debris = []; FX.chunk = new THREE.InstancedMesh(new Model().b(.3, .16, .24, 0, 0, 0, '#4a4048', { ch: .05, r: .8 }).build(), R3.mat, 160); FX.chunk.count = 0; FX.chunk.castShadow = true; FX.chunk.frustumCulled = false; R3.scene.add(FX.chunk);
}
function flash(x, y, z, i, col = '#ffb060') { const l = R3.flash[R3.tier ? R3.fi++ % 3 : 0]; l.color.set(col); l.position.set(x, y + 1, z); l.intensity = i; }
const fx = {
  puff(x, y, z, s, n = 1, c = [.3, .25, .27], a = .5) { for (let i = 0; i < n; i++) FX.smoke.put(x + rand(-s, s) * .4, y, z + rand(-s, s) * .4, rand(-.4, .4) * s, rand(.4, 1.1) * s, rand(-.4, .4) * s, rand(.8, 1.8), s * .4, s * 1.5, ...c, a, 0, 1.2); },
  spark(x, y, z, n, v = 5, c = [5, 2.6, .8]) { for (let i = 0; i < n; i++) FX.fire.put(x, y, z, rand(-v, v), rand(.2, v), rand(-v, v), rand(.2, .6), .2, .04, ...c, 1, 12, 1); },
  muzzle(x, y, z, dx, dz, s, c = [5, 3, 1]) { for (let i = 0; i < 4; i++) FX.fire.put(x, y, z, dx * rand(1, 5) * s, rand(0, .6), dz * rand(1, 5) * s, rand(.05, .13), s * .8, s * .3, ...c, 1); },
  boom(x, y, z, s) {
    for (let i = 0; i < 7 + s * 7; i++) { const a = rand(6.28), v = rand(.5, 2.4) * s; FX.fire.put(x, y + .2, z, Math.cos(a) * v, rand(.3, 2.4) * s, Math.sin(a) * v, rand(.25, .65), s * .8, s * 1.7, 4.2, rand(1.1, 2), .35, .9, 0, 3); }
    FX.fire.put(x, y + .4, z, 0, 0, 0, .13, s * 4, s * 5, 7, 5, 3, 1); fx.puff(x, y + .3, z, s * 1.25, 5 + s * 4, [.12, .095, .11], .75); fx.spark(x, y + .3, z, 6 + s * 7, 4 + s * 2.5);
    flash(x, y, z, 3 + s * 3); if (s > .8) { fx.decal(x, z, s * 2.6); for (let i = 0; i < s * 5; i++) FX.debris.push({ x, y: y + .3, z, vx: rand(-4, 4) * s * .7, vy: rand(3, 8), vz: rand(-4, 4) * s * .7, a: rand(6), w: rand(-9, 9), s: rand(.5, 1.2), l: rand(1.5, 3) }); if (FX.debris.length > 160) FX.debris.splice(0, FX.debris.length - 160); }
  },
  decal(x, z, s) { const i = FX.di++ % 160; _q.setFromAxisAngle(_up, rand(6.28)); FX.decal.setMatrixAt(i, _m.compose(_v.set(x, hAt(x, z) + .05, z), _q, _s.set(s, 1, s))); FX.decal.count = Math.max(FX.decal.count, i + 1); FX.decal.instanceMatrix.needsUpdate = true; },
};
function tickFx(dt) {
  FX.smoke.tick(dt); FX.fire.tick(dt); for (const l of R3.flash) l.intensity *= Math.exp(-dt * 11);
  let k = 0; FX.debris = FX.debris.filter(d => (d.l -= dt) > 0); for (const d of FX.debris) { d.vy -= 16 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.a += d.w * dt; const h = hAt(d.x, d.z) + .05; if (d.y < h) { d.y = h; d.vy *= -.35; d.vx *= .6; d.vz *= .6; d.w *= .5; } _q.setFromAxisAngle(_v.set(.6, .5, .62), d.a); const s = d.s * Math.min(1, d.l * 2); FX.chunk.setMatrixAt(k++, _m.compose(_v.set(d.x, d.y, d.z), _q, _s.set(s, s, s))); } FX.chunk.count = k; FX.chunk.instanceMatrix.needsUpdate = true;
}
function clearFx() { for (const c of [FX.smoke, FX.fire]) c.d.forEach(p => p.l = 0); FX.debris = []; FX.decal.count = FX.di = 0; }
const RING = { k: 0 };
function ring(x, y, z, r, col, b = 1) { if (RING.k > 299) return; _q.identity(); FX.ring.setMatrixAt(RING.k, _m.compose(_v.set(x, y, z), _q, _s.set(r, 1, r))); FX.ring.setColorAt(RING.k++, _c.copy(lin(col)).multiplyScalar(b)); }

// Build-menu pictures come from the real models.
function makeThumbs(types) {
  const c = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(176, 132, false); r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping;
  const s = new THREE.Scene(), k = new THREE.PerspectiveCamera(26, 4 / 3, .1, 100), l = new THREE.DirectionalLight('#ffe7c8', 3.4); l.position.set(-3, 5, 5); const l2 = new THREE.DirectionalLight('#8fa8ff', 1.6); l2.position.set(4, 2, -3); s.add(l, l2, new THREE.HemisphereLight('#dfe6ff', '#b08878', 1.5));
  const out = {}, mat = R3.mat.clone(); mat.onBeforeCompile = R3.mat.onBeforeCompile; mat.customProgramCacheKey = R3.mat.customProgramCacheKey;
  for (const t of types) { const m = makeModel(t, 0, mat), b = new THREE.Box3().setFromObject(m); b.min.y = Math.max(b.min.y, -.1); const ce = b.getCenter(new THREE.Vector3()), q = b.getSize(new THREE.Vector3()).length(); s.add(m); k.position.set(ce.x + q * 1.15, ce.y + q * .95, ce.z + q * 1.35); k.lookAt(ce); r.render(s, k); out[t] = c.toDataURL('image/png'); s.remove(m); }
  mat.dispose(); r.dispose(); r.forceContextLoss(); return out;
}
