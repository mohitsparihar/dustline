import { Exact as Math } from './exact.js';
import { fbm, noise } from './noise.js';
import { guide, calm } from './drift.js';
import { SURFACES, GRIP } from './legacy/physics33.js';
import ROUTES from './routes.json' with { type: 'json' };
export const DS = 2;
export const TUNNEL = 1, BRIDGE = 2;
const LEAD = 30, OUT = 70;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const blur = (arr, r) => arr.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - r); j <= Math.min(arr.length - 1, i + r); j++) { s += arr[j]; n++; } return s / n; });
const bytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

// A stage built from a real road line and real terrain heights. +Z is north, -X is east.
export class Track {
  constructor(stage) {
    this.stage = stage; const r = (this.route = stage.routeData || ROUTES[stage.route]);
    this.w = stage.width / 2; this.blend0 = stage.blend0 ?? 1.5; this.blend = stage.blend ?? 11.5;
    const n = (this.n = r.x.length); this.length = n * DS;
    this.x = Float64Array.from(r.x, (v) => v / 100); this.z = Float64Array.from(r.z, (v) => v / 100);
    this.y = Float64Array.from(r.y, (v, i) => v / 100 + (stage.bumps || 0) * fbm(i * 0.11, 3.3) * smooth(20, 40, i) + (stage.waves ? stage.waves * Math.sin(i * 0.061) * Math.sin(i * 0.017 + 1) * smooth(20, 60, i) : 0));
    let a = [], p = 0;
    for (let i = 0; i < n; i++) { const u = Math.max(0, i - 1), v = Math.min(n - 1, i + 1); let h = Math.atan2(this.x[v] - this.x[u], this.z[v] - this.z[u]); while (h - p > Math.PI) h -= 2 * Math.PI; while (h - p < -Math.PI) h += 2 * Math.PI; a.push(h); p = h; }
    this.a = Float64Array.from(blur(a, 1));
    this.k = blur(a.map((h, i) => (a[Math.min(n - 1, i + 1)] - a[Math.max(0, i - 1)]) / (2 * DS)), 2);
    this.patch = new Uint8Array(n); if (stage.patch) for (let i = 40; i < n; i++) this.patch[i] = noise(i * stage.patch.freq, 4.7) > stage.patch.over ? 1 : 0;
    this.mix = stage.mix ? Array.from({ length: n }, (_, i) => stage.mix(i)) : null;
    this.start = LEAD - 6; this.finish = this.length - OUT; this.hint = 0;
    // Tunnels and bridges: [kind, first point, last point]. span holds the kind at each point, deep how far inside it is.
    this.spans = (r.spans || []).map(([kind, a, b]) => ({ kind: kind === 'tunnel' ? TUNNEL : BRIDGE, a, b })); this.span = null; this.sea = r.sea ?? null;
    if (this.spans.length) { this.span = new Uint8Array(n); this.deep = new Float32Array(n); for (const s of this.spans) for (let i = s.a; i <= s.b; i++) { this.span[i] = s.kind; this.deep[i] = Math.min(i - s.a, s.b - i) * DS; } }
    this.findNotes(); this.ready = false;
  }
  // Metres out to sea at a place; negative on land.
  offshore(x, z) { const m = this.route.shore; return grid(this.S, m.nx, m.nz, (x - m.x) / m.c, (z - m.z) / m.c); }
  // Keeps a camera inside the tunnel the car is in or near. Moves p in place.
  shelter(p) {
    if (!this.span) return p; const q = this.nearest(p.x, p.z, this.hint, 24); let near = false; for (let d = -6; d <= 6; d += 3) if (this.span[Math.max(0, Math.min(this.n - 1, q.i + d))] === TUNNEL) near = true; if (!near) return p;
    const lim = this.w - 0.6, over = Math.abs(q.left) - lim; if (over > 0) { const g = -Math.sign(q.left) * over; p.x += Math.cos(this.a[q.i]) * g; p.z -= Math.sin(this.a[q.i]) * g; } p.y = Math.min(Math.max(p.y, q.h + 1.2), q.h + 5); return p;
  }
  // Corner calls read from the road's own curvature.
  findNotes() {
    this.notes = []; const K = blur(this.k, 3); let i = 0;
    while (i < this.n) {
      if (Math.abs(K[i]) < 1 / 170) { i++; continue; }
      const sg = Math.sign(K[i]), s = i; let ang = 0, mx = 0, gap = 0, e = i;
      while (i < this.n && gap < 5) { if (Math.sign(K[i]) === sg && Math.abs(K[i]) >= 1 / 170) { ang += Math.abs(K[i]) * DS; mx = Math.max(mx, Math.abs(K[i])); gap = 0; e = i; } else { gap++; if (Math.sign(K[i]) !== sg && Math.abs(K[i]) > 1 / 170) break; } i++; }
      const deg = (ang * 180) / Math.PI, r = 1 / mx; if (deg < 16) continue;
      this.notes.push({ s: s * DS, end: (e + 1) * DS, dir: -sg, deg, grade: deg > 125 && r < 24 ? 0 : r < 17 ? 1 : r < 27 ? 2 : r < 45 ? 3 : r < 75 ? 4 : r < 115 ? 5 : 6 });
    }
  }
  // Heavy terrain work happens only when a stage is opened.
  prepare() {
    if (this.ready) return this; const d = this.route.dem, raw = d.d ? new Int16Array(bytes(d.d).buffer) : new Int16Array(d.nx * d.nz), D = (this.D = new Float32Array(raw.length));
    let v = 0; for (let i = 0; i < raw.length; i++) { v = i % d.nx ? (v + raw[i]) | 0 : raw[i]; D[i] = v / 4; }
    const C = (this.cell = 6), pad = 150; this.minX = Math.min(...this.x) - pad; this.minZ = Math.min(...this.z) - pad;
    this.nx = Math.ceil((Math.max(...this.x) + pad - this.minX) / C) + 1; this.nz = Math.ceil((Math.max(...this.z) + pad - this.minZ) / C) + 1;
    if (this.route.shore) this.S = Float32Array.from(new Int8Array(bytes(this.route.shore.d).buffer), (v) => v * 2);
    const N = this.nx * this.nz; this.far = new Float32Array(N); this.dist = new Float32Array(N).fill(1e9); const sw = new Float32Array(N), sh = new Float32Array(N), R = 25, st = this.stage;
    for (let q = 0; q < this.n; q += 2) {
      const cx = (this.x[q] - this.minX) / C, cz = (this.z[q] - this.minZ) / C, df = (this.y[q] - this.dem(this.x[q], this.z[q])) * (this.span && this.span[q] ? 1 - smooth(0, 40, this.deep[q]) : 1), i0 = Math.max(0, Math.ceil(cx - R)), i1 = Math.min(this.nx - 1, Math.floor(cx + R));
      for (let j = Math.max(0, Math.ceil(cz - R)); j <= Math.min(this.nz - 1, Math.floor(cz + R)); j++) for (let i = i0; i <= i1; i++) { const d2 = ((i - cx) * (i - cx) + (j - cz) * (j - cz)) * C * C, id = j * this.nx + i, w = 1 / ((d2 + 60) * (d2 + 60)); sw[id] += w; sh[id] += w * df; if (d2 < this.dist[id]) this.dist[id] = d2; }
    }
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const id = j * this.nx + i, x = this.minX + i * C, z = this.minZ + j * C, ds = (this.dist[id] = Math.sqrt(this.dist[id])); this.far[id] = this.dem(x, z) + (sw[id] ? (sh[id] / sw[id]) * (1 - smooth(50, 145, ds)) : 0) + st.land(x, z, ds - this.w, fbm); }
    // Beside a bay the sea starts right behind the promenade; the height data is too coarse to show it. shore: [side, up to which road point].
    if (st.shore) for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const id = j * this.nx + i, x = this.minX + i * C, z = this.minZ + j * C, ds = this.dist[id]; if (ds > 900 || ds < this.w + 9) continue; const q = this.nearest(x, z); if (q.left * st.shore[0] > 0 && q.i < st.shore[1]) { const t = smooth(this.w + 9, this.w + 17, ds); this.far[id] = this.far[id] * (1 - t) - (this.route.base + 2) * t; } }
    if (this.S) this.cutShore();
    if (this.span) this.carve();
    this.ready = true;
    // Parapets where the ground falls away.
    this.wall = [new Uint8Array(this.n), new Uint8Array(this.n)];
    if (st.walled) { this.wall[0].fill(1); this.wall[1].fill(1); } // streets: kerbs and house fronts all the way
    if (st.walls) for (const s of [0, 1]) { const raw2 = new Uint8Array(this.n); for (let i = 0; i < this.n; i++) { const o = (s ? -1 : 1) * (this.w + this.blend0 + this.blend * 0.75), x = this.x[i] + Math.cos(this.a[i]) * o, z = this.z[i] - Math.sin(this.a[i]) * o; raw2[i] = this.y[i] - this.farHeight(x, z) > st.walls ? 1 : 0; }
      for (let i = 0; i < this.n; i++) { let c = 0; for (let j = Math.max(0, i - 4); j <= Math.min(this.n - 1, i + 4); j++) c += raw2[j]; this.wall[s][i] = c > 4 ? 1 : 0; } }
    if (this.span) for (let i = 0; i < this.n; i++) if (this.span[i]) this.wall[0][i] = this.wall[1][i] = 1;
    return this;
  }
  // Land stays above the water and the sea bed below it.
  cutShore() { for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const id = j * this.nx + i, d = this.offshore(this.minX + i * this.cell, this.minZ + j * this.cell); this.far[id] = d > 0 ? this.sea - Math.min(14, 0.6 + d * 0.3) : Math.max(this.far[id], this.sea + 1.2 + Math.min(2, -d * 0.1)); } }
  // Hills close over tunnels and the ground falls away under bridges.
  carve() {
    const near = new Int32Array(this.nx * this.nz).fill(-1), best = new Float32Array(near.length).fill(1e9), C = this.cell, R = 12;
    for (let q = 0; q < this.n; q += 2) { const cx = (this.x[q] - this.minX) / C, cz = (this.z[q] - this.minZ) / C; for (let j = Math.max(0, Math.ceil(cz - R)); j <= Math.min(this.nz - 1, Math.floor(cz + R)); j++) for (let i = Math.max(0, Math.ceil(cx - R)); i <= Math.min(this.nx - 1, Math.floor(cx + R)); i++) { const d2 = (i - cx) * (i - cx) + (j - cz) * (j - cz), id = j * this.nx + i; if (d2 < best[id]) { best[id] = d2; near[id] = q; } } }
    for (let id = 0; id < near.length; id++) { const q = near[id]; if (q < 0 || !this.span[q]) continue; const d = Math.sqrt(best[id]) * C, y = this.y[q], k = this.deep[q];
      if (this.span[q] === TUNNEL) { const roof = y + 13 + Math.min(10, k * 0.15) - Math.max(0, d - 18) * 0.9; if (roof > this.far[id]) this.far[id] += (roof - this.far[id]) * smooth(0, 14, k); }
      else { const low = y - Math.min(12, 3 + k * 0.6); if (this.far[id] > low) this.far[id] += (low - this.far[id]) * (1 - smooth(this.w + 8, this.w + 40, d)) * smooth(0, 10, k); } }
  }
  dem(x, z) { const d = this.route.dem; return grid(this.D, d.nx, d.nz, (x - d.x) / d.c, (z - d.z) / d.c); }
  farHeight(x, z) { return grid(this.far, this.nx, this.nz, (x - this.minX) / this.cell, (z - this.minZ) / this.cell); }

  nearest(x, z, hint = -1, span = 14) {
    let lo = 0, hi = this.n - 1, step = 1; if (hint >= 0) { lo = Math.max(0, hint - span); hi = Math.min(this.n - 1, hint + span); } else step = 6;
    let bi = lo, bd = 1e18; const scan = (a, b, s) => { for (let i = a; i <= b; i += s) { const u = x - this.x[i], v = z - this.z[i], d = u * u + v * v; if (d < bd) { bd = d; bi = i; } } };
    scan(lo, hi, step); if (step > 1) scan(Math.max(0, bi - 6), Math.min(this.n - 1, bi + 6), 1);
    const sa = Math.sin(this.a[bi]), ca = Math.cos(this.a[bi]), dx = x - this.x[bi], dz = z - this.z[bi], along = Math.min(DS, Math.max(-DS, dx * sa + dz * ca)), left = dx * ca - dz * sa, o = Math.min(this.n - 1, Math.max(0, bi + (along >= 0 ? 1 : -1)));
    return { i: bi, s: bi * DS + along, left, d: Math.sqrt(bd), h: this.y[bi] + ((this.y[o] - this.y[bi]) * Math.abs(along)) / DS };
  }
  landT(off) { return smooth(this.w + this.blend0, this.w + this.blend0 + this.blend, off); }
  ground(x, z) {
    let q = this.nearest(x, z, this.hint); if (q.d > this.w + 25) q = this.nearest(x, z, this.hint, 45); this.hint = q.i;
    const off = Math.abs(q.left) > q.d + 2 ? q.d : Math.abs(q.left), t = this.span && this.span[q.i] ? 0 : this.landT(off), st = this.stage; // level with the road in tunnels and on bridges
    return { h: t > 0 ? q.h * (1 - t) + this.farHeight(x, z) * t : q.h, surface: off < this.w + 0.3 ? (this.mix ? this.mix[q.i] : this.patch[q.i] ? st.patch.surface : st.surface) : st.off, q };
  }
  // Keeps a car inside the parapet. Returns impact speed.
  fence(car, hint) {
    if (car.contact) return this.barrier(car, hint);
    const q = this.nearest(car.x, car.z, hint), s = q.left > 0 ? 0 : 1, lim = this.w + 1.0 - 0.75, over = Math.abs(q.left) - lim;
    if (over <= 0 || over > 3 || !this.wall[s][q.i]) return 0;
    const g = q.left > 0 ? -1 : 1, nx = Math.cos(this.a[q.i]) * g, nz = -Math.sin(this.a[q.i]) * g; car.x += nx * over; car.z += nz * over;
    const vn = car.vx * nx + car.vz * nz; if (vn >= 0) return 0; car.vx -= nx * vn * 1.2; car.vz -= nz * vn * 1.2; const f = 1 - Math.min(0.12, -vn * 0.012); car.vx *= f; car.vz *= f;
    let e = this.a[q.i] - car.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); if (Math.abs(e) < 1.3) car.yawRate += e * Math.min(1, -vn * 0.25); return -vn;
  }
  // The same parapet for a car with a real body: whichever corners reach it are pushed back.
  barrier(car, hint) {
    const q = this.nearest(car.x, car.z, hint), s = q.left > 0 ? 0 : 1; if (!this.wall[s][q.i] || car.y - q.h > 1.6) return 0;
    const g = s ? -1 : 1, lx = Math.cos(this.a[q.i]) * g, lz = -Math.sin(this.a[q.i]) * g, lim = this.w + 0.94, B = car.box; let hit = 0;
    for (const [l, f] of [[B.side, B.front], [-B.side, B.front], [B.side, B.back], [-B.side, B.back]]) { const [x, z] = car.point(l, f), over = (x - this.x[q.i]) * lx + (z - this.z[q.i]) * lz - lim; if (over > 0 && over < 4) hit = Math.max(hit, car.contact(l, f, -lx, -lz, over)); }
    if (hit > 0 && car.how.wall) { let e = this.a[q.i] - car.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); if (Math.abs(e) < 1.3) car.yawRate += e * car.how.wall * Math.min(1, hit * 0.25); }
    return hit;
  }
  pose(s) { const i = Math.min(this.n - 1, Math.max(0, Math.round(s / DS))); return { x: this.x[i], y: this.y[i], z: this.z[i], a: this.a[i] }; }
  nextNote(s) { return this.notes.find((n) => n.end - 6 > s) || null; }
}
function grid(F, nx, nz, u, v) { u = Math.min(nx - 1.001, Math.max(0, u)); v = Math.min(nz - 1.001, Math.max(0, v)); const i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * nx + i; return (F[q] * (1 - f) + F[q + 1] * f) * (1 - g) + (F[q + nx] * (1 - f) + F[q + nx + 1] * f) * g; }

