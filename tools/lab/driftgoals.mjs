// What drivers of different skill score in Drift mode on each road: node tools/lab/driftgoals.mjs [stage ...] (scores() also takes another mode)
// Everybody pulls the handbrake into proper bends and steers by arrow keys; they differ in how late they react and how often they go for it.
import { drive } from './record.mjs'; import { Keys, lean } from '../../src/keys.js'; import { STAGES } from '../../src/stages.js'; import { CARS } from '../../src/physics.js';
export function drifter({ late = 14, rest: gap = 2.5, bend = 50 } = {}) {
  const K = new Keys(), seen = []; let pull = 0, rest = 0, dir = 0;
  return (run) => {
    const c = run.car, T = run.track, q = T.nearest(c.x, c.z, T.hint), v = Math.max(3, c.speed), k = (d) => T.k[Math.min(T.n - 1, Math.round((q.s + d) / 2))], at = T.pose(q.s + 5 + v * 0.55);
    let e = Math.atan2(at.x - c.x, at.z - c.z) - c.yaw - (v > 4 ? Math.atan2(c.vl, c.vf) * 0.8 : 0); e = Math.atan2(Math.sin(e), Math.cos(e)) - c.yawRate * 0.08;
    let lim = 60; for (let d = 0; d < 150; d += 4) lim = Math.min(lim, Math.sqrt((0.75 * 9.81) / Math.max(Math.abs(k(d)), 1e-4) + 8.6 * d));
    seen.push([e, lim - c.speed]); const [a, room] = seen[Math.max(0, seen.length - 1 - late)], b = k(6 + v * 0.35); rest -= 1 / 60;
    if (Math.abs(c.driftAngle) < 0.14 && rest <= 0 && Math.abs(b) > 1 / bend && v > 12) { pull = 0.25; dir = -Math.sign(b); rest = gap; }
    const h = pull > 0 ? { gas: 1, hand: 1, [dir > 0 ? 'right' : 'left']: 1 } : { gas: room > 0, brake: room < -2, left: a > 0.04, right: a < -0.04 }; pull -= 1 / 60;
    const o = K.update(h, h.hand ? null : lean(T, c), 1 / 60); return { steer: o.steer, gas: o.gas, brake: o.brake, hand: h.hand ? 1 : 0 };
  };
}
export const SKILL = { learner: { rest: 9, bend: 35 }, player: { rest: 4, bend: 50 }, ace: { rest: 2, bend: 70 } };
export function scores(stage, skill, preset = 'drift') { const out = []; for (let car = 0; car < CARS.length; car++) for (const late of skill === 'ace' ? [9, 11] : skill === 'player' ? [13, 15] : [16, 19]) { const { run } = drive(stage, { preset, car, tune: 0, each: drifter({ ...SKILL[skill], late }) }); if (run.state === 'done') out.push(run.drift.total); } return out.sort((a, b) => a - b); }
if (process.argv[1].endsWith('driftgoals.mjs')) for (const s of process.argv.length > 2 ? process.argv.slice(2) : STAGES.map((q) => q.id)) console.log(s.padEnd(12), Object.keys(SKILL).map((k) => { const v = scores(s, k), at = (p) => Math.round(v[Math.floor((v.length - 1) * p)] / 1000); return `${k} ${at(0.1)}/${at(0.25)}/${at(0.5)}/${at(0.75)}/${at(0.9)}k`; }).join('  '));
