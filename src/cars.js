// Original cars, lofted from cross-sections.
import * as THREE from 'three';
import { inkMat, Geo } from './ink.js';
import { CARS } from './physics.js';
import { carPose } from './pose.js';

export const GARAGE = [
  { name: 'Titli 800', short: 'Titli', kind: 'Tiny city hatch, front-wheel drive', line: 'Light, planted and dead straight. Keep your speed up.', stats: [4, 5, 2], num: '11',
    paints: [[0xe34b36, 0xf6ecd2], [0xf4f0e4, 0x2b8c96], [0x3f7fc4, 0xffc52e]] },
  { name: 'Nawab 1500', short: 'Nawab', kind: 'Grand old saloon, rear-wheel drive', line: 'Leans, then drifts. Lift to turn in, gas to hold it.', stats: [2, 2, 3], num: '58',
    paints: [[0xf3ecd8, 0x8a2f3f], [0x2f3350, 0xd9b45a], [0xf2b81f, 0x23222e]] },
  { name: 'Pahadi 4x4', short: 'Pahadi', kind: 'Hill workhorse, four-wheel drive', line: 'Soaks up bumps. Rough ground barely slows it.', stats: [2, 4, 5], num: '04',
    paints: [[0x5d7a43, 0xefe6cf], [0xc9a25e, 0x4a2f33], [0xb23a2e, 0x24243a]] },
  { name: 'Raftaar GT', short: 'Raftaar', kind: 'Turbo hot hatch, front-wheel drive', line: 'Flat and sharp on tarmac. Rough roads shake it.', stats: [5, 4, 1], num: '77',
    paints: [[0x2457c5, 0xf4f0e4], [0xf0ede2, 0xe2502f], [0x2a2b38, 0xffc52e]] },
  { name: 'Garuda R4', short: 'Garuda', kind: 'Rally special, four-wheel drive', line: 'Late turbo punch. Flick it in, power it out.', stats: [4, 2, 4], num: '01',
    paints: [[0xf0ede2, 0xe2502f], [0x1f7a5c, 0xf6c436], [0x4a2a6a, 0xf08a3c]] },
];

const GLASS = 0x22304a, DARK = 0x1c1a2b, TRIM = 0x3a3850, LAMP = 0xfff2b8, TAIL = 0xff3b30;

// st: [z, [halfWidth, y] ...bottom to top]; skin closes over the top.
function loft(g, st, colour) {
  for (let i = 0; i < st.length - 1; i++) {
    const [za, ...A] = st[i], [zb, ...B] = st[i + 1];
    for (let j = 0; j < A.length; j++) {
      const top = j === A.length - 1, c = colour(i, j, top);
      for (const s of [1, -1]) {
        const a = [s * A[j][0], A[j][1], za], b = [s * B[j][0], B[j][1], zb];
        const a2 = top ? [0, A[j][1] + 0.012, za] : [s * A[j + 1][0], A[j + 1][1], za], b2 = top ? [0, B[j][1] + 0.012, zb] : [s * B[j + 1][0], B[j + 1][1], zb];
        s > 0 ? g.quad(a, a2, b2, b, c) : g.quad(a, b, b2, a2, c);
      }
    }
  }
  for (const [e, f] of [[0, 1], [st.length - 1, -1]]) {
    const [z, ...P] = st[e];
    for (let j = 0; j < P.length - 1; j++) {
      const q = [[P[j][0], P[j][1], z], [-P[j][0], P[j][1], z], [-P[j + 1][0], P[j + 1][1], z], [P[j + 1][0], P[j + 1][1], z]];
      f > 0 ? g.quad(q[3], q[2], q[1], q[0], colour(e, j, false)) : g.quad(q[0], q[1], q[2], q[3], colour(e, j, false));
    }
  }
}
// Lower body section: sill, waist crease, shoulder.
const S = (z, w, y0, ym, yt, tuck = 0.9) => [z, [w * 0.93, y0], [w, ym], [w * tuck, yt]];
const C = (z, wb, yb, wt, yt) => [z, [wb, yb], [wt, yt]];

