// Enhanced handling, ported from Godot vehicle_plus.gd. Same axes, units and 240 Hz step as src/physics.js.
// Load-matched springs, digressive dampers, anti-roll bars, a fuller tyre model, weight transfer that shapes
// the balance, and collisions the body feels. The current Vehicle is unchanged.
import { Exact as Math } from './exact.js';
import { noise } from './noise.js';
import { Vehicle, CARS, SURFACES, HANDLING, G, STEP, engine } from './physics.js';
import { SlidePlus } from './drift_plus.js';
export { CARS, SURFACES, HANDLING, G, STEP, engine };
export { VehiclePlus as Vehicle };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const QUICK = 1.2, GENTLE = 0.2, LOOSE = 0.2;
const SENS = 0.14, SENS_TRIM = 1.008, CURVE_N = 160, CURVE_S = 20;
const PLUS = {
  titli: { bar: [0.14, 0.16], bite: 0.01, kick: 0.6, hold: 0.20, berm: 0.8, grip: 1.035 },
  nawab: { bar: [0.2, 0.2], bite: 0.08, kick: 1.3, hold: 0.26, berm: 1.0, grip: 1.03 },
  pahadi: { bar: [0.16, 0.16], bite: 0.02, kick: 0.7, hold: 0.24, berm: 1.3, grip: 1.03 },
  raftaar: { bar: [0.08, 0.18], bite: 0.02, kick: 0.7, hold: 0.20, berm: 0.7, grip: 1.02 },
  garuda: { bar: [0.14, 0.16], bite: 0.02, kick: 1.2, hold: 0.30, berm: 1.3, grip: 1.01 },
  mayur: { bar: [0.16, 0.14], bite: 0.07, kick: 1.0, hold: 0.30, berm: 1.0, grip: 1.02 },
  cheetal: { bar: [0.2, 0.1], bite: 0.08, kick: 1.2, hold: 0.32, berm: 0.9, grip: 1.01 },
  gajraj: { bar: [0.22, 0.2], bite: 0.045, kick: 0.8, hold: 0.22, berm: 1.2, grip: 1.04 },
};
const lock = (d, dw, T) => clamp(dw * 90, -1, 1) * Math.min(Math.abs(dw) * 90, d.preload + Math.abs(T) * (T >= 0 ? d.power : d.coast));

export class VehiclePlus extends Vehicle {
  constructor(spec, ground, tune = 0, how = HANDLING.rally) {
    super(spec, ground, tune, how);
    this.plus = true; this.plusReady = false;
    const S = spec, H = how, rear = S.drive[1];
    this._sustain = 0.035 * rear;
    const P = PLUS[S.id] || { bar: [0.18, 0.14], bite: 0.03 + 0.03 * rear, kick: 1, hold: 0.22 + 0.08 * rear, berm: 0.8 + 0.5 * S.loose, grip: 1 };
    const trim = P.grip * SENS_TRIM;
    this._bite = P.bite * (H.catch ? 0.5 : 1); this._kick = P.kick; this._hold = P.hold;
    this._invM = 1 / S.mass; this._invW = 1 / (S.mass * G); this._invQ = 4 * this._invW;
    this._maxLoad = S.mass * G * 4.5;
    this._armP = S.cg * 0.88; this._armR = S.cg * 0.8; this._capR = S.mass * G * S.track * 0.42;
    this._stop0 = S.travel[0] * 0.55;
    this._own = 0.78 + 0.32 * rear + 0.35 * clamp(this.bhp / S.mass - 0.13, 0, 0.25);
    this._quick = clamp(S.hands / 5.5, 0.7, 1.2);
    this._calm = H.flow || H.catch ? 0 : Math.min(1, H.spin / 0.6);
    this._tyres = {};
    for (const [n, s] of Object.entries(SURFACES)) {
      const grip0 = s.mu * H.grip * (1 + LOOSE * S.loose * s.loose);
      const grip = grip0 * (trim + (1 + (trim - 1) * 0.6 - trim) * Math.min(1, s.loose * 1.6));
      const drag = s.roll * (1 - 0.7 * S.loose * s.loose);
      const width = 1.7 + 2.2 * s.loose, drop = (1 - s.tail) * (1.12 - 0.2 * s.loose), curve = new Float64Array(CURVE_N + 2);
      for (let i = 0; i < CURVE_N + 2; i++) {
        const sx = i / CURVE_S; let per = 2 / (1 + sx * sx);
        if (sx > 1) { const u = (sx - 1) / width, u2 = u * u; per = (1 - drop * u2 / (1 + u2)) / sx; }
        curve[i] = per;
      }
      this._tyres[n] = { curve, iside: 1 / s.side, ifore: 1 / s.fore, ibite: 1 / s.bite, grip, drag, berm: s.loose * P.berm };
    }
    for (const w of this.wheels) {
      const part = w.front ? S.front : 1 - S.front, sc = 1 + (part * 2 - 1) * 0.5;
      w.rest = S.mass * G * part * 0.5; w.kk = this.k * sc; w.cc = this.c * Math.sqrt(sc * part * 2);
      w.share = S.drive[w.front ? 0 : 1]; w.tyre = S.tyre[w.front ? 0 : 1];
      w.full = 1.3 * S.mass * G * S.radius * (w.front ? S.bias : 1 - S.bias) * 0.5 * 1.15 * H.grip;
      const d = w.front ? this.diff.front : this.diff.rear; w.dPre = d.preload; w.dPow = d.power; w.dCoast = d.coast;
      w.inertia = 0.9 + (w.share ? 0.7 : 0);
    }
    this._barF = P.bar[0] * this.wheels[0].kk; this._barR = P.bar[1] * this.wheels[2].kk;
    if (this.slide) this.slide = new SlidePlus(this);
    this.plusReady = true;
    this.reset(0, 0, 0);
  }

