// Download the open map data the Bengaluru city is built from. node tools/city/fetch.mjs <folder>
// Road lines, water, parks, railways and place names are © OpenStreetMap contributors (ODbL).
// Only the geometry is used: the look of the streets and of the in-game map is Dustline's own.
import { existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs';

const out = process.argv[2] || 'build/osm';
mkdirSync(out, { recursive: true });
const S = 12.78, W = 77.42, N = 13.24, E = 77.82, TILES = 8;
const HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const bb = `(${S},${W},${N},${E})`;
const jobs = [
  ['major', `way["highway"~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"]${bb};out geom tags;`],
  ['area', `(way["natural"="water"]${bb};relation["natural"="water"]${bb};way["leisure"="park"]${bb};relation["leisure"="park"]${bb};way["landuse"~"^(forest|military)$"]${bb};way["leisure"="golf_course"]${bb};way["aeroway"="runway"]${bb};);out geom;`],
  ['rail', `(way["railway"~"^(rail|subway|light_rail)$"]${bb};node["station"="subway"]${bb};node["railway"="station"]${bb};);out geom tags;`],
  ['places', `(node["place"~"^(suburb|neighbourhood|quarter|town|village)$"]${bb};);out;`],
];
for (let i = 0; i < TILES * TILES; i++) {
  const a = Math.floor(i / TILES), b = i % TILES, s = S + ((N - S) * a) / TILES, w = W + ((E - W) * b) / TILES;
  jobs.push([`mn${String(i).padStart(2, '0')}`, `way["highway"~"^(residential|unclassified|living_street)$"](${s},${w},${s + (N - S) / TILES},${w + (E - W) / TILES});out geom tags;`]);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get([name, q], k) {
  const file = `${out}/${name}.json`;
  if (existsSync(file)) return;
  for (let t = 0; t < 40; t++) {
    try {
      const r = await fetch(HOSTS[(t + k) % 2], { method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:90];${q}` }), headers: { 'User-Agent': 'game-map-builder/1.0' }, signal: AbortSignal.timeout(100000) });
      const s = await r.text(), n = JSON.parse(s).elements.length;
      writeFileSync(file + '.tmp', s); renameSync(file + '.tmp', file);
      console.log(name, n, `${statSync(file).size >> 10} KB`);
      return;
    } catch { await wait(4000 + 1000 * (t % 5)); }
  }
  throw new Error(`could not download ${name}`);
}
let next = 0;
await Promise.all([0, 1].map(async (k) => { while (next < jobs.length) await get(jobs[next++], k); }));
