// How the free-roam city looks: streets, buildings, trees, lamps and the gates. Where everything stands comes from city.js.
import * as THREE from 'three';
import { World, M4, V, cone, cyl, ico } from './world.js';
import { SHAPES } from './landmarks.js';
import { Geo } from './ink.js';
import { rng, noise } from './noise.js';
import { HALF, PAVE, HILL, YARD, SHORE } from './city.js';
import { streaks } from './rich.js';
import { CARDS, CAMS, poleOf } from './cityplay.js';
const LEVEL = ['', '#2f8f5a', '#e0a11c', '#e2702f', '#c8322a'], WALLS = [0xf2e6cc, 0xe8b48c, 0xd98a6a, 0x9fc4bc, 0xf0cf7e, 0xe6a3a0, 0xb9c9d8, 0xf6f0e0], ROOFS = [0xb4472f, 0x8a3b34, 0x3f6f86, 0x7a5a48], GLASS = 0x3a4a66, INK = 0x2a2838;
// A painted ring to stop in.
const hoop = (g, col) => { for (let k = 0; k < 28; k++) { const a = (k / 28) * 6.283, b = ((k + 1) / 28) * 6.283, p = (u, r) => [Math.sin(u) * r, 0.2, Math.cos(u) * r]; g.quad(p(a, 4.3), p(b, 4.3), p(b, 3.6), p(a, 3.6), col); } return g; };
// A painted board with a name, and a padlock when it is closed.
function board(name, col, st) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 128; const x = c.getContext('2d'), room = st === 'shut' ? 610 : 720, mid = st === 'shut' ? 430 : 384; x.fillStyle = col; x.fillRect(0, 0, 768, 128); x.fillStyle = x.strokeStyle = st === 'event' ? '#23204a' : '#f7f1df';
  if (st === 'shut') { x.fillRect(38, 58, 60, 46); x.lineWidth = 11; x.beginPath(); x.arc(68, 56, 20, Math.PI, 0); x.stroke(); } x.textAlign = 'center'; x.textBaseline = 'middle'; let z = 100; do { x.font = `900 ${z}px "Big Shoulders Display", sans-serif`; z -= 4; } while (x.measureText(name).width > room); x.fillText(name, mid, 70); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Four kinds of traffic, the front towards +z, in a few colours each. All original shapes.
