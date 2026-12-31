// Records reference numbers from the original JS game for tests/physics_test.gd and tests/stages_test.gd.
// DUSTLINE=/path/to/dustline node tools/lab/reference.mjs [lab|stages]
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const SRC = path.resolve(process.env.DUSTLINE || '../dustline'), OUT = new URL('../../tests/data/', import.meta.url).pathname;
const imp = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const P = await imp('src/physics.js'), { SCENARIOS, rig } = await imp('tools/lab/scenarios.mjs');
const what = process.argv[2] || 'lab';
const MODES = ['rally', 'arcade', 'pro', 'flow', 'drift', 'fusion'];
const PLAN = { acceleration: ['tarmac', 'gravel'], topSpeed: ['tarmac'], braking: ['tarmac', 'gravel', 'snow'], fullLock60: ['tarmac', 'gravel'], slalom: ['tarmac'], balance: ['tarmac', 'gravel'],
  handbrakeTurn: ['tarmac', 'gravel'], holdSlide: ['tarmac', 'gravel'], driftHold: ['tarmac'], handsOffSpin: ['tarmac'], jump: ['tarmac'], hill: ['tarmac'], symmetry: ['tarmac'], lowSpeed: ['tarmac'] };

if (what === 'lab') {
  const DM = await imp('tools/lab/driftmode.mjs'), FL = await imp('tools/lab/flow.mjs'), { noise } = await imp('src/noise.js');
  const out = { plan: PLAN, lab: {}, tunes: {}, drift: {}, flow: {}, collide: {}, noise: [[0.3, 0.7], [-12.4, 55.1], [812.2, -1903.6], [3, 4]].map(([x, y]) => [x, y, noise(x, y)]) };
  P.CARS.forEach((c, i) => {
    for (const how of MODES) {
      const o = (out.lab[`${how}/${c.id}`] = {});
      for (const [n, ss] of Object.entries(PLAN)) for (const surface of ss) o[`${n}/${surface}`] = SCENARIOS[n](P, i, { surface, how });
      const r = rig(P, i, { how, v: 20 }); let hit = 0; r.go(1.5, { gas: 0.5, steer: 0.2 }, () => { hit = Math.max(hit, r.c.collide(0.6, 12, 0.5)); });
      out.collide[`${how}/${c.id}`] = { hit, x: r.c.x, z: r.c.z, yaw: r.c.yaw };
      out.flow[`${how}/${c.id}`] = { a: FL.settled(how, i, 'tarmac', 0.75, 0.8).slide, b: FL.settled(how, i, 'gravel', 1, 0.8).slide, answer: FL.answer(how, i, 'tarmac') };
    }
    out.tunes[c.id] = [1, 2].map((tune) => SCENARIOS.acceleration(P, i, { tune, how: 'rally' }));
    const q = DM.summary(i, 'tarmac');
    out.drift[c.id] = { held: q.hold.held, angle: q.hold.a, speed: q.hold.v, tight: q.tight.r, wide: q.wide.r, half: q.half.a, dive: q.dive.r, divePitch: q.dive.pitch, link: q.link, out: q.out, peak: q.peak,
      entries: Object.fromEntries(Object.keys(DM.ENTRIES).map((k) => [k, DM.entry(i, k).got])) };
  });
  fs.writeFileSync(OUT + 'lab_ref.json', JSON.stringify(out));
  console.log('wrote lab_ref.json');
} else {
  // One car and mode per stage, rotating, driven exactly as tests/stages_test.gd does.
  const { Track, autopilot } = await imp('src/track.js'), { STAGES } = await imp('src/stages.js'), { Run } = await imp('src/run.js'), { Solids } = await imp('src/solids.js');
  const { roadFrom } = await imp('src/content.js'), { solidsOf } = await imp('tools/build-solids.mjs');
  const dir = new URL('../bake/roads/', import.meta.url).pathname;
  for (const p of JSON.parse(fs.readFileSync(dir + 'index.list'))) if (p.kind === 'road') STAGES.push(roadFrom(p.id, p.rev, JSON.parse(fs.readFileSync(`${dir}${p.id}.json`))));
  const out = {};
  for (const [j, s] of STAGES.entries()) {
    const T = new Track(s).prepare(), S = new Solids(await solidsOf(s)), how = MODES[j % MODES.length], ci = j % 8, tune = j % 3;
    const car = new P.Vehicle(P.CARS[ci], (x, z) => T.ground(x, z), tune, P.HANDLING[how]); let resets = 0;
    const run = new Run(T, car, P, (x, z) => S.near(x, z), { on: { recover: () => resets++ } }).begin();
    const trace = [];
    while (run.state !== 'done' && run.tick < 30000) { run.step(autopilot(T, car, 0.78, P)); if (run.tick % 300 === 0 && run.tick <= 1800) trace.push([car.x, car.z]); }
    out[s.id] = { mode: how, car: ci, tune, t: run.state === 'done' ? run.t : null, splits: run.splits, resets, points: run.drift.total, trace, notes: T.notes.length, solids: S.list.length };
    console.log(s.id, how, ci, out[s.id].t, resets);
  }
  fs.writeFileSync(OUT + 'stages_ref.json', JSON.stringify(out));
}
