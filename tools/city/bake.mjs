// Turn open map geometry into Dustline's drivable Bengaluru. node tools/city/bake.mjs <osm folder> [out file]
// Everything is true to scale: 1 unit is 1 metre, +X is east and +Z is south, with the origin on MG Road.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { ShapeUtils, Vector2 } from 'three';
import { BLOOM, LANDMARKS, STOPS, ZONES } from './places.mjs';
import { relief } from './relief.mjs';

const SRC = process.argv[2] || 'build/osm', OUT = process.argv[3] || 'godot/assets/city/bengaluru.dlm';
const LAT0 = 12.9757, LON0 = 77.606, KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KZ = 110574;
const X = (lon) => (lon - LON0) * KX, Z = (lat) => -(lat - LAT0) * KZ;
const EXTRA = process.argv[4] || `${SRC}/extra`, extra = (n) => (existsSync(`${EXTRA}/${n}.json`) ? JSON.parse(readFileSync(`${EXTRA}/${n}.json`, 'utf8')).elements : (console.log('  missing', n), []));
const read = (n) => JSON.parse(readFileSync(`${SRC}/${n}.json`, 'utf8')).elements;
const S = 12.78, W = 77.42, N = 13.24, E = 77.82, CELL = 200;
const X0 = Math.floor(X(W) / CELL) * CELL, Z0 = Math.floor(Z(N) / CELL) * CELL, NX = Math.ceil((X(E) - X0) / CELL), NZ = Math.ceil((Z(S) - Z0) / CELL);
let seed = 77; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const q1 = (v) => Math.round(v * 10) / 10, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), log = (...a) => console.log(...a);

// ---- Ways
const CLS = { motorway: 0, trunk: 1, primary: 2, secondary: 3, tertiary: 4, unclassified: 5, residential: 5, living_street: 6 };
const ways = new Map();
for (const f of readdirSync(SRC).filter((f) => /^(major|mn\d+)\.json$/.test(f))) for (const w of read(f.slice(0, -5))) if (w.geometry && w.geometry.length > 1) ways.set(w.id, w);
const count = new Map(), key = (g) => `${g.lat},${g.lon}`;
const inside = (g) => g.lat > S && g.lat < N && g.lon > W && g.lon < E;
for (const w of ways.values()) w.geometry.forEach((g, i) => { const k = key(g); count.set(k, (count.get(k) || 0) + (i === 0 || i === w.geometry.length - 1 ? 2 : 1)); });
log('ways', ways.size);

const english = (t) => { const n = t['name:en'] || t.name || ''; return /[^\u0000-\u024f’–]/.test(n) ? '' : n.replace(/\s+/g, ' ').trim(); };
const names = [''], nameId = new Map([['', 0]]), nid = (s) => { if (!nameId.has(s)) { nameId.set(s, names.length); names.push(s); } return nameId.get(s); };
const nodes = [], nodeId = new Map();
const node = (g) => { const k = key(g); let i = nodeId.get(k); if (i === undefined) { i = nodes.length; nodeId.set(k, i); nodes.push({ x: q1(X(g.lon)), z: q1(Z(g.lat)), e: [], h: 0 }); } return i; };
const edges = [];

function simplify(p, tol) {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const st = [[0, p.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(), dx = p[b][0] - p[a][0], dz = p[b][1] - p[a][1], l = dx * dx + dz * dz; let m = 0, mi = -1;
    for (let i = a + 1; i < b; i++) { const t = l ? clamp(((p[i][0] - p[a][0]) * dx + (p[i][1] - p[a][1]) * dz) / l, 0, 1) : 0, d = Math.hypot(p[i][0] - p[a][0] - dx * t, p[i][1] - p[a][1] - dz * t); if (d > m) { m = d; mi = i; } }
    if (m > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
for (const w of ways.values()) {
  const t = w.tags, link = t.highway.endsWith('_link'), cls = CLS[t.highway.replace('_link', '')], one = t.oneway === 'yes' || t.oneway === '-1' || t.junction === 'roundabout' || cls === 0, ln = parseInt(t.lanes) || 0;
  let lanes, hw;
  if (link) { lanes = clamp(ln || 1, 1, 3); hw = lanes * 1.75 + 1.1; }
  else if (one) { lanes = clamp(ln || [3, 3, 2, 2, 2, 1, 1][cls], 1, 5); hw = lanes * 1.7 + (cls <= 2 ? 0.9 : 0.5); }
  else { lanes = clamp(ln || [4, 4, 4, 2, 2, 2, 1][cls], cls > 5 ? 1 : 2, 8); hw = lanes * 1.65 + [1, 1, 0.7, 1.3, 0.9, 0, 0.8][cls]; }
  if (cls === 5 && !one) hw = clamp(hw, 2.8, 3.6);
  const layer = parseInt(t.layer) || 0, bridge = !!t.bridge && t.bridge !== 'no' && layer >= 0, name = nid(english(t)), ref = nid((/\b(NH|SH|AH) ?-?\d+\w?/i.exec(t.ref || '') || [''])[0].toUpperCase().replace(/([A-Z]+) ?-?/, '$1 ')), limit = parseInt(t.maxspeed) || 0;
  let g = w.geometry; if (t.oneway === '-1') g = g.slice().reverse();
  let run = [];
  const flush = () => {
    if (run.length > 1) {
      const a = node(run[0]), b = node(run[run.length - 1]);
      let p = simplify(run.map((q) => [q1(X(q.lon)), q1(Z(q.lat))]), cls <= 4 ? 0.25 : 0.4).filter((q, i, l) => !i || q[0] !== l[i - 1][0] || q[1] !== l[i - 1][1]);
      if (p.length > 1) {
        const o = [p[0]];
        for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), n = Math.ceil(d / (bridge ? 20 : 25)); for (let k = 1; k <= n; k++) o.push([q1(p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * k) / n), q1(p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * k) / n)]); }
        const s = [0]; for (let i = 1; i < o.length; i++) s.push(s[i - 1] + Math.hypot(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1]));
        edges.push({ a, b, p: o, s, len: s[s.length - 1], cls, hw, lanes, one, link, bridge, layer: bridge ? Math.max(1, layer) : 0, name, round: t.junction === 'roundabout', h: null, ref, limit });
      }
    }
    run = [];
  };
  for (let i = 0; i < g.length; i++) {
    if (!inside(g[i])) { flush(); continue; }
    run.push(g[i]);
    if (run.length > 1 && count.get(key(g[i])) > 1) { const c = g[i]; flush(); run = [c]; }
  }
  flush();
}
edges.sort((a, b) => a.cls - b.cls || a.a - b.a);
const nMajor = edges.findIndex((e) => e.cls > 4);
edges.forEach((e, i) => { nodes[e.a].e.push(i); if (e.b !== e.a) nodes[e.b].e.push(i); });
log('edges', edges.length, 'major', nMajor, 'nodes', nodes.length, 'km', Math.round(edges.reduce((s, e) => s + e.len, 0) / 1000));

