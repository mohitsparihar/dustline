// Roads that come from the database with woodland scenery, their own page on the map and their own sights.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, existsSync } from 'node:fs'; import { createHash } from 'node:crypto';
import { checkRoad, publishSql } from '../tools/lab/check-content.mjs'; import { solidsOf } from '../tools/build-solids.mjs'; import { check } from '../tools/lab/floating.mjs'; import { drive } from '../tools/lab/record.mjs'; import { LOOKS } from '../tools/looks.mjs'; import { settle } from '../tools/make-road.mjs';
import { roadFrom, drafts } from '../src/content.js'; import { Track } from '../src/track.js'; import { STAGES } from '../src/stages.js'; import { pages, pageOf, places, rowsFor, paperOf, HOME_PAGE } from '../src/map.js'; import { passing } from '../src/landmarks.js'; import { ink } from '../src/ink.js';

// A made-up downhill road with a few bends, so these checks outlive any one published road.
function made() { const x = [], z = [], y = []; let a = 0, px = 0, pz = 0; for (let i = 0; i < 700; i++) { const k = i > 80 && i < 600 ? 0.03 * Math.sin((i - 80) / 26) : 0; a += k; px += Math.sin(a) * 2; pz += Math.cos(a) * 2; x.push(Math.round(px * 100)); z.push(Math.round(pz * 100)); y.push(-i * 10); }
  const nx = 60, nz = 60, D = new Int16Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { D[j * nx + i] = i ? 12 : Math.round((-800 + j * 50) * -0.2) - 360; } return { base: 800, x, z, y, dem: { x: -1500, z: -800, c: 50, nx, nz, d: Buffer.from(D.buffer).toString('base64') } }; }
const ROAD = { ...LOOKS.night, name: 'Test Road', road: 'Downhill', region: 'Somewhere', place: 'A made-up road.', level: 2, lat: 36, times: [90, 70, 60], drift: [1000, 3000, 6000], signs: [['TEST ROAD', 'Downhill', 0.05, 1]], sights: [['pagoda', 0.5, 1, 14, 'Pagoda'], [null, 0.8, 1, 0, 'The end']], route: made() };

