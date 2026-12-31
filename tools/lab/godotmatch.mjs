// Drives the enhanced car exactly as the Godot version's own stage test did, and compares the times it wrote down.
// node tools/lab/godotmatch.mjs path/to/stages_plus.txt [roads folder of the Godot bake]
import fs from 'node:fs'; import * as P from '../../src/physics.js'; import { VehiclePlus } from '../../src/physics_plus.js';
import { Track, autopilot } from '../../src/track.js'; import { STAGES } from '../../src/stages.js'; import { Run } from '../../src/run.js'; import { Solids } from '../../src/solids.js'; import { solidsOf } from '../build-solids.mjs'; import { roadFrom } from '../../src/content.js';
const [, , file, dir, part = '0/1'] = process.argv, [k, n] = part.split('/').map(Number);
if (dir) for (const p of JSON.parse(fs.readFileSync(`${dir}/index.list`))) if (p.kind === 'road') STAGES.push(roadFrom(p.id, p.rev, JSON.parse(fs.readFileSync(`${dir}/${p.id}.json`))));
const lines = fs.readFileSync(file, 'utf8').split('\n').map((l) => l.match(/^\w+ (\S+)\s+(\w+)\s+(\w+)\s+plus\s+([\d.]+).*pts (\d+)\//)).filter(Boolean);
for (const [j, [, id, how, car, t, pts]] of lines.entries()) { if (j % n !== k) continue; const s = STAGES.find((q) => q.id.split('~')[0] === id); if (!s) { console.log('no road', id); continue; }
  const T = new Track(s).prepare(), S = new Solids(await solidsOf(s)), i = P.CARS.findIndex((c) => c.id === car), c = new VehiclePlus(P.CARS[i], (x, z) => T.ground(x, z), j % 3, P.HANDLING[how]), run = new Run(T, c, P, (x, z) => S.near(x, z)).begin();
  while (run.state !== 'done' && run.tick < 30000) run.step(autopilot(T, c, 0.78, P));
  console.log(id.padEnd(12), how.padEnd(7), car.padEnd(8), run.t.toFixed(2), 'godot', t, (run.t - t).toFixed(2), 'pts', run.drift.total, pts); }