  reset(x, z, yaw) {
    super.reset(x, z, yaw);
    if (!this.plusReady) return;
    Object.assign(this, { acc_f: 0, acc_l: 0, acc_u: 0, acc_along: 0, load_f: this.spec.front, load_l: 0.5, transfer: 0, shift_kick: 0, sway: 0, load_total: 1, contacts: 4, rough: 0, impact: 0, bottom: 0, brake_in: 0, hand_in: 0, steer_in: 0, sliding: 0, hit_v: 0, hit_side: 0, hit_fore: 0, hit_x: x, hit_z: z, scrape: 0, shifts: 0, _rawF: 0, _rawL: 0, _rawU: 0, _rawA: 0, _rough: 0, _settle: 0, _slow: 0, _leanV: 0, _knock: 0, _keep: 0, _keepS: 0, _handT: 9 });
    const t = this._tyres.gravel;
    for (const w of this.wheels) { w.t = t; w.tl = w.rest; w.vel = 0; w.stop = 0; w.gnow = 0; w.dnow = t.drag; w.bal = 1; w.bump = 0; }
  }

  // Fusion's road sense while gripping: a light note when the car is about to leave the road.
  sense_road(track) {
    this._keep = 0;
    if (this.speed < 8 || this.vf < 4) return;
    const q = track.nearest(this.x + this.vx * 0.6, this.z + this.vz * 0.6, track.hint, 24), over = Math.abs(q.left) - (track.w - 0.5);
    if (over <= 0 || over > 5) return;
    if ((this.vx * Math.sin(track.a[q.i]) + this.vz * Math.cos(track.a[q.i])) / this.speed < 0.6) return;
    this._keep = Math.sign(q.left) * Math.min(1, over / 2.5);
  }

  travel_of(i) { return clamp(0.5 + (this.wheels[i].comp - this.sag) / (2 * this.spec.travel[0]), 0, 1); }

  update(input, dt) {
    const n = Math.max(1, Math.round(dt / STEP));
    this.landed = 0; this.hit_v = 0; this.scrape = 0;
    this.steer_in = input.steer; this.hand_in = input.hand;
    const h = dt / n; this._rawF = this._rawL = this._rawU = this._rawA = 0;
    for (let i = 0; i < n; i++) this.step(input, h);
    const q = 1 / n, f = 1 - Math.exp(-dt / 0.05);
    this.acc_f += (this._rawF * q - this.acc_f) * f;
    this.acc_l += (this._rawL * q - this.acc_l) * f;
    this.acc_u += (this._rawU * q - this.acc_u) * f;
    this.acc_along += (this._rawA * q - this.acc_along) * f;
    this.rough += (Math.min(1, this._rough) - this.rough) * (1 - Math.exp(-dt / (this._rough > this.rough ? 0.04 : 0.25)));
    this.impact = Math.max(0, this.impact - dt * 1.8);
    const A = Math.abs(this.slipAngle), want = clamp((A - 0.1) / 0.3, 0, 1) * clamp((this.speed - 4) / 5, 0, 1);
    this.sliding += (want - this.sliding) * (1 - Math.exp(-dt / 0.12));
  }

