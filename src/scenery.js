// Scenery for the newer roads: city streets, rocky hills and the jeep trail. w is the World being built. Shapes are few, simple and
// drawn many times over, so a city costs a phone no more than a forest.
import * as THREE from 'three';
import { Exact as Math } from './exact.js';
import { Geo } from './ink.js';
import { rng } from './noise.js';
import { M4, V, cone, cyl, ico, dome } from './world.js';
import { taken } from './landmarks.js';
import { woodland } from './woodland.js';
import { seaside } from './seaside.js';

// A house front. Its face is at x = 0 looking towards -x, so x grows away from the street; L is its length along the street.
function kolkataHouse(k) {
  const g = new Geo(), L = 8, wall = [0xe6b860, 0xd9958a, 0x9dbcc0, 0xf0e2c2, 0xbf6a50][k], floors = [2, 3, 3, 2, 4][k], H = floors * 3.3 + 0.4, green = 0x2f6b57;
  g.box(7, H, L, 3.5, H / 2 - 0.3, 0, wall).box(7.5, 0.35, L + 0.2, 3.5, H - 0.2, 0, 0xf6eed8).box(7.1, 0.3, L + 0.04, 3.5, 3.2, 0, 0xf6eed8);
  for (const z of [-2, 2]) g.box(0.14, 2.3, 2.7, 0, 1.2, z, [0xe2502f, 0x2b8c96, 0xf5c22e, 0x2f6fc0, 0xd84f8c][(k + (z > 0 ? 2 : 0)) % 5]).box(1, 0.08, 3.1, -0.4, 2.65, z, [0xf6f2e6, 0xf5c22e, 0xe2502f][(k + (z > 0 ? 1 : 0)) % 3], 0, 0, 0.22);
  for (let f = 1; f < floors; f++) { const y = f * 3.3; for (const z of [-2.5, 0, 2.5]) g.box(0.16, 1.7, 1.1, 0, y + 1.3, z, green).box(0.2, 0.12, 1.4, 0, y + 2.3, z, 0xf6eed8); if ((f + k) & 1) g.box(0.9, 0.14, 6.6, -0.4, y + 0.1, 0, 0xf6eed8).box(0.07, 0.75, 6.6, -0.8, y + 0.55, 0, green); }
  if (k !== 3) g.add(cyl(0.7, 0.7, 1.2, 8), 0x23222e, M4(4, H + 0.5, 1.6)); return g.build();
}
function mumbaiHouse(k) {
  const g = new Geo(), L = 15, wall = [0xf3e2c4, 0xf0c9a8, 0xd8dcd0, 0xf2d7c0][k], trim = [0xd97a5a, 0x3f7f92, 0xc9655a, 0x5a7f6a][k], floors = [5, 6, 5, 7][k], H = floors * 3.2 + 1;
  g.box(9, H, L - 3, 4.8, H / 2 - 0.4, 1, wall).add(cyl(3, 3, H + 1.4, 12), wall, M4(3.2, H / 2 + 0.3, -5)).add(cyl(3.2, 3.2, 0.4, 12), trim, M4(3.2, H + 1.1, -5)).box(9.4, 0.4, L - 2.6, 4.8, H - 0.3, 1, trim);
  for (let f = 0; f < floors; f++) { const y = 1.7 + f * 3.2, lit = (f * 3 + k) % 4; g.box(0.12, 1.3, L - 5, 0.28, y, 1.2, lit ? 0x2b3560 : 0xffd98a).add(cyl(3.06, 3.06, 1.2, 12), lit === 2 ? 0xffd98a : 0x2b3560, M4(3.2, y, -5)).box(1, 0.16, L - 4.4, -0.05, y - 0.85, 1.1, trim); } return g.build();
}
function delhiBlock() {
  const g = new Geo(), L = 34; g.box(12, 8, L, 6, 3.6, 0, 0xf6f1e2).box(13.4, 0.7, L + 1.4, 6, 7.9, 0, 0xfaf6ea).box(2.6, 0.5, L, -1.2, 0, 0, 0xd8a878).box(2.8, 0.5, L, -1.2, 7.4, 0, 0xfaf6ea);
  for (let k = 0; k < 12; k++) g.add(cyl(0.42, 0.48, 7, 8), 0xfaf6ea, M4(-2, 3.7, -15.4 + k * 2.8)); for (let k = 0; k < 8; k++) g.box(0.12, 2.8, 1.5, -0.03, 3.2, -14 + k * 4, 0x4a6a70); return g.build();
}
function taxi(body, roof) { const g = new Geo().box(1.6, 0.6, 4, 0, 0.62, 0, body).box(1.45, 0.55, 2, 0, 1.15, -0.15, 0x22304a).box(1.4, 0.14, 1.9, 0, 1.48, -0.15, roof).box(0.5, 0.16, 0.24, 0, 1.63, 0, 0xf6f2e6).box(1.4, 0.14, 0.06, 0, 0.66, 2.02, 0xfff2b8); for (const s of [1, -1]) for (const z of [1.25, -1.25]) g.add(cyl(0.32, 0.32, 0.24, 10), 0x1c1a2b, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.74, 0.32, z)); return g.build(); }
const lamp = (glow) => new Geo().add(cyl(0.06, 0.1, 6.4, 5), 0x3a3850, M4(0, 3, 0)).box(1.7, 0.08, 0.08, -0.8, 6.15, 0, 0x3a3850).add(ico(0.26, 1), glow, M4(-1.6, 6, 0)).build();