// ---- Which bridges really rise? Only those over another road or railway, or long ones. Culverts stay flat.
const GC = 60, segGrid = new Map(), gk = (x, z) => Math.floor(x / GC) * 100003 + Math.floor(z / GC);
const addSeg = (i, j) => { const e = edges[i], a = e.p[j], b = e.p[j + 1], x0 = Math.floor(Math.min(a[0], b[0]) / GC), x1 = Math.floor(Math.max(a[0], b[0]) / GC), z0 = Math.floor(Math.min(a[1], b[1]) / GC), z1 = Math.floor(Math.max(a[1], b[1]) / GC); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 100003 + z; if (!segGrid.has(k)) segGrid.set(k, []); segGrid.get(k).push([i, j]); } };
edges.forEach((e, i) => { for (let j = 0; j + 1 < e.p.length; j++) addSeg(i, j); });
const cross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
const railE = read('rail'), rails = railE.filter((w) => w.type === 'way' && w.tags.railway === 'rail' && w.geometry), railSeg = new Map();
for (const w of rails) { w.p = w.geometry.filter(inside).map((g) => [q1(X(g.lon)), q1(Z(g.lat))]); for (let i = 0; i + 1 < w.p.length; i++) for (const q of [w.p[i], w.p[i + 1], [(w.p[i][0] + w.p[i + 1][0]) / 2, (w.p[i][1] + w.p[i + 1][1]) / 2]]) { const k = gk(...q); if (!railSeg.has(k)) railSeg.set(k, []); railSeg.get(k).push([w.p[i], w.p[i + 1]]); } }
const group = new Map(); // bridges joined end to end rise together
const find = (i) => { while (group.get(i) !== i) { group.set(i, group.get(group.get(i))); i = group.get(i); } return i; };
edges.forEach((e, i) => { if (e.bridge) group.set(i, i); });
for (const n of nodes) { const b = n.e.filter((i) => edges[i].bridge); for (let i = 1; i < b.length; i++) group.set(find(b[i]), find(b[0])); }
const rises = new Map();
for (const i of group.keys()) {
  const e = edges[i], r = find(i); let up = rises.get(r) || { len: 0, over: false }; up.len += e.len;
  for (let j = 0; j + 1 < e.p.length && !up.over; j++) {
    const a = e.p[j], b = e.p[j + 1];
    for (const k of new Set([gk(...a), gk(...b)])) {
      for (const [o, q] of segGrid.get(k) || []) { const f = edges[o]; if (o !== i && f.layer < e.layer && f.a !== e.a && f.b !== e.a && f.a !== e.b && f.b !== e.b && cross(a, b, f.p[q], f.p[q + 1])) { up.over = true; break; } }
      for (const [c, d] of railSeg.get(k) || []) if (cross(a, b, c, d)) up.over = true;
    }
  }
  rises.set(r, up);
}
let raised = 0;
for (const i of group.keys()) { const u = rises.get(find(i)); if (!u.over && u.len < 260) { edges[i].bridge = false; edges[i].layer = 0; } else raised++; }
log('raised bridges', raised, 'of', group.size);
// Ramps: heights spread out from the ends of a bridge and fall away along the roads that carry on from it.
const deck = (l) => 6.4 + (l - 1) * 6, heap = [];
for (const n of nodes) { const b = n.e.filter((i) => edges[i].bridge); if (b.length) { n.h = Math.max(...b.map((i) => deck(edges[i].layer))); } }
nodes.forEach((n, i) => { if (n.h > 0) heap.push([n.h, i, -1]); });
const dirAt = (e, n) => { const p = e.p, L = p.length - 1, u = e.a === n ? [p[1][0] - p[0][0], p[1][1] - p[0][1]] : [p[L - 1][0] - p[L][0], p[L - 1][1] - p[L][1]], l = Math.hypot(...u) || 1; return [u[0] / l, u[1] / l]; };
heap.sort((a, b) => a[0] - b[0]);
while (heap.length) {
  const [h, i, from] = heap.pop(), n = nodes[i]; if (h < n.h - 1e-6) continue;
  for (const ei of n.e) {
    const e = edges[ei]; if (ei === from || e.bridge) continue;
    let straight = false; for (const o of n.e) if (o !== ei && (edges[o].bridge || o === from)) { const u = dirAt(edges[o], i), v = dirAt(e, i); if (u[0] * v[0] + u[1] * v[1] < -0.8) straight = true; }
    const g = e.cls > 4 ? 0.12 : straight ? 0.055 : 0.1, m = e.a === i ? e.b : e.a, nh = h - g * e.len;
    e.gr = Math.min(e.gr || 9, g);
    if (nh > nodes[m].h + 0.01) { nodes[m].h = nh; let lo = 0, hi = heap.length; while (lo < hi) { const q = (lo + hi) >> 1; heap[q][0] < nh ? (lo = q + 1) : (hi = q); } heap.splice(lo, 0, [nh, m, ei]); }
  }
}
for (const e of edges) {
  const ha = nodes[e.a].h, hb = nodes[e.b].h, g = e.gr || 0.06, D = e.bridge ? deck(e.layer) : 0;
  const f = (s) => { let h = Math.max(D, ha - g * s, hb - g * (e.len - s), 0); if (ha < D) h = Math.min(h, ha + 0.07 * s); if (hb < D) h = Math.min(h, hb + 0.07 * (e.len - s)); return h; };
  // Put a point where a ramp meets the ground, and every 18 m up it, so its shape survives.
  if (ha > 0 || hb > 0 || D > 0) {
    const o = [e.p[0]], s = [0];
    for (let i = 1; i < e.p.length; i++) { const d = e.s[i] - e.s[i - 1], n = Math.max(1, Math.ceil(d / 18)); for (let k = 1; k <= n; k++) { o.push([q1(e.p[i - 1][0] + ((e.p[i][0] - e.p[i - 1][0]) * k) / n), q1(e.p[i - 1][1] + ((e.p[i][1] - e.p[i - 1][1]) * k) / n)]); s.push(e.s[i - 1] + (d * k) / n); } }
    e.p = o; e.s = s;
  }
  e.h = e.s.map((s) => clamp(f(s), 0, 25.4)); e.h[0] = Math.min(25.4, ha); e.h[e.h.length - 1] = Math.min(25.4, hb); e.top = Math.max(...e.h);
}