  step(input, dt) {
    const S = this.spec, R = S.radius, H = this.how, ws = this.wheels;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const vf = this.vx * sy + this.vz * cy, vl = this.vx * cy - this.vz * sy;
    this.vf = vf; this.vl = vl; this.speed = Math.hypot(this.vx, this.vz);
    const ask = clamp(this.assist * 2, 0, 2), pulling = input.hand > 0.2, follow = Math.min(1, H.steer * ask) * (pulling ? 0.5 : 1);
    const w0 = ws[0], w1 = ws[1], w2 = ws[2], w3 = ws[3], fs = SURFACES[w0.surface];
    const nose = Math.atan2(vl + this.yawRate * this.a, Math.max(Math.abs(vf), 1.5)), rolling = clamp((vf - 2) / 5, 0, 1);
    const bend = Math.atan((S.wheelbase * fs.mu * H.grip * G) / Math.max(vf * vf, 6)), limit = Math.min(S.lock, bend * (1 - follow) + Math.atan(fs.side) * 1.2);
    const into = -input.steer * nose > 0 ? Math.abs(nose) * (1 - follow) * clamp((Math.abs(this.slipAngle) - 0.05) / 0.15, 0, 1) : 0;
    const angle = this.speed > 3 ? Math.atan2(vl, vf) : 0; let change = angle - this.lastAngle; change = Math.atan2(Math.sin(change), Math.cos(change)); this.lastAngle = angle; this.slideRate += (change / dt - this.slideRate) * Math.min(1, dt / 0.03);
    const early = clamp(this.slideRate * H.sense * ask * clamp(Math.abs(this.slideRate) / QUICK, GENTLE, 1), -0.5, 0.5) * (pulling ? 0.3 : 1);
    let target = clamp(-input.steer * (S.lock * (1 - rolling) + (limit + into) * rolling) + (nose * follow + early) * rolling, -S.lock, S.lock);
    if (this.slide && this.slide.on > 0) target += (clamp(nose * 0.9 - input.steer * 0.12, -S.lock, S.lock) - target) * this.slide.on * rolling;
    const rate = S.hands * 1.2 * dt; this.steer += clamp(target - this.steer, -rate, rate);

    let gas = input.gas, brake = input.brake, reverse = false;
    if (brake > 0.1 && gas < 0.1 && vf < 0.8) { reverse = true; gas = brake * 0.6; brake = 0; }
    else if (gas > 0.1 && vf < -1) { if (this.speed < 5) brake = Math.max(brake, gas); gas = 0; }
    this.throttle = gas; this.brake_in = brake;

    const av = Math.abs(vf);
    if (this.shift > 0) this.shift -= dt;
    else if (this.gear < S.gears.length - 1 && gas > 0.05 && Math.abs(this.slipAngle) < 0.26 && av > S.gears[this.gear] * (0.67 + 0.26 * gas)) { this.gear++; this.shift = 0.13; this.shifts++; }
    else if (this.gear > 0 && av < S.gears[this.gear - 1] * (0.45 + 0.25 * gas)) { this.gear--; this.shift = 0.09; }
    const red = (S.redline * Math.PI) / 30, ratio = (red * R) / S.gears[reverse ? 0 : this.gear];
    const wf = (w0.w + w1.w) / 2, wr = (w2.w + w3.w) / 2, driven = Math.abs(wf * S.drive[0] + wr * S.drive[1]), er = (driven * ratio) / red;
    const idle = 0.13 + gas * (S.launch - 0.13), e = Math.max(er, idle);
    this.rpm += (e * S.redline - this.rpm) * Math.min(1, dt * 22);
    let T = 0;
    if (this.shift <= 0) {
      const curve = engine(S, e);
      this.boost += (gas * Math.min(1, e * 1.7) - this.boost) * Math.min(1, dt / S.lag);
      T = gas * this.torque * (1 - S.turbo + S.turbo * this.boost) * curve * ratio * 0.9;
      if (this.spinUp > 1.5) T *= 1 - Math.min(1, H.traction * ask) * clamp((this.spinUp - 1.5) / 2, 0, 0.85);
      if (gas < 0.2 && er > 0.18) T -= (1 - gas * 5) * (1 - 0.8 * brake) * Math.sign(vf) * this.torque * S.engineBrake * er * ratio;
    }
    if (reverse) T = -Math.abs(T);
    const viscC = S.drive[0] && S.drive[1] && input.hand < 0.2 ? lock(this.diff.centre, wf - wr, T) : 0;

    let deep = 0, shake = 0, mostStop = 0; const idt = 1 / dt, settleK = 1 + 1.2 * this._settle, base = this.y - S.cg - this.sag;
    for (const w of ws) {
      w.x = this.x + cy * w.rl + sy * w.rf; w.z = this.z - sy * w.rl + cy * w.rf;
      const g = this.ground(w.x, w.z); w.surface = g.surface; const sur = SURFACES[g.surface];
      w.h = g.h; let gh = g.h; const bp = sur.bump;
      if (bp) { w.bump = bp * S.soak * (noise(w.x * 0.8, w.z * 0.8) * 2 - 1); gh += w.bump; } else w.bump = 0;
      const comp = gh - (base + w.rf * this.pitch + w.rl * this.roll);
      const v = w.prev === null ? 0 : clamp((comp - w.prev) * idt, -9, 9);
      w.prev = comp; w.comp = comp; w.vel = v;
      const d = comp - this.sag; let f = w.rest + w.kk * d; w.stop = 0;
      if (f > 0) {
        const dv = Math.abs(v) < 0.6 ? v : Math.sign(v) * (0.6 + (Math.abs(v) - 0.6) * 0.6);
        f += w.cc * dv * (v > 0 ? 0.9 : 1.35) * settleK;
        if (d > this._stop0) {
          const s = (d - this._stop0) / (S.travel[0] - this._stop0); w.stop = Math.min(1, s);
          f += w.kk * S.travel[0] * 0.35 * s * s + w.cc * 1.2 * s * Math.max(0, v);
          const past = d - S.travel[0];
          if (past > -0.02) f += this.k * 14 * Math.max(0, past + 0.02) + this.c * 3 * Math.max(0, v);
          if (past > deep) deep = past; if (w.stop > mostStop) mostStop = w.stop;
        }
        shake += Math.abs(v);
      } else f = 0;
      w.load = f;
    }
    if (w0.load > 0 && w1.load > 0) { const b = clamp((w0.comp - w1.comp) * this._barF, -w0.load, w1.load); w0.load += b; w1.load -= b; }
    if (w2.load > 0 && w3.load > 0) { const b = clamp((w2.comp - w3.comp) * this._barR, -w2.load, w3.load); w2.load += b; w3.load -= b; }
    let N = 0, mp = 0, mr = 0, on = 0;
    for (const w of ws) {
      const f = clamp(w.load, 0, this._maxLoad); w.load = f; w.grounded = f > 0;
      if (f > 0) { on++; N += f; mp += f * w.rf; mr += f * w.rl; w.tl += (Math.min(f, w.rest * 3.2) - w.tl) * 0.45; }
      else w.tl = 0;
      if (w.t !== this._tyres[w.surface]) w.t = this._tyres[w.surface];
    }
    this.bottom = mostStop; this._rough = shake * 0.35;
    const sf = clamp((w0.h + w1.h - w2.h - w3.h) / (2 * S.wheelbase), -0.7, 0.7);
    const sl = clamp((w0.h + w2.h - w1.h - w3.h) / (2 * S.track), -0.7, 0.7);
    const closing = sf * vf + sl * vl - this.vy;
    if (on === 0) this.air += dt;
    else {
      if (this.air > 0.18) this.landed = Math.max(this.landed, Math.min(1, Math.max(-this.vy, closing * 0.8) / 5));
      if (this.air > 0.1) { const hitk = clamp(closing / 6, 0, 1); this._settle = Math.max(this._settle, hitk); this.impact = Math.max(this.impact, hitk); }
      this.air = 0;
    }
    this.contacts = on;
    if (this._settle > 0) this._settle = Math.max(0, this._settle - dt * 1.6);
    if (mostStop > 0.6 && closing > 2) this.impact = Math.max(this.impact, Math.min(1, (closing - 2) / 5) * mostStop);
    if (deep > 0.03) { this.y += deep - 0.03; for (const w of ws) if (w.prev !== null) { w.prev -= deep - 0.03; w.comp = w.prev; } this.vy = Math.max(this.vy, sf * vf + sl * vl); this.pitchRate *= 0.6; this.rollRate *= 0.6; }

    const lt = N * this._invW; this.load_total += (lt - this.load_total) * 0.08;
    if (lt > 0.3) { const iN = 1 / N; this.load_f += ((w0.load + w1.load) * iN - this.load_f) * 0.06; this.load_l += ((w0.load + w2.load) * iN - this.load_l) * 0.06; }
    else { this.load_f += (S.front - this.load_f) * 0.03; this.load_l += (0.5 - this.load_l) * 0.03; }
    this.transfer = clamp((this.load_f - S.front) * 3.6, -1, 1);
    this.sway = clamp((this.load_l - 0.5) * 2.5, -1, 1);
    this._slow += (this.transfer - this._slow) * (dt / 0.45);
    this.shift_kick = clamp((this.transfer - this._slow) * 2.6 * this._kick, -1, 1);

    const A = Math.abs(angle), moving = clamp((vf - 5) / 6, 0, 1);
    let shiftW = (Math.min(this.transfer, 0.4) * 0.5 + this.shift_kick) * moving;
    if (shiftW > 0) shiftW *= (1 - clamp((A - this._hold * 0.7) / 0.2, 0, 1)) * (1 - 0.6 * Math.min(1, brake * 2.5));
    else shiftW = shiftW < 0 && S.drive[1] > 0.5 ? 0 : shiftW * 0.25;
    let bf = 1 + this._bite * shiftW, br = 1 - this._bite * 1.3 * shiftW;
    if (S.drive[1] > 0 && A > 0.15 && gas > 0.3) br -= this._sustain * clamp((A - 0.15) / 0.15, 0, 1) * (1 - clamp((A - 0.6) / 0.25, 0, 1)) * gas;
    w0.bal = bf; w1.bal = bf; w2.bal = br; w3.bal = br;

    let FF = 0, FL = 0, MZ = 0, up = 0;
    const spin = [w0.w, w1.w, w2.w, w3.w], fcd = Math.cos(this.steer), fsd = Math.sin(this.steer);
    const bpow = brake > 0 ? Math.pow(brake, 1.2) : 0, bhelp = Math.min(1, H.brakes * ask);
    const Tf = T * S.drive[0], Tr = T * S.drive[1] * (1 - input.hand), Th = input.hand * S.hand, RR = dt * R * R;
    const ebb = bhelp * clamp(this.transfer, 0, 1), bF = bpow * (1 + 0.04 * ebb), bR = bpow * (1 - 0.25 * ebb);
    const easeG = Math.min(1, (this.speed + 2) * dt / 0.6);
    for (let i = 0; i < 4; i++) {
      const w = ws[i], t = w.t, front = w.front, cd = front ? fcd : 1, sd = front ? fsd : 0;
      const pf = vf - this.yawRate * w.rl, pl = vl + this.yawRate * w.rf;
      const lf = pf * cd + pl * sd, ll = pl * cd - pf * sd, wr_ = w.w * R;
      const den = Math.max(Math.max(Math.abs(lf), Math.abs(wr_)), 2.6), iden = 1 / den, ld = w.tl, q = ld * this._invQ - 1;
      if (w.gnow === 0) { w.gnow = t.grip; w.dnow = t.drag; }
      else if (w.gnow !== t.grip) { w.gnow += (t.grip - w.gnow) * easeG; w.dnow += (t.drag - w.dnow) * easeG; if (Math.abs(w.gnow - t.grip) < 0.002) { w.gnow = t.grip; w.dnow = t.drag; } }
      const qc = clamp(q, -0.8, 1.5);
      w.side += (-ll * iden - w.side) * Math.min(1, den * dt * t.ibite * (1 - 0.15 * qc));
      const nx = (wr_ - lf) * iden * t.ifore, ny = w.side * t.iside * (1 - 0.08 * qc), sx = Math.sqrt(nx * nx + ny * ny);
      let mu = w.gnow * w.tyre * w.bal * clamp(1 - SENS * q, 0.7, 1.12);
      if (w.stop > 0.5) mu *= 1 - 0.08 * (w.stop - 0.5);
      const cap = mu * ld; let per;
      if (sx < 8) { const fi = sx * CURVE_S, j = fi | 0; per = t.curve[j] + (t.curve[j + 1] - t.curve[j]) * (fi - j); }
      else per = t.curve[CURVE_N] * 8 / sx;
      per *= cap;
      const fx = per * nx; let fy = per * ny;
      if (t.berm > 0 && sx > 1) { const dig = Math.min(1, (sx - 1) * 0.4) * t.berm * (front ? 0.06 : 0.045) * ld; fy += dig * (ny / sx); }
      w.fore = nx; w.slip = sx; w.slide = Math.sqrt((wr_ - lf) * (wr_ - lf) + ll * ll);
      const TA = front ? Tf : Tr; let Td = TA * 0.5 - (front ? viscC : -viscC) * 0.5;
      if (w.share) { if (nx > up) up = nx; Td -= lock({ preload: w.dPre, power: w.dPow, coast: w.dCoast }, w.w - spin[i ^ 1], TA) * 0.5; }
      const J = w.inertia + RR * per * t.ifore * iden, nw = w.w + (dt * (Td - fx * R)) / J;
      let Tb = w.dnow * ld * R;
      if (bpow > 0) Tb += (front ? bF : bR) * w.full * (nx < -1 ? 1 - bhelp * clamp((-nx - 1) / 0.7, 0, 1) : 1);
      if (!front) Tb += Th;
      const cut = (dt * Tb) / J; w.w = nw > 0 ? Math.max(0, nw - cut) : Math.min(0, nw + cut);
      w.spin += w.w * dt;
      if (ld > 0) {
        const bff = fx * cd - fy * sd - w.dnow * ld * clamp(lf, -1, 1) * 0.7, bl = fx * sd + fy * cd;
        FF += bff; FL += bl; MZ += w.rf * bl - w.rl * bff;
      }
    }

    const adrag = S.drag * this.speed; this.spinUp = up;
    if (H.carry && this.speed > 5 && gas > 0.15 && brake === 0 && on > 0) { const push = Math.max(0, -(FF * vf + FL * vl) / this.speed) * H.carry * Math.min(1, gas * 1.4); FF += (push * vf) / this.speed; FL += (push * vl) / this.speed; }
    if (this._keep !== 0 || this._keepS !== 0) {
      const goal = !pulling && (!this.slide || (this.slide.mode === 0 && this.slide.cool < 0.2)) ? this._keep : 0;
      this._keepS += (goal - this._keepS) * Math.min(1, dt * 5);
      if (Math.abs(this._keepS) < 1e-3 && goal === 0) this._keepS = 0;
      else if (on > 1 && this.speed > 6) {
        const nudge = -this._keepS * 0.14 * fs.mu * H.grip * G * S.mass * Math.min(1, H.flow * ask);
        FF -= nudge * vl / this.speed; FL += nudge * vf / this.speed;
      }
    }
    if (H.flow) { const eDrift = this.drift(input, gas, brake, FF, FL, fs, on, Math.min(1, H.flow * ask) * (this.slide ? 1 - this.slide.on : 1), dt); FF += eDrift[0]; FL += eDrift[1]; MZ += eDrift[2]; }
    let dip = 0, held = 0;
    if (this.slide) { const eSlide = this.slide.step(input, FF, FL, MZ, fs.mu * H.grip * (1 + LOOSE * S.loose * fs.loose), fs.loose, on, N, sf, sl, Math.min(1, H.slide * ask), dt); FF += eSlide[0]; FL += eSlide[1]; MZ += eSlide[2]; dip = eSlide[3]; held = this.slide.on * Math.min(1, H.slide * ask); }
    const ax = (FF - N * sf) * this._invM, al = (FL - N * sl) * this._invM;
    this.vx += (ax * sy + al * cy - adrag * this.vx * this._invM) * dt;
    this.vz += (ax * cy - al * sy - adrag * this.vz * this._invM) * dt;
    const au = N * this._invM - G; this.vy += au * dt;
    this._rawF += FF * this._invM; this._rawL += FL * this._invM; this._rawU += au;
    if (this.speed > 2) this._rawA += ((FF * vf + FL * vl) / this.speed) * this._invM;

    const free = pulling || on === 0 ? 0 : Math.min(1, this.speed / 8), spinK = clamp((A - 0.75) / 0.5, 0, 1);
    const help1 = free * ask * (H.spin * 5 * spinK + H.catch * 7 * clamp(A - 0.12 - 0.35 * Math.abs(input.steer), 0, 1));
    const damp = free * ask * (H.spin * spinK + H.catch * 1.2 * clamp(A * 2, 0, 1)) * this.yawRate;
    this.slipAngle = angle; this.helpYaw = Math.sign(angle) * help1 - damp;
    this._handT = pulling ? 0 : this._handT + dt;
    if (this._calm > 0 && free > 0 && A > this._hold && vf > 0) {
      const grow = this.slideRate * Math.sign(angle), zone = clamp((A - this._hold) / 0.3, 0, 1) * clamp((this._handT - 0.15) / 0.5, 0, 1);
      const g = this._calm * Math.min(ask, 1.5) * free * zone;
      this.helpYaw += Math.sign(angle) * g * (clamp(grow - 0.2, 0, 3) * 2 + clamp(A - 0.62, 0, 0.5) * 5);
    }
    if (held) this.helpYaw *= 1 - held;
    if (this._knock > 0) { this._knock = Math.max(0, this._knock - dt * 2); if (on > 0) this.helpYaw -= this.yawRate * 1.5 * this._knock * Math.min(1, ask) * (H.spin > 0 ? 1 : 0); }
    this.tyreYaw = MZ / this.Iy; this.yawRate += (this.tyreYaw + this.helpYaw) * dt;

    const mroll = clamp(FL * this._armR, -this._capR, this._capR);
    this.pitchRate += ((mp + FF * this._armP + dip) / this.Ip) * dt;
    this.rollRate += ((mr + mroll) / this.Ir) * dt;
    if (on === 0) {
      const aim = clamp(this.vy / Math.max(this.speed, 8) * 0.5, -0.25, 0.25) + 0.06 * gas - 0.08 * brake;
      this.pitchRate += ((aim - this.pitch) * 2.5 - this.pitchRate * 1.6) * dt;
      this.rollRate += ((clamp(sl, -0.3, 0.3) - this.roll) * 2.5 - this.rollRate * 1.8) * dt;
      this.yawRate *= 1 - 0.4 * dt;
    } else {
      const leanR = this.roll - sl;
      if (Math.abs(leanR) > 0.16) this.rollRate -= ((leanR - Math.sign(leanR) * 0.16) * 120 + this.rollRate * 6) * dt;
      if (this._settle > 0) { this.pitchRate -= this.pitchRate * 3 * this._settle * dt; this.rollRate -= this.rollRate * 3 * this._settle * dt; }
    }
    if (input.hand > 0.5 && this.speed < 0.25 && on > 1 && Math.hypot(sf, sl) < SURFACES[w2.surface].mu * H.grip * 0.7) { this.vx = this.vz = this.yawRate = 0; }
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt; this.yaw += this.yawRate * dt;
    this.pitch = clamp(this.pitch + this.pitchRate * dt, -1, 1); if (Math.abs(this.pitch) === 1) this.pitchRate = 0;
    this.roll = clamp(this.roll + this.rollRate * dt, -1, 1); if (Math.abs(this.roll) === 1) this.rollRate = 0;
  }

