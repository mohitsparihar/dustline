// The free-roam city: an original place with a gate to every road. Here are its streets, its ground and what is solid. It answers
// the same questions as a Track, so the same car, camera and rules drive in it. No drawing (cityworld.js does that).
import { Exact as Math } from './exact.js';
import { rng } from './noise.js';
export const HALF = 6.5, PAVE = 3; // half a street, and the pavement beside it, in metres
const D = Math.PI / 180, STEP = 3, CELL = 12, REACH = 16, RING = 430, G = 115, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const HILL = { x: 520, z: 560, r: 230, h: 38 }, YARD = { x: 172.5, z: -57.5, w: 47 }, SHORE = -590; // +z is north and -x is east, as on every road
const line = (ax, az, bx, bz) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / STEP)); return Array.from({ length: n + 1 }, (_, i) => [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]); };
const arc = (cx, cz, r0, r1, a0, a1) => { const n = Math.max(2, Math.round((Math.abs(a1 - a0) * D * (r0 + r1)) / 2 / STEP)); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = (a0 + (a1 - a0) * t) * D, r = r0 + (r1 - r0) * t; return [cx + Math.sin(a) * r, cz + Math.cos(a) * r]; }); };
const land = (x, z) => { const d = Math.hypot(x - HILL.x, z - HILL.z) / HILL.r; return d < 1 ? HILL.h * (1 - smooth(0.12, 1, d)) : 0; };

function streets() {
  const l = [{ name: 'Ring Road', pts: arc(0, 0, RING, RING, 0, 360), loop: true }];
  for (let k = -2; k <= 2; k++) l.push({ name: 'Street', pts: line(k * G, -2 * G, k * G, 2 * G) }, { name: 'Street', pts: line(-2 * G, k * G, 2 * G, k * G) });
  for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) l.push({ name: 'Avenue', pts: line(x * 2 * G, z * 2 * G, x * RING, z * RING) });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) l.push({ name: 'Avenue', pts: line(x * 2 * G, z * 2 * G, x * RING * Math.sin(45 * D), z * RING * Math.sin(45 * D)) });
  // The hill road winds up from the ring to a viewpoint; the sea road runs along the beach.
  const out = Math.atan2(HILL.x, HILL.z) / D, foot = [Math.sin(out * D) * RING, Math.cos(out * D) * RING], a = 180 + out, first = arc(HILL.x, HILL.z, 218, 26, a, a + 660); l.push({ name: 'Hill road', pts: [...line(foot[0], foot[1], first[0][0], first[0][1]).slice(0, -1), ...first] });
  l.push({ name: 'Sea road', pts: [...line(-301, -307, -330, -430), ...arc(-240, -430, 90, 90, -90, -180).slice(1), ...line(-240, -520, 240, -520).slice(1), ...arc(240, -430, 90, 90, 180, 90).slice(1), ...line(330, -430, 301, -307).slice(1)] });
  return l;
}
// Where the gates stand: around the outside of the ring, roads of one kind side by side.
const KINDS = [['coast', 'streets'], ['desert', 'circuit'], ['tea', 'ghat', 'plateau', 'trail'], ['boulders', 'sikkim'], ['highdesert', 'ladakh', 'cliff', 'pass'], ['woodland']];
const GAP = 6; // degrees
export function gatesFor(stages) {
  const rank = (s) => { const k = KINDS.findIndex((g) => g.includes(s.scenery)); return k < 0 ? 9 : k; }, list = [...stages].sort((a, b) => rank(a) - rank(b) || a.level - b.level || (a.id < b.id ? -1 : 1)), avoid = Math.atan2(HILL.x, HILL.z) / D, from = avoid + 17, room = 326;
  // Two gaps for the sea road, where it leaves the ring: wide enough that no gate post stands in it.
  return list.map((s, i) => { let a = from + (room * (i + 0.5)) / list.length; for (const g of [135.6, 224.4]) { const d = ((a - g + 540) % 360) - 180; if (Math.abs(d) < GAP) a += d < 0 ? -(GAP - Math.abs(d)) : GAP - Math.abs(d); } const r = RING + HALF + 26, sx = Math.sin(a * D), sz = Math.cos(a * D); return { id: s.id, stage: s, x: sx * r, z: sz * r, yaw: a * D, foot: [sx * RING, sz * RING] }; });
}