// ---- Junctions: how far each road's kerbs and paint stop short of the others
for (const e of edges) { e.t0 = 0; e.t1 = 0; }
nodes.forEach((n, i) => {
  n.cls = Math.min(...n.e.map((k) => edges[k].cls)); n.r = n.e.length > 1 ? Math.max(...n.e.map((k) => edges[k].hw)) : 0;
  if (n.e.length === 2) { n.r = Math.min(...n.e.map((k) => edges[k].hw)); const [u, v] = n.e.map((k) => dirAt(edges[k], i)); if (u[0] * v[0] + u[1] * v[1] < -0.5) return; }
  if (n.e.length < 2) return;
  for (const k of n.e) {
    const e = edges[k], u = dirAt(e, i); let t = 0;
    for (const o of n.e) if (o !== k) { const v = dirAt(edges[o], i), c = u[0] * v[0] + u[1] * v[1], s = Math.sqrt(Math.max(0.05, 1 - c * c)); if (c < -0.94) continue; t = Math.max(t, Math.min(28, edges[o].hw / s + (c > 0 ? (e.hw * c) / s : 0))); }
    if (e.a === i) e.t0 = Math.max(e.t0, t); if (e.b === i) e.t1 = Math.max(e.t1, t);
  }
});
// The right-hand side of a one-way road is a median when another carriageway runs back along it.
for (let i = 0; i < nMajor; i++) {
  const e = edges[i]; if (!e.one || e.link || e.round) continue;
  const j = (e.p.length / 2) | 0, a = e.p[j - 1], b = e.p[j], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], r = [-u[1], u[0]];
  let best = 99;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const [o, q] of segGrid.get((Math.floor(m[0] / GC) + dx) * 100003 + Math.floor(m[1] / GC) + dz) || []) {
    const f = edges[o]; if (o === i || !f.one || f.link || !f.p[q + 1]) continue;
    const c = f.p[q], d = f.p[q + 1], k = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1; if (((d[0] - c[0]) * u[0] + (d[1] - c[1]) * u[1]) / k > -0.9) continue;
    const t = ((m[0] - c[0]) * (d[0] - c[0]) + (m[1] - c[1]) * (d[1] - c[1])) / (k * k); if (t < -0.2 || t > 1.2) continue;
    const s = (c[0] - m[0]) * r[0] + (c[1] - m[1]) * r[1]; if (s > 0 && s < 34) best = Math.min(best, s - f.hw - e.hw);
  }
  if (best < 22) { e.med = clamp(best, 0.4, 6); if (best < 0.4) e.hw = Math.max(e.lanes * 1.5, e.hw + (best - 0.5) / 2); }
}

const near = new Map(); // edges by 60 m square, a little wider than they are
edges.forEach((e, i) => { const done = new Set(); for (const p of e.p) for (const [dx, dz] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) { const k = gk(p[0] + dx, p[1] + dz); if (!done.has(k)) { done.add(k); if (!near.has(k)) near.set(k, []); near.get(k).push([i]); } } });
const bit2 = (q, x, z, h) => { for (let j = 0; j + 1 < q.p.length; j++) { const a = q.p[j], b = q.p[j + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < q.hw + 0.9 && Math.abs(q.h[j] + (q.h[j + 1] - q.h[j]) * t - h) < 2.5) return true; } return false; };
// Where the strip beside a road would land on another road (a slip lane, a service road), leave the kerb out.
for (let i = 0; i < edges.length; i++) {
  const e = edges[i]; e.pf = new Uint8Array(e.p.length); const o = e.hw + (e.cls <= 4 ? 1.3 : 0.8);
  for (let j = 0; j + 1 < e.p.length; j++) {
    const a = e.p[j], b = e.p[j + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], h = (e.h[j] + e.h[j + 1]) / 2;
    for (const [bit, sd] of [[1, 1], [2, -1]]) for (const f of [0.2, 0.5, 0.8]) {
      if (e.pf[j] & bit) break; const x = a[0] + (b[0] - a[0]) * f + u[1] * o * sd, z = a[1] + (b[1] - a[1]) * f - u[0] * o * sd;
      for (const [k] of near.get(gk(x, z)) || []) { if (k === i) continue; const q = edges[k]; if (bit2(q, x, z, h)) { e.pf[j] |= bit; break; } }
    }
  }
}

// ---- A 2.5 m picture of what is already taken, so nothing is built on a road, lake or another building
const R = 2.5, MX = Math.ceil((NX * CELL) / R), MZ = Math.ceil((NZ * CELL) / R), taken = new Uint8Array(MX * MZ); // 1 road, 2 water, 4 park, 8 building, 16 rail, 32 kept clear
const at = (x, z) => { const i = Math.floor((x - X0) / R), j = Math.floor((z - Z0) / R); return i < 0 || j < 0 || i >= MX || j >= MZ ? -1 : j * MX + i; };
const stroke = (a, b, w, bit) => { // every square whose middle is within w of the line
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 0.01, i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - w - X0) / R)), i1 = Math.min(MX - 1, Math.floor((Math.max(a[0], b[0]) + w - X0) / R)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - w - Z0) / R)), j1 = Math.min(MZ - 1, Math.floor((Math.max(a[1], b[1]) + w - Z0) / R));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = X0 + (i + 0.5) * R - a[0], z = Z0 + (j + 0.5) * R - a[1], t = clamp((x * dx + z * dz) / L, 0, 1); if ((x - dx * t) ** 2 + (z - dz * t) ** 2 <= w * w) taken[j * MX + i] |= bit; }
};
for (const e of edges) { const w = e.hw + (e.cls <= 4 ? 1.7 : 0.9); for (let i = 0; i + 1 < e.p.length; i++) stroke(e.p[i], e.p[i + 1], w, 1); }
for (const w of rails) for (let i = 0; i + 1 < w.p.length; i++) stroke(w.p[i], w.p[i + 1], 6, 16);

