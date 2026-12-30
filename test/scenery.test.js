// Trees, plants and props must hold together: no leaves hanging above a trunk, no roof above its walls.
import test from 'node:test'; import assert from 'node:assert/strict'; import { check, loose } from '../tools/lab/floating.mjs'; import { STAGES } from '../src/stages.js'; import { Geo } from '../src/ink.js';
test('the check itself notices floating leaves', () => { const tree = (y) => loose(new Geo().box(0.3, 3, 0.3, 0, 1.5, 0, 1).box(2, 1, 2, 0, y, 0, 2).build()); assert.equal(tree(3.4).length, 0); const l = tree(3.9); assert.equal(l.length, 1); assert.ok(Math.abs(l[0].gap - 0.4) < 0.02); });
for (const s of STAGES) test(`${s.id}: no scenery has floating parts`, async () => { const r = await check(s.id); assert.ok(r.checked > 5); assert.deepEqual(r.bad, []); });