// Puts house fronts along the street wherever they fit without standing on another part of the road.
function terrace(w, models, L, gap, allowed) {
  const T = w.track, step = L / 2, lists = models.map(() => []), R = w.R, rim = T.w + gap; for (const s of [1, -1]) for (let i = 26; i < T.n - 50; i += step + 0.1) {
    const m = Math.min(T.n - 1, Math.round(i)), k = Math.floor(R() * models.length), a = T.a[m], [x, y, z] = w.at(m, s * rim), dx = Math.cos(a) * s, dz = -Math.sin(a) * s, sx = Math.sin(a), sz = Math.cos(a); if ((allowed && !allowed(m, s)) || taken(w.stage, T, m, s, L)) continue;
    let clear = true; for (const [o, l] of [[0, -L / 2], [0, L / 2], [0, 0], [7, -L / 2], [7, L / 2]]) if (T.nearest(x + dx * o + sx * l, z + dz * o + sz * l).d < rim - 0.4) clear = false; if (!clear) continue;
    lists[k].push({ x, y: y - 0.1, z, r: a + (s > 0 ? 0 : Math.PI), s: 1 });
  } lists.forEach((l, k) => l.length && w.scatter(models[k], l, true, 330));
}
// A long low wall along both edges of the street, which is also what the car touches.
function kerb(w, height, thick, col, top) {
  const T = w.track; for (let q = 0; q < T.n - 1; q += 60) { const g = new Geo(), e = Math.min(T.n - 1, q + 60); for (let i = q; i < e; i += 2) { const j = Math.min(e, i + 2); for (const s of [1, -1]) { const h = height, a = T.w + 0.98, P = (n, o, y) => w.at(n, s * (a + o), y), f = (p, c) => (s > 0 ? g.quad(p[0], p[1], p[2], p[3], c) : g.quad(p[3], p[2], p[1], p[0], c)); f([P(i, 0, -0.3), P(j, 0, -0.3), P(j, 0, h), P(i, 0, h)], (i >> 1) & 1 ? col : top); f([P(i, 0, h), P(j, 0, h), P(j, thick, h), P(i, thick, h)], top); } } const m = new THREE.Mesh(g.build(), w.mat); m.receiveShadow = true; w.scene.add(m); }
}
function lamps(w, glow, every, off) { const T = w.track, l = []; for (let i = 16, k = 0; i < T.n - 20; i += every, k++) { const s = k & 1 ? 1 : -1, [x, y, z] = w.at(i, s * (T.w + off)); if (T.nearest(x, z).d < T.w + off - 0.4) continue; l.push({ x, y, z, r: T.a[i] + (s > 0 ? 0 : Math.PI), s: 1 }); } w.scatter(lamp(glow), l, false, 380); }