  drift(input, gas, brake, FF, FL, sur, contacts, most, dt) {
    const own = this._own * (1 + 0.2 * sur.loose), v = this.speed, m = this.spec.mass, steer = input.steer, turn = Math.abs(steer);
    const slip = v > 3 ? Math.atan2(this.vl, this.vf) : 0, A = Math.abs(slip);
    const wants = v > 7 && this.vf > 0 ? Math.max(input.hand > 0.2 ? 1 : 0, clamp((turn - 0.1) / 0.25, 0, 1) * Math.min(1, gas * 3), clamp((A - 0.05) / 0.1, 0, 1)) : 0;
    this.flow += (wants - this.flow) * Math.min(1, dt / (wants > this.flow ? 0.22 : 0.5));
    const deep = clamp((turn - 0.25) / 0.7, 0, 1);
    let aim = Math.sign(steer) * this.how.angle * own * deep * (0.45 + 0.4 * gas + 0.15 * input.hand) * (1 - 0.35 * Math.min(1, brake)) * clamp((v - 6) / 6, 0, 1);
    const kick = Math.max(0, this.shift_kick), noseW = clamp(Math.max(this.transfer, 0) * 1.2 + kick * 0.6, 0, 1);
    aim *= 1 + 0.08 * kick + 0.08 * Math.max(0, this.transfer);
    const om = 11.5 * this._quick;
    this._leanV += ((aim - this.lean) * om * om - this._leanV * 2 * 0.78 * om) * dt;
    this.lean += this._leanV * dt;
    if (v < 5 || !contacts || A > 1.4) return [0, 0, 0];
    const on = this.flow * most * Math.min(1, (contacts + 0.5) / 4) * clamp((v - 5) / 4, 0, 1);
    const limit = sur.mu * this.how.grip * G * m, pull = (-FF * this.vl + FL * this.vf) / v, bendk = 1 + 0.12 * noseW;
    const ask = ((-2 * steer) / (1 + turn * turn)) * limit * 0.95 * bendk;
    const add = (clamp(pull + (ask - pull) * (0.67 + 0.25 * turn * turn), -limit * (1 + 0.08 * noseW), limit * (1 + 0.08 * noseW)) - pull) * on;
    const path = (pull + add) / (m * v), rate = clamp(path - 4.2 * this._quick * (this.lean - slip), -2.6, 2.6);
    const twist = clamp((rate - this.yawRate) * 9 - this.tyreYaw * 0.35, -14, 14) * on;
    return [(-add * this.vl) / v, (add * this.vf) / v, twist * this.Iy];
  }

