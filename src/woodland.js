// Scenery for Japanese mountain roads: cedar and broadleaf forest, white guardrails, bend mirrors, utility poles and small
// roadside things. One kind serves every such road; each road tunes it with plain data in `woods` (see WOODS below).
// Published roads keep the list of things a car can hit, worked out when they were published. Anything that moves those
// things here would put old roads out of step with the server, so change placement only under a new scenery name.
import * as THREE from 'three';
import { Exact as Math } from './exact.js';
import { Geo } from './ink.js';
import { rng, noise } from './noise.js';
import { DS } from './track.js';
import { M4, V, cone, cyl, ico } from './world.js';

// cedar: two greens. leaves: up to four colours of broadleaf trees. leafy: share of broadleaf trees. dense: how thick the forest is.
// bush, rock: colours. props: which roadside things appear.
export const WOODS = { cedar: [0x2c5a48, 0x3a6e52], leaves: [0x5f9446, 0x7aa84c], leafy: 0.35, dense: 1, bush: 0x4f8446, rock: 0x8a8680, props: ['poles', 'mirrors', 'chevrons', 'vending', 'truck', 'gate', 'teahouse'] };
export const PROPS = WOODS.props;
const ORANGE = 0xee7a22, WHITE = 0xf4f2ea, DARK = 0x2c2a3a, WOOD = 0x6a4a3c, RED = 0xd8452f, GLASS = 0x2a3550;
const face = (r, h = 0.08) => cyl(r, r, h, 14).rotateX(Math.PI / 2);

