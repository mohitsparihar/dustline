// Real places beside the roads, drawn in the game's own style. Where each one stands along its road comes from OpenStreetMap; the
// shapes are simple originals. A car can never reach them, so they are not things to hit and never change how a run turns out:
// nothing here may call w.solid or w.R (test/landmarks.test.js checks that).
import * as THREE from 'three';
import { Exact as Math } from './exact.js';
import { Geo } from './ink.js';
import { M4, V, cone, cyl, ico, dome } from './world.js';
const turnZ = (a) => new THREE.Matrix4().makeRotationZ(a), WHITE = 0xf8f3e6, GOLD = 0xf2b632, RED = 0xb4472f, SAND = 0xe0b27c, STONE = 0xb89a78, DARK = 0x3a3048, WATER = 0x4f9fb0;
const put = (m, x, y, z) => m.setPosition(x, y, z);
// A row of round-topped openings on a wall facing -x.
const arches = (g, n, from, step, y, w, h, c) => { for (let k = 0; k < n; k++) { const z = from + k * step; g.box(0.12, h, w, -0.04, y + h / 2, z, c).add(cyl(w / 2, w / 2, 0.12, 12), c, put(turnZ(Math.PI / 2), -0.04, y + h, z)); } return g; };
const flag = (g, x, y, z, h, c) => g.add(cyl(0.06, 0.09, h, 5), 0x8a7a70, M4(x, y + h / 2, z)).box(0.05, 0.9, 1.5, x, y + h - 0.6, z + 0.8, c);
// A tapering northern temple tower of stacked rings.
const spire = (g, x, y, z, w, n, a, b) => { for (let k = 0; k < n; k++) { const s = w * (1 - Math.pow(k / n, 1.6) * 0.72); g.box(s, w * 0.26, s, x, y + w * 0.13 + k * w * 0.25, z, k & 1 ? a : b); } const t = y + n * w * 0.25; return g.add(cyl(w * 0.24, w * 0.28, w * 0.14, 10), b, M4(x, t + w * 0.07, z)).add(cone(w * 0.1, w * 0.4, 8), GOLD, M4(x, t + w * 0.34, z)); };

