// The city's clock, and every bus and metro train that the timetable puts in the centre at that time. No drawing (ridedraw.js does that).
// A bus or train is where its timetable says. Near the player a bus also waits for what is in front of it, then catches up.
import { ROAD_Y } from './town.js';
const DAY = 86400, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), DWELL = 14, CRUISE = 7.5;
export const RAIL_Y = 10, TUNNEL_Y = -13, RAMP = [2275, 2525, 2720], GAP = 2.15; // metres along the line where the viaduct ends, where it is well under the street, and where it is level
export const railY = (s) => { const k = (a, b, u) => a + (b - a) * u, [a, b, c] = RAMP; return s < a ? RAIL_Y : s < b ? k(RAIL_Y, -5, (s - a) / (b - a)) : s < c ? k(-5, TUNNEL_Y, (s - b) / (c - b)) : TUNNEL_Y; };
// A line that can be asked for the place at any distance along it.
export class Path {
  constructor(p) { this.p = p; this.S = new Float64Array(p.length); for (let i = 1; i < p.length; i++) this.S[i] = this.S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); this.len = this.S[p.length - 1]; }
  at(s, out = [0, 0, 0]) { const S = this.S; let a = 0, b = S.length - 1; s = clamp(s, 0, this.len); while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } const t = S[b] > S[a] ? (s - S[a]) / (S[b] - S[a]) : 0, p = this.p[a], q = this.p[b]; for (let k = 0; k < 3; k++) out[k] = (p[k] || 0) + ((q[k] || 0) - (p[k] || 0)) * t; return out; }
  // Distance along the line nearest to a point, looked for around a given distance.
  find(x, z, want, reach) { let bd = 1e9, bs = want; for (let i = 1; i < this.p.length; i++) { if (this.S[i] < want - reach || this.S[i - 1] > want + reach) continue; const [a, b] = this.p[i - 1], l = this.S[i] - this.S[i - 1]; if (l < 1e-6) continue; const u = (this.p[i][0] - a) / l, v = (this.p[i][1] - b) / l, t = clamp((x - a) * u + (z - b) * v, 0, l), d = Math.hypot(x - a - u * t, z - b - v * t); if (d < bd) { bd = d; bs = this.S[i - 1] + t; } } return bs; }
}
// Evenly spaced points with the corners rounded off.
function soft(p, step, times) { const P = new Path(p), n = Math.max(2, Math.round(P.len / step)); let o = Array.from({ length: n + 1 }, (_, i) => [...P.at((i / n) * P.len)]); for (let k = 0; k < times; k++) o = o.map((q, i) => (i === 0 || i === n ? q : q.map((v, j) => (o[i - 1][j] + 2 * v + o[i + 1][j]) / 4))); return o; }