// A gabled roof whose ridge runs along x.
export function roof(g, w, d, y, h, c, c2, x = 0, z = 0) {
  const a = w / 2, b = d / 2, P = (u, v, t) => [x + u, y + v, z + t];
  for (const s of [1, -1]) { const q = [P(-a * s, 0, b * s), P(a * s, 0, b * s), P(a * s, h, 0), P(-a * s, h, 0)]; g.quad(...q, s > 0 ? c : c2); g.quad(q[3], q[2], q[1], q[0], c2); g.tri(P(a * s, 0, b * s), P(a * s, 0, -b * s), P(a * s, h, 0), c2); }
  return g.box(w, 0.16, 0.3, x, y + h, z, c2);
}
export const cedar = ([c1, c2]) => { const g = new Geo().add(cyl(0.16, 0.3, 7, 5), 0x7a5444, M4(0, 3.2, 0)); [[2.1, 4.4, 5.6, c1], [1.7, 4, 8.2, c2], [1.25, 3.6, 10.6, c1], [0.8, 3, 12.8, c2]].forEach(([r, h, y, c]) => g.add(cone(r, h, 7), c, M4(0, y, 0))); return g.build(); };
export const broadleaf = (c) => { const k = new THREE.Color(c), lo = k.clone().multiplyScalar(0.78).getHex(), hi = k.clone().lerp(new THREE.Color(0xfff4d0), 0.16).getHex(); return new Geo().add(cyl(0.16, 0.3, 4.4, 5), WOOD, M4(0, 2, 0)).add(ico(2.1), c, M4(0, 4.8, 0).scale(V(1.2, 0.8, 1.15))).add(ico(1.4), hi, M4(0.9, 6, 0.3).scale(V(1.1, 0.8, 1))).add(ico(1.3), lo, M4(-1.4, 4.2, -0.5).scale(V(1.1, 0.8, 1))).build(); };
const mirror = () => new Geo().add(cyl(0.06, 0.07, 3.4, 6), ORANGE, M4(0, 1.5, 0)).add(face(0.52, 0.12), ORANGE, M4(0, 3.1, 0.06)).add(face(0.43, 0.1), 0xbcd6e2, M4(0, 3.1, 0.1)).box(0.3, 0.08, 0.04, -0.1, 3.22, 0.16, WHITE, 0, 0, 0.6).build();
export const chevron = (dir) => { const g = new Geo(); for (const x of [-0.6, 0.6]) g.box(0.1, 2, 0.1, x, 0.8, -0.06, 0x8c8c94); g.box(1.8, 0.9, 0.08, 0, 1.7, 0, 0xf5c22e); for (const x of [-0.45, 0.05, 0.55]) for (const s of [1, -1]) g.box(0.42, 0.13, 0.04, dir * (x - 0.05), 1.7 + s * 0.13, 0.05, DARK, 0, 0, -dir * s * 0.75); return g.build(); };
const pole = () => { const g = new Geo().add(cyl(0.13, 0.2, 10, 6), 0xa9a6a0, M4(0, 4.6, 0)).box(1.8, 0.14, 0.14, 0, 9, 0, 0x5a5866).box(1.3, 0.12, 0.12, 0, 8.2, 0, 0x5a5866); for (const x of [-0.8, 0.8]) g.add(cyl(0.07, 0.07, 0.25, 5), WHITE, M4(x, 9.18, 0)); for (let k = 0; k < 4; k++) g.add(cyl(0.215, 0.215, 0.2, 6), k & 1 ? DARK : 0xf5c22e, M4(0, 0.7 + k * 0.2, 0)); return g.add(cyl(0.3, 0.3, 0.9, 8), 0x8f9298, M4(0.4, 7.4, 0)).build(); };
export const vending = (c) => { const g = new Geo().box(1.1, 2, 0.8, 0, 0.9, 0, c).box(0.9, 0.8, 0.04, 0, 1.35, 0.41, 0xeef4f6).box(0.7, 0.22, 0.04, -0.05, 0.35, 0.41, DARK).box(0.16, 0.2, 0.04, 0.32, 0.75, 0.41, DARK); for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) g.box(0.1, 0.17, 0.03, -0.34 + k * 0.17, 1.1 + r * 0.25, 0.44, [RED, 0x3f8f5a, 0xf0a52e, 0x3a6fc0, 0x7a4a3a][(k + r * 2) % 5]); return g.build(); };
export const truck = () => { const g = new Geo().box(1.45, 0.3, 3.3, 0, 0.55, 0, WHITE).box(1.45, 1.25, 1.2, 0, 1.2, 1.05, WHITE).box(1.3, 0.5, 0.06, 0, 1.45, 1.66, GLASS).box(1.48, 0.45, 0.7, 0, 1.45, 1.05, GLASS).box(1.45, 0.3, 0.06, 0, 0.85, -1.62, 0xe2e0d8).box(1.4, 0.06, 2, 0, 0.72, -0.62, 0xc9c8c2); for (const s of [1, -1]) { g.box(0.06, 0.3, 2.05, s * 0.7, 0.85, -0.62, 0xe2e0d8).box(0.3, 0.14, 0.05, s * 0.48, 0.75, 1.66, 0xfff2b8); for (const z of [1.05, -1.05]) g.add(cyl(0.28, 0.28, 0.22, 10), DARK, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.64, 0.28, z)); } return g.box(0.34, 0.16, 0.04, 0, 0.6, 1.67, 0xf5c22e).build(); };
const gate = () => { const g = new Geo(); for (const s of [1, -1]) g.add(cyl(0.2, 0.25, 5.6, 8), RED, M4(s * 1.9, 2.3, 0)).add(cyl(0.3, 0.32, 0.6, 8), DARK, M4(s * 1.9, 0.2, 0)).box(1.1, 0.3, 0.5, s * 2.9, 5.2, 0, DARK, 0, 0, s * 0.14); return g.box(5, 0.3, 0.24, 0, 4.1, 0, RED).box(5.8, 0.3, 0.4, 0, 4.85, 0, RED).box(5, 0.3, 0.5, 0, 5.12, 0, DARK).box(0.3, 0.6, 0.2, 0, 4.5, 0, RED).build(); };
const lantern = () => new Geo().box(0.7, 0.5, 0.7, 0, 0.1, 0, 0x9a9890).add(cyl(0.14, 0.16, 0.9, 6), 0xa8a69e, M4(0, 0.75, 0)).box(0.6, 0.14, 0.6, 0, 1.25, 0, 0x9a9890).box(0.4, 0.4, 0.4, 0, 1.5, 0, 0xffd98a).add(cone(0.55, 0.4, 4).rotateY(Math.PI / 4), 0x8a8880, M4(0, 1.9, 0)).build();
const teahouse = () => { const g = new Geo().box(7, 5, 4.6, 0, 0.2, 0, 0xe9dcc0).box(7.1, 0.9, 4.7, 0, 0.3, 0, WOOD).box(7.1, 0.25, 4.7, 0, 2.6, 0, WOOD); for (const x of [-3.45, -1.2, 1.2, 3.45]) g.box(0.22, 2.6, 0.1, x, 1.4, 2.32, WOOD); g.box(1.9, 1.9, 0.08, 0, 1.05, 2.32, 0x3a2c30).box(1.6, 1, 0.08, -2.3, 1.6, 2.32, 0x4a5a6a).box(1.6, 1, 0.08, 2.3, 1.6, 2.32, 0x4a5a6a); for (const x of [-0.62, 0, 0.62]) g.box(0.56, 0.7, 0.05, x, 1.75, 2.4, 0x2f4f8a); g.box(7.6, 0.3, 5.4, 0, 2.75, 0, 0x3c4258).box(7, 1.9, 0.3, 0, 3.6, 0, 0x3c4258); roof(g, 7.6, 5.4, 2.85, 1.8, 0x4a5068, 0x3c4258); g.box(1.8, 0.12, 0.8, 2.3, 0.5, 2.7, RED); for (const x of [1.6, 3]) g.box(0.1, 0.8, 0.5, x, 0.1, 2.8, WOOD); return g.build(); };

