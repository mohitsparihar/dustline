// Things to do in the city: challenges, postcards to find, speed cameras and the traffic. Rules only; cityworld.js draws them.
import { HILL, YARD, HALF } from './city.js';
const D = Math.PI / 180, RING = 430, G = 115, S = -520, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ring = (deg) => ({ x: Math.sin(deg * D) * RING, z: Math.cos(deg * D) * RING, a: (deg + 90) * D });
// Points along a street, from one end to the other or back.
const along = (city, name, every, back = false, trim = 6) => { const s = city.streets.find((q) => q.name === name), l = []; for (let i = s.from + trim; i < s.to - trim; i += every) l.push(i); l.push(s.to - 1 - trim); if (back) l.reverse(); return l.map((i) => ({ x: city.x[i], z: city.z[i], a: city.a[i] + (back ? Math.PI : 0) })); };
// kind: race (all points in order), round (all points, any order), drift (points, for sec seconds or down to the last point), chai (carry it without spilling).
// two and three: what the second and third star take. Reaching the end is always the first. Measured with tools/lab/cityjobs.mjs.
export const JOBS = [
  { id: 'dash', name: 'Downtown Dash', kind: 'race', about: 'Zigzag between the towers. Brake before the corner, not in it.', two: 88, three: 78, at: () => ({ x: 0, z: 212, a: Math.PI }), points: () => [[0, 1], [1, 1], [1, 0], [0, 0], [0, -1], [-1, -1], [-1, 0], [-2, 0], [-2, 1], [-1, 1], [-1, 1.9]].map(([x, z]) => ({ x: x * G, z: z * G })) },
  { id: 'yard', name: 'Cone Yard', kind: 'drift', sec: 45, about: 'You have 45 seconds. Slide around the cones for as many points as you can.', two: 8e3, three: 22e3, at: () => ({ x: YARD.x - 36, z: YARD.z - 30, a: 60 * D }) },
  { id: 'tiffin', name: 'Tiffin Round', kind: 'round', about: 'Six lunches to deliver, in any order you like. Plan your way.', two: 100, three: 86, at: () => ({ x: -G, z: -170, a: 0 }), points: () => [[-2, 1.5], [-0.5, 2], [1.5, 1], [2, -1.5], [0.5, -2], [0, 0.5]].map(([x, z]) => ({ x: x * G, z: z * G })) },
  { id: 'beach', name: 'Beach Run', kind: 'race', about: 'Flat out along the sea, from one end to the other.', two: 42, three: 37, line: (c) => along(c, 'Sea road', 60) },
  { id: 'chai', name: 'Hot Chai', kind: 'chai', sec: 100, about: 'Take a full glass from the beach to the clock tower. Bumps and hard corners spill it.', two: 40, three: 70, at: () => ({ x: 60, z: S, a: -90 * D }), points: () => [{ x: -G, z: 57 }] },
  { id: 'hill', name: 'Hill Climb', kind: 'race', about: 'Up the winding road to the viewpoint. It gets tighter near the top.', two: 70, three: 61, line: (c) => along(c, 'Hill road', 55) },
  { id: 'descent', name: 'Hill Slide', kind: 'drift', about: 'From the viewpoint to the ring road, sideways. Only the points count.', two: 12e3, three: 35e3, line: (c) => along(c, 'Hill road', 55, true, 10) },
  { id: 'lap', name: 'Ring Lap', kind: 'race', about: 'One whole lap of the ring road, past every gate.', two: 72, three: 62, at: () => ring(97), points: () => Array.from({ length: 9 }, (_, k) => ring(97 + 40 * (k + 1))) },
];
// Places worth a look. Each one holds a postcard.
export const CARDS = [['The viewpoint', HILL.x - 16, HILL.z - 14], ['Below the lighthouse', 338, -486], ['West end of the beach', 300, -556], ['Middle of the beach', 10, -562], ['East end of the beach', -300, -556], ['Under the clock tower', -57, 84], ['Town garden', 57, 172], ['Centre of the cones', YARD.x, YARD.z], ['Behind the hill', 640, 740], ['Foot of the hill', 332, 420], ['North meadow', -40, 600], ['East meadow', -690, 60], ['South-east field', -520, -400], ['West meadow', 690, -60], ['Tower square', 57, -57], ['Old quarter', -172, -172], ['Bazaar lane', 172, 172], ['Quiet lane', -172, 172], ['Ring road, north-east', -304, 304], ['Harbour corner', 500, -380]].map(([name, x, z]) => ({ name, x, z }));
// Speed cameras: go past faster than this, in km/h, for a star. a: which way the street runs there. The pole stands beside it.
export const poleOf = (c, out = 1) => [c.x + Math.cos(c.a) * out * (HALF + 1), c.z - Math.sin(c.a) * out * (HALF + 1)];
export const CAMS = [{ id: 'sea', name: 'Sea road camera', kmh: 115, x: -60, z: S, a: 90 * D }, { id: 'north', name: 'North avenue camera', kmh: 100, x: 0, z: 300, a: 0 }, { id: 'west', name: 'West avenue camera', kmh: 100, x: 300, z: 0, a: 90 * D }, { id: 'ring', name: 'Ring road camera', kmh: 105, ...ring(286) }];
export const PER_STAR = 5, MOST = JOBS.length * 3 + CAMS.length + CARDS.length / PER_STAR;
export const blank = () => ({ jobs: {}, cards: [], cams: {} });
export const cityStars = (c) => (c ? Object.values(c.jobs).reduce((n, j) => n + j.stars, 0) + CAMS.filter((k) => (c.cams[k.id] || 0) >= k.kmh).length + Math.floor(c.cards.length / PER_STAR) : 0);
// More is better for points and for chai left in the glass; less is better for time.
const upward = (j) => j.kind === 'drift' || j.kind === 'chai';
export const starsFor = (j, v) => 1 + (upward(j) ? (v >= j.two) + (v >= j.three) : (v <= j.two) + (v <= j.three));

