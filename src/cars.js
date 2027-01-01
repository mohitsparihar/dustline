// Original cars, lofted from cross-sections.
import * as THREE from 'three';
import { inkMat, Geo } from './ink.js';
import { CARS } from './physics.js';
import { Weight } from './weight.js';
import { carPose } from './pose.js';
import { BodyMotion } from './body_motion.js';
import { look, richMat, plainMat } from './rich.js';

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
  { name: 'Mayur S4', short: 'Mayur', kind: 'Modern sports sedan, rear-wheel drive', line: 'Calm and planted, then happy to slide on the gas.', stats: [4, 4, 2], num: '27',
    paints: [[0xe6e8ec, 0x2a2b38], [0x2f86c4, 0x23222e], [0xa8283a, 0x23222e]] },
  { name: 'Cheetal RS', short: 'Cheetal', kind: 'Low sports coupe, rear-wheel drive', line: 'Low and sharp. The tail comes round when you ask it to.', stats: [5, 2, 1], num: '86',
    paints: [[0xf08a24, 0x23222e], [0xf4f1e6, 0xc8322a], [0x2a2b38, 0x2fb0a0]] },
  { name: 'Gajraj 4x4', short: 'Gajraj', kind: 'Big double-cab pickup, four-wheel drive', line: 'Heavy and tall. Shrugs off anything on the road.', stats: [2, 3, 5], num: '09',
    paints: [[0xb5552f, 0x2a2838], [0x4f6a78, 0xe8dcc0], [0xf0ede2, 0x2f6b57]] },
];

const GLASS = 0x22304a, DARK = 0x1c1a2b, TRIM = 0x3a3850, LAMP = 0xfff2b8, TAIL = 0xff3b30;

