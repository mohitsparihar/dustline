// The Drift preset: slides the driver starts on purpose, holds on the gas, tightens with the brake and links from side to side.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import * as P from '../src/physics.js'; import { rig } from '../tools/lab/scenarios.mjs'; import { car, enter, measure, entry, summary, ENTRIES, slider, trial } from '../tools/lab/driftmode.mjs';
import { drive } from '../tools/lab/record.mjs'; import { person } from '../tools/lab/keyboard.mjs'; import { replay } from '../server/replay.js'; import { RULES } from '../src/run.js';
import { Keys } from '../src/keys.js'; import { PRESETS, DEFAULT, goalsFor, wonOf } from '../src/handling.js'; import { DRIFT_GOALS, DRIFT_STAMPS, DriftScore } from '../src/score.js'; import { STAGES } from '../src/stages.js'; import { scores } from '../tools/lab/driftgoals.mjs'; import { book } from '../src/saves.js'; import { ranks } from '../src/progress.js'; import { tidy } from '../server/progress.js';
const ALL = P.CARS.map((_, i) => i), name = (i) => P.CARS[i].id, SURF = ['tarmac', 'gravel', 'snow'], memo = {};
const sum = (i, s) => (memo[i + s] ||= summary(i, s));
const each = (f) => { for (const s of SURF) for (const i of ALL) f(sum(i, s), `${name(i)} ${s}`, i); };