export class Play {
  // kept: the city part of the save, changed in place. on(event): what the game shows and plays.
  constructor(city, kept, on = () => {}) {
    Object.assign(this, { city, kept, on, job: null, seen: null, traffic: new Traffic(city) });
    this.jobs = JOBS.map((j) => { const l = j.line ? j.line(city) : null; return { ...j, at: l ? l[0] : j.at(), points: l ? l.slice(1) : j.points ? j.points() : [] }; });
  }
  // The challenge whose ring the car has stopped in.
  jobAt(x, z, speed) { return this.job || speed > 4 ? null : this.jobs.find((j) => Math.hypot(j.at.x - x, j.at.z - z) < 6) || null; }
  start(id, car, total = 0) { const def = this.jobs.find((j) => j.id === id), { x, z, a } = def.at; car.launch(x, z, a, 0); this.traffic.off = true; this.job = { def, t: 0, cd: 3, last: 4, left: def.points.map((_, i) => i), chai: 100, base: total, v: 0 }; return this.job; }
  stop() { this.job = null; this.traffic.off = false; }
  get holding() { return !!this.job && this.job.cd > 0; }
  // Points still to reach: the next one, or all of them when the order is free.
  get targets() { const j = this.job; return !j ? [] : (j.def.kind === 'round' ? j.left : j.left.slice(0, 1)).map((i) => j.def.points[i]); }
  bumped(v) { const j = this.job; if (j && j.def.kind === 'chai' && j.cd <= 0) j.chai = Math.max(0, j.chai - v * 4); }
  // One step of a sixtieth. total: drift points so far. bank(): counts a slide that is still going.
  step(car, dt, total = 0, bank = () => total) {
    this.wander(car); const j = this.job; if (!j) return;
    if (j.cd > 0) { j.cd -= dt; const n = Math.ceil(j.cd); if (n !== j.last) { j.last = n; this.on({ type: 'count', n }); } j.v = car.speed; return; }
    j.t += dt; const d = j.def;
    if (d.kind === 'chai') { const pull = Math.hypot(car.yawRate * car.speed, (car.speed - j.v) / dt); j.v = car.speed; j.feel = (j.feel || 0) + (Math.min(pull, 25) - (j.feel || 0)) * 0.12; j.chai = Math.max(0, j.chai - Math.max(0, j.feel - 6.5) * 4 * dt); if (j.chai <= 0) return this.fail('The glass is empty'); }
    if (d.points.length) { const at = (d.kind === 'round' ? j.left : j.left.slice(0, 1)).find((i) => Math.hypot(d.points[i].x - car.x, d.points[i].z - car.z) < 9.5); if (at !== undefined) { j.left = j.left.filter((i) => i !== at); if (!j.left.length) return this.end(d.kind === 'drift' ? bank() : total); this.on({ type: 'point', left: j.left.length }); } }
    if (d.sec && j.t >= d.sec) return d.kind === 'drift' ? this.end(bank()) : this.fail('Out of time');
    if (j.t > 400) this.fail('Out of time');
  }
  end(total) { const { def, t, chai, base } = this.job, v = def.kind === 'drift' ? total - base : def.kind === 'chai' ? Math.round(chai) : +t.toFixed(2), stars = def.kind === 'drift' && v <= 0 ? 0 : starsFor(def, v), had = this.kept.jobs[def.id], up = upward(def), before = cityStars(this.kept), best = !had || had.best === null || (up ? v > had.best : v < had.best); if (stars) this.kept.jobs[def.id] = { stars: Math.max(stars, had ? had.stars : 0), best: best ? v : had.best }; this.stop(); this.on({ type: 'done', job: def, v, t, stars, had: had || null, best, won: cityStars(this.kept) - before }); }
  fail(why) { const job = this.job.def; this.stop(); this.on({ type: 'fail', job, why }); }
  // Postcards and cameras count at any time.
  wander(car) {
    CARDS.forEach((c, i) => { if (Math.abs(c.x - car.x) < 4 && Math.abs(c.z - car.z) < 4 && !this.kept.cards.includes(i)) { this.kept.cards.push(i); this.on({ type: 'card', i, name: c.name, n: this.kept.cards.length, star: this.kept.cards.length % PER_STAR === 0 }); } });
    const near = CAMS.find((k) => Math.hypot(k.x - car.x, k.z - car.z) < 9); if (near && this.seen !== near && car.speed > 8) { this.seen = near; const v = Math.round(car.speed * 3.6), had = this.kept.cams[near.id] || 0; if (v > had) this.kept.cams[near.id] = v; this.on({ type: 'cam', cam: near, v, best: v > had, star: v >= near.kmh && had < near.kmh }); } else if (!near) this.seen = null;
  }
}

