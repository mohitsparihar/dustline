// Makes a road file for the database from a real stretch of road.
//   node tools/make-road.mjs spec.json [out folder]      writes <out folder>/<id>.json (default folder: roads/)
// The spec names the road and where it runs. Everything else has a default:
//   { "id": "myroad", "name": "My Road", "road": "Downhill through the cedars", "region": "Gunma, Japan", "place": "One sentence.",
//     "path": [[36.49, 138.90], [36.50, 138.91]],      start, any points between, finish (latitude, longitude)
//     "look": "dusk", "level": 2 }
// Or give "line": every point of the road, instead of "path". "shape" tunes the line: scale, minR, smooth, grade, pad.
// "set" overrides any setting of the look (tools/looks.mjs), such as width, signs, sights, woods, times or drift.
// A sight is [kind, share along, side, metres out, name]; side 0 picks the clearest spot nearby.
// "spans": [["tunnel" or "bridge", from, to]] in metres along the line. "coast": true fetches the coastline, or give its points.
// Road lines: OpenStreetMap contributors (ODbL). Heights: open Terrain Tiles.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'; import { join } from 'node:path';
import { makeRoute, tilesFor } from './route.mjs'; import { fetchCoast } from './coast.mjs'; import { scores } from './lab/driftgoals.mjs'; import { LOOKS } from './looks.mjs';
import { roadFrom } from '../src/content.js'; import { Track } from '../src/track.js'; import { PRESETS } from '../src/handling.js';
import { drive } from './lab/stages.mjs'; import { trial } from './lab/drifter.mjs'; import { solidsOf } from './build-solids.mjs'; import { shape } from './lab/check-content.mjs';

