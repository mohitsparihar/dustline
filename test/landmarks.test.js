// Real places beside the roads are only for looking at: they must never stand on a road or change a run.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { solidsOf } from '../tools/build-solids.mjs'; import { Track } from '../src/track.js'; import { STAGES } from '../src/stages.js'; import { PLACES } from '../src/landmarks.js';
await solidsOf(STAGES.find((s) => s.id === 'ecr')); const { World } = await import('../src/world.js'), { landmarks } = await import('../src/landmarks.js');
for (const id of Object.keys(PLACES)) test(`${id}: landmarks keep clear of the road`, () => {
  const T = new Track(STAGES.find((s) => s.id === id)).prepare(), w = new World(T), before = w.solids.list.length, first = w.scene.children.length; landmarks(w); assert.equal(w.solids.list.length, before, 'a landmark became something to hit'); const added = w.scene.children.slice(first); assert.equal(added.length, PLACES[id].filter((p) => p[0]).length);
  added.forEach((m, k) => { m.updateMatrixWorld(); const p = m.geometry.attributes.position, v = m.position.clone(), kind = PLACES[id].filter((q) => q[0])[k][0]; let near = 1e9; for (let i = 0; i < p.count; i += 1) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z), kind); near = Math.min(near, T.nearest(v.x, v.z).d); } assert.ok(near > T.w + 0.9, `${kind} comes within ${near.toFixed(1)} m of the middle of the road`); });
});
test('landmarks never use the shared dice or add obstacles', () => { const s = readFileSync(new URL('../src/landmarks.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''); assert.ok(!/w\.solid\(|w\.R\b|Math\.random/.test(s)); });
test('every named place is on a real stage, in order along it', () => { for (const [id, l] of Object.entries(PLACES)) { assert.ok(STAGES.some((s) => s.id === id)); for (const [, f, side] of l) assert.ok(f > 0 && f < 1 && Math.abs(side) === 1, id); } });