// ---- Traffic. Everybody keeps left, slows for what is in front, and is shoved aside when hit.
export const KINDS = [{ id: 'auto', half: 1.3, r: 0.75, v: 8 }, { id: 'hatch', half: 1.8, r: 0.9, v: 11 }, { id: 'van', half: 2, r: 0.95, v: 10 }, { id: 'bus', half: 4.2, r: 1.25, v: 9 }];
const LANE = HALF / 2;
// A closed way round, in the left lane, with rounded corners. corners: street crossings in driving order.
function way(corners) {
  const n = corners.length, edge = corners.map((p, i) => { const q = corners[(i + 1) % n], a = Math.atan2(q[0] - p[0], q[1] - p[1]), ox = Math.cos(a) * LANE, oz = -Math.sin(a) * LANE; return { a, ax: p[0] + ox, az: p[1] + oz, bx: q[0] + ox, bz: q[1] + oz }; }), P = [];
  const turn = edge.map((e, i) => { const p = edge[(i + n - 1) % n], s = Math.sin(p.a), c = Math.cos(p.a), u = Math.sin(e.a), v = Math.cos(e.a), k = ((e.ax - p.ax) * v - (e.az - p.az) * u) / (s * v - c * u); return [p.ax + s * k, p.az + c * k]; }), R = 10;
  edge.forEach((e, i) => { const [x, z] = turn[i], [X, Z] = turn[(i + 1) % n], b = edge[(i + n - 1) % n].a, s = Math.sin(b), c = Math.cos(b), u = Math.sin(e.a), v = Math.cos(e.a); for (let t = 0; t < 1; t += 0.2) { const f = (1 - t) ** 2, g = t * t; P.push([x - s * R * f + u * R * g, z - c * R * f + v * R * g]); } const len = Math.hypot(X - x, Z - z); for (let d = R; d < len - R; d += 8) P.push([x + u * d, z + v * d]); }); return P;
}
const round = (left, dir) => { const r = RING - dir * left; return Array.from({ length: 240 }, (_, i) => { const a = (dir * i * 1.5) * D; return [Math.sin(a) * r, Math.cos(a) * r]; }); };
const box = (x0, z0, x1, z1) => [[x0 * G, z0 * G], [x0 * G, z1 * G], [x1 * G, z1 * G], [x1 * G, z0 * G]];
export class Traffic {
  constructor(city) {
    this.city = city; this.off = false; const ways = [round(LANE, 1), round(LANE, -1), way(box(-2, -2, 2, 2)), way(box(-2, -2, 2, 2).reverse()), way(box(-1, -1, 1, 1)), way(box(-1, -1, 1, 1).reverse()), way(box(-2, 0, 0, 2)), way(box(0, -2, 1, 1).reverse())];
    this.ways = ways.map((P) => { const at = [0]; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; at.push(at[i] + Math.hypot(q[0] - P[i][0], q[1] - P[i][1])); } return { P, at, len: at[P.length] }; });
    const many = [4, 4, 2, 2, 1, 1, 2, 1]; this.cars = []; this.ways.forEach((w, k) => { for (let i = 0; i < many[k]; i++) { const n = this.cars.length, kind = k < 2 && i === 1 ? 3 : [1, 0, 2, 1, 0][n % 5]; this.cars.push({ w, kind, n, s: (w.len * (i + 0.37 * (k % 3) + 0.2)) / many[k] % w.len, v: KINDS[kind].v, i: 0, x: 0, z: 0, a: 0, ox: 0, oz: 0, vx: 0, vz: 0, spin: 0, turn: 0, dazed: 0, wait: 0 }); } }); for (const c of this.cars) this.place(c);
  }
  place(c) { const { P, at, len } = c.w; c.s = (c.s + len) % len; if (at[c.i] > c.s) c.i = 0; while (at[c.i + 1] <= c.s) c.i++; const p = P[c.i], q = P[(c.i + 1) % P.length], r = P[(c.i + 2) % P.length], t = (c.s - at[c.i]) / (at[c.i + 1] - at[c.i]), a = Math.atan2(q[0] - p[0], q[1] - p[1]), b = Math.atan2(r[0] - q[0], r[1] - q[1]); c.x = p[0] + (q[0] - p[0]) * t + c.ox; c.z = p[1] + (q[1] - p[1]) * t + c.oz; c.a = a + wrap(b - a) * t + c.turn; }
  // car: the player's. bump(speed): called when they touch.
  step(car, dt, bump = () => {}) {
    if (this.off) return;
    for (const c of this.cars) {
      const K = KINDS[c.kind], s = Math.sin(c.a), k = Math.cos(c.a), dx = car.x - c.x, dz = car.z - c.z, far = Math.hypot(dx, dz);
      if (c.dazed > 0) { c.dazed -= dt; c.v = 0; const f = Math.exp(-dt * 2.6); c.ox += c.vx * dt; c.oz += c.vz * dt; c.turn += c.spin * dt; c.vx *= f; c.vz *= f; c.spin *= f; if (c.dazed <= 0 && far < 9) c.dazed = 0.5; } else {
        // What is ahead in this lane: the player, or another one of them.
        const room = (x, z, half) => { const u = x - c.x, w = z - c.z, on = u * s + w * k, side = Math.abs(u * k - w * s); return on > 0 && side < 2.3 ? on - K.half - half : 99; };
        let gap = far < 40 ? room(car.x, car.z, 2) : 99, them = 99; for (const o of this.cars) if (o !== c && Math.abs(o.x - c.x) < 30 && Math.abs(o.z - c.z) < 30) them = Math.min(them, room(o.x, o.z, KINDS[o.kind].half)); c.wait = them < 4 && c.v < 1 ? c.wait + dt : Math.max(0, c.wait - dt * 0.5); if (c.wait < 3) gap = Math.min(gap, them);
        const { P } = c.w, q = P[(c.i + 1) % P.length], r = P[(c.i + 3) % P.length], p = P[c.i], bend = Math.abs(wrap(Math.atan2(r[0] - q[0], r[1] - q[1]) - Math.atan2(q[0] - p[0], q[1] - p[1]))), want = clamp((gap - 2.5) * 0.9, 0, bend > 0.25 ? 5 : K.v); c.v += clamp(want - c.v, -9 * dt, 2.6 * dt); const e = Math.exp(-dt * 0.9); c.ox *= e; c.oz *= e; c.turn = wrap(c.turn) * e;
      }
      c.s += c.v * dt; this.place(c); if (far > 9) continue;
      for (const o of K.half > 3 ? [-2.9, -1, 1, 2.9] : [K.half - K.r, K.r - K.half]) { const x = c.x + s * o, z = c.z + k * o, v = car.collide(x, z, K.r); if (v > 0.4) { bump(v); const l = far || 1, m = Math.min(9, v * 0.9) / (K.half > 3 ? 4 : 1); c.vx = (-dx / l) * m; c.vz = (-dz / l) * m; c.spin = (o * (dx * k - dz * s) > 0 ? -1 : 1) * m * 0.22; c.dazed = 2.5; } }
    }
  }
}