// Simple driver used by tests and target times.
// M is the physics the car runs on, so the driver knows how much grip it really has.
export function autopilot(track, car, skill = 0.85, M = { SURFACES, GRIP }) {
  const q = track.nearest(car.x, car.z, track.hint), v = Math.max(3, car.speed), look = track.pose(q.s + 3.5 + v * 0.42), want = Math.atan2(look.x - car.x, look.z - car.z);
  let err = want - car.yaw - (car.how && car.how.flow ? 0.6 * car.driftAngle : 0); // in Flow, go by where the car is heading as well as its nose
  err = Math.atan2(Math.sin(err), Math.cos(err)); const st = track.stage, g = car.gripOn ? 1 : Math.min(...car.spec.grip);
  let lim = 60;
  for (let d = 0; d < 240; d += 4) { const i = Math.min(track.n - 1, Math.round((q.s + d) / DS)), sur = track.mix ? track.mix[i] : track.patch[i] ? st.patch.surface : st.surface, mu = (car.gripOn ? car.gripOn(sur) : M.SURFACES[sur].mu * M.GRIP * g) * 0.92 * skill, k = Math.abs(track.k[i]); lim = Math.min(lim, Math.sqrt((mu * 9.81) / Math.max(k, 1e-4) + 2 * mu * 0.6 * 9.81 * d)); }
  const dv = lim - car.speed;
  if (car.slide && car.slide.mode === 1) { let e = want - car.yaw - car.driftAngle; e = Math.atan2(Math.sin(e), Math.cos(e)); return guide(car, e, 3.5 + v * 0.42, track.k[Math.min(track.n - 1, Math.round((q.s + 8) / DS))], lim - car.speed); }
  if (car.slide) return calm({ steer: Math.max(-1, Math.min(1, -(err * 2.6 - car.yawRate * 0.12))), gas: dv > 0 ? Math.min(1, dv * 0.5) * (Math.abs(car.driftAngle) > 0.16 ? 0.25 : 1) : 0, brake: dv < -1 ? Math.min(1, -dv * 0.25) : 0, hand: 0 }, car.slide);
  return { steer: Math.max(-1, Math.min(1, -(err * 2.6 - car.yawRate * 0.12))), gas: dv > 0 ? Math.min(1, dv * 0.5) * (Math.abs(car.driftAngle) > 0.16 ? 0.25 : 1) : 0, brake: dv < -1 ? Math.min(1, -dv * 0.25) : 0, hand: 0 };
}