const lampAt = (g, x, y, z, r, c = LAMP) => g.add(new THREE.CylinderGeometry(r, r, 0.06, 12), c, M(x, y, z, Math.PI / 2));
const SHAPES = [
  // Titli: narrow, tall, stubby nose
  { door: 0.7, body: [S(-1.6, 0.6, 0.34, 0.5, 0.8), S(-1.5, 0.68, 0.24, 0.5, 0.86), S(-0.5, 0.7, 0.21, 0.52, 0.86), S(0.62, 0.7, 0.21, 0.52, 0.84), S(1.4, 0.68, 0.24, 0.5, 0.72), S(1.6, 0.6, 0.3, 0.46, 0.62)],
    cabin: [C(-1.54, 0.6, 0.84, 0.5, 0.95), C(-1.36, 0.62, 0.86, 0.52, 1.36), C(-0.2, 0.63, 0.87, 0.54, 1.44), C(0.16, 0.63, 0.86, 0.52, 1.41), C(0.82, 0.6, 0.82, 0.55, 0.85)],
    detail(g, a, b) {
      for (const s of [1, -1]) { g.box(0.24, 0.17, 0.05, s * 0.42, 0.56, 1.58, LAMP); g.box(0.12, 0.28, 0.05, s * 0.52, 0.66, -1.585, TAIL); g.box(0.03, 0.07, 2.1, s * 0.705, 0.44, 0, b); g.box(0.05, 0.05, 1.3, s * 0.42, 1.5, -0.55, DARK); }
      g.box(0.5, 0.08, 0.04, 0, 0.5, 1.6, DARK); g.box(1.24, 0.11, 0.14, 0, 0.34, 1.58, TRIM); g.box(1.24, 0.11, 0.14, 0, 0.36, -1.6, TRIM);
      g.box(0.95, 0.05, 0.06, 0, 1.5, -0.05, DARK).box(0.95, 0.05, 0.06, 0, 1.5, -1.05, DARK).box(0.6, 0.18, 0.5, 0, 1.6, -0.6, b);
    } },
  // Nawab: broad-shouldered 1950s-style saloon with a long sloping tail, own grille and two-tone waist
  { door: 0.85, doorY: 0.66, sill: 1, body: [S(-2.08, 0.6, 0.42, 0.58, 0.74, 0.8), S(-1.86, 0.78, 0.3, 0.62, 0.9, 0.84), S(-1.0, 0.86, 0.26, 0.62, 0.98, 0.86), S(0.1, 0.85, 0.26, 0.62, 0.98, 0.86), S(1.1, 0.85, 0.26, 0.64, 0.97, 0.8), S(1.8, 0.8, 0.3, 0.66, 0.92, 0.72), S(2.06, 0.62, 0.4, 0.62, 0.8, 0.7)],
    cabin: [C(-1.82, 0.5, 0.88, 0.36, 0.94), C(-0.98, 0.68, 0.96, 0.52, 1.42), C(-0.3, 0.7, 0.97, 0.56, 1.52), C(0.12, 0.7, 0.97, 0.54, 1.48), C(0.62, 0.66, 0.96, 0.58, 1.0)],
    detail(g, a, b) {
      for (const s of [1, -1]) { lampAt(g, s * 0.6, 0.74, 2.0, 0.15); lampAt(g, s * 0.6, 0.74, 1.985, 0.19, 0xd8d6cc); lampAt(g, s * 0.52, 0.66, -2.06, 0.085, TAIL); g.box(0.03, 0.05, 3.2, s * 0.862, 0.66, -0.05, 0xd8d6cc); g.box(0.2, 0.07, 1.0, s * 0.62, 0.93, 1.4, a, 0, 0.07); }
      for (let k = 0; k < 5; k++) g.box(0.05, 0.26, 0.05, -0.28 + k * 0.14, 0.62, 2.07, 0xd8d6cc); g.box(0.76, 0.32, 0.03, 0, 0.62, 2.045, DARK);
      g.box(1.66, 0.11, 0.1, 0, 0.38, 2.12, 0xd8d6cc).box(1.6, 0.11, 0.1, 0, 0.4, -2.12, 0xd8d6cc); g.box(0.09, 0.05, 1.2, 0, 1.0, 1.4, b, 0, 0.09); g.box(0.84, 0.03, 0.7, 0, 1.525, -0.3, b);
    } },
  // Pahadi: slab sides, upright glass, spare wheel, roof rack
  { door: 0.83, doorY: 0.78, body: [S(-1.72, 0.78, 0.46, 0.7, 1.02, 0.98), S(-1.66, 0.81, 0.42, 0.7, 1.05, 0.98), S(-0.4, 0.82, 0.4, 0.7, 1.05, 0.98), S(0.55, 0.82, 0.4, 0.7, 1.05, 0.96), S(0.62, 0.68, 0.42, 0.72, 1.04, 0.98), S(1.7, 0.64, 0.46, 0.72, 1.0, 0.98), S(1.78, 0.6, 0.5, 0.72, 0.96, 0.98)],
    cabin: [C(-1.68, 0.78, 1.04, 0.72, 1.72), C(-1.6, 0.78, 1.04, 0.73, 1.8), C(-0.5, 0.79, 1.04, 0.74, 1.83), C(0.4, 0.79, 1.04, 0.72, 1.8), C(0.62, 0.77, 1.03, 0.7, 1.7)],
    detail(g, a, b) {
      for (const s of [1, -1]) { g.box(0.3, 0.1, 0.92, s * 0.76, 0.88, 1.24, DARK).box(0.3, 0.3, 0.08, s * 0.76, 0.76, 0.78, DARK); lampAt(g, s * 0.44, 0.82, 1.79, 0.13); g.box(0.14, 0.12, 0.05, s * 0.68, 0.72, -1.74, TAIL); g.box(0.12, 0.06, 1.1, s * 0.86, 0.42, -0.05, DARK); }
      for (let k = 0; k < 4; k++) g.box(0.44, 0.035, 0.04, 0, 0.66 + k * 0.08, 1.79, DARK);
      g.box(1.5, 0.15, 0.16, 0, 0.5, 1.88, TRIM).box(1.5, 0.13, 0.12, 0, 0.5, -1.78, TRIM);
      g.add(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 14), DARK, M(0.12, 1.06, -1.82, Math.PI / 2)).add(new THREE.CylinderGeometry(0.19, 0.19, 0.215, 10), b, M(0.12, 1.06, -1.82, Math.PI / 2));
      for (const z of [-1.35, -0.8, -0.25]) g.box(1.36, 0.05, 0.06, 0, 1.92, z, DARK); for (const s of [1, -1]) g.box(0.05, 0.12, 1.4, s * 0.68, 1.93, -0.8, DARK); g.box(0.8, 0.24, 0.6, 0.1, 2.02, -0.95, b).box(0.4, 0.18, 0.4, -0.35, 2.0, -0.4, 0xb9794a);
      g.box(1.0, 0.03, 0.9, 0, 1.035, 1.15, b, 0, 0.03);
    } },
  // Raftaar: planted modern hot hatch with a full-width light blade
  { door: 0.87, body: [S(-1.92, 0.76, 0.32, 0.6, 0.94, 0.9), S(-1.74, 0.87, 0.22, 0.58, 0.98, 0.86), S(-0.8, 0.88, 0.18, 0.54, 0.94, 0.88), S(0.5, 0.87, 0.18, 0.52, 0.88, 0.88), S(1.5, 0.88, 0.2, 0.5, 0.76, 0.86), S(1.94, 0.74, 0.24, 0.46, 0.64, 0.9)],
    cabin: [C(-1.76, 0.68, 0.96, 0.56, 1.06), C(-1.26, 0.72, 0.96, 0.54, 1.4), C(-0.3, 0.74, 0.92, 0.57, 1.47), C(0.05, 0.74, 0.9, 0.55, 1.44), C(1.0, 0.7, 0.83, 0.63, 0.87)],
    detail(g, a, b) {
      g.box(1.38, 0.045, 0.05, 0, 0.62, 1.93, LAMP).box(1.4, 0.06, 0.05, 0, 0.8, -1.9, TAIL); for (const s of [1, -1]) { g.box(0.24, 0.08, 0.05, s * 0.56, 0.52, 1.92, LAMP); g.box(0.04, 0.06, 2.0, s * 0.875, 0.26, 0, b); lampAt(g, s * 0.5, 0.3, -1.95, 0.06, 0xbfc3cc); }
      g.box(1.1, 0.16, 0.05, 0, 0.36, 1.94, DARK).box(1.5, 0.05, 0.16, 0, 0.22, 1.98, b).box(1.2, 0.14, 0.05, 0, 0.32, -1.93, DARK).box(1.1, 0.05, 0.3, 0, 1.43, -1.42, DARK, 0, -0.12);
      for (const x of [0.17, -0.17]) g.box(0.13, 0.02, 1.0, x, 1.48, -0.7, b, 0, 0.04).box(0.13, 0.02, 0.75, x, 0.835, 1.36, b, 0, 0.16);
    } },
  // Garuda: low wedge, box arches, tall twin-post wing
  { door: 0.86, body: [S(-1.86, 0.78, 0.42, 0.62, 0.92, 0.94), S(-1.72, 0.9, 0.26, 0.6, 0.95, 0.92), S(-0.8, 0.92, 0.2, 0.56, 0.92, 0.88), S(0.1, 0.83, 0.2, 0.52, 0.84), S(0.85, 0.9, 0.2, 0.5, 0.76, 0.92), S(1.6, 0.89, 0.22, 0.42, 0.59, 0.92), S(1.92, 0.78, 0.26, 0.36, 0.46)],
    cabin: [C(-1.6, 0.72, 0.93, 0.6, 1.0), C(-1.1, 0.74, 0.92, 0.55, 1.24), C(-0.35, 0.75, 0.89, 0.55, 1.28), C(-0.05, 0.74, 0.86, 0.53, 1.24), C(0.86, 0.7, 0.75, 0.64, 0.78)],
    detail(g, a, b) {
      for (const s of [1, -1]) {
        g.box(0.44, 0.07, 0.05, s * 0.42, 0.45, 1.9, LAMP, 0, -0.5); g.box(0.2, 0.22, 0.05, s * 0.6, 0.76, -1.855, TAIL);
        g.box(0.05, 0.42, 0.3, s * 0.62, 1.16, -1.66, DARK, 0, 0.2); g.box(0.04, 0.16, 0.5, s * 0.87, 0.72, -0.62, DARK);
      }
      g.box(1.62, 0.05, 0.42, 0, 1.39, -1.72, b, 0, 0.12); g.box(1.66, 0.06, 0.2, 0, 0.25, 1.9, DARK); g.box(1.5, 0.16, 0.05, 0, 0.42, -1.86, DARK);
      g.box(0.5, 0.1, 0.5, 0, 1.31, -0.62, b, 0, -0.06);
      g.quad([0.72, 0.785, 0.72], [0.1, 0.8, 0.72], [-0.36, 0.63, 1.5], [0.2, 0.63, 1.5], b);
      g.box(0.72, 0.18, 0.1, 0, 0.64, 1.72, DARK, 0, -0.2); for (const x of [-0.24, 0, 0.24]) g.add(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 9), LAMP, M(x, 0.66, 1.78, Math.PI / 2));
    } },
];
const M = (x, y, z, rx = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z);

