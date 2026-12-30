// Measurements for the Drift handling mode. node tools/lab/driftmode.mjs [surface]
import * as P from '../../src/physics.js'; import { rig } from './scenarios.mjs'; import { drive } from './record.mjs'; import { autopilot, DS } from '../../src/track.js'; import { Keys, lean } from '../../src/keys.js';
const D = 180 / Math.PI;
export const car = (i, o = {}) => rig(P, i, { how: 'drift', v: 20, ...o });
// Averages over `sec`: angle (deg), radius (m), speed, pitch (deg), share of time sliding.
export function measure(r, sec, inp) {
  const c = r.c; let a = 0, v = 0, p = 0, n = 0, turned = 0, dist = 0, lo = 1e9, hi = -1e9, held = 0, last = Math.atan2(c.vx, c.vz);
  r.go(sec, inp, () => { const h = Math.atan2(c.vx, c.vz); let d = h - last; d = Math.atan2(Math.sin(d), Math.cos(d)); last = h; turned += d; dist += c.speed / 60;
    const s = r.slip(); a += s; v += c.speed; p += c.pitch * D; n++; lo = Math.min(lo, s); hi = Math.max(hi, s); if (Math.abs(s) > 10) held += 1 / 60; });
  return { a: a / n, v: v / n, pitch: p / n, r: dist / Math.max(Math.abs(turned), 1e-3), lo, hi, held };
}
export function enter(i, o = {}, steer = 0.7, gas = 1) { const r = car(i, o); r.go(0.2, { gas: 1 }); r.go(0.3, { steer: Math.sign(steer), gas: 1, hand: 1 }); r.go(1.5, { steer, gas }); return r; }

export const ENTRIES = {
  Handbrake: (r) => { r.go(0.5, { gas: 1 }); r.go(0.3, { steer: 0.8, gas: 1, hand: 1 }); },
  'Brake tap': (r) => { r.go(0.5, { gas: 1 }); r.go(0.25, { steer: 0.7, brake: 1 }); r.go(0.2, { steer: 0.7, gas: 1 }); },
  'Lift-off': (r) => { r.go(1.0, { gas: 1 }); r.go(0.3, { steer: 0.7 }); r.go(0.2, { steer: 0.7, gas: 1 }); },
  Flick: (r) => { r.go(1.0, { gas: 1 }); r.go(0.45, { steer: -0.7, gas: 1 }); r.go(0.2, { steer: 0.8, gas: 1 }); },
  'Power slide': (r) => { r.go(0.8, { steer: 0.9 }); r.go(0.8, { steer: 0.9, gas: 1 }); },
};
export const ENTRY_SPEED = { Handbrake: 18, 'Brake tap': 22, 'Lift-off': 24, Flick: 22, 'Power slide': 14 };
export function entry(i, how, o = {}) { const r = car(i, { v: ENTRY_SPEED[how], ...o, ...(how === 'Power slide' ? { surface: 'gravel' } : {}) }); ENTRIES[how](r); const got = r.c.slide.mode === 1 ? r.c.slide.how : ''; return { got, a: measure(r, 1, { steer: 0.7, gas: 1 }).a }; }

