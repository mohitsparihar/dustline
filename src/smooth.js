// Physics runs 60 times a second. Faster screens need positions in between, so drawing blends the last two physics states.
// This only affects what is drawn; it never feeds back into the car.
const NUM = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'vx', 'vy', 'vz', 'vf', 'vl', 'speed', 'yawRate', 'steer', 'throttle', 'gear', 'air', 'acc_f', 'acc_l', 'acc_u', 'acc_along', 'sliding', 'rough', 'hit_v', 'hit_side', 'hit_fore'], WHEEL = ['x', 'z', 'h', 'comp', 'spin', 'slide', 'load', 'w'];
export function snapshot(car, out = { wheels: [{}, {}, {}, {}] }) {
  out.spec = car.spec; out.plus = !!car.plus; for (const k of NUM) out[k] = car[k];
  if (car.slide) out.slide = { mode: car.slide.mode, on: car.slide.on, dive: car.slide.dive }; else out.slide = null;
  car.wheels.forEach((w, i) => { const o = out.wheels[i]; for (const k of WHEEL) o[k] = w[k]; o.rl = w.rl; o.rf = w.rf; o.front = w.front; o.grounded = w.grounded; o.surface = w.surface; });
  return out;
}
export function blend(a, b, t, out = { wheels: [{}, {}, {}, {}] }) {
  const mix = (p, q) => (p ?? q) + ((q ?? 0) - (p ?? q)) * t; out.spec = b.spec; out.plus = b.plus; for (const k of NUM) out[k] = mix(a[k], b[k]);
  out.slide = b.slide ? { mode: b.slide.mode, on: mix(a.slide && a.slide.on, b.slide.on), dive: mix(a.slide && a.slide.dive, b.slide.dive) } : null;
  b.wheels.forEach((w, i) => { const p = a.wheels[i], o = out.wheels[i]; for (const k of WHEEL) o[k] = mix(p[k] ?? w[k], w[k]); o.rl = w.rl; o.rf = w.rf; o.front = w.front; o.grounded = w.grounded; o.surface = w.surface; });
  out.driftAngle = out.speed > 3 ? Math.atan2(out.vl, out.vf) : 0; return out;
}

// Drawing is what heats a laptop or phone, so nothing is drawn that adds little. Quality: 0 Fast, 1 Balanced, 2 Sharp.
// How fine the picture is: canvas pixels for each screen pixel. Big windows get a lighter picture, but never a blurry one.
const FINE = [1, 1.6, 2.2], MOST = [1.4e6, 2.2e6, Infinity], LEAST = 0.85;
export function fineness(quality, width, height, dpr = 1) { const want = Math.min(dpr, FINE[quality]), room = Math.sqrt(MOST[quality] / Math.max(1, width * height)); return Math.min(want, Math.max(room, Math.min(want, LEAST))); }
// Fast screens refresh 120 times a second or more, twice as often as the car moves. Draw every second refresh there, every
// third at 180, and so on, always at even steps and never below about 57 a second. Sharp draws them all.
export class Beat {
  constructor() { this.gaps = []; this.last = null; this.every = 1; this.turn = 0; }
  // ms: the time of this refresh. True when it should be drawn.
  due(ms, quality) {
    const gap = this.last === null ? 0 : ms - this.last; this.last = ms;
    if (gap > 2 && gap < 60 && this.gaps.push(gap) >= 31) { const half = this.gaps.sort((a, b) => a - b)[15], near = this.gaps.filter((g) => g < half * 1.6), mid = near.reduce((a, b) => a + b, 0) / near.length; this.gaps = []; this.every = Math.max(1, Math.floor(1000 / mid / 57)); }
    if (quality === 2) { this.turn = 0; return true; } if (++this.turn < this.every) return false; this.turn = 0; return true;
  }
}
