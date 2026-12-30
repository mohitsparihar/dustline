// One stage per process, so stages can be checked at the same time.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Vehicle, CARS } from '../src/legacy/physics33.js'; import { Track, autopilot } from '../src/track.js'; import { PRESETS } from '../src/handling.js'; import { drive } from '../tools/lab/stages.mjs'; import { STAGES } from '../src/stages.js';
export function check(id) {
  const st = STAGES.find((s) => s.id === id), T = new Track(st).prepare();
  test(`${id}: road does not crowd itself`, () => { let m = 1e9; const N = T.n - (id === 'noida' ? 60 : 0); for (let i = 0; i < N; i += 2) for (let j = i + 45; j < N; j += 2) m = Math.min(m, Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j])); console.log(id, 'length', T.finish - T.start, 'gap', m.toFixed(0), 'corners', T.notes.length, 'walls', T.wall.map((w) => (w.reduce((a, b) => a + b, 0) / T.n).toFixed(2)).join('/'), 'patch', (T.patch.reduce((a, b) => a + b, 0) / T.n).toFixed(2)); assert.ok(m > st.width + 6); });
  test(`${id}: ground is continuous beside the road`, () => { let j = 0; for (let i = 20; i < T.n - 20; i += 7) for (const s of [1, -1]) { let p = null; for (let o = 0; o < T.w + 6; o += 0.5) { T.hint = i; const h = T.ground(T.x[i] + Math.cos(T.a[i]) * o * s, T.z[i] - Math.sin(T.a[i]) * o * s).h; if (p !== null) j = Math.max(j, Math.abs(h - p)); p = h; } } assert.ok(j < 3, `step ${j}`); });
  // The 3.4 presets, every car, stock and full rally tuning. The driver knows each preset's real grip.
  for (const pre of ['arcade', 'rally', 'pro', 'flow', 'drift']) test(`${id}: every car finishes in ${pre}`, () => { const { physics: P, how } = PRESETS[pre]; P.CARS.forEach((c, i) => { for (const tune of [0, 2]) { const r = drive(T, P, how, i, tune, 0.78); assert.ok(r.sec, `${c.id} tune ${tune} did not finish`); assert.ok(r.off < 6, `${c.id} tune ${tune} off road ${r.off}`); } }); });
  CARS.forEach((spec) => test(`${id}: ${spec.id} finishes`, () => {
    const p = T.pose(T.start), c = new Vehicle(spec, (x, z) => T.ground(x, z)); c.reset(p.x, p.z, p.a); c.assist = 0.5; T.hint = 12; let t = 0, off = 0, air = 0, top = 0, hit = 0, s = 0, dr = 0;
    while (t < 400) { c.update(autopilot(T, c), 1 / 60); hit = Math.max(hit, T.fence(c, T.hint)); t += 1 / 60; const q = T.nearest(c.x, c.z, T.hint); s = q.s; if (Math.abs(q.left) > T.w) off++; air = Math.max(air, c.air); top = Math.max(top, c.speed); dr = Math.max(dr, Math.abs(c.driftAngle)); if (s > T.finish) break; }
    console.log(' ', id, spec.id, t.toFixed(1) + 's', 'off', (off / 60).toFixed(1), 'hit', hit.toFixed(1), 'air', air.toFixed(2), 'top', (top * 3.6).toFixed(0), 'drift', (dr * 57).toFixed(0), 's', s.toFixed(0)); assert.ok(s > T.finish, 'did not finish'); assert.ok(off / 60 < 6, 'off road ' + off / 60); }));
}