export function summary(i, surface = 'tarmac') {
  const o = { surface }, hold = measure(enter(i, o), 8, { steer: 0.7, gas: 1 });
  const tight = measure(enter(i, o, 1), 1, { steer: 1, gas: 1 }), wide = measure(enter(i, o, 0.3), 1, { steer: 0.3, gas: 1 });
  const half = measure(enter(i, o, 0.7, 0.4), 1, { steer: 0.7, gas: 0.4 }), full = measure(enter(i, o), 1, { steer: 0.7, gas: 1 });
  const dive = measure(enter(i, o), 1, { steer: 0.7, brake: 1 });
  const L = enter(i, o); let link = -1; L.go(2.5, { steer: -0.8, gas: 1 }, (t) => { if (link < 0 && L.slip() < -10) link = t; });
  const E = enter(i, o); let over = 0, out = -1; E.go(3, {}, (t) => { over = Math.max(over, -E.slip()); if (out < 0 && Math.abs(E.slip()) < 4 && !E.c.slide.mode) out = t; });
  const S = car(i, { ...o, v: 26 }); let peak = 0; const pk = () => { peak = Math.max(peak, Math.abs(S.slip())); }; S.go(1.2, { steer: 1, gas: 1, hand: 1 }, pk); S.go(2, { steer: 1, gas: 1 }, pk); S.go(0.8, { steer: 1, brake: 1 }, pk);
  return { hold, tight, wide, half, full, dive, link, over, out, peak };
}
// Somebody who pulls the handbrake into every proper bend and then steers the slide, a little late, with a wheel or with arrow keys.
export function slider({ late = 6, keys = false, skill = 0.8 } = {}) {
  const K = new Keys(), seen = []; let pull = 0, rest = 0, dir = 0, steer = 0, held = {};
  return (run) => {
    const c = run.car, T = run.track, S = c.slide, q = T.nearest(c.x, c.z, T.hint), v = c.speed, at = (d) => T.k[Math.min(T.n - 1, Math.round((q.s + d) / DS))];
    let u = autopilot(T, c, skill, P); rest -= 1 / 60;
    const k = at(6 + v * 0.3);
    if (S.mode === 0 && rest <= 0 && Math.abs(k) > 1 / 60 && Math.abs(at(14 + v * 0.3)) > 1 / 70 && v > 11) { pull = 0.25; dir = -Math.sign(k); rest = 2.5; }
    if (pull > 0) { pull -= 1 / 60; u = { steer: dir * 0.8, gas: 1, brake: 0, hand: 1 }; }
    seen.push(u); const w = pull > 0 || S.mode !== 1 ? u : seen[Math.max(0, seen.length - 1 - late)];
    if (keys) { const e = w.steer - K.steer; held = S.mode === 1 && !pull ? { right: w.steer > 0.15 && (w.steer > 0.5 || e > 0.12 || (held.right && e > -0.1)), left: w.steer < -0.15 && (w.steer < -0.5 || e < -0.12 || (held.left && e < 0.1)), gas: w.gas > 0.3, brake: w.brake > 0.3 } : { right: w.steer > 0.12, left: w.steer < -0.12, gas: w.gas > 0.3, brake: w.brake > 0.3 };
      const o = K.update(held, lean(T, c), 1 / 60); return { steer: o.steer, gas: o.gas, brake: o.brake, hand: w.hand }; }
    steer += Math.max(-0.1, Math.min(0.1, w.steer - steer)); return { ...w, steer };
  };
}
export function trial(stage, { car = 4, ...o } = {}) {
  const f = slider(o); let resets = 0, off = 0, on = 0, n = 0, starts = 0, last = 0, links = 0, lastL = 0;
  const { run } = drive(stage, { preset: 'drift', car, tune: 0, each: (r) => { if (!r.counted) { r.counted = true; r.on.recover = () => { resets++; }; }
    const S = r.car.slide; n++; if (S.mode === 1) on++; if (S.count > last) starts++; last = S.count; if (S.links > lastL) links++; lastL = S.links; if (r.d > r.track.w) off++; return f(r); } });
  return { sec: run.state === 'done' ? +run.t.toFixed(1) : null, resets, off: +(off / 60).toFixed(1), sliding: Math.round((100 * on) / n), starts, links, points: run.drift.total };
}
if (process.argv[1].endsWith('driftmode.mjs') && process.argv[2] === 'stages') { for (const s of process.argv.slice(3)) for (const keys of [false, true]) console.log(s, keys ? 'keys ' : 'wheel', JSON.stringify(trial(s, { keys }))); }
else if (process.argv[1].endsWith('driftmode.mjs')) {
  const f = (x) => x.toFixed(0), s = process.argv[2] || 'tarmac';
  P.CARS.forEach((c, i) => { const q = summary(i, s); console.log(c.id.padEnd(8), `hold ${q.hold.held.toFixed(1)}s ${f(q.hold.a)}° (${f(q.hold.lo)}-${f(q.hold.hi)}) ${f(q.hold.v * 3.6)}kmh | steer ${f(q.wide.a)}/${f(q.tight.a)}° r${f(q.wide.r)}/${f(q.tight.r)} | gas ${f(q.half.a)}/${f(q.full.a)} | dive r${f(q.full.r)}>${f(q.dive.r)} ${f(q.dive.a)}° p${q.full.pitch.toFixed(1)}>${q.dive.pitch.toFixed(1)} | link ${q.link.toFixed(2)} | exit ${q.out.toFixed(2)} o${q.over.toFixed(1)} | peak ${f(q.peak)} |`, Object.keys(ENTRIES).map((k) => (entry(i, k, { surface: s }).got === k ? 'Y' : 'n')).join('')); });
}
