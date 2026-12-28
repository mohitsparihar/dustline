// node tools/lab/baseline.mjs [physics module] [output json] [preset]: measures every car and writes the numbers.
import { writeFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
import { SCENARIOS, run } from './scenarios.mjs';
const P = await import(pathToFileURL(resolve(process.argv[2] || 'src/physics.js'))), how = process.argv[4], out = {}, LOOSE = ['tarmac', 'sand', 'mud', 'snow', 'gravel'];
const by = { braking: ['tarmac', 'wet', 'gravel', 'sand', 'mud', 'snow', 'ice'], skidpad: ['tarmac', 'gravel', 'sand', 'snow', 'ice'], fullLock60: ['tarmac', 'gravel', 'sand', 'snow'], balance: LOOSE, handbrakeTurn: ['tarmac', 'gravel', 'snow'], holdSlide: ['tarmac', 'gravel', 'snow'], handsOffSpin: ['tarmac', 'gravel', 'snow'], acceleration: ['tarmac', 'gravel', 'sand', 'snow'] };
P.CARS.forEach((c, i) => { const o = (out[c.id] = {}); for (const n of Object.keys(SCENARIOS)) o[n] = by[n] ? Object.fromEntries(by[n].map((s) => [s, run(P, i, n, { surface: s, how })])) : run(P, i, n, { how }); o.tunes = [0, 1, 2].map((tune) => ({ bhp: c.bhp[tune], ...run(P, i, 'acceleration', { tune, how }), ...run(P, i, 'topSpeed', { tune, how }) })); });
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(out, null, 1)); else console.log(JSON.stringify(out)); 