// White steel guardrail wherever the road has a barrier.
export function rails(w, skip) {
  const T = w.track, posts = [];
  for (let q = 0; q < T.n - 1; q += 60) {
    const g = new Geo(), e = Math.min(T.n - 1, q + 60);
    for (let i = q; i < e; i += 2) { const j = Math.min(e, i + 2); for (const k of [0, 1]) { if (!T.wall[k][i] || (skip && skip(i, k))) continue; const s = k ? -1 : 1, P = (n, o, y) => w.at(n, s * (T.w + 1.05 + o), y), f = (a, b, c) => { const p = [P(i, a[0], a[1]), P(j, a[0], a[1]), P(j, b[0], b[1]), P(i, b[0], b[1])]; g.quad(p[0], p[1], p[2], p[3], c); g.quad(p[3], p[2], p[1], p[0], c); };
      f([0, 0.42], [-0.06, 0.62], 0xd9dbe0); f([-0.06, 0.62], [0, 0.82], WHITE); f([0, 0.82], [0.12, 0.82], WHITE);
      if (i % 4 === 0) { const [x, y, z] = P(i, 0.1, 0); posts.push({ x, y, z, r: T.a[i], s: 1 }); } } }
    if (g.p.length) { const m = new THREE.Mesh(g.build(), w.mat); m.receiveShadow = true; w.scene.add(m); }
  }
  if (posts.length) w.scatter(new Geo().box(0.14, 1.4, 0.14, 0, 0.2, 0, 0xc4c6cc).box(0.17, 0.12, 0.17, 0, 0.96, 0, ORANGE).build(), posts, false, 260);
}

// Finds a clear, fairly level spot beside the road near share f of the way along.
function spot(w, f, side, off, room, used) {
  const T = w.track; let best = null;
  for (let d = 0; d <= 60; d += 6) for (const sg of d ? [1, -1] : [1]) for (const s of [side, -side]) {
    const i = Math.round(f * T.n) + d * sg; if (i < 8 || i > T.n - 8 || used.some((u) => Math.abs(u - i) < 14)) continue;
    const o = T.w + off, [x, y, z] = w.at(i, s * o), q = T.nearest(x, z); if (q.d < o - 0.6) continue;
    const ax = Math.sin(T.a[i]) * room, az = Math.cos(T.a[i]) * room; if (T.nearest(x + ax, z + az).d < T.w + 1.5 || T.nearest(x - ax, z - az).d < T.w + 1.5) continue;
    const h = w.landY(x, z, q), cost = Math.abs(h - y) + Math.abs(T.k[i]) * 120 + d * 0.02 + (s === side ? 0 : 0.5); if (!best || cost < best.cost) best = { i, s, x, z, y: h, cost };
  }
  if (best) used.push(best.i); return best;
}