function streets(w) {
  const T = w.track, st = w.stage, R = w.R; w.board(); w.board();
  const neem = new Geo().add(cyl(0.17, 0.32, 4.6, 5), 0x6b4a42, M4(0, 2.2, 0)).add(ico(2), 0x4f8a42, M4(0, 4.6, 0).scale(V(1.2, 0.8, 1.2))).add(ico(1.3), 0x6aa24c, M4(0.9, 5.4, 0.3)).build();
  if (st.city === 'kolkata') {
    kerb(w, 0.4, 0.45, 0x2a2838, 0xf0e2c2); terrace(w, [0, 1, 2, 3, 4].map(kolkataHouse), 8, 1.42);
    w.scatter(kolkataHouse(4), w.spots(150, 15, 90, (x, z, q) => q.d > T.w + 15), false, 300); w.scatter(neem, w.spots(60, 12, 60, (x, z, q) => q.d > T.w + 11), true, 300);
    lamps(w, 0xfff0b0, 34, 1.3); w.flagLines([0.06, 0.13, 0.2, 0.3, 0.42, 0.55, 0.68, 0.8, 0.93]);
  } else if (st.city === 'mumbai') {
    const level = -T.route.base + 1, sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: st.colors.sea })), mid = T.pose(T.length / 2); sea.position.set(mid.x, level, mid.z); w.scene.add(sea);
    const open = (i, s) => s === st.shore[0] && i < st.shore[1];
    kerb(w, 0.55, 0.6, 0x2a2838, 0xf6f0e0); terrace(w, [0, 1, 2, 3].map(mumbaiHouse), 15.5, 5, (i, s) => !open(i, s));
    const palm = new Geo().add(cyl(0.13, 0.2, 7.5, 5), 0x8a6a58, M4(0, 3.65, 0)).add(ico(0.34), 0x3a7a54, M4(0, 7.2, 0)); for (let k = 0; k < 8; k++) palm.box(0.45, 0.06, 2.6, Math.sin(k * 0.785) * 1.1, 6.7, Math.cos(k * 0.785) * 1.1, k & 1 ? 0x4f8f58 : 0x3a7a54, k * 0.785, 0.42); const pl = []; for (let i = 20; i < T.n - 20; i += 9) for (const s of [1, -1]) { const [x, , z] = w.at(i, s * (T.w + 3.4)), q = T.nearest(x, z); if (q.d > T.w + 3) pl.push({ x, z, y: q.h - 0.1, r: R() * 6, s: 0.8 + R() * 0.35 }); } w.scatter(palm.build(), pl, true, 420);
    const rock = new Geo(); for (const [a, b, c] of [[0, 0, 0], [1.1, 0.3, 0.9], [-0.9, 0.1, 1.3]]) rock.box(0.6, 0.6, 2.4, a, b, c, 0x8f8a94, a + 0.6, 0.5).box(2.2, 0.55, 0.55, a, b + 0.2, c, 0xa39ea6, a, 0, 0.5); const rl = []; for (let i = 10; i < T.n - 10; i += 2) for (const s of [1, -1]) if (open(i, s)) { const [x, , z] = w.at(i, s * (T.w + 11 + R() * 3)), q = T.nearest(x, z); if (q.d > T.w + 9) rl.push({ x, z, y: Math.max(level - 0.2, w.landY(x, z, q)), r: R() * 6, s: 0.8 + R() * 0.5 }); } w.scatter(rock.build(), rl, false, 300);
    lamps(w, 0xffe6a0, 15, 1.9);
    // Towers across the bay
    const c = new Geo(); for (let k = 0; k < 60; k++) { const q = T.pose(R() * T.length), a = R() * 6.283, d = 420 + R() * 700, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d, y = w.height(x, z); if (y < level + 2 || T.nearest(x, z).d < 260) continue; const h = 40 + R() * 90, b = 14 + R() * 12; c.box(b, h, b * 0.8, x, y + h / 2 - 4, z, [0x8a7aa8, 0x9c86ac, 0x776a9c][k % 3], a); for (let f = 1; f < 6; f++) c.box(b * 1.02, 1.2, b * 0.82, x, y + (h * f) / 6, z, 0xffcf8a, a); } if (c.p.length) w.scene.add(new THREE.Mesh(c.build(), w.mat));
  } else {
    const row = []; for (let i = 14; i < T.n - 14; i += 6) for (const s of [1, -1]) { const [x, , z] = w.at(i, s * (T.w + 6.5)), q = T.nearest(x, z); if (q.d > T.w + 6) row.push({ x, z, y: w.landY(x, z, q) - 0.1, r: R() * 6, s: 1 + R() * 0.35 }); } w.scatter(neem, w.block(row, 0.4), true, 420); w.scatter(neem, w.block(w.spots(260, 15, 100), 0.4), true, 380);
    const hedge = new Geo().box(0.9, 0.9, 3.4, 0, 0.4, 0, 0x4a7f3f).box(0.5, 0.2, 3.2, 0, 0.9, 0, 0xe0708a).build(), hl = []; for (let i = 14; i < T.n - 14; i += 4) for (const s of [1, -1]) { const [x, , z] = w.at(i, s * (T.w + 9.5)), q = T.nearest(x, z); if (q.d > T.w + 9) hl.push({ x, z, y: w.landY(x, z, q), r: T.a[i], s: 1 }); } w.scatter(hedge, hl, false, 220);
    const bl = []; for (let i = 40; i < T.n - 40; i += 32) for (const s of [1, -1]) { const [x, , z] = w.at(i, s * (T.w + 24)), q = T.nearest(x, z); if (q.d < T.w + 23 || (i / 32) & 1) continue; bl.push({ x, z, y: w.landY(x, z, q) - 0.1, r: T.a[i] + (s > 0 ? 0 : Math.PI), s: 1 }); for (let l = -14; l <= 14; l += 7) w.solid(x + Math.sin(T.a[i]) * l, z + Math.cos(T.a[i]) * l, 2.6); } w.scatter(delhiBlock(), bl, true, 520);
    // A sandstone arch in the middle of the hexagon
    if (st.arch) { const [x, z] = st.arch, g = new Geo(); for (const s of [1, -1]) g.box(9, 30, 11, s * 9, 14, 0, 0xe0b27c).box(10, 2, 12, s * 9, 1, 0, 0xc98f5e); g.box(28, 10, 11.5, 0, 33, 0, 0xe0b27c).box(30, 1.6, 13, 0, 28.6, 0, 0xc98f5e).box(30, 1.6, 13, 0, 38, 0, 0xc98f5e).box(20, 3, 9, 0, 40, 0, 0xe8bf8a).add(dome(3), 0xc98f5e, M4(0, 41.4, 0)); const m = new THREE.Mesh(g.build(), w.mat), q = T.nearest(x, z); m.position.set(x, w.height(x, z) - 0.5, z); m.scale.setScalar(1.7); m.rotation.y = T.a[q.i] + Math.PI / 2; /* larger than life, to stand above the trees */ m.castShadow = true; w.scene.add(m); }
    lamps(w, 0xfff4cc, 18, 2.2); w.beside(taxi(0x23222e, 0xf5c22e), [[0.08, 1], [0.21, -1], [0.44, 1], [0.7, -1], [0.88, 1]], 2.8, 1.5); w.beside(w.rickshaw(0x2f8f5a), [[0.15, -1], [0.35, 1], [0.6, -1], [0.8, 1]], 2.6, 1); w.beside(w.bus(0x2f9a5a, 0xf6f2e6), [[0.29, 1], [0.93, -1]], 3.2, 1.8);
  }
}