// Every shape has its face at x = 0 looking towards the road (-x). z runs along the road. The ground is y = 0; feet go deeper for slopes.
export const SHAPES = {
  gurdwara() { // white marble hall, golden dome, flagpole and a pool in front
    const g = new Geo().box(22, 10, 30, 13, 0, 0, WHITE).box(23, 0.5, 31, 13, 5.2, 0, 0xe8dcc0).box(18, 5, 24, 13, 7.5, 0, WHITE).box(19, 0.5, 25, 13, 10.2, 0, 0xe8dcc0); arches(g.box(0.1, 0.1, 0.1, 1, 0, 0, WHITE), 7, -12, 4, 0.4, 2, 2.4, 0x7a93a8);
    g.add(cyl(5, 5.4, 2, 16), GOLD, M4(13, 11.2, 0)).add(new THREE.SphereGeometry(5.6, 16, 10), GOLD, M4(13, 14.6, 0).scale(V(1, 0.92, 1))).add(cone(0.7, 3.2, 8), GOLD, M4(13, 21, 0)); for (const [x, z] of [[4, 11], [4, -11], [22, 11], [22, -11]]) g.add(cyl(1.2, 1.3, 2, 8), WHITE, M4(x, 11, z)).add(dome(1.5), GOLD, M4(x, 12, z)).add(cone(0.2, 0.9, 6), GOLD, M4(x, 13.9, z));
    return flag(g.box(11, 0.5, 26, -8, 0.1, 0, 0xf0e6d0).box(9, 0.55, 24, -8, 0.13, 0, WATER), -1, 0, 17, 20, 0xf08a24);
  },
  statue() { const g = new Geo().box(3.4, 6, 3.4, 0, 0, 0, STONE).box(2.6, 2.4, 2.6, 0, 4, 0, 0xcbb294).box(3, 0.3, 3, 0, 5.3, 0, STONE), c = 0x4a4456; return g.add(cyl(0.55, 0.85, 3.2, 8), c, M4(0, 7, 0)).add(cyl(0.7, 0.55, 1.4, 8), c, M4(0, 9, 0)).add(ico(0.48, 1), c, M4(0, 10.2, 0)).box(0.3, 1.8, 0.3, -0.3, 8.9, 0.75, c, 0, 0.3).box(0.3, 1.8, 0.3, 0, 8.7, -0.8, c, 0, -0.12); },
  sundials() { // red masonry instruments of an old observatory
    const g = new Geo(), r = 0xc65a3c; for (let k = 0; k < 9; k++) g.box(1.6, 2 + k * 1.3, 2, 8, 1 + k * 0.65, -9 + k * 2, r); for (let k = 0; k < 9; k++) g.box(0.5, 0.25, 2, 8, 2.1 + k * 1.3, -9 + k * 2, 0xf0e2cc); for (const s of [1, -1]) for (let k = 0; k < 7; k++) { const a = (k / 6) * 1.5; g.box(1.7, 1.2, 2.4, 8 + s * (1.6 + Math.sin(a) * 7), 1 + (1 - Math.cos(a)) * 6, -1, r, 0, 0, s * a); }
    for (const z of [15, 24]) { g.add(new THREE.CylinderGeometry(5, 5, 6, 16, 1, true), r, M4(8, 2, z)).add(cyl(0.4, 0.4, 8, 6), r, M4(8, 3, z)); for (let k = 0; k < 8; k++) g.box(0.12, 3.6, 1.3, 8 - Math.cos(k * 0.785) * 5.05, 2.4, z + Math.sin(k * 0.785) * 5.05, 0x6a2f28, k * 0.785); } return g;
  },
  canopy() { const g = new Geo().box(8, 5, 8, 0, 0, 0, SAND).box(6.4, 1, 6.4, 0, 3, 0, 0xc98f5e); for (const x of [2.2, -2.2]) for (const z of [2.2, -2.2]) g.add(cyl(0.34, 0.4, 8, 8), SAND, M4(x, 7.4, z)); return g.box(6.6, 0.7, 6.6, 0, 11.6, 0, 0xc98f5e).add(dome(2.9), SAND, M4(0, 12, 0)).add(cone(0.24, 1.4, 6), 0xc98f5e, M4(0, 15.2, 0)); },
  church(c = [WHITE, 0x3f78a8]) { const [a, b] = c, g = new Geo().box(20, 12, 10, 14, 2, 0, a).box(5, 24, 5, 2.4, 6, 0, a).box(5.6, 0.4, 5.6, 2.4, 11, 0, b).box(5.6, 0.4, 5.6, 2.4, 17.8, 0, b); g.quad([4, 7.6, 6], [24.4, 7.6, 6], [24.4, 12, 0], [4, 12, 0], b).quad([24.4, 7.6, -6], [4, 7.6, -6], [4, 12, 0], [24.4, 12, 0], b).tri([24, 8, 5], [24, 8, -5], [24, 12, 0], a); g.add(cone(3.6, 6, 4), b, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(2.4, 21, 0)).box(0.2, 2, 0.2, 2.4, 24.8, 0, GOLD).box(0.2, 0.2, 1.1, 2.4, 25.1, 0, GOLD); arches(g, 1, 0, 1, 0, 1.9, 3, DARK); arches(g, 1, 0, 1, 12.6, 1.4, 2, DARK); for (let k = 0; k < 4; k++) for (const s of [5.03, -5.03]) g.box(1.3, 3, 0.1, 8 + k * 4, 4, s, DARK); return g; },
  mandir(c = [0xf3e6cc, 0xe8a45c]) { const g = new Geo().box(18, 6, 14, 9, -1.4, 0, c[0]).box(5, 5, 8, 4, 4, 0, c[0]).box(5.6, 0.5, 8.6, 4, 6.7, 0, c[1]); arches(g.box(0.1, 0.1, 0.1, 5, 0, 0, c[0]), 3, -2.6, 2.6, 1.6, 1.3, 1.8, 0x7a3a2c); spire(g, 11, 1.6, 0, 7, 9, c[0], c[1]); spire(g, 11, 1.6, 6, 3, 6, c[0], c[1]); spire(g, 11, 1.6, -6, 3, 6, c[0], c[1]); return flag(g, 11, 20, 0, 4, 0xf08a24); },
  redtemple() { const g = new Geo().box(10, 9, 11, 5.4, 2, 0, 0xc23f2e).box(10.6, 0.5, 11.6, 5.4, 6.6, 0, 0xf6ead0).box(7, 3.4, 7, 5.4, 8.4, 0, 0xc23f2e).box(7.6, 0.4, 7.6, 5.4, 10.2, 0, 0xf6ead0); arches(g, 3, -3, 3, 0.2, 1.7, 2.6, 0x4a2030); for (const [x, y, z, r] of [[5.4, 10, 0, 2], [1.6, 6.6, 4.4, 1.1], [1.6, 6.6, -4.4, 1.1], [9.2, 6.6, 4.4, 1.1], [9.2, 6.6, -4.4, 1.1]]) g.add(cyl(r, r * 1.05, r * 1.6, 8), 0xc23f2e, M4(x, y + r * 0.8, z)).add(cone(r * 1.25, r * 2.2, 8), 0xf0c060, M4(x, y + r * 2.7, z)); return g; },
  rajbari() { // a zamindar's house with a pillared hall of worship
    const g = new Geo().box(12, 15, 30, 6.4, 5, 0, 0xf0dcae).box(13, 0.7, 31, 6.4, 12.6, 0, WHITE).box(12.4, 0.5, 30.5, 6.4, 6.3, 0, WHITE); for (let k = 0; k < 9; k++) { const z = -11.2 + k * 2.8; g.add(cyl(0.42, 0.5, 11.4, 8), WHITE, M4(-1, 5.6, z)); } g.box(1.8, 0.8, 24.4, -0.8, 11.7, 0, WHITE).tri([-1.7, 12.1, 9], [-1.7, 15.6, 0], [-1.7, 12.1, -9], 0xf0dcae).box(2, 0.4, 24.4, -0.8, 0, 0, 0xd8c8a8); arches(g, 8, -9.8, 2.8, 0.4, 1.6, 3.6, 0x2f6b57); arches(g, 8, -9.8, 2.8, 7.2, 1.4, 2.4, 0x2f6b57); return g; },
  metro() { return new Geo().box(5, 7, 12, 3, 0, 0, 0x8d97a4).box(6.4, 0.6, 13.4, 2.6, 3.9, 0, 0x2f5fb0).box(0.2, 1.5, 12, -0.6, 4.6, 0, 0x2f5fb0).box(0.1, 0.5, 8, -0.75, 4.6, 0, 0xffffff).box(0.2, 2.8, 7, 0.45, 1.4, 0, 0x23222e).box(0.24, 2.8, 0.2, 0.4, 1.4, 0, 0xc8ccd2).box(0.3, 5, 0.3, -0.6, 2.4, 7.6, 0x3a3850).box(0.2, 1.8, 1.8, -0.6, 5.4, 7.6, 0xe23a3a); },
  bridge() { // the great steel cantilever over the Hooghly
    const g = new Geo(), c = 0x5d6b80, bar = (a, b, w) => { const dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dy, dz); g.box(w, w, L, a[0], (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, c, 0, Math.atan2(-dy, dz)); }; g.box(24, 3, 620, 0, 9, 0, c);
    const top = (z) => { const a = Math.abs(Math.abs(z) - 230); return z > -230 && z < 230 ? 26 + 60 * Math.pow(1 - Math.min(1, a / 180), 1.5) : 12 + 74 * (1 - Math.min(1, a / 80)); }; for (const x of [11, -11]) for (let z = -310; z < 310; z += 31) { bar([x, top(z), z], [x, top(z + 31), z + 31], 3); bar([x, 10, z], [x, top(z), z], 2); bar([x, 10, z], [x, top(z + 31), z + 31], 1.5); } for (const z of [-230, 230]) g.box(26, 90, 6, 0, 41, z, c); return g;
  },
  rathas() { const g = new Geo(); [[0, 9, 7, 4], [10, 7, 6, 3], [19, 8, 6, 2], [28, 6, 5, 1]].forEach(([z, h, w, n]) => { g.box(w, h, w, 5, h / 2 - 2, z - 14, STONE); for (let k = 0; k < n; k++) { const s = w * (0.86 - k * 0.2); g.box(s, 1.3, s, 5, h - 1.4 + k * 1.2, z - 14, k & 1 ? 0xa88a6a : 0xc9ab86); } g.add(dome(w * 0.24), STONE, M4(5, h - 2 + n * 1.2, z - 14)); arches(g, 1, z - 14, 1, 0, 1.2, 1.8, DARK); }); return g.box(2.4, 1.8, 4.2, -3, 1.2, 0, 0xa88a6a).add(ico(1), 0xa88a6a, M4(-3, 2, 2.4)).box(0.5, 2, 0.5, -3, 0.9, 3.3, 0xa88a6a); },
  lighthouse() { return new Geo().add(ico(9, 1), 0xb89a7e, M4(4, 0, 0).scale(V(1.3, 0.9, 1.4))).add(cyl(2.2, 2.8, 17, 12), 0xc8b090, M4(4, 14, 0)).add(cyl(3, 3, 0.6, 12), STONE, M4(4, 22.6, 0)).add(cyl(1.5, 1.5, 2.6, 10), 0xffe9a8, M4(4, 24, 0)).add(cone(2.1, 1.8, 12), 0xc8452f, M4(4, 26.2, 0)); },
  teafactory() { const g = new Geo().box(14, 14, 44, 8, 2, 0, 0xf2ead6).box(14.4, 1, 44.4, 8, 0.4, 0, 0x2f7a5c); g.quad([0, 9, 23], [8, 13, 23], [8, 13, -23], [0, 9, -23], 0xc9d2d4).quad([8, 13, 23], [16, 9, 23], [16, 9, -23], [8, 13, -23], 0xaeb8bc).tri([0, 9, 22], [16, 9, 22], [8, 13, 22], 0xf2ead6).tri([16, 9, -22], [0, 9, -22], [8, 13, -22], 0xf2ead6); for (let f = 0; f < 3; f++) for (let k = 0; k < 12; k++) g.box(0.1, 1.3, 2.3, 0.97, 1.8 + f * 2.7, -19.2 + k * 3.5, 0x6f98a8); return g.add(cyl(0.9, 1.2, 20, 10), 0xb0523c, M4(18, 8, 16)); },
  ruinfort(c = [0xd9a45c, 0xc48c48], n = 6) { const g = new Geo(), from = (1 - n) * 10; for (let k = 0; k < n; k++) { const z = from + k * 20, h = 13 + ((k * 7) % 5); g.add(cyl(5, 6, h + 8, 10), c[k & 1], M4(6, h / 2 - 4, z)); if (k < n - 1) { const t = 8 + ((k * 5) % 4); g.box(3, t + 8, 16, 7, t / 2 - 4, z + 10, c[1 - (k & 1)]); for (let m = 0; m < 5; m++) if ((k + m) % 4) g.box(3.1, 1.3, 1.6, 7, t + 0.6, z + 3.6 + m * 3.2, c[k & 1]); } } const b = n > 3 ? 22 : 14; g.box(10, 22, 16, b, 5, 0, c[0]).box(11, 1, 17, b, 16, 0, c[1]); arches(g, 1, 0, 1, 0, 3.2, 4.4, DARK); return g; },
  gompa() { // white monastery blocks stacked up a cone of rock
    const g = new Geo().add(cone(46, 48, 9), 0xa98b6c, M4(40, 12, 0)); for (const [x, y, z, w, h, l] of [[14, 9, 0, 9, 9, 40], [19, 16, 2, 9, 9, 34], [24, 23, -2, 9, 9, 26], [30, 30, 0, 10, 10, 18], [21, 15, 24, 7, 7, 10], [20, 14, -23, 7, 7, 12]]) { g.box(w, h, l, x, y, z, 0xf8f4ea).box(w + 0.3, 0.8, l + 0.3, x, y + h / 2 - 0.3, z, 0x8a3428); for (let k = 0; k < l / 4 - 1; k++) g.box(0.1, 1.5, 1.1, x - w / 2 - 0.02, y + 0.6, z - l / 2 + 3 + k * 4, 0x2a2230); } return g.add(cone(0.5, 3, 6), GOLD, M4(30, 37, 0));
  },
  village() { const g = new Geo(); for (let k = 0; k < 9; k++) { const x = 6 + (k % 3) * 11, z = -26 + ((k * 23) % 52), y = (k % 3) * 1.2; g.box(7, 9, 8, x, y, z, 0xf6f1e4).box(7.4, 0.6, 8.4, x, y + 4.4, z, 0x7a4a34); for (const q of [-2, 1.4]) g.box(0.1, 1.2, 1, x - 3.54, y + 2.4, z + q, 0x3a2a30); for (let m = 0; m < 3; m++) g.box(5, 0.5, 0.7, x, y + 5, z - 2 + m * 2, 0xb89a5c); } return g; },
  resthouse() { const g = new Geo().box(10, 12, 22, 6, 2, 0, 0xe2c49a).box(11, 0.5, 23, 6, 8.1, 0, 0xc49a70); arches(g, 6, -8.6, 3.45, 0.2, 2, 2.4, 0x5a3a34); arches(g, 6, -8.6, 3.45, 4.8, 1.4, 1.5, 0x5a3a34); for (const z of [10, -10]) g.add(cyl(1, 1.1, 2.4, 8), 0xe2c49a, M4(2, 9.4, z)).add(dome(1.3), 0xc49a70, M4(2, 10.6, z)); return g; },
  summitcafe() { return new Geo().box(6, 6, 12, 4, 0, 0, 0xd8d2c4).box(6.6, 0.5, 12.6, 4, 3.2, 0, 0x2f6fc0).box(0.1, 1.2, 6, 0.96, 1.7, -2, 0x3a5060).box(0.1, 2, 1.2, 0.96, 1, 4, 0x7a2f3a).box(0.2, 1.1, 8, 0.6, 4, 0, 0xf5c22e).add(cyl(0.12, 0.12, 2, 6), 0x3a3850, M4(5, 4, 4)); },
};
Object.assign(SHAPES, {
  stadium() { // a round cricket ground: tiered stands, a pale roof held by ribs, tall floodlights
    const g = new Geo(), N = 22, r = 60; for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2, x = 66 - Math.cos(a) * r, z = Math.sin(a) * r, ry = a, seat = [0x2f6fc0, 0x3f86cc, 0xf08a3c][k % 3]; g.box(3, 34, 17.6, x, 11, z, 0xe6e0d4, ry).box(0.3, 3, 14, x - Math.cos(a) * 1.7, 9, z + Math.sin(a) * 1.7, 0x3a4a6a, ry).box(0.3, 3, 14, x - Math.cos(a) * 1.7, 17, z + Math.sin(a) * 1.7, 0x3a4a6a, ry).box(16, 1, 17, x + Math.cos(a) * 8, 20, z - Math.sin(a) * 8, seat, ry, 0, -0.42).box(19, 0.7, 17.8, x + Math.cos(a) * 5, 31, z - Math.sin(a) * 5, 0xf8f6ee, ry, 0, 0.12).box(0.9, 40, 0.9, x - Math.cos(a) * 2.2, 14, z + Math.sin(a) * 2.2, 0xc8ccd4, ry); }
    for (const [x, z] of [[14, 42], [14, -42], [118, 42], [118, -42]]) { g.add(cyl(0.9, 1.6, 62, 6), 0xd8dce2, M4(x, 28, z)); for (let k = 0; k < 4; k++) g.box(1, 1.7, 11, x, 53 + k * 2.4, z, k & 1 ? 0xfff6cc : 0xffe9a0); } return g;
  },
  palace() { // the president's house on its hill: long wings of columns under a dark dome
    const g = new Geo().box(40, 26, 190, 24, 2, 0, 0xe2b888).box(41, 2, 191, 24, 15.4, 0, 0xc98f5e).box(40, 6, 191, 24, -4, 0, 0xb86a4c); for (let k = 0; k < 38; k++) if (Math.abs(k - 18.5) > 6) g.box(1, 9, 1.4, 3, 8, -92 + k * 5, 0x8a5a44); for (let k = 0; k < 12; k++) g.add(cyl(1.2, 1.4, 15, 8), 0xf0d2a8, M4(0, 7.5, -27.5 + k * 5)); g.box(6, 3, 64, 1, 16, 0, 0xe2b888); return g.add(cyl(15, 16, 13, 16), 0xe2b888, M4(24, 21, 0)).add(cyl(15.6, 15.6, 1.4, 16), 0xc98f5e, M4(24, 27.6, 0)).add(new THREE.SphereGeometry(14, 16, 8, 0, 6.3, 0, Math.PI / 2), 0x6a6f78, M4(24, 28, 0).scale(V(1, 1.05, 1))).add(cyl(0.2, 0.3, 12, 5), 0x8a7a70, M4(24, 48, 0)).box(0.1, 2, 4, 24, 52.6, 2, 0xf08a24);
  },
  butterball() { return new Geo().add(ico(12, 1), 0xc2a080, M4(9, -5.4, 0).scale(V(1.2, 0.7, 2))).add(ico(4.6, 2), 0xb08c6c, M4(6, 7, 3).scale(V(1, 0.98, 1))).box(3, 5, 6, 8.6, 8, 3, 0xa8845f, 0, 0, 0.5); },
  sleeper() { // the huge sleeping giant of the hill's garden, on his side of the road
    const g = new Geo(), skin = 0x6f8fae, cloth = 0xe8a03c, gold = GOLD, blob = (x, y, z, a, b, c, col) => g.add(ico(1, 2), col, M4(x, y, z).scale(V(a, b, c))); g.box(15, 5, 46, 7, -1.6, 0, 0xb87a5a); blob(7, 4.6, 6, 4.8, 3.6, 6.6, skin); blob(7, 4.8, -2.6, 4.6, 3.8, 5, cloth); blob(4.8, 3.4, -11, 2, 2, 7.6, cloth); blob(9.2, 3.4, -11, 2, 2, 7.6, cloth); for (const x of [4.8, 9.2]) blob(x, 3.8, -19, 1.2, 2.2, 1.1, skin); blob(7, 5, 15.4, 2.7, 2.6, 3, skin); g.add(cyl(2.4, 2.9, 2, 10), gold, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(7, 5, 18.6)).add(cone(1.5, 3, 8), gold, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(7, 5, 21)); blob(5.2, 7.2, 14.8, 0.5, 0.25, 1, 0x2a2230); blob(8.8, 7.2, 14.8, 0.5, 0.25, 1, 0x2a2230); blob(7, 7.6, 13.6, 0.5, 0.6, 0.6, skin); g.box(4.6, 0.5, 0.9, 7, 7.1, 12.7, 0x2a2230); blob(2.4, 4, 5, 1.3, 1.3, 6, skin); blob(11.6, 4, 5, 1.3, 1.3, 6, skin); g.box(9.6, 0.6, 1.2, 7, 8, 0.6, gold); return g;
  },
  elephants() { const g = new Geo(), one = (x, z, s, c) => { const y = 0; g.add(ico(1.5 * s, 1), c, M4(x, y + 2.4 * s, z).scale(V(0.85, 0.95, 1.35))).add(ico(0.95 * s, 1), c, M4(x, y + 2.9 * s, z + 2.2 * s)).box(0.4 * s, 2.3 * s, 0.4 * s, x, y + 1.5 * s, z + 3 * s, c, 0, 0.18); for (const q of [0.62, -0.62]) { g.box(0.12 * s, 1.5 * s, 1.1 * s, x + q * 1.6 * s, y + 2.9 * s, z + 1.8 * s, 0x6a6470, 0, 0, q * 0.4).add(cone(0.1 * s, 0.9 * s, 5), 0xf6f0de, new THREE.Matrix4().makeRotationX(1.9).setPosition(x + q * 0.6 * s, y + 2 * s, z + 3.1 * s)); for (const l of [0.95, -0.95]) g.box(0.62 * s, 3.2 * s, 0.62 * s, x + q * s, y + 0.6 * s, z + l * s, c); } }; one(4, 0, 1.25, 0x7a7480); one(9, -7, 1.1, 0x86808c); one(5, 6, 0.6, 0x86808c); return g; },
  bottles() { // the little roadside shrine where drivers leave water
    const g = new Geo().box(2.6, 2.6, 2.6, 2, 0.9, 0, 0xf6f1e4).box(3, 0.3, 3, 2, 2.3, 0, 0xd8452f).add(cone(1.3, 1.4, 4), 0xf5b81f, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(2, 3.1, 0)).box(0.1, 1.2, 0.9, 0.66, 1, 0, DARK), r = [0x9fd0dc, 0xc8e4ea, 0x7fb8cc]; for (let k = 0; k < 90; k++) { const a = k * 2.4, d = 1.7 + Math.sqrt(k) * 0.36; g.add(cyl(0.14, 0.16, 0.7, 5), r[k % 3], M4(1.2 - Math.abs(Math.cos(a)) * d, 0.25, Math.sin(a) * d * 1.3)); } return flag(flag(g, 3, 0, 2.2, 5, 0xe2502f), 3, 0, -2.2, 5, 0xf5c22e); },
  fall() { const g = new Geo(); for (let k = 0; k < 7; k++) g.add(ico(5 + (k % 3), 1), k & 1 ? 0x5f6a5c : 0x6f7a68, M4(9 + (k % 2) * 2, 3 + ((k * 5) % 4) * 6, -15 + k * 5)); for (let k = 0; k < 6; k++) { const h = 26 - (k % 3); g.box(0.6, h, 1.2, 3.6 - (k & 1) * 0.4, h / 2 - 1, -3 + k * 1.2, k % 3 ? 0xffffff : 0xd6eaec, 0, 0, -0.1); } for (let k = 0; k < 7; k++) g.add(ico(1.5), 0xf6fcfc, M4(1.2, 0.2, -4.5 + k * 1.5).scale(V(1, 0.5, 1))); return g; },
  pagoda() { const g = new Geo().box(9, 6, 9, 6, -1.5, 0, 0x9a968c), hip = (r, h, y, c) => g.add(cone(r, h, 4).rotateY(Math.PI / 4), c, M4(6, y, 0)); for (let k = 0; k < 5; k++) { const w = 5.4 - k * 0.6, y = 1.5 + k * 3.6; g.box(w, 2.6, w, 6, y + 1.3, 0, 0xc8452f).box(w + 0.1, 1.2, w * 0.5, 6, y + 1.3, 0, 0xf1e6cc).box(w * 0.5, 1.2, w + 0.1, 6, y + 1.3, 0, 0xf1e6cc).box(w + 3, 0.35, w + 3, 6, y + 2.7, 0, 0x3c4258); hip((w + 3) * 0.7, 1.8, y + 3.7, 0x4a5068); } return g.add(cyl(0.15, 0.3, 6, 6), GOLD, M4(6, 22, 0)); },
  lookout() { const g = new Geo().box(7, 8, 12, 4, -3.6, 0, 0x8a6a52).box(7.4, 0.3, 12.4, 4, 0.5, 0, 0xb08a64); for (const x of [1.5, 6.5]) for (const z of [-4, 4]) g.box(0.35, 3.6, 0.35, x, 2.4, z, 0x6a4a3c); g.box(0.12, 0.12, 12, 0.5, 1.6, 0, 0x6a4a3c); for (let k = -5; k <= 5; k += 2) g.box(0.12, 1, 0.12, 0.5, 1.1, k, 0x6a4a3c); return g.add(cone(6.6, 2.6, 4).rotateY(Math.PI / 4), 0x4a5068, M4(4, 5.4, 0).scale(V(0.8, 1, 1.2))); },
  inn() { const g = new Geo().box(10, 14, 18, 7, 1, 0, 0xeee4cc).box(10.2, 0.4, 18.2, 7, 4, 0, 0x6a4a3c).box(12, 0.4, 20, 7, 4.4, 0, 0x4a5068); for (let k = 0; k < 5; k++) for (const y of [2, 6]) g.box(0.12, 1.6, 2.4, 1.96, y, -7 + k * 3.5, 0xf2c46a); g.add(cone(9, 4, 4).rotateY(Math.PI / 4), 0x3c4258, M4(7, 10, 0).scale(V(1, 1, 1.7))); for (const [x, y, z, r] of [[9, 13, 6, 1.8], [9.6, 15.6, 6.6, 2.3], [10.6, 18.8, 7.4, 2.8]]) g.add(ico(r, 1), 0xf6f6f2, M4(x, y, z)); return g.box(1.4, 4, 1.4, 9, 10, 6, 0x8a8680); },
});
// Flat things that follow the ground instead: a beach with stalls, or a lake.
const beach = (w, m, s) => {
  const g = new Geo(), T = w.track, sea = -T.route.base + 1, inner = 7.35;
  const spot = (q, o) => w.at(q, s * (T.w + o), 0);
  const ground = (q, o) => { const [x, , z] = spot(q, o); return T.ground(x, z).h; };
  const waterline = (q) => { for (let o = inner; o < 28; o += 0.2) if (ground(q, o) <= sea + 0.05) return o; return 16; };
  // Sand sits on the shore slope and runs into the sea, so the beach cannot hang above the water.
  const sandY = (q, o) => Math.max(ground(q, o) + 0.06, sea - 0.22);
  const put = (q, o) => { const [x, , z] = spot(q, o); return [x, sandY(q, o), z]; };
  for (let i = m - 60; i < m + 60; i += 2) {
    const fade = Math.max(0, 1 - Math.pow((i + 1 - m) / 60, 2)); if (fade < 0.04) continue;
    const e0 = waterline(i) + 1.15, e1 = waterline(i + 2) + 1.15, steps = 8;
    for (let k = 0; k < steps; k++) {
      const o0 = inner + (e0 - inner) * (k / steps), o1 = inner + (e0 - inner) * ((k + 1) / steps), p0 = inner + (e1 - inner) * (k / steps), p1 = inner + (e1 - inner) * ((k + 1) / steps);
      const wet = k >= steps - 2, col = wet ? 0xd4b483 : 0xf0cf94, face = [put(i, o0), put(i + 2, p0), put(i + 2, p1), put(i, o1)];
      g.quad(...(s > 0 ? face : face.reverse()), col);
    }
    const lip = (q, o, y) => { const [x, , z] = spot(q, o); return [x, y, z]; };
    const skirt = [lip(i, e0, sandY(i, e0)), lip(i + 2, e1, sandY(i + 2, e1)), lip(i + 2, e1 + 1.1, sea - 0.5), lip(i, e0 + 1.1, sea - 0.5)];
    g.quad(...(s > 0 ? skirt : skirt.reverse()), 0xb89262);
  }
  const c = [0xe2502f, 0xf5c22e, 0x2f8f5a, 0x2f6fc0];
  for (let k = 0; k < 15; k++) {
    const q = m - 42 + k * 6, line = waterline(q), o = Math.min(line - 2.6, 9.1 + ((k * 7) % 4) * 0.7), [x, , z] = spot(q, o), y = sandY(q, o);
    if (y < sea + 1.1) continue;
    g.add(cyl(0.06, 0.06, 2.4, 5), 0x6a5a50, M4(x, y + 1.2, z)).add(cone(1.7, 0.8, 8), c[k % 4], M4(x, y + 2.5, z)).box(1.4, 0.8, 0.9, x + 1.5, y + 0.4, z, c[(k + 1) % 4]);
  }
  return g;
};
const lake = (w, m, s, off) => { const [x, , z] = w.at(m, s * off), g = new Geo(); let y = 1e9; for (let k = 0; k < 24; k++) for (const r of [0.4, 0.7, 1]) y = Math.min(y, w.height(x + Math.cos(k * 0.262) * 60 * r, z + Math.sin(k * 0.262) * 38 * r)); const L = y + 5; return g.add(new THREE.CylinderGeometry(1, 1.12, 9, 24), 0xeaf2f6, M4(x, L - 4.6, z).scale(V(60, 1, 38))).add(new THREE.CylinderGeometry(1, 1, 0.3, 24), 0x3f86a8, M4(x, L, z).scale(V(54, 1, 33))); };