export class Transit {
  constructor(town, data, when = Date.now()) {
    this.town = town; this.names = data.names; this.heads = data.heads; const ist = when / 1000 + 19800; this.day = Math.floor(ist / DAY); this.now = ist - this.day * DAY; this.tick = 0; this.live = new Map(); this.obs = [];
    this.stops = data.names.map((name, i) => { const [x, z, a] = data.poles[i]; return { i, name, x: x / 10, z: z / 10, a: a / 100, bus: true, calls: [] }; });
    this.pats = data.bus.map((b, id) => { const w = [], s = [], box = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < b.w.length; i += 3) { w.push(b.w.slice(i, i + 3)); const r = town.roads[b.w[i]]; for (let k = b.w[i + 1], d = Math.sign(b.w[i + 2] - k); ; k += d) { const [x, z] = r.p[k]; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], z); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], z); if (k === b.w[i + 2]) break; } } for (let i = 0; i < b.s.length; i += 2) s.push([b.s[i], b.s[i + 1]]); const p = { id, route: b.r, head: data.heads[b.h], w, s, f: b.f.map((v) => v / 1000), box }; s.forEach(([q], k) => this.stops[q].calls.push([p, k])); return p; });
    const T = []; data.bus.forEach((b, id) => { let a = 0; for (let i = 0; i < b.t.length; i += 3) { a += b.t[i]; T.push({ id: T.length, p: this.pats[id], a, d: b.t[i + 1], m: b.t[i + 2] }); } }); T.sort((a, b) => a.a - b.a); this.trips = T; for (const p of this.pats) p.trips = []; for (const t of T) t.p.trips.push(t); this.longest = Math.max(...T.map((t) => t.d)) + 400;
    const m = data.metro; this.rail = new Path(soft(m.rail.map((p) => p.map((v) => v / 10)), 6, 3)); this.holidays = new Set(m.holidays); this.stations = m.stations.map((q, k) => { const [x, z] = q.p.map((v) => v / 10), s = this.rail.find(x, z, this.rail.len / 2, 1e9); return { k, name: q.n.replace(/^Dr\. B\. R\. Ambedkar Station, /, '').replace(/^Sir M\. Visvesvaraya Stn\., /, '').replace('Mahatma Gandhi Road', 'MG Road'), x, z, s, y: railY(s), doors: q.e.map(([u, v]) => ({ x: u / 10, z: v / 10 })), inside: q.e.length > 0 }; }); for (const q of this.stations) for (const d of q.doors) d.station = q;
    this.runs = []; for (const p of m.trips) { const c = []; for (let i = 0; i < p.f.length; i += 3) c.push(p.f.slice(i, i + 3)); const dir = this.stations[c.at(-1)[0]].s > this.stations[c[0][0]].s ? 1 : -1, t = {}; for (const k in p.t) { let a = 0; t[k] = p.t[k].map((v) => (a += v)); } this.runs.push({ head: p.h, c, dir, t, end: c.at(-1)[2] }); }
  }
  // Days and times
  runsOn(mask, day) { return (mask >> (6 - ((day + 3) % 7))) & 1; }
  service(day) { const iso = new Date(day * DAY * 1000).toISOString().slice(0, 10).replace(/-/g, ''), w = (day + 3) % 7; return this.holidays.has(iso) ? 'holiday' : w === 6 ? 'sunday' : w === 0 ? 'monday' : 'weekday'; }
  get clock() { return clockOf(this.now); } get weekday() { return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][(this.day + 3) % 7]; }
  skip(by) { this.now += by; while (this.now >= DAY) { this.now -= DAY; this.day++; } this.live.clear(); this.obs = []; this.tick = 0; }
  // Lane by lane path of a bus route through the map, made when it is first needed.
  path(p) {
    if (p.path) return p.path; const c = [], off = []; for (const [id, i0, i1] of p.w) { const r = this.town.roads[id], d = Math.sign(i1 - i0), o = Math.max(r.one ? 0 : 0.9, r.w / 2 - 1.75); for (let k = i0; ; k += d) { const q = r.p[k], e = c.at(-1); if (!e || Math.hypot(e[0] - q[0], e[1] - q[1]) > 0.3) { c.push([q[0], q[1], r.y[k]]); off.push(o); } else off[off.length - 1] = (off.at(-1) + o) / 2; if (k === i1) break; } }
    const P = new Path(c), L = c.map((q, i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], n = (u, v) => { const l = Math.hypot(u, v) || 1; return [v / l, -u / l]; }, s = i ? n(q[0] - a[0], q[1] - a[1]) : n(b[0] - q[0], b[1] - q[1]), t = i < c.length - 1 ? n(b[0] - q[0], b[1] - q[1]) : s, m = [s[0] + t[0], s[1] + t[1]], l = Math.hypot(...m) || 1, k = clamp(1 / Math.max(0.35, (m[0] * s[0] + m[1] * s[1]) / l), 1, 1.6) * off[i]; return [q[0] + (m[0] / l) * k, q[1] + (m[1] / l) * k, q[2]]; });
    p.path = new Path(soft(L, 3, 4)); let last = -9; p.at = p.s.map(([q, d]) => { const s = this.stops[q], v = p.path.find(s.x, s.z, (d / P.len) * p.path.len, 60); return (last = Math.min(p.path.len, Math.max(last + 8, v))); }); return p.path;
  }
  // Where the timetable has a bus, t seconds after its first stop in the map. Null when it is not there.
  due(tr, t) { const p = tr.p; this.path(p); const at = p.at, n = at.length; if (t < 0) { const s = at[0] + t * CRUISE; return s < 0 ? null : s; } for (let i = 0; i < n; i++) { const arr = tr.d * p.f[i], next = i < n - 1 ? tr.d * p.f[i + 1] : 1e9, wait = Math.min(DWELL, (next - arr) * 0.4), go = arr + wait; if (t <= go) return at[i]; if (i === n - 1) { const s = at[i] + (t - go) * CRUISE; return s > p.path.len ? null : s; } if (t < next) return at[i] + (at[i + 1] - at[i]) * ((t - go) / (next - go)); } return null; }
  ago(tr, day) { return this.now - tr.a + (this.day - day) * DAY; }
  // Buses that should be near a place now, with a little done each time so nothing stutters.
  gather(x, z, far) {
    const T = this.trips, first = (v) => { let a = 0, b = T.length; while (a < b) { const m = (a + b) >> 1; if (T[m].a < v) a = m + 1; else b = m; } return a; }; let made = 0;
    for (const day of [this.day, this.day - 1]) { const t = this.now + (this.day - day) * DAY; for (let i = first(t - this.longest); i < T.length && T[i].a < t + 260; i++) { const tr = T[i], k = `${tr.id}:${day}`; if (this.live.has(k) || !this.runsOn(tr.m, day)) continue; const b = tr.p.box; if (x < b[0] - far || x > b[2] + far || z < b[1] - far || z > b[3] + far) continue; if (!tr.p.path && made++ > 10) continue; const s = this.due(tr, t - tr.a); if (s === null) continue; const q = tr.p.path.at(s); if ((q[0] - x) ** 2 + (q[1] - z) ** 2 > far * far) continue; this.live.set(k, this.bus(tr, day, k, s)); } }
  }
  bus(tr, day, k, s) { const b = { k, tr, day, s, v: 0, f: 3, on: true, held: 0, skip: 0, limit: 1e9, vip: false, x: 0, z: 0, y: 0, a: 0, tilt: 0, name: `${tr.p.route}  ${tr.p.head}` }; this.pose(b); return b; }
  pose(b) { const P = b.tr.p.path, f = P.at(Math.min(P.len, b.s + 2.9)), r = P.at(Math.max(0, b.s - 2.9)); b.x = (f[0] + r[0]) / 2; b.z = (f[1] + r[1]) / 2; b.y = (f[2] + r[2]) / 2 + ROAD_Y; if (Math.hypot(f[0] - r[0], f[1] - r[1]) > 0.5) b.a = Math.atan2(f[0] - r[0], f[1] - r[1]); b.tilt = -Math.atan2(f[2] - r[2], 5.8); }
  step(dt, me, cars = [], solidMe = true) {
    this.now += dt; if (this.now >= DAY) { this.now -= DAY; this.day++; } if ((this.tick -= dt) <= 0) { this.tick = 0.5; this.gather(me.x, me.z, 360); }
    const all = this.obs; for (const b of this.live.values()) {
      const due = this.due(b.tr, this.ago(b.tr, b.day)), far = (b.x - me.x) ** 2 + (b.z - me.z) ** 2; if (!b.vip && (due === null || far > 420 * 420)) { this.live.delete(b.k); continue; } const aim = Math.min(due ?? b.tr.p.path.len, b.limit), ahead = Math.min(this.due(b.tr, this.ago(b.tr, b.day) + 1) ?? aim, b.limit); let want = clamp(ahead - aim + (aim - b.s) * 0.55, 0, 14);
      if (b.limit < 1e9) want = Math.min(want, Math.sqrt(Math.max(0, b.limit - b.s) * 3)); if (b.skip > 0) b.skip -= dt; else { const sx = Math.sin(b.a), cz = Math.cos(b.a), see = (x, z, r, w) => { const f = (x - b.x) * sx + (z - b.z) * cz; if (f < 2 || f > 30) return; const gap = f - 4.6 - r, side = Math.abs((x - b.x) * cz - (z - b.z) * sx); if (gap < 1.5 + b.v * 0.8 && side < w) want = Math.min(want, Math.max(0, (gap - 1) * 1.3)); }; if (solidMe && Math.abs((me.y || 0) - b.y) < 3) see(me.x, me.z, 2, 2.3); if (!b.vip) { for (const c of cars) if (c.on) see(c.x, c.z, 1.8, 2); for (const c of all) if (c !== b && Math.cos(c.a - b.a) > 0.3) see(c.x, c.z, 4.6, 2); } }
      b.held = want < 0.3 && aim - b.s > 3 ? b.held + dt : 0; if (b.held > 5) { b.held = 0; b.skip = 2; } b.v += clamp(want - b.v, -7 * dt, 2.2 * dt); if (b.v < 0.02) b.v = 0; b.s = Math.min(b.s + b.v * dt, Math.max(b.s, b.limit)); this.pose(b);
    }
    this.obs = [...this.live.values()];
  }
  // Trains on the line now: how far along the nose is, which way, and which trip.
  trains() { const o = []; for (const day of [this.day, this.day - 1]) { const sv = this.service(day), t = this.now + (this.day - day) * DAY; for (const r of this.runs) for (const a of r.t[sv] || []) if (t > a - 32 && t < a + r.end + 40) { const s = this.nose(r, t - a); o.push({ r, a, day, s, dir: r.dir }); } } return o; }
  nose(r, t) { const c = r.c, S = (i) => this.stations[c[i][0]].s + r.dir * 58; if (t <= c[0][1]) return S(0) - r.dir * 0.55 * (c[0][1] - t) ** 2; for (let i = 0; i < c.length; i++) { if (t <= c[i][2]) return S(i); if (i === c.length - 1) break; if (t < c[i + 1][1]) { const u = (t - c[i][2]) / (c[i + 1][1] - c[i][2]), q = Math.min(0.32, 14 / (c[i + 1][1] - c[i][2])), v = 1 / (1 - q); return S(i) + (S(i + 1) - S(i)) * (u < q ? (v * u * u) / (2 * q) : u > 1 - q ? 1 - (v * (1 - u) ** 2) / (2 * q) : v * (u - q / 2)); } } return S(c.length - 1) + r.dir * 0.55 * (t - c.at(-1)[2]) ** 2; }
  // A place on the track used in one direction: trains keep left, as the traffic does.
  track(s, dir, side = GAP) { const p = this.rail.at(s), a = this.rail.at(s - 3), b = this.rail.at(s + 3), h = Math.atan2(b[0] - a[0], b[1] - a[1]) + (dir < 0 ? Math.PI : 0); return { x: p[0] + Math.cos(h) * side, z: p[1] - Math.sin(h) * side, y: railY(clamp(s, 0, this.rail.len)), a: h }; }
  // What leaves from a stop or station next. in: seconds from now.
  next(place, many = 8) {
    const o = []; if (place.bus) for (const [p, k] of place.calls) { if (k === p.s.length - 1) continue; for (const day of [this.day - 1, this.day, this.day + 1]) for (const tr of p.trips) { const t = tr.a + tr.d * p.f[k] + (day - this.day) * DAY - this.now; if (t > 4 && this.runsOn(tr.m, day)) o.push({ in: t, name: p.route, to: p.head, via: p.s.slice(k + 1).map(([q]) => this.stops[q].name), tr, day, k }); } }
    else for (const day of [this.day - 1, this.day, this.day + 1]) { const sv = this.service(day); for (const r of this.runs) { const k = r.c.findIndex((c) => c[0] === place.k); if (k < 0) continue; const via = r.c.slice(k + 1).filter((c) => this.stations[c[0]].inside); if (!via.length) continue; for (const a of r.t[sv] || []) { const t = a + r.c[k][1] + (day - this.day) * DAY - this.now; if (t > 4) o.push({ in: t, name: 'Purple Line', to: r.head, via: via.map((c) => this.stations[c[0]].name), r, a, day, k }); } } }
    o.sort((a, b) => a.in - b.in); const seen = new Set(); return o.filter((d) => { const k = `${d.name}|${d.to}|${Math.round(d.in / 40)}`; return !seen.has(k) && seen.add(k); }).slice(0, many);
  }
}
export const clockOf = (s) => { s = ((s % DAY) + DAY) % DAY; const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
// One journey of the player: choose, wait, ride, get off.
export class Ride {
  constructor(transit) { this.t = transit; this.mode = ''; }
  wait(place, d) { this.mode = 'wait'; this.place = place; this.d = d; this.off = null; const lead = place.bus ? 22 : 24; if (d.in > lead + 6) this.t.skip(d.in - lead); this.hold(); }
  // The chosen bus is kept on the map and stays at the stop until the player is in.
  hold() { const { d } = this; if (!d.tr) return; const T = this.t, k = `${d.tr.id}:${d.day}`; let b = T.live.get(k); if (!b) { const s = T.due(d.tr, T.ago(d.tr, d.day)); if (s === null) return; b = T.bus(d.tr, d.day, k, s); T.live.set(k, b); } b.vip = true; b.limit = d.tr.p.at[this.mode === 'ride' ? this.to : d.k]; this.b = b; }
  stop() { if (this.b) { this.b.vip = false; this.b.limit = 1e9; } this.mode = ''; this.b = this.d = this.off = null; }
  train() { const { d } = this, t = this.t.now - d.a + (this.t.day - d.day) * DAY; return { t, s: this.t.nose(d.r, t), dir: d.r.dir }; }
  step(dt) {
    const { d } = this; this.just = ''; if (!this.mode) return;
    if (d.tr) { if (!this.b) { this.hold(); if (!this.b) return; } const at = d.tr.p.at, b = this.b; if (this.mode === 'wait') { if (Math.abs(at[d.k] - b.s) < 1.2 && b.v < 0.4) { this.mode = 'ride'; this.to = d.k + 1; this.last = d.tr.p.s.length - 1; this.just = 'on'; b.limit = at[this.to]; this.rest = 2; } return; }
      if (Math.abs(at[this.to] - b.s) < 1.2 && b.v < 0.3) { if (this.off === this.to || this.to === this.last) { this.place = this.t.stops[d.tr.p.s[this.to][0]]; this.just = 'off'; return; } if ((this.rest -= dt) < -2.5) { this.to++; this.rest = 0; b.limit = at[this.to]; } } return; }
    const q = this.train(), c = d.r.c; if (this.mode === 'wait') { if (q.t > c[d.k][1] + 2) { this.mode = 'ride'; this.to = d.k + 1; this.last = c.length - 1; while (!this.t.stations[c[this.last][0]].inside) this.last--; this.just = 'on'; } return; }
    if (q.t > c[this.to][1] + 2) { if (this.off === this.to || this.to >= this.last) { this.place = this.t.stations[c[this.to][0]]; this.just = 'off'; return; } if (q.t > c[this.to][2]) this.to++; }
  }
  get nextName() { const { d } = this; return d.tr ? this.t.stops[d.tr.p.s[this.to][0]].name : this.t.stations[d.r.c[this.to][0]].name; }
  // Seconds until the next stop, by the timetable.
  get left() { const { d } = this, T = this.t; return d.tr ? Math.max(0, d.tr.d * d.tr.p.f[this.to] - T.ago(d.tr, d.day)) : Math.max(0, d.r.c[this.to][1] - this.train().t); }
  // Jump to just before the next stop.
  hurry() { if (this.mode !== 'ride') return; const l = this.left, { d } = this; if (d.tr) { const at = d.tr.p.at, s = Math.max(this.b.s, at[this.to] - 35), k = this.b; if (l > 6) this.t.skip(l - 4); this.t.live.set(k.k, k); k.s = s; k.v = 6; this.t.pose(k); } else if (l > 9) this.t.skip(l - 8); }
}