// st: [z, [halfWidth, y] ...bottom to top]; skin closes over the top.
// steps: how many slices to draw between two sections, following a smooth curve through them.
const curve = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function between(st, i, t) { if (!t) return st[i]; const q = [st[Math.max(0, i - 1)], st[i], st[i + 1], st[Math.min(st.length - 1, i + 2)]], z = q[1][0] + (q[2][0] - q[1][0]) * t; return [z, ...q[1].slice(1).map((_, j) => [0, 1].map((k) => { const v = q.map((o) => o[j + 1][k]), lo = Math.min(v[1], v[2]), hi = Math.max(v[1], v[2]), m = (hi - lo) * 0.12; return Math.max(lo - m, Math.min(hi + m, curve(...v, t))); }))]; }
function loft(g, st, colour, steps = 1) {
  for (let i = 0; i < st.length - 1; i++) for (let n = 0; n < steps; n++) {
    const [za, ...A] = between(st, i, n / steps), [zb, ...B] = n + 1 === steps ? st[i + 1] : between(st, i, (n + 1) / steps);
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
// Both end in a small rounded edge, so light catches the shoulder line and the roof.
const S = (z, w, y0, ym, yt, tuck = 0.9) => [z, [w * 0.93, y0], [w, ym], [w * (tuck + 0.015), yt - Math.min(0.05, (yt - ym) * 0.3)], [w * tuck - 0.055, yt]];
const C = (z, wb, yb, wt, yt) => { const e = Math.min(0.055, (yt - yb) * 0.35); return [z, [wb, yb], [wt + 0.012, yt - e], [wt - 0.075, yt]]; };
// The side of the body at z: [half width, height] at the sill, the crease and the shoulder.
function side(sh, z) { const st = sh.body; let i = 0; while (i < st.length - 2 && st[i + 1][0] < z) i++; const t = Math.max(0, Math.min(1, (z - st[i][0]) / (st[i + 1][0] - st[i][0]))); return between(st, i, t).slice(1, 4); }
// A shut line down the side, following the bodywork.
function seam(g, sh, z, c) { const P = side(sh, z), w = 0.011; for (const s of [1, -1]) for (let j = 0; j < 2; j++) { const [a, b] = [P[j], P[j + 1]], x = 0.006, q = [[s * (a[0] + x), a[1], z - w], [s * (a[0] + x), a[1], z + w], [s * (b[0] + x), b[1], z + w], [s * (b[0] + x), b[1], z - w]]; s > 0 ? g.quad(q[3], q[2], q[1], q[0], c) : g.quad(...q, c); } }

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
  // Mayur: three-box sports sedan, thin lights, chrome window line, light bar across the tail
  { door: 0.885, doorY: 0.6, seams: [0.95, 0.02, -0.92], body: [S(-2.16, 0.74, 0.36, 0.62, 0.92, 0.9), S(-2.0, 0.86, 0.25, 0.6, 1.0, 0.86), S(-1.1, 0.89, 0.2, 0.58, 0.99, 0.87), S(0.3, 0.88, 0.2, 0.56, 0.94, 0.87), S(1.35, 0.89, 0.2, 0.56, 0.85, 0.84), S(1.98, 0.83, 0.24, 0.52, 0.73, 0.84), S(2.16, 0.7, 0.3, 0.48, 0.62, 0.88)],
    posts: [0.0, -0.92], cabin: [C(-1.5, 0.68, 0.98, 0.6, 1.03), C(-1.06, 0.74, 0.98, 0.57, 1.38), C(-0.3, 0.76, 0.96, 0.6, 1.45), C(0.12, 0.76, 0.94, 0.58, 1.43), C(1.0, 0.72, 0.88, 0.64, 0.92)],
    detail(g, a, b) {
      const chrome = 0xd8dce2; for (const s of [1, -1]) {
        g.box(0.4, 0.075, 0.06, s * 0.5, 0.63, 2.09, LAMP, s * 0.28).box(0.36, 0.02, 0.07, s * 0.5, 0.585, 2.1, DARK, s * 0.28).box(0.2, 0.06, 0.05, s * 0.55, 0.36, 2.12, DARK); g.box(0.02, 0.022, 1.75, s * 0.77, 0.985, -0.35, chrome).box(0.03, 0.05, 2.6, s * 0.875, 0.27, -0.1, b);
        g.box(0.36, 0.11, 0.06, s * 0.5, 0.82, -2.15, TAIL, s * 0.12).box(0.3, 0.02, 0.07, s * 0.5, 0.82, -2.16, 0xffb0a0, s * 0.12); for (const q of [0.45, 0.57]) lampAt(g, s * q, 0.32, -2.14, 0.05, chrome);
      }
      g.box(0.7, 0.03, 0.05, 0, 0.83, -2.16, TAIL).box(1.2, 0.16, 0.05, 0, 0.36, -2.13, DARK); g.box(0.6, 0.17, 0.04, 0, 0.53, 2.165, DARK).box(0.66, 0.025, 0.05, 0, 0.625, 2.16, chrome).box(0.66, 0.02, 0.05, 0, 0.44, 2.165, chrome); for (let k = 0; k < 5; k++) g.box(0.02, 0.15, 0.05, -0.22 + k * 0.11, 0.53, 2.17, chrome);
      g.box(1.3, 0.12, 0.06, 0, 0.32, 2.14, DARK).box(1.5, 0.03, 0.14, 0, 0.24, 2.16, b).box(1.36, 0.025, 0.16, 0, 1.025, -2.0, a, 0, 0.18).box(0.03, 0.06, 0.15, 0, 1.48, -0.85, a, 0, -0.3); for (const s of [1, -1]) g.box(0.025, 0.012, 1.0, s * 0.42, 0.895, 1.42, DARK, s * 0.12, 0.09);
    } },
  // Cheetal: long bonnet, short tail, ducktail spoiler, round lights set back in dark pods
  { door: 0.9, doorY: 0.52, seams: [0.55, -0.62], body: [S(-1.98, 0.74, 0.36, 0.58, 0.86, 0.9), S(-1.8, 0.89, 0.24, 0.58, 0.95, 0.84), S(-0.95, 0.93, 0.18, 0.54, 0.92, 0.84), S(0.0, 0.86, 0.17, 0.5, 0.82, 0.88), S(1.1, 0.9, 0.18, 0.5, 0.77, 0.84), S(1.8, 0.85, 0.22, 0.44, 0.64, 0.84), S(2.06, 0.68, 0.27, 0.4, 0.5, 0.9)],
    cabin: [C(-1.72, 0.62, 0.9, 0.5, 0.96), C(-0.86, 0.72, 0.9, 0.5, 1.2), C(-0.36, 0.73, 0.88, 0.52, 1.25), C(-0.08, 0.73, 0.86, 0.5, 1.22), C(0.76, 0.69, 0.81, 0.6, 0.84)],
    detail(g, a, b) {
      for (const s of [1, -1]) {
        g.box(0.36, 0.12, 0.2, s * 0.54, 0.56, 1.9, DARK, 0, 0.35); for (const q of [0.45, 0.62]) lampAt(g, s * q, 0.555, 2.0, 0.058); for (const q of [0.42, 0.6]) { lampAt(g, s * q, 0.74, -1.985, 0.085, TAIL); lampAt(g, s * q, 0.74, -1.995, 0.035, 0xffb0a0); } g.box(0.04, 0.2, 0.36, s * 0.9, 0.6, -0.62, DARK, 0, 0.2).box(0.04, 0.05, 1.9, s * 0.865, 0.22, 0, b);
        g.box(0.2, 0.02, 0.62, s * 0.36, 0.785, 1.25, DARK, 0, 0.12); lampAt(g, s * 0.16, 0.33, -2.0, 0.075, 0xc8ccd4); lampAt(g, s * 0.16, 0.33, -2.01, 0.05, DARK);
      }
      g.box(1.3, 0.17, 0.05, 0, 0.36, 2.05, DARK).box(1.6, 0.035, 0.24, 0, 0.22, 2.02, b).box(1.46, 0.05, 0.26, 0, 0.99, -1.88, a, 0, 0.42).box(1.3, 0.18, 0.05, 0, 0.36, -1.97, DARK); for (let k = 0; k < 4; k++) g.box(0.03, 0.12, 0.2, -0.45 + k * 0.3, 0.26, -1.98, TRIM); for (let k = 0; k < 4; k++) g.box(0.78, 0.02, 0.07, 0, 1.13 - k * 0.055, -1.06 - k * 0.15, DARK, 0, -0.32);
      for (const x of [0.12, -0.12]) g.box(0.1, 0.016, 0.5, x, 1.252, -0.4, b).box(0.1, 0.016, 1.15, x, 0.76, 1.42, b, 0, 0.155);
    } },
  // Gajraj: double cab, open bed with a roll hoop and spare wheel, big arches, bull bar and roof lights
  { door: 0.93, doorY: 0.86, seams: [0.98, 0.18, -0.56], posts: [0.2], flare: 1, body: [S(-2.36, 0.86, 0.6, 0.82, 1.14, 0.98), S(-2.28, 0.9, 0.56, 0.82, 1.18, 0.98), S(-0.72, 0.91, 0.52, 0.8, 1.18, 0.98), S(0.9, 0.91, 0.52, 0.8, 1.16, 0.96), S(1.1, 0.88, 0.54, 0.8, 1.14, 0.95), S(2.1, 0.86, 0.56, 0.8, 1.06, 0.93), S(2.26, 0.76, 0.6, 0.78, 0.98, 0.94)],
    cabin: [C(-0.72, 0.84, 1.17, 0.74, 1.78), C(-0.64, 0.84, 1.17, 0.74, 1.86), C(0.1, 0.85, 1.17, 0.76, 1.9), C(0.52, 0.85, 1.16, 0.74, 1.87), C(1.1, 0.82, 1.13, 0.72, 1.18)],
    detail(g, a, b) {
      g.box(1.5, 0.02, 1.46, 0, 1.195, -1.5, DARK).box(0.1, 0.09, 1.6, 0.83, 1.22, -1.52, b).box(0.1, 0.09, 1.6, -0.83, 1.22, -1.52, b).box(1.76, 0.09, 0.09, 0, 1.22, -2.3, b); for (const s of [1, -1]) {
        g.box(0.08, 0.72, 0.08, s * 0.72, 1.52, -0.98, DARK).box(0.07, 0.07, 0.95, s * 0.72, 1.56, -1.4, DARK, 0, -0.72); g.box(0.3, 0.17, 0.06, s * 0.6, 0.9, 2.22, LAMP).box(0.34, 0.21, 0.04, s * 0.6, 0.9, 2.21, DARK).box(0.14, 0.34, 0.05, s * 0.77, 0.94, -2.35, TAIL); g.box(0.14, 0.07, 1.7, s * 0.98, 0.5, 0.12, DARK).box(0.07, 0.3, 0.07, s * 0.5, 0.74, 2.42, DARK); lampAt(g, s * 0.28, 2.0, 0.42, 0.085); lampAt(g, s * 0.52, 2.0, 0.42, 0.085); g.box(0.1, 0.3, 0.05, s * 0.86, 0.5, -1.98, DARK);
      }
      g.box(1.52, 0.08, 0.08, 0, 1.88, -0.98, DARK).box(1.36, 0.05, 0.06, 0, 1.93, 0.4, DARK).box(1.2, 0.07, 0.07, 0, 0.88, 2.44, DARK).box(1.76, 0.2, 0.2, 0, 0.6, 2.32, TRIM).box(1.7, 0.16, 0.14, 0, 0.6, -2.42, TRIM); g.box(0.8, 0.24, 0.04, 0, 0.88, 2.265, DARK); for (let k = 0; k < 3; k++) g.box(0.74, 0.035, 0.05, 0, 0.81 + k * 0.075, 2.28, 0xd8dce2);
      g.add(new THREE.CylinderGeometry(0.4, 0.4, 0.24, 16), DARK, M(0, 1.36, -1.25, 0, 0)).add(new THREE.CylinderGeometry(0.22, 0.22, 0.26, 12), 0xd8dce2, M(0, 1.36, -1.25)).box(0.7, 0.34, 0.5, 0.3, 1.38, -1.95, 0xb9794a).box(0.4, 0.26, 0.4, -0.42, 1.34, -1.95, b).box(0.9, 0.05, 0.6, 0, 1.13, 1.62, b, 0, 0.075);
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

// Small things every car has: shut lines, door handles, fuel flap and number plates.
function extras(g, sh, a) {
  const line = new THREE.Color(a).multiplyScalar(0.55).getHex(), S0 = sh.seams || [0.5, -0.55], n = sh.body.length, zb = sh.body[0][0], zf = sh.body[n - 1][0]; for (const z of S0) seam(g, sh, z, line);
  // Posts between the side windows.
  for (const z of sh.posts || []) { const c = sh.cabin; let i = 0; while (i < c.length - 2 && c[i + 1][0] < z) i++; const t = (z - c[i][0]) / (c[i + 1][0] - c[i][0]), P = [1, 2].map((j) => [0, 1].map((k) => c[i][j][k] + (c[i + 1][j][k] - c[i][j][k]) * t)); for (const s of [1, -1]) { const q = [[s * (P[0][0] + 0.01), P[0][1], z - 0.045], [s * (P[0][0] + 0.01), P[0][1], z + 0.045], [s * (P[1][0] + 0.01), P[1][1], z + 0.035], [s * (P[1][0] + 0.01), P[1][1], z - 0.035]]; s > 0 ? g.quad(q[3], q[2], q[1], q[0], DARK) : g.quad(...q, DARK); } }
  for (const z of S0.slice(1)) { const P = side(sh, z + 0.16); for (const s of [1, -1]) g.box(0.035, 0.035, 0.17, s * (P[1][0] * 0.4 + P[2][0] * 0.6 + 0.012), P[1][1] * 0.35 + P[2][1] * 0.65, z + 0.16, 0xd8dce2); } const F = side(sh, zb + 0.55); g.box(0.02, 0.13, 0.14, F[1][0] * 0.5 + F[2][0] * 0.5 + 0.004, (F[1][1] + F[2][1]) / 2, zb + 0.55, line);
  for (const [z, y] of [[zf + 0.075, sh.body[n - 1][1][1] + 0.1], [zb - 0.075, sh.body[0][1][1] + 0.14]]) { const d = Math.sign(z); g.box(0.46, 0.12, 0.02, 0, y, z + d * 0.05, 0xfaf8f0).box(0.07, 0.12, 0.022, -d * 0.19, y, z + d * 0.051, 0x2f5fb0); for (let k = 0; k < 5; k++) g.box(0.035, 0.065, 0.022, -d * (0.1 - k * 0.06), y, z + d * 0.052, DARK); }
}
// lamps: 0 to 1, how bright the lights burn. Leave it out for the classic look.
export function buildCar(i, paint, ghost = false, lamps = null) {
  const spec = CARS[i], info = GARAGE[i], shape = info.body ?? i, sh = SHAPES[shape], [a, b] = info.paints[paint] || info.paints[0];
  const g = new Geo();
  loft(g, sh.body, (st, j, top) => (j === 0 && !top ? (sh.sill ? a : b) : a), 4);
  const ends = (st) => st === 0 || st === sh.cabin.length - 2; loft(g, sh.cabin, (st, j, top) => (top ? (ends(st) ? GLASS : a) : j === 0 ? GLASS : a));
  extras(g, sh, a);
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
    g.add(new THREE.CylinderGeometry(R + 0.075, R + 0.075, 0.1, 20, 1, false), DARK, M(s * (half - 0.0), R, z, 0, Math.PI / 2));
    g.add(new THREE.TorusGeometry(R + 0.09, sh.flare ? 0.075 : 0.045, 6, 18, Math.PI), shape === 0 || shape === 2 || sh.flare ? TRIM : a, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * (half + 0.07), R, z));
    g.box(0.2, 0.22, 0.02, s * half, 0.2, z - R - 0.1, b);
  }
  for (const s of [1, -1]) g.box(0.13, 0.09, 0.09, s * (sh.cabin[3][1][0] + 0.12), sh.cabin[3][1][1] + 0.08, sh.cabin[3][0] + 0.2, a);
  const geo = g.build();
  const root = new THREE.Group(), chassis = new THREE.Group(), body = new THREE.Group(); root.add(chassis); chassis.add(body); chassis.rotation.order = 'YXZ';
  const mat = ghost ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false }) : lamps === null ? inkMat({ side: THREE.DoubleSide }) : richMat('CAR', { side: THREE.DoubleSide, uniforms: { uPaintA: { value: new THREE.Color(a) }, uPaintB: { value: new THREE.Color(b) }, uLit: { value: lamps }, uBrake: { value: 0 } } });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.z = mid; body.add(mesh);
  const wheels = [];
  if (!ghost) {
    mesh.castShadow = true; mesh.receiveShadow = true;
    const line = new THREE.Mesh(hull(geo, 0.03), new THREE.MeshBasicMaterial({ color: 0x17142a, side: THREE.BackSide })); line.position.z = mid; body.add(line);
    const pm = new THREE.MeshBasicMaterial({ map: plate(info.num, 0xf7f1df, 0x1c1a2b), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const s of [1, -1]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.23, 20), pm); const w = sh.door; d.position.set(s * (w + 0.02), sh.doorY || 0.55, mid - 0.12); d.rotation.y = (s * Math.PI) / 2; body.add(d); }
  }
  // Wheel: tyre with a shoulder, bright rim, and spokes over a dark well. Each car has its own pattern.
  const wg = new Geo(), rim = [0xf1ead6, 0xd8d6cc, 0xe8e2d2, 0xe8eaee, 0xf5c945, 0xdfe3e8, 0xb9a06a, 0xcfd3d8][shape] ?? 0xe8eaee, many = [4, 0, 6, 5, 6, 5, 10, 6][shape] ?? 5, r0 = R * 0.7; wg.add(new THREE.CylinderGeometry(R, R, 0.17, 22), DARK, M(0, 0, 0, 0, Math.PI / 2)).add(new THREE.CylinderGeometry(R * 0.93, R * 0.93, 0.212, 22), 0x2a2838, M(0, 0, 0, 0, Math.PI / 2)).add(new THREE.CylinderGeometry(r0, r0, 0.222, 20), rim, M(0, 0, 0, 0, Math.PI / 2)).add(new THREE.CylinderGeometry(r0 * 0.88, r0 * 0.88, 0.226, 20), many ? 0x35334a : rim, M(0, 0, 0, 0, Math.PI / 2));
  if (many) for (const s of [1, -1]) for (let k = 0; k < many; k++) { const q = (k / many) * Math.PI * 2; wg.box(0.02, r0 * 0.86, r0 * (many > 8 ? 0.13 : 0.24), s * 0.116, Math.cos(q) * r0 * 0.47, Math.sin(q) * r0 * 0.47, rim, 0, q); } wg.add(new THREE.CylinderGeometry(r0 * 0.24, r0 * 0.24, 0.246, 10), many ? rim : a, M(0, 0, 0, 0, Math.PI / 2));
  const wgeo = wg.build();
  for (const [sx, z] of [[1, zf], [-1, zf], [1, zr], [-1, zr]]) {
    const piv = new THREE.Group(); piv.position.set(sx * (half + 0.02), R, z); piv.rotation.order = 'YXZ';
    const w = new THREE.Mesh(wgeo, mat); w.castShadow = !ghost; piv.add(w); chassis.add(piv); wheels.push(piv);
  }
  return { root, chassis, body, wheels, spec, lights: lamps === null || ghost ? null : shine(geo, mat, body, chassis, mid, spec, lamps) };
}
// Glowing lamps, brake lights and a soft shadow under the car, for the richer look.
function shine(geo, mat, body, chassis, mid, spec, lamps) {
  const P = geo.attributes.position, C = geo.attributes.color, spots = {}, is = (i, c) => Math.abs(C.getX(i) - c.r) + Math.abs(C.getY(i) - c.g) + Math.abs(C.getZ(i) - c.b) < 0.01, H = new THREE.Color(LAMP), R = new THREE.Color(TAIL);
  for (let i = 0; i < P.count; i++) { const k = is(i, R) ? 't' : is(i, H) ? 'h' : ''; if (!k || Math.abs(P.getX(i)) < 0.2) continue; const s = (spots[k + (P.getX(i) > 0 ? 1 : 0)] ||= [0, 0, 0, 0]); s[0] += P.getX(i); s[1] += P.getY(i); s[2] += P.getZ(i); s[3]++; }
  const glow = (c, v) => plainMat({ c: { value: new THREE.Vector3(...c) }, power: { value: v } }, 'varying vec2 u; void main(){ u = position.xy*2.; vec4 e = modelViewMatrix*vec4(0.,0.,0.,1.); gl_Position = projectionMatrix*vec4(e.xy+position.xy*length(modelMatrix[0].xyz),e.z+.3,1.); }', 'varying vec2 u; uniform vec3 c; uniform float power; void main(){ gl_FragColor = vec4(c*pow(max(1.-length(u),0.),2.2)*power,1.); }', { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const tail = glow([1, 0.15, 0.08], 0), head = glow([1, 0.9, 0.65], lamps * 0.8), tails = [];
  for (const [k, [x, y, z, n]] of Object.entries(spots)) { const front = k[0] === 'h'; if (front && !lamps) continue; const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), front ? head : tail); m.scale.setScalar(front ? 1.1 : 0.55); m.position.set(x / n, y / n, z / n + mid + (front ? 0.08 : -0.08)); body.add(m); if (!front) tails.push(m); }
  const under = new THREE.Mesh(new THREE.PlaneGeometry(spec.track + 1, spec.wheelbase + 2).rotateX(-Math.PI / 2), plainMat({}, 'varying vec2 u; void main(){ u = abs(uv*2.-1.); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', 'varying vec2 u; void main(){ gl_FragColor = vec4(.05,.05,.1,.5*(1.-smoothstep(0.,1.,length(max(u-vec2(.45,.55),0.)/vec2(.55,.45))))); }', { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  under.position.set(0, 0.06, mid); under.renderOrder = -1; chassis.add(under); let on = 0;
  return { brake(v, dt) { on += Math.max(-dt * 10, Math.min(dt * 10, (v > 0.1 ? 1 : 0) - on)); mat.userData.own.uBrake.value = on; tail.uniforms.power.value = on * 0.45 + lamps * 0.3; for (const m of tails) m.visible = on + lamps > 0; } };
}
// Place the model from simulation state. dt smooths the suspension; leave it out to snap into place.
export function poseCar(m, c, dt = 0) {
  if (c.plus) return (m.motion ||= new BodyMotion()).pose(m, c, dt);
  const p = carPose(c), k = dt ? 1 - Math.exp(-dt * 22) : 1, b = (m.weight ||= new Weight(c.spec)); if (!dt) b.reset(); b.update(c, [p.leanP, p.leanR], dt);
  m.root.position.set(c.x, p.y, c.z); m.root.rotation.set(0, c.yaw, 0); m.chassis.rotation.set(-p.pitch, 0, p.roll);
  m.body.rotation.set(-b.pitch, 0, b.roll); m.body.position.y = b.heave;
  c.wheels.forEach((w, i) => { const q = m.wheels[i]; q.position.y += (c.spec.radius + p.travel[i] - q.position.y) * k; q.rotation.order = 'YXZ'; q.rotation.set(w.spin, w.front ? c.steer : 0, 0); });
}