// ---- Lakes and parks
const ring = (g) => g.map((q) => [q1(X(q.lon)), q1(Z(q.lat))]);
function rings(el) {
  if (el.type === 'way') return el.geometry && el.geometry.length > 3 ? [[ring(el.geometry), []]] : [];
  const join = (role) => { const parts = (el.members || []).filter((m) => m.type === 'way' && m.geometry && (m.role || 'outer') === role).map((m) => ring(m.geometry)), out = []; while (parts.length) { let r = parts.pop(), go = true; while (go && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1])) { go = false; for (let i = 0; i < parts.length; i++) { const p = parts[i], e = r[r.length - 1]; if (p[0][0] === e[0] && p[0][1] === e[1]) { r = r.concat(p.slice(1)); parts.splice(i, 1); go = true; break; } const q = p[p.length - 1]; if (q[0] === e[0] && q[1] === e[1]) { r = r.concat(p.slice(0, -1).reverse()); parts.splice(i, 1); go = true; break; } } } if (r.length > 3) out.push(r); } return out; };
  const inner = join('inner'), pin = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  return join('outer').map((o) => [o, inner.filter((h) => pin(h[0], o))]);
}
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(a / 2); };
const layers = { water: { v: [], i: [] }, park: { v: [], i: [] }, runway: { v: [], i: [] } }, lakes = [], parks = [], shore = [], greens = [], pools = [];
// Big triangles are cut up so they can follow the ground. Edges are always cut at their middle, so neighbours still meet.
const fine = (P, most, out) => { const d = [0, 1, 2].map((i) => Math.hypot(P[i][0] - P[(i + 1) % 3][0], P[i][1] - P[(i + 1) % 3][1])), i = d.indexOf(Math.max(...d)); if (d[i] <= most) { out.push(P); return; } const a = P[i], b = P[(i + 1) % 3], c = P[(i + 2) % 3], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; fine([a, m, c], most, out); fine([m, b, c], most, out); };
for (const el of read('area')) {
  const t = el.tags, kind = t.natural === 'water' ? 'water' : t.leisure ? 'park' : t.landuse === 'forest' ? 'park' : t.aeroway && el.geometry ? 'runway' : ''; if (!kind) continue;
  if (kind === 'runway') { const p = ring(el.geometry); for (let i = 0; i + 1 < p.length; i++) { stroke(p[i], p[i + 1], 60, 32); const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) || 1, n = [((p[i][1] - p[i + 1][1]) / l) * 23, ((p[i + 1][0] - p[i][0]) / l) * 23], o = layers.runway.v.length / 2; for (const [q, s] of [[p[i], 1], [p[i], -1], [p[i + 1], 1], [p[i + 1], -1]]) layers.runway.v.push(q[0] + n[0] * s, q[1] + n[1] * s); layers.runway.i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } continue; }
  for (let [o, h] of rings(el)) {
    const A = area(o); if (A < (kind === 'water' ? 900 : 700)) continue;
    if (o.some((p) => p[0] < X0 || p[1] < Z0 || p[0] > X0 + NX * CELL || p[1] > Z0 + NZ * CELL)) continue;
    o = simplify(o, 1.2).slice(0, -1); h = h.map((r) => simplify(r, 1.2).slice(0, -1)).filter((r) => r.length > 2); if (o.length < 3) continue;
    const V = (r) => r.map((p) => new Vector2(p[0], p[1])), c = V(o), hs = h.map(V);
    if (ShapeUtils.isClockWise(c)) c.reverse(); hs.forEach((r) => { if (!ShapeUtils.isClockWise(r)) r.reverse(); });
    const f = ShapeUtils.triangulateShape(c, hs), all = c.concat(...hs), L = layers[kind], ids = new Map(), vert = (p) => { const k = `${p[0]},${p[1]}`; if (!ids.has(k)) { ids.set(k, L.v.length / 2); L.v.push(p[0], p[1]); } return ids.get(k); };
    const bit = kind === 'water' ? 2 : 4;
    for (const [a, b, d] of f) {
      const cut = []; fine([a, b, d].map((k) => [all[k].x, all[k].y]), kind === 'water' ? 170 : 110, cut); for (const q of cut) L.i.push(...q.map(vert));
      const P = [all[a], all[b], all[d]], x0 = Math.min(...P.map((p) => p.x)), x1 = Math.max(...P.map((p) => p.x)), z0 = Math.min(...P.map((p) => p.y)), z1 = Math.max(...P.map((p) => p.y));
      const side = (p, q, x, z) => (q.x - p.x) * (z - p.y) - (q.y - p.y) * (x - p.x);
      for (let z = z0; z <= z1 + R; z += R) for (let x = x0; x <= x1 + R; x += R) { const s1 = side(P[0], P[1], x, z), s2 = side(P[1], P[2], x, z), s3 = side(P[2], P[0], x, z); if ((s1 >= -3 && s2 >= -3 && s3 >= -3) || (s1 <= 3 && s2 <= 3 && s3 <= 3)) { const k = at(x, z); if (k >= 0) taken[k] |= bit; } }
    }
    const cx = o.reduce((s, p) => s + p[0], 0) / o.length, cz = o.reduce((s, p) => s + p[1], 0) / o.length, nm = english(t);
    if (kind === 'water') { pools.push({ o, cx, cz, A }); shore.push(c.map((p) => [p.x, p.y])); if (nm && A > 40000) lakes.push({ name: nm, x: Math.round(cx), z: Math.round(cz), r: Math.round(Math.sqrt(A)) }); }
    else if (t.leisure === 'park' && A > 2500) greens.push({ nm, cx, cz, A });
    if (kind === 'park' && nm && A > 5000 && nm.length < 34) parks.push({ name: nm, x: Math.round(cx), z: Math.round(cz), r: Math.round(Math.sqrt(A)) });
  }
}
log('lakes', lakes.length, 'water tris', layers.water.i.length / 3, 'park tris', layers.park.i.length / 3);

// ---- Metro: one viaduct for each pair of tracks
const metro = [], seen = new Map(), stations = railE.filter((n) => n.type === 'node' && n.tags.station === 'subway' && inside(n)).map((n) => ({ name: english(n.tags).replace(/ \(Proposed\)/, ''), x: q1(X(n.lon)), z: q1(Z(n.lat)) })).filter((s) => s.name);
const LINE = (n) => (/yellow/i.test(n) ? 2 : /pink/i.test(n) ? 3 : /2A|2B|blue/i.test(n) ? 4 : /Reach (1|2)(A|B)?$|UG1/i.test(n) ? 0 : /Reach|UG2|green/i.test(n) ? 1 : 0);
for (const w of railE.filter((w) => w.type === 'way' && w.tags.railway === 'subway' && w.geometry && !w.tags.service).sort((a, b) => b.geometry.length - a.geometry.length)) {
  const p = w.geometry.filter(inside).map((g) => [X(g.lon), Z(g.lat)]), line = LINE(w.tags.name || ''), down = !!w.tags.tunnel && w.tags.tunnel !== 'no'; let run = [];
  const flush = () => { if (run.length > 1) metro.push({ line, down, p: run }); run = []; };
  const mine = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), n = Math.max(1, Math.round(l / 14));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const q = [q1(p[i][0] + ((p[i + 1][0] - p[i][0]) * k) / n), q1(p[i][1] + ((p[i + 1][1] - p[i][1]) * k) / n)]; let dup = false;
      const cx = Math.floor(q[0] / 16), cz = Math.floor(q[1] / 16);
      for (let a = -1; a <= 1 && !dup; a++) for (let b = -1; b <= 1; b++) if ((seen.get((cx + a) * 100003 + cz + b) || []).some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 13)) { dup = true; break; }
      if (dup) { if (run.length) { run.push(q); flush(); } } else { run.push(q); mine.push(q); }
    }
  }
  flush();
  for (const q of mine) { const k = Math.floor(q[0] / 16) * 100003 + Math.floor(q[1] / 16); if (!seen.has(k)) seen.set(k, []); seen.get(k).push(q); }
}
log('metro km', (metro.reduce((s, m) => s + m.p.length * 14, 0) / 1000).toFixed(1), 'stations', stations.length);

