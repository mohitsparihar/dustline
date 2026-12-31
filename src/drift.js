import { Exact as Math } from './exact.js';
import { noise } from './noise.js';
// Drift handling. The car grips like normal until the driver starts a slide on purpose: handbrake, a tap of the brake, a lift,
// a flick or a stab of power. Once sliding, gas keeps the slide going, the wheel and gas shape its angle and line, the brake
// tucks the nose toward the inside, and steering the other way swings into the next bend.
// Angles here follow the wheel: positive is a slide to the right, which is also the sign of atan2(vl, vf).
const G = 9.81, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = (dt, r) => Math.min(1, dt * r);
const NONE = [0, 0, 0, 0];
// Share of grip asked for by the wheel in a slide: s is 1 fully into the bend, negative against it.
export const lineFor = (s) => (s >= 0 ? 0.15 + (1.86 * s) / (1 + s * s) : Math.max(-0.3, 0.15 + 0.9 * s));
export const wheelFor = (l) => { if (l < 0.15) return clamp((l - 0.15) / 0.9, -0.5, 0); const y = clamp((l - 0.15) / 0.93, 0, 0.999); return (1 - Math.sqrt(1 - y * y)) / Math.max(y, 1e-6); };
export const HOLD = 1.0, COAST = 0.6, LINK = 0.25; // seconds: with the wheel straight, off the gas, and steering away before a link

// Fusion's road sense: where a slide is heading, as -1 to 1. 0 while it stays on the road; above 0 it is about to leave on the left
// and has to turn right. It follows the car's present curve a moment ahead, so a slide that already fits is left alone.
export function edge(track, c, ahead = 0.75) {
  const v = c.speed; if (v < 6) return 0; const way = c.yaw + Math.atan2(c.vl, c.vf) + clamp(c.yawRate, -1.5, 1.5) * ahead * 0.5, L = v * ahead, q = track.nearest(c.x + Math.sin(way) * L, c.z + Math.cos(way) * L, track.hint, 36), over = Math.abs(q.left) - (track.w - 1.6);
  return over > 0 ? Math.sign(q.left) * Math.min(1, over / 3) : 0;
}

// What each car brings to a slide, read from its own numbers so cars from the database get a character too.
export function temper(spec, bhp) {
  const rear = spec.drive[1], punch = clamp((bhp / spec.mass - 0.09) / 0.2, 0, 1), heft = clamp((spec.mass - 1000) / 1000, -0.4, 1);
  return {
    deep: 0.62 + 0.36 * rear + 0.2 * punch - 0.12 * heft, // how far the tail hangs out
    quick: clamp(0.55 + spec.hands / 11 - 0.25 * (spec.inertia - 1) - 0.12 * heft, 0.7, 1.25), // how fast it rotates
    kick: 0.75 + 0.5 * rear * (0.5 + 0.5 * punch), // how much the gas widens the angle
    sway: 0.55 + 0.35 * (1 - clamp(spec.damp, 0.3, 0.8)), // how softly the angle settles: lower swings past and back
    push: 1.6 + 2.2 * punch, // m/s2 gained in a slide
    cruise: 17 + 7 * punch,
    power: rear >= 0.5 ? 8 + 3 * punch : 0, // fastest speed for a power slide; mostly a loose-ground move
  };
}

export class Slide {
  constructor(car) { this.car = car; this.t = temper(car.spec, car.bhp); this.reset(); }
  reset() {
    Object.assign(this, { mode: 0, side: 0, how: '', time: 0, on: 0, aim: 0, line: 0, dive: 0, swing: 0, links: 0, count: 0,
      idle: 0, coast: 0, away: 0, out: 0, cool: 0, held: 0, off: 9, on2: false, lift: false, liftSide: 0, liftT: 0, stabT: 0, stab: 0,
      brk: 0, brkTop: 0, brkSide: 0, tapT: 0, tapSide: 0, since: 9, wSide: 0, wHeld: 0, flick: 0, flickT: 0, calm: 0, fresh: false, mu: 0, loose: 0, gasS: 0, wheel: 0, commit: 0 });
  }
  // Which way a slide could start right now: a side, 2 for either, 0 for none. Only the keyboard help reads this.
  get eager() {
    if (this.mode || this.cool > 0) return 0; const v = this.car.speed;
    if (this.tapT > 0) return this.tapSide;
    if (this.brk > 0 && this.brk < 0.4 && v > 11) return 2;
    if (this.liftT > 0) return this.liftSide;
    if (this.lift && this.off < 0.6 && v > 15) return this.liftSide || 2;
    if (this.flickT > 0 && this.flick && v > 14) return -this.flick;
        return 0;
  }
  // A few words for the screen.
  get label() { if (this.mode !== 1) return ''; return this.dive > 0.3 ? 'Diving in' : this.swing > 0 ? 'Linked' : this.time < 1.4 ? this.how : 'Holding'; }
  // A hard knock ends the slide.
  knock(v) { if (v > 3 && this.mode) { this.mode = 0; this.on = 0; this.cool = 0.8; this.dive = 0; this.forget(); } }
  forget() { this.lift = false; this.liftT = this.stabT = this.tapT = this.flickT = this.flick = this.stab = this.commit = 0; }
  start(how, side, slip, pull) {
    this.forget(); Object.assign(this, { mode: 1, side, how, time: 0, idle: 0, coast: 0, away: 0, swing: 0, links: 0, aim: slip, line: clamp(pull, -1, 1), brk: 0 }); this.count++;
  }
  // Flair hands the slide straight on to its own slow way back.
  end() { this.mode = this.car.how.settle ? 0 : 2; this.out = 0; this.cool = 0.6; this.held = 0; this.forget(); }