// Heaps of round granite, thorn scrub and an old fort. Greener where the stage says so.
function boulders(w) {
  const T = w.track, st = w.stage, heap = new Geo(); for (const [x, y, z, r, c] of [[0, 0.5, 0, 1.2, 0xc2a184], [1.4, 0.3, 0.5, 0.85, 0xb09074], [-1, 0.2, 0.9, 0.8, 0xa88a72], [0.3, 1.6, 0.2, 0.75, 0xd0b294]]) heap.add(ico(r, 1), c, M4(x, y, z).scale(V(1.15, 0.9, 1)));
  w.scatter(heap.build(), w.block(w.spots(st.green ? 240 : 420, 4, 90), 1.4), true, 460); const giant = new Geo().add(ico(5, 1), 0xb99a7e, M4(0, 1.5, 0).scale(V(1.3, 0.9, 1))).add(ico(3.2, 1), 0xcbad90, M4(2, 6, 0.6).scale(V(1.1, 0.95, 1))); w.scatter(giant.build(), w.block(w.spots(40, 16, 90), 6), true, 700);
  const tree = new Geo().add(cyl(0.14, 0.24, 2.4, 5), 0x6a4c40, M4(0, 1.1, 0)).add(ico(1.5), 0x5f8f45, M4(0, 3, 0).scale(V(1.2, 0.75, 1.2))).add(ico(0.9), 0x7fa850, M4(0.7, 3.6, 0.3)); w.scatter(tree.build(), w.block(w.spots(st.green ? 560 : 150, 4, 90), 0.35), true, 420);
  const scrub = new Geo(); for (let k = 0; k < 6; k++) scrub.add(cone(0.14, 0.9, 4), k & 1 ? 0x8f9a4c : 0xa89f58, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.65, k * 1.05, 0, 'YXZ')).setPosition(Math.sin(k * 1.05) * 0.28, 0.3, Math.cos(k * 1.05) * 0.28)); w.scatter(scrub.build(), w.spots(760, 2.2, 34), false, 180);
  // A stone gateway over the road, with a length of fort wall
  const f = 0.17, W = T.w + 2, g = new Geo(), stone = 0xb08c6a, light = 0xcaa680; for (const s of [W, -W]) { g.box(2.6, 7, 2.6, s, 3, 0, stone).box(2.9, 0.6, 2.9, s, 6.6, 0, light); for (let k = 0; k < 4; k++) g.box(0.6, 0.7, 0.6, s + (k & 1 ? 1 : -1), 7.2, k > 1 ? 1 : -1, light); g.box(9, 3.6, 1.2, s * 1.95, 1.4, 0, stone); for (let k = 0; k < 5; k++) g.box(0.9, 0.7, 1.3, s * 1.95 - 3.6 + k * 1.8, 3.5, 0, light); } g.box(W * 2, 1.5, 2.2, 0, 6, 0, stone).box(W * 2, 0.35, 2.6, 0, 6.9, 0, light);
  const m = new THREE.Mesh(g.build(), w.mat), p = T.pose(T.length * f), i = Math.round(T.n * f); m.position.set(p.x, p.y, p.z); m.rotation.y = p.a; m.castShadow = true; w.scene.add(m); for (const s of [W, -W]) { const [x, , z] = w.at(i, s); w.solid(x, z, 1.3); }
  w.beside(w.gopuram(), [[0.36, 1], [0.8, -1]], 8, 2.4, -Math.PI / 2); w.beside(w.bus(st.green ? 0xd8452f : 0x2f6fc0, 0xf6f2e6), [[0.09, 1]], 2.8, 1.8); w.beside(w.stall(0xe2702f), [[0.07, -1], [0.6, 1]], 4, 1.6, -Math.PI / 2); w.beside(w.rickshaw(0xf5c22e), [[0.26, -1], [0.92, 1]], 2.2, 1); w.board(); w.board();
}
// Wet grass hills with patches of dark forest, and jeeps pulled off the track.
function trail(w) {
  const tuft = new Geo(); for (let k = 0; k < 7; k++) tuft.add(cone(0.12, 0.9, 4), k & 1 ? 0x7fae48 : 0x9cc258, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.5, k * 0.9, 0, 'YXZ')).setPosition(Math.sin(k * 0.9) * 0.26, 0.3, Math.cos(k * 0.9) * 0.26)); w.scatter(tuft.build(), w.spots(1300, 1.4, 34), false, 170);
  const tree = new Geo().add(cyl(0.18, 0.3, 2.6, 5), 0x54423c, M4(0, 1.2, 0)).add(ico(1.7), 0x2f6b45, M4(0, 3.3, 0).scale(V(1.25, 0.8, 1.25))).add(ico(1.1), 0x44834c, M4(-0.8, 4, 0.3)), wood = rng(31), at = Array.from({ length: 9 }, () => wood()); w.scatter(tree.build(), w.block(w.spots(700, 5, 95, (x, z, q) => at.some((f) => Math.abs(q.i / w.track.n - f) < 0.035)), 0.4), true, 380);
  w.scatter(new Geo().add(ico(1), 0x7f8480, M4(0, 0.3, 0).scale(V(1.3, 0.85, 1))).add(ico(0.6), 0x979c94, M4(0.9, 0.1, 0.5)).build(), w.block(w.spots(170, 3.2, 60), 0.95), true, 380);
  const jeep = new Geo().box(1.6, 0.6, 3.6, 0, 0.85, 0, 0x5d7a43).box(1.5, 0.75, 1.9, 0, 1.5, -0.7, 0x3a3850).box(1.6, 0.12, 2.1, 0, 1.95, -0.7, 0xd8c8a0).box(1.3, 0.5, 0.06, 0, 1.4, 0.4, 0x22304a).box(1.2, 0.2, 0.06, 0, 0.95, 1.82, 0xfff2b8); for (const s of [1, -1]) for (const z of [1.15, -1.15]) jeep.add(cyl(0.4, 0.4, 0.28, 10), 0x1c1a2b, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.78, 0.4, z)); w.beside(jeep.build(), [[0.06, 1], [0.075, 1], [0.38, -1], [0.7, 1], [0.95, -1]], 2.6, 1.5);
  const post = new Geo().add(cyl(0.07, 0.09, 1.2, 5), 0x8a6f58, M4(0, 0.5, 0)).build(), l = []; for (let k = 0; k < 60; k++) l.push([0.1 + k * 0.004 + (k > 29 ? 0.4 : 0), k > 29 ? -1 : 1]); w.beside(post, l, 1.6, 0); w.board();
}
export const SCENERY = { streets, boulders, trail, woodland, seaside };
