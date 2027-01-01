// The people of the city, built on the jointed footballers from Touchline (games/touchline, src/view/players.js) and dressed for
// Bengaluru. The nearest are fully animated; those further off are simpler figures in the same clothes. Copied, so neither game can break the other.
import * as THREE from 'three';
import { inkMat, Geo } from '../ink.js';
import { rng } from '../noise.js';
const SKIN = [0xdba06e, 0xc07f50, 0xa96d42, 0x8a5433, 0x71432a], HAIR = [0x1c1826, 0x241a1c, 0x2c1c18, 0x1c1826, 0x8d8a90], TOPS = [0xd8432f, 0x2f6fc0, 0xf0b429, 0x2f8f5a, 0xf7f1e2, 0x8a4aa0, 0xe8829f, 0x1f8f95, 0xe2702f, 0x9fc4dc, 0xf4e3b8, 0x34456e], LEGS = [0x39405a, 0x2b2d3c, 0x6d5a48, 0xb7a88a, 0x4a5f80, 0x565a63], W = 0xffffff, SIZE = 0.9, WIDE = 1.24;
const cyl = (a, b, h, n = 6) => new THREE.CylinderGeometry(a, b, h, n).translate(0, -h / 2, 0), ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d), ball = (r, w, h, to) => new THREE.SphereGeometry(r, w, h, 0, 6.3, 0, to);
// A shaped chest, from the footballers' shirt. band: every second row in a paler or darker shade.
function chest(band, n = 10, rows = 6) { const g = new Geo(), H = 0.58, ring = (y) => { const t = y / H, w = 0.155 + 0.075 * Math.min(1, t * 1.25) - (t > 0.86 ? (t - 0.86) * 0.62 : 0), d = 0.115 + 0.03 * t; return Array.from({ length: n }, (_, i) => { const q = (i / n) * 6.2832 + 0.314; return [Math.cos(q) * d, y, Math.sin(q) * w]; }); }; for (let j = 0; j < rows; j++) { const p = ring((j / rows) * H), q = ring(((j + 1) / rows) * H); for (let i = 0; i < n; i++) { const k = (i + 1) % n; g.quad(p[i], q[i], q[k], p[k], band && j % 2 ? 0xbfc4cc : W); } } const top = ring(H); for (let i = 1; i < n - 1; i++) g.tri(top[0], top[i + 1], top[i], W); return g; }
const PARTS = {
  thigh: [2, () => new Geo().add(cyl(0.118, 0.098, 0.46), W)], shin: [2, () => new Geo().add(cyl(0.072, 0.058, 0.4), W)], leg: [2, () => new Geo().add(cyl(0.098, 0.088, 0.42), W)], boot: [2, () => new Geo().box(0.28, 0.1, 0.125, 0.06, -0.43, 0, W).box(0.3, 0.03, 0.135, 0.06, -0.475, 0, 0x888888)], shorts: [2, () => new Geo().add(cyl(0.135, 0.15, 0.27), W)],
  sleeve: [2, () => new Geo().add(cyl(0.085, 0.085, 0.19), W)], upper: [2, () => new Geo().add(cyl(0.056, 0.05, 0.31), W)], fore: [2, () => new Geo().add(cyl(0.05, 0.04, 0.24), W).box(0.075, 0.1, 0.065, 0, -0.28, 0, W)], hips: [1, () => new Geo().add(new THREE.CylinderGeometry(0.155, 0.17, 0.17, 8).scale(0.86, 1, 1), W)],
  head: [1, () => new Geo().add(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 6).translate(0, 0.04, 0), W).add(ico(0.168).scale(0.95, 1.2, 0.9).translate(0.015, 0.235, 0), W).box(0.05, 0.05, 0.04, 0.17, 0.22, 0, W).box(0.012, 0.026, 0.03, 0.166, 0.272, 0.06, 0x17131c).box(0.012, 0.026, 0.03, 0.166, 0.272, -0.06, 0x17131c)],
  plain: [1, () => chest(false)], hoops: [1, () => chest(true)], hem: [1, () => new Geo().add(new THREE.CylinderGeometry(0.165, 0.235, 0.46, 8).scale(0.88, 1, 1).translate(0, -0.2, 0), W)],
  skirt: [1, () => { const g = new Geo(); for (const [y, a, b, h, c] of [[-0.17, 0.165, 0.2, 0.34, W], [-0.5, 0.2, 0.245, 0.32, 0xf0f0f0], [-0.72, 0.245, 0.262, 0.12, 0xc8c8c8]]) g.add(new THREE.CylinderGeometry(a, b, h, 9).scale(0.9, 1, 1).translate(0, y, 0), c); return g; }], drape: [1, () => new Geo().box(0.3, 0.68, 0.13, 0.005, 0.31, 0.02, W, 0, -0.5).box(0.035, 0.72, 0.17, -0.155, 0.16, -0.15, 0xdddddd)],
  crop: [1, () => new Geo().add(ball(0.2, 9, 5, 1.42).rotateZ(0.35).translate(-0.01, 0.255, 0), W)], curls: [1, () => new Geo().add(ico(0.225).translate(-0.035, 0.305, 0), W)], bun: [1, () => new Geo().add(ball(0.2, 9, 5, 1.48).rotateZ(0.45).translate(-0.01, 0.255, 0), W).add(ico(0.088, 0).translate(-0.205, 0.27, 0), W)], long: [1, () => new Geo().add(ball(0.204, 9, 5, 1.52).rotateZ(0.42).translate(-0.012, 0.25, 0), W).box(0.1, 0.4, 0.27, -0.15, 0.08, 0, W)], cap: [1, () => new Geo().add(ball(0.206, 9, 4, 1.35).translate(0, 0.27, 0), W).box(0.17, 0.025, 0.2, 0.2, 0.31, 0, 0xcccccc)], helmet: [1, () => new Geo().add(ico(0.225).scale(1.05, 1.02, 0.98).translate(-0.01, 0.27, 0), W).box(0.06, 0.11, 0.3, 0.2, 0.27, 0, 0x1c2030)],
  pack: [1, () => new Geo().box(0.17, 0.42, 0.34, -0.215, 0.31, 0, W).box(0.07, 0.2, 0.25, -0.32, 0.22, 0, 0xbbbbbb).box(0.27, 0.05, 0.05, -0.02, 0.575, 0.11, 0x999999).box(0.27, 0.05, 0.05, -0.02, 0.575, -0.11, 0x999999)], bag: [1, () => new Geo().box(0.14, 0.24, 0.09, 0, -0.42, 0, W)], phone: [1, () => new Geo().box(0.02, 0.13, 0.07, 0.045, -0.31, 0, 0x22252f)],
};
/** What someone looks like, from any number between 0 and 1. */
export function looks(seed) { const R = rng(Math.floor(seed * 1e6) + 3), pick = (l) => l[Math.floor(R() * l.length)], f = R() < 0.48, c = R(), kind = f ? (c < 0.42 ? 'saree' : c < 0.72 ? 'kurta' : 'trousers') : c < 0.16 ? 'kurta' : c < 0.24 ? 'shorts' : 'trousers', top = pick(TOPS); return { kind, top, trim: pick(TOPS), low: pick(LEGS), skin: pick(SKIN), tone: pick(HAIR), hair: f ? (R() < 0.45 ? 'long' : 'bun') : R() < 0.14 ? 'cap' : R() < 0.3 ? 'curls' : 'crop', chest: R() < 0.24 && kind !== 'saree' ? 'hoops' : 'plain', shoe: pick([0x2b2735, 0xf2ecdf, 0x6b4430]), tall: (f ? 0.93 : 1) + R() * 0.09, wide: 0.94 + R() * 0.16, bag: R() < 0.22, phone: R() < 0.25, long: kind === 'kurta' || (kind === 'trousers' && R() < 0.3) }; }
const HERO = { kind: 'trousers', top: 0xe2502f, trim: 0xf7f1e2, low: 0x34456e, skin: 0xb97a4c, tone: 0x1c1826, hair: 'crop', chest: 'plain', shoe: 0xf2ecdf, tall: 1, wide: 1.02, pack: 0x2f6fc0 };
const M = () => new THREE.Matrix4(), E = new THREE.Euler(), T1 = M(), V1 = new THREE.Vector3(), pel = M(), tor = M(), A = M(), B = M(), root = M(), tint = new THREE.Color();
const joint = (out, from, x, y, z, rz, rx = 0, ry = 0) => { E.set(rx, ry, rz, 'YXZ'); T1.makeRotationFromEuler(E).setPosition(x, y, z); return out.multiplyMatrices(from, T1); };
// Joint angles: h hips, k knees, a arms forward, o arms out, e elbows. From the footballers, with a gentler walk.
const Q = { h: [0, 0], k: [0, 0], a: [0, 0], o: [0, 0], e: [0, 0] };
function pose(ph, v, mode) {
  const c = Math.sin(ph), k = Math.cos(ph); Q.nod = 0.02; Q.twist = 0; Q.spread = 0.05; if (mode === 'sit') { Q.hip = 0.56; Q.pitch = 0.12; Q.h[0] = Q.h[1] = 1.25; Q.k[0] = Q.k[1] = -1.35; Q.spread = 0.16; Q.a[0] = Q.a[1] = 0.95; Q.o[0] = Q.o[1] = 0.12; Q.e[0] = Q.e[1] = 0.35; return Q; }
  if (Math.abs(v) < 0.25) { Q.hip = 0.905 + c * 0.006; Q.pitch = 0.03; Q.spread = 0.07; Q.h[0] = 0.05; Q.h[1] = 0.05; Q.k[0] = Q.k[1] = -0.1; Q.a[0] = 0.04 + c * 0.03; Q.a[1] = 0.04 - c * 0.03; Q.o[0] = Q.o[1] = 0.14; Q.e[0] = Q.e[1] = 0.25; }
  else { const r = Math.min(1, Math.abs(v) / 7.5), amp = 0.34 + r * 0.66; Q.hip = 0.885 - r * 0.03 + Math.abs(k) * 0.03 * (0.6 + r * 1.3); Q.pitch = 0.03 + r * 0.24; Q.twist = c * (0.08 + 0.16 * r); Q.h[0] = c * amp + 0.1 * r; Q.h[1] = -c * amp + 0.1 * r; Q.k[0] = -0.1 - Math.max(0, k) * (0.5 + r * 1.3); Q.k[1] = -0.1 - Math.max(0, -k) * (0.5 + r * 1.3); Q.a[0] = -c * amp * 0.85; Q.a[1] = c * amp * 0.85; Q.o[0] = Q.o[1] = 0.12; Q.e[0] = Q.e[1] = 0.25 + r * 1.25; }
  if (mode === 'phone') { Q.a[1] = 0.55; Q.e[1] = 1.75; Q.o[1] = -0.15; Q.nod = 0.3; } else if (mode === 'eat') { Q.a[1] = 1 + Math.sin(ph * 5) * 0.16; Q.e[1] = 2 + Math.sin(ph * 5) * 0.28; Q.o[1] = -0.3; Q.nod = 0.1; } else if (mode === 'talk') { Q.a[1] = 0.5 + Math.sin(ph * 2.3) * 0.25; Q.e[1] = 1.3 + Math.sin(ph * 3.1) * 0.3; } else if (mode === 'jump') { Q.a[0] = Q.a[1] = 1.5; Q.o[0] = Q.o[1] = 0.7; Q.e[0] = Q.e[1] = 0.6; Q.pitch = -0.12; }
  return Q;
}
// Puts every part of one person in place: put(part, matrix, colour). Yaw a looks along (sin a, cos a).
function build(L, q, x, y, z, a, put, mode) {
  const w = SIZE * WIDE * L.wide; E.set(0, a - Math.PI / 2, 0, 'YXZ'); root.makeRotationFromEuler(E).scale(V1.set(w, SIZE * L.tall, w)).setPosition(x, y + 0.045 * SIZE, z); const saree = L.kind === 'saree', bare = L.kind === 'shorts';
  joint(pel, root, 0, q.hip, 0, -q.pitch * 0.35); if (saree && mode !== 'sit') put('skirt', pel, L.top); else { put('hips', pel, L.kind === 'kurta' && mode !== 'sit' ? L.top : L.low); if (L.kind === 'kurta' && mode !== 'sit') put('hem', pel, L.top); }
  joint(tor, pel, 0, 0.05, 0, -q.pitch * 0.65, 0, q.twist); put(L.chest, tor, saree ? L.trim : L.top); if (saree) put('drape', tor, L.top); if (L.pack) put('pack', tor, L.pack);
  joint(A, tor, 0.01, 0.58, 0, -q.nod); put('head', A, L.skin); put(L.hair, A, L.hair === 'cap' || L.hair === 'helmet' ? L.trim : L.tone);
  for (let e = 0; e < 2; e++) {
    const s = e ? 1 : -1, side = s * 0.1, calm = saree && mode !== 'sit' ? 0.45 : 1; joint(A, pel, 0, -0.03, side, q.h[e] * calm, -s * q.spread); joint(B, A, 0, -0.44, 0, q.k[e] * calm); if (!(saree && mode !== 'sit')) { put('thigh', A, bare ? L.skin : saree ? L.top : L.low); if (bare) put('shorts', A, L.low); put(bare ? 'shin' : 'leg', B, bare ? L.skin : saree ? L.top : L.low); } put('boot', B, L.shoe);
    joint(A, tor, 0, 0.51, side * 2.35, q.a[e], -s * q.o[e]); put('sleeve', A, saree ? L.trim : L.top); put('upper', A, L.long ? L.top : L.skin); joint(B, A, 0, -0.3, 0, q.e[e]); put('fore', B, L.skin); if (e && mode === 'phone') put('phone', B, W); else if (!e && L.bag && !L.pack) put('bag', B, L.trim);
  }
}
/** One still figure as a single shape. lit: 0 leaves the light to the material, 1 paints it in, for places without sun. */
export function figure(L, { mode = '', ph = 0.6, v = 0, lit = 0 } = {}) { const g = new Geo(); build(L, pose(ph, v, mode), 0, 0, 0, 0, (k, m, c) => { const src = shape(k), P = src.attributes.position.array, C = src.attributes.color.array, t = new THREE.Color(c), p = new THREE.Vector3(); for (let i = 0; i < P.length; i += 3) { p.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m); g.p.push(p.x, p.y, p.z); g.c.push(C[i] * t.r, C[i + 1] * t.g, C[i + 2] * t.b); } }, mode); const o = g.build(); if (lit) { const N = o.attributes.normal, c = o.attributes.color; for (let i = 0; i < N.count; i++) { const k = 0.66 + 0.34 * Math.max(0, N.getY(i) * 0.75 + Math.abs(N.getX(i)) * 0.3 + N.getZ(i) * 0.3); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } } return o; }
const made = {}, shape = (k) => (made[k] ||= PARTS[k][1]().build());
/** A rider on a scooter: seated, with a helmet. */
export const rider = (top, hat) => figure({ ...HERO, pack: 0, top, trim: hat, hair: 'helmet', long: true, tall: 0.96 }, { mode: 'sit' });
function softMat() { const m = inkMat(), was = m.onBeforeCompile; m.onBeforeCompile = (sh) => { was(sh); sh.fragmentShader = sh.fragmentShader.replace('mix(0.16, 0.5, dotv)', 'mix(-0.02, 0.2, dotv)').replace('mix(base * uInk * 2.1, uInk, 0.34)', 'mix(base * 0.6, uInk, 0.16)'); }; m.customProgramCacheKey = () => 'soft'; return m; }