export function woodland(w) {
  const T = w.track, st = w.stage, o = { ...WOODS, ...st.woods }, has = (p) => o.props.includes(p), used = [], km = T.length / 3000;
  rails(w);
  // Things placed by hand first, so trees keep clear of them.
  const clear = (st.sights || []).filter((p) => p[0]).map(([, f, s, off]) => { const [x, , z] = w.at(f * T.n, s * (T.w + off + 5)); used.push(Math.round(f * T.n)); return [x, z, 17]; });
  for (const sg of st.signs || []) { w.board('', '', 0, 1); used.push(Math.round(sg[2] * T.n)); }
  const put = (geo, f, side, off, room, r, turn = -Math.PI / 2, far = 420) => { const p = spot(w, f, side, off, room, used); if (!p) return null; const it = { x: p.x, y: p.y - 0.05, z: p.z, r: T.a[p.i] + (p.s > 0 ? turn : turn + Math.PI), s: 1 }; w.scatter(geo, [it], true, far); if (r) w.solid(p.x, p.z, r); clear.push([p.x, p.z, room + 3]); return p; };
  if (has('teahouse')) put(teahouse(), 0.07, 1, 7, 4.5, 3.6);
  if (has('gate')) { const p = put(gate(), 0.55, -1, 6, 3.5, 0); if (p) { const ax = Math.sin(T.a[p.i]), az = Math.cos(T.a[p.i]); for (const s of [1.9, -1.9]) w.solid(p.x + ax * s, p.z + az * s, 0.4); const nx = Math.cos(T.a[p.i]) * p.s, nz = -Math.sin(T.a[p.i]) * p.s, l = [3.6, -3.6].map((s) => { const x = p.x + ax * s - nx * 1.2, z = p.z + az * s - nz * 1.2; return { x, z, y: w.landY(x, z, T.nearest(x, z)), r: T.a[p.i], s: 1 }; }); w.scatter(lantern(), l, true, 300); } }
  if (has('vending')) { put(vending(0x2f6fc0), 0.1, -1, 3.2, 1, 0.7); put(vending(RED), 0.62, 1, 3.2, 1, 0.7); put(vending(0xe8e6de), 0.93, -1, 3.2, 1, 0.7); }
  if (has('truck')) { const t = truck(); put(t, 0.3, 1, 3.6, 2, 1.4, 0); put(t, 0.8, -1, 3.6, 2, 1.4, 0); }

  // Mirrors and arrow boards on the outside of the sharper bends.
  const mir = [], chev = [[], []];
  T.notes.forEach((n, k) => { if (n.grade > 3) return; const at = (s, off) => { const i = Math.min(T.n - 1, Math.round(s / DS)), [x, y, z] = w.at(i, n.dir * (T.w + off)); return T.nearest(x, z).d < T.w + off - 0.5 ? null : { i, x, y, z }; };
    if (has('mirrors') && k % 2 === 0) { const p = at(n.s + (n.end - n.s) * 0.55, 2.3); if (p) mir.push({ x: p.x, y: p.y - 0.1, z: p.z, r: T.a[p.i] + Math.PI + n.dir * 0.5, s: 1 }); }
    if (has('chevrons') && n.grade < 3) for (const u of [0.3, 0.75]) { const p = at(n.s + (n.end - n.s) * u, 1.9); if (p) chev[n.dir > 0 ? 0 : 1].push({ x: p.x, y: p.y - 0.1, z: p.z, r: T.a[p.i] + Math.PI + n.dir * 0.7, s: 1 }); } });
  if (mir.length) w.scatter(mirror(), mir, false, 300);
  chev.forEach((l, k) => l.length && w.scatter(chevron(k ? -1 : 1), l, false, 300));

  // Utility poles along one side, joined by wires.
  if (has('poles')) {
    const side = w.uphill(0.5), l = [], wire = []; let last = null;
    for (let i = 20; i < T.n - 10; i += 22) { const [x, , z] = w.at(i, side * (T.w + 3.4)), q = T.nearest(x, z); if (q.d < T.w + 3 || clear.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)) { last = null; continue; } const y = w.landY(x, z, q); l.push({ x, y, z, r: T.a[i], s: 1 }); w.solid(x, z, 0.3);
      const ends = [-0.8, 0.8].map((e) => [x + Math.cos(T.a[i]) * e, y + 9.25, z - Math.sin(T.a[i]) * e]);
      if (last) for (const e of [0, 1]) for (let k = 0; k < 6; k++) for (const u of [k / 6, (k + 1) / 6]) { const A = last[e], B = ends[e]; wire.push(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - Math.sin(u * Math.PI) * 0.9, A[2] + (B[2] - A[2]) * u); } last = ends; }
    if (l.length) w.scatter(pole(), l, true, 420);
    if (wire.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); w.scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: st.colors.ink, transparent: true, opacity: 0.7 }))); }
  }

  // Forest. Broadleaf trees grow in patches.
  const free = (x, z) => !clear.some(([a, b, r]) => Math.hypot(a - x, b - z) < r), reach = Math.min(88, (st.reach || 110) - 4), all = [...w.spots(Math.round(900 * o.dense * km), 4.2, 24, free), ...w.spots(Math.round(1500 * o.dense * km), 20, reach, free)], pick = rng(41);
  const ced = [], leaf = o.leaves.map(() => []);
  for (const t of all) { const v = noise(t.x * 0.02 + 7, t.z * 0.02) * 0.7 + pick() * 0.3; if (v < 0.2 + o.leafy * 0.6 && o.leafy > 0) leaf[Math.floor(pick() * leaf.length)].push(t); else ced.push(t); }
  w.block(all.filter((t) => t.d < T.w + 30), 0.4);
  // Small trees in the narrow strips between stacked bends, where the big ones do not fit.
  const fill = rng(57), small = o.leaves.map(() => []); for (let i = 0; i < T.n; i += 3) for (const s of [1, -1]) { const off = T.w + 3.2 + fill() * 5, [x, , z] = w.at(i, s * off), q = T.nearest(x, z), k = Math.floor(fill() * small.length), sc = 0.6 + fill() * 0.35, r = fill() * 6.28; if (q.d < T.w + 3 || Math.abs(q.i - i) < 40 || !free(x, z)) continue; small[k].push({ x, z, y: w.landY(x, z, q) - 0.12, r, s: sc }); }
  small.forEach((l, k) => l.length && w.scatter(broadleaf(o.leaves[k]), l, false, 300));
  if (ced.length) w.scatter(cedar(o.cedar), ced, true, 420);
  leaf.forEach((l, k) => l.length && w.scatter(broadleaf(o.leaves[k]), l, true, 420));
  w.scatter(new Geo().add(ico(0.7), o.bush, M4(0, 0.2, 0).scale(V(1.4, 0.75, 1.1))).add(ico(0.45), o.bush, M4(0.7, 0.15, 0.3)).build(), w.spots(Math.round(800 * km), 2.4, 26, free), false, 170);
  w.scatter(new Geo().add(ico(1), o.rock, M4(0, 0.3, 0).scale(V(1.3, 0.85, 1))).build(), w.block(w.spots(Math.round(90 * km), 4, 50, free), 0.95), true, 300);
}

