// Central Bengaluru from real map data: its streets, what is solid, and the traffic. No drawing (draw.js does that).
// Metres, +z north and -x east, as on every Dustline road.
import { rng } from '../noise.js';
import { ShapeUtils, Vector2 } from 'three';
export const PAVE = 2.2, ROAD_Y = 0.15, PAVE_Y = 0.08, DECK = 6.2;
const CELL = 20, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), key = (u, v) => u * 8192 + v;
const open = (p) => { const o = []; let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; o.push([x / 10, z / 10]); } return o; };
export const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const mid = (p) => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
export const areaOf = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); };
class Grid {
  constructor(size) { this.size = size; this.m = new Map(); }
  add(x0, z0, x1, z1, v) { const s = this.size; for (let a = Math.floor(x0 / s); a <= Math.floor(x1 / s); a++) for (let b = Math.floor(z0 / s); b <= Math.floor(z1 / s); b++) { const k = key(a, b), l = this.m.get(k); if (l) l.push(v); else this.m.set(k, [v]); } }
  at(x, z) { return this.m.get(key(Math.floor(x / this.size), Math.floor(z / this.size))) || []; }
}
// Well-known places to jump to: name, latitude, longitude.
const C = Math.cos((12.975 * Math.PI) / 180) * 111320, spot = (la, lo) => [-(lo - 77.6) * C, (la - 12.975) * 111320];
export const PLACES = [['MG Road', 12.97545, 77.6068], ['Brigade Road', 12.9726, 77.6071], ['Church Street', 12.9750, 77.6047], ['Commercial Street', 12.9822, 77.6083], ['Vidhana Soudha', 12.97895, 77.5921], ['Cubbon Park', 12.9763, 77.5952], ['Chinnaswamy Stadium', 12.9778, 77.5991], ['UB City', 12.9717, 77.5967], ['Richmond Circle', 12.9655, 77.5975], ['Russell Market', 12.9850, 77.6052]].map(([n, a, b]) => [n, ...spot(a, b)]);

