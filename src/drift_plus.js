// Drift controller for the enhanced car. Entry rules stay the same; a held slide answers to weight transfer,
// carries momentum through a link, and lets a little more of the tyres show.
import { Exact as Math } from './exact.js';
import { noise } from './noise.js';
import { Slide, lineFor, HOLD, COAST } from './drift.js';
const G = 9.81, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = (dt, r) => Math.min(1, dt * r);
const NONE = [0, 0, 0, 0];

export class SlidePlus extends Slide {
  constructor(car) {
    super(car);
    this.zeta = clamp(0.55 + 0.35 * (car.spec.damp || 0.6), 0.65, 0.82);
    this.aimV = 0; this.breathe = 0;
  }
  reset() { super.reset(); this.aimV = 0; this.breathe = 0; }
  start(how, side, slip, pull) { super.start(how, side, slip, pull); this.aimV = 0; }

  step(inp, FF, FL, MZ, mu, loose, contacts, N, sf, sl, most, dt) {
    const c = this.car, C = c.spec, T = this.t, m = C.mass, v = c.speed;
    if (!this.mu) { this.mu = mu; this.loose = loose; }
    this.mu += (mu - this.mu) * ease(dt, 6); this.loose += (loose - this.loose) * ease(dt, 5);
    const slip = v > 3 ? Math.atan2(c.vl, c.vf) : 0, A = Math.abs(slip), lim = this.mu * G;
    const pull = v > 1 ? (-FF * c.vl + FL * c.vf) / v : 0, along = v > 1 ? (FF * c.vf + FL * c.vl) / v : 0;
    const rs = this.watch(inp, dt);
    this.gasS += (inp.gas - this.gasS) * ease(dt, 8); this.wheel += (inp.steer - this.wheel) * ease(dt, 14);
    if (most <= 0) { if (this.mode) { this.mode = 0; this.on = 0; } return NONE; }
    if (this.mode === 1) this.keep(inp, contacts, dt);
    else {
      if (this.mode === 2) { this.out += dt; if ((A < 0.06 && this.out > 0.2) || this.out > 1.3 || v < 4) this.mode = 0; }
      this.enter(inp, rs, slip, -pull / (m * lim), contacts, dt);
    }
    const want = this.mode ? 1 : 0; this.on += clamp(want - this.on, -dt * 3, dt * 7);
    this.dive += clamp((this.mode === 1 ? inp.brake : 0) - this.dive, -dt * 4, dt * 5);
    if (this.on <= 0 || v < 4 || contacts < 2 || A > 1.5) { this.aimV = 0; return NONE; }

    const q = T.quick, nose = c.transfer || 0, kick = c.shift_kick || 0, leanS = c.sway || 0;
    const top = Math.min(c.how.angle * T.deep * (1 + 0.18 * this.loose), 0.95), gas = this.gasS, br = inp.brake, hand = inp.hand;
    let aim = 0, line = 0, acc = 0, k = 3.4 * q, fast = 1.8 * q, gain = 10;
    if (this.mode === 1) {
      const s = this.wheel * this.side, inn = clamp(s, 0, 1), outw = clamp(-s * 2.2, 0, 1);
      const sf1 = s >= 0 ? mix(0.62, 1, inn) : mix(0.62, 0.38, outw), gf = 1 - 0.4 * T.kick * (1 - gas);
      let mag = top * sf1 * gf;
      mag = mix(mag, Math.max(mag, top * Math.max(sf1, 0.72) * 1.1), br) + 0.12 * hand;
      mag *= 1 - 0.45 * clamp((this.idle - HOLD * 0.5) / (HOLD * 0.5), 0, 1);
      mag *= 1 - 0.3 * clamp(this.coast / COAST, 0, 1);
      mag *= 1 + (noise(c.x * 0.09, c.z * 0.09) - 0.5) * (0.1 + 0.14 * this.loose) * (1.3 - T.sway * 0.5);
      const entry = clamp(1 - this.time / 1.2, 0, 1);
      mag *= 1 + (0.04 + 0.05 * entry) * Math.max(kick, 0) + 0.03 * clamp(nose, -1, 1) + (c.how.guard ? 0.05 : 0.025);
      this.breathe += (noise(this.time * 1.7, this.count * 3.1) - 0.5 - this.breathe) * ease(dt, 6);
      mag *= 1 + this.breathe * (0.06 + 0.08 * this.loose);
      aim = this.side * Math.min(mag, 1.0) * clamp((v - 5) / 5, 0, 1);
      let lf = lineFor(s) * (s > 0 ? c.how.tight || 1 : 1) - 0.08 * (gas - 0.5) * T.kick + 0.01 * T.kick;
      lf *= 1 + 0.06 * clamp(nose, 0, 1) * (1 - br);
      lf = mix(lf, Math.max(lf, 0.55) + 0.5, br) + 0.05 * hand;
      line = this.side * lf; if (this.swing > 0) line *= clamp((slip * this.side) / 0.3 + 0.35, 0, 1);
      const lean = c.edge * (c.how.guard || 0); if (lean) line = clamp(line + lean, -1.35, 1.35);
      const cruise = T.cruise * clamp(Math.sqrt(this.mu / 1.3), 0.65, 1.05) * mix(1.15, 0.85, inn) * mix(0.7, 1, gas) * (c.how.cruise || 1);
      const scrub = clamp((inn - (c.how.scrub || 0.75)) / 0.25, 0, 1) * clamp((v - 11) / 8, 0, 1);
      const drive = clamp((cruise - v) * 0.45 + 0.4, -3.5, T.push) - 1.5 * clamp(A - 0.45, 0, 0.5) - 2 * scrub - 2.5 * Math.abs(lean);
      acc = mix(mix(-2.6, drive, Math.min(1, gas * 1.3)), -5.5 * clamp(this.mu / 1.2, 0.5, 1.1), br) - 2.5 * hand;
      const thrown = 1 + 0.15 * Math.max(kick, 0) * entry;
      k = 4.6 * q * (this.time < 0.5 ? 1.25 : 1) * thrown; fast = 2.7 * q * (this.time < 0.5 ? 1.15 : 1) * thrown;
      const err = clamp(Math.abs(aim - slip) / 0.3, 0, 1);
      gain = 13 * T.sway * (0.92 + 0.18 * err);
    } else {
      line = this.wheel * 0.9;
      k = 3.4 * q * (0.85 + 0.3 * clamp(A / 0.4, 0, 1));
      acc = mix(mix(-1.2, clamp(along / m, 0, 4), gas), -7 * this.mu, br);
    }
    if (this.mode === 1) {
      const om = 9.5 * q;
      this.aimV += ((aim - this.aim) * om * om - this.aimV * 2 * this.zeta * om) * dt;
      this.aim += this.aimV * dt;
    } else {
      this.aimV = 0;
      this.aim += (aim - this.aim) * ease(dt, 5 * q);
    }
    const set = this.mode === 1 ? clamp(0.5 + leanS * this.side * 1.5, 0, 1) : 1;
    this.line += (line - this.line) * ease(dt, br > 0.2 ? 6 : 5 + 0.6 * set);
    const ground = clamp((N / (m * G)) * 1.1, 0, 1) * Math.min(1, (contacts + 0.5) / 4), w = this.on * most * ground;
    const turn = v * (1.35 + 0.5 * br), lat = clamp(this.line * lim, -turn, turn);
    const hill = (N * (sf * c.vf + sl * c.vl)) / v / m, hillL = (N * (-sf * c.vl + sl * c.vf)) / v / m;
    const share = this.mode === 1 ? 0.95 : 0.75;
    const dL = ((-lat + hillL * 0.6) * m - pull) * share * w, dA = ((acc + hill * 0.6) * m - along) * share * w;
    const path = (pull + dL - hillL * m) / (m * Math.max(v, 4));
    const rate = clamp(path - clamp((this.aim - slip) * k, -fast, fast), -3.4, 3.4);
    const twist = (clamp((rate - c.yawRate) * gain, -16, 16) - (MZ / c.Iy) * (this.mode === 1 ? 0.7 : 0.9)) * w;
    const ef = (dA * c.vf - dL * c.vl) / v, el = (dA * c.vl + dL * c.vf) / v;
    const dip = -this.dive * 0.03 * c.k * C.wheelbase * C.wheelbase * w;
    return [ef, el, twist * c.Iy, dip];
  }
}
