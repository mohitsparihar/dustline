import test from 'node:test';
import assert from 'node:assert/strict';
import { Vehicle, CARS, SURFACES } from '../src/legacy/physics33.js';
import { Track, autopilot } from '../src/track.js';
import { STAGES } from '../src/stages.js';

const flat = (surface) => () => ({ h: 0, surface });
const none = { steer: 0, gas: 0, brake: 0, hand: 0 };
const make = (i, s, v = 0) => { const c = new Vehicle(CARS[i], flat(s)); c.assist = 0; c.vz = v; for (const w of c.wheels) w.w = v / c.spec.radius; return c; };
const run = (c, inp, t, fn) => { for (let i = 0; i < t * 60; i++) { c.update(typeof inp === 'function' ? inp(i / 60) : inp, 1 / 60); fn && fn(i / 60); } return c; };
const to100 = (i, s) => { const c = make(i, s); let t = 0; while (c.speed < 27.8 && t < 40) { c.update({ ...none, gas: 1 }, 1 / 60); t += 1 / 60; } return t; };
const stop = (i, s) => { const c = make(i, s, 25); let t = 0; while (c.vz > 1 && t < 30) { c.update({ ...none, brake: 1 }, 1 / 60); t += 1 / 60; } return c.z; };

test('rests on its suspension', () => { const c = run(make(0, 'gravel'), none, 2); assert.ok(Math.abs(c.y - c.spec.cg) < 0.02 && Math.abs(c.vy) < 0.01 && c.speed < 0.05); });
const ALL = CARS.map((_, i) => i), ID = Object.fromEntries(CARS.map((c, i) => [c.id, i]));
test('acceleration matches each car', () => {
  const t = ALL.map((i) => to100(i, 'tarmac')); console.log('0-100 tarmac', CARS.map((c, i) => c.id + ' ' + t[i].toFixed(1)).join(', '));
  assert.ok(t[ID.garuda] < t[ID.raftaar] && t[ID.raftaar] < t[ID.pahadi] && t[ID.raftaar] < t[ID.nawab] && t[ID.titli] > 7 && t[ID.titli] < 14 && t[ID.garuda] > 3); });
test('soft cars lean, stiff cars stay flat', () => {
  const r = ALL.map((i) => { let m = 0; run(make(i, 'tarmac', 14), { ...none, steer: 0.4, gas: 0.3 }, 1.5, () => 0); const c = make(i, 'tarmac', 14); run(c, { ...none, steer: 0.4, gas: 0.3 }, 1.5, () => (m = Math.max(m, Math.abs(c.roll * 57)))); return m; });
  console.log('lean deg', CARS.map((c, i) => c.id + ' ' + r[i].toFixed(1)).join(', ')); assert.ok(r[ID.nawab] > r[ID.titli] && r[ID.nawab] > 2 * r[ID.raftaar] && r[ID.pahadi] > 2 * r[ID.garuda]); });
test('the 4x4 is best at pulling through sand for its power', () => {
  const g = (i) => { const c = run(make(i, 'dune'), { ...none, gas: 1 }, 6); return c.speed / run(make(i, 'tarmac'), { ...none, gas: 1 }, 6).speed; }; const v = ALL.map(g); console.log('dune/tarmac speed', v.map((x) => x.toFixed(2))); assert.equal(Math.max(...v), v[ID.pahadi]); });
test('stopping distance: longer on each looser surface', () => {
  const d = ['track', 'tarmac', 'broken', 'sand', 'snow', 'ice'].map((s) => stop(3, s)); console.log('stop from 90', d.map((x) => x.toFixed(0)));
  for (let i = 1; i < d.length; i++) assert.ok(d[i] > d[i - 1]); });
test('drives straight', () => { for (const i of ALL) { const c = run(make(i, 'gravel'), { ...none, gas: 1 }, 8); assert.ok(Math.abs(c.x) < 0.5 && Math.abs(c.yaw) < 0.02); } });
test('braking loads the front tyres', () => { const c = run(make(1, 'tarmac', 25), { ...none, brake: 0.6 }, 0.5); assert.ok(c.wheels[0].load > c.wheels[2].load * 1.3); });
test('steer right turns right', () => { const c = run(make(0, 'gravel', 14), { ...none, steer: 0.5, gas: 0.3 }, 1); assert.ok(c.yaw < -0.15); });
test('handbrake turns in harder than steering alone', () => {
  const a = run(make(1, 'gravel', 16), { ...none, steer: 0.7 }, 1), b = run(make(1, 'gravel', 16), { ...none, steer: 0.7, hand: 1 }, 1);
  console.log('drift deg', (a.driftAngle * 57).toFixed(0), (b.driftAngle * 57).toFixed(0)); assert.ok(Math.abs(b.driftAngle) > Math.abs(a.driftAngle) + 0.2); });
test('drivetrains feel different under power', () => {
  const cases = [[10, 0.55], [13, 0.55], [17, 0.55], [13, 0.9], [20, 0.8]];
  const d = ALL.map((i) => cases.reduce((a, [v, steer]) => a + Math.abs(run(make(i, 'gravel', v), { ...none, steer, gas: 1 }, 1.4).driftAngle * 57) / cases.length, 0));
  console.log('power drift deg', d.map((x) => x.toFixed(0))); assert.ok(d[ID.nawab] > d[ID.raftaar] && d[ID.garuda] > d[ID.raftaar] && d[ID.titli] < 15); });