// ---- Landmarks: stand each one on free ground, facing the nearest main road
const box = (x, z, w, d, yaw, f) => { const s = Math.sin(yaw), c = Math.cos(yaw), nx = Math.ceil(w / 2), nz = Math.ceil(d / 2); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const l = (i / nx - 0.5) * w, q = (j / nz - 0.5) * d, k = at(x + l * c + q * s, z - l * s + q * c); if (k < 0 || f(k) === false) return false; } return true; };
const nearMajor = (x, z, ok, far = 900, pull = () => 1) => { let best = null, bd = far; for (let i = 0; i < nMajor; i++) { const e = edges[i]; if (!ok(e)) continue; for (let j = 0; j + 1 < e.p.length; j++) { const a = e.p[j], b = e.p[j + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) * pull(e); if (d < bd) { bd = d; best = { e, i, j, x: a[0] + dx * t, z: a[1] + dz * t, dx, dz, d }; } } } return best; };
const landmarks = LANDMARKS.map(([id, name, lat, lon, w, d, clear]) => {
  let x = X(lon), z = Z(lat); const n = nearMajor(x, z, (e) => !e.link && e.top < 1), yaw = n ? Math.atan2(n.x - x, n.z - z) : 0;
  let done = false; for (let r = 0; r < 120 && !done; r += 4) for (let a = 0; a < 16 && !done; a++) { const px = x + Math.cos(a * 0.3927) * r, pz = z + Math.sin(a * 0.3927) * r; if (box(px, pz, w, d, yaw, (k) => (taken[k] & 1) === 0)) { x = px; z = pz; done = true; } }
  if (!done) log('  no clear ground for', name);
  for (let u = -clear; u <= clear; u += R) for (let v = -clear; v <= clear; v += R) if (u * u + v * v < clear * clear) { const k = at(x + u, z + v); if (k >= 0) taken[k] |= 32; }
  // Keep the view open from the road in front.
  const S = Math.sin(yaw), C = Math.cos(yaw); for (let f = 0; f < d / 2 + 75; f += R) for (let l = -w / 2 - 8; l <= w / 2 + 8; l += R) { const k = at(x + l * C + f * S, z - l * S + f * C); if (k >= 0) taken[k] |= 32; }
  return { id, name, x: q1(x), z: q1(z), yaw: +yaw.toFixed(3), w, d };
});
for (const s of stations) { const m = metro.filter((m) => !m.down); let bd = 60, b = null; for (const l of m) for (let i = 0; i + 1 < l.p.length; i++) { const d = Math.hypot(l.p[i][0] - s.x, l.p[i][1] - s.z); if (d < bd) { bd = d; b = [l.p[i], l.p[i + 1]]; } } if (b) { s.x = b[0][0]; s.z = b[0][1]; s.yaw = +Math.atan2(b[1][0] - b[0][0], b[1][1] - b[0][1]).toFixed(3); s.up = 1; } }

// ---- Outdoor gyms and playgrounds: where the open map has them, and a gym in most other parks
const sports = [], clear = (x, z, w, d, yaw, ok, far) => { for (let r = 0; r <= far; r += 4) for (let a = 0; a < (r ? 12 : 1); a++) { const px = x + Math.cos(a * 0.5236) * r, pz = z + Math.sin(a * 0.5236) * r; if (box(px, pz, w, d, yaw, ok)) return [q1(px), q1(pz)]; } return null; };
const set = (x, z, k, name, ok, far) => { if (sports.some((s) => Math.hypot(s[0] - x, s[1] - z) < (s[3] === k ? 45 : 4))) return false; const n = nearest(x, z, 220), yaw = n ? Math.atan2(n.x - x, n.z - z) : 0, [w, d] = k ? [11, 9] : [15, 11], q = clear(x, z, w, d, yaw, ok, far); if (!q) return false; box(...q, w + 3, d + 3, yaw, (i) => { taken[i] |= 32; }); sports.push([...q, +yaw.toFixed(2), k, name]); return true; };
const nearest = (x, z, far) => { let best = null, bd = far; for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (const [i, j] of segGrid.get((Math.floor(x / GC) + dx) * 100003 + Math.floor(z / GC) + dz) || []) { const e = edges[i], a = e.p[j], b = e.p[j + 1]; if (!b) continue; const ux = b[0] - a[0], uz = b[1] - a[1], t = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1), 0, 1), d = Math.hypot(a[0] + ux * t - x, a[1] + uz * t - z); if (d < bd) { bd = d; best = { e, i, x: a[0] + ux * t, z: a[1] + uz * t, ux, uz, d }; } } return best; };
const free = (k) => taken[k] === 0 || taken[k] === 4, inGreen = (k) => taken[k] === 4, parkName = (x, z) => { let n = '', bd = 1; for (const g of greens) { const d = Math.hypot(g.cx - x, g.cz - z) / (Math.sqrt(g.A) * 0.75); if (g.nm && d < bd) { bd = d; n = g.nm; } } return n.length < 34 ? n : ''; };
for (const g of extra('gyms')) { const c = g.center || g; if (c.lat && inside(c)) { const x = X(c.lon), z = Z(c.lat); set(x, z, g.tags.leisure === 'playground' ? 1 : 0, parkName(x, z), free, 40); } }
const mapped = sports.length;
for (const g of greens) { const far = Math.min(140, Math.sqrt(g.A) * 0.6); set(g.cx, g.cz, 0, g.nm.length < 34 ? g.nm : '', inGreen, far); }
log('gyms and playgrounds from the map', mapped, 'gyms added in parks', sports.length - mapped);

// ---- Bus stops: real places and names, set on the left-hand kerb of the nearest street
const halts = [];
{
  const trips = new Map(), f = `${EXTRA}/stops.geojson`, tidy = (s) => s.replace(/\s+/g, ' ').trim().replace(/\b[A-Z]{5,}\b/g, (w) => w[0] + w.slice(1).toLowerCase()), code = (r) => r.split(' ')[0];
  const all = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).features : []; if (!all.length) log('  no bus stop file');
  for (const q of all) for (const r of new Set(q.properties.route_list.map(code))) trips.set(r, (trips.get(r) || 0) + q.properties.trip_count / q.properties.route_count);
  for (const q of all.sort((a, b) => b.properties.route_count - a.properties.route_count)) {
    const [lon, lat] = q.geometry.coordinates; if (!inside({ lat, lon })) continue;
    const x = X(lon), z = Z(lat), n = nearest(x, z, 45); if (!n) continue; let e = n.e; if (e.link || e.cls === 0 || e.cls === 6 || e.top > 0.3 || e.len < 40) continue;
    const l = Math.hypot(n.ux, n.uz) || 1, left = ((x - n.x) * n.uz - (z - n.z) * n.ux) / l, sd = e.one ? 1 : left >= 0 ? 1 : -1;
    let s = 0, bd = 1e9; for (let j = 0; j + 1 < e.p.length; j++) { const a = e.p[j], b = e.p[j + 1], ux = b[0] - a[0], uz = b[1] - a[1], t = clamp(((n.x - a[0]) * ux + (n.z - a[1]) * uz) / (ux * ux + uz * uz || 1), 0, 1), d = Math.hypot(a[0] + ux * t - n.x, a[1] + uz * t - n.z); if (d < bd) { bd = d; s = e.s[j] + (e.s[j + 1] - e.s[j]) * t; } }
    const lo = e.t0 + 9, hi = e.len - e.t1 - 9; if (hi < lo) continue; s = clamp(s, lo, hi);
    const name = tidy(q.properties.name); if (!name || name.length > 40 || halts.some((h) => h.i === n.i && h.sd === sd && Math.abs(h.s - s) < 45)) continue;
    const routes = [...new Set(q.properties.route_list.map(code))].sort((a, b) => trips.get(b) - trips.get(a)).slice(0, 4).join('  ');
    if (!routes) continue; // no bus calls there any more
    halts.push({ i: n.i, s, sd, name: nid(name), routes: nid(routes), x: n.x, z: n.z, n: Math.min(255, q.properties.route_count) });
  }
  log('bus stops', halts.length, 'of', all.length);
}

