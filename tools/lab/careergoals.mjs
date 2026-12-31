// What people manage in a career event, in its own car: node tools/lab/careergoals.mjs <car number> <road ...>
import { MODE } from '../../src/career.js';
import { easyRun, CLUMSY } from './simple.mjs'; import { finish, SKILL } from './player.mjs'; import { drive } from './record.mjs'; import { drifter, SKILL as DRIFT } from './driftgoals.mjs';
const [, , n, ...roads] = process.argv, car = +n, mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], some = async (f) => { const l = []; for (const seed of [1, 2, 3]) l.push(await f(seed)); return l; }, sec = (l) => mid(l.map((r) => r.t)).toFixed(0), pts = (l) => Math.round(mid(l.map((r) => r.points)) / 100) / 10;
for (const st of roads) {
  const thumb = (k, o) => some((seed) => easyRun(st, MODE, car, { ...CLUMSY[k], way: 'thumb', seed, ...o })), keys = (k) => [12, 15, 18].map((late) => { const { run } = drive(st, { preset: MODE, car, tune: 0, each: drifter({ ...DRIFT[k], late }) }); return { t: run.t, points: run.drift.total }; });
  const slow = await thumb('learner', { autoGas: false, care: 0.45 }), calm = await thumb('learner', { autoGas: false, care: 0.6 }), brave = await thumb('learner', { autoGas: false, care: 0.85 }), auto = await thumb('novice', { autoGas: true }), best = await some((seed) => finish(st, MODE, car, { ...SKILL.expert, care: 0.88, seed })), slide = await thumb('learner', { slide: true }), a = keys('learner'), b = keys('player');
  console.log(st.padEnd(9), `time: slow ${sec(slow)} calm ${sec(calm)} auto ${sec(auto)} brave ${sec(brave)} (off ${mid(brave.map((r) => r.off)).toFixed(1)}) expert ${sec(best)}`, `| points k: driving calmly ${pts(calm)}, thumb drifting ${pts(slide)}, learner ${pts(a)}, player ${pts(b)}`);
}
