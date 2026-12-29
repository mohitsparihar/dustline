// Turns arrow keys into something a hand on a wheel could do. A key is only up or down, so a held key turns the wheel gradually, and
// with no arrow held the wheel settles along the road instead of snapping straight. The arrows always win.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), PI2 = Math.PI * 2, turn = (a) => a - PI2 * Math.round(a / PI2);
// How far the road ahead points away from where the car is heading, in radians, left positive.
export function lean(track, car) { const v = Math.max(3, car.speed), q = track.nearest(car.x, car.z, track.hint), at = track.pose(q.s + 4 + v * 0.45), way = car.speed > 4 ? car.yaw + Math.atan2(car.vl, car.vf) * 0.35 : car.yaw; return { away: turn(Math.atan2(at.x - car.x, at.z - car.z) - way), speed: car.vf, spin: car.yawRate, slide: car.speed > 4 ? Math.atan2(car.vl, car.vf) : 0 }; }
// Found with a stand-in for a careful person (tools/lab/keyboard.mjs): with these, holding arrows keeps the car on the road, and never
// touching them does not. mix: how much a held arrow is softened at speed. most: the little the wheel may turn by itself.
export const KEYS = { on: 5.6, back: 7.4, follow: 2, calm: 0.16, most: 0.12, mix: 0.78, gas: 2.8, ease: 0.6, light: 0.46, hold: 0.32 };
export class Keys {
  constructor(tune = KEYS) { this.t = tune; this.steer = this.gas = this.brake = this.heldFor = 0; }
  // held: { left, right, gas, brake }. road: from lean(), or null for no help. Amounts run from 0 to 1, steering from -1 to 1.
  update(held, road, dt) {
    const T = this.t, key = (held.right ? 1 : 0) - (held.left ? 1 : 0); this.heldFor = key ? this.heldFor + dt : 0;
    const reach = key ? T.light + (1 - T.light) * clamp(this.heldFor / T.hold, 0, 1) : 1; let want = key * reach, rate = key ? T.on : T.back;
    if (road) { const mix = T.mix * clamp(((road.speed ?? 20) - 4) / 6, 0, 1), guide = clamp(-(road.away * T.follow - road.spin * T.calm), -T.most, T.most); want = key ? clamp(key * reach * (1 - mix * 0.55) + guide * mix, -1, 1) : guide; }
    if (key && Math.sign(this.steer) === -key) rate = T.back; this.steer += clamp(want - this.steer, -dt * rate, dt * rate);
    const most = road ? 1 - T.ease * clamp((Math.abs(road.slide) - 0.12) / 0.3, 0, 1) : 1; // lifts a little when the car slides wide
    this.gas += clamp((held.gas ? most : 0) - this.gas, -dt * 8, dt * T.gas); this.brake += clamp((held.brake ? 1 : 0) - this.brake, -dt * 10, dt * 3.6); return this;
  }
}