function plate(num, bg, fg) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#' + new THREE.Color(bg).getHexString(); x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
  x.fillStyle = '#' + new THREE.Color(fg).getHexString(); x.font = '900 92px "Big Shoulders Display", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(num, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function hull(geo, off) {
  const p = geo.attributes.position, n = geo.attributes.normal, map = new Map(), key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join();
  for (let i = 0; i < p.count; i++) { const k = key(i); let v = map.get(k); if (!v) map.set(k, (v = new THREE.Vector3())); v.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i))); }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = map.get(key(i)).clone().normalize(); out[i * 3] = p.getX(i) + v.x * off; out[i * 3 + 1] = p.getY(i) + v.y * off; out[i * 3 + 2] = p.getZ(i) + v.z * off; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out, 3)); return g;
}

export function buildCar(i, paint, ghost = false) {
  const spec = CARS[i], info = GARAGE[i], shape = info.body ?? i, sh = SHAPES[shape], [a, b] = info.paints[paint] || info.paints[0];
  const g = new Geo();
  loft(g, sh.body, (st, j, top) => (j === 0 && !top ? (sh.sill ? a : b) : a));
  loft(g, sh.cabin, (st, j, top) => (top ? (st === 0 || st === sh.cabin.length - 2 ? GLASS : a) : GLASS));
  // Pillars
  for (const s of [1, -1]) for (const q of [1, sh.cabin.length - 2]) {
    const [z, lo, hi] = sh.cabin[q]; const t = 0.035;
    g.quad([s * (lo[0] + 0.012), lo[1], z - t], [s * (lo[0] + 0.012), lo[1], z + t], [s * (hi[0] + 0.012), hi[1], z + t], [s * (hi[0] + 0.012), hi[1], z - t], a);
    g.quad([s * (hi[0] + 0.012), hi[1], z - t], [s * (hi[0] + 0.012), hi[1], z + t], [s * (lo[0] + 0.012), lo[1], z + t], [s * (lo[0] + 0.012), lo[1], z - t], a);
  }
  sh.detail(g, a, b);
  const zf = spec.wheelbase * (1 - spec.front), zr = -spec.wheelbase * spec.front, mid = (zf + zr) / 2, R = spec.radius;
  const wf = spec.wheelbase / 2, half = spec.track / 2;
  for (const s of [1, -1]) for (const z of [wf, -wf]) {
    g.add(new THREE.CylinderGeometry(R + 0.075, R + 0.075, 0.1, 14, 1, false), DARK, M(s * (half - 0.0), R, z, 0, Math.PI / 2));
    g.add(new THREE.TorusGeometry(R + 0.09, 0.045, 5, 10, Math.PI), shape === 4 || shape === 3 ? a : TRIM, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * (half + 0.07), R, z));
    g.box(0.2, 0.22, 0.02, s * half, 0.2, z - R - 0.1, b);
  }
  for (const s of [1, -1]) g.box(0.13, 0.09, 0.09, s * (sh.cabin[3][1][0] + 0.12), sh.cabin[3][1][1] + 0.08, sh.cabin[3][0] + 0.2, a);
  const geo = g.build();
  const root = new THREE.Group(), chassis = new THREE.Group(), body = new THREE.Group(); root.add(chassis); chassis.add(body); chassis.rotation.order = 'YXZ';
  const mat = ghost ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false }) : inkMat({ side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.z = mid; body.add(mesh);
  const wheels = [];
  if (!ghost) {
    mesh.castShadow = true; mesh.receiveShadow = true;
    const line = new THREE.Mesh(hull(geo, 0.03), new THREE.MeshBasicMaterial({ color: 0x17142a, side: THREE.BackSide })); line.position.z = mid; body.add(line);
    const pm = new THREE.MeshBasicMaterial({ map: plate(info.num, 0xf7f1df, 0x1c1a2b), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const s of [1, -1]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.23, 20), pm); const w = sh.door; d.position.set(s * (w + 0.02), sh.doorY || 0.55, mid - 0.12); d.rotation.y = (s * Math.PI) / 2; body.add(d); }
  }
  const wg = new Geo(); wg.add(new THREE.CylinderGeometry(R, R, 0.2, 16), DARK, M(0, 0, 0, 0, Math.PI / 2));
  wg.add(new THREE.CylinderGeometry(R * 0.66, R * 0.66, 0.215, 12), 0xf1ead6, M(0, 0, 0, 0, Math.PI / 2));
  for (let k = 0; k < 4; k++) wg.box(0.225, R * 0.22, R * 1.1, 0, 0, 0, shape === 4 ? 0xf5c945 : shape === 1 ? 0xb9b7ad : TRIM, 0, (k * Math.PI) / 4);
  const wgeo = wg.build();
  for (const [sx, z] of [[1, zf], [-1, zf], [1, zr], [-1, zr]]) {
    const piv = new THREE.Group(); piv.position.set(sx * (half + 0.02), R, z); piv.rotation.order = 'YXZ';
    const w = new THREE.Mesh(wgeo, mat); w.castShadow = !ghost; piv.add(w); chassis.add(piv); wheels.push(piv);
  }
  return { root, chassis, body, wheels, spec };
}
// Place the model from simulation state. dt smooths the suspension; leave it out to snap into place.
export function poseCar(m, c, dt = 0) {
  const p = carPose(c), k = dt ? 1 - Math.exp(-dt * 22) : 1, L = (m.lean ||= [0, 0]);
  m.root.position.set(c.x, p.y, c.z); m.root.rotation.set(0, c.yaw, 0); m.chassis.rotation.set(-p.pitch, 0, p.roll);
  L[0] += (p.leanP - L[0]) * k; L[1] += (p.leanR - L[1]) * k; m.body.rotation.set(-L[0], 0, L[1]);
  c.wheels.forEach((w, i) => { const q = m.wheels[i]; q.position.y += (c.spec.radius + p.travel[i] - q.position.y) * k; q.rotation.set(w.spin, w.front ? c.steer : 0, 0); });
}
