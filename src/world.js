import * as THREE from 'three';
import { inkMat, ink, Geo } from './ink.js';
import { Exact as Math } from './exact.js';
import { Solids } from './solids.js';
import { rng, noise, fbm } from './noise.js';
import { DS, smooth } from './track.js';
import { SCENERY } from './scenery.js';
import { landmarks } from './landmarks.js';
import { onlookers } from './woodland.js';
import { look, fx, richMat, skyMat, waterMat, airMesh, streaks } from './rich.js';
import { richer, dressing, Grass } from './foliage.js';

export const M4 = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), V = (x, y, z) => new THREE.Vector3(x, y, z);
export const cone = (r, h, n) => new THREE.ConeGeometry(r, h, n), cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n), ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d), dome = (r) => new THREE.SphereGeometry(r, 10, 5, 0, 6.3, 0, Math.PI / 2);
const FLAGS = [0x2f6fc0, 0xf6f2e6, 0xd63a2f, 0x2f9a5a, 0xf5c22e];
const KINDS = ['tea', 'ladakh', 'sikkim', 'desert', 'highdesert', 'cliff', 'pass', 'plateau', 'ghat', 'coast', 'circuit'];

export class World {
  constructor(track) {
    this.track = track; const st = (this.stage = track.stage), c = st.colors;
    this.scene = new THREE.Scene(); this.solids = new Solids(); this.rich = look.rich && (!st.lab || !!track.city); Geo.parts = this.rich; this.tick = []; this.cull = []; this.n = 0; if (this.rich) this.dressUp(); else this.mat = inkMat();
    ink.uInk.value.set(c.ink); ink.uTint.value.set(st.tint); ink.uNight.value = st.night ? 1 : 0;
    this.scene.fog = new THREE.Fog(c.sky2, st.fog[0], st.fog[1]); this.scene.background = new THREE.Color(c.sky);
    const L = (this.sun = new THREE.DirectionalLight(0xffffff, Math.PI)); this.dir = V(...st.light).normalize();
    L.castShadow = true; L.shadow.mapSize.set(1024, 1024); Object.assign(L.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 160 }); L.shadow.bias = -0.0012; L.shadow.normalBias = 0.05;
    this.scene.add(L, L.target); this.R = rng(77 + (st.base || st.id).length * 3); // the same for every version of a road from the database
    this.sky(); this.terrain(); this.backdrop(); this.road(); this.common(); SCENERY[st.scenery] ? SCENERY[st.scenery](this) : this[st.scenery](); this.gates(); this.weather(); if (!st.lab) landmarks(this); Geo.parts = false; if (this.rich) this.living();
  }
  // The richer look: its own materials and light for this stage (rich.js), and richer plants (foliage.js).
  dressUp() {
    ink.uNight.value = this.stage.night ? 1 : 0; // the shading for night roads is a different one
    const st = this.stage, c = st.colors, L = (this.dressed = dressing(st)), dir = V(...st.light).normalize(), wet = st.weather === 'rain', tint = (i) => ({ value: new THREE.Color(L.leaf[i] ?? 0x808080) });
    fx.uSky.value.set(c.sky); fx.uSun.value.set(c.sun); fx.uSunDir.value.copy(dir); fx.uHaze.value.set(c.sky2); fx.uRange.value.set(...st.fog); fx.uMisc.value.set(wet ? 1.6 : 1, wet ? 1 : 0, -30, 1);
    this.mat = richMat(); this.land = richMat('TERRAIN', { defs: { SANDY: st.scenery === 'desert' ? 1 : 0 } }); this.tar = richMat('ROAD', { defs: { HALF: this.track.w, LITTER: L.leaf.length ? L.litter : 0 }, uniforms: { uLitA: tint(0), uLitB: tint(L.leaf.length - 1) } });
    const leaf = (SWAY, REACT, FADE = 0) => richMat('LEAF', { side: THREE.DoubleSide, defs: { SWAY, REACT, FADE } }); this.greens = { tree: leaf(0.22, 0), low: leaf(0.07, 0.6), rock: richMat('ROCK') }; this.blade = (far) => leaf(0.12, 1, far); this.swaps = new Map();
  }
  living() {
    const L = this.dressed, blades = new Map(), o = new THREE.Object3D(); this.edges = streaks(); this.scene.add(this.edges);
    this.grass = new Grass(this, L, look.grass, (geo, list, far) => { if (!blades.has(far)) blades.set(far, this.blade(far)); const m = new THREE.InstancedMesh(geo, blades.get(far), list.length); list.forEach(([x, y, z, r, s], i) => { o.position.set(x, y, z); o.rotation.set(0, r, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.receiveShadow = true; m.computeBoundingSphere(); this.scene.add(m); return m; });
    const mode = ['leaves', 'motes', 'sand', 'fireflies'].indexOf(L.air); if (mode >= 0) { const cols = [L.leaf, [0xf4e6c8], [0xf6d79a, 0xe8b870], [0xd8ff70, 0xfff0a0]][mode], n = Math.round([110 * L.leaves, 60, 120, 70][mode] * 0.7); if (cols.length && n) { this.centre = new THREE.Vector3(); this.scene.add(airMesh(mode, cols, n, this.centre)); } }
  }
  sea(m, c) { m.userData.sea = true; if (this.rich) m.material = waterMat(c); return m; }
  sky() {
    const c = this.stage.colors;
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { nt: { value: this.stage.night ? 1 : 0 }, a: { value: new THREE.Color(c.sky) }, b: { value: new THREE.Color(c.sky2) }, s: { value: new THREE.Color(c.sun) }, d: { value: V(this.dir.x, 0.2, this.dir.z).normalize() } },
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 v; uniform vec3 a,b,s,d; uniform float nt; void main(){ vec3 n = normalize(v); float h = floor(clamp(n.y*3.2,0.,1.)*6.)/6.; vec3 c = mix(b,a,h);
        float q = dot(n,d); if (nt > .5) { vec2 g = vec2(atan(n.z,n.x)*60., n.y*60.); vec2 id = floor(g); float r = fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453); c = mix(c, s, step(.975,r)*step(length(fract(g)-.5),.16)*step(.08,n.y)*.8); c = mix(c, mix(c,s,.18), step(.985,q)); c = mix(c, s, step(.9985,q)); } else { c = mix(c, mix(c,s,.4), step(.97,q)); c = mix(c, s, step(.988,q)); } gl_FragColor = vec4(c,1.);
#include <colorspace_fragment>
}` });
    if (this.rich) this.scene.background = null; this.dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), this.rich ? skyMat(c, V(this.dir.x, 0.2, this.dir.z).normalize(), this.dressed.cloud) : m); this.dome.renderOrder = this.rich ? 20 : -1; this.dome.frustumCulled = false; this.scene.add(this.dome);
  }
  has(scenery) { return Object.hasOwn(SCENERY, scenery) || KINDS.includes(scenery); }
  height(x, z) { const T = this.track; if (x > T.minX && z > T.minZ && x < T.minX + (T.nx - 1) * T.cell && z < T.minZ + (T.nz - 1) * T.cell) return T.farHeight(x, z); return T.dem(x, z) + this.stage.land(x, z, 400, fbm); }
  landY(x, z, q) { const T = this.track, t = T.landT(q.d); return q.h * (1 - t) + T.farHeight(x, z) * t - 0.4 * (1 - smooth(T.w + T.blend0 - 0.5, T.w + T.blend0 + 2.5, q.d)); }
  tone(h, slope, n, x, z) {
    switch (this.stage.ground) {
      case 'lab': return (Math.floor(x / 20) + Math.floor(z / 20)) & 1;
      case 'green': return slope > 0.95 ? 3 : n > 0.62 ? 2 : n > 0.36 ? 0 : 1;
      case 'rock': return slope > 0.8 ? (n > 0.5 ? 3 : 1) : n > 0.62 ? 2 : n > 0.36 ? 0 : 1;
      case 'patchy': return slope > 0.85 ? 3 : n > 0.52 ? 1 : n > 0.34 ? 0 : 2;
      case 'wood': return slope > 1.7 ? 3 : n > 0.6 ? 2 : n > 0.38 ? 0 : 1;
      case 'coast': return n > 0.6 ? 1 : n > 0.48 ? 3 : n > 0.3 ? 0 : 2;
    }
    switch (this.stage.scenery) {
      case 'tea': return slope > 0.95 ? 3 : n > 0.62 ? 2 : n > 0.36 ? 0 : 1;
      case 'ladakh': return slope > 0.72 - n * 0.35 ? (n > 0.5 ? 2 : 3) : n > 0.55 ? 1 : 0;
      case 'sikkim': return slope > 1.25 ? 3 : n > 0.6 ? 2 : n > 0.35 ? 0 : 1;
      case 'desert': return slope > 0.42 ? 3 : n > 0.6 ? 2 : n > 0.33 ? 0 : 1;
      default: return n > 0.68 ? 3 : n > 0.5 ? 2 : (Math.floor(x / 34) + Math.floor(z / 27)) & 1;
    }
  }
  mesh(p, col) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.land || this.mat); this.scene.add(m); return m; }
  tiles(nx, nz, C, ox, oz, H, skip, CH, shadow, nf = 0.03) {
    const pal = this.stage.colors.lands.map((v) => new THREE.Color(v));
    for (let cj = 0; cj < nz; cj += CH) for (let ci = 0; ci < nx; ci += CH) {
      const p = [], col = [];
      for (let j = cj; j < Math.min(nz, cj + CH); j++) for (let i = ci; i < Math.min(nx, ci + CH); i++) {
        const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; if (skip(a, b, d, e)) continue; const x = ox + i * C, z = oz + j * C, n = noise(x * nf, z * nf);
        for (const tri of [[[0, 0, a], [0, 1, d], [1, 1, e]], [[0, 0, a], [1, 1, e], [1, 0, b]]]) {
          const h0 = H[tri[0][2]], h1 = H[tri[1][2]], h2 = H[tri[2][2]], c = pal[this.tone(h0, (Math.max(h0, h1, h2) - Math.min(h0, h1, h2)) / C, n, x, z)];
          for (const t of tri) { p.push(x + t[0] * C, H[t[2]], z + t[1] * C); col.push(c.r, c.g, c.b); }
        }
      }
      if (p.length) this.mesh(p, col).receiveShadow = shadow;
    }
  }
  terrain() {
    const T = this.track, C = this.stage.mesh || 5, reach = (this.reach = this.stage.reach || 110), nx = Math.floor(((T.nx - 1) * T.cell) / C), nz = Math.floor(((T.nz - 1) * T.cell) / C), H = new Float32Array((nx + 1) * (nz + 1)), D = new Float32Array(H.length).fill(1e9);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = T.minX + i * C, z = T.minZ + j * C, id = j * (nx + 1) + i, near = T.dist[Math.min(T.nz - 1, Math.round((j * C) / T.cell)) * T.nx + Math.min(T.nx - 1, Math.round((i * C) / T.cell))];
      D[id] = near; if (near > reach + 20) continue;
      if (near > T.w + T.blend0 + T.blend + 14) H[id] = T.farHeight(x, z); else { const q = T.nearest(x, z); D[id] = q.d; H[id] = this.landY(x, z, q); }
    }
    this.tiles(nx, nz, C, T.minX, T.minZ, H, (a, b, d, e) => Math.min(D[a], D[b], D[d], D[e]) > reach, 18, true);
  }
  // Real surrounding terrain out to the horizon, at lower detail.
  backdrop() {
    const T = this.track, d = T.route.dem, nx = d.nx - 1, nz = d.nz - 1, H = new Float32Array(d.nx * d.nz), N = new Float32Array(H.length);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = d.x + i * d.c, z = d.z + j * d.c, id = j * d.nx + i, u = Math.round((x - T.minX) / T.cell), v = Math.round((z - T.minZ) / T.cell), near = u >= 0 && v >= 0 && u < T.nx && v < T.nz ? T.dist[v * T.nx + u] : 1e9; N[id] = near; H[id] = this.height(x, z) - 9 * (1 - smooth(this.reach - 20, this.reach + 45, near)); }
    const r = this.reach - 45; this.tiles(nx, nz, d.c, d.x, d.z, H, (a, b, c, e) => Math.max(N[a], N[b], N[c], N[e]) < r, 40, false, 0.0045);
  }
  at(i, left, up = 0) { const T = this.track; i = Math.min(T.n - 1, Math.max(0, Math.round(i))); return [T.x[i] + Math.cos(T.a[i]) * left, T.y[i] + up, T.z[i] - Math.sin(T.a[i]) * left]; }
  road() {
    const T = this.track, st = this.stage, c = st.colors, w = T.w, s0 = st.surface, tar = s0 === 'tarmac' || s0 === 'track' || s0 === 'wet', wood = st.scenery === 'woodland', o = st.scenery === 'circuit' ? 5 : T.blend0 + 1;
    const xs = tar ? [-w - o, -w, -w + 0.3, -w + 0.48, w - 0.48, w - 0.3, w, w + o] : [-w - o, -w, -w * 0.5, -w * 0.17, w * 0.17, w * 0.5, w, w + o];
    const sh = tar ? (c.verge ?? (wood ? c.lands[1] : s0 === 'track' ? c.lands[0] : c.lands[3])) : c.edge, cl = tar ? [sh, c.road, c.edge, c.road, c.edge, c.road, sh] : [c.edge, c.road, c.rut, c.road, c.rut, c.road, c.edge];
    const code = (n) => ({ tarmac: 1, track: 1, wet: 2, broken: 3, gravel: 4, mud: 5, sand: 6, snow: 7, ice: 8 })[n] || 4, main = code(s0), odd = st.patch ? code(st.patch.surface) : main; // what the richer look draws on each strip: 0 verge, 9 paint, 10 kerbs
    for (let s = 0; s < T.n - 1; s += 60) {
      const g = new Geo(), where = [], e = Math.min(T.n - 1, s + 60);
      const inc = st.fine ? 1 : 2; for (let i = s; i < e; i += inc) {
        const j = Math.min(e, i + inc), wob = (q, x) => (!tar && Math.abs(x) < w - 0.1 ? x + (noise(q * 0.12, x) - 0.5) * 0.7 : x), pt = T.patch[i], lay = (a, b, k) => { const p = i * DS, q = j * DS; where.push(a, p, k, a, q, k, b, q, k, a, p, k, b, q, k, b, p, k); };
        for (let k = 0; k < 7; k++) { const y0 = k === 0 ? -0.5 : 0, y1 = k === 6 ? -0.5 : 0; let col = cl[k]; if (T.mix && k > 0 && k < 6) col = st.mixColor(T.mix[i]); else if (pt && k > 0 && k < 6) col = (k & 1) === 0 && !tar ? new THREE.Color(c.patch).multiplyScalar(0.9) : c.patch;
          g.quad(this.at(i, wob(i, xs[k]), y0), this.at(j, wob(j, xs[k]), y0), this.at(j, wob(j, xs[k + 1]), y1), this.at(i, wob(i, xs[k + 1]), y1), col); lay(xs[k], xs[k + 1], k === 0 || k === 6 ? 0 : pt ? odd : tar && (k === 2 || k === 4) ? 9 : main); }
        if (wood && tar) { const strip = (a, b, up, col) => { g.quad(this.at(i, a, up), this.at(j, a, up), this.at(j, b, up), this.at(i, b, up), col); lay(a, b, up > 0.03 ? 9 : 10); }; if (!pt) strip(-0.11, 0.11, 0.05, c.line ?? 0xf0a020); for (const a of [-w - 0.45, w]) strip(a, a + 0.45, 0.01, 0xa8a69e); } // one unbroken centre line and a concrete gutter each side
        else if ((s0 === 'tarmac' || s0 === 'wet') && !pt && (i / 2) % 3 === 0) { g.quad(this.at(i, -0.08, 0.02), this.at(j, -0.08, 0.02), this.at(j, 0.08, 0.02), this.at(i, 0.08, 0.02), 0xf4c93a); lay(-0.08, 0.08, 9); }
        if (st.scenery === 'circuit' && Math.abs(T.k[i]) > 1 / 260) for (const sd of [1, -1]) { lay(w, w + 1.2, 10); g.quad(this.at(i, sd > 0 ? w : -w - 1.2, 0.03), this.at(j, sd > 0 ? w : -w - 1.2, 0.03), this.at(j, sd > 0 ? w + 1.2 : -w, 0.03), this.at(i, sd > 0 ? w + 1.2 : -w, 0.03), (i / 2) & 1 ? 0xf4f0e4 : 0xdc3b2c); }
      }
      const geo = g.build(); if (this.rich) geo.setAttribute('road', new THREE.Float32BufferAttribute(where, 3)); const m = new THREE.Mesh(geo, this.tar || this.mat); m.receiveShadow = true; this.scene.add(m);
    }
  }
  solid(x, z, r) { this.solids.add(x, z, r); }
  near(x, z) { return this.solids.near(x, z); }
  // Instances grouped by area; far or off-screen groups are skipped.
  scatter(geo, list, shadow = true, far = 420) {
    let swap = null; if (this.rich) { if (!this.swaps.has(geo)) this.swaps.set(geo, richer(geo, this.stage, list.length)); swap = this.swaps.get(geo); }
    const cells = new Map(), o = new THREE.Object3D(); for (const t of list) { const k = Math.floor(t.x / 90) + ':' + Math.floor(t.z / 90); (cells.get(k) || cells.set(k, []).get(k)).push(t); }
    for (const l of cells.values()) { const m = new THREE.InstancedMesh(swap ? swap.near : geo, swap ? this.greens[swap.kind === 'rock' ? 'rock' : ['bush', 'scrub', 'hedge'].includes(swap.kind) ? 'low' : 'tree'] : this.mat, l.length); l.forEach((t, i) => { o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.r, 0); o.scale.set(t.s * (t.w || 1), t.s, t.s * (t.w || 1)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); this.scene.add(m); const mid = m.boundingSphere.center, end = far + m.boundingSphere.radius; if (!swap || !swap.far) { this.cull.push([m, mid, end]); continue; }
      // Far away a plant is drawn with fewer corners.
      const cut = ['bush', 'hedge', 'rock', 'palm'].includes(swap.kind) ? 55 : 80, f = new THREE.InstancedMesh(swap.far, m.material, l.length); f.instanceMatrix = m.instanceMatrix; f.boundingSphere = m.boundingSphere; f.receiveShadow = true; f.visible = false; this.scene.add(f); this.cull.push([m, mid, cut], [f, mid, end, cut]);
      // The simple shape also casts the shadow, which nobody can tell apart. It is left out of the picture itself.
      if (shadow) { m.castShadow = false; const d = new THREE.InstancedMesh(swap.far, this.mat, l.length); d.instanceMatrix = m.instanceMatrix; d.boundingSphere = m.boundingSphere; d.castShadow = true; d.onBeforeRender = () => { d.count = 0; }; d.onAfterRender = () => { d.count = l.length; }; this.scene.add(d); this.cull.push([d, mid, 100]); } }
  }
  spots(n, min, max, test) {
    const T = this.track, R = this.R, out = [];
    for (let i = 0; i < n; i++) { const id = Math.floor(R() * T.n), side = R() < 0.5 ? -1 : 1, off = T.w + min + Math.pow(R(), 1.4) * (max - min), [x, , z] = this.at(id, side * off), q = T.nearest(x, z); if (q.d < T.w + min * 0.95 || (test && !test(x, z, q))) continue; out.push({ x, z, y: this.landY(x, z, q) - 0.12, r: R() * 6.28, s: 0.75 + R() * 0.6, d: q.d }); }
    return out;
  }
  block(l, r) { l.forEach((t) => this.solid(t.x, t.z, r * t.s)); return l; }
  // Things parked beside the road, facing along it.
  beside(geo, places, off, r, turn = 0, up = -0.3) { const T = this.track, l = []; for (const [f, sd] of places) { const i = Math.round(f * T.n); let side = sd; if (T.wall[side > 0 ? 0 : 1][i]) side = -side; const o = side * (T.w + off), [x, , z] = this.at(i, o), q = T.nearest(x, z); if (q.d < T.w + off - 0.8) continue; l.push({ x, z, y: Math.max(this.landY(x, z, q), q.h - 0.35) + (up + 0.3), r: T.a[i] + (side > 0 ? turn : turn + Math.PI), s: 1 }); if (r) this.solid(x, z, r); } this.scatter(geo, l); return l; }
  board(text, sub, f, side, bg = '#1d6b4a', fg = '#fff') {
    if (this.stage.signs) { const s = this.stage.signs[(this.signs = (this.signs ?? -1) + 1)]; if (!s) return; [text, sub, f, side, bg = this.stage.scenery === 'woodland' ? '#1f56a8' : '#1d6b4a', fg = '#fff'] = s; } // roads that share scenery bring their own words
    const T = this.track, i = Math.round(f * T.n), c = document.createElement('canvas'); c.width = 512; c.height = 224; const x = c.getContext('2d'); x.fillStyle = fg; x.fillRect(0, 0, 512, 224); x.fillStyle = bg; x.fillRect(9, 9, 494, 206); x.fillStyle = fg; x.textAlign = 'center'; let z = 92; do { x.font = `900 ${z}px "Big Shoulders Display", sans-serif`; z -= 4; } while (x.measureText(text).width > 460); x.fillText(text, 256, 112); x.font = '800 38px Overpass, sans-serif'; x.fillText(sub, 256, 178);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (T.wall[side > 0 ? 0 : 1][i]) side = -side; const [X, Y, Z] = this.at(i, side * (T.w + 2.6)), g = new THREE.Group(), b = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.5), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); b.position.y = 2.4;
    const p = new THREE.Mesh(new Geo().box(0.12, 2.6, 0.12, 1.3, 1, -0.08, 0x3a3850).box(0.12, 2.6, 0.12, -1.3, 1, -0.08, 0x3a3850).build(), this.mat); p.castShadow = true; g.add(b, p); g.position.set(X, Y - 0.2, Z); g.rotation.y = T.a[i] + Math.PI + side * 0.25; this.scene.add(g); this.solid(X, Z, 0.8);
  }
  common() {
    if (this.stage.lab) return;
    if (this.stage.scenery === 'woodland') return onlookers(this); // these roads bring their own rails and posts
    const T = this.track, st = this.stage, R = this.R;
    // Parapet blocks in black and white
    const wl = []; for (const s of [0, 1]) for (let i = 2; i < T.n - 2; i += 2) if (T.wall[s][i]) { const [x, y, z] = this.at(i, (s ? -1 : 1) * (T.w + 1.15), -0.25); wl.push({ x, y, z, r: T.a[i], s: 1 }); }
    if (!st.walled) this.scatter(new Geo().box(0.42, 1, 2.7, 0, 0.4, 0, 0xf4f0e4).box(0.44, 1.01, 0.62, 0, 0.4, 0.68, 0x2a2838).box(0.44, 1.01, 0.62, 0, 0.4, -0.68, 0x2a2838).build(), wl, true, 600);
    // Kilometre stones: yellow cap, white base
    if (st.scenery !== 'circuit') { const stone = new Geo().box(0.5, 0.6, 0.26, 0, 0.3, 0, 0xf6f2e6).add(cyl(0.25, 0.25, 0.26, 10), 0xf5b81f, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.62, 0)).box(0.32, 0.07, 0.28, 0, 0.36, 0, 0x2a2838).box(0.22, 0.07, 0.28, 0, 0.22, 0, 0x2a2838).build(), l = []; for (let s = 100; s < T.length - 60; s += 200) l.push([s / T.length, 1]); this.beside(stone, l, 1.5, 0); }
    // Corner posts
    const posts = []; for (const n of T.notes) for (let s = n.s; s < n.end; s += n.grade < 3 ? 7 : 12) { const i = Math.round(s / DS), sd = n.dir > 0 ? 0 : 1; if (T.wall[sd][Math.min(T.n - 1, i)]) continue; const [x, y, z] = this.at(i, n.dir * (T.w + (st.scenery === 'circuit' ? 5.5 : 1.1)), -0.25); posts.push({ x, y, z, r: T.a[Math.min(T.n - 1, i)], s: 1 }); }
    this.scatter(new Geo().box(0.14, 1, 0.14, 0, 0.5, 0, 0xf4efe0).box(0.16, 0.22, 0.16, 0, 0.86, 0, 0xe2502f).build(), posts, false);
    // Onlookers
    const cols = [0xe2502f, 0xf5c945, 0x2b8c96, 0xd84f8c, 0xf4efe0], skin = 0x9a6244;
    cols.forEach((c, k) => { const g = new Geo().add(cyl(0.17, 0.3, 1.1, 6), c, M4(0, 0.55, 0)).add(ico(0.17, 1), skin, M4(0, 1.27, 0)); if (k % 2 === 0) g.add(new THREE.TorusGeometry(0.13, 0.08, 5, 8).rotateX(Math.PI / 2), cols[(k + 2) % 5], M4(0, 1.4, 0)); else g.add(ico(0.16), 0x2a2030, M4(0, 1.36, -0.05)); const l = []; for (const s0 of [T.start, T.finish]) for (let q = 0; q < 6; q++) { const i = Math.round((s0 - 6 + R() * 28) / DS); let sd = R() < 0.5 ? 1 : -1; if (T.wall[sd > 0 ? 0 : 1][i]) sd = -sd; const o = st.scenery === 'circuit' ? 9 : 2.5, [x, , z] = this.at(i, sd * (T.w + o + R() * 1.8)), qn = T.nearest(x, z); l.push({ x, y: this.landY(x, z, qn) + 0.02, z, r: R() * 6, s: 0.95 + R() * 0.15 }); } this.scatter(g.build(), l); });
  }
  truck(c1, c2) { const g = new Geo().box(1.5, 0.5, 5.8, 0, 0.92, 0, 0x2a2838).box(2.2, 1.7, 1.7, 0, 1.75, 2.2, c1).box(2.24, 0.6, 0.1, 0, 2.1, 3.06, 0x22304a).box(2.3, 0.5, 1.3, 0, 2.85, 2.1, c2).box(2.0, 0.24, 0.12, 0, 2.86, 2.8, 0xf6f2e6).box(2.3, 1.7, 4.4, 0, 2, -0.95, c2).box(2.34, 0.3, 4.44, 0, 2.6, -0.95, c1).box(2.34, 0.2, 4.44, 0, 1.6, -0.95, 0xf6f2e6).box(2.1, 0.9, 4.1, 0, 3.05, -0.95, 0xb48a55).box(2.2, 0.3, 0.2, 0, 0.75, 3.1, 0xf5c22e); for (let k = 0; k < 5; k++) g.box(0.26, 0.26, 0.05, -0.84 + k * 0.42, 1.98, -3.18, FLAGS[k], 0, 0, 0.78).box(0.05, 0.26, 0.26, 1.18, 2.12, 0.8 - k * 0.85, FLAGS[k], 0, 0.78).box(0.05, 0.26, 0.26, -1.18, 2.12, 0.8 - k * 0.85, FLAGS[k], 0, 0.78); for (const s of [1, -1]) for (const z of [2.1, -1.2, -2.3]) g.add(cyl(0.5, 0.5, 0.36, 12), 0x1c1a2b, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.95, 0.5, z)); return g.build(); }
  rickshaw(c) { const g = new Geo().box(1.2, 0.7, 1.7, 0, 0.62, -0.3, c).box(0.8, 0.8, 0.4, 0, 0.75, 0.75, c).box(1.24, 0.1, 2.0, 0, 1.75, -0.1, 0xf5c22e).box(1.2, 0.72, 0.06, 0, 1.35, -1.12, 0xf5c22e).box(1.0, 0.6, 0.05, 0, 1.4, 0.86, 0x22304a, 0, -0.2).box(1.0, 0.3, 0.5, 0, 1.05, -0.6, 0x7a2f3a); for (const s of [1, -1]) g.box(0.06, 0.8, 0.06, s * 0.56, 1.35, 0.6, 0x1c1a2b).add(cyl(0.24, 0.24, 0.14, 10), 0x1c1a2b, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.58, 0.24, -0.75)); g.add(cyl(0.24, 0.24, 0.14, 10), 0x1c1a2b, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.24, 1)).add(cyl(0.11, 0.11, 0.06, 8), 0xfff2b8, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.85, 0.97)); return g.build(); }
  cow(c) { const g = new Geo().box(0.62, 0.7, 1.5, 0, 1, 0, c).add(ico(0.3), c, M4(0, 1.45, 0.45)).box(0.34, 0.4, 0.56, 0, 1.35, 1.0, c, 0, 0.3).box(0.05, 0.3, 0.05, 0.15, 1.65, 0.9, 0x3a3048, 0, 0, -0.4).box(0.05, 0.3, 0.05, -0.15, 1.65, 0.9, 0x3a3048, 0, 0, 0.4).box(0.05, 0.7, 0.05, 0, 0.95, -0.78, 0x3a3048); for (const x of [0.2, -0.2]) for (const z of [0.55, -0.55]) g.box(0.15, 0.7, 0.15, x, 0.35, z, c); return g.build(); }
  stall(c) { const g = new Geo().box(2.6, 0.95, 1.1, 0, 0.45, 0.3, c).box(2.7, 0.08, 1.2, 0, 0.95, 0.3, 0xf6f2e6).box(2.8, 0.1, 2.4, 0, 2.35, -0.1, 0xe2502f, 0, 0.12).box(2.6, 2.5, 0.08, 0, 1.18, -1.0, 0x3a6f8c); for (const x of [1.3, -1.3]) g.box(0.08, 2.3, 0.08, x, 1.15, 0.9, 0x4a3a3a); for (let k = 0; k < 4; k++) g.add(cyl(0.09, 0.09, 0.2, 6), FLAGS[k], M4(-0.8 + k * 0.5, 1.1, 0.4)); g.add(cyl(0.16, 0.2, 0.3, 8), 0xc9ccd2, M4(0.95, 1.15, 0.2)); return g.build(); }
  flagLines(fs) { // strings of cloth flags across the road
    const T = this.track; for (const f of fs) { const i = Math.round(f * T.n), g = new Geo(), W = T.w + 2.1, h = 5.6; for (const s of [1, -1]) g.box(0.14, h + 0.4, 0.14, s * W, h / 2 - 0.2, 0, 0x5a4a4a); const n = 22, p = (u) => [-W + 2 * W * u, h - Math.sin(Math.PI * u) * 1.1, 0]; for (let k = 0; k < n; k++) { const a = p(k / n), b = p((k + 0.82) / n), d = 0.55; for (const [q, r] of [[a, b], [b, a]]) g.quad(q, r, [r[0], r[1] - d, 0.12], [q[0], q[1] - d, 0.12], FLAGS[k % 5]); } const m = new THREE.Mesh(g.build(), this.mat); m.castShadow = true; const q = T.pose(i * DS); m.position.set(q.x, q.y, q.z); m.rotation.y = q.a; this.scene.add(m); } }
  stupa(places) { const g = new Geo().box(3, 0.6, 3, 0, 0.3, 0, 0xf6f2e6).box(2.4, 0.5, 2.4, 0, 0.85, 0, 0xd8452f).box(2, 0.4, 2, 0, 1.3, 0, 0xf6f2e6).add(dome(1.05), 0xf6f2e6, M4(0, 1.5, 0)).box(0.55, 0.45, 0.55, 0, 2.7, 0, 0xf5b81f).add(cone(0.3, 1.3, 8), 0xe8a21c, M4(0, 3.5, 0)).add(ico(0.16), 0xf5c22e, M4(0, 4.25, 0)).build(); this.beside(g, places, 5, 1.9); }

  gopuram() { const g = new Geo().box(3.4, 2.2, 3.4, 0, 1, 0, 0xf3e3bf).box(1, 1.6, 0.1, 0, 0.8, 1.72, 0x3a2030); let y = 2.1; [[3, 0xe2502f], [2.5, 0xf5c22e], [2, 0x2b8c96], [1.5, 0xd84f8c]].forEach(([w, c]) => { g.box(w, 0.85, w * 0.8, 0, y + 0.42, 0, c); for (const x of [-0.35, 0, 0.35]) g.box(0.16 * w, 0.5, 0.06, x * w * 0.8, y + 0.42, w * 0.4 + 0.02, 0xf6f2e6); y += 0.85; }); g.add(cyl(0.45, 0.45, 1.5, 8), 0xf5b81f, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, y + 0.3, 0)); return g.build(); }

  tea() {
    const T = this.track, R = this.R, rows = [];
    for (let i = 6; i < T.n - 6; i++) for (const s of [1, -1]) for (let r = 0; r < 7; r++) { if (noise(i * 0.03, s * 7 + 20) < 0.32 || (T.wall[s > 0 ? 0 : 1][i] && r < 1)) continue; const o = T.w + 3.6 + r * 2.5, [x, , z] = this.at(i, s * o), q = T.nearest(x, z); if (q.d < o - 0.5) continue; rows.push({ x, z, y: this.landY(x, z, q) - 0.12, r: T.a[i] + Math.PI / 2, s: 0.9 + R() * 0.2 }); }
    this.scatter(new Geo().add(ico(0.75), 0x3f8a4c, M4(0, 0.32, 0).scale(V(1.5, 0.8, 0.95))).build(), rows, false, 190);
    const oak = new Geo().add(cyl(0.1, 0.2, 7, 5), 0x8d7a70, M4(0, 3.4, 0)); for (const [y, r, x] of [[4.2, 1.1, 0.2], [5.7, 1.25, -0.2], [7.2, 0.95, 0.1]]) oak.add(ico(r), y > 5 && y < 6 ? 0x4c8f58 : 0x35784e, M4(x, y, 0).scale(V(1, 0.75, 1))); this.scatter(oak.build(), this.block(this.spots(520, 3.6, 100), 0.35), true, 520);
    this.scatter(new Geo().add(ico(1), 0x8b7f86, M4(0, 0.2, 0).scale(V(1.3, 0.9, 1))).build(), this.spots(130, 4, 60));
    const hut = new Geo().box(6, 2.64, 3, 0, 1.12, 0, 0xf1e6c8).box(6.05, 0.5, 3.05, 0, 0.3, 0, 0x2b8c96); for (const x of [-2, 0, 2]) hut.box(0.8, 1.5, 0.1, x, 0.75, 1.52, 0x7a2f3a); hut.quad([-3.4, 2.1, 2], [3.4, 2.1, 2], [3.4, 3.4, 0], [-3.4, 3.4, 0], 0xd9532f).quad([3.4, 2.1, -2], [-3.4, 2.1, -2], [-3.4, 3.4, 0], [3.4, 3.4, 0], 0xb83f2b); this.scatter(hut.build(), this.block(this.spots(26, 14, 60), 3), true, 700);
    // Hill shrine with a stepped, painted tower
    this.beside(this.gopuram(), [[0.3, 1], [0.78, -1]], 7, 2.4, -Math.PI / 2);
    this.beside(this.truck(0xe2702f, 0x2f7fb0), [[0.17, 1], [0.62, -1]], 2.6, 1.8); this.beside(this.rickshaw(0x2f8f5a), [[0.09, -1], [0.45, 1], [0.86, 1]], 2.2, 1); this.beside(this.stall(0x2b8c96), [[0.12, -1], [0.55, 1]], 4, 1.6, -Math.PI / 2); this.board('MUNNAR', 'Kerala hills, 1,600 m', 0.03, -1);
  }
  ladakh() {
    this.scatter(new Geo().add(ico(1), 0x9b7f72, M4(0, 0.3, 0).scale(V(1.3, 0.9, 1))).add(ico(0.7), 0xf5f8fb, M4(0.05, 0.85, 0).scale(V(1.3, 0.45, 1))).build(), this.block(this.spots(520, 3.4, 90), 0.95), true, 520);
    this.scatter(new Geo().add(ico(1.2), 0xf5f8fb, M4(0, 0, 0).scale(V(1.6, 0.6, 1.1))).build(), this.spots(700, 1.8, 50), false, 260);
    this.flagLines([0.05, 0.34, 0.63, 0.97]); this.stupa([[0.11, -1], [0.5, -1], [0.9, -1], [0.93, -1]]);
    const wall = new Geo(); for (let k = 0; k < 9; k++) wall.box(0.9, 0.4 + (k % 3) * 0.12, 0.7, 0, 0.25, -3 + k * 0.72, k & 1 ? 0xa98d7c : 0x86695f); this.beside(wall.build(), [[0.13, -1], [0.7, -1]], 3.2, 0);
    this.beside(this.truck(0x4f7a4a, 0x7d8f52), [[0.24, -1], [0.72, -1]], 2.6, 1.8);
    this.board('KHARDUNG LA', 'Top of the pass, 5,359 m', 0.955, -1, '#f5b81f', '#23204a'); this.board('SLOW IS SMOOTH', 'Ice ahead for 3 km', 0.035, -1, '#f5b81f', '#23204a'); this.board('BREATHE DEEP', 'The air is thin, the drop is not', 0.45, -1, '#f5b81f', '#23204a');
  }
  sikkim() {
    const far = 330; const pine = new Geo().add(cyl(0.14, 0.24, 2, 5), 0x4c3c42, M4(0, 0.8, 0)); for (const [r, h, y, c] of [[1.8, 2.6, 2.6, 0x2c5f4c], [1.4, 2.4, 4.2, 0x377257], [0.95, 2.2, 5.8, 0x2c5f4c]]) pine.add(cone(r, h, 7), c, M4(0, y, 0)); this.scatter(pine.build(), this.block(this.spots(900, 4, 85), 0.4), true, far);
    const rho = new Geo().add(cyl(0.12, 0.2, 1.6, 5), 0x5a4640, M4(0, 0.7, 0)).add(ico(1.15), 0x3f7a4c, M4(0, 2, 0)); for (let k = 0; k < 9; k++) rho.add(ico(0.27), k % 3 ? 0xe0405a : 0xf08aa0, M4(Math.cos(k * 2.4) * 0.84, 2.05 + Math.sin(k * 1.7) * 0.62, Math.sin(k * 2.4) * 0.84)); this.scatter(rho.build(), this.block(this.spots(260, 3.2, 40), 0.35), true, far);
    const bam = new Geo(); for (let k = 0; k < 7; k++) bam.add(cyl(0.05, 0.07, 5, 4), k & 1 ? 0x9ab04f : 0x7d9a45, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(k) * 0.16, 0, Math.cos(k * 2) * 0.16)).setPosition(Math.cos(k * 2.2) * 0.35, 2.3, Math.sin(k * 2.2) * 0.35)); for (let k = 0; k < 5; k++) bam.add(ico(0.6), 0x86a84c, M4(Math.cos(k * 1.3) * 0.62, 4.2 + (k % 2) * 0.5, Math.sin(k * 1.3) * 0.8).scale(V(1, 0.4, 1))); this.scatter(bam.build(), this.spots(240, 3, 35), true, far);
    this.scatter(new Geo().add(ico(0.5), 0x5f8f4a, M4(0, 0.15, 0).scale(V(1.4, 0.7, 1))).build(), this.spots(900, 2.6, 22), false, 160);
    // Tall upright prayer banners
    const l = [], T = this.track; FLAGS.forEach((c, k) => { const g = new Geo().add(cyl(0.05, 0.07, 6.4, 5), 0xd8d0be, M4(0, 3, 0)); for (const s of [0.03, -0.03]) g.box(0.6, 4.6, 0.02, 0.34, 3.6, s, c); const p = []; for (const f of [0.08, 0.36, 0.66, 0.92]) p.push([f + k * 0.0018, 1]); this.beside(g.build(), p, 2.9, 0, Math.PI / 2); });
    this.flagLines([0.05, 0.5, 0.95]); this.stupa([[0.2, 1], [0.75, -1]]);
    const hut = new Geo().box(4.4, 2.7, 3.2, 0, 1.15, 0, 0x7fae9a).box(4.5, 0.3, 3.3, 0, 2.1, 0, 0xd8452f).box(0.9, 1.6, 0.1, 0.9, 0.7, 1.62, 0x7a2f3a).box(0.9, 0.8, 0.1, -1, 1.3, 1.62, 0xf5c22e).quad([-2.7, 2.2, 2.2], [2.7, 2.2, 2.2], [2.7, 3.3, 0], [-2.7, 3.3, 0], 0x4c7f9a).quad([2.7, 2.2, -2.2], [-2.7, 2.2, -2.2], [-2.7, 3.3, 0], [2.7, 3.3, 0], 0x3d6a84); this.scatter(hut.build(), this.block(this.spots(12, 9, 14), 2.8));
    this.beside(this.truck(0xd8452f, 0xf0a52e), [[0.14, 1], [0.57, -1]], 2.4, 1.8); this.beside(this.stall(0xd84f8c), [[0.105, 1], [0.8, 1]], 3.4, 1.6, -Math.PI / 2); this.board('ZULUK LOOPS', 'Old Silk Route, Sikkim', 0.035, 1);
  }
  desert() {
    const R = this.R, T = this.track, tree = new Geo().add(cyl(0.12, 0.24, 3.2, 5), 0x6a4a3c, M4(0, 1.4, 0)).add(cyl(0.07, 0.1, 1.4, 4), 0x6a4a3c, new THREE.Matrix4().makeRotationZ(0.8).setPosition(-0.5, 2.6, 0)); for (const [x, y, z, r] of [[0.3, 3.1, 0.2, 1.1], [-1, 3.3, -0.2, 0.9], [0.4, 3.7, -0.6, 0.8]]) tree.add(ico(r), 0x7d8f45, M4(x, y, z).scale(V(1.2, 0.55, 1.2))); this.scatter(tree.build(), this.block(this.spots(170, 5, 100), 0.35), true, 600);
    const shrub = new Geo(); for (let k = 0; k < 6; k++) shrub.add(cone(0.12, 1.0, 4), k & 1 ? 0x8f8f4a : 0xa89a50, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.65, k * 1.05, 0, 'YXZ')).setPosition(Math.sin(k * 1.05) * 0.3, 0.35, Math.cos(k * 1.05) * 0.3)); this.scatter(shrub.build(), this.spots(900, 1.8, 60), false, 220);
    const cam = new Geo().box(0.7, 0.75, 1.7, 0, 1.75, 0, 0xc98d4c).add(ico(0.5), 0xb87a3c, M4(0, 2.3, -0.05)).box(0.7, 0.12, 0.9, 0, 2.2, 0, 0xd8452f).box(0.24, 0.9, 0.26, 0, 2.2, 1.0, 0xc98d4c, 0, 0.5).box(0.26, 0.3, 0.6, 0, 2.75, 1.35, 0xc98d4c); for (const x of [0.22, -0.22]) for (const z of [0.65, -0.65]) cam.box(0.15, 1.5, 0.15, x, 0.7, z, 0xb87a3c); const cg = cam.build(), herd = []; for (const f of [0.1, 0.32, 0.54, 0.83]) for (let k = 0; k < 4; k++) herd.push([f + k * 0.0021, f * 100 & 1 ? 1 : -1]); this.beside(cg, herd, 9, 0.8);
    const hut = new Geo().add(cyl(1.7, 1.8, 1.8, 10), 0xd99a5e, M4(0, 0.8, 0)).add(cyl(1.74, 1.76, 0.25, 10), 0xf6f2e6, M4(0, 1.2, 0)).add(cone(2.4, 1.7, 10), 0xa8773e, M4(0, 2.5, 0)).box(0.8, 1.3, 0.1, 0, 0.65, 1.78, 0x5a2f3a); this.scatter(hut.build(), this.block(this.spots(26, 11, 45), 2), true, 700);
    // Domed sandstone pavilions
    const ch = new Geo().box(4, 0.5, 4, 0, 0.2, 0, 0xe0a050); for (const x of [1.5, -1.5]) for (const z of [1.5, -1.5]) ch.add(cyl(0.17, 0.2, 2.6, 6), 0xd08c40, M4(x, 1.7, z)); ch.box(4.1, 0.3, 4.1, 0, 3.1, 0, 0xe0a050).add(dome(1.6), 0xeab462, M4(0, 3.2, 0)).add(cone(0.14, 0.7, 6), 0xd08c40, M4(0, 5, 0)); this.beside(ch.build(), [[0.04, 1], [0.4, -1], [0.7, 1], [0.95, -1]], 7, 2.6);
    // Fort on the skyline
    const f = new Geo(); for (let k = 0; k < 13; k++) { const a = (k / 13) * 6.283, x = Math.cos(a) * 85, z = Math.sin(a) * 55; f.add(cyl(9, 11, 34, 9), k & 1 ? 0xd9963f : 0xe5a950, M4(x, 10, z)); const b = ((k + 1) / 13) * 6.283, x2 = Math.cos(b) * 85, z2 = Math.sin(b) * 55; f.box(Math.hypot(x2 - x, z2 - z), 25, 5, (x + x2) / 2, 8, (z + z2) / 2, 0xcf8a38, -Math.atan2(z2 - z, x2 - x)); } for (const [x, h, w] of [[-30, 52, 18], [5, 62, 22], [38, 48, 16]]) f.box(w, h, w, x, h / 2, 0, 0xe5a950).add(dome(w * 0.5), 0xf0c070, M4(x, h, 0)); const m = new THREE.Mesh(f.build(), this.mat), p = T.pose(T.length * 0.45), fx = p.x + Math.cos(p.a) * 620, fz = p.z - Math.sin(p.a) * 620; m.position.set(fx, this.height(fx, fz), fz); this.scene.add(m);
    // Wind farm
    const tw = new Geo().add(cyl(0.9, 2, 62, 8), 0xf6f2e6, M4(0, 29, 0)).box(2.4, 2.4, 6, 0, 61, 0, 0xf6f2e6).build(), bl = new Geo(); for (let k = 0; k < 3; k++) bl.add(new THREE.BoxGeometry(1.5, 27, 0.4).translate(0, 14, 0), 0xf6f2e6, new THREE.Matrix4().makeRotationZ((k * Math.PI * 2) / 3)); const bg = bl.build(), rot = [];
    for (let k = 0; k < 14; k++) { const q = T.pose((k / 14) * T.length), o = (k & 1 ? 1 : -1) * (230 + R() * 330), x = q.x + Math.cos(q.a) * o, z = q.z - Math.sin(q.a) * o; if (T.nearest(x, z).d < 160) continue; const g = new THREE.Group(), b = new THREE.Mesh(bg, this.mat); b.position.set(0, 61, 3.4); g.add(new THREE.Mesh(tw, this.mat), b); g.position.set(x, this.height(x, z) - 1, z); g.rotation.y = 0.7; this.scene.add(g); rot.push(b); } this.tick.push((t) => rot.forEach((b, i) => (b.rotation.z = -t * 0.9 + i)));
    this.beside(this.truck(0xd84f8c, 0xf0a52e), [[0.2, 1], [0.6, -1]], 3, 1.8); this.beside(this.stall(0xe2702f), [[0.06, -1]], 4, 1.6, -Math.PI / 2); this.board('SAM DUNES', 'Thar Desert, Rajasthan', 0.03, -1);
  }
  // The side of the road that climbs, so falls and cliffs sit on the hill and not in the air.
  uphill(f) { const T = this.track, i = Math.round(f * T.n), h = [1, -1].map((s) => { const [x, , z] = this.at(i, s * (T.w + 22)); return T.farHeight(x, z); }); return h[0] > h[1] ? 1 : -1; }
  falls(fs, h = 17) {
    const T = this.track, g = new Geo(), R = rng(9); for (let k = 0; k < 7; k++) { const x = -2.1 + k * 0.6, t = h - R() * 1.5; g.box(0.5, t, 0.3, x, t / 2 - 1, -R() * 0.5, k % 3 === 1 ? 0xd2e8ea : 0xffffff, 0, -0.12); } for (let k = 0; k < 7; k++) g.add(ico(0.7), 0xf4fbfb, M4(-2.4 + k * 0.8, 0.1, 0.7 + (k % 2) * 0.4).scale(V(1.2, 0.5, 1))); for (const s of [1, -1]) g.add(ico(2.4), 0x5f6a62, M4(s * 3.8, 2.4, -0.8).scale(V(0.8, 1.7, 0.8))).add(ico(2), 0x54605a, M4(s * 3.4, h * 0.62, -1.4).scale(V(0.8, 1.9, 0.8)));
    const geo = g.build(); for (const f of fs) { const s = this.uphill(f), i = Math.round(f * T.n), [x, , z] = this.at(i, s * (T.w + 9)), q = T.nearest(x, z); if (q.d < T.w + 7) continue; const m = new THREE.Mesh(geo, this.mat); m.position.set(x, this.landY(x, z, q) - 0.6, z); m.rotation.y = T.a[i] + (s > 0 ? -Math.PI / 2 : Math.PI / 2); m.castShadow = true; this.scene.add(m); this.solid(x, z, 3.4); }
  }
  bus(c, d) { const g = new Geo().box(2.4, 2.3, 8.4, 0, 1.8, 0, c).box(2.44, 0.5, 8.44, 0, 1.25, 0, d).box(2.46, 0.8, 7.4, 0, 2.35, -0.2, 0x22304a).box(2.2, 1.0, 0.1, 0, 2.3, 4.2, 0x22304a).box(1.9, 0.5, 4.5, 0, 3.15, -0.8, 0xb48a55).box(1.6, 0.3, 0.1, 0, 0.95, 4.22, 0xfff2b8); for (const s of [1, -1]) for (const z of [2.7, -2.5]) g.add(cyl(0.52, 0.52, 0.34, 12), 0x1c1a2b, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 1.08, 0.52, z)); return g.build(); }
  highdesert() {
    this.scatter(new Geo().add(ico(1), 0xa57b60, M4(0, 0.3, 0).scale(V(1.3, 0.9, 1))).add(ico(0.6), 0xc39a74, M4(0.9, 0.1, 0.4)).build(), this.block(this.spots(520, 3.6, 80), 0.95), true, 420);
    const tuft = new Geo(); for (let k = 0; k < 5; k++) tuft.add(cone(0.1, 0.6, 4), k & 1 ? 0xa9a060 : 0x8f8a50, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.6, k * 1.26, 0, 'YXZ')).setPosition(Math.sin(k * 1.26) * 0.2, 0.2, Math.cos(k * 1.26) * 0.2)); this.scatter(tuft.build(), this.spots(600, 2.4, 30), false, 170);
    this.flagLines([0.04, 0.97]); this.stupa([[0.12, 1], [0.88, -1]]);
    const cairn = new Geo(); for (const [r, y] of [[0.5, 0.2], [0.4, 0.55], [0.3, 0.85], [0.2, 1.1]]) cairn.add(ico(r), y > 0.6 ? 0xd8bd98 : 0xa57b60, M4(0, y, 0).scale(V(1.2, 0.6, 1))); const l = []; for (let k = 0; k < 16; k++) l.push([0.06 + k * 0.057, k & 1 ? 1 : -1]); this.beside(cairn.build(), l, 2.4, 0);
    this.beside(this.truck(0x4f8a4a, 0xe8a23a), [[0.22, 1], [0.6, -1]], 2.4, 1.8); this.board('GATA LOOPS', 'Manali to Leh, 4,400 m', 0.03, 1, '#f5b81f', '#23204a'); this.board('EASY ON THE BENDS', 'The mountain is not in a hurry', 0.5, -1, '#f5b81f', '#23204a');
  }
  cliff() {
    this.scatter(new Geo().add(ico(1), 0x7d736c, M4(0, 0.35, 0).scale(V(1.2, 1.1, 1))).add(ico(0.7), 0x958a80, M4(0.9, 0.15, 0.4)).build(), this.block(this.spots(560, 3.4, 70), 0.95), true, 460);
    this.scatter(new Geo().add(ico(1.3), 0xf2f6f8, M4(0, 0, 0).scale(V(1.8, 0.5, 1.2))).build(), this.spots(420, 2.6, 60), false, 320);
    const birch = new Geo().add(cyl(0.09, 0.15, 3.4, 5), 0xe8e2d2, M4(0, 1.6, 0)).add(ico(1), 0x7f9a58, M4(0, 3.6, 0).scale(V(1, 1.1, 1))); this.scatter(birch.build(), this.block(this.spots(200, 5, 70), 0.3), true, 460);
    // Old snow walls on the hill side
    const w = new Geo().add(ico(2.2), 0xf4f8fa, M4(0, 0.5, 0).scale(V(0.8, 0.9, 1.7))).add(ico(1.5), 0xd9e6ee, M4(0.3, 0.3, 2.4).scale(V(0.8, 0.9, 1.3))).build(), l = []; for (const f of [0.18, 0.42, 0.71]) for (let k = 0; k < 7; k++) l.push([f + k * 0.0024, this.uphill(f)]); this.beside(w, l, 3.4, 1.3);
    this.flagLines([0.05, 0.95]); this.falls([0.3, 0.62], 14); this.beside(this.truck(0x3f7a5a, 0xd8452f), [[0.12, 1], [0.5, -1], [0.84, 1]], 2.4, 1.8); this.board('ZOJI LA', 'Srinagar to Leh, NH 1', 0.03, 1, '#f5b81f', '#23204a'); this.board('MIND THE EDGE', 'Slow for mud and meltwater', 0.4, -1, '#f5b81f', '#23204a');
  }
  pass() {
    const pine = new Geo().add(cyl(0.13, 0.2, 1.4, 5), 0x4c3c42, M4(0, 0.5, 0)); for (const [r, h, y, c] of [[1.3, 1.9, 1.7, 0x2f5a52], [0.95, 1.7, 2.8, 0x3b6b5e]]) pine.add(cone(r, h, 7), c, M4(0, y, 0)).add(cone(r * 0.6, h * 0.45, 7), 0xf1f6f8, M4(0, y + h * 0.28, 0)); this.scatter(pine.build(), this.block(this.spots(420, 4, 80), 0.4), true, 420);
    this.scatter(new Geo().add(ico(1), 0x7b7c80, M4(0, 0.3, 0).scale(V(1.3, 0.9, 1))).add(ico(0.7), 0xf2f6f8, M4(0.05, 0.85, 0).scale(V(1.3, 0.4, 1))).build(), this.block(this.spots(380, 3.4, 70), 0.95), true, 420);
    this.flagLines([0.05, 0.3, 0.6, 0.96]); this.stupa([[0.15, 1], [0.55, -1], [0.9, 1]]);
    // A painted welcome arch over the road
    const T = this.track, W = T.w + 1.8, g = new Geo(); for (const s of [W, -W]) g.box(1.5, 6, 1.5, s, 2.8, 0, 0xf2ead8).box(1.6, 0.5, 1.6, s, 1, 0, 0xd8452f).box(1.6, 0.5, 1.6, s, 4.4, 0, 0x2f6fc0); g.box(W * 2 + 2, 1.3, 1.5, 0, 6.3, 0, 0xd8452f).box(W * 2 + 3, 0.35, 2, 0, 7.1, 0, 0xf5b81f).box(W * 1.1, 0.9, 1.6, 0, 7.6, 0, 0x2f9a5a).box(W * 1.3, 0.3, 2, 0, 8.2, 0, 0xf5b81f); for (let k = 0; k < 7; k++) g.box(0.7, 0.7, 1.56, -W + 1 + k * ((W * 2 - 2) / 6), 6.3, 0, FLAGS[k % 5], 0, 0, 0.78); const m = new THREE.Mesh(g.build(), this.mat), p = T.pose(T.length * 0.16), i = Math.round(T.n * 0.16); m.position.set(p.x, p.y, p.z); m.rotation.y = p.a; m.castShadow = true; this.scene.add(m); for (const s of [W, -W]) { const [x, , z] = this.at(i, s); this.solid(x, z, 0.8); }
    this.beside(this.truck(0x4f7a4a, 0x8a9a58), [[0.25, 1], [0.7, -1]], 2.6, 1.8); this.beside(this.stall(0x2f6fc0), [[0.2, -1]], 4, 1.6, -Math.PI / 2); this.board('SELA PASS', 'Arunachal Pradesh, 4,170 m', 0.03, 1);
  }
  plateau() {
    this.scatter(new Geo().add(ico(0.5), 0x5fa04a, M4(0, 0.15, 0).scale(V(1.4, 0.7, 1))).build(), this.spots(900, 2.4, 26), false, 170);
    const tree = new Geo().add(cyl(0.16, 0.28, 3, 5), 0x5a4640, M4(0, 1.4, 0)).add(ico(1.6), 0x35784a, M4(0, 3.6, 0).scale(V(1.2, 0.8, 1.2))).add(ico(1.1), 0x55994f, M4(0.8, 4.4, 0.3)); this.scatter(tree.build(), this.block(this.spots(480, 4.5, 90), 0.4), true, 380);
    const pan = new Geo().add(cyl(0.07, 0.1, 4, 4), 0x8a7a5a, M4(0, 1.9, 0)).add(ico(0.26), 0x4f9348, M4(0, 3.75, 0)); for (let k = 0; k < 7; k++) pan.box(0.24, 0.05, 1.8, Math.sin(k * 0.9) * 0.8, 3.5, Math.cos(k * 0.9) * 0.8, k & 1 ? 0x6fae52 : 0x4f9348, k * 0.9, 0.35); this.scatter(pan.build(), this.spots(260, 3.4, 45), true, 300);
    // Standing stones in small rows
    const st = new Geo(); for (const [x, h] of [[-1.6, 1.8], [-0.7, 2.6], [0.3, 3.6], [1.2, 2.4], [2, 1.7]]) st.box(0.6, h, 0.35, x, h / 2 - 0.2, 0, 0x8b8f8a, 0, 0, x * 0.02); st.box(2.4, 0.5, 1.2, 0.2, 0.2, 1, 0x9ba09a); this.beside(st.build(), [[0.1, 1], [0.38, -1], [0.66, 1], [0.9, -1]], 5, 1.8, -Math.PI / 2);
    const hut = new Geo().box(4.6, 2.55, 3.2, 0, 1.14, 0, 0xf1e6c8).box(4.65, 0.4, 3.25, 0, 0.3, 0, 0x2b8c96).box(0.9, 1.6, 0.1, 0.9, 0.7, 1.62, 0x7a2f3a).box(0.9, 0.8, 0.1, -1, 1.3, 1.62, 0x2f6fc0).quad([-2.8, 2.1, 2.2], [2.8, 2.1, 2.2], [2.8, 3.3, 0], [-2.8, 3.3, 0], 0xc9452f).quad([2.8, 2.1, -2.2], [-2.8, 2.1, -2.2], [-2.8, 3.3, 0], [2.8, 3.3, 0], 0xa83826); this.scatter(hut.build(), this.block(this.spots(20, 11, 40), 2.8), true, 600);
    this.falls([0.16, 0.34, 0.52, 0.74, 0.92], 19); this.beside(this.bus(0xf5c22e, 0xd8452f), [[0.24, 1], [0.8, -1]], 2.8, 1.8); this.beside(this.stall(0x2f8f5a), [[0.08, -1], [0.58, 1]], 4, 1.6, -Math.PI / 2); this.board('CHERRAPUNJI', 'Meghalaya, bring an umbrella', 0.03, 1);
  }
  ghat() {
    const c1 = 0x2f7040, tall = new Geo().add(cyl(0.2, 0.36, 6, 6), 0x6b4a3e, M4(0, 2.8, 0)).add(ico(2.1), c1, M4(0, 6.4, 0).scale(V(1.25, 0.75, 1.25))).add(ico(1.5), 0x4a8f45, M4(1.1, 7.3, 0.3)).add(ico(1.3), 0x3a7d42, M4(-1.2, 5.6, -0.4)); this.scatter(tall.build(), this.block(this.spots(760, 4.4, 95), 0.45), true, 400);
    const palm = new Geo().add(cyl(0.12, 0.18, 6.4, 5), 0x8a6a4a, M4(0, 3.1, 0)).add(ico(0.32), 0x3f8a45, M4(0, 6.15, 0)); for (let k = 0; k < 8; k++) palm.box(0.42, 0.06, 2.4, Math.sin(k * 0.785) * 1.05, 5.75, Math.cos(k * 0.785) * 1.05, k & 1 ? 0x5aa04a : 0x3f8a45, k * 0.785, 0.4); this.scatter(palm.build(), this.spots(160, 4, 60), true, 420);
    this.scatter(new Geo().add(ico(0.6), 0x4f9345, M4(0, 0.2, 0).scale(V(1.5, 0.8, 1.1))).add(ico(0.16), 0xf08a3c, M4(0.4, 0.55, 0.3)).build(), this.spots(800, 2.4, 24), false, 170);
    this.scatter(new Geo().add(ico(1), 0xa9523a, M4(0, 0.3, 0).scale(V(1.3, 0.9, 1))).build(), this.block(this.spots(160, 3.6, 50), 0.95));
    // Monkeys on the parapets
    const mk = new Geo().add(ico(0.26), 0x8d7a62, M4(0, 0.3, 0).scale(V(0.8, 1.15, 0.9))).add(ico(0.17), 0x9c8870, M4(0, 0.7, 0.06)).add(ico(0.1), 0xd8a088, M4(0, 0.68, 0.18)).box(0.05, 0.05, 0.6, 0, 0.15, -0.4, 0x8d7a62, 0, -0.5).build(), ml = [], T = this.track; for (let i = 20; i < T.n - 20; i += 37) for (const s of [0, 1]) if (T.wall[s][i]) { const [x, y, z] = this.at(i, (s ? -1 : 1) * (T.w + 1.15), 0.64); ml.push({ x, y, z, r: T.a[i] + (s ? Math.PI / 2 : -Math.PI / 2), s: 1 }); } this.scatter(mk, ml, true, 160);
    this.falls([0.28, 0.6, 0.85], 18); this.beside(this.bus(0xd8452f, 0xf5c22e), [[0.14, 1], [0.7, -1]], 2.8, 1.8); this.beside(this.stall(0xe2702f), [[0.09, -1], [0.45, 1], [0.93, 1]], 4, 1.6, -Math.PI / 2); this.beside(this.rickshaw(0x2f8f5a), [[0.2, -1]], 2.2, 1); this.board('AMBOLI GHAT', 'Sahyadri hills, Maharashtra', 0.03, 1);
  }
  coast() {
    const T = this.track, R = this.R, c = this.stage.colors, base = T.route.base;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c.sea })), mid = T.pose(T.length / 2); sea.position.set(mid.x, -base + 0.9, mid.z); this.scene.add(this.sea(sea, c.sea)); const sy = sea.position.y;
    const palm = new Geo().add(cyl(0.13, 0.2, 7.5, 5), 0x9a7a58, M4(0, 3.65, 0)).add(ico(0.34), 0x3f8f50, M4(0, 7.2, 0)); for (let k = 0; k < 9; k++) palm.box(0.45, 0.06, 2.8, Math.sin(k * 0.698) * 1.2, 6.7, Math.cos(k * 0.698) * 1.2, k & 1 ? 0x5aa556 : 0x3f8f50, k * 0.698, 0.42); for (let k = 0; k < 4; k++) palm.add(ico(0.2), 0xc98a3a, M4(Math.cos(k * 1.6) * 0.26, 6.8, Math.sin(k * 1.6) * 0.26)); const dry = (x, z, q) => this.landY(x, z, q) > sy + 0.8; this.scatter(palm.build(), this.block(this.spots(820, 3.8, 110, dry), 0.3), true, 560);
    const cas = new Geo().add(cyl(0.1, 0.16, 2, 5), 0x6b4f42, M4(0, 0.9, 0)).add(cone(1.1, 5, 6), 0x4f7f58, M4(0, 4, 0)); this.scatter(cas.build(), this.block(this.spots(260, 9, 90, dry), 0.35), true, 460);
    this.scatter(new Geo().add(ico(0.5), 0x8fae54, M4(0, 0.1, 0).scale(V(1.6, 0.6, 1.2))).build(), this.spots(600, 2.4, 30, dry), false, 180);
    const hut = new Geo().box(3.6, 2.2, 2.8, 0, 1.02, 0, 0xe8d2a8).box(0.8, 1.3, 0.1, 0.6, 0.6, 1.42, 0x2b6f8c).quad([-2.4, 1.6, 2.1], [2.4, 1.6, 2.1], [1.4, 3.2, 0], [-1.4, 3.2, 0], 0xb88848).quad([2.4, 1.6, -2.1], [-2.4, 1.6, -2.1], [-1.4, 3.2, 0], [1.4, 3.2, 0], 0xa0743c); this.scatter(hut.build(), this.block(this.spots(34, 12, 60, dry), 2.4), true, 600);
    // Painted fishing boats drawn up on the sand and out on the water
    const boat = (a, b) => new Geo().quad([0, 0.9, 3.4], [0.9, 0.7, 1], [0.35, 0, 1], [0, 0.2, 2.6], a).quad([0, 0.2, 2.6], [-0.35, 0, 1], [-0.9, 0.7, 1], [0, 0.9, 3.4], a).quad([0.9, 0.7, 1], [0.8, 0.75, -2.8], [0.3, 0.05, -2.6], [0.35, 0, 1], a).quad([-0.35, 0, 1], [-0.3, 0.05, -2.6], [-0.8, 0.75, -2.8], [-0.9, 0.7, 1], a).box(1.5, 0.06, 3.6, 0, 0.45, -0.8, b).box(1.6, 0.7, 0.1, 0, 0.45, -2.75, b).box(1.8, 0.1, 0.14, 0, 0.72, 0.2, 0xf6f2e6).build(); const bs = [boat(0xe2502f, 0xf5c22e), boat(0x2f6fc0, 0xf6f2e6), boat(0x2f9a5a, 0xf08a3c)]; bs.forEach((g, k) => this.beside(g, [[0.07 + k * 0.012, 1], [0.36 + k * 0.012, -1], [0.68 + k * 0.012, 1], [0.88 + k * 0.012, -1]], 8 + k, 1.4, 0.6)); const out = []; for (let k = 0; k < 60; k++) { const q = T.pose(R() * T.length), a = R() * 6.28, d = 250 + R() * 900, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d; if (this.height(x, z) < sy - 0.4) out.push({ x, y: sy, z, r: R() * 6, s: 1.5 }); } if (out.length) this.scatter(bs[1], out, false, 1600);
    // Carved stone shrine by the shore
    const g = new Geo(); let y = 0; for (const [w, h, col] of [[5, 1, 0xb89a78], [4.2, 1.8, 0xc9ab86], [3.4, 1.4, 0xb89a78], [2.6, 1.3, 0xc9ab86], [1.8, 1.2, 0xb89a78], [1, 1, 0xc9ab86]]) { g.box(w, h, w, 0, y + h / 2, 0, col); y += h; } g.add(dome(0.7), 0xb89a78, M4(0, y, 0)); this.beside(g.build(), [[0.25, 1], [0.8, 1]], 16, 3.6);
    this.beside(this.bus(0x2b8c96, 0xf6f2e6), [[0.18, -1], [0.62, 1]], 3, 1.8); this.beside(this.rickshaw(0xf5c22e), [[0.1, 1], [0.5, -1], [0.75, 1]], 2.4, 1); this.beside(this.stall(0x2f9a5a), [[0.05, -1], [0.44, 1]], 4, 1.6, -Math.PI / 2); this.board('EAST COAST ROAD', 'Bay of Bengal, Tamil Nadu', 0.03, 1);
  }
  // Developer courses: cones, distance boards and painted lines only.
  lab() {
    const T = this.track, id = this.stage.lab, cone1 = new Geo().add(cone(0.24, 0.75, 8), 0xf0642c, M4(0, 0.37, 0)).box(0.5, 0.06, 0.5, 0, 0.03, 0, 0x23222e).build(), l = [], put = (s, left, solid) => { const [x, y, z] = this.at(s / DS, left); l.push({ x, y, z, r: 0, s: 1 }); if (solid) this.solid(x, z, 0.2); };
    if (id === 'skidpad') for (let k = 0; k < 36; k++) { const a = (k / 36) * Math.PI * 2; for (const r of [24, 36]) l.push({ x: T.x[0] - 30 + Math.cos(a) * r, y: 0, z: T.z[0] + Math.sin(a) * r, r: 0, s: 1 }); }
    else for (let s = 0; s < T.length; s += 20) for (const d of [1, -1]) put(s, d * (T.w + 0.6), false);
    if (id === 'slalom') for (let s = 90; s < 390; s += 18) put(s, 0, true);
    this.scatter(cone1, l, true, 500);
    if (id === 'straight') for (let m = 100; m <= 1000; m += 100) this.board(m + ' m', 'from the start', (T.start + m) / T.length, 1, '#23204a');
    if (id === 'mixed') { let p = ''; T.mix.forEach((n, i) => { if (n !== p && i > 2 && i < T.n - 10) { this.board(n.toUpperCase(), 'surface', i / T.n, 1, '#23204a'); p = n; } }); }
    if (id === 'jump') { this.board('SMALL JUMP', '0.8 m', 130 / T.length, 1, '#23204a'); this.board('LARGE JUMP', '1.6 m', 305 / T.length, 1, '#23204a'); }
    if (id === 'hills') { this.board('20% UP', 'climb', 90 / T.length, 1, '#23204a'); this.board('20% DOWN', 'descent', 270 / T.length, 1, '#23204a'); }
  }
  circuit() {
    const T = this.track, R = this.R, neem = new Geo().add(cyl(0.16, 0.3, 4, 5), 0x6b4a42, M4(0, 1.9, 0)).add(ico(1.9), 0x55883f, M4(0, 3.8, 0).scale(V(1.15, 0.8, 1.15))).add(ico(1.2), 0x6fa04a, M4(0.9, 4.6, 0.3)); this.scatter(neem.build(), this.block(this.spots(420, 26, 120), 0.45), true, 700);
    const tyre = new Geo(); for (let y = 0; y < 3; y++) for (let k = 0; k < 3; k++) tyre.add(cyl(0.36, 0.36, 0.3, 9), y === 1 ? 0xf4f0e4 : 0x23222e, M4(0, 0.15 + y * 0.31, -0.75 + k * 0.75)); const tl = []; for (const n of T.notes) if (n.grade < 5) for (let s = n.s + 8; s < n.end + 14; s += 2.4) { const [x, , z] = this.at(s / DS, n.dir * (T.w + 17)), q = T.nearest(x, z); if (q.d < T.w + 14) continue; tl.push({ x, y: this.landY(x, z, q), z, r: T.a[Math.min(T.n - 1, Math.round(s / DS))], s: 1 }); this.solid(x, z, 0.75); } this.scatter(tyre.build(), tl);
    // Striped run-off at braking zones
    const g = new Geo(); for (const n of T.notes) if (n.grade < 4) for (const [d, c] of [[100, 0xf4f0e4], [50, 0xf5c22e]]) if (n.s - d > 30) { const [x, y, z] = this.at((n.s - d) / DS, n.dir * (T.w + 4.5)); g.box(1.3, 1, 0.12, x, y + 0.9, z, c, T.a[Math.round((n.s - d) / DS)]).box(0.1, 0.8, 0.1, x, y + 0.1, z, 0x23222e); } if (g.p.length) { const m = new THREE.Mesh(g.build(), this.mat); m.castShadow = true; this.scene.add(m); }
    // Main stand with a canopy of steel petals
    const s = new Geo(); for (let r = 0; r < 9; r++) for (let k = 0; k < 14; k++) s.box(7.6, 0.9, 1.6, -52 + k * 8, 1.4 + r * 0.9, -r * 1.6, [0xe2702f, 0xf6f2e6, 0x2f8f5a, 0x2f5fb0][(k >> 1) % 4]); s.box(114, 9, 3, 0, 4.5, -15.5, 0xd8d6cc); for (let k = 0; k < 8; k++) { const x = -52 + k * 15; s.box(0.5, 17, 0.5, x, 8.5, -14.5, 0x3a3850).tri([x - 7, 16.5, -16], [x, 15.2, 4], [x + 7, 16.5, -16], 0xf6f2e6).tri([x - 7, 16.5, -16], [x + 7, 16.5, -16], [x, 15.2, 4], 0xe8dcc0); }
    const p = T.pose(T.start + 70), m = new THREE.Mesh(s.build(), this.mat); m.castShadow = true; const side = -1, o = T.w + 15; m.position.set(p.x + Math.cos(p.a) * side * o, p.y, p.z - Math.sin(p.a) * side * o); m.rotation.y = p.a + Math.PI / 2; this.scene.add(m); for (let k = -28; k < 28; k++) { const [x, , z] = this.at((T.start + 70) / DS + k, side * (o + 1)); this.solid(x, z, 1.6); }
    const pit = new Geo().box(110, 5, 9, 0, 2.5, 0, 0xf4f0e4).box(112, 0.6, 11, 0, 5.2, 0, 0x2f5fb0); for (let k = 0; k < 14; k++) pit.box(5.6, 3, 0.2, -51 + k * 7.8, 1.6, -4.6, 0x3a3850); const pm = new THREE.Mesh(pit.build(), this.mat); pm.position.set(p.x + Math.cos(p.a) * 26, p.y, p.z - Math.sin(p.a) * 26); pm.rotation.y = p.a + Math.PI / 2; pm.castShadow = true; if (T.nearest(pm.position.x, pm.position.z).d > T.w + 12) { this.scene.add(pm); for (let k = -27; k < 27; k++) { const [x, , z] = this.at((T.start + 70) / DS + k, 22.5); this.solid(x, z, 1.4); } }
    // Hazy apartment towers
    const c = new Geo(), cx = (Math.min(...T.x) + Math.max(...T.x)) / 2, cz = (Math.min(...T.z) + Math.max(...T.z)) / 2; for (let k = 0; k < 90; k++) { const a = R() * 6.283, d = 1250 + R() * 650, h = 45 + R() * 75, w = 18 + R() * 16, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (T.nearest(x, z).d < 420) continue; const y = this.height(x, z); c.box(w, h, w * 0.8, x, y + h / 2 - 4, z, [0xe8d2b8, 0xd8b8a0, 0xf0e4cc][k % 3], a); for (let q = 1; q < 6; q++) c.box(w * 1.02, 1.6, w * 0.82, x, y + (h * q) / 6, z, 0xb08a86, a); } this.scene.add(new THREE.Mesh(c.build(), this.mat));
    const ad = [['CHAI KING', 'Hot at every stop', '#e2702f'], ['PATANG TYRES', 'Hold the line', '#2f5fb0'], ['DUSTLINE', 'Get sideways', '#23204a'], ['MIRCHI OIL', 'Burns clean', '#c8322a']]; this.bill = ad; ad.forEach(([a, b, k], i) => this.billboard(a, b, k, 0.13 + i * 0.22));
  }
  billboard(a, b, bg, f) { const T = this.track, c = document.createElement('canvas'); c.width = 768; c.height = 256; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 768, 256); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '900 130px "Big Shoulders Display", sans-serif'; x.fillText(a, 384, 142); x.font = '800 44px Overpass, sans-serif'; x.fillText(b, 384, 208); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; for (const sd of [1, -1]) { const [X, Y, Z] = this.at(f * T.n, sd * (T.w + 24)); if (T.nearest(X, Z).d < T.w + 20) continue; const m = new THREE.Mesh(new THREE.BoxGeometry(12, 4, 0.4), new THREE.MeshBasicMaterial({ map: t })); m.position.set(X, Y + 5, Z); m.rotation.y = T.a[Math.round(f * T.n)] + Math.PI + sd * 0.35; this.scene.add(m); this.solid(X, Z, 3); return; } }
  gates() {
    if (this.stage.lab) return;
    const T = this.track;
    for (const [s, txt, col] of this.stage.scenery === 'circuit' ? [[T.finish, 'START / FINISH', '#e2502f']] : [[T.start + 4, 'START', '#e2502f'], [T.finish, 'FINISH', '#1f5f66']]) {
      const i = Math.round(s / DS), g = new Geo(), W = T.w + 1.6, h = (T.w > 6 ? 6.6 : 5) + 2.6; /* high enough to see the first bend under it */ for (const x of [W, -W]) g.box(0.5, h, 0.5, x, h / 2 - 0.2, 0, 0xf4efe0).box(0.54, 0.7, 0.54, x, 1.2, 0, col).box(0.54, 0.7, 0.54, x, 2.8, 0, col); if (this.stage.scenery !== 'woodland') for (let k = 0; k <= 26; k++) g.add(ico(0.2), k & 1 ? 0xf59a1f : 0xf5c22e, M4(-W + (2 * W * k) / 26, h - 0.95 - Math.abs(Math.sin((k * Math.PI) / 6.5)) * 0.4, 0.2));
      const grp = new THREE.Group(), m = new THREE.Mesh(g.build(), this.mat); m.castShadow = true; grp.add(m);
      const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#f7f1df'; x.font = '900 112px "Big Shoulders Display", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 512, 70); for (let k = 0; k < 6; k++) { x.fillRect(30 + k * 40, 0, 18, 128); x.fillRect(766 + k * 40, 0, 18, 128); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 0.6, 1.5, 0.3), new THREE.MeshBasicMaterial({ map: t })); b.position.y = h - 0.1; grp.add(b);
      const p = T.pose(s); grp.position.set(p.x, p.y, p.z); grp.rotation.y = p.a + Math.PI; this.scene.add(grp); for (const q of [W, -W]) { const [a, , d] = this.at(i, q); this.solid(a, d, 0.35); }
    }
  }
  weather() {
    const w = this.stage.weather; if (!w) return;
    const n = w === 'rain' ? 340 : 460, R = rng(5), seed = Array.from({ length: n }, () => [R() * 50, R() * 24, R() * 50]), rain = w === 'rain';
    const g = new THREE.BufferGeometry(), arr = new Float32Array(n * (rain ? 6 : 3)); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const m = rain ? new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf2f7ee, transparent: true, opacity: 0.5, fog: false })) : new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, fog: false }));
    m.frustumCulled = false; this.scene.add(m); const wrap = (v, c, s) => c + ((((v - c) % s) + s) % s) - s / 2;
    this.tick.push((t, cam) => { for (let i = 0; i < n; i++) { const [a, b, c] = seed[i], x = wrap(a + (rain ? 0 : t * 2.4 + Math.sin(t + a) * 0.6), cam.x, 50), y = wrap(b - t * (rain ? 24 : 2.6), cam.y - 3, 24), z = wrap(c + (rain ? 0 : t * 1.2), cam.z, 50); if (rain) arr.set([x, y, z, x + 0.1, y + 0.8, z], i * 6); else arr.set([x, y, z], i * 3); } g.attributes.position.needsUpdate = true; });
  }
  // c: the drawn car. s: metres along the road. snap: just started or reset.
  update(t, cam, focus, c, s = 0, snap = false) {
    if (this.rich && c) { const p = t % 3600; fx.uCar.value.set(c.x, c.y, c.z, c.speed); fx.uCarV.value.set(c.vx, 0, c.vz, p); this.grass.stream(s, snap); const k = Math.min(1, Math.max(0, (c.speed - 24) / 24)); this.edges.visible = k > 0; this.edges.material.uniforms.speed.value = k; if (this.centre) { const dx = c.x - cam.position.x, dz = c.z - cam.position.z, l = Math.hypot(dx, dz) || 1; this.centre.set(c.x + (dx / l) * 10, c.y, c.z + (dz / l) * 10); } }
    this.dome.position.copy(cam.position); this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(this.dir, 80);
    for (const f of this.tick) f(t, cam.position); if (this.n++ % 12 === 0) for (const [m, c, d, from = 0] of this.cull) { const q = c.distanceToSquared(cam.position); m.visible = q < d * d && q >= from * from; }
  }
  dispose() { this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) { m.map?.dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); }); this.sun.shadow.map?.dispose(); }
}