test('drift: Rally stays the default and Drift keeps its own records', () => {
  assert.equal(DEFAULT, 'rally'); assert.ok(PRESETS.drift.pace > 1 && PRESETS.drift.drift >= 1);
  const save = { books: { rally: { best: { munnar: { t: 150 } }, drift: {} } } }; book(save, 'drift').best.munnar = { t: 140 }; book(save, 'drift').drift.munnar = 900;
  assert.equal(save.books.rally.best.munnar.t, 150); assert.deepEqual(Object.keys(ranks(save)).sort(), ['best.drift.munnar', 'best.rally.munnar', 'drift.drift.munnar', 'garage']);
  assert.equal(tidy('drift.drift.munnar', { points: 900 }, 0).rank, 900);
});
test('drift: each technique starts a slide', () => { for (const i of ALL) for (const how of Object.keys(ENTRIES)) { if (how === 'Power slide' && P.CARS[i].drive[1] < 0.5) continue; const e = entry(i, how); assert.equal(e.got, how, `${name(i)} ${how}`); assert.ok(e.a > 10, `${name(i)} ${how} ${e.a}`); } });
test('drift: the same techniques work on arrow keys', () => {
  const run = (i, v, seq) => { const r = car(i, { v }), K = new Keys(); for (const [t, h] of seq) r.go(t, () => { const S = r.c.slide, o = K.update(h, { away: 0, speed: r.c.speed, spin: r.c.yawRate, slide: r.c.driftAngle, drift: true, eager: S.eager, side: S.mode === 1 ? S.side : 0, need: 0.6 }, 1 / 60); return { steer: o.steer, gas: o.gas, brake: o.brake, hand: h.hand ? 1 : 0 }; }); return r.c.slide.mode === 1 ? r.c.slide.how : ''; };
  for (const i of [0, 1, 4, 7]) {
    assert.equal(run(i, 18, [[0.5, { gas: 1 }], [0.3, { right: 1, gas: 1, hand: 1 }]]), 'Handbrake');
    assert.equal(run(i, 22, [[0.6, { gas: 1 }], [0.35, { right: 1, brake: 1 }], [0.5, { right: 1, gas: 1 }]]), 'Brake tap');
    assert.equal(run(i, 24, [[1.2, { gas: 1 }], [0.45, { right: 1 }], [0.5, { right: 1, gas: 1 }]]), 'Lift-off');
    assert.equal(run(i, 22, [[1.3, { gas: 1 }], [0.6, { left: 1, gas: 1 }], [0.5, { right: 1, gas: 1 }]]), 'Flick');
  }
});
test('drift: ordinary driving does not start slides', () => {
  for (const i of [0, 4, 6]) {
    const r = car(i, { v: 22 }); r.go(1, { gas: 1 }); r.go(1.2, { steer: 0.6, gas: 0.8 }); r.go(1, { steer: 0.6, brake: 0.8 }); r.go(1, { steer: 0.6, gas: 1 }); r.go(1, { gas: 1 });
    r.go(4, (t) => ({ steer: 0.35 * Math.sin(t * 4), gas: 0.5 + 0.3 * Math.sin(t * 3) })); assert.equal(r.c.slide.count, 0, name(i));
  }
  // A twitchy keyboard driver who never means to slide.
  const f = person('new', { care: 0.85, eyes: 0.6 }); let n = 0, last = 0; drive('delhi', { preset: 'drift', car: 4, tune: 0, each: (r) => { const k = r.car.slide.count; if (k > last) n++; last = k; return f(r); } }); assert.ok(n <= 5, `${n} accidental slides`);
});
test('drift: a slide holds for as long as the gas is held', () => each((q, w) => { assert.ok(q.hold.held > 7.9, `${w} ${q.hold.held}`); assert.ok(q.hold.a > 15 && q.hold.hi < 50, `${w} ${q.hold.a}`); assert.ok(q.hold.hi - q.hold.lo < 10, `${w} wavers`); }));
test('drift: the wheel shapes angle and line, and the gas shapes the angle', () => each((q, w) => { assert.ok(q.tight.a > q.wide.a + 3 && q.tight.r < q.wide.r * 0.7, `${w} steer`); assert.ok(q.full.a > q.half.a + 1.5, `${w} gas ${q.half.a} ${q.full.a}`); }));
test('drift: braking mid-slide tightens the line, keeps the angle and dips the nose', () => each((q, w) => { assert.ok(q.dive.r < q.full.r * 0.8, `${w} ${q.full.r} > ${q.dive.r}`); assert.ok(q.dive.a > q.full.a * 0.8, `${w} angle`); assert.ok(q.dive.pitch < q.full.pitch - 0.7, `${w} pitch ${q.full.pitch} > ${q.dive.pitch}`); }));
test('drift: slides link, end cleanly and do not spin', () => each((q, w) => { assert.ok(q.link > 0 && q.link < 1.3, `${w} link ${q.link}`); assert.ok(q.out > 0 && q.out < 2.2 && q.over < 4, `${w} exit ${q.out} ${q.over}`); assert.ok(q.peak < 65, `${w} peak ${q.peak}`); }));
test('drift: four links in a row', () => { const r = enter(4); for (let k = 0; k < 4; k++) { const d = k % 2 ? 0.8 : -0.8; r.go(1.8, { steer: d, gas: 1 }); assert.ok(r.slip() * Math.sign(d) > 15); } assert.equal(r.c.slide.links, 4); });
test('drift: works up and down a hill', () => { for (const g of [0.12, -0.12]) { const r = car(4, { height: (x, z) => z * g }); r.go(1, { gas: 0.5 }); r.go(0.3, { steer: 1, gas: 1, hand: 1 }); r.go(1, { steer: 0.7, gas: 1 }); assert.ok(measure(r, 3, { steer: 0.7, gas: 1 }).held > 2.9, `hill ${g}`); } });
test('drift: cars keep their character', () => { const at = (id) => sum(P.CARS.findIndex((c) => c.id === id), 'tarmac'); assert.ok(at('cheetal').hold.a > at('pahadi').hold.a + 5 && at('pahadi').hold.a > at('titli').hold.a); assert.ok(at('gajraj').link > at('garuda').link + 0.1); });
test('drift: unlike Flow, the slide survives a straight wheel and the brake', () => {
  const go = (how, then) => { const r = rig(P, 4, { how, v: 20 }); r.go(0.2, { gas: 1 }); r.go(0.3, { steer: 1, gas: 1, hand: 1 }); r.go(1.5, { steer: 0.7, gas: 1 }); return measure(r, 0.6, then); };
  const base = { flow: go('flow', { steer: 0.7, gas: 1 }), drift: go('drift', { steer: 0.7, gas: 1 }) };
  for (const then of [{ steer: 0, gas: 1 }, { steer: 0.7, brake: 1 }]) assert.ok(go('drift', then).a / base.drift.a > go('flow', then).a / base.flow.a + 0.15);
  assert.ok(base.drift.a > base.flow.a + 5);
});
test('drift: with driving help at zero there is no controller', () => { const r = car(4, { assist: 0 }); r.go(0.4, { steer: 1, gas: 1, hand: 1 }); assert.equal(r.c.slide.mode, 0); });
test('drift: sliding through real stages on a wheel and on keys', () => { for (const [s, keys] of [['munnar', false], ['spiti', false], ['delhi', true]]) { const t = trial(s, { car: 4, keys }); assert.ok(t.sec && t.resets <= 1 && t.off < 15 && t.sliding > 15, `${s} ${JSON.stringify(t)}`); } });
test('drift: a sliding run replays exactly and has not changed without new leaderboards', () => { const s = []; for (const [stage, c] of [['munnar', 4], ['khardung', 1]]) { const { run, sent } = drive(stage, { preset: 'drift', car: c, each: slider() }); const out = replay(sent); assert.equal(out.t, +run.t.toFixed(3)); assert.equal(out.points, run.drift.total); s.push([run.t, run.drift.total, run.rec]); } assert.deepEqual([RULES, createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0, 16)], [1, 'ec0f93ede098e7f7']); });
test('drift: every road has its own rising targets, and other modes keep theirs', () => { for (const st of STAGES) { const g = goalsFor(st.id, 'drift'); assert.equal(g, DRIFT_GOALS[st.id], st.id); assert.ok(g.length === 3 && g[0] < g[1] && g[1] < g[2], st.id); assert.deepEqual(goalsFor(st.id, 'rally'), DRIFT_STAMPS[st.id]); assert.deepEqual(goalsFor(st.id, 'flow'), DRIFT_STAMPS[st.id].map((n) => n * 2)); assert.equal(wonOf(st.id, 'drift', g[1]), 2); } });
test('drift: weaving down a straight cannot pile up swings without end', () => { const sum = (most) => { const d = new DriftScore(most); for (let i = 0; i < 1800; i++) d.update(1 / 60, { slip: 0.4 * (Math.floor(i / 60) % 2 ? -1 : 1), speed: 20, loose: 0, onRoad: true, s: i / 3 }); return [d.links, d.value / d.live * 1]; }; const [n, free] = sum(), [, capped] = sum(3); assert.ok(n > 20 && free > 6); assert.ok(Math.abs(capped - 1.75) < 0.01); });
test('drift: a skilled run earns more than a learner on a winding road', () => { const mid = (v) => v[v.length >> 1]; const a = mid(scores('munnar', 'ace')), b = mid(scores('munnar', 'learner')); assert.ok(a > 2 * b, `${a} ${b}`); });