const R = 111320, AGENT = { 'User-Agent': 'dustline-road-builder/1.0' }, stop = (s) => { console.error(s); process.exit(1); };
const metres = (a, b) => Math.hypot((b[0] - a[0]) * R, (b[1] - a[1]) * R * Math.cos((a[0] * Math.PI) / 180)), length = (l) => l.reduce((t, p, i) => (i ? t + metres(l[i - 1], p) : 0), 0);
async function get(url, as = 'json') { for (let k = 0; ; k++) { try { const r = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`); return as === 'json' ? await r.json() : Buffer.from(await r.arrayBuffer()); } catch (e) { if (k === 2) throw e; await new Promise((ok) => setTimeout(ok, 2000 * (k + 1))); } } }

// Follows public roads between the given points.
export async function follow(path) {
  const r = await get(`https://router.project-osrm.org/route/v1/driving/${path.map(([a, b]) => `${b},${a}`).join(';')}?overview=full&geometries=geojson&continue_straight=true`);
  if (r.code !== 'Ok' || !r.routes?.length) throw new Error(`no road found between those points (${r.code})`);
  r.waypoints.forEach((w, i) => { if (w.distance > 150) console.warn(`Point ${i + 1} is ${Math.round(w.distance)} m from the nearest road.`); });
  return r.routes[0].geometry.coordinates.map(([b, a]) => [a, b]);
}
async function terrain(line, pad) {
  const la = line.map((p) => p[0]), lo = line.map((p) => p[1]), d = (pad + 800) / R, e = d / Math.cos((la[0] * Math.PI) / 180), dir = new URL('./raw/dem/', import.meta.url); mkdirSync(dir, { recursive: true });
  const want = tilesFor(Math.min(...la) - d, Math.min(...lo) - e, Math.max(...la) + d, Math.max(...lo) + e).filter(([, x, y]) => !existsSync(new URL(`${x}_${y}.png`, dir)));
  while (want.length) await Promise.all(want.splice(0, 8).map(async ([z, x, y]) => writeFileSync(new URL(`${x}_${y}.png`, dir), await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, 'bytes'))));
}
// A sight given with side 0 goes to the nearest spot where it stands clear of the road on fairly level ground.
export function settle(T, sights) {
  return sights.map(([kind, f, side, off, name, ...more]) => {
    if (side !== 0) return [kind, f, side, off, name, ...more]; if (!kind) return [kind, f, 1, off, name, ...more]; let best = null;
    for (let d = -0.12; d <= 0.12; d += 0.01) for (const s of [1, -1]) {
      const g = +(f + d).toFixed(3); if (g < 0.05 || g > 0.96) continue; const i = Math.round(g * T.n), cx = Math.cos(T.a[i]) * s, cz = -Math.sin(T.a[i]) * s, ax = Math.sin(T.a[i]), az = Math.cos(T.a[i]); let ok = true, rough = 0;
      for (const o of [0, 7, 14]) for (const l of [-10, 0, 10]) { const x = T.x[i] + cx * (T.w + off + o) + ax * l, z = T.z[i] + cz * (T.w + off + o) + az * l; if (T.nearest(x, z).d < T.w + Math.min(off, 6)) ok = false; rough = Math.max(rough, Math.abs(T.farHeight(x, z) - T.y[i])); }
      const cost = rough + Math.abs(d) * 60; if (ok && (!best || cost < best.cost)) best = { g, s, cost };
    }
    if (!best) { console.warn(`No clear spot for ${kind} near ${f}; left out.`); return null; } return [kind, best.g, best.s, off, name, ...more];
  }).filter(Boolean);
}
const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' ? merge(a[k], v) : v; return o; };

// Targets in the same measure as the built-in roads, from runs by the automatic drivers.
export async function targets(id, d) {
  const stage = roadFrom(id, 1, { ...d, times: [3, 2, 1], drift: [1, 2, 3] }), T = new Track(stage).prepare(), { physics: P, how } = PRESETS.rally, slow = drive(T, P, how, 0, 0, 0.78).sec, fast = drive(T, P, how, 4, 0, 0.78).sec;
  if (!slow || !fast) throw new Error('the automatic driver cannot finish this road; try a larger scale or minR');
  const own = { stage, solids: await solidsOf(stage) }, pts = [0, 4, 5].reduce((t, car) => t + trial('flow', own, { car }).points, 0) / 3, k = Math.min(1.3, Math.max(0.7, pts / 90000)), r = (v) => Math.round(v / 500) * 500;
  const at = (k, p) => { const v = scores(own, k); return v.length ? v[Math.floor((v.length - 1) * p)] : 0; }, g5 = (v) => Math.max(1000, v < 20000 ? Math.round(v / 1000) * 1000 : Math.round(v / 5000) * 5000);
  const mid = at('player', 0.5), g1 = g5(Math.max(mid, 6000)), g0 = g5(Math.min(Math.max(at('learner', 0.2), 2000), g1 * 0.5)), g2 = g5(Math.max(at('ace', 0.75), g1 * 1.6));
  const pace = (T.finish - T.start) / fast; return { goals: [g0, g1, g2], times: [Math.round(slow * 1.04), Math.round(fast * 0.94), Math.round(fast * 0.81)], drift: [r(2000 * k), r(6500 * k), r(13000 * k)], level: pace > 22 ? 2 : pace > 19 ? 3 : 4 };
}

export async function makeRoad(spec) {
  const { id, name, road, region, place, path, look = 'day', level, set = {} } = spec; if (!/^[a-z][a-z0-9]{1,23}$/.test(id || '')) throw new Error('id must be 2 to 24 small letters or numbers'); if (!LOOKS[look]) throw new Error(`looks: ${Object.keys(LOOKS).join(', ')}`);
  for (const k of ['name', 'road', 'region', 'place']) if (!spec[k]) throw new Error(`"${k}" is missing`);
  const line = spec.line || (Array.isArray(path) && path.length > 1 ? await follow(path) : null); if (!line || line.length < 2) throw new Error('give "path" (two or more points) or "line"');
  const L = length(line), S = { scale: +Math.min(1.6, Math.max(1, 3100 / L)).toFixed(2), minR: 20, smooth: 9, grade: 0.09, pad: 2000, ...spec.shape };
  if (L * S.scale > 6000) throw new Error(`that is ${((L * S.scale) / 1000).toFixed(1)} km in the game; keep it under 6 km, ideally near 3`);
  await terrain(line, S.pad / S.scale);
  let coast = spec.coast; if (coast === true) { const la = line.map((p) => p[0]), lo = line.map((p) => p[1]), m = (S.pad / S.scale + 1500) / R; coast = await fetchCoast([Math.min(...la) - m, Math.min(...lo) - m * 1.3, Math.max(...la) + m, Math.max(...lo) + m * 1.3]); if (!coast.length) throw new Error('no coastline near this road'); }
  const { route, moved, say } = makeRoute({ ...S, ll: line, from: 0, len: L + 10, passes: 3000, spans: spec.spans, coast: coast || undefined }); console.log(id, 'scale', S.scale, ...say); if (moved > 250) console.warn(`Opening the bends moved the road ${moved.toFixed(0)} m. A larger scale keeps it truer.`);
  const d = merge({ ...LOOKS[look], name, road, region, place, lat: +line[0][0].toFixed(2), signs: [[name.toUpperCase().slice(0, 30), region.slice(0, 40), 0.03, 1]] }, set); d.route = route;
  const T = new Track(roadFrom(id, 1, { ...d, drift: [1, 2, 3] })).prepare(), { gap, step } = shape(T); if (d.sights) d.sights = settle(T, d.sights);
  console.log(`  ${T.notes.length} bends, closest approach ${gap.toFixed(0)} m, biggest step ${step.toFixed(1)} m`);
  const t = await targets(id, d); return { level: level || t.level, times: t.times, drift: t.drift, goals: t.goals, ...d };
}

if (process.argv[1]?.endsWith('make-road.mjs')) {
  const [file, out = 'roads'] = process.argv.slice(2); if (!file) stop('node tools/make-road.mjs spec.json [out folder]. The top of tools/make-road.mjs shows what goes in the spec.');
  try { const spec = JSON.parse(readFileSync(file, 'utf8')), d = await makeRoad(spec), to = join(out, `${spec.id}.json`); mkdirSync(out, { recursive: true }); writeFileSync(to, JSON.stringify(d)); console.log(`Wrote ${to}: level ${d.level}, times ${d.times.join('/')}, drift ${d.drift.join('/')}, Drift mode ${d.goals.join('/')}.\nTry it: npm run dev -- --roads=${out}\nCheck it: node tools/publish.mjs check road ${to}`); } catch (e) { stop(`No road made: ${e.message}`); }
}