// kind, share of the way along, side (1 left, -1 right), metres from the road's edge, name shown when passing, and options.
export const PLACES = {
  mumbai: [['stadium', 0.075, -1, 20, 'Wankhede Stadium'], ['church', 0.07, -1, 9, null, { args: [WHITE, 0xb4472f] }], ['mandir', 0.31, -1, 12, null], ['statue', 0.49, 1, 6, 'Lokmanya Tilak'], ['beach', 0.55, 1, 0, 'Girgaum Chowpatty'], ['mandir', 0.63, -1, 12, 'Babulnath Temple'], ['mandir', 0.965, -1, 9, 'Walkeshwar Jain Temple', { args: [WHITE, 0xe8dcc0] }]],
  delhi: [['palace', 0.9, -1, 0, 'Rashtrapati Bhavan ahead', { far: true, ahead: 250, scale: 0.95, face: true }], ['gurdwara', 0.03, 1, 34, 'Gurdwara Bangla Sahib', { scale: 1.3 }], ['statue', 0.12, 1, 22, 'Patel Chowk'], ['sundials', 0.2, 1, 26, 'Jantar Mantar', { scale: 1.5 }], [null, 0.6, 1, 0, 'India Gate'], ['canopy', 0.74, 1, 40, null, { scale: 1.3 }]],
  kolkata: [['metro', 0.21, 1, 2.2, 'Shobhabazar Sutanuti'], ['rajbari', 0.29, 1, 3.6, 'Shobhabazar Rajbari'], ['redtemple', 0.215, -1, 1.6, 'Lal Mandir'], ['bridge', 0.86, 1, 0, 'Howrah Bridge ahead', { far: true, ahead: 520, scale: 0.75, shift: 215 }]],
  ecr: [['rathas', 0.035, -1, 30, 'Pancha Rathas, Mahabalipuram'], ['butterball', 0.075, -1, 30, 'Krishna\'s Butter Ball'], ['lighthouse', 0.12, -1, 110, 'Mahabalipuram Lighthouse', { far: true }], ['gopuram', 0.23, -1, 34, 'Mukundanayanar Temple', { scale: 2.2 }]],
  munnar: [['elephants', 0.75, 1, 20, null, { scale: 1.3 }], ['teafactory', 0.19, 1, 40, 'Lockhart Tea Museum']],
  khardung: [['summitcafe', 0.975, 1, 27, 'Khardung La, top of the pass']],
  sela: [['lake', 0.33, -1, 72, 'Sela Lake']],
  sohra: [['church', 0.545, -1, 22, 'Sohra church']],
  sam: [['ruinfort', 0.87, -1, 40, 'Khabha Fort']],
  nandi: [['resthouse', 0.955, -1, 14, 'Tipu\'s Rest House', { args: [] }]],
  penukonda: [['sleeper', 0.1, 1, 24, 'Kumbhakarna Garden'], ['ruinfort', 0.84, 1, 16, 'Penukonda Fort', { args: [0xa88868, 0x927456], arg2: 2 }]],
  spiti: [['village', 0.1, 1, 16, 'Kibber'], ['gompa', 0.21, 1, 150, 'Key Monastery', { far: true }]],
  gata: [['bottles', 0.29, 1, 13, 'Gata Loops water shrine']],
  kolli: [['fall', 0.75, 1, 22, 'Agaya Gangai falls']],
  valparai: [['elephants', 0.26, 1, 18, 'Wild elephants', { scale: 1.3 }], ['teafactory', 0.45, -1, 32, null]],
};
for (const l of Object.values(PLACES)) l.sort((a, b) => a[1] - b[1]);
// Roads from the database bring their own, in `sights`, in the same form.
export const SIGHTS = [...Object.keys(SHAPES), 'gopuram', 'lake'];
const sightsOf = (st) => st.sights.filter((p) => !p[0] || SIGHTS.includes(p[0])), listOf = (st) => (Array.isArray(st.sights) ? sightsOf(st) : PLACES[st.id] || []);
export const passing = (st) => listOf(st).filter((p) => p[4]);
const WIDE = { metro: 16, redtemple: 13, rajbari: 33, church: 13, mandir: 17, stadium: 200 }; // metres of street front
// True where a house front would stand in the way of a place that belongs on the street itself.
export const taken = (stage, T, i, s, room) => listOf(stage).some(([kind, f, side, off]) => kind && side === s && (off < 14 || kind === 'stadium') && Math.abs(i - f * T.n) * 2 < ((WIDE[kind] || 0) + room) / 2);
export function landmarks(w) {
  const T = w.track, st = w.stage; for (const [kind, f, s, off, , o = {}] of listOf(st)) {
    if (!kind) continue; const m = Math.min(T.n - 1, Math.round(f * T.n)); let geo; if (kind === 'beach') geo = beach(w, m, s).build(); else if (kind === 'lake') geo = lake(w, m, s, T.w + off).build();
    const mesh = new THREE.Mesh(geo || (kind === 'gopuram' ? w.gopuram() : SHAPES[kind](o.args || undefined, o.arg2).build()), w.mat); mesh.receiveShadow = true; mesh.castShadow = !o.far;
    if (!geo) { const [x, , z] = w.at(m, s * (T.w + off)), q = T.nearest(x, z), a = T.a[m]; mesh.position.set(x, q.d < T.w + 90 ? w.landY(x, z, q) : w.height(x, z), z); mesh.rotation.y = a + (s > 0 ? 0 : Math.PI) + (o.turn || 0) + (kind === 'gopuram' ? -Math.PI / 2 : 0); mesh.scale.setScalar(o.scale || 1); }
    if (o.ahead) { const p = T.pose(T.finish), x = p.x + Math.sin(p.a) * o.ahead, z = p.z + Math.cos(p.a) * o.ahead; const r = p.a + (o.face ? -Math.PI / 2 : Math.PI / 2 + 0.2), d = (o.shift || 0) * (o.scale || 1); mesh.position.set(x + Math.sin(r) * d, p.y - 4, z + Math.cos(r) * d); mesh.rotation.y = r; } // seen down the last street
    w.scene.add(mesh); mesh.geometry.computeBoundingSphere(); mesh.updateMatrixWorld(); const c = mesh.geometry.boundingSphere.center.clone().applyMatrix4(mesh.matrixWorld); w.cull.push([mesh, c, (o.far ? 2600 : 620) + mesh.geometry.boundingSphere.radius]);
  }
}
