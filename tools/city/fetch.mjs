// Download the open map data the Bengaluru city is built from. node tools/city/fetch.mjs <folder>
// Road lines, water, parks, railways and place names are © OpenStreetMap contributors (ODbL).
// Only the geometry is used: the look of the streets and of the in-game map is Dustline's own.
import { ZOOM, tileAt } from './relief.mjs';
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
// Smaller things along the streets, from the same open map.
mkdirSync(`${out}/extra/dem`, { recursive: true });
jobs.push(['extra/gyms', `(nwr["leisure"="fitness_station"]${bb};nwr["leisure"="playground"]${bb};);out center tags;`], ['extra/trees', `node["natural"="tree"]["species"]${bb};out;`],
  ['extra/pois', `(nwr["shop"="mall"]${bb};nwr["amenity"~"^(hospital|college|university|police|bus_station|marketplace|library|theatre)$"]["name"]${bb};nwr["tourism"~"^(museum|attraction|gallery|zoo)$"]["name"]${bb};nwr["leisure"="stadium"]["name"]${bb};);out center tags;`]);
// Bus stops and the routes that use them: github.com/Vonter/bmtc-gtfs by Vivek Matthew, Open Database Licence.
// Ground heights: Terrain Tiles on AWS (Mapzen, from SRTM and other open surveys).
const save = async (url, file) => { if (existsSync(file)) return; const r = await fetch(url, { headers: { 'User-Agent': 'game-map-builder/1.0' } }); if (!r.ok) throw new Error(`${r.status} for ${url}`); writeFileSync(file, Buffer.from(await r.arrayBuffer())); };
await save('https://raw.githubusercontent.com/Vonter/bmtc-gtfs/main/geojson/stops.geojson', `${out}/extra/stops.geojson`);
{ const [x0, y1] = tileAt(S - 0.02, W - 0.02).map(Math.floor), [x1, y0] = tileAt(N + 0.02, E + 0.03).map(Math.floor); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) await save(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`, `${out}/extra/dem/${x}_${y}.png`); }
let next = 0;
await Promise.all([0, 1].map(async (k) => { while (next < jobs.length) await get(jobs[next++], k); }));
