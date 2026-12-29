// A stand-in for somebody who likes to slide: tilts or turns the wheel smoothly, reacts late, stays on the gas in bends.
// node tools/lab/drifter.mjs <preset> [keys|smooth] [stage ...]
import { person } from './keyboard.mjs'; import { drive } from './record.mjs'; import { lean } from '../../src/keys.js'; import { DS } from '../../src/track.js'; import { STAGES } from '../../src/stages.js';
export function smooth({ late = 12, care = 0.85, bold = 3 } = {}) {
  const seen = []; let steer = 0, gas = 0, brake = 0; return (run) => {
    const c = run.car, T = run.track, v = Math.max(3, c.speed), L = lean(T, c); let lim = 60; const q = T.nearest(c.x, c.z, T.hint);
    for (let d = 0; d < 170; d += 4) { const i = Math.min(T.n - 1, Math.round((q.s + d) / DS)), sur = T.mix ? T.mix[i] : T.patch[i] ? T.stage.patch.surface : T.stage.surface, mu = c.gripOn(sur) * 0.92 * care; lim = Math.min(lim, Math.sqrt((mu * 9.81) / Math.max(Math.abs(T.k[i]), 1e-4) + mu * 0.9 * 9.81 * d)); }
    // Judges the bend by where the car is going, as people do, not by where the nose points.
    const at = T.pose(q.s + 4 + v * 0.5), way = c.speed > 4 ? c.yaw + Math.atan2(c.vl, c.vf) : c.yaw; let e = Math.atan2(at.x - c.x, at.z - c.z) - way; e = Math.atan2(Math.sin(e), Math.cos(e)); seen.push([e, lim - v]); const [a, room] = seen[Math.max(0, seen.length - 1 - late)], to = (x, w, r) => x + Math.max(-r / 60, Math.min(r / 60, w - x));
    steer = to(steer, Math.max(-1, Math.min(1, -a * bold)), 5); gas = to(gas, room > 0 ? Math.min(1, 0.35 + room * 0.3) : room > -2 ? 0.3 : 0, 5); brake = to(brake, room < -2 ? Math.min(1, -room * 0.2) : 0, 5); return { steer, gas, brake, hand: 0 };
  };
}
export function trial(preset, stage, { car = 4, hands = 'smooth', ...o } = {}) {
  let resets = 0, off = 0, sliding = 0, on = 0, side = 0, links = 0, gap = 9, last = 0, jolt = 0, n = 0; const slides = [], f = hands === 'keys' ? person('new', { care: 0.85, eyes: 0.6, ...o }) : smooth(o);
  const { run } = drive(stage, { preset, car, tune: 0, each: (r) => {
    if (!r.counted) { r.counted = true; const was = r.on.recover; r.on.recover = (p) => { resets++; was(p); }; } if (r.d > r.track.w) off++;
    const a = r.car.driftAngle * 57.3, big = Math.abs(a) > 8 && r.car.speed > 7; n++; jolt += Math.min(9, Math.abs(r.car.yawRate - last) * 60) ** 2; last = r.car.yawRate;
    if (big) { sliding++; if (gap < 0.6 && side && Math.sign(a) !== side) links++; side = Math.sign(a); on++; gap = 0; } else { if (on) slides.push(on / 60); on = 0; gap += 1 / 60; } return f(r); } });
  return { sec: run.state === 'done' ? +run.t.toFixed(1) : null, resets, off: +(off / 60).toFixed(1), sliding: Math.round((100 * sliding) / n), long: +(slides.filter((x) => x > 0.2).reduce((x, y) => x + y, 0) / Math.max(1, slides.filter((x) => x > 0.2).length)).toFixed(2), links, jolt: +Math.sqrt(jolt / n).toFixed(2), points: run.drift.total };
}
if (process.argv[1].endsWith('drifter.mjs')) { const [, , pre, hands, ...st] = process.argv; for (const s of st.length ? st : STAGES.map((q) => q.id)) for (const car of [0, 4, 5]) console.log(JSON.stringify({ pre, hands, s, car, ...trial(pre, s, { car, hands }) })); }
