import test from 'node:test'; import assert from 'node:assert/strict';
import { Vehicle, CARS } from '../src/physics.js'; import { carPose, wheelHeight, DROOP, BUMP, LEAN } from '../src/pose.js';
const slope = (g) => (x, z) => ({ h: g(x, z), surface: 'rough' });
const LAND = { flat: () => 0, 'side slope': (x) => -x * 0.6, 'steep climb': (x, z) => z * 0.5, bumps: (x, z) => Math.sin(x * 0.7) * 0.8 + Math.sin(z * 0.5) * 1.1, 'cliff edge': (x, z) => (z > 25 ? -8 : 0) };
for (const [name, g] of Object.entries(LAND)) test(`wheels stay on the car: ${name}`, () => {
  for (const spec of CARS) { const c = new Vehicle(spec, slope(g)); c.vz = 17; for (const w of c.wheels) w.w = 17 / spec.radius;
    for (let f = 0; f < 240; f++) { c.update({ steer: Math.sin(f / 25), gas: 0.7, brake: 0, hand: f % 90 < 20 ? 1 : 0 }, 1 / 60); const p = carPose(c);
      for (const t of p.travel) assert.ok(t >= -DROOP && t <= BUMP, `${spec.id} ${t}`); for (const [i, w] of c.wheels.entries()) assert.ok(wheelHeight(p, w, spec.radius, p.travel[i]) - spec.radius - w.h > -0.01 || !w.grounded, `${spec.id} wheel ${i} sinks into the ground`); assert.ok(Math.abs(p.leanP) <= LEAN && Math.abs(p.leanR) <= LEAN); assert.ok(Math.abs(p.roll) < 0.8 && Number.isFinite(p.y)); } } });
test('at rest the car sits level on its wheels', () => { for (const spec of CARS) { const c = new Vehicle(spec, slope(() => 0)); for (let f = 0; f < 120; f++) c.update({ steer: 0, gas: 0, brake: 0, hand: 0 }, 1 / 60); const p = carPose(c); for (const t of p.travel) assert.ok(Math.abs(t) < 0.04, `${spec.id} ${t}`); assert.ok(Math.abs(p.roll) < 0.02); } });
test('the chassis follows a side slope', () => { const c = new Vehicle(CARS[2], slope((x) => x * 0.4)); for (let f = 0; f < 60; f++) c.update({ steer: 0, gas: 0, brake: 1, hand: 1 }, 1 / 60); assert.ok(Math.abs(carPose(c).roll - Math.atan(0.4)) < 0.12, String(carPose(c).roll)); });
