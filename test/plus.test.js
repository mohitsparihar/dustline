// Enhanced car: its own mode and records. Classic modes keep the current car, and a new-mode run is checked only by the new car.
import test from 'node:test'; import assert from 'node:assert/strict';
import { drive } from '../tools/lab/record.mjs'; import { replay } from '../server/replay.js'; import { RULES } from '../src/run.js'; import { PRESETS, bookId } from '../src/handling.js'; import { VehiclePlus } from '../src/physics_plus.js'; import { Vehicle, CARS } from '../src/physics.js'; import { BodyMotion } from '../src/body_motion.js';
const same = (run, out) => { assert.equal(out.t, +run.t.toFixed(3)); assert.equal(out.points, run.drift.total); assert.deepEqual(out.splits, run.splits); assert.deepEqual(out.ghost, run.rec); };

test('classic records stay on the current car, and Enhanced keeps its own book', () => {
  assert.equal(bookId('fusion', false), 'fusion'); assert.equal(bookId('fusion', true), 'fusion+'); assert.equal(bookId('legacy', true), 'legacy');
  assert.equal(PRESETS.fusion.physics.Vehicle, Vehicle); assert.equal(PRESETS['fusion+'].physics.Vehicle, VehiclePlus); assert.equal(PRESETS.legacy.physics.Vehicle !== VehiclePlus, true);
});

test('an existing-mode replay still checks', () => {
  const { run, sent } = drive('mumbai', { preset: 'rally', car: 1, skill: 0.9 });
  assert.equal(run.state, 'done'); assert.equal(sent.rules, RULES); assert.equal(sent.preset, 'rally'); same(run, replay(sent));
});

test('a new-mode run is accepted only by the new checker', () => {
  const { run, sent } = drive('mumbai', { preset: 'rally+', car: 4, skill: 0.88 });
  assert.equal(run.state, 'done', 'enhanced rally finished'); assert.ok(run.car instanceof VehiclePlus); same(run, replay(sent));
  assert.throws(() => replay({ ...sent, preset: 'rally' }));
  const classic = drive('mumbai', { preset: 'rally', car: 4, skill: 0.88 });
  assert.throws(() => replay({ ...classic.sent, preset: 'rally+' }));
  assert.notEqual(+run.t.toFixed(3), +classic.run.t.toFixed(3));
});

test('legacy ignores Enhanced and stays on the frozen car', () => {
  assert.equal(bookId('legacy', true), 'legacy');
  const { run } = drive('mumbai', { preset: 'legacy', car: 1 });
  assert.equal(run.state, 'done'); assert.equal(run.car.plus, undefined);
});

test('enhanced body motion keeps the wheels in the arches', () => {
  const spec = CARS[1], ground = () => ({ h: 0, surface: 'tarmac' }), c = new VehiclePlus(spec, ground, 1, PRESETS['rally+'].how);
  c.launch(0, 0, 0, 18);
  const wheel = () => ({ position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, rotation: { order: 'YXZ', set() {}, x: 0, y: 0, z: 0 } });
  const half = spec.track / 2, zf = spec.wheelbase * (1 - spec.front), zr = -spec.wheelbase * spec.front;
  const model = { root: { position: { set() {} }, rotation: { set() {} } }, chassis: { position: { set() {} }, rotation: { set() {} } }, body: { position: { set() {} }, rotation: { set() {} } }, wheels: [[half, zf], [-half, zf], [half, zr], [-half, zr]].map(([x, z]) => { const q = wheel(); q.position.x = x; q.position.z = z; q.position.y = spec.radius; return q; }) };
  const motion = new BodyMotion();
  for (let f = 0; f < 180; f++) { c.update({ steer: Math.sin(f / 18) * 0.9, gas: 0.8, brake: f % 70 < 12 ? 0.6 : 0, hand: 0 }, 1 / 60); motion.pose(model, c, 1 / 60); }
  const m = motion; assert.ok(m);
  for (let i = 0; i < 4; i++) assert.ok(m.travel[i] >= -m.downMax * 1.16 && m.travel[i] <= m.upMax * 1.16, `wheel ${i} travel ${m.travel[i]}`);
});
