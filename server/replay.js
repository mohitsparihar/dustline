// Drives a recorded run again, from the player's inputs only. The time, points and ghost that come out are the ones that count,
// so a made-up time cannot get in.
import SOLIDS from './solids.json' with { type: 'json' };
import { Track } from '../src/track.js';
import { STAGES } from '../src/stages.js';
import { PRESETS } from '../src/handling.js';
import { Solids } from '../src/solids.js';
import { Run, RULES, STEP } from '../src/run.js';
import { unpackInputs } from '../src/packing.js';
export const BOARDS = ['flair', 'fusion', 'drift', 'flow', 'rally', 'arcade', 'pro', 'easy', 'medium', 'hard']; // Legacy keeps the frozen 3.3 code, whose maths differs between browsers. Easy, Medium and Hard are the Godot website boards, kept apart from the older names.
const LONGEST = 10 * 60; // seconds
const roads = new Map();
// extra: a road from the database, with its own list of things to hit.
function road(id, extra) {
  if (!roads.has(id)) { const s = extra ? extra.stage : STAGES.find((q) => q.id === id); if (!s) throw new Error('no such stage'); if (roads.size > 40) roads.clear(); const solids = new Solids((extra && extra.solids) || SOLIDS[id]); roads.set(id, { track: new Track(s).prepare(), near: (x, z) => solids.near(x, z) }); }
  return roads.get(id);
}
const whole = (v, lo, hi) => { if (!Number.isInteger(v) || v < lo || v > hi) throw new Error('not a run'); return v; };
// extra: { road, car } for pieces that are not built in.
export function replay(r, extra = {}) {
  if (!r || typeof r !== 'object' || r.rules !== RULES) throw new Error('other version'); if (!BOARDS.includes(r.preset) || typeof r.log !== 'string' || !Array.isArray(r.notes) || r.notes.length > 500) throw new Error('not a run');
  const { track, near } = road(r.stage, extra.road), { physics: P, how } = PRESETS[r.preset], car = new P.Vehicle(extra.car || P.CARS[whole(r.car, 0, P.CARS.length - 1)], (x, z) => track.ground(x, z), whole(r.tune, 0, 2), how);
  car.assist = whole(r.assist, 0, 10) / 10; const log = unpackInputs(r.log, LONGEST / STEP), run = new Run(track, car, P, near).begin(); let k = 0;
  for (const q of log) {
    for (; k < r.notes.length && r.notes[k][0] === run.tick; k++) { const [, what, v] = r.notes[k]; if (what === 'r') run.recover(); else if (what === 'h') run.help(whole(v, 0, 10) / 10); }
    run.step({ steer: q.steer / 2047, gas: q.gas / 255, brake: q.brake / 127, hand: q.hand }); if (run.state === 'done') break;
  }
  if (run.state !== 'done') throw new Error('did not finish');
  return { t: +run.t.toFixed(3), points: run.drift.total, splits: run.splits, ghost: run.rec };
}
