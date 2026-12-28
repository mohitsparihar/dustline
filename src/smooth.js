// Physics runs 60 times a second. Faster screens need positions in between, so drawing blends the last two physics states.
// This only affects what is drawn; it never feeds back into the car.
const NUM = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'vx', 'vz', 'vf', 'vl', 'speed', 'yawRate', 'steer'], WHEEL = ['x', 'z', 'h', 'comp', 'spin', 'slide'];
export function snapshot(car, out = { wheels: [{}, {}, {}, {}] }) {
  out.spec = car.spec; for (const k of NUM) out[k] = car[k];
  car.wheels.forEach((w, i) => { const o = out.wheels[i]; for (const k of WHEEL) o[k] = w[k]; o.rl = w.rl; o.rf = w.rf; o.front = w.front; o.grounded = w.grounded; o.surface = w.surface; });
  return out;
}
export function blend(a, b, t, out = { wheels: [{}, {}, {}, {}] }) {
  const mix = (p, q) => p + (q - p) * t; out.spec = b.spec; for (const k of NUM) out[k] = mix(a[k], b[k]);
  b.wheels.forEach((w, i) => { const p = a.wheels[i], o = out.wheels[i]; for (const k of WHEEL) o[k] = mix(p[k] ?? w[k], w[k]); o.rl = w.rl; o.rf = w.rf; o.front = w.front; o.grounded = w.grounded; o.surface = w.surface; });
  out.driftAngle = out.speed > 3 ? Math.atan2(out.vl, out.vf) : 0; return out;
}