  // Watches the pedals and wheel for a deliberate way into a slide.
  watch(inp, dt) {
    const c = this.car, v = c.speed, st = inp.steer, a = Math.abs(st), g = inp.gas, b = inp.brake, rs = a > 0.4 ? Math.sign(st) : 0;
    this.cool -= dt; this.liftT -= dt; this.stabT -= dt; this.tapT -= dt; this.flickT -= dt;
    this.since = b > 0.25 ? 0 : this.since + dt;
    // Pedal, with a gap between on and off so a wavering thumb does not count.
    if (!this.on2 && g > 0.55) {
      this.on2 = true;
      if (this.lift && this.off > 0.2 && this.off < 0.6) this.liftT = 0.35;
      else if (this.off > 0.6 && this.since > 2 && a > 0.5) this.stabT = 0.9; // the wheel was already turned
      this.lift = false; this.off = 0;
    } else if (this.on2 && g < 0.25) { this.on2 = false; this.lift = this.held > 0.8; this.liftSide = rs; this.held = 0; this.off = 0; }
    if (this.on2) this.held += dt; else { this.off += dt; if (this.lift && !this.liftSide && a > 0.5 && this.off < 0.3) this.liftSide = rs; }
    if (b > 0.25) this.lift = false;
    if (b > 0.3) { if (!this.brk) { this.brkSide = 0; this.brkTop = 0; } this.brk += dt; this.brkTop = Math.max(this.brkTop, b); if (a > 0.55) this.brkSide = rs; }
    else if (this.brk && b < 0.15) { if (this.brk > 0.1 && this.brk < 0.4 && this.brkSide && this.brkTop > 0.6) { this.tapT = 0.45; this.tapSide = this.brkSide; } this.brk = 0; }
    // A flick is one deliberate jab out of straight running, then a hard turn the other way. Sawing at the wheel is not.
    if (a < 0.25) this.calm += dt;
    if (rs && rs === this.wSide) { if (a > 0.45) this.wHeld += dt; if (this.fresh && this.wHeld > 0.3 && this.wHeld < 0.8) { this.flick = rs; this.flickT = 0.45; } else if (this.wHeld >= 0.8) this.flick = 0; }
    else if (rs) { this.fresh = this.calm > 0.8; this.wSide = rs; this.wHeld = 0; this.calm = 0; }
    else if (a < 0.25 && this.calm > 0.3) { this.wSide = 0; this.wHeld = 0; }
    return rs;
  }

  enter(inp, rs, slip, pull, contacts, dt) {
    const c = this.car, v = c.speed, a = Math.abs(inp.steer), g = inp.gas, T = this.t;
    // Fusion grips hard enough to lift the inside wheels, so two on the ground will do there.
    if (contacts < (c.how.flow ? 2 : 3) || c.vf < 7) { this.commit = 0; return; }
    if (inp.hand > 0.5 && a > 0.2) return this.start('Handbrake', Math.sign(inp.steer), slip, pull);
    if (this.cool > 0 || !rs) { this.commit = Math.max(0, this.commit - dt); return; }
    let how = '';
    if (g > 0.75 && a > 0.55 && v > 11 && ((this.tapT > 0 && this.tapSide === rs) || (this.brk > 0.08 && this.brk < 0.45 && this.brkTop > 0.5))) how = 'Brake tap';
    else if (g > 0.75 && a > 0.7 && this.flickT > 0 && this.flick === -rs && v > 14) how = 'Flick';
    else if (g > 0.8 && a > 0.65 && this.liftT > 0 && this.liftSide === rs && v > 15) how = 'Lift-off';
    else if (T.power && g > 0.9 && a > 0.5 && this.stabT > 0 && this.loose > 0.4 && v < T.power + 16 * this.loose && v > 8) { this.stab += dt; if (this.stab > 0.5) how = 'Power slide'; }
    if (how) { this.commit += dt; if (this.commit > 0.1) this.start(how, rs, slip, pull); } else this.commit = Math.max(0, this.commit - dt * 0.5);
  }