// ---- Places people steer by: malls, big hospitals, colleges, markets, stations. Public places only.
const KINDS = { mall: 'mall', hospital: 'hospital', college: 'college', university: 'college', police: 'police', bus_station: 'bus', marketplace: 'market', library: 'library', theatre: 'theatre', museum: 'museum', stadium: 'stadium', zoo: 'zoo' };
const pois = []; for (const q of extra('pois')) { const t = q.tags || {}, k = KINDS[t.shop] || KINDS[t.amenity] || KINDS[t.tourism] || KINDS[t.leisure], c = q.center || q, nm = english(t); if (!k || !nm || nm.length < 5 || nm.length > 34 || !c.lat || !inside(c) || /\b(dr|mr|mrs|clinic|department|dept|block|hostel|gate)\b/i.test(nm)) continue; if (k === 'hospital' && !/hospital/i.test(nm)) continue; if (k === 'college' && !/college|university|institute of|IIM|IISc/i.test(nm)) continue; const x = Math.round(X(c.lon)), z = Math.round(Z(c.lat)); if (!pois.some((p) => p.name === nm && Math.hypot(p.x - x, p.z - z) < 900)) pois.push({ name: nm, x, z, k }); }
log('places to steer by', pois.length);
const pinks = extra('trees').filter((t) => /tabebuia (rosea|impet|avell|hetero)|handroanthus/i.test(t.tags.species || '') && inside(t)).map((t) => [q1(X(t.lon)), q1(Z(t.lat))]).filter(([x, z]) => { const k = at(x, z); return k >= 0 && (taken[k] & ~36) === 0; });

// ---- The lie of the land, in metres above the sea, every 100 m
const HC = 100, HX = NX * 2, HZ = NZ * 2, hill = relief(`${EXTRA}/dem`, HX, HZ, (i, j) => [LAT0 - (Z0 + (j + 0.5) * HC) / KZ, LON0 + (X0 + (i + 0.5) * HC) / KX], 1.2);
const level = (x, z, near, far, y) => { for (let j = Math.floor((z - far - Z0) / HC); j <= (z + far - Z0) / HC; j++) for (let i = Math.floor((x - far - X0) / HC); i <= (x + far - X0) / HC; i++) { if (i < 0 || j < 0 || i >= HX || j >= HZ) continue; const d = Math.hypot(X0 + (i + 0.5) * HC - x, Z0 + (j + 0.5) * HC - z), t = clamp((far - d) / (far - near), 0, 1), k = j * HX + i; hill[k] += (y - hill[k]) * t * t * (3 - 2 * t); } };
const ground = (x, z) => hill[clamp(Math.round((z - Z0) / HC - 0.5), 0, HZ - 1) * HX + clamp(Math.round((x - X0) / HC - 0.5), 0, HX - 1)];
// Lakes lie level, and so does the ground a landmark stands on.
for (const q of pools) { if (q.A < 8000) continue; const hs = q.o.map((p) => ground(p[0], p[1])).sort((a, b) => a - b), y = hs[hs.length >> 2], x0 = Math.min(...q.o.map((p) => p[0])), x1 = Math.max(...q.o.map((p) => p[0])), z0 = Math.min(...q.o.map((p) => p[1])), z1 = Math.max(...q.o.map((p) => p[1])); const pin = (x, z) => { let c = false; for (let i = 0, j = q.o.length - 1; i < q.o.length; j = i++) if (q.o[i][1] > z !== q.o[j][1] > z && x < ((q.o[j][0] - q.o[i][0]) * (z - q.o[i][1])) / (q.o[j][1] - q.o[i][1]) + q.o[i][0]) c = !c; return c; }; const hit = new Set(); for (let j = Math.floor((z0 - Z0) / HC) - 1; j <= (z1 - Z0) / HC + 1; j++) for (let i = Math.floor((x0 - X0) / HC) - 1; i <= (x1 - X0) / HC + 1; i++) { const x = X0 + (i + 0.5) * HC, z = Z0 + (j + 0.5) * HC; if (i >= 0 && j >= 0 && i < HX && j < HZ && [[0, 0], [70, 0], [-70, 0], [0, 70], [0, -70]].some(([a, b]) => pin(x + a, z + b))) hit.add(j * HX + i); } for (const k of hit) hill[k] = y; }
for (const m of landmarks) { const r = Math.max(m.w, m.d); level(m.x, m.z, r * 0.5 + 75, r * 0.5 + 330, ground(m.x, m.z)); }
{ let a = 1e9, b = -1e9; for (const h of hill) { a = Math.min(a, h); b = Math.max(b, h); } log('ground from', a.toFixed(0), 'to', b.toFixed(0), 'm'); }

// ---- How built-up is it here? Kilometres of street per square kilometre, on a 500 m grid.
const DN = 500, DX = Math.ceil((NX * CELL) / DN), dens = new Float32Array(DX * Math.ceil((NZ * CELL) / DN) + DX);
for (const e of edges) for (let i = 0; i + 1 < e.p.length; i++) { const k = Math.floor((e.p[i][1] - Z0) / DN) * DX + Math.floor((e.p[i][0] - X0) / DN); dens[k] += (e.s[i + 1] - e.s[i]) / 250; }
const density = (x, z) => dens[clamp(Math.floor((z - Z0) / DN) * DX + Math.floor((x - X0) / DN), 0, dens.length - 1)];
const zones = ZONES.map(([la, lo, r, k]) => [X(lo), Z(la), r, k]);
const zone = (x, z) => { for (const [a, b, r, k] of zones) if ((x - a) ** 2 + (z - b) ** 2 < r * r) return k; return density(x, z) > 9 ? 'homes' : x * x + z * z < 8e7 ? 'green' : 'edge'; };

