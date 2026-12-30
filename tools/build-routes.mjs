// Real road lines (OpenStreetMap, ODbL) + open elevation tiles -> src/routes.json
import { readFileSync, writeFileSync } from 'node:fs'; import { makeRoute } from './route.mjs';
const way = (n, id) => JSON.parse(readFileSync(`tools/raw/${n}.json`)).elements.find((e) => e.id === id).geometry.map((p) => [p.lat, p.lon]);
// Roads chosen by tools/routes.py-style searches and saved as one short list of points each (OpenStreetMap, ODbL).
const PICKED = JSON.parse(readFileSync('tools/raw/picked.json')), pick = (n) => () => PICKED[n];
const JOBS = {
  munnar: { ll: () => way('munnar', 798451990), from: 7750, len: 3100, smooth: 9, minR: 25, grade: 0.08 },
  khardung: { ll: () => way('khardung', 388040546), from: 10500, len: 3150, smooth: 7, minR: 30, grade: 0.085 },
  noida: { ll: () => [188020620, 188020619, 169886195, 188020614, 188020617, 188020613].flatMap((i) => way('noida', i)), loop: 270, smooth: 5, grade: 0.03 },
  zuluk: { ll: () => way('zuluk', 243754227), from: 23000, len: 2000, scale: 1.6, smooth: 9, minR: 19, grade: 0.1 },
  gata: { ll: () => way('gata', 45768046), from: 2000, len: 2000, scale: 1.6, smooth: 9, minR: 19, grade: 0.1 },
  zojila: { ll: () => way('zojila', 387903973), from: 1400, len: 3050, smooth: 9, minR: 21, grade: 0.095 },
  sela: { ll: () => way('sela', 884729744), from: 0, len: 3050, smooth: 9, minR: 25, grade: 0.085 },
  sohra: { ll: () => way('sohra', 44768992), from: 16200, len: 3100, smooth: 8, minR: 25, grade: 0.08 },
  amboli: { ll: () => way('amboli', 200636895), from: 2700, len: 3050, smooth: 8, minR: 23, grade: 0.09 },
  ecr: { ll: () => way('ecr', 45399749), from: 200, len: 3700, smooth: 10, minR: 45, grade: 0.03 },
  sam: { ll: () => way('sam', 674742712), from: 7500, len: 3100, smooth: 8, grade: 0.05 },
  mumbai: { ll: pick('mumbai'), from: 1500, len: 3700, smooth: 10, minR: 30, grade: 0.05, pad: 1500 },
  delhi: { ll: pick('delhi'), from: 150, len: 3750, smooth: 6, minR: 20, grade: 0.02, pad: 1500 },
  kolkata: { ll: pick('kolkata'), from: 0, len: 2150, scale: 1.5, smooth: 4, minR: 13, grade: 0.02, pad: 1200 },
  kolli: { ll: pick('kolli'), from: 2400, len: 2000, scale: 1.6, smooth: 9, minR: 19, grade: 0.1, pad: 2000 },
  valparai: { ll: pick('valparai'), from: 3300, len: 2000, scale: 1.6, smooth: 9, minR: 20, grade: 0.09, pad: 2000 },
  penukonda: { ll: pick('penukonda'), from: 2600, len: 3050, smooth: 9, minR: 21, grade: 0.095, pad: 2000 },
  nandi: { ll: pick('nandi'), from: 900, len: 2300, scale: 1.4, smooth: 9, minR: 20, grade: 0.09, pad: 2000 },
  mandalpatti: { ll: pick('mandalpatti'), from: 60, len: 3150, smooth: 8, minR: 22, grade: 0.13, pad: 2000 },
  spiti: { ll: pick('spiti'), from: 6800, len: 2000, scale: 1.6, smooth: 9, minR: 19, grade: 0.1, pad: 2000 },
};
const out = {};
for (const [id, J] of Object.entries(JOBS)) { const { route, moved, say } = makeRoute({ ...J, ll: J.ll() }); if (J.minR) console.log('  opened bends, end moved', moved.toFixed(0) + ' m before correction'); out[id] = route; console.log(id, ...say); }
writeFileSync('src/routes.json', JSON.stringify(out)); console.log((JSON.stringify(out).length / 1024).toFixed(0), 'KB');