export class Town {
  constructor(data) {
    this.box = data.box.map((v) => v / 10); this.box[2] -= 26; /* room for both ends of the flyover */ this.segs = []; this.grid = new Grid(CELL); this.nodes = new Map();
    this.roads = data.roads.map((r, id) => { const p = open(r.p); return { id, name: r.n || '', kind: r.k, w: r.w / 10, one: !!r.o, fly: !!r.f, p, y: p.map(() => 0) }; });
    this.buildings = data.buildings.map((b, i) => { const p = open(b.p); return { i, h: b.h / 10, kind: b.k, name: b.n || '', col: b.c || null, p, mid: mid(p), area: areaOf(p) }; });
    this.stands = data.stands.map((s) => { const p = open(s.p); return { name: s.n, p, mid: mid(p) }; });
    this.buildings = this.buildings.filter((b) => !this.stands.some((s) => inside(s.p, ...b.mid)));
    this.areas = data.areas.map((a) => { const p = open(a.p); return { kind: a.k, name: a.n || '', p, area: a.a }; });
    this.signals = open2(data.signals); this.mapTrees = open2(data.trees); this.metro = data.metro.map(open); this.cut = data.cut || []; // where the metro comes down to the street
    this.walls = new Grid(40); for (const b of this.buildings) this.fit(b.p, this.walls, b); for (const s of this.stands) this.fit(s.p, this.walls, s);
    this.green = new Grid(40); for (const a of this.areas) if (a.kind !== 'ground') this.fit(a.p, this.green, a);
    this.low(); this.narrow(); this.fly(); this.link(); this.solids = new Grid(CELL); for (const [x, z] of this.cut) this.solid(x, z, 4.8); this.pillars(); this.dress(); this.stroll();
    this.named = [...this.buildings.filter((b) => b.name && b.name.length > 4 && b.area > 150 && !/^(annexe|block|consulate|water tank|food court)/i.test(b.name)), ...this.stands.filter((s) => s.name)];
  }
  fit(p, grid, v) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } v.reach = [a, b, c, d]; grid.add(a - 4, b - 4, c + 4, d + 4, v); }
  // Nothing beside or under the metro's viaduct reaches up into it.
  low() { for (const m of this.metro) for (const [x, z] of along(m, 8)) for (const b of this.walls.at(x, z)) if (b.area && b.h > 7.5 && (inside(b.p, x, z) || edge(b.p, x, z).d < 6)) b.h = 7.2; for (const [x, z] of this.cut) for (const b of this.walls.at(x, z)) if (b.area && (inside(b.p, x, z) || edge(b.p, x, z).d < 5)) b.arch = true; }
  // The map gives the middle of each street. Where houses stand closer than the usual width, the street is as narrow as it really is there.
  narrow() {
    for (const r of this.roads) {
      const free = []; for (const [x, z] of along(r.p, 6)) { let d = r.w / 2 + PAVE; for (const b of this.walls.at(x, z)) { if (!b.area) continue; const e = edge(b.p, x, z).d; if (e < 1.5 || inside(b.p, x, z)) { if (b.area < 900) b.arch = true; continue; } // a drive into a large building ends at its wall
        d = Math.min(d, e); } free.push(d); }
      free.sort((a, b) => a - b); const tight = free[Math.floor(free.length * 0.06)] ?? 9; r.w = Math.max(4.4, Math.min(r.w, 2 * (tight - 0.5))); r.pave = clamp(tight - r.w / 2 - 0.1, 0.35, PAVE);
    }
    this.buildings = this.buildings.filter((b) => !b.arch); for (const [k, l] of this.walls.m) this.walls.m.set(k, l.filter((b) => !b.arch));
  }
  // Richmond Circle flyover: rises from its ends and can be driven.
  fly() {
    const f = this.roads.filter((r) => r.fly), ends = new Map(), id = (p) => p.join(), all = new Map(); for (const r of f) for (const q of [r.p[0], r.p.at(-1)]) ends.set(id(q), (ends.get(id(q)) || 0) + 1);
    for (const r of f) r.p = along(r.p, 8).map(([x, z]) => [x, z]); const dist = all; for (const [k, n] of ends) dist.set(k, n === 1 ? 0 : 1e9);
    for (let t = 0; t < 8; t++) for (const r of f) { const l = lengths(r.p), L = l.at(-1), a = id(r.p[0]), b = id(r.p.at(-1)); dist.set(b, Math.min(dist.get(b), dist.get(a) + L)); dist.set(a, Math.min(dist.get(a), dist.get(b) + L)); }
    for (const r of f) { const l = lengths(r.p), L = l.at(-1), a = dist.get(id(r.p[0])), b = dist.get(id(r.p.at(-1))); r.y = l.map((s) => { const u = clamp(Math.min(a + s, b + L - s) / 90, 0, 1); return DECK * u * u * (3 - 2 * u); }); }
    for (const r of this.roads) for (let i = 0; i < r.p.length - 1; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue; const s = { r, i, ax, az, dx: (bx - ax) / l, dz: (bz - az) / l, l, y0: r.y[i], y1: r.y[i + 1] }, m = r.w / 2 + 9; this.segs.push(s); this.grid.add(Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m, s); }
  }
  link() { for (const r of this.roads) r.p.forEach((q, i) => { const k = q.join(), n = this.nodes.get(k); if (n) n.push([r, i]); else this.nodes.set(k, [[r, i]]); }); for (const r of this.roads) r.ends = r.p.map((q) => this.nodes.get(q.join()).length); this.joints = [...this.nodes.entries()].filter(([, l]) => l.reduce((s, [r, i]) => s + (i === 0 || i === r.p.length - 1 ? 1 : 2), 0) > 2).map(([, l]) => ({ x: l[0][0].p[l[0][1]][0], z: l[0][0].p[l[0][1]][1], r: Math.max(...l.map(([r]) => r.w / 2)) })); this.near = new Grid(CELL); for (const j of this.joints) this.near.add(j.x - 14, j.z - 14, j.x + 14, j.z + 14, j); }
  // Nearest street piece. y: only streets a car at that height could be on. Returns null when there is none close by.
  street(x, z, y = null) {
    let best = null, bd = 1e9, bt = 0; for (const s of this.grid.at(x, z)) { const t = clamp((x - s.ax) * s.dx + (z - s.az) * s.dz, 0, s.l), d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t) - s.r.w / 2; if (y !== null && Math.abs(s.y0 + ((s.y1 - s.y0) * t) / s.l - y) > 2.4) continue; if (d < bd) { bd = d; best = s; bt = t; } }
    return best && { s: best, d: bd, t: bt, h: best.y0 + ((best.y1 - best.y0) * bt) / best.l };
  }
  // What a wheel stands on. y is the height of the car, so the flyover and the street under it are told apart.
  ground(x, z, y = 0) {
    let d = 1e9, up = 0, pave = false; for (const s of this.grid.at(x, z)) { const t = clamp((x - s.ax) * s.dx + (z - s.az) * s.dz, 0, s.l), e = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t) - s.r.w / 2, h = s.y0 + ((s.y1 - s.y0) * t) / s.l; if (h > 0.3) { if (e < 0.4 && h < y + 1.2 && h > up) up = h; continue; } if (e < d) { d = e; pave = e < s.r.pave; } }
    if (up > 0.3) return { h: up + ROAD_Y, surface: 'tarmac' }; if (d < 0) return { h: ROAD_Y, surface: 'tarmac' };
    return { h: ROAD_Y - clamp(d / 1.5, 0, 1) * (ROAD_Y - (pave ? PAVE_Y : 0.02)), surface: d < 3 || !this.soft(x, z) ? 'tarmac' : 'grass' };
  }
  soft(x, z) { return this.green.at(x, z).some((a) => inside(a.p, x, z)); }
  free(x, z, room) { for (const c of this.cut) if (Math.hypot(c[0] - x, c[1] - z) < 7.5 + room) return false; const q = this.street(x, z); if (q && q.d < room) return false; for (const b of this.walls.at(x, z)) if (inside(b.p, x, z) || edge(b.p, x, z).d < room) return false; return true; }
  // The metro on its pillars beside MG Road. None stands in a driving lane.
  pillars() { this.piers = []; const line = this.metro.slice().sort((a, b) => a.length - b.length); for (const m of line) for (const [x, z, a] of along(m, 26)) { if (this.piers.some((q) => Math.hypot(q.x - x, q.z - z) < 20)) continue; let put = null; for (const o of [0, 2, -2, 4, -4, 6, -6, 8, -8]) { const u = x + Math.cos(a) * o, v = z - Math.sin(a) * o; if (this.free(u, v, 1.1)) { put = [u, v]; break; } } if (put) { this.piers.push({ x: put[0], z: put[1], a }); this.solid(put[0], put[1], 1.1); } } }
  solid(x, z, r) { this.solids.add(x - r - 3, z - r - 3, x + r + 3, z + r + 3, [x, z, r]); }
  // Trees, lamps, signals, parked things and people, all standing clear of the driving lanes.
  dress() {
    const R = rng(560001), T = (this.trees = []), put = (x, z, s) => { T.push({ x, z, s, r: R() * 6.28, c: R() }); this.solid(x, z, 0.35 * s); }, spread = new Grid(8), room = (x, z, g) => { for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) if (spread.at(x + u * 8, z + v * 8).some((q) => Math.hypot(q[0] - x, q[1] - z) < g)) return false; spread.add(x, z, x, z, [x, z]); return true; }, off = (r, [x, z, a], side, d) => [x + Math.cos(a) * side * d, z - Math.sin(a) * side * d];
    for (const [x, z] of this.mapTrees) if (this.free(x, z, 0.7) && room(x, z, 3)) put(x, z, 0.9 + R() * 0.5);
    for (const a of this.areas) { if (a.kind !== 'park' && a.kind !== 'grass') continue; const big = /cubbon park$/i.test(a.name), n = Math.min(2600, a.area / (big ? 150 : 190)), [x0, z0, x1, z1] = a.reach; for (let k = 0, t = 0; k < n && t < n * 5; t++) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (!inside(a.p, x, z) || this.areas.some((q) => (q.kind === 'pitch' || q.kind === 'water') && inside(q.p, x, z)) || !this.free(x, z, 1.6) || !room(x, z, 6)) continue; put(x, z, 0.9 + R() * 0.8); k++; } }
    this.lamps = []; this.people = []; this.parked = []; this.stalls = [];
    for (const r of this.roads) {
      if (r.fly) continue; const main = r.kind < 3, pts = along(r.p, main ? 15 : 19); pts.forEach((q, i) => {
        if (i % 2 === 0 && main) { const side = (i / 2) & 1 ? 1 : -1, [x, z] = off(r, q, side, r.w / 2 + 0.9); if (this.free(x, z, 0.5) && room(x, z, 5)) { this.lamps.push({ x, z, a: q[2] + (side > 0 ? -Math.PI / 2 : Math.PI / 2) }); this.solid(x, z, 0.14); } }
        for (const side of [1, -1]) { if (R() > (main ? 0.62 : 0.34)) continue; const d = r.w / 2 + 1.5 + R() * 1.2, [x, z] = off(r, [q[0] + Math.sin(q[2]) * 5, q[1] + Math.cos(q[2]) * 5, q[2]], side, d); if (this.free(x, z, 0.9) && room(x, z, 6)) put(x, z, 0.8 + R() * 0.55); }
        for (const side of [1, -1]) for (let k = 0; k < (r.kind > 4 || /Brigade|Commercial|Church|Gandhi/.test(r.name) ? 3 : 1); k++) { if (R() > 0.3) continue; const s = R() * 14, [x, z] = off(r, [q[0] + Math.sin(q[2]) * s, q[1] + Math.cos(q[2]) * s, q[2]], side, r.w / 2 + 0.5 + R() * 0.9); if (this.free(x, z, 0.3)) this.people.push({ x, z, r: q[2] + (side > 0 ? -1.57 : 1.57) + (R() - 0.5) * 1.6, c: R(), a: q[2], sp: 1.05 + R() * 0.5, still: R() < 0.3 }); }
        if (!main && r.w > 5.6 && R() < 0.34) { const side = R() < 0.5 ? 1 : -1, [x, z] = off(r, q, side, r.w / 2 - 0.75); if (!this.near.at(x, z).some((j) => Math.hypot(j.x - x, j.z - z) < 12)) { this.parked.push({ x, z, a: q[2] + (side > 0 ? 0 : Math.PI), k: R() < 0.55 ? 0 : 1, c: R() }); this.solid(x, z, 0.75); } }
        if (R() < (main ? 0.05 : 0.09)) { const side = R() < 0.5 ? 1 : -1, [x, z] = off(r, q, side, r.w / 2 + 1.4); if (this.free(x, z, 0.9) && room(x, z, 4)) { this.stalls.push({ x, z, a: q[2] + (side > 0 ? -Math.PI / 2 : Math.PI / 2), c: R() }); this.solid(x, z, 0.8); } }
      });
    }
    this.posts = []; for (const [x, z] of this.signals) { const q = this.street(x, z); if (!q || q.s.r.fly) continue; const a = Math.atan2(q.s.dx, q.s.dz), o = q.s.r.w / 2 + 0.7; for (const side of q.s.r.one ? [1] : [1, -1]) { const u = x + Math.cos(a) * o * side, v = z - Math.sin(a) * o * side; if (!this.free(u, v, 0.3) || !room(u, v, 3)) continue; this.posts.push({ x: u, z: v, a: side > 0 ? a : a + Math.PI }); this.solid(u, v, 0.14); } this.stripes ||= []; this.stripes.push({ x, z, a, w: q.s.r.w }); }
  }
  // How far each person can stroll along the pavement before something is in the way.
  stroll() { const clear = (x, z) => this.free(x, z, 0.25) && !this.solids.at(x, z).some(([u, v, r]) => Math.hypot(u - x, v - z) < r + 0.3); for (const p of this.people) { p.lo = p.hi = 0; if (p.still) continue; const go = (d) => { let s = 0; while (s < 15 && clear(p.x + Math.sin(p.a) * d * (s + 1.5), p.z + Math.cos(p.a) * d * (s + 1.5))) s += 1.5; return s * d; }; p.hi = go(1); p.lo = go(-1); } }
  // Walls, posts and the edge of the map. Returns how hard the car hit, in metres a second.
  fence(car) {
    let hit = 0; const B = car.box, [x0, x1, z0, z1] = this.box, R = Math.hypot(B.side, B.front); const e = [[1, 0, x0 - car.x], [-1, 0, car.x - x1], [0, 1, z0 - car.z], [0, -1, car.z - z1]]; for (const [nx, nz, d] of e) if (d > 0) hit = Math.max(hit, car.contact(0, 0, nx, nz, d));
    const up = car.y - car.spec.cg > 1.5; if (up) { const q = this.street(car.x, car.z, car.y - car.spec.cg); if (q && q.s.r.fly && q.d > -1.1) { const s = Math.sign((car.x - q.s.ax) * q.s.dz - (car.z - q.s.az) * q.s.dx) || 1, more = this.grid.at(car.x, car.z).some((o) => o !== q.s && o.r.fly && o.r !== q.s.r && seg(o, car.x, car.z) < o.r.w / 2); if (!more) hit = Math.max(hit, car.contact(0, 0, -s * q.s.dz, s * q.s.dx, Math.min(1, q.d + 1.1))); } return hit; }
    for (const b of this.walls.at(car.x, car.z)) {
      const [a, c, d, f] = b.reach; if (car.x < a - R || car.x > d + R || car.z < c - R || car.z > f + R) continue;
      for (const [cl, cf] of [[B.side, B.front], [-B.side, B.front], [B.side, B.back], [-B.side, B.back], [0, B.front], [0, B.back]]) { const [x, z] = car.point(cl, cf); if (!inside(b.p, x, z)) continue; const q = edge(b.p, x, z), l = q.d || 1e-3; hit = Math.max(hit, car.contact(cl, cf, (q.x - x) / l, (q.z - z) / l, Math.min(q.d, 1.5))); }
      for (const [x, z] of b.p) if (Math.abs(x - car.x) < R && Math.abs(z - car.z) < R) hit = Math.max(hit, car.collide(x, z, 0.12));
    }
    for (const [x, z, r] of this.solids.at(car.x, car.z)) hit = Math.max(hit, car.collide(x, z, r)); return hit;
  }
  // The closest place on a street, pointing along it in the direction traffic goes.
  onto(x, z, want = null) { let b = null, bd = 1e18; for (const s of this.segs) { if (s.r.fly || s.l < 3) continue; const t = clamp((x - s.ax) * s.dx + (z - s.az) * s.dz, 1, s.l - 1), d = (x - s.ax - s.dx * t) ** 2 + (z - s.az - s.dz * t) ** 2; if (d < bd) { bd = d; b = { s, t }; } } const { s, t } = b; let a = Math.atan2(s.dx, s.dz); if (!s.r.one && want !== null && Math.cos(a - want) < 0) a += Math.PI; const o = s.r.one ? 0 : s.r.w / 4; return { x: s.ax + s.dx * t + Math.cos(a) * o, z: s.az + s.dz * t - Math.sin(a) * o, a }; }
  passing(x, z) { let b = null, bd = 55; for (const n of this.named) { const d = Math.hypot(n.mid[0] - x, n.mid[1] - z) - Math.sqrt(n.area || 20000) * 0.5; if (d < bd) { bd = d; b = n; } } return b; }
}
const seg = (s, x, z) => { const t = clamp((x - s.ax) * s.dx + (z - s.az) * s.dz, 0, s.l); return Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t); };
const open2 = (l) => l.map(([x, z]) => [x / 10, z / 10]);
const lengths = (p) => { const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return l; };
// Points every so many metres along a line, always with its own corners' first and last point, and the heading at each.
export function along(p, step) { const o = []; for (let i = 0; i < p.length - 1; i++) { const [a, b] = p[i], [c, d] = p[i + 1], l = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(l / step)), h = Math.atan2(c - a, d - b); for (let k = 0; k < n; k++) o.push([a + ((c - a) * k) / n, b + ((d - b) * k) / n, h]); } o.push([...p.at(-1), o.at(-1)?.[2] ?? 0]); const thin = [o[0]]; for (const q of o.slice(1, -1)) if (Math.hypot(q[0] - thin.at(-1)[0], q[1] - thin.at(-1)[1]) > step * 0.6) thin.push(q); thin.push(o.at(-1)); return thin; }
export function edge(p, x, z) { let bd = 1e9, bx = x, bz = z; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[j], u = p[i][0] - a, v = p[i][1] - b, t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v || 1), 0, 1), q = a + u * t, w = b + v * t, d = Math.hypot(x - q, z - w); if (d < bd) { bd = d; bx = q; bz = w; } } return { d: bd, x: bx, z: bz }; }
export const fill = (p) => ShapeUtils.triangulateShape(p.map(([x, z]) => new Vector2(x, z)), []);