  contact(left, fwd, nx, nz, depth) {
    this.x += nx * depth; this.z += nz * depth;
    const m = this.spec.mass, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), rx = left * cy + fwd * sy, rz = -left * sy + fwd * cy;
    const vn = (this.vx + this.yawRate * rz) * nx + (this.vz - this.yawRate * rx) * nz; if (vn >= 0) return 0;
    const hit = -vn, rn = rz * nx - rx * nz;
    const bounce = this.how.bounce * (1.15 + (0.6 - 1.15) * clamp((hit - 2) / 12, 0, 1));
    const jn = ((1 + bounce) * hit) / (1 / m + (rn * rn) / this.Iy), jx = nx * jn, jz = nz * jn, yr0 = this.yawRate;
    this.vx += jx / m; this.vz += jz / m; this.yawRate += (rz * jx - rx * jz) / this.Iy;
    const tx = -nz, tz = nx, vt = (this.vx + this.yawRate * rz) * tx + (this.vz - this.yawRate * rx) * tz, rt = rz * tx - rx * tz;
    const glance = clamp(Math.abs(vt) / (Math.abs(vt) + hit + 0.01), 0, 1);
    const most = this.how.scrape * (1.1 + (0.8 - 1.1) * glance) * jn, jt = clamp(-vt / (1 / m + (rt * rt) / this.Iy), -most, most);
    const fx = tx * jt, fz = tz * jt; this.vx += fx / m; this.vz += fz / m; this.yawRate += (rz * fx - rx * fz) / this.Iy;
    const dyr = this.yawRate - yr0, cap = this.how.spin > 0 ? 3.2 : 4.5;
    if (Math.abs(dyr) > cap * 0.5) { const over = Math.abs(dyr) - cap * 0.5; this.yawRate = yr0 + Math.sign(dyr) * (cap * 0.5 + over / (1 + over / (cap * 0.5))); }
    this.speed = Math.hypot(this.vx, this.vz); this.lastHit = { speed: hit, left, forward: fwd, nx, nz }; this.scrape = Math.max(this.scrape, Math.abs(vt));
    const pf = ((jx + fx) * sy + (jz + fz) * cy) / m, pl = ((jx + fx) * cy - (jz + fz) * sy) / m;
    if (hit >= this.hit_v) {
      this.hit_v = hit; const nl = nx * cy - nz * sy, nf = nx * sy + nz * cy, B = this.box, mid = (B.front + B.back) * 0.5, half = (B.front - B.back) * 0.5;
      this.hit_side = clamp(-(0.6 * -nl + 0.4 * left / B.side) * 1.25, -1, 1);
      this.hit_fore = clamp((0.6 * -nf + 0.4 * (fwd - mid) / half) * 1.25, -1, 1);
      this.hit_x = this.x + rx; this.hit_z = this.z + rz;
    }
    if (hit > 1.5) { this.pitchRate = clamp(this.pitchRate + clamp(pf, -10, 10) * 0.05, -2, 2); this.rollRate = clamp(this.rollRate + clamp(pl, -10, 10) * 0.08, -2.5, 2.5); this._knock = Math.max(this._knock, Math.min(1, hit / 8)); }
    if (this.slide) this.slide.knock(hit);
    return hit;
  }
}
