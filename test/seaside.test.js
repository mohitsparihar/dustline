// Coast roads with tunnels and bridges.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, existsSync } from 'node:fs'; import { createHash } from 'node:crypto';
import { checkRoad } from '../tools/lab/check-content.mjs'; import { solidsOf } from '../tools/build-solids.mjs'; import { drive } from '../tools/lab/record.mjs'; import { LOOKS } from '../tools/looks.mjs'; import { shoreline } from '../tools/coast.mjs';
import { roadFrom } from '../src/content.js'; import { Track, TUNNEL, BRIDGE } from '../src/track.js'; import { goalsFor } from '../src/handling.js'; import { replay } from '../server/replay.js'; import { Exact } from '../src/exact.js';

// A made-up road heading north, 10 m above a sea that lies to the east (-x), with one tunnel and one bridge.
function made() {
  const x = [], z = [], y = []; for (let i = 0; i < 800; i++) { x.push(Math.round(Math.sin(i / 90) * 4000)); z.push(i * 200); y.push(0); }
  const nx = 50, nz = 60, D = new Int16Array(nx * nz), h = (X) => (X < -60 ? -20 : (X + 60) * 0.1 - 8); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const v = Math.round(h(-1200 + i * 50) * 4); D[j * nx + i] = i ? v - Math.round(h(-1250 + i * 50) * 4) : v; }
  const mx = 60, mz = 180, S = new Int8Array(mx * mz); for (let j = 0; j < mz; j++) for (let i = 0; i < mx; i++) S[j * mx + i] = Math.max(-64, Math.min(63, Math.round((-60 - (-360 + i * 12)) / 2)));
  return { base: 10, x, z, y, dem: { x: -1200, z: -700, c: 50, nx, nz, d: Buffer.from(D.buffer).toString('base64') }, sea: -10, shore: { x: -360, z: -280, c: 12, nx: mx, nz: mz, d: Buffer.from(S.buffer).toString('base64') }, spans: [['tunnel', 150, 300], ['bridge', 400, 520]] };
}
const ROAD = { ...LOOKS.seaside, name: 'Test Coast', road: 'Shore road', region: 'Somewhere', place: 'A made-up road.', level: 1, lat: 35, times: [90, 70, 60], drift: [500, 1500, 3000], goals: [5000, 20000, 60000], signs: [['TEST COAST', 'Shore road', 0.05, 1]], seaside: { town: [[0.68, 0.8]], hotels: [[0.8, 0.95]] }, route: made() };
const stage = roadFrom('testcoast', 1, ROAD);

test('the shore tells land from sea', () => { const at = shoreline([[[0, -500], [0, 0], [0, 500]]]); assert.equal(at(30, 10), 30); assert.equal(at(-30, 10), -30); assert.ok(at(20, 0) > 0); assert.equal(at(5000, 0), null); });
test('tunnels are covered, bridges stand clear and the sea lies low', () => {
  const T = new Track(stage).prepare(); assert.equal(T.span[200], TUNNEL); assert.equal(T.span[450], BRIDGE); assert.equal(T.span[350], 0);
  assert.ok(T.farHeight(T.x[220], T.z[220]) > T.y[220] + 10, 'hill over the tunnel'); assert.ok(T.farHeight(T.x[460], T.z[460]) < T.y[460] - 5, 'drop under the bridge'); assert.ok(T.farHeight(-140, 700) < T.sea); assert.ok(T.farHeight(100, 700) > T.sea);
  for (const i of [220, 460]) { T.hint = i; assert.ok(T.wall[0][i] && T.wall[1][i]); assert.ok(Math.abs(T.ground(T.x[i] + 12, T.z[i]).h - T.y[i]) < 0.5); }
  T.hint = 220; const p = T.shelter({ x: T.x[220] + 9, y: T.y[220] + 9, z: T.z[220] }); assert.ok(Math.abs(p.x - T.x[220]) < T.w && p.y <= T.y[220] + 5.01);
});
test('a coast road passes the checks and replays exactly', async () => { const { solids } = await checkRoad('testcoast', ROAD, ['rally']); assert.deepEqual(await solidsOf(roadFrom('testcoast', 2, ROAD)), solids); const { run, sent } = drive({ stage, solids }, { preset: 'fusion' }); assert.equal(run.state, 'done'); assert.equal(replay(sent, { road: { stage, solids } }).t, +run.t.toFixed(3)); });
test('a road can bring its own Drift targets', () => { assert.deepEqual(goalsFor('testcoast', 'drift'), ROAD.goals); roadFrom('testcoast', 3, ROAD); assert.deepEqual(goalsFor('testcoast~3', 'fusion'), ROAD.goals); assert.deepEqual(goalsFor('testcoast', 'rally'), ROAD.drift); });
// As for woodland roads: published roads keep their obstacles, so a change here needs a new scenery name.
test('obstacles on coast roads stay where they were', async () => { const s = await solidsOf(stage); assert.equal(createHash('sha256').update(JSON.stringify(s.map((p) => p.map((v) => Math.round(v * 100))))).digest('hex').slice(0, 12), '321e64d5c941'); });
test('coast scenery uses only exact maths', () => { const s = readFileSync(new URL('../src/seaside.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''); assert.match(s, /import \{ Exact as Math \}/); assert.ok(!s.includes('**')); for (const [, k] of s.matchAll(/Math\.(\w+)/g)) assert.ok(k in Exact, k); });
test('bad spans and settings are refused', async () => {
  const r = ROAD.route; for (const [bad, say] of [[{ route: { ...r, spans: [['tunnel', 5, 100]] } }, /spans/], [{ route: { ...r, spans: [['cave', 100, 200]] } }, /spans/], [{ route: { ...r, spans: [['tunnel', 100, 300], ['bridge', 200, 400]] } }, /spans/], [{ route: { ...r, shore: undefined } }, /shore/], [{ route: { ...r, shore: { ...r.shore, nx: 9 } } }, /coastline/], [{ seaside: { town: [[0.5, 0.2]] } }, /town/], [{ seaside: { piers: 1 } }, /seaside/], [{ goals: [3, 2, 1] }, /goals/]]) await assert.rejects(checkRoad('testcoast', { ...ROAD, ...bad }, []), say);
});
const dir = new URL('../preview/', import.meta.url);
for (const f of existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.json')) : []) test(`preview road ${f} is sound`, async () => { const id = f.slice(0, -5), d = JSON.parse(readFileSync(new URL(f, dir))), { solids } = await checkRoad(id, d, []), { run } = drive({ stage: roadFrom(id, 1, d), solids }, { preset: 'drift' }); assert.equal(run.state, 'done'); });
