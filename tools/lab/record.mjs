// Drives a stage with the automatic driver and returns the run as the game would send it.
import { readFileSync } from 'node:fs';
import { Run, RULES } from '../../src/run.js'; import { Track, autopilot } from '../../src/track.js'; import { STAGES } from '../../src/stages.js'; import { PRESETS } from '../../src/handling.js'; import { Solids } from '../../src/solids.js'; import { packInputs } from '../../src/packing.js';
const LIST = JSON.parse(readFileSync(new URL('../../server/solids.json', import.meta.url))), roads = new Map();
const road = (id) => typeof id === 'object' ? own(id) : builtIn(id), own = (o) => { if (!roads.has(o.stage)) { const s = new Solids(o.solids); roads.set(o.stage, [new Track(o.stage).prepare(), (x, z) => s.near(x, z)]); } return roads.get(o.stage); };
const builtIn = (id) => { if (!roads.has(id)) { const o = new Solids(LIST[id]); roads.set(id, [new Track(STAGES.find((s) => s.id === id)).prepare(), (x, z) => o.near(x, z)]); } return roads.get(id); };
// each(run): called before every step, to press Reset, move a slider or change the inputs.
export function drive(stage, { preset = 'rally', car = 4, tune = 1, assist = 5, skill = 0.9, each = () => {}, run: old, spec } = {}) {
  const [T, near] = road(stage), { physics: P, how } = PRESETS[preset], c = old ? old.car : new P.Vehicle(spec || P.CARS[car], (x, z) => T.ground(x, z), tune, how); c.assist = assist / 10;
  const run = Object.assign((old || new Run(T, c, P, near)).begin(), { preset }); while (run.state !== 'done' && run.tick < 30000) run.step(each(run) || autopilot(T, c, skill, P));
  return { run, sent: { rules: RULES, stage: T.stage.id, preset, car, tune, assist, notes: run.notes, log: packInputs(run.log) } };
}