test('steering help holds a slide', () => {
  const go = (a) => { const c = make(1, 'gravel', 17); c.assist = a; run(c, (t) => ({ ...none, steer: 0.7, hand: t < 0.45 ? 1 : 0, gas: t > 0.45 ? 0.6 : 0 }), 2); return Math.abs(c.yaw); };
  assert.ok(go(0.8) < go(0)); });
test('a handbrake flick is big but catchable on medium help', () => {
  for (const sur of ['tarmac', 'broken', 'sand', 'snow']) for (const i of ALL) for (const gas of [0.5, 1]) {
    const c = make(i, sur, 20); c.assist = 0.5; let m = 0;
    run(c, (t) => (t < 0.6 ? { ...none, steer: 0.77, hand: 1 } : { ...none, gas }), 3.6, () => (m = Math.max(m, Math.abs(c.driftAngle * 57))));
    console.log('flick', sur, CARS[i].id, 'gas', gas, 'peak', m.toFixed(0), 'after', (c.driftAngle * 57).toFixed(0), 'km/h', (c.speed * 3.6).toFixed(0));
    assert.ok(m > 11 && m < 75, `peak ${m}`); assert.ok(Math.abs(c.driftAngle * 57) < 15, 'not caught');
  }
});

test('throttle is progressive: more pedal, more speed', () => {
  for (const i of ALL) { const v = [0.15, 0.3, 0.5, 0.75, 1].map((gas) => run(make(i, 'tarmac'), { ...none, gas }, 5).speed * 3.6); console.log('km/h after 5 s at 15/30/50/75/100% gas', CARS[i].id, v.map((x) => x.toFixed(0)).join(' ')); for (let k = 1; k < v.length; k++) assert.ok(v[k] > v[k - 1] * 1.04, `${CARS[i].id} ${v}`); } });
test('gearbox does not hunt at steady part throttle', () => {
  for (const i of ALL) for (const gas of [0.2, 0.4, 0.7]) { const c = make(i, 'tarmac'); let n = 0, g = 0; run(c, { ...none, gas }, 40, () => { if (c.gear !== g) { n++; g = c.gear; } }); assert.ok(n <= 6, `${CARS[i].id} ${gas} ${n}`); } });

test('full steering bites at speed instead of washing wide', () => {
  for (const i of ALL) { const c = make(i, 'tarmac', 60 / 3.6); c.assist = 0.5; run(c, () => ({ ...none, steer: 1, gas: Math.max(0, Math.min(1, (16.7 - c.speed) * 0.6 + 0.15)) }), 3); const r = c.speed / Math.abs(c.yawRate); assert.ok(r < 25, `${CARS[i].id} turns in ${r.toFixed(0)} m`); assert.ok(Math.abs(c.driftAngle * 57) < 20); } });

test('power is the quoted bhp', () => {
  CARS.forEach((k) => [0, 1, 2].forEach((tune) => { const c = new Vehicle(k, flat('tarmac'), tune); let best = 0; for (let e = 0.4; e <= 1; e += 0.01) best = Math.max(best, (c.torque * (1 - 0.55 * (e - 0.66) ** 2 / 0.44) * e * k.redline * Math.PI) / 30 / 745.7); assert.ok(Math.abs(best / k.bhp[tune] - 1) < 0.06, `${k.id} ${best.toFixed(0)} vs ${k.bhp[tune]}`); })); });
test('the SUV loses least on rough ground', () => {
  const v = ALL.map((i) => run(make(i, 'rough'), { ...none, gas: 1 }, 8).speed / run(make(i, 'tarmac'), { ...none, gas: 1 }, 8).speed); console.log('speed kept on rough ground', CARS.map((c, i) => c.id + ' ' + (v[i] * 100).toFixed(0) + '%').join(', ')); assert.equal(Math.max(...v), v[ID.pahadi]); });

test('a spun car comes back quickly and still moving', () => {
  for (const sur of ['tarmac', 'broken', 'sand', 'snow']) for (const i of ALL) for (const yaw of [1.57, -1.57, 2.97]) {
    const c = make(i, sur, 18); c.assist = 0.5; c.yaw = yaw; c.yawRate = 1.5; let t = 0, ok = 0; while (t < 6 && ok < 12) { c.update({ ...none, gas: 0.7 }, 1 / 60); t += 1 / 60; ok = Math.abs(Math.atan2(c.vl, c.vf)) < 0.17 && c.vf > 4 ? ok + 1 : 0; }
    assert.ok(t < 2.6, `${sur} ${CARS[i].id} ${yaw} ${t.toFixed(1)}s`); } });
test('slides grow with speed and steering on sand', () => {
  const ang = (i, kmh, steer) => { const c = make(i, 'sand', kmh / 3.6); c.assist = 0.5; let m = 0; run(c, (t) => ({ ...none, steer, gas: 0.75 }), 2, (t) => { if (t > 0.6) m = Math.max(m, Math.abs(c.driftAngle * 57)); }); return m; };
  for (const i of ALL) { assert.ok(ang(i, 100, 1) > ang(i, 60, 1), CARS[i].id + ' speed'); assert.ok(ang(i, 100, 1) > ang(i, 100, 0.4), CARS[i].id + ' steer'); assert.ok(ang(i, 100, 1) < 60, CARS[i].id + ' too wild'); } });
