// Easy ways to drive on a phone: buttons or a sliding thumb for steering, with a gentle pull along the road, and gas that looks
// after itself. Everything here only shapes the inputs before they are recorded, so runs replay like any other.
import { wheelFor } from './drift.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
const PRESS = 0.05, PUSH = 0.15, SLIDE = 0.2, AGAINST = 0.6; // how much a button adds at once and after a second, and how much the thumb bends a slide's line
export const WAYS = ['tilt', 'wheel', 'thumb', 'arrows'];
export const wayOf = (save) => (WAYS.includes(save.steerBy) ? save.steerBy : save.tilt ? 'tilt' : 'wheel');

export class Easy {
  constructor() { this.reset(); }
  reset() { this.steer = 0; this.gas = 0; this.brake = 0; this.soft = 0; this.since = 0; this.last = 0; }
  // x: what the thumb asks for, -1 to 1. road: from lean() in keys.js. help: 0 to 1. firm: buttons are all or nothing, so they build up slower.
  // bend: which way the road turns next, right positive, so the drift button alone is enough to start a slide.
  turn(x, road, help, dt, { firm = false, hand = false, bend = 0 } = {}) {
    let want = x, rate = firm ? 3.6 : 9; const a = Math.abs(x);
    if (road) {
      const pull = clamp(-(road.away * 2.2 - road.spin * 0.16), -1, 1);
      if (hand) want = a > 0.15 ? Math.sign(x) * Math.max(a, 0.7) : bend * 0.75;
      else if (road.side) { // in a slide the thumb tightens or opens the line the road asks for; a firm push the other way swings across
        const s = x * road.side, fit = wheelFor(road.need * road.side), follow = Math.min(1, help * 1.6);
        want = s < -0.6 && road.need * road.side < -0.3 ? x : road.side * clamp(fit * follow + (1 - follow) * 0.3 + s * mix(0.7, SLIDE, follow), -0.6, 1);
        rate = 5;
      } else { const fast = clamp((road.speed - 4) / 8, 0, 1);
        // A button cannot be pressed a little, so it leans on the road's own line and adds more the longer it is held.
        if (firm) { this.since = a && Math.sign(x) === this.last ? this.since + dt : 0; this.last = Math.sign(x); let line = clamp(pull * help * 2.4, -0.8, 0.8); if (line * x < 0) line *= AGAINST; // pressing against the road is the driver's own choice
          const add = mix(0.75, PRESS + PUSH * Math.min(1, this.since), help) ; want = a ? mix(x, clamp(line + x * add, -1, 1), fast) : clamp(pull, -0.4 * help, 0.4 * help); }
        else { const most = 0.4 * help; want = clamp(x * (1 - 0.3 * help * fast) + clamp(pull, -most, most) * (1 - 0.4 * a), -1, 1); } }
      if (x && Math.sign(this.steer) === -Math.sign(x)) rate = Math.max(rate, 6);
    }
    this.steer += clamp(want - this.steer, -dt * rate, dt * rate); return this.steer;
  }
  // Gas that slows for bends. pace: how close to the tyres' limit it dares to go.
  pedals(track, car, dt, { pace = 0.6, brake = 0, hand = 0, road = null } = {}) {
    const q = track.nearest(car.x, car.z, track.hint), v = car.speed, st = track.stage, S = car.slide, held = S && S.mode === 1; let lim = 60;
    for (let d = 0; d < 170; d += 4) { const i = Math.min(track.n - 1, Math.round((q.s + d) / 2)), sur = track.mix ? track.mix[i] : track.patch[i] ? st.patch.surface : st.surface, mu = (car.gripOn ? car.gripOn(sur) : 0.8) * 0.92 * pace; lim = Math.min(lim, Math.sqrt((mu * 9.81) / Math.max(Math.abs(track.k[i]), 1e-4) + 1.2 * mu * 9.81 * Math.max(0, d - v * 0.25))); }
    let gas = v < lim ? 1 : 0, stop = !held && v > lim + 1 ? clamp((v - lim) * 0.25, 0.2, 0.9) : 0;
    if (held) {
      const need = road ? road.need * S.side : 0.6, straight = Math.abs(track.k[Math.min(track.n - 1, Math.round((q.s + 8) / 2))]) < 0.01;
      gas = v < lim * 1.15 ? 1 : 0.5; if (need > 1.1 && v > 9) { stop = 0.8; gas = 0; } else if (straight && Math.abs(need) < 0.5) gas = 0; // the bend is over: let the slide end
    }
    if (!held && v > 6 && Math.abs(Math.atan2(car.vl, car.vf)) > (S || (car.how && car.how.flow) ? 0.35 : 0.14)) { gas *= 0.6; stop = 0; } // sliding by accident: ease off, as anybody would
    if (brake > 0.05) { gas = 0; stop = brake; } if (hand) stop = 0;
    if (!gas || stop) this.soft = 0.7; else this.soft -= dt; // back on the gas softly after slowing, or the car would read it as a drift being started
    if (!held && !hand && this.soft > 0) gas = Math.min(gas, 0.7);
    this.gas += clamp(gas - this.gas, -dt * 8, dt * 4); this.brake += clamp(stop - this.brake, -dt * 9, dt * 6); return this;
  }
}
// The next proper bend within reach: 1 right, -1 left, 0 none.
export function bendAhead(track, car) { if (track.city) return 0; const q = track.nearest(car.x, car.z, track.hint); let sum = 0; for (let d = 4; d < 12 + car.speed * 0.9; d += 4) sum += track.k[Math.min(track.n - 1, Math.round((q.s + d) / 2))]; return Math.abs(sum) > 0.03 ? -Math.sign(sum) : 0; }
