// Real streets and buildings of central Bengaluru (OpenStreetMap, ODbL) -> src/bengaluru/centre.json
//   node tools/build-bengaluru.mjs <answer from the Overpass API>      the question asked is tools/bengaluru.overpassql
// Everything is in whole decimetres from the corner of MG Road, +z north and -x east as on every Dustline road.
import { readFileSync, writeFileSync } from 'node:fs';
const from = process.argv[2]; if (!from) { console.error('give the file with the Overpass answer'); process.exit(1); }
const els = JSON.parse(readFileSync(from, 'utf8')).elements;
const LAT = 12.975, LON = 77.6, R = 111320, C = Math.cos((LAT * Math.PI) / 180), BOX = [12.964, 77.586, 12.986, 77.613];
const at = (p) => [Math.round(-(p.lon - LON) * R * C * 10), Math.round((p.lat - LAT) * R * 10)];
const [ex, sz] = at({ lat: BOX[0], lon: BOX[3] }), [wx, nz] = at({ lat: BOX[2], lon: BOX[1] }), inBox = ([x, z], m = 0) => x > ex - m && x < wx + m && z > sz - m && z < nz + m;
const delta = (pts) => pts.flatMap(([x, z], i) => (i ? [x - pts[i - 1][0], z - pts[i - 1][1]] : [x, z]));
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 200; };
// Without the repeated last point and points that add nothing to the shape.
function ring(geometry, tol = 3) {
  let p = geometry.filter(Boolean).map(at); if (p.length > 1 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]) p.pop();
  for (let i = 0; i < p.length && p.length > 3; ) { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, off = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l; if (off < tol) p.splice(i, 1); else i++; }
  return area(p) < 0 ? p.reverse() : p;
}
// The outer line of a shape made of several ways.
function outer(x) {
  if (x.geometry) return x.geometry; const parts = (x.members || []).filter((m) => m.role === 'outer' && m.geometry).map((m) => m.geometry.slice()); if (!parts.length) return null;
  const same = (a, b) => a.lat === b.lat && a.lon === b.lon, line = parts.shift();
  for (let go = true; go && parts.length; ) { go = false; for (let i = 0; i < parts.length; i++) { const q = parts[i], e = line.at(-1); if (same(q[0], e)) line.push(...q.slice(1)); else if (same(q.at(-1), e)) line.push(...q.reverse().slice(1)); else continue; parts.splice(i, 1); go = true; break; } }
  return line;
}
const KINDS = ['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian'];
const WIDE = [10.5, 9, 8, 7, 6.2, 5.2, 6];
const out = { box: [ex, wx, sz, nz], roads: [], buildings: [], areas: [], trees: [], signals: [], metro: [], stands: [], places: [] };
const flyover = (t) => t.name === 'Richmond Circle Flyover';
for (const x of els) {
  const t = x.tags || {};
  if (t.highway && x.type === 'way') {
    const link = /_link$/.test(t.highway), k = KINDS.indexOf(t.highway.replace('_link', '')); if (k < 0) continue;
    const one = t.oneway === 'yes' || t.oneway === '-1' ? 1 : 0, lanes = parseInt(t.lanes) || 0; let w = lanes ? Math.max(5.4, lanes * 3.3 + 0.8) : WIDE[k]; if (link) w = Math.min(w, 7); if (!lanes && !one && k < 2) w += 3;
    const pts = x.geometry.map(at); if (t.oneway === '-1') pts.reverse();
    let run = []; const flush = () => { if (run.length > 1) out.roads.push({ ...(t.name ? { n: t.name } : {}), k, w: Math.round(w * 10), ...(one ? { o: 1 } : {}), ...(flyover(t) ? { f: 1 } : {}), p: delta(run) }); run = []; };
    for (const p of pts) { if (inBox(p, 300)) run.push(p); else flush(); } flush();
  } else if (t.building) {
    if (parseFloat(t.layer) < 0 || t.location === 'underground' || t.tunnel || t.building === 'train_station') continue; // metro stations under the street
    const g = outer(x); if (!g || t.building === 'roof') continue; const p = ring(g); if (p.length < 3 || area(p) < 12 || !p.some((q) => inBox(q))) continue;
    const tall = parseFloat(t.height), lv = parseInt(t['building:levels']), A = area(p), seed = (x.id * 2654435761) % 4294967296 / 4294967296;
    // Where the map has no height: small plots are low, large ones a little higher, as in this part of town.
    const floors = lv || (A < 60 ? 1 + Math.floor(seed * 2) : A < 420 ? 2 + Math.floor(seed * 3) : 3 + Math.floor(seed * 3.4)), h = tall > 2 ? tall : floors * 3.4 + 0.6;
    const kind = /church|cathedral|chapel|temple|mosque/.test(t.building) ? 'w' : /commercial|retail|office|hotel|kiosk/.test(t.building) ? 'c' : /apartments|residential|house|dormitory/.test(t.building) ? 'r' : /school|college|public|government|hospital|university|museum/.test(t.building) ? 'p' : 'y';
    const b = { h: Math.round(h * 10), k: kind, p: delta(p) }; if (t.name) b.n = t.name; if (/^#[0-9a-f]{6}$/i.test(t['building:colour'] || '')) b.c = t['building:colour']; if (t['building:colour'] === 'red') b.c = '#b5483a'; out.buildings.push(b);
  } else if (t.railway === 'subway' && t.bridge) out.metro.push(delta(x.geometry.map(at)));
  else if (t.railway === 'station') out.places.push([t.name, ...at(x)]);
  else if (t.highway === 'traffic_signals') out.signals.push(at(x)); else if (t.natural === 'tree') out.trees.push(at(x));
  else {
    const kind = t.leisure === 'stadium' ? 'stadium' : t.natural === 'water' ? 'water' : t.leisure === 'pitch' ? 'pitch' : t.leisure === 'park' || t.leisure === 'garden' ? 'park' : t.landuse === 'military' ? 'ground' : t.landuse ? 'grass' : ''; if (!kind) continue;
    const g = outer(x); if (!g) continue; const p = ring(g, 5); if (p.length < 3 || area(p) < 40) continue; if (kind === 'stadium') out.stands.push({ n: t.name || '', p: delta(p) }); else out.areas.push({ k: kind, a: Math.round(area(p)), ...(t.name ? { n: t.name } : {}), p: delta(p) });
  }
}
// Places to eat, bus stops and metro entrances: the answer to tools/bengaluru-places.overpassql, as the second file.
if (process.argv[3]) { out.eat = []; out.stops = []; out.gates = []; for (const x of JSON.parse(readFileSync(process.argv[3], 'utf8')).elements) { const t = x.tags || {}, q = at(x); if (!inBox(q)) continue; if (t.amenity) out.eat.push([t.name, t.amenity, (t.cuisine || '').split(';')[0], ...q]); else if (t.highway === 'bus_stop') out.stops.push([t.name, ...q]); else if (t.railway === 'subway_entrance') out.gates.push(q); } console.log(out.eat.length, 'places to eat,', out.stops.length, 'bus stops,', out.gates.length, 'metro entrances'); }
out.areas.sort((a, b) => b.a - a.a);
writeFileSync('src/bengaluru/centre.json', JSON.stringify(out));
const km = out.roads.reduce((s, r) => { let l = 0; for (let i = 2; i < r.p.length; i += 2) l += Math.hypot(r.p[i], r.p[i + 1]); return s + l; }, 0) / 1e4;
console.log(`${out.roads.length} roads (${km.toFixed(1)} km, ${new Set(out.roads.map((r) => r.n).filter(Boolean)).size} names), ${out.buildings.length} buildings, ${out.areas.length} areas, ${out.trees.length} trees, ${out.signals.length} signals, ${out.metro.length} metro lines, ${out.stands.length} stadiums; ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
console.log('metres', out.box.map((v) => v / 10));