test('every ready-made look passes the checks', async () => { for (const [k, l] of Object.entries(LOOKS)) await checkRoad('testroad', { ...ROAD, night: undefined, ...l }, k === 'night' ? ['rally'] : []); });
test('a woodland road replays exactly, in its first and later versions', async () => {
  const { solids } = await checkRoad('testroad', ROAD, ['rally']);
  for (const rev of [1, 2]) { const stage = roadFrom('testroad', rev, ROAD); assert.deepEqual(await solidsOf(stage), solids); const { run } = drive({ stage, solids }, { preset: 'drift' }); assert.equal(run.state, 'done'); }
  const { replay } = await import('../server/replay.js'), stage = roadFrom('testroad', 2, ROAD), { run, sent } = drive({ stage, solids }); assert.equal(replay(sent, { road: { stage, solids } }).t, +run.t.toFixed(3));
});
test('woodland scenery holds together and lights the night', async () => { const st = roadFrom('testroad', 1, ROAD); await solidsOf(st); assert.equal(ink.uNight.value, 1); const r = await check(st); assert.ok(r.checked > 8, `${r.checked} kinds`); assert.deepEqual(r.bad, []); await solidsOf(STAGES.find((s) => s.id === 'ecr')); assert.equal(ink.uNight.value, 0); });
// Published roads keep their list of obstacles. If this fails, obstacles on those roads have moved: undo that, or add the change under a new scenery name.
test('obstacles on woodland roads stay where they were', async () => { const s = await solidsOf(roadFrom('testroad', 1, ROAD)); assert.equal(createHash('sha256').update(JSON.stringify(s.map((p) => p.map((v) => Math.round(v * 100))))).digest('hex').slice(0, 12), 'af924f8b47d4'); });
test('bad settings are refused before publishing', async () => {
  for (const [bad, say] of [[{ scenery: 'dispose' }, /scenery/], [{ scenery: 'constructor' }, /scenery/], [{ colors: { ...ROAD.colors, sky: 'red' } }, /colors/], [{ woods: { dense: 9 } }, /dense/], [{ woods: { trees: 1 } }, /woods/], [{ woods: { props: ['cow'] } }, /props/], [{ group: { id: 'X' } }, /group/], [{ sights: [['castle', 0.5, 1, 5, 'A']] }, /sight/], [{ signs: [['A', 'B', 2, 1]] }, /sign/], [{ lab: 'x' }, /lab/], [{ route: { ...ROAD.route, dem: { ...ROAD.route.dem, nx: 61 } } }, /terrain/]]) await assert.rejects(checkRoad('testroad', { ...ROAD, ...bad }, []), say);
});
test('sights come with the road', () => { const st = roadFrom('testroad', 1, ROAD); assert.deepEqual(passing(st).map((p) => p[4]), ['Pagoda', 'The end']); assert.ok(passing(STAGES.find((s) => s.id === 'delhi')).length > 2); const [s] = settle(new Track(st).prepare(), [['lookout', 0.5, 0, 10, 'View']]); assert.ok(Math.abs(s[2]) === 1); });
test('roads without a group stay on the first page of the map', () => {
  assert.deepEqual(pages(STAGES), [HOME_PAGE]); const st = roadFrom('testroad', 1, ROAD), all = pages([...STAGES, st, roadFrom('other', 1, ROAD)]); assert.deepEqual(all.map((p) => p.id), ['india', 'japan']); assert.equal(pageOf(STAGES[0]), 'india'); assert.equal(pageOf(st), 'japan');
  assert.notDeepEqual(paperOf(all[1]), paperOf(HOME_PAGE)); assert.deepEqual(paperOf({ paper: 'nope' }), paperOf(HOME_PAGE)); assert.equal(rowsFor(4), 2); assert.equal(rowsFor(8), 3);
  const four = [2, 2, 3, 4].map((level, i) => ({ level, lat: 36 + i })); assert.equal(new Set(places(four, 2).map((p) => p.y)).size, 2);
});
test('preview roads fill in only what is not published', async () => {
  const got = [], get = async () => new Response(JSON.stringify({ one: ROAD, two: ROAD })); assert.equal(await drafts({ have: new Map([['road:one', 1]]), add: (k, id, rev, d, draft) => got.push([id, draft]), get }), 1); assert.deepEqual(got, [['two', true]]);
  assert.equal(await drafts({ have: new Map(), add() {}, get: async () => new Response('', { status: 404 }) }), 0); assert.equal(roadFrom('testroad', 1, { ...ROAD, draft: true }).draft, undefined);
});
test('woodland scenery uses only exact maths', async () => { const { Exact } = await import('../src/exact.js'), s = readFileSync(new URL('../src/woodland.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''); assert.match(s, /import \{ Exact as Math \}/); assert.ok(!s.includes('**')); for (const [, k] of s.matchAll(/Math\.(\w+)/g)) assert.ok(k in Exact, k); });
test('publishing SQL keeps quotes inside the road', () => { assert.equal(publishSql('ab', { n: "it's" }, []), `select public.dustline_publish('road', 'ab', '{"n":"it''s"}'::jsonb, '[]'::jsonb);`); assert.throws(() => publishSql("a'b", {}, [])); });
const dir = new URL('../preview/', import.meta.url);
for (const f of existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.json')) : []) test(`preview road ${f} is sound`, async () => { const id = f.slice(0, -5), d = JSON.parse(readFileSync(new URL(f, dir))); const { solids } = await checkRoad(id, d, []); const { run } = drive({ stage: roadFrom(id, 1, d), solids }, { preset: 'drift' }); assert.equal(run.state, 'done'); });