export class Folk {
  constructor(scene, town, few) {
    this.most = few ? 24 : 64; this.far = few ? 110 : 170; this.mat = softMat(); this.cells = new Map(); this.town = town; this.t = 0; this.g = {}; for (const k in PARTS) this.g[k] = this.mesh(scene, shape(k), (this.most + 1) * PARTS[k][0]);
    // The simpler figures: a few dozen people, each standing and in mid-step.
    this.kinds = few ? 10 : 18; this.sets = []; for (let i = 0; i < this.kinds; i++) { const L = looks((i + 0.5) / this.kinds); for (const v of [0, 1.3]) this.sets.push(this.mesh(scene, figure(L, { v, ph: 0.9 }), 46)); }
    for (const p of town.people) { p.kind = Math.floor(p.c * this.kinds); p.L = looks((p.kind + 0.5) / this.kinds); p.ph = p.c * 40; p.yaw = p.r; p.dx = p.dz = 0; const k = `${Math.floor((p.x + p.lo * 0) / 50)}:${Math.floor(p.z / 50)}`; (this.cells.get(k) || this.cells.set(k, []).get(k)).push(p); }
    const r = new THREE.Object3D(); this.hero = { root: r, v: 0, eat: false, ph: 0, step() {} };
  }
  mesh(scene, geo, n) { const m = new THREE.InstancedMesh(geo, this.mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, tint.set(W)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); return m; }
  // Where someone is: strolling up and down their stretch of pavement, or standing.
  spot(p) { const L = p.hi - p.lo; if (L < 5) { p.v = 0; p.wx = p.x; p.wz = p.z; p.to = p.r; return; } const u = (this.t * p.sp + p.ph * 7) % (2 * L), on = u < L, s = p.lo + (on ? u : 2 * L - u); p.v = p.sp; p.wx = p.x + Math.sin(p.a) * s; p.wz = p.z + Math.cos(p.a) * s; p.to = on ? p.a : p.a + Math.PI; }
  update(dt, x, z, camera, car) {
    this.t += dt; const near = [], d = camera.getWorldDirection(V1), fx = d.x, fz = d.z, cx = camera.position.x, cz = camera.position.z, R = this.far, used = new Int16Array(this.sets.length); for (const k in this.g) this.g[k].count = 0;
    for (let a = Math.floor((x - R) / 50); a <= Math.floor((x + R) / 50); a++) for (let b = Math.floor((z - R) / 50); b <= Math.floor((z + R) / 50); b++) for (const p of this.cells.get(`${a}:${b}`) || []) { this.spot(p); const u = p.wx - cx, w = p.wz - cz; p.d = Math.hypot(u, w); if (p.d > R || (p.d > 7 && (u * fx + w * fz) < p.d * 0.45)) { p.seen = false; continue; } near.push(p); }
    near.sort((p, q) => p.d - q.d); near.forEach((p, i) => {
      // People make way for a car, then go back to where they were.
      const ex = p.wx - car.x, ez = p.wz - car.z, e = Math.hypot(ex, ez) || 1, room = car.out ? 0 : 2.5 + Math.min(3, car.speed * 0.25), push = Math.max(0, room - e), k = 1 - Math.exp(-dt * (push ? 11 : 1.6)); p.dx += ((ex / e) * push - p.dx) * k; p.dz += ((ez / e) * push - p.dz) * k; const px = p.wx + p.dx, pz = p.wz + p.dz;
      if (!p.seen) { p.yaw = p.to; p.seen = true; } const turn = Math.atan2(Math.sin(p.to - p.yaw), Math.cos(p.to - p.yaw)); p.yaw += turn * (1 - Math.exp(-dt * 6)); const y = e > 30 && p.d > 40 ? 0.08 : this.town.ground(px, pz).h;
      if (i < this.most) { p.ph += dt * (p.v ? 1.9 + p.v * 2.9 : 1.5); this.draw(p.L, pose(p.ph, p.v, push > 0.4 ? 'jump' : p.L.phone ? 'phone' : !p.v && p.c > 0.6 ? 'talk' : ''), px, y, pz, p.yaw, push > 0.4 ? 'jump' : p.L.phone ? 'phone' : ''); return; }
      const j = p.kind * 2 + (p.v ? 1 : 0), m = this.sets[j]; if (used[j] >= 46) return; E.set(0, p.yaw, 0); m.setMatrixAt(used[j]++, T1.makeRotationFromEuler(E).setPosition(px, y, pz));
    });
    const h = this.hero; if (h.root.visible) { const o = h.root.position; h.ph += dt * (Math.abs(h.v) < 0.25 ? 1.5 : (1.9 + Math.abs(h.v) * 2.1) * Math.sign(h.v)); const mode = h.eat ? 'eat' : ''; this.draw(HERO, pose(h.ph, h.v, mode), o.x, o.y, o.z, h.root.rotation.y, mode); }
    for (const k in this.g) { const m = this.g[k]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } this.sets.forEach((m, i) => { m.count = used[i]; m.visible = used[i] > 0; m.instanceMatrix.needsUpdate = true; });
  }
  draw(L, q, x, y, z, a, mode) { build(L, q, x, y, z, a, (k, m, c) => { const g = this.g[k], i = g.count++; g.setMatrixAt(i, m); g.setColorAt(i, tint.set(c)); }, mode); }
}