// ---- Buildings, lot by lot along every street. Styles: 0 house, 1 shop-house, 2 flats, 3 glass office, 4 old market, 5 villa, 6 shed, 7 hotel or mid-rise
const blds = [], pick = (o) => { let t = rnd() * o.reduce((s, q) => s + q[1], 0); for (const [v, w] of o) if ((t -= w) <= 0) return v; return o[0][0]; };
const MIX = {
  main: { market: [[4, 8], [1, 3], [7, 1]], cbd: [[7, 5], [1, 4], [3, 3]], tech: [[3, 7], [7, 2], [1, 2]], works: [[6, 5], [1, 3], [7, 1]], green: [[1, 7], [0, 2], [7, 2]], homes: [[1, 8], [7, 2], [2, 1]], flats: [[1, 5], [2, 4], [7, 1], [3, 1]], edge: [[1, 4], [0, 3], [6, 1], [2, 1]] },
  side: { market: [[4, 8], [1, 3]], cbd: [[1, 3], [0, 3], [7, 2]], tech: [[7, 2], [2, 3], [0, 4], [3, 2]], works: [[6, 6], [0, 2]], green: [[0, 5], [5, 4], [1, 1]], homes: [[0, 8], [1, 1], [2, 1], [5, 1]], flats: [[0, 5], [2, 4], [5, 1]], edge: [[0, 5], [5, 2], [2, 1]] },
};
const SIZE = { 0: () => [8 + rnd() * 5, 9 + rnd() * 5, pick([[1, 1], [2, 4], [3, 4], [4, 2]])], 1: () => [6.5 + rnd() * 7, 10 + rnd() * 6, pick([[2, 3], [3, 5], [4, 3], [5, 1]])], 2: () => [18 + rnd() * 16, 14 + rnd() * 7, 5 + Math.floor(rnd() ** 1.6 * 15)], 3: () => [28 + rnd() * 32, 24 + rnd() * 20, 5 + Math.floor(rnd() * 10)], 4: () => [5 + rnd() * 4, 9 + rnd() * 5, pick([[2, 4], [3, 5], [4, 2]])], 5: () => [11 + rnd() * 5, 10 + rnd() * 5, pick([[1, 2], [2, 5]])], 6: () => [18 + rnd() * 22, 16 + rnd() * 16, 2], 7: () => [14 + rnd() * 12, 13 + rnd() * 9, 4 + Math.floor(rnd() * 6)] };
const BACK = { 0: 1.6, 1: 0.4, 2: 7, 3: 11, 4: 0.2, 5: 4, 6: 5, 7: 2 };
function lots(e, row) {
  if (e.top > 1.2 || e.link || e.cls === 0 || e.len < 14) return;
  const walk = e.cls <= 4 ? 2.2 : 1.2, main = e.cls <= 4 ? 'main' : 'side';
  for (const side of [1, -1]) {
    if (side === -1 && e.med !== undefined && !row) continue; // right side is the median
    let s = e.t0 + 4 + rnd() * 3, j = 0;
    while (s < e.len - e.t1 - 7) {
      while (j + 2 < e.s.length && e.s[j + 1] < s) j++;
      const a = e.p[j], b = e.p[j + 1], l = e.s[j + 1] - e.s[j] || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], x = a[0] + u[0] * (s - e.s[j]), z = a[1] + u[1] * (s - e.s[j]), zn = zone(x, z), dn = density(x, z);
      const fill = zn === 'edge' ? clamp(dn / 9, 0.06, 0.9) : zn === 'tech' || zn === 'works' ? 0.85 : 0.95;
      if (rnd() > (row ? fill * 0.8 : fill)) { s += 12 + rnd() * 14; continue; }
      const style = row ? pick(zn === 'tech' ? [[3, 1]] : zn === 'works' ? [[6, 1]] : [[2, 3], [7, 1]]) : pick(MIX[main][zn]);
      let [w, d, f] = SIZE[style](); if (zn === 'cbd' && style === 3) { f += 5; w *= 0.7; } if (e.cls === 6 && f > 3) f = 3;
      let ok = false;
      for (let t = 0; t < 4 && !ok; t++) {
        const o = e.hw + walk + BACK[style] * (0.7 + rnd() * 0.6) + d / 2 + 0.6 + (t === 1 ? 1.3 : 0) + (row ? 22 + rnd() * 26 : 0), m = s + w / 2, px = a[0] + u[0] * (m - e.s[j]) + u[1] * o * side, pz = a[1] + u[1] * (m - e.s[j]) - u[0] * o * side, yaw = Math.atan2(-u[1] * side, u[0] * side);
        if (box(px, pz, w + 0.8, d + 0.8, yaw, (k) => taken[k] === 0)) { box(px, pz, w, d, yaw, (k) => { taken[k] |= 8; }); blds.push([px, pz, yaw, w, d, f, style]); ok = true; } else if (t > 0) { w *= 0.72; d *= 0.8; if (w < 5 || d < 5) break; if (style === 3 && w < 18) break; }
      }
      s += ok ? w + (style === 4 || style === 1 ? 0.4 + rnd() * 0.8 : style === 0 ? 0.5 + rnd() * 1.6 : 1.5 + rnd() * 3) : 3;
    }
  }
}
for (const e of edges) lots(e, 0);
const first = blds.length; for (let i = 0; i < nMajor; i++) lots(edges[i], 1);
log('buildings', blds.length, 'second row', blds.length - first);

// ---- Trees in parks and on spare ground beside streets. Street trees are planted by the game itself.
const trees = [];
for (let z = Z0 + 4; z < Z0 + NZ * CELL - 4; z += 14) for (let x = X0 + 4; x < X0 + NX * CELL - 4; x += 14) { const px = x + rnd() * 12, pz = z + rnd() * 12, k = at(px, pz), t = taken[k]; if (t === 4 || (t === 36 && rnd() < 0.25)) { if (rnd() < 0.55) trees.push([px, pz]); } else if (t === 0 && density(px, pz) > 1.5 && rnd() < 0.1) trees.push([px, pz]); }
log('trees', trees.length);

// ---- Labels
const big = new Set(STOPS.map((s) => s[1].toLowerCase()));
const places = read('places').filter((n) => inside(n)).map((n) => ({ name: english(n.tags), x: Math.round(X(n.lon)), z: Math.round(Z(n.lat)), k: { town: 1, suburb: 1, quarter: 2, neighbourhood: 3, village: 2 }[n.tags.place] })).filter((p) => p.name && p.name.length < 30 && !big.has(p.name.toLowerCase()));
const stops = STOPS.map(([id, name, lat, lon, about]) => {
  const x = X(lon), z = Z(lat), n = nearMajor(x, z, (e) => !e.link && !e.round && e.cls >= 1 && e.top < 0.3 && e.len > 30 && e.name && !/underpass|service|entry/i.test(names[e.name]), 900, (e) => (e.cls === 4 ? 2.2 : 1)) || nearMajor(x, z, (e) => e.top < 0.5, 4000), e = n.e, l = Math.hypot(n.dx, n.dz), u = [n.dx / l, n.dz / l], o = e.one ? 0 : e.hw / 2;
  return { id, name, about, x: q1(n.x + u[1] * o), z: q1(n.z - u[0] * o), yaw: +Math.atan2(u[0], u[1]).toFixed(3), lx: Math.round(x), lz: Math.round(z), road: names[e.name] };
});
log(stops.map((s) => `${s.id}:${s.road}`).join('  '));