// Traffic on the left, which follows the real streets and one-ways, and waits for whoever is in front. It lives around the player.
export const FLEET = [{ k: 'auto', r: 0.85, n: 1, v: 8.5, l: 2.6 }, { k: 'hatch', r: 0.95, n: 2, v: 10.5, l: 3.7 }, { k: 'scooter', r: 0.45, n: 1, v: 10, l: 1.9 }, { k: 'bus', r: 1.25, n: 4, v: 8, l: 9 }, { k: 'van', r: 1, n: 2, v: 9, l: 4.1 }];
export class Traffic {
  constructor(town, count) { this.t = town; this.R = rng(7); this.cars = Array.from({ length: count }, (_, i) => { const f = [0, 1, 2, 0, 1, 2, 1, 0, 1, 2, 4, 0][i % 12]; return { f, skin: Math.floor(this.R() * 4), on: false, x: 0, z: 0, a: 0, v: 0, wait: 0, skip: 0, spin: 0 }; }); this.fast = town.segs.filter((s) => !s.r.fly && s.l > 6); }
  place(c, px, pz, near) { for (let k = 0; k < 40; k++) { const s = this.fast[Math.floor(this.R() * this.fast.length)], t = this.R() * s.l, x = s.ax + s.dx * t, z = s.az + s.dz * t, d = Math.hypot(x - px, z - pz); if (d > 330 || d < near || (c.f === 3 && s.r.kind > 2) || s.r.kind > 5 || this.R() < s.r.kind * 0.13) continue; if (this.cars.some((o) => o.on && Math.hypot(o.x - x, o.z - z) < 11)) continue; c.r = s.r; c.dir = s.r.one || this.R() < 0.5 ? 1 : -1; c.i = c.dir > 0 ? s.i + 1 : s.i; c.lane = this.R(); c.on = true; c.a = Math.atan2(s.dx, s.dz) + (c.dir < 0 ? Math.PI : 0); const o = this.off(c); c.x = x + Math.cos(c.a) * o; c.z = z - Math.sin(c.a) * o; c.v = 5; c.wait = c.skip = 0; return; } c.on = false; }
  off(c) { const w = c.r.w, half = FLEET[c.f].r + 0.3; if (!c.r.one) return Math.max(w / 4, Math.min(w / 2 - half, 1.3 + c.lane * (w / 2 - half - 1.3))); return (c.lane * 2 - 1) * Math.max(0, w / 2 - half); }
  next(c) { // the next point, or another street at a junction
    const p = c.r.p[c.i], ends = this.t.nodes.get(p.join()), list = []; for (const [r, i] of ends) { if (r.fly) continue; for (const d of [1, -1]) { if (d < 0 && r.one) continue; const q = r.p[i + d]; if (!q || (c.f === 3 && r.kind > 2) || r.kind > 5) continue; const a = Math.atan2(q[0] - p[0], q[1] - p[1]), turn = Math.cos(a - c.a); if (turn < -0.6) continue; list.push([r, i, d, (1.2 + turn) * (r === c.r ? 2.2 : 1) / (1 + r.kind * 0.4)]); } }
    if (!list.length) { c.on = false; return; } let s = this.R() * list.reduce((a, b) => a + b[3], 0); for (const [r, i, d, w] of list) { s -= w; if (s <= 0 || list.at(-1)[0] === r) { c.r = r; c.dir = d; c.i = i + d; return; } }
  }
  step(dt, me, buses = []) {
    this.buses = buses; for (const c of this.cars) {
      const far = Math.hypot(c.x - me.x, c.z - me.z); if (!c.on || far > 380) { this.place(c, me.x, me.z, this.ready ? 170 : 24); if (!c.on) continue; }
      const F = FLEET[c.f]; let p = c.r.p[c.i], o = this.off(c), q = c.r.p[c.i - c.dir] || p, l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, ux = (p[0] - q[0]) / l, uz = (p[1] - q[1]) / l;
      for (let g = 0; g < 4 && (p[0] - c.x) * ux + (p[1] - c.z) * uz < 2.5; g++) { this.next(c); if (!c.on) break; p = c.r.p[c.i]; q = c.r.p[c.i - c.dir]; l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; ux = (p[0] - q[0]) / l; uz = (p[1] - q[1]) / l; o = this.off(c); } if (!c.on) continue;
      // Aim at a point a little ahead on its own line of the street.
      const s = Math.max(0, (c.x - q[0]) * ux + (c.z - q[1]) * uz), t = Math.min(l, s + 4.5 + F.l * 0.5), ax = q[0] + ux * t + uz * o, az = q[1] + uz * t - ux * o, e = Math.atan2(ax - c.x, az - c.z) - c.a, turn = Math.atan2(Math.sin(e), Math.cos(e));
      let want = F.v * (c.r.kind > 3 ? 0.62 : 1) * (1 - 0.6 * Math.min(1, Math.abs(turn) / 0.9)); const sx = Math.sin(c.a), cz = Math.cos(c.a);
      const see = (x, z, r) => { const f = (x - c.x) * sx + (z - c.z) * cz, w = Math.abs((x - c.x) * cz - (z - c.z) * sx), gap = f - F.l / 2 - r; if (f > 0 && gap < 2 + c.v * 0.9 && w < F.r + Math.min(r, 1.2) + 0.25) want = Math.min(want, Math.max(0, (gap - 1.2) * 1.4)); };
      if (c.skip > 0) c.skip -= dt; else for (const d of this.cars) if (d !== c && d.on && Math.abs(d.x - c.x) < 24 && Math.abs(d.z - c.z) < 24) see(d.x, d.z, FLEET[d.f].l / 2); if (!(c.skip > 0)) for (const b of buses) if (Math.abs(b.x - c.x) < 26 && Math.abs(b.z - c.z) < 26) see(b.x, b.z, 4.9); see(me.x, me.z, 2);
      if (c.hurt > 0) { c.hurt -= dt; want = 0; } c.wait = want < 0.4 ? c.wait + dt : 0; if (c.wait > 5 + c.lane * 4) { c.wait = 0; c.skip = 2.5; }
      c.v += clamp(want - c.v, -9 * dt, 2.6 * dt); const k = c.v * dt; c.a += clamp(turn, -1, 1) * Math.min(1, (k * 2.6) / Math.max(3, F.l * 0.7)); c.x += Math.sin(c.a) * k; c.z += Math.cos(c.a) * k;
    }
    this.ready = true;
  }
  // The player against the traffic.
  hit(car) { let hit = 0; if (car.y - car.spec.cg > 2) return 0; for (const c of [...this.cars, ...(this.buses || [])]) { if (!c.on || Math.abs(c.x - car.x) > 9 || Math.abs(c.z - car.z) > 9) continue; const F = FLEET[c.f]; for (let k = 0; k < F.n; k++) { const u = F.n < 2 ? 0 : (k / (F.n - 1) - 0.5) * (F.l - F.r * 2), h = car.collide(c.x + Math.sin(c.a) * u, c.z + Math.cos(c.a) * u, F.r); if (h > 0) { c.hurt = 1.6; c.v *= 0.3; if (h > hit) hit = h; } } } return hit; }
}