  keep(inp, contacts, dt) {
    const c = this.car, s = inp.steer * this.side, g = inp.gas, braking = inp.brake > 0.25, pulling = inp.hand > 0.5;
    this.time += dt; this.swing = Math.max(0, this.swing - dt);
    if (g < 0.15 && !braking && !pulling) this.coast += dt * (s < -0.35 ? 1.8 : 1); else this.coast = Math.max(0, this.coast - dt * 2);
    if (s > 0.15 || braking || pulling) this.idle = 0; else this.idle += dt;
    if (s < -0.55) this.away += dt; else this.away = Math.max(0, this.away - dt * 2);
    if (this.away > LINK && (g > 0.4 || pulling) && contacts >= 2 && this.swing <= 0.3) { this.side = -this.side; this.away = this.idle = this.coast = 0; this.swing = 0.9; this.links++; return; }
    if ((braking && this.away > LINK * 1.5) || this.coast > COAST || this.idle > HOLD || c.speed < 5.5) this.end();
  }

  // FF, FL, MZ: what the tyres do. sf, sl: slope under the car. most: 0 to 1 from the help slider.
  // Returns extra force forward and left, extra turning force, and extra pitch moment.
  step(inp, FF, FL, MZ, mu, loose, contacts, N, sf, sl, most, dt) {
    const c = this.car, C = c.spec, T = this.t, m = C.mass, v = c.speed;
    if (!this.mu) { this.mu = mu; this.loose = loose; }
    this.mu += (mu - this.mu) * ease(dt, 6); this.loose += (loose - this.loose) * ease(dt, 5);
    const slip = v > 3 ? Math.atan2(c.vl, c.vf) : 0, A = Math.abs(slip), lim = this.mu * G;
    const pull = v > 1 ? (-FF * c.vl + FL * c.vf) / v : 0, along = v > 1 ? (FF * c.vf + FL * c.vl) / v : 0; // pull: to the left of travel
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
    if (this.on <= 0 || v < 4 || contacts < 2 || A > 1.5) return NONE;

    const q = T.quick, top = Math.min(c.how.angle * T.deep * (1 + 0.18 * this.loose), 0.95), gas = this.gasS, br = inp.brake, hand = inp.hand;
    let aim = 0, line = 0, acc = 0, k = 3.4 * q, fast = 1.8 * q, gain = 10;
    if (this.mode === 1) {
      const s = this.wheel * this.side, inn = clamp(s, 0, 1), outw = clamp(-s * 2.2, 0, 1);
      const sf1 = s >= 0 ? mix(0.62, 1, inn) : mix(0.62, 0.38, outw), gf = 1 - 0.4 * T.kick * (1 - gas);
      let mag = top * sf1 * gf;
      mag = mix(mag, Math.max(mag, top * Math.max(sf1, 0.72) * 1.1), br) + 0.12 * hand;
      mag *= 1 - 0.45 * clamp((this.idle - HOLD * 0.5) / (HOLD * 0.5), 0, 1);
      mag *= 1 - 0.3 * clamp(this.coast / COAST, 0, 1);
      // The tail breathes a little with the ground passing under it, more on loose surfaces.
      mag *= 1 + (noise(c.x * 0.09, c.z * 0.09) - 0.5) * (0.1 + 0.14 * this.loose) * (1.3 - T.sway * 0.5);
      aim = this.side * Math.min(mag, 1.0) * clamp((v - 5) / 5, 0, 1);
      // The line follows the wheel over a wide range, so narrow roads can be threaded.
      let lf = lineFor(s) * (s > 0 ? c.how.tight || 1 : 1) - 0.06 * (gas - 0.5) * T.kick;
      lf = mix(lf, Math.max(lf, 0.55) + 0.5, br) + 0.05 * hand;
      line = this.side * lf; if (this.swing > 0) line *= clamp((slip * this.side) / 0.3 + 0.35, 0, 1);
      const lean = c.edge * (c.how.guard || 0); if (lean) line = clamp(line + lean, -1.35, 1.35);
      const cruise = T.cruise * clamp(Math.sqrt(this.mu / 1.3), 0.65, 1.05) * mix(1.15, 0.85, inn) * mix(0.7, 1, gas) * (c.how.cruise || 1);
      // Asking for full lock at speed scrubs speed off, so an overcooked entry still comes round.
      const scrub = clamp((inn - (c.how.scrub || 0.75)) / 0.25, 0, 1) * clamp((v - 11) / 8, 0, 1);
      const drive = clamp((cruise - v) * 0.45 + 0.4, -3.5, T.push) - 1.5 * clamp(A - 0.45, 0, 0.5) - 2 * scrub - 2.5 * Math.abs(lean);
      acc = mix(mix(-2.6, drive, Math.min(1, gas * 1.3)), -5.5 * clamp(this.mu / 1.2, 0.5, 1.1), br) - 2.5 * hand;
      k = 4.6 * q * (this.time < 0.5 ? 1.25 : 1); fast = 2.7 * q * (this.time < 0.5 ? 1.15 : 1); gain = 13 * T.sway;
    } else {
      line = this.wheel * 0.9; acc = mix(mix(-1.2, clamp(along / m, 0, 4), gas), -7 * this.mu, br);
    }
    this.aim += (aim - this.aim) * ease(dt, (this.mode === 1 ? 7 : 5) * q);
    this.line += (line - this.line) * ease(dt, br > 0.2 ? 6 : 5);
    const ground = clamp(N / (m * G), 0, 1) * (contacts / 4), w = this.on * most * ground;
    const turn = v * (1.35 + 0.5 * br), lat = clamp(this.line * lim, -turn, turn);
    // Hills still pull on the car: the controller cancels only part of the slope along the path.
    const hill = (N * (sf * c.vf + sl * c.vl)) / v / m, hillL = (N * (-sf * c.vl + sl * c.vf)) / v / m;
    const share = this.mode === 1 ? 0.95 : 0.75;
    const dL = ((-lat + hillL * 0.6) * m - pull) * share * w, dA = ((acc + hill * 0.6) * m - along) * share * w;
    const path = (pull + dL - hillL * m) / (m * Math.max(v, 4));
    const rate = clamp(path - clamp((this.aim - slip) * k, -fast, fast), -3.4, 3.4);
    const twist = (clamp((rate - c.yawRate) * gain, -16, 16) - (MZ / c.Iy) * (this.mode === 1 ? 0.7 : 0.9)) * w;
    const ef = (dA * c.vf - dL * c.vl) / v, el = (dA * c.vl + dL * c.vf) / v;
    // Nose dips as the brakes bite mid-slide.
    const dip = -this.dive * 0.024 * c.k * C.wheelbase * C.wheelbase * w; // about two degrees on any spring
    return [ef, el, twist * c.Iy, dip];
  }
}

