// Drawn wheels: a steered front wheel keeps its axle level while it rolls.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BodyMotion } from '../src/body_motion.js';

const spec = { id: 'gajraj', radius: 0.36, wheelbase: 2.8, track: 1.6, cg: 0.55, front: 0.5, drive: [0.4, 0.6], stiff: 110, mass: 1600, damp: 0.6 };
const corners = [[0.82, 1.4], [-0.82, 1.4], [0.82, -1.4], [-0.82, -1.4]];

function rig(steer) {
  const wheels = corners.map(([x, z]) => { const q = new THREE.Group(); q.position.set(x, spec.radius, z); q.rotation.order = 'YXZ'; return q; });
  const model = { root: new THREE.Group(), chassis: new THREE.Group(), body: new THREE.Group(), wheels };
  const car = {
    plus: true, spec, x: 0, y: spec.cg, z: 0, yaw: 0, speed: 8, steer, pitch: 0, roll: 0,
    vx: 0, vy: 0, vz: 8, yawRate: 0.2, gear: 2, throttle: 0.4, vf: 8, acc_f: 0, acc_l: 1.5, acc_u: 0, sliding: 0,
    wheels: corners.map(() => ({ h: 0, grounded: true, x: 1, z: 1, w: 8 / spec.radius, spin: 0, surface: 'tarmac', load: 3000 })),
  };
  return { model, car, motion: new BodyMotion() };
}

function axleTilt(q) {
  q.updateMatrixWorld(true);
  return Math.abs(new THREE.Vector3(1, 0, 0).transformDirection(q.matrixWorld).y);
}

test('a steered front wheel keeps its axle level while it rolls', () => {
  const { model, car, motion } = rig(0.42);
  motion.pose(model, car, 0);
  let worst = 0;
  for (let i = 0; i < 24; i++) {
    car.wheels.forEach((w) => { w.spin += w.w / 60; });
    car.z += car.vz / 60;
    motion.pose(model, car, 1 / 60);
    worst = Math.max(worst, axleTilt(model.wheels[0]), axleTilt(model.wheels[1]));
  }
  assert.ok(worst < 0.08, `front axle tilted ${worst.toFixed(3)} while rolling through a turn`);
});

test('straight running wheels keep their axle level too', () => {
  const { model, car, motion } = rig(0);
  motion.pose(model, car, 0);
  let worst = 0;
  for (let i = 0; i < 16; i++) {
    car.wheels.forEach((w) => { w.spin += w.w / 60; });
    car.z += car.vz / 60;
    motion.pose(model, car, 1 / 60);
    worst = Math.max(worst, ...model.wheels.map(axleTilt));
  }
  assert.ok(worst < 0.08, `axle tilted ${worst.toFixed(3)} while rolling straight`);
});
