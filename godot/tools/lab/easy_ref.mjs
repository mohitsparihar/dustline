// Reference runs for tests/easy_test.gd, from the original's tools/lab/simple.mjs and thumbs.mjs.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const SRC = path.resolve(process.env.DUSTLINE || '../dustline'), OUT = new URL('../../tests/data/', import.meta.url).pathname;
const imp = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const { easyRun, CLUMSY } = await imp('tools/lab/simple.mjs'), { MOVES, move } = await imp('tools/lab/thumbs.mjs');
const L = CLUMSY.learner;
const cases = [
  ['munnar', 'fusion', 4, { ...L, way: 'thumb' }, 'clean'], ['delhi', 'fusion', 0, { ...L, way: 'arrows' }, 'clean'],
  ['munnar', 'drift', 4, { ...L, way: 'arrows' }, 'clean'], ['delhi', 'flow', 4, { ...L, way: 'thumb' }, 'clean'],
  ['munnar', 'rally', 0, { ...L, way: 'thumb' }, 'clean'], ['delhi', 'arcade', 4, { ...L, way: 'arrows' }, 'clean'],
  ['munnar', 'fusion', 4, { ...L, way: 'thumb', slide: true }, 'slide'], ['spiti', 'fusion', 6, { ...L, way: 'arrows', slide: true }, 'slide'],
  ['munnar', 'fusion', 4, { way: 'thumb', idle: true, limit: 60 }, 'idle'], ['munnar', 'fusion', 4, { way: 'arrows', wrong: true, limit: 60 }, 'wrong'],
  ['delhi', 'fusion', 0, { ...L, way: 'thumb', autoGas: false, care: 0.8 }, 'own'], ['delhi', 'fusion', 0, { ...L, way: 'thumb' }, 'auto'],
];
const runs = [];
for (const [stage, mode, car, o, kind] of cases) { const r = await easyRun(stage, mode, car, o); runs.push({ stage, mode, car, o, kind, ...r }); console.log(stage, mode, kind, JSON.stringify(r)); }
const moves = [];
for (const mode of ['drift', 'fusion']) for (const how of Object.keys(MOVES)) for (const car of [0, 4, 6]) moves.push({ mode, how, car, got: await move(how, car, 0.6, {}, mode) });
fs.writeFileSync(OUT + 'easy_ref.json', JSON.stringify({ runs, moves, MOVES }));
