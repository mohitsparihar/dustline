// Drift mode has to work with a thumb: the moves used to need the gas pressed near the very top of the pedal.
import test from 'node:test'; import assert from 'node:assert/strict';
import { MOVES, move, thumbs } from '../tools/lab/thumbs.mjs'; import { CARS } from '../src/physics.js';
test('drift by thumb: every move starts and holds a slide from the middle of the pedal up, in every car', async () => { for (const how of Object.keys(MOVES)) for (const at of [0.5, 0.7, 0.95]) for (let c = 0; c < CARS.length; c++) assert.equal(await move(how, c, at), 2, `${CARS[c].id} ${how} at ${at}`); });
test('fusion by thumb: every move works there too', async () => { for (const how of Object.keys(MOVES)) for (const at of [0.5, 0.9]) for (let c = 0; c < CARS.length; c++) assert.ok(await move(how, c, at, {}, 'fusion'), `${CARS[c].id} ${how} at ${at}`); });
test('drift by thumb: a gentle pedal response does not block the moves', async () => { for (const how of Object.keys(MOVES)) for (const c of [0, 4]) assert.ok(await move(how, c, 0.6, { pedal: 0 }), how); });
test('drift by thumb: the lower part still gives light gas, and other modes keep their pedal', async () => {
  const at = async (y, drift) => { const h = await thumbs(); h.input.drift = drift; h.put('gas', y); for (let i = 0; i < 60; i++) h.input.read(1 / 60); return h.input.ped.gas; };
  assert.ok((await at(0.2, true)) < 0.4); assert.equal(await at(0.55, true), 1); assert.ok(Math.abs((await at(0.5, false)) - (0.06 + 0.94 * (0.42 / 0.76) ** 1.25)) < 0.02);
});
