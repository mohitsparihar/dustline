// Things that help a newcomer read the road: when to brake, where the road went, and a car to chase before there is a best time.
// They look at the run and never touch it.
import { DS, autopilot } from './track.js';
import { Run } from './run.js';
import { lean } from './keys.js';
const G = 9.81;
// True when the car is going too fast for a bend it is about to reach.
export function tooFast(track, car, s) {
  if (!car.gripOn || car.speed < 9) return false; const st = track.stage, v = car.speed;
  for (let d = 4; d < 30 + v * 4.5; d += 5) { const i = Math.min(track.n - 1, Math.round((s + d) / DS)), mu = car.gripOn(track.mix ? track.mix[i] : track.patch[i] ? st.patch.surface : st.surface) * 0.8, k = Math.abs(track.k[i]); if (k > 1 / 220 && v * v > (mu * G) / k + 2 * mu * 0.62 * G * Math.max(0, d - v * 0.35)) return true; } return false;
}
// Which way the road is from a car that has left it, as an angle from the way it is heading: 0 ahead, positive to the left. Null while on the road.
export function wayBack(track, car) { const q = track.nearest(car.x, car.z, track.hint, 45); if (q.d < track.w + 4) return null; const at = track.pose(q.s + 8), a = Math.atan2(at.x - car.x, at.z - car.z) - car.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); }
// A clean run by the automatic driver, replayed at just the speed that reaches the finish in `target` seconds.
export function paceCar(track, car, P, near, target) {
  const run = new Run(track, car, P, near).begin(); while (run.state !== 'done' && run.tick < 30000) run.step(autopilot(track, car, 0.8, P)); if (run.state !== 'done') return null;
  const rate = run.t / target; return { t: target, g: run.rec, rate, splits: run.splits.map((s) => s / rate) };
}
// times: slowest stamp first. Says what a time earned and what is next.
export function stampNews(times, t, names) { const i = times.findIndex((q) => t > q); if (i < 0) return 'All three time stamps are yours.'; const d = (t - times[i]).toFixed(2); return i ? `${names[i - 1]} stamp earned. ${names[i]} is ${d} s away.` : `${names[0]} stamp missed by ${d} s.`; }
export { lean };