export class City {
  constructor(stages) {
    this.w = HALF; this.city = true; this.start = 0; this.hint = 0; this.notes = []; this.patch = null; this.mix = null; this.gates = gatesFor(stages); this.streets = streets();
    for (const g of this.gates) this.streets.push({ name: '', gate: g, pts: line(g.foot[0], g.foot[1], g.x + Math.sin(g.yaw) * 6, g.z + Math.cos(g.yaw) * 6) });
    // All street points in one list, found again through a coarse grid.
    const X = [], Z = [], A = [], S = []; this.streets.forEach((s, k) => { s.from = X.length; s.pts.forEach(([x, z], i) => { const p = s.pts[Math.max(0, i - 1)], q = s.pts[Math.min(s.pts.length - 1, i + 1)]; X.push(x); Z.push(z); A.push(Math.atan2(q[0] - p[0], q[1] - p[1])); S.push(k); }); s.to = X.length; });
    this.x = Float64Array.from(X); this.z = Float64Array.from(Z); this.a = Float64Array.from(A); this.of = S; this.n = X.length; this.y = Float64Array.from(X, (x, i) => land(x, Z[i])); this.k = new Float64Array(this.n).fill(1 / 57); this.length = this.n * STEP; this.finish = 1e9;
    this.cells = new Map(); for (let i = 0; i < this.n; i++) { const a = Math.floor((X[i] - REACH) / CELL), b = Math.floor((X[i] + REACH) / CELL), c = Math.floor((Z[i] - REACH) / CELL), d = Math.floor((Z[i] + REACH) / CELL); for (let u = a; u <= b; u++) for (let v = c; v <= d; v++) { const k = u * 4096 + v; (this.cells.get(k) || this.cells.set(k, []).get(k)).push(i); } }
    this.stage = { id: 'city', name: 'Dustline City', lab: 'city', surface: 'tarmac', off: 'grass', surfaceName: 'City streets', width: HALF * 2, level: 1, tight: false, scenery: 'city', base: 'city', sights: [],
      colors: { sky: 0x5fa8cf, sky2: 0xffe2b4, sun: 0xfff0c4, ink: 0x2b2a55, road: 0x666a76, rut: 0x5e626e, edge: 0xf5f1e4, lands: [0x86b357, 0x76a34d, 0x98bf62, 0xc9b48a], dust: 0xdccfb0, sea: 0x3d86ab }, light: [0.55, 0.62, -0.4], tint: 0xfff2d8, fog: [260, 2600] };
    // Landmarks, with the ground they take up: along their own depth (away from the face) and width.
    this.marks = [{ shape: 'lighthouse', x: 372, z: -500, turn: Math.PI, w: 12, d: 13 }, { shape: 'resthouse', x: HILL.x - 4, z: HILL.z, turn: 0, w: 12, d: 23 }];
    this.buildings = this.blocks(); for (const m of this.marks) this.buildings.push({ x: m.x + Math.cos(m.turn) * m.w / 2, z: m.z - Math.sin(m.turn) * m.w / 2, w: m.w, d: m.d, h: 8, kind: 'mark', turn: m.turn, seed: 0 }); this.boxes = new Map(); for (const b of this.buildings) { const R = Math.hypot(b.w, b.d) / 2 + 4; for (let u = Math.floor((b.x - R) / 40); u <= Math.floor((b.x + R) / 40); u++) for (let v = Math.floor((b.z - R) / 40); v <= Math.floor((b.z + R) / 40); v++) { const k = u * 4096 + v; (this.boxes.get(k) || this.boxes.set(k, []).get(k)).push(b); } }
  }
  prepare() { return this; }
  // Where the car appears: a street pointing at the middle of town, or just inside a gate when coming back from its road.
  begin(id) { const g = this.gates.find((q) => q.id === id), a = g ? g.yaw + Math.PI : Math.PI, x = g ? g.x - Math.sin(g.yaw) * 12 : 0, z = g ? g.z - Math.cos(g.yaw) * 12 : 330; this.spawn = { x, z, a, y: land(x, z) }; }
  // What stands in each block between the streets. w and d are the full size on the ground, turn is the way it faces.
  blocks() {
    const R = rng(2027), out = [], add = (x, z, w, d, h, kind, turn = 0) => { const c = Math.hypot(w, d) / 2; for (const [u, v] of [[0, 0], [w / 2, d / 2], [-w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]]) { const s = Math.sin(turn), k = Math.cos(turn), q = this.nearest(x + u * k + v * s, z - u * s + v * k); if (q.d < HALF + PAVE + 0.6) return; } if (out.some((b) => Math.hypot(b.x - x, b.z - z) < c + Math.hypot(b.w, b.d) / 2 - Math.min(w, d, b.w, b.d) * 0.28)) return; out.push({ x, z, w, d, h, kind, turn, seed: R() }); };
    for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) {
      const cx = (i + 0.5) * G, cz = (j + 0.5) * G; if (i === 1 && j === -1) continue; // the drift yard
      if ((i === -1 && j === 0) || (i === 0 && j === 1)) { this.parks = [...(this.parks || []), [cx, cz]]; if (j === 0) add(cx, cz, 14, 14, 26, 'clock'); continue; }
      (this.squares ||= []).push([cx, cz]); // paved between the buildings
      const mid = Math.abs(cx) + Math.abs(cz) < 130, n = mid ? 2 : 3, size = 88 / n; // tall ones in the middle, small ones further out
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { if (n === 3 && a === 1 && b === 1) continue; add(cx - 44 + size * (a + 0.5), cz - 44 + size * (b + 0.5), size - 4 - R() * 6, size - 4 - R() * 6, mid ? 34 + R() * 34 : 10 + R() * 16, mid ? 'tower' : R() < 0.35 ? 'shop' : 'flats'); }
      for (const [u, v] of [[-36, 0], [36, 0], [0, -36], [0, 36]]) add(cx + u, cz + v, 11, 8, 6.5 + R() * 3, 'shop');
    }
    // Houses between the middle and the ring.
    for (let k = 0; k < 520; k++) { const a = R() * 360 * D, r = 262 + R() * 150, x = Math.sin(a) * r, z = Math.cos(a) * r, q = this.nearest(x, z); if (Math.max(Math.abs(x), Math.abs(z)) < 2 * G + 22) continue; add(x, z, 11 + R() * 7, 10 + R() * 5, 5 + R() * 7, 'house', q.d < 1e4 ? this.a[q.i] : a); }
    for (let k = 0; k < 180; k++) { const a = R() * 360 * D, r = 398 + R() * 26, x = Math.sin(a) * r, z = Math.cos(a) * r, q = this.nearest(x, z); add(x, z, 10 + R() * 6, 9 + R() * 5, 5 + R() * 6, 'house', q.d < 1e4 ? this.a[q.i] : a); }
    for (let k = -4; k <= 4; k++) add(k * 52, -492 + (k & 1) * 4, 15, 10, 6 + (k & 1) * 3, 'shop'); // along the sea
    for (let k = -5; k <= 5; k++) add(k * 46, -466 + (k & 1) * 5, 13, 9, 5.5 + (k & 1) * 2.5, k & 1 ? 'house' : 'shop');
    return out;
  }
  // The nearest street point. Beyond every street d is large and the point is the last one known.
  nearest(x, z) {
    const l = this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); let bi = -1, bd = 1e12; const scan = (i) => { const u = x - this.x[i], v = z - this.z[i], d = u * u + v * v; if (d < bd) { bd = d; bi = i; } };
    if (l) for (const i of l) scan(i); else for (let i = 0; i < this.n; i += 4) scan(i);
    const sa = Math.sin(this.a[bi]), ca = Math.cos(this.a[bi]), dx = x - this.x[bi], dz = z - this.z[bi], along = clamp(dx * sa + dz * ca, -STEP, STEP), left = dx * ca - dz * sa, over = dx * sa + dz * ca - along;
    return { i: bi, s: bi * 2, along, left, d: Math.sqrt(left * left + over * over), h: this.y[bi] };
  }
  yard(x, z) { return Math.max(Math.abs(x - YARD.x), Math.abs(z - YARD.z)) < YARD.w; }
  height(x, z) { return land(x, z); }
  ground(x, z) {
    const q = this.nearest(x, z), g = land(x, z), yard = this.yard(x, z), road = q.d < HALF + 0.2 || yard, up = road ? 0.1 : 0.07 * (1 - smooth(HALF + PAVE, HALF + PAVE + 1.4, q.d)); // streets lie a hand's width above the grass
    return { h: g + (road ? up : q.d < HALF + 0.7 ? 0.1 - 0.03 * smooth(HALF + 0.2, HALF + 0.7, q.d) : up), surface: road || q.d < HALF + PAVE || this.squares.some(([a, b]) => Math.max(Math.abs(x - a), Math.abs(z - b)) < 49) ? 'tarmac' : z < SHORE + 45 ? 'sand' : 'grass', q };
  }
  // Buildings, and the sea. Returns how hard the car hit, in metres a second.
  fence(car) {
    let hit = 0; if (!car.contact) return 0;
    if (car.z < SHORE + 8) hit = Math.max(hit, car.contact(0, 0, 0, 1, SHORE + 8 - car.z)); const far = Math.hypot(car.x, car.z); if (far > 1050) hit = Math.max(hit, car.contact(0, 0, -car.x / far, -car.z / far, far - 1050));
    const l = this.boxes.get(Math.floor(car.x / 40) * 4096 + Math.floor(car.z / 40)); if (!l) return hit; const B = car.box, R = Math.hypot(B.side, B.front);
    for (const b of l) {
      const s = Math.sin(b.turn), c = Math.cos(b.turn), hw = b.w / 2, hd = b.d / 2, into = (x, z) => { const u = x - b.x, v = z - b.z; return [u * c - v * s, u * s + v * c]; }, [mx, mz] = into(car.x, car.z); if (Math.abs(mx) > hw + R || Math.abs(mz) > hd + R) continue;
      for (const [cl, cf] of [[B.side, B.front], [-B.side, B.front], [B.side, B.back], [-B.side, B.back]]) { const [u, v] = into(...car.point(cl, cf)), ou = hw - Math.abs(u), ov = hd - Math.abs(v); if (ou <= 0 || ov <= 0) continue; const side = Math.abs(mx) - hw > Math.abs(mz) - hd, nu = side ? Math.sign(mx) || 1 : 0, nv = side ? 0 : Math.sign(mz) || 1, depth = side ? ou : ov; hit = Math.max(hit, car.contact(cl, cf, nu * c + nv * s, -nu * s + nv * c, Math.min(depth, 1.5))); }
      // A corner of the building against the side of the car.
      for (const [u, v] of [[hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd]]) hit = Math.max(hit, car.collide(b.x + u * c + v * s, b.z - u * s + v * c, 0.15));
    }
    return hit;
  }
  pose(s) { if (s === 0 && this.spawn) return this.spawn; const i = clamp(Math.round(s / 2), 0, this.n - 1); return { x: this.x[i], y: this.y[i], z: this.z[i], a: this.a[i] }; }
  nextNote() { return null; }
  // The gate the car is standing in, or null.
  gateAt(x, z) { return this.gates.find((g) => Math.hypot(g.x - x, g.z - z) < 7) || null; }
}