// Wheels are separate round tyres with a bright rim, so they can roll and the front ones can steer. Bodies sit inside the track, so the wheel faces stay in view.
const WHEEL = {};
function wheelGeo(r) {
  return WHEEL[r] ||= (() => {
    const g = new Geo(), axle = new THREE.Matrix4().makeRotationZ(Math.PI / 2), rim = 0xf3efe4, tyre = 0x23222e, wall = 0x2a2838, well = 0x35334a, wide = Math.max(0.26, r * 0.72);
    g.add(new THREE.CylinderGeometry(r, r, wide, 22), tyre, axle);
    g.add(new THREE.CylinderGeometry(r * 0.94, r * 0.94, wide + 0.04, 22), wall, axle);
    g.add(new THREE.CylinderGeometry(r * 0.7, r * 0.7, wide + 0.06, 18), rim, axle);
    g.add(new THREE.CylinderGeometry(r * 0.6, r * 0.6, wide + 0.08, 16), well, axle);
    for (const s of [1, -1]) for (let k = 0; k < 5; k++) { const q = (k / 5) * Math.PI * 2; g.box(0.03, r * 0.52, r * 0.16, s * (wide * 0.52), Math.cos(q) * r * 0.3, Math.sin(q) * r * 0.3, rim, 0, q); }
    g.add(new THREE.CylinderGeometry(r * 0.2, r * 0.2, wide + 0.1, 10), rim, axle);
    return g.build();
  })();
}
function ride(body, spots, r, wb, mat) {
  const root = new THREE.Group(), mesh = new THREE.Mesh(body, mat), wg = wheelGeo(r);
  mesh.castShadow = true; root.add(mesh);
  const wheels = spots.map(([x, z, front]) => { const piv = new THREE.Group(), w = new THREE.Mesh(wg, mat); piv.position.set(x, r, z); piv.rotation.order = 'YXZ'; w.castShadow = true; piv.add(w); piv.userData.front = front; root.add(piv); return piv; });
  root.userData = { wheels, r, wb, spin: 0, steer: 0 }; return root;
}
function traffic() {
  const lamps = (g, w, y, l) => { for (const x of [w, -w]) g.box(0.24, 0.14, 0.06, x, y, l, 0xfff2b8).box(0.24, 0.14, 0.06, x, y, -l, 0xd8332a); return g; };
  const arch = (g, x, z, r, col) => { for (const s of [1, -1]) g.box(0.1, r * 0.62, r * 1.85, s * x, r + 0.1, z, col); return g; };
  // Small goods truck. The green one has the yellow roof the city drive shows ahead of the pickup.
  const truck = (cab, roof) => {
    const g = lamps(new Geo(), 0.5, 0.84, 1.22);
    g.box(1.18, 0.16, 2.5, 0, 0.5, 0, 0x3a3850);
    g.box(1.28, 0.74, 1.12, 0, 1.02, 0.6, cab).box(1.14, 0.4, 0.08, 0, 1.34, 1.16, GLASS);
    for (const s of [1, -1]) g.box(0.06, 0.34, 0.62, s * 0.64, 1.3, 0.42, GLASS);
    g.box(1.34, 0.12, 1.18, 0, 1.58, 0.56, roof);
    g.box(1.32, 0.12, 1.22, 0, 0.72, -0.64, cab).box(0.08, 0.42, 1.22, 0.64, 0.98, -0.64, cab).box(0.08, 0.42, 1.22, -0.64, 0.98, -0.64, cab).box(1.32, 0.42, 0.08, 0, 0.98, -1.24, cab);
    g.box(1.22, 0.14, 0.16, 0, 0.46, 1.24, 0x3a3850).box(1.22, 0.14, 0.16, 0, 0.46, -1.26, 0x3a3850);
    return arch(g, 0.62, 0.78, 0.34, cab), arch(g, 0.62, -0.78, 0.34, cab), g.build();
  };
  const hatch = (a) => {
    const g = lamps(new Geo(), 0.58, 0.7, 1.74);
    g.box(1.42, 0.16, 3.5, 0, 0.52, 0, 0x3a3850);
    g.box(1.5, 0.36, 1.15, 0, 0.8, 1.08, a).box(1.56, 0.42, 1.55, 0, 0.84, -0.18, a).box(1.48, 0.3, 0.72, 0, 0.78, -1.36, a);
    g.box(1.28, 0.42, 1.38, 0, 1.24, -0.18, GLASS).box(1.18, 0.08, 1.22, 0, 1.48, -0.22, a).box(1.2, 0.32, 0.08, 0, 1.2, 0.52, GLASS).box(1.16, 0.28, 0.08, 0, 1.16, -0.88, GLASS);
    g.box(1.42, 0.12, 0.16, 0, 0.44, 1.76, 0x3a3850).box(1.42, 0.12, 0.16, 0, 0.44, -1.76, 0x3a3850);
    return arch(g, 0.74, 1.12, 0.33, a), arch(g, 0.74, -1.12, 0.33, a), g.build();
  };
  const van = (a) => {
    const g = lamps(new Geo(), 0.62, 0.8, 1.94);
    g.box(1.52, 0.16, 3.9, 0, 0.54, 0, 0x3a3850);
    g.box(1.62, 0.42, 0.95, 0, 0.86, 1.42, a).box(1.48, 0.4, 0.08, 0, 1.3, 1.88, GLASS).box(1.58, 0.58, 0.88, 0, 1.3, 1.2, a);
    for (const s of [1, -1]) g.box(0.06, 0.34, 0.52, s * 0.8, 1.3, 1.42, GLASS);
    g.box(1.7, 1.18, 2.48, 0, 1.34, -0.62, a).box(1.74, 0.12, 2.5, 0, 1.98, -0.62, 0xf6f0e0);
    for (const s of [1, -1]) g.box(0.06, 0.36, 1.35, s * 0.86, 1.5, -0.38, GLASS);
    g.box(1.22, 0.34, 0.06, 0, 1.52, -1.86, GLASS).box(1.52, 0.78, 0.06, 0, 1.12, -1.88, a).box(0.04, 0.72, 0.04, 0, 1.12, -1.92, 0x3a3850);
    g.box(1.55, 0.14, 0.16, 0, 0.46, 1.96, 0x3a3850).box(1.55, 0.14, 0.16, 0, 0.46, -1.96, 0x3a3850);
    return arch(g, 0.82, 1.24, 0.36, a), arch(g, 0.82, -1.28, 0.36, a), g.build();
  };
  const bus = (a) => {
    const g = lamps(new Geo(), 0.86, 1.02, 4.12);
    g.box(2.15, 0.18, 8.2, 0, 0.68, 0, 0x3a3850);
    g.box(2.28, 1.85, 8.25, 0, 1.78, 0, a).box(1.9, 0.78, 0.08, 0, 2.08, 4.1, GLASS);
    for (const s of [1, -1]) g.box(0.06, 0.62, 6.3, s * 1.15, 2.12, -0.1, GLASS);
    g.box(2.32, 0.18, 8.28, 0, 1.2, 0, 0xf6f0e0).box(2.12, 0.12, 7.7, 0, 2.78, 0, 0xf6f0e0);
    g.box(2.1, 0.14, 0.16, 0, 0.54, 4.14, 0x3a3850).box(2.1, 0.14, 0.16, 0, 0.54, -4.14, 0x3a3850);
    return arch(g, 1.1, 2.55, 0.5, a), arch(g, 1.1, -2.55, 0.5, a), g.build();
  };
  const make = (geo, spots, r, wb) => (mat) => ride(geo, spots, r, wb, mat);
  const four = (x, zf, zr) => [[x, zf, 1], [-x, zf, 1], [x, zr, 0], [-x, zr, 0]];
  return [
    [make(truck(0x2f8f4a, 0xf5c22e), four(0.8, 0.78, -0.78), 0.34, 1.56), make(truck(0x3d4a3a, 0xd8c48a), four(0.8, 0.78, -0.78), 0.34, 1.56)],
    [make(hatch(0xf6f0e0), four(0.88, 1.12, -1.12), 0.33, 2.24), make(hatch(0x9fb4c4), four(0.88, 1.12, -1.12), 0.33, 2.24), make(hatch(0xb4472f), four(0.88, 1.12, -1.12), 0.33, 2.24), make(hatch(0x3f6f86), four(0.88, 1.12, -1.12), 0.33, 2.24)],
    [make(van(0xf6f0e0), four(0.94, 1.24, -1.28), 0.36, 2.52), make(van(0x6fa0b8), four(0.94, 1.24, -1.28), 0.36, 2.52)],
    [make(bus(0xc8322a), four(1.22, 2.55, -2.55), 0.5, 5.1), make(bus(0x2f6fc0), four(1.22, 2.55, -2.55), 0.5, 5.1)],
  ];
}
export class CityWorld extends World {
  terrain() {
    const pal = this.stage.colors.lands, h = (x, z) => this.track.height(x, z) - (z < SHORE + 30 ? ((SHORE + 30 - z) / 60) ** 2 * 3 : 0), quad = (p, col, x, z, C) => { const a = [x, h(x, z), z], b = [x + C, h(x + C, z), z], d = [x, h(x, z + C), z + C], e = [x + C, h(x + C, z + C), z + C]; for (const t of [[a, d, e], [a, e, b]]) { const n = noise(x * 0.013 + 7, z * 0.013), c = new THREE.Color(z < SHORE + 50 ? 0xe6cf9c : pal[n > 0.62 ? 2 : n > 0.4 ? 0 : 1]); for (const v of t) p.push(...v), col.push(c.r, c.g, c.b); } };
    // Fine squares on the hill and the beach, wide ones where it is flat. The edges meet on whole wide squares.
    const W = 40, near = (x, z) => Math.hypot(x + W / 2 - HILL.x, z + W / 2 - HILL.z) < HILL.r + W || z < SHORE + 80; for (let cz = -720; cz < 1200; cz += 240) for (let cx = -1200; cx < 1200; cx += 240) { const p = [], col = []; for (let z = cz; z < cz + 240; z += W) for (let x = cx; x < cx + 240; x += W) { const C = near(x, z) ? 10 : W; for (let v = 0; v < W; v += C) for (let u = 0; u < W; u += C) quad(p, col, x + u, z + v, C); } this.mesh(p, col).receiveShadow = true; }
  }
  // Hills on the horizon and the open sea.
  backdrop() {
    const R = rng(8), g = new Geo(), c = this.stage.colors; for (let k = 0; k < 46; k++) { const a = -1.9 + (k / 46) * 3.8 + (R() - 0.5) * 0.1, d = 1500 + R() * 900, h = 90 + R() * 260; g.add(ico(1, 2), [0x7f9f62, 0x8aa06a, 0x9a9a72, 0x94a070][k & 3], M4(Math.sin(a) * d, -30, Math.cos(a) * d).scale(V(260 + R() * 260, h, 200 + R() * 200))); } this.scene.add(new THREE.Mesh(g.build(), this.land || this.mat));
    const s = new THREE.Mesh(new THREE.PlaneGeometry(9000, 5000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c.sea })); s.position.set(0, -0.9, SHORE - 2480); this.scene.add(this.sea(s, c.sea));
  }
  road() {
    const T = this.track, c = this.stage.colors, tar = [], paint = 0xf5f1e4; T.streets.forEach((st, k) => {
      const top = 0.1 + (st.loop ? 0 : st.gate ? 0.036 : st.name === 'Street' ? 0.012 * (1 + (k & 1)) : 0.03); let g = new Geo(), pave = new Geo(), w = [];
      const P = (i, left, up) => [T.x[i] + Math.cos(T.a[i]) * left, T.y[i] + up, T.z[i] - Math.sin(T.a[i]) * left], strip = (i, a, b, up, col, kind) => { const j = i + 1; g.quad(P(i, a, up), P(j, a, up), P(j, b, up), P(i, b, up), col); const s = (i - st.from) * 3; w.push(a, s, kind, a, s + 3, kind, b, s + 3, kind, a, s, kind, b, s + 3, kind, b, s, kind); };
      const clear = (i, left) => { const x = T.x[i] + Math.cos(T.a[i]) * left, z = T.z[i] - Math.sin(T.a[i]) * left; if (T.yard(x, z)) return false; const l = T.cells.get(Math.floor(x / 12) * 4096 + Math.floor(z / 12)) || []; return !l.some((q) => T.of[q] !== k && (x - T.x[q]) ** 2 + (z - T.z[q]) ** 2 < (HALF + 1) ** 2); };
      const flush = () => { if (!g.p.length) return; const geo = g.build(); if (this.rich) geo.setAttribute('road', new THREE.Float32BufferAttribute(w, 3)); const m = new THREE.Mesh(geo, this.tar || this.mat), q = new THREE.Mesh(pave.build(), this.mat); m.receiveShadow = q.receiveShadow = true; this.scene.add(q, m); g = new Geo(); pave = new Geo(); w = []; };
      for (let i = st.from; i < st.to - 1; i++) {
        strip(i, -HALF, HALF, top, c.road, 1); for (const s of [1, -1]) if (clear(i, s * HALF) && clear(i + 1, s * HALF)) { strip(i, s > 0 ? HALF - 0.45 : -HALF + 0.25, s > 0 ? HALF - 0.25 : -HALF + 0.45, top + 0.025, paint, 9); }
        for (const s of [1, -1]) { const a = s > 0 ? HALF : -HALF - PAVE, b = s > 0 ? HALF + PAVE : -HALF; if (!T.yard(...[0, 2].map((q) => P(i, (a + b) / 2, 0)[q]))) pave.quad(P(i, a, 0.07), P(i + 1, a, 0.07), P(i + 1, b, 0.07), P(i, b, 0.07), 0xcfc4b0); }
        if ((i - st.from) % 3 === 0 && !st.gate && clear(i, 0) && clear(i + 1, 0)) strip(i, -0.09, 0.09, top + 0.025, 0xf4c93a, 9); if ((i - st.from) % 60 === 59) flush();
      }
      flush();
    });
    // The drift yard: open tarmac with painted rings, cones and tyres.
    const y = new Geo(), { x: X, z: Z, w: W } = YARD, ring = (cx, cz, r, col, n = 40, t = 0.3) => { for (let k = 0; k < n; k++) { if ((k & 3) === 3) continue; const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832, p = (u, q) => [cx + Math.sin(u) * q, 0.17, cz + Math.cos(u) * q]; y.quad(p(a, r + t), p(b, r + t), p(b, r), p(a, r), col); } };
    y.quad([X - W, 0.14, Z - W], [X - W, 0.14, Z + W], [X + W, 0.14, Z + W], [X + W, 0.14, Z - W], c.road); ring(X, Z, 13, 0xf5f1e4); ring(X, Z, 25, 0xf4c93a, 64); for (const [a, b] of [[-32, -32], [32, 32], [-32, 32], [32, -32]]) ring(X + a, Z + b, 5, 0xe2702f, 24); const m = new THREE.Mesh(y.build(), this.mat); m.receiveShadow = true; this.scene.add(m);
  }
  common() {}
  city() {
    const T = this.track, R = rng(99), cells = new Map(), put = (x, z) => { const k = Math.floor(x / 120) + ':' + Math.floor(z / 120); return cells.get(k) || cells.set(k, new Geo()).get(k); };
    for (const b of T.buildings) {
      if (b.kind === 'mark') continue;
      const g = put(b.x, b.z), wall = WALLS[Math.floor(b.seed * 97) % WALLS.length], s = Math.sin(b.turn), c = Math.cos(b.turn), box = (w, h, d, u, y, v, col) => g.box(w, h, d, b.x + u * c + v * s, y, b.z - u * s + v * c, col, b.turn), base = T.height(b.x, b.z) - 0.5, { w, d, h } = b;
      if (b.kind === 'house') { box(w, h + 0.5, d, 0, base + (h + 0.5) / 2, 0, wall); box(w * 0.7, 1.1, d + 0.06, 0, base + 2.2, 0, GLASS); box(w + 0.06, 1.1, d * 0.5, 0, base + 2.2, 0, GLASS); if (h > 7) box(w + 0.06, 1.1, d * 0.5, 0, base + 5.2, 0, GLASS).box(0.01, 0.01, 0.01, b.x, base, b.z, wall); box(1.2, 2.2, d + 0.1, w * 0.3, base + 1.5, 0, ROOFS[1]); const t = base + h + 0.5, p = (u, y, v) => [b.x + u * c + v * s, t + y, b.z - u * s + v * c], r = ROOFS[Math.floor(b.seed * 31) % 4], W = w / 2 + 0.6, D = d / 2 + 0.6, H = d * 0.32; g.quad(p(-W, -0.2, D), p(W, -0.2, D), p(W, H, 0), p(-W, H, 0), r).quad(p(W, -0.2, -D), p(-W, -0.2, -D), p(-W, H, 0), p(W, H, 0), r).tri(p(W, -0.2, D), p(W, -0.2, -D), p(W, H, 0), wall).tri(p(-W, -0.2, -D), p(-W, -0.2, D), p(-W, H, 0), wall); continue; }
      if (b.kind === 'clock') { box(w, 6, d, 0, 3, 0, 0xc65a3c).box(7, h, 7, b.x, h / 2, b.z, 0xd9764e).box(8, 1, 8, b.x, h - 6, b.z, 0xf6ead0).box(8.4, 1, 8.4, b.x, h, b.z, 0xf6ead0).add(cone(5.4, 7, 4), 0x3f6f86, M4(b.x, h + 4, b.z)); for (const [u, v, r] of [[0, 3.56, 0], [0, -3.56, 0], [3.56, 0, 1], [-3.56, 0, 1]]) g.add(new THREE.CylinderGeometry(2.3, 2.3, 0.14, 18), 0xf8f3e6, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2, 0, r ? Math.PI / 2 : 0, 'ZXY')).setPosition(b.x + u, h - 3, b.z + v)).box(r ? 0.2 : 0.24, 1.8, r ? 0.24 : 0.2, b.x + u * 1.03, h - 2.2, b.z + v * 1.03, INK); continue; }
      const floors = Math.max(2, Math.round(h / 3.5)), fh = h / floors; box(w, h + 0.5, d, 0, base + (h + 0.5) / 2, 0, wall); for (let f = 0; f < floors; f++) { const y = base + 0.5 + f * fh + fh * 0.55; if (!f && b.kind !== 'tower') { box(w + 0.1, 2.2, d + 0.1, 0, y, 0, INK); box(w + 1.6, 0.18, d + 1.6, 0, base + 3.4, 0, [0xe2702f, 0x2f8f8a, 0xd8432f, 0xf0b429][Math.floor(b.seed * 53) % 4]); } else { box(w * 0.86, fh * 0.46, d + 0.12, 0, y, 0, GLASS); box(w + 0.12, fh * 0.46, d * 0.86, 0, y, 0, GLASS); } }
      const t = base + h + 0.5; box(w + 0.5, 0.7, d + 0.5, 0, t + 0.1, 0, b.kind === 'tower' ? INK : 0xf6f0e0); if (b.kind === 'tower') { box(w * 0.5, 3, d * 0.5, 0, t + 1.6, 0, wall); if (b.seed > 0.5) box(0.3, 9, 0.3, 0, t + 6, 0, 0xd8432f); } else g.add(cyl(1.1, 1.1, 1.8, 10), 0x2f3a4a, M4(b.x + (b.seed - 0.5) * w * 0.5, t + 1.4, b.z));
    }
    for (const g of cells.values()) { const m = new THREE.Mesh(g.build(), this.mat); m.castShadow = m.receiveShadow = true; this.scene.add(m); m.geometry.computeBoundingSphere(); this.cull.push([m, m.geometry.boundingSphere.center, 1500]); }
    for (const k of T.marks) { const m = new THREE.Mesh(SHAPES[k.shape]().build(), this.mat); m.position.set(k.x, T.height(k.x, k.z), k.z); m.rotation.y = k.turn; m.castShadow = m.receiveShadow = true; this.scene.add(m); }
    // Trees along the avenues and in the parks; palms by the sea. The palm keeps the old trunk, crown and frond boxes so the richer look can rebuild it.
    const leaf = new Geo().add(cyl(0.18, 0.3, 3.2, 5), 0x6b4a42, M4(0, 1.5, 0)).add(ico(1.7), 0x4f8f42, M4(0, 4, 0).scale(V(1.1, 0.85, 1.1))).add(ico(1.1), 0x6fa84a, M4(0.8, 4.9, 0.3)).build(), palm = new Geo().add(cyl(0.16, 0.26, 7.2, 6), 0x8a6848, M4(0, 3.5, 0)).add(ico(0.36), 0x3a7a40, M4(0, 7.05, 0)); for (let k = 0; k < 12; k++) palm.box(0.38, 0.05, 3.1, Math.sin(k * 0.524) * 1.35, 6.55, Math.cos(k * 0.524) * 1.35, k & 1 ? 0x5aa556 : 0x2f7a44, k * 0.524, 0.55);
    const trees = [], palms = [], lamps = [], benches = [], bins = [], posts = [], planters = [], parked = [], ok = (x, z, room = 1) => { const q = T.nearest(x, z); return q.d > HALF + room && !T.yard(x, z) && !T.buildings.some((b) => Math.hypot(b.x - x, b.z - z) < Math.max(b.w, b.d) * 0.62 + 1.2) && !T.gates.some((g) => Math.hypot(g.x - x, g.z - z) < 13) && !T.marks.some((m) => Math.hypot(m.x - x, m.z - z) < 34) && !CARDS.some((m) => Math.hypot(m.x - x, m.z - z) < 6); }, plant = (l, x, z, r) => { l.push({ x, y: T.height(x, z) - 0.1, z, r: R() * 6.28, s: 0.85 + R() * 0.5 }); this.solid(x, z, r); }, busy = (x, z, gap) => trees.some((t) => Math.hypot(t.x - x, t.z - z) < gap) || palms.some((t) => Math.hypot(t.x - x, t.z - z) < gap) || lamps.some((t) => Math.hypot(t.x - x, t.z - z) < gap);
    T.streets.forEach((s) => { if (s.gate) return; for (let i = s.from + 3, n = 0; i < s.to - 3; i += 5, n++) for (const d of [1, -1]) { const o = d * (HALF + PAVE + 1.1), x = T.x[i] + Math.cos(T.a[i]) * o, z = T.z[i] - Math.sin(T.a[i]) * o; if (s.name === 'Street' ? n % 2 === 0 : n % 3 !== 2) { if (ok(x, z, PAVE)) plant(s.name === 'Sea road' ? palms : trees, x, z, 0.35); } else if (d > 0) { const u = d * (HALF + 1.5), a = T.x[i] + Math.cos(T.a[i]) * u, b = T.z[i] - Math.sin(T.a[i]) * u; if (ok(a, b, 1)) lamps.push({ x: a, y: T.height(a, b), z: b, r: T.a[i], s: 1 }); } } });
    T.streets.forEach((s) => { if (s.gate) return; for (let i = s.from + 6, n = 0; i < s.to - 6; i += 8, n++) for (const d of [1, -1]) { const o = d * (HALF + 1.7), x = T.x[i] + Math.cos(T.a[i]) * o, z = T.z[i] - Math.sin(T.a[i]) * o, q = T.nearest(x, z); if (q.d < HALF + 0.9 || T.yard(x, z) || busy(x, z, 2.4) || T.gates.some((g) => Math.hypot(g.x - x, g.z - z) < 14) || CARDS.some((m) => Math.hypot(m.x - x, m.z - z) < 5)) continue; const item = { x, y: T.height(x, z), z, r: T.a[i] + (d > 0 ? 0 : Math.PI), s: 1 }, kind = n % 5; (kind === 0 ? benches : kind === 1 ? bins : kind === 2 ? posts : kind === 3 ? planters : parked).push(item); this.solid(x, z, kind === 4 ? 0.7 : 0.28); } });
    for (const [x, z] of T.parks) for (let k = 0; k < 48; k++) { const a = R() * 6.283, r = 12 + R() * 32, u = x + Math.sin(a) * r, v = z + Math.cos(a) * r; if (ok(u, v, PAVE + 1)) plant(trees, u, v, 0.35); } for (let k = 0; k < 360; k++) { const a = R() * 6.283, r = 40 + R() * 210, x = Math.sin(a) * r, z = Math.cos(a) * r; if (ok(x, z, PAVE + 2)) plant(trees, x, z, 0.35); } for (let k = 0; k < 520; k++) { const a = R() * 6.283, r = 470 + R() * 480, x = Math.sin(a) * r, z = Math.cos(a) * r; if (z > SHORE + 70 && ok(x, z, 7)) plant(trees, x, z, 0.35); } for (let k = 0; k < 140; k++) { const x = (R() - 0.5) * 900, z = SHORE + 16 + R() * 42; if (ok(x, z, 5)) plant(palms, x, z, 0.3); }
    this.scatter(leaf, trees, true, 500); this.scatter(palm.build(), palms, true, 600); this.scatter(new Geo().add(cyl(0.07, 0.1, 6, 5), INK, M4(0, 3, 0)).box(1.7, 0.1, 0.14, 0.8, 6, 0, INK).box(0.7, 0.12, 0.26, 1.4, 5.92, 0, 0xfff2b8).build(), lamps, true, 260);
    this.scatter(new Geo().box(1.5, 0.1, 0.42, 0, 0.42, 0, 0x8a5a38).box(1.5, 0.42, 0.08, 0, 0.68, -0.18, 0x8a5a38).box(0.08, 0.42, 0.08, -0.62, 0.21, 0.12, INK).box(0.08, 0.42, 0.08, 0.62, 0.21, 0.12, INK).box(0.08, 0.42, 0.08, -0.62, 0.21, -0.12, INK).box(0.08, 0.42, 0.08, 0.62, 0.21, -0.12, INK).build(), benches, true, 220);
    this.scatter(new Geo().add(cyl(0.22, 0.24, 0.7, 8), 0x3f6f86, M4(0, 0.35, 0)).add(cyl(0.26, 0.26, 0.08, 8), INK, M4(0, 0.72, 0)).build(), bins, true, 200);
    this.scatter(new Geo().add(cyl(0.08, 0.1, 0.85, 6), 0xf0b429, M4(0, 0.42, 0)).add(cyl(0.12, 0.12, 0.08, 6), INK, M4(0, 0.04, 0)).build(), posts, true, 200);
    this.scatter(new Geo().box(0.7, 0.38, 0.7, 0, 0.19, 0, 0xc4b49a).add(ico(0.38), 0x4f8f42, M4(0, 0.62, 0)).build(), planters, true, 220);
    const axle = (x, z) => new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, 0.33, z), parkedCar = new Geo().box(1.42, 0.16, 3.45, 0, 0.52, 0, 0x3a3850).box(1.5, 0.36, 1.12, 0, 0.8, 1.05, 0xd9dee6).box(1.56, 0.42, 1.5, 0, 0.84, -0.18, 0xd9dee6).box(1.48, 0.3, 0.7, 0, 0.78, -1.32, 0xd9dee6).box(1.28, 0.4, 1.32, 0, 1.22, -0.18, GLASS).box(1.18, 0.08, 1.18, 0, 1.46, -0.22, 0xd9dee6).box(1.2, 0.3, 0.08, 0, 1.18, 0.5, GLASS); for (const x of [0.86, -0.86]) for (const z of [1.1, -1.1]) parkedCar.add(cyl(0.33, 0.33, 0.26, 20), INK, axle(x, z)).add(cyl(0.22, 0.22, 0.28, 16), 0xe8e2d2, axle(x, z)); this.scatter(parkedCar.build(), parked, true, 240);
    const floor = new Geo(); for (const [x, z] of T.squares) floor.quad([x - 49, 0.05, z - 49], [x - 49, 0.05, z + 49], [x + 49, 0.05, z + 49], [x + 49, 0.05, z - 49], 0xc6bba6); const fm = new THREE.Mesh(floor.build(), this.mat); fm.receiveShadow = true; this.scene.add(fm);
    const cones = [], tyres = []; for (let k = 0; k < 18; k++) { const a = (k / 18) * 6.283; cones.push({ x: YARD.x + Math.sin(a) * 13.2, y: 0.14, z: YARD.z + Math.cos(a) * 13.2, r: a, s: 1 }); } for (let k = 0; k < 40; k++) { const u = -YARD.w + 2 + (k % 10) * 10.1, e = Math.floor(k / 10), x = YARD.x + (e < 2 ? u : e === 2 ? YARD.w - 1 : 1 - YARD.w), z = YARD.z + (e < 2 ? (e ? YARD.w - 1 : 1 - YARD.w) : u); if (T.nearest(x, z).d > HALF + PAVE - 1) { tyres.push({ x, y: 0.1, z, r: 0, s: 1 }); this.solid(x, z, 0.5); } }
    this.scatter(new Geo().add(cone(0.24, 0.75, 8), 0xf0642c, M4(0, 0.37, 0)).box(0.5, 0.06, 0.5, 0, 0.03, 0, INK).build(), cones, true, 300); this.scatter(new Geo().add(cyl(0.5, 0.5, 0.36, 10), INK, M4(0, 0.18, 0)).add(cyl(0.5, 0.5, 0.36, 10), 0xf4f0e4, M4(0, 0.56, 0)).add(cyl(0.5, 0.5, 0.36, 10), INK, M4(0, 0.94, 0)).build(), tyres, true, 300);
  }
  // A gate for every road: its name, how hard it is, and a lit ring to stop in. Closed ones are grey, with a bar across.
  gates() {
    const T = this.track, W = HALF + 1.3, h = 7.4; this.doors = []; for (const gate of T.gates) {
      const col = LEVEL[gate.stage.level], up = T.height(gate.x, gate.z), post = (c) => { const g = new Geo(); for (const x of [W, -W]) g.box(0.9, h, 0.9, x, h / 2 - 0.2, 0, 0xf4efe0).box(1, 0.8, 1, x, 1.3, 0, c).box(1, 0.8, 1, x, 3.4, 0, c).box(1.5, 0.5, 1.5, x, 0.2, 0, INK); return hoop(g.box(W * 2 + 2.4, 0.4, 1.3, 0, h + 0.95, 0, INK), c); };
      const grp = new THREE.Group(), door = { gate, grp, was: null }, one = (geo) => { const m = new THREE.Mesh(geo, this.mat); m.castShadow = true; grp.add(m); return m; }; door.live = one(post(col).build()); door.dead = one(post(0x8d929c).build()); door.next = one(post(0xffc52e).build());
      const g = new Geo(); for (let k = 0; k < 10; k++) for (const y of [0.85, 1.6]) g.box((W * 2) / 10, 0.34, 0.2, -W + (W * 2 * (k + 0.5)) / 10, y, 0, (k + (y > 1)) & 1 ? 0xf4efe0 : 0xd8432f); door.bar = one(g.build());
      door.sign = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 1.6, 2.35, 1.1), new THREE.MeshBasicMaterial()); door.sign.position.y = h - 0.4; grp.add(door.sign); grp.position.set(gate.x, up, gate.z); grp.rotation.y = gate.yaw + Math.PI; this.scene.add(grp); this.cull.push([grp, grp.position, 700]); for (const q of [W, -W]) this.solid(gate.x + Math.cos(gate.yaw) * q, gate.z - Math.sin(gate.yaw) * q, 0.6);
      door.block = [-6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6].map((q) => [gate.x + Math.cos(gate.yaw) * q, gate.z - Math.sin(gate.yaw) * q, 0.5]); this.doors.push(door);
    }
    this.doorways(); this.play();
  }
  // Puts every gate in the state it is in now. T.state(road) says 'open', 'event' or 'shut'.
  doorways() {
    for (const d of this.doors) { const st = this.track.state ? this.track.state(d.gate.id) : 'open'; if (st === d.was) continue; d.was = st; d.live.visible = st === 'open'; d.next.visible = st === 'event'; d.dead.visible = st === 'shut'; d.bar.visible = st !== 'open'; d.sign.material.map?.dispose(); d.sign.material.map = board(d.gate.stage.name, st === 'shut' ? '#7d838e' : st === 'event' ? '#ffc52e' : LEVEL[d.gate.stage.level], st); d.sign.material.needsUpdate = true; }
  }
  near(x, z) { const l = super.near(x, z); for (const d of this.doors) if (d.was !== 'open' && Math.abs(d.gate.x - x) < 14 && Math.abs(d.gate.z - z) < 14) return [...l, ...d.block]; return l; }
  // What the challenges, postcards, cameras and traffic look like. Without a Play (in tests) there is nothing to show.
  play() {
    const T = this.track, P = T.play; if (!P) return; const add = (geo, x, y, z, a = 0, shadow = true) => { const m = new THREE.Mesh(geo, this.mat); m.position.set(x, y, z); m.rotation.y = a; m.castShadow = shadow; this.scene.add(m); return m; };
    const circle = hoop(new Geo(), 0x2f86d6).build(); this.rings = P.jobs.map((j) => { const y = T.height(j.at.x, j.at.z), g = new THREE.Group(), m = new THREE.Mesh(circle, this.mat), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: board(j.name, '#2f6fc0', 'job'), fog: false })); s.scale.set(7.5, 1.25, 1); s.position.y = 5; g.add(m, s); g.position.set(j.at.x, y, j.at.z); this.scene.add(g); this.cull.push([g, g.position, 320]); return g; });
    const card = new Geo().box(1.7, 1.2, 0.08, 0, 0, 0, 0xfdf6e3).box(1.5, 0.45, 0.1, 0, 0.27, 0, 0x5fb3d9).box(1.5, 0.45, 0.1, 0, -0.25, 0, 0x5fa04a).add(new THREE.CylinderGeometry(0.2, 0.2, 0.13, 12).rotateX(Math.PI / 2), 0xffc52e, M4(0.4, 0.24, 0)).box(2, 0.1, 0.12, 0, 0.68, 0, 0xe2452b).box(2, 0.1, 0.12, 0, -0.68, 0, 0xe2452b).build();
    this.cards = CARDS.map((c) => add(card, c.x, T.ground(c.x, c.z).h + 1.6, c.z)); this.tick.push((t, at) => this.cards.forEach((m, i) => { m.visible = !P.kept.cards.includes(i) && (m.position.x - at.x) ** 2 + (m.position.z - at.z) ** 2 < 9e4; m.rotation.y = t * 1.6 + i; }));
    const pole = new Geo().add(cyl(0.12, 0.16, 5, 6), INK, M4(0, 2.5, 0)).box(0.9, 0.7, 1.1, 0, 5.1, 0, 0xffc52e).box(0.5, 0.4, 0.2, 0, 5.1, 0.6, INK).box(0.5, 0.4, 0.2, 0, 5.1, -0.6, INK).build(), line = new Geo(); for (let k = 0; k < 13; k++) line.box(1, 0.02, 0.5, -6 + k, 0.15, k & 1 ? 0.25 : -0.25, 0xffc52e); const paint = line.build();
    for (const c of CAMS) { const q = T.nearest(c.x, c.z), a = c.a, [x, z] = poleOf(c, 1); add(pole, x, q.h, z, a); add(paint, c.x, q.h, c.z, a, false); this.solid(x, z, 0.25); }
    const kinds = traffic(); this.rides = P.traffic.cars.map((c) => { const m = kinds[c.kind][c.n % kinds[c.kind].length](this.mat); m.position.set(c.x, 0, c.z); m.rotation.y = c.a; this.scene.add(m); return m; });
    const shaft = new THREE.CylinderGeometry(4.6, 4.6, 14, 24, 1, true).translate(0, 7, 0); this.shafts = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(shaft, new THREE.MeshBasicMaterial({ color: 0xffc52e, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.visible = false; this.scene.add(m); return m; });
  }
  // Every frame: the traffic, and a column of light on each place to reach.
  show(P, places, at) {
    P.traffic.cars.forEach((c, i) => {
      const m = this.rides[i], u = m.userData, moved = u.x == null ? 0 : Math.hypot(c.x - u.x, c.z - u.z), da = u.a == null ? 0 : Math.atan2(Math.sin(c.a - u.a), Math.cos(c.a - u.a));
      u.spin = (u.spin + moved / u.r) % (Math.PI * 2);
      const want = moved > 0.012 ? Math.max(-0.55, Math.min(0.55, Math.atan(u.wb * da / moved))) : u.steer * 0.82;
      u.steer += (want - u.steer) * 0.4; u.x = c.x; u.z = c.z; u.a = c.a;
      m.visible = !P.traffic.off && (c.x - at.x) ** 2 + (c.z - at.z) ** 2 < 14e4; if (!m.visible) return;
      m.position.set(c.x, this.track.ground(c.x, c.z).h, c.z); m.rotation.y = c.a;
      for (const w of u.wheels) w.rotation.set(u.spin, w.userData.front ? u.steer : 0, 0);
    });
    this.shafts.forEach((m, i) => { const p = places[i]; m.visible = !!p; if (p) m.position.set(p.x, this.track.height(p.x, p.z), p.z); }); for (const g of this.rings) g.children.forEach((m) => { m.visible = !P.job; });
  }
  living() { this.edges = streaks(); this.scene.add(this.edges); this.grass = { stream() {} }; }
}
// The little map in the corner: streets, gates and challenges once, then the car on top. mark: a place to point out. ver changes with the gates.
const DOT = { open: '#3fae5a', event: '#ffc52e', shut: '#a7acb5' };
export function drawCity(canvas, city, c, { ver = 0, marks = [], t = 0, busy = false } = {}) {
  const S = canvas.width, u = S / 300, K = S / 1260, X = (x) => S * 0.52 - (x - 40) * K, Z = (z) => S * 0.5 - (z - 40) * K, g = canvas.getContext('2d'), key = `${ver}${busy}`; if (canvas.of !== city || canvas.key !== key) {
    canvas.of = city; canvas.key = key; const b = (canvas.base = document.createElement('canvas')); b.width = b.height = S; const q = b.getContext('2d'); q.lineJoin = q.lineCap = 'round'; for (const [w, col] of [[7, '#23204a'], [3.4, '#f1f4e6']]) { q.strokeStyle = col; q.lineWidth = w * u; for (const s of city.streets) { q.beginPath(); s.pts.forEach(([x, z], i) => q[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); q.stroke(); } }
    q.strokeStyle = '#23204a'; q.lineWidth = u * 2; for (const st of ['shut', 'open', 'event']) for (const a of city.gates) if ((city.state ? city.state(a.id) : 'open') === st) { q.beginPath(); q.arc(X(a.x), Z(a.z), u * (st === 'event' ? 8.5 : 6), 0, 7); q.fillStyle = DOT[st]; q.fill(); q.stroke(); } if (!busy && city.play) for (const j of city.play.jobs) { q.beginPath(); q.rect(X(j.at.x) - 6 * u, Z(j.at.z) - 6 * u, 12 * u, 12 * u); q.fillStyle = '#2f86d6'; q.fill(); q.stroke(); }
  }
  g.clearRect(0, 0, S, S); g.drawImage(canvas.base, 0, 0); for (const m of marks) { g.beginPath(); g.arc(X(m.x), Z(m.z), u * (11 + 3 * Math.sin(t * 5)), 0, 7); g.lineWidth = 5 * u; g.strokeStyle = '#e2452b'; g.stroke(); }
  g.save(); g.translate(X(c.x), Z(c.z)); g.rotate(-c.yaw); g.beginPath(); g.moveTo(0, -14 * u); g.lineTo(9 * u, 10 * u); g.lineTo(0, 5 * u); g.lineTo(-9 * u, 10 * u); g.closePath(); g.fillStyle = '#e2452b'; g.strokeStyle = '#fff'; g.lineWidth = 3 * u; g.stroke(); g.fill(); g.restore();
}