// How the automatic driver handles a slide it finds itself in. err: where the road is from the direction of travel, left positive.
// look: metres to that point. bend: curvature ahead, left positive. Returns inputs.
export function guide(c, err, look, bend, room) {
  const S = c.slide;
  const v = Math.max(c.speed, 4), need = ((-2 * Math.sin(err)) / look) * v * v / (S.mu * G), rel = need * S.side;
  const b = -bend * S.side;
  if (Math.abs(b) < 0.01 && Math.abs(rel) < 0.5) return { steer: 0, gas: 0, brake: 0, hand: 0 }; // the road straightens: let go
  if (rel < -0.3 && b < -0.012) return { steer: -S.side * 0.8, gas: 0.8, brake: 0, hand: 0 };
  if (rel < -0.3) return { steer: -S.side * 0.5, gas: 0, brake: 0, hand: 0 };
  const s = wheelFor(rel);
  if (rel > 1.15 && v > 9) return { steer: S.side, gas: 0, brake: 0.8, hand: 0 };
  return { steer: s * S.side, gas: room > 0 ? 0.9 : 0.45, brake: 0, hand: 0 };
}
// The automatic driver keeps to grip: it eases off the inputs that would otherwise read as a deliberate start.
export function calm(u, S) {
  const a = Math.abs(u.steer), rs = Math.sign(u.steer);
  if (a > 0.45 && u.gas > 0.55 && ((S.tapT > -0.05 && S.tapSide === rs) || (S.brk > 0 && S.brk < 0.5) || (S.flickT > -0.05 && S.flick === -rs) || (S.liftT > -0.05 && S.liftSide === rs) || S.lift || (S.stabT > -0.05 && a > 0.7) || (!S.on2 && S.off > 0.25 && a > 0.7))) u.steer = rs * 0.45;
  return u;
}