// People waiting by the start and finish, in jackets.
export function onlookers(w) {
  const T = w.track, R = rng(23), cols = [0x3a4a7a, 0xd8452f, 0xe8e2d0, 0x3f7a5a, 0xe0a030];
  cols.forEach((c, k) => { const g = new Geo(); for (const s of [0.1, -0.1]) g.box(0.15, 0.85, 0.18, s, 0.42, 0, k & 1 ? 0x3a4560 : DARK); g.box(0.46, 0.62, 0.28, 0, 1.12, 0, c).add(ico(0.15, 1), 0xe0b48c, M4(0, 1.58, 0)).add(ico(0.16), DARK, M4(0, 1.66, -0.03)); for (const s of [0.29, -0.29]) g.box(0.12, 0.56, 0.14, s, 1.12, 0, c);
    const l = []; for (const s0 of [T.start, T.finish]) for (let q = 0; q < 4; q++) { const i = Math.round((s0 - 4 + R() * 26) / DS), sd = R() < 0.5 ? 1 : -1, [x, , z] = w.at(i, sd * (T.w + 2.6 + R() * 1.6)), qn = T.nearest(x, z), r = R() * 6, s = 0.95 + R() * 0.12; if (qn.d < T.w + 2) continue; l.push({ x, y: w.landY(x, z, qn), z, r, s }); } w.scatter(g.build(), l); });
}