// ---- Write
const secs = [], blobs = []; let off = 0;
const put = (n, arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - (b.length % 4)) % 4; secs.push([n, arr.constructor.name, off, b.length]); blobs.push(b, Buffer.alloc(pad)); off += b.length + pad; };
const np = edges.reduce((s, e) => s + e.p.length, 0), pts = new Float32Array(np * 2), ph = new Uint8Array(np), pe = new Int32Array(np), pf = new Uint8Array(np), es = new Int32Array(edges.length + 1); let k = 0;
edges.forEach((e, i) => { es[i] = k; e.p.forEach((p, j) => { pts[k * 2] = p[0]; pts[k * 2 + 1] = p[1]; ph[k] = Math.round(e.h[j] * 10); pe[k] = i; pf[k] = e.pf[j]; k++; }); }); es[edges.length] = k;
put('pts', pts); put('ph', ph); put('pe', pe); put('pf', pf); put('es', es);
put('ea', Int32Array.from(edges, (e) => e.a)); put('eb', Int32Array.from(edges, (e) => e.b)); put('en', Int32Array.from(edges, (e) => e.name)); put('el', Float32Array.from(edges, (e) => Math.fround(q1(e.len))));
put('ec', Uint8Array.from(edges, (e) => e.cls)); put('ef', Uint8Array.from(edges, (e) => (e.one ? 1 : 0) | (e.bridge ? 2 : 0) | (e.link ? 4 : 0) | (e.med !== undefined ? 8 : 0) | (e.round ? 16 : 0) | (e.top > 0.3 ? 32 : 0)));
put('ew', Uint8Array.from(edges, (e) => Math.round(e.hw * 10))); put('er', Int32Array.from(edges, (e) => e.ref)); put('ep', Uint8Array.from(edges, (e) => e.limit)); put('ek', Uint8Array.from(edges, (e) => e.lanes)); put('em', Uint8Array.from(edges, (e) => Math.round((e.med || 0) * 10)));
put('e0', Uint8Array.from(edges, (e) => Math.round(Math.min(40, e.t0) * 5))); put('e1', Uint8Array.from(edges, (e) => Math.round(Math.min(40, e.t1) * 5)));
const ZI = { market: 0, cbd: 1, tech: 2, works: 3, green: 4, homes: 5, flats: 6, edge: 7 }; put('ez', Uint8Array.from(edges, (e) => { const m = e.p[(e.p.length / 2) | 0]; return ZI[zone(...m)]; }));
put('nxz', Float32Array.from(nodes.flatMap((n) => [n.x, n.z]))); put('nh', Uint8Array.from(nodes, (n) => Math.round(Math.min(25.4, n.h) * 10))); put('nr', Uint8Array.from(nodes, (n) => Math.round(n.r * 10))); put('nc', Uint8Array.from(nodes, (n) => n.cls)); put('nd', Uint8Array.from(nodes, (n) => Math.min(255, n.e.length)));
const cellOf = (x, z) => clamp(Math.floor((z - Z0) / CELL), 0, NZ - 1) * NX + clamp(Math.floor((x - X0) / CELL), 0, NX - 1);
const csr = (name, items, pos) => { const c = new Int32Array(NX * NZ + 1), cell = items.map((t) => cellOf(...pos(t))), ord = items.map((_, i) => i).sort((a, b) => cell[a] - cell[b] || a - b); for (const q of cell) c[q + 1]++; for (let i = 0; i < NX * NZ; i++) c[i + 1] += c[i]; put(name, c); return ord; };
const segs = []; edges.forEach((e, i) => { for (let j = 0; j + 1 < e.p.length; j++) segs.push([es[i] + j, (e.p[j][0] + e.p[j + 1][0]) / 2, (e.p[j][1] + e.p[j + 1][1]) / 2]); });
put('cs', Int32Array.from(csr('csi', segs, (s) => [s[1], s[2]]), (i) => segs[i][0]));
put('cn', Int32Array.from(csr('cni', nodes, (n) => [n.x, n.z])));
const bo = csr('cbi', blds, (b) => [b[0], b[1]]), B = (f) => Uint8Array.from(bo, (i) => f(blds[i])), inCell = (v, o) => { const u = (v - o) / CELL; return Math.round((u - Math.floor(u)) * 255); };
put('bx', B((b) => inCell(b[0], X0))); put('bz', B((b) => inCell(b[1], Z0))); put('by', B((b) => Math.round((((b[2] / (Math.PI * 2)) % 1) + 1) * 256) & 255)); put('bw', B((b) => Math.min(255, Math.round(b[3] * 4)))); put('bd', B((b) => Math.min(255, Math.round(b[4] * 4)))); put('bf', B((b) => b[5])); put('bs', B((b) => b[6]));
const to = csr('cti', trees, (t) => t); put('tx', Uint8Array.from(to, (i) => inCell(trees[i][0], X0))); put('tz', Uint8Array.from(to, (i) => inCell(trees[i][1], Z0)));
const ho = csr('chi', halts, (h) => [h.x, h.z]), H = (f) => ho.map((i) => f(halts[i])); put('he', Int32Array.from(H((h) => h.i))); put('ht', Float32Array.from(H((h) => h.s))); put('hs', Uint8Array.from(H((h) => (h.sd > 0 ? 1 : 0)))); put('hn', Int32Array.from(H((h) => h.name))); put('hr', Int32Array.from(H((h) => h.routes))); put('hc', Uint8Array.from(H((h) => h.n)));
put('hlo', Uint8Array.from(hill, (h) => Math.round(h * 20) & 255)); put('hhi', Uint8Array.from(hill, (h) => Math.round(h * 20) >> 8));
for (const n of ['water', 'park', 'runway']) { put(n + 'v', Float32Array.from(layers[n].v)); put(n + 'i', Int32Array.from(layers[n].i)); }
const lines = (n, l) => { const st = [0]; for (const p of l) st.push(st[st.length - 1] + p.length); put(n + 'v', Float32Array.from(l.flat(2))); put(n + 's', Int32Array.from(st)); };
lines('shore', shore); lines('metro', metro.map((m) => m.p)); put('metrok', Uint8Array.from(metro, (m) => m.line | (m.down ? 16 : 0))); lines('rail', rails.map((w) => w.p).filter((p) => p.length > 1));
// A lighter copy of the main roads for the in-game map, one list of lines per class.
for (let c = 0; c <= 4; c++) lines(`map${c}`, edges.filter((e) => e.cls === c && !(e.link && c > 1)).map((e) => simplify(e.p, 3)));
const head = Buffer.from(JSON.stringify({ v: 1, cell: CELL, x0: X0, z0: Z0, nx: NX, nz: NZ, major: nMajor, secs, names, places, stops, landmarks, lakes, parks, stations, sports, pois, pinks, bloom: BLOOM.map(([name, la, lo, r]) => ({ name, x: Math.round(X(lo)), z: Math.round(Z(la)), r })) }));
const hp = Buffer.alloc((4 - (head.length % 4)) % 4, 32), raw = Buffer.concat([Buffer.from(Uint32Array.of(head.length + hp.length).buffer), head, hp, ...blobs]), z = deflateSync(raw, { level: 9 });
writeFileSync(OUT, Buffer.concat([Buffer.from(Uint32Array.of(raw.length).buffer), z]));
log('wrote', OUT, `${(z.length / 1e6).toFixed(1)} MB, ${(raw.length / 1e6).toFixed(1)} MB in memory`);
