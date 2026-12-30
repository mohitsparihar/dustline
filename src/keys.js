// Turns arrow keys into something a hand on a wheel could do. A key is only up or down, so a held key turns the wheel gradually, and
// with no arrow held the wheel settles along the road instead of snapping straight. The arrows always win.
import { wheelFor } from './drift.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), PI2 = Math.PI * 2, turn = (a) => a - PI2 * Math.round(a / PI2);
// How far the road ahead points away from where the car is heading, in radians, left positive.
// In Flow the car is meant to be sideways, so the help looks at where it is going, not where the nose points.
export function lean(track, car) { if (car.slide) return leanDrift(track, car); const flow = !!(car.how && car.how.flow), v = Math.max(3, car.speed), q = track.nearest(car.x, car.z, track.hint), at = track.pose(q.s + 4 + v * 0.45), way = car.speed > 4 ? car.yaw + Math.atan2(car.vl, car.vf) * (flow ? 1 : 0.35) : car.yaw; return { away: turn(Math.atan2(at.x - car.x, at.z - car.z) - way), speed: car.vf, spin: car.yawRate, flow, slide: car.speed > 4 ? Math.atan2(car.vl, car.vf) : 0 }; }
// Found with a stand-in for a careful person (tools/lab/keyboard.mjs): with these, holding arrows keeps the car on the road, and never
// touching them does not. mix: how much a held arrow is softened at speed. most: the little the wheel may turn by itself.
export const KEYS = { on: 3.4, back: 6, follow: 2, calm: 0.16, most: 0.15, mix: 0.8, gas: 2.8, ease: 0.6 };
// Drift mode: in a slide the help reads the direction of travel and how much turning the road ahead asks for.
function leanDrift(track, car) {
  const S = car.slide, v = Math.max(3, car.speed), q = track.nearest(car.x, car.z, track.hint), L = 5 + v * 0.5, at = track.pose(q.s + L), slide = car.speed > 4 ? Math.atan2(car.vl, car.vf) : 0, flow = !!car.how.flow, way = car.yaw + slide * (S.mode || flow ? 1 : 0.35), away = turn(Math.atan2(at.x - car.x, at.z - car.z) - way);
  return { away, speed: car.vf, spin: car.yawRate, slide, drift: true, flow, eager: S.eager, side: S.mode === 1 ? S.side : 0, need: S.mode === 1 ? ((-2 * Math.sin(away)) / L) * v * v / (S.mu * 9.81) : 0 };
}
const GLIDE = { on: 2.4, back: 2.4, swap: 4 }; // gentler hands for Flow: tapping a key should not jerk a slide
export class Keys {
  constructor(tune = KEYS) { this.t = tune; this.steer = this.gas = this.brake = 0; }
  // held: { left, right, gas, brake }. road: from lean(), or null for no help. Amounts run from 0 to 1, steering from -1 to 1.
  update(held, road, dt) {
    const T = this.t, key = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    if (road && road.drift && (!road.flow || road.side)) return this.drift(held, road, dt); // Fusion uses Flow's hands until a slide has started
    let want = key, hands = road && road.flow ? GLIDE : T, rate = key ? hands.on : hands.back;
    if (road) { const mix = T.mix * clamp(((road.speed ?? 20) - 4) / 6, 0, 1), guide = clamp(-(road.away * T.follow - road.spin * T.calm), -T.most, T.most); want = key ? clamp(key * (1 - mix * 0.65) + guide * mix, -1, 1) : guide; }
    if (key && Math.sign(this.steer) === -key) rate = hands.swap || T.back; this.steer += clamp(want - this.steer, -dt * rate, dt * rate);
    const most = road ? 1 - T.ease * clamp((Math.abs(road.slide) - (road.flow ? 0.4 : 0.12)) / 0.3, 0, 1) : 1; // lifts a little when the car slides wide
    this.gas += clamp((held.gas ? most : 0) - this.gas, -dt * 8, dt * T.gas); this.brake += clamp((held.brake ? 1 : 0) - this.brake, -dt * 10, dt * 3.6); return this;
  }
  // Drift mode. A held arrow into the slide tightens it around the line the road suggests; letting go keeps a gentler line for a moment.
  drift(held, road, dt) {
    const T = this.t, key = (held.right ? 1 : 0) - (held.left ? 1 : 0), side = road.side; let want = key, rate = key ? 3.2 : 5;
    if (side) {
      const rel = road.need * side, fit = wheelFor(rel);
      if (key === side) want = side * clamp(fit + 0.2, 0.3, 1);
      else if (!key) want = side * clamp(fit, -0.5, 0.5);
      else if (rel > -0.35) want = side * clamp(fit - 0.3, -0.5, 0.5); // a correction, not yet a swing to the other side
      rate = key === -side ? 5 : 3.5;
    } else { const mix = T.mix * clamp((road.speed - 4) / 6, 0, 1), guide = clamp(-(road.away * T.follow - road.spin * T.calm), -T.most, T.most); want = key ? clamp(key * (1 - mix * 0.45) + guide * mix, -1, 1) : guide;
      // Arrow keys are softened for grip. While the driver is plainly setting up a slide, a held arrow counts in full.
      if (key && road.eager && (road.eager === 2 || road.eager === key)) { want = key * 0.85; rate = 6; } }
    if (key && Math.sign(this.steer) === -key) rate = 6; this.steer += clamp(want - this.steer, -dt * rate, dt * rate);
    const most = side ? 1 : 1 - T.ease * clamp((Math.abs(road.slide) - 0.12) / 0.3, 0, 1);
    this.gas += clamp((held.gas ? most : 0) - this.gas, -dt * (side ? 5 : 8), dt * 5); this.brake += clamp((held.brake ? 1 : 0) - this.brake, -dt * 10, dt * 6); return this;
  }
}
