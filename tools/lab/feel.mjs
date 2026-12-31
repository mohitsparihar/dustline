// How a handling mode feels, in numbers: node tools/lab/feel.mjs flair [surface]
import { rig } from './scenarios.mjs'; import * as P from '../../src/physics.js';
export function feel(how, i, surface = 'tarmac', v = 16) {
  const o = { how, surface, v }, hands = (t) => Math.min(1, t / 0.12), S = (r) => Math.abs(r.slip()), top = (f) => { const r = rig(P, i, o), a = []; f(r, () => { a.push(S(r)); }); return [r, a]; };
  const [r, a] = top((r, see) => r.go(1.25, (t) => ({ steer: hands(t), gas: 1 }), see)), slide = Math.max(...a), keeps = r.c.speed / v; let settles = 4; r.go(4, { gas: 1 }, (t) => { if (S(r) < 5) { settles = t; return false; } });
  const [, l] = top((r, see) => { r.go(0.25, {}); r.go(1.2, (t) => ({ steer: hands(t) }), see); }), [, f] = top((r, see) => { r.go(0.45, { steer: -1, gas: 1 }); r.go(1.2, { steer: 1, gas: 1 }, see); });
  return { slide, builds: a.findIndex((x) => x > 0.9 * slide) / 60, keeps, settles, lift: Math.max(...l), flick: Math.max(...f) };
}
if (process.argv[1].endsWith('feel.mjs')) P.CARS.forEach((c, i) => { const q = feel(process.argv[2] || 'flair', i, process.argv[3]); console.log(c.id.padEnd(8), `slide ${q.slide.toFixed(0)} deg in ${q.builds.toFixed(1)} s, keeps ${(q.keeps * 100).toFixed(0)}% speed, settles in ${q.settles.toFixed(1)} s, lift ${q.lift.toFixed(0)}, flick ${q.flick.toFixed(0)}`); });
