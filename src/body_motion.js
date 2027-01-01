// Enhanced visible motion, ported from Godot body_motion.gd. Drawing only: nothing here reaches the physics.
// The chassis sits on the plane through the contact patches. The body rides on its own springs and is kept
// within each corner's travel, so the wheels stay in their arches.
const LOOKS = {
  titli: { roll: 7.8, dive: 4.7, squat: 5.0, hz: 1.75, zeta: 0.40, up: 0.115, down: 0.11, shake: 1.25 },
  nawab: { roll: 9.5, dive: 5.4, squat: 6.5, hz: 1.15, zeta: 0.32, up: 0.138, down: 0.132, shake: 0.8 },
  pahadi: { roll: 8.7, dive: 5.2, squat: 6.0, hz: 1.35, zeta: 0.42, up: 0.149, down: 0.154, shake: 0.7 },
  raftaar: { roll: 5.4, dive: 3.8, squat: 4.6, hz: 2.2, zeta: 0.50, up: 0.103, down: 0.099, shake: 1.3 },
  garuda: { roll: 6.5, dive: 4.5, squat: 5.6, hz: 1.9, zeta: 0.44, up: 0.138, down: 0.132, shake: 0.9 },
  mayur: { roll: 6.0, dive: 4.0, squat: 5.4, hz: 1.8, zeta: 0.48, up: 0.115, down: 0.11, shake: 0.95 },
  cheetal: { roll: 5.2, dive: 3.7, squat: 5.0, hz: 2.25, zeta: 0.48, up: 0.103, down: 0.099, shake: 1.2 },
  gajraj: { roll: 9.0, dive: 4.9, squat: 6.0, hz: 1.15, zeta: 0.40, up: 0.161, down: 0.165, shake: 0.65 },
};
const TEXTURE = { track: 0.05, tarmac: 0.1, wet: 0.12, ice: 0.15, broken: 0.6, gravel: 0.5, snow: 0.35, sand: 0.4, mud: 0.55, grass: 0.6, rough: 1.0, drift: 0.5, dune: 0.6 };
const SPIN_MAX = 0.5, DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;

export class BodyMotion {
  constructor() { this.amount = 1; this._set = false; this.reset(); }
  setup(model, c) {
    const S = c.spec; this._R = S.radius; this._wb = S.wheelbase; this._trk = S.track; this._cg = S.cg;
    this._mid = this._wb * (0.5 - S.front); this._rear = S.drive[1];
    const stiff = S.stiff || 110, soft = clamp(110 / stiff, 0.6, 1.6); this._heft = clamp(S.mass / 1200, 0.6, 1.6);
    const L = LOOKS[S.id] || { roll: 6.7 * soft ** 0.6, dive: 4.5 * soft ** 0.4, squat: 5.4 * soft ** 0.3, hz: 1.7 / soft ** 0.6, zeta: clamp(0.25 + 0.35 * (S.damp || 0.6), 0.32, 0.5), up: 0.127, down: 0.121, shake: 1 };
    this._kRoll = (L.roll * DEG) / 9.81; this._kDive = (L.dive * DEG) / 9.81; this._kSquat = (L.squat * DEG) / 9.81;
    this._w = Math.PI * 2 * L.hz; this._z = L.zeta; this.upMax = L.up; this.downMax = L.down; this._shake = L.shake;
    this._plus = !!c.plus; this._rest = model.wheels.map((q) => ({ x: q.position.x, y: this._R, z: q.position.z })); this._set = true;
  }
  reset() {
    this.roll = this.pitch = this.heave = this.twist = this.surge = this.slipX = 0;
    this._vr = this._vp = this._vh = this._vt = this._vs = this._vx = 0;
    this._jr = this._jp = this._jh = this._jvr = this._jvp = this._jvh = 0;
    this.gLong = this.gLat = this.jolt = this.rumble = 0; this.grounded = 1;
    this._air = this._yacc = this._accT = this._cool = this._landQ = 0; this._hitQ = [0, 0]; this._fix = [0, 0, 0];
    this._hop = [0, 0, 0, 0]; this._wy = [0, 0, 0, 0]; this.travel = [0, 0, 0, 0]; this._spin = [0, 0, 0, 0];
    this._acc = [0, 0, 0]; this._pv = [0, 0, 0]; this._live = false; this._fp = this._fr = this._fy = 0; this._clock = this._odo = this._tex = 0;
  }
  land(v) { this._landQ = Math.max(this._landQ, clamp(v, 0, 1)); }
  bump(v, side = 0) { if (v > this._hitQ[0]) this._hitQ = [v, clamp(side, -1, 1)]; }
  _soft(x, lim) { const a = Math.abs(x), k = lim * 0.6; if (a <= k) return x; const r = lim - k; return Math.sign(x) * (k + r * (1 - Math.exp(-(a - k) / r))); }
  _wave(s, seed) { return Math.sin(s * 2.3 + seed) * 0.5 + Math.sin(s * 5.1 + seed * 2.7) * 0.3 + Math.sin(s * 11.3 + seed * 1.3) * 0.2; }
  _sense(c, dt, on) {
    let f, l, u; const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
    if (this._plus) { f = c.acc_f || 0; l = c.acc_l || 0; u = c.acc_u || 0; const s = c.sliding || 0; f = mix(f, c.acc_along || 0, 0.6 * s); if (c.slide) f -= c.slide.dive * 3; }
    else {
      this._accT += dt; const v = [c.vx, c.vy || 0, c.vz];
      if (v[0] !== this._pv[0] || v[1] !== this._pv[1] || v[2] !== this._pv[2]) { const d = 1 / Math.max(this._accT, 1 / 120); this._acc = [(v[0] - this._pv[0]) * d * sy + (v[2] - this._pv[2]) * d * cy, (v[0] - this._pv[0]) * d * cy - (v[2] - this._pv[2]) * d * sy, (v[1] - this._pv[1]) * d]; this._pv = v; this._accT = 0; }
      else if (this._accT > 0.05) this._acc = [0, 0, 0];
      f = this._acc[0]; l = this._acc[1]; u = this._acc[2]; if (c.slide) f -= c.slide.dive * 3;
    }
    if (!on) return [0, 0, 0];
    return [clamp(f, -16, 12), clamp(l, -18, 18), clamp(u, -10, 25)];
  }
  _events(c) {
    const heavy = 0.8 + 0.3 * this._heft;
    if (this._landQ > 0) {
      const v = this._landQ; this._landQ = 0; const W = c.wheels;
      this._vh -= (0.3 + 0.7 * v) * (1.5 + 0.5 * this._heft) * (this._w / 10);
      const fr = (W[0].load + W[1].load) - (W[2].load + W[3].load), sd = (W[0].load + W[2].load) - (W[1].load + W[3].load);
      const tot = Math.max(1, W[0].load + W[1].load + W[2].load + W[3].load);
      this._vp -= v * (0.45 + 0.6 * clamp(fr / tot, -1, 1)) * (this._w / 10);
      this._vr -= v * 0.8 * clamp(sd / tot, -1, 1) * (this._w / 10);
      this._jvh -= v * 0.6; this.jolt = Math.max(this.jolt, v);
    }
    if (this._hitQ[0] > 0) {
      const v = this._hitQ[0]; let side = this._hitQ[1], fore = 0; this._hitQ = [0, 0];
      if (this._plus && c.hit_v > 0) { fore = c.hit_fore; if (side === 0) side = c.hit_side; }
      if (Math.abs(side) < 0.2 && Math.abs(fore) < 0.2) fore = c.vf < -1 ? -1 : 1;
      if (this._cool > 0 && v < 6) return;
      this._cool = 0.15; const k = clamp(v / 10, 0.12, 1.2) / heavy, sc = this._w / 10;
      this._vr += side * k * 1.6 * sc; this._vp -= fore * k * 1.1 * sc; this._vx -= side * k * 0.9; this._vs += fore * k;
      this._vt += side * (Math.abs(fore) > 0.2 ? fore : 0.5) * k * 0.9; this._vh -= k * 0.5 * sc;
      this._jvr += side * k * 2; this._jvp -= fore * k * 1.5; this._jvh += k * 0.8; this.jolt = Math.max(this.jolt, Math.min(1, k));
    }
  }
  _stop(x, v, lim, K, st) { const over = Math.abs(x) - lim * 0.85; if (over <= 0) return v; const s = Math.sign(x); v -= s * over * K * 6 * st; if (v * s > 0) v *= Math.max(0, 1 - 20 * st); return v; }
  _fit(bh, bp, br) {
    let fh = 0, fp = 0, fr = 0;
    for (let it = 0; it < 3; it++) {
      const e = [0, 0, 0, 0]; let any = false;
      for (let i = 0; i < 4; i++) {
        const r = this._rest[i], t = this._wy[i] - ((bh + fh) + (bp + fp) * (r.z - this._mid) + (br + fr) * r.x);
        if (t > this.upMax) { e[i] = t - this.upMax; any = true; } else if (t < -this.downMax) { e[i] = t + this.downMax; any = true; }
      }
      if (!any) break;
      const ef = (e[0] + e[1]) * 0.5, eb = (e[2] + e[3]) * 0.5, el = (e[0] + e[2]) * 0.5, er = (e[1] + e[3]) * 0.5;
      fh += (ef + eb) * 0.5; fp += (ef - eb) / this._wb; fr += (el - er) / this._trk;
    }
    return [fh, fp, fr];
  }
  pose(model, c, dt) {
    if (!this._set) this.setup(model, c);
    const W = c.wheels, here = [c.x, c.y, c.z];
    const snap = dt <= 0 || !this._live || Math.hypot(here[0] - (this._last?.[0] || 0), here[1] - (this._last?.[1] || 0), here[2] - (this._last?.[2] || 0)) > 6 + c.speed * dt * 2;
    if (snap) { this.reset(); this._live = true; this._pv = [c.vx, c.vy || 0, c.vz]; this._pyr = c.yawRate; this._gear = c.gear; this._thr = c.throttle; this._steer = c.steer; for (let i = 0; i < 4; i++) this._spin[i] = W[i].spin; }
    this._last = here; dt = clamp(dt, 0, 0.1);
    let on = 0; const h = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) { h[i] = W[i].h; if (W[i].grounded) on++; }
    const known = !(W[0].x === 0 && W[0].z === 0 && W[3].x === 0 && W[3].z === 0);
    const y0 = c.y - this._cg;
    const gp = clamp((h[0] + h[1] - h[2] - h[3]) / (2 * this._wb), -0.8, 0.8);
    const gr = clamp((h[0] + h[2] - h[1] - h[3]) / (2 * this._trk), -0.8, 0.8);
    const gy = (h[0] + h[1] + h[2] + h[3]) * 0.25 - gp * this._mid, gap = y0 - gy;
    let hold = 0; if (known) { hold = on >= 2 ? 1 : on === 1 ? 0.6 : 0; hold *= 1 - clamp((gap - 0.12) / 0.2, 0, 1); }
    if (snap) this.grounded = known ? hold : 1; else this.grounded += (hold - this.grounded) * (1 - Math.exp(-dt * (hold > this.grounded ? 18 : 7)));
    const tp = known ? mix(c.pitch, gp, this.grounded) : c.pitch, tr = known ? mix(c.roll, gr, this.grounded) : c.roll, ty = known ? mix(y0, gy, this.grounded) : y0;
    if (snap) { this._fp = tp; this._fr = tr; this._fy = 0; }
    else { const kf = 1 - Math.exp(-dt * mix(14, 40, this.grounded)); this._fp += (tp - this._fp) * kf; this._fr += (tr - this._fr) * kf; this._fy += ((ty - y0) - this._fy) * (1 - Math.exp(-dt * 30)); }
    if (snap) this._fy = ty - y0;
    const fp = Math.atan(this._fp), fr = Math.atan(this._fr); let base = y0 + this._fy;
    const sp = c.speed, thr = c.throttle || 0;
    if (dt > 0) {
      this._clock += dt; this._cool -= dt; this.jolt = Math.max(0, this.jolt - dt * 2.5);
      const a = this._sense(c, dt, on), f = 1 - Math.exp(-dt / (this._plus ? 0.04 : 0.08));
      this.gLong += (a[0] - this.gLong) * f; this.gLat += (a[1] - this.gLat) * f;
      this._yacc += (clamp((c.yawRate - this._pyr) / dt, -12, 12) - this._yacc) * (1 - Math.exp(-dt / 0.08)); this._pyr = c.yawRate;
      this._events(c);
      if (c.gear > this._gear && thr > 0.3 && on > 0) this._vp -= 0.16 * (this._w / 10) * this.amount;
      this._gear = c.gear;
      const stab = Math.max(0, thr - this._thr);
      if (stab > 0 && sp < 15 && on > 0) { this._vr += stab * 0.12 * this._rear * (this._w / 10); this._vp += stab * 0.08 * (this._w / 10); }
      this._thr = thr;
      let tex = 0; for (let i = 0; i < 4; i++) if (W[i].grounded) tex += (TEXTURE[W[i].surface] ?? 0.3) * 0.25;
      this._tex += (tex - this._tex) * (1 - Math.exp(-dt * 6)); this._odo = (this._odo + c.vf * dt) % 10000;
      this.rumble = this._tex * clamp(sp / 14, 0, 1); const amp = this.rumble * 0.016 * (0.6 + 0.4 * this._shake);
      for (let i = 0; i < 4; i++) { const lane = i % 2 === 0 ? 0 : 17, s = this._odo + (i < 2 ? 0 : -this._wb); this._hop[i] = W[i].grounded ? this._wave(s * 1.3, lane) * amp : 0; }
      const push = this.rumble * this._shake * this.amount;
      this._jvh += (this._hop[0] + this._hop[1] + this._hop[2] + this._hop[3]) * 900 * this._shake * dt;
      this._jvr += (this._hop[0] + this._hop[2] - this._hop[1] - this._hop[3]) * 700 * this._shake * dt;
      this._jvp += (this._hop[0] + this._hop[1] - this._hop[2] - this._hop[3]) * 400 * this._shake * dt;
      if (this._plus) this._jvh -= clamp(a[2], -8, 12) * 0.5 * dt * (0.5 + push);
      else if (on > 0) this._jvh -= clamp(a[2], -8, 12) * 0.3 * dt;
      const maxR = (this.upMax + this.downMax) / this._trk * 0.95, maxP = (this.upMax + this.downMax) / this._wb * 0.95;
      const wantR = this._soft(this.gLat * this._kRoll * this.amount, maxR), lon = this.gLong;
      const drive = lon > -0.5 ? thr * clamp(1 - sp / 30, 0.25, 1) * (on > 0 ? 0.8 : 0) : 0;
      const wantP = this._soft((lon + drive) * (lon + drive > 0 ? this._kSquat * 0.85 : this._kDive) * this.amount, maxP);
      this._air += ((on === 0 ? 1 : 0) - this._air) * (1 - Math.exp(-dt * 8));
      let wantH = -clamp(a[2], -6, 14) * 0.004 * this.amount - Math.abs(this.gLat) * 0.0012; wantH += this._air * 0.02;
      const wantT = clamp(-this._yacc * 0.0025, -0.025, 0.025) * this.amount, wantS = clamp(-this.gLong * 0.002, -0.025, 0.025) * this.amount, wantX = clamp(-this.gLat * 0.0022, -0.03, 0.03) * this.amount;
      const K = this._w * this._w, n = Math.max(1, Math.ceil(dt * 180)), st = dt / n;
      for (let i = 0; i < n; i++) {
        const zr = this._z * (this._vr * (wantR - this.roll) > 0 && Math.abs(wantR) > Math.abs(this.roll) ? 0.85 : 1.25);
        const zp = this._z * (this._vp * (wantP - this.pitch) > 0 && Math.abs(wantP) > Math.abs(this.pitch) ? 0.9 : 1.3);
        this._vr += ((wantR - this.roll) * K - this._vr * 2 * zr * this._w) * st;
        this._vp += ((wantP - this.pitch) * K * 1.2 - this._vp * 2 * zp * this._w * 1.1) * st;
        const zh = this._z * (this._vh < 0 ? 1 : 1.5);
        this._vh += ((wantH - this.heave) * K * 1.6 - this._vh * 2 * zh * this._w * 1.26) * st;
        this.roll += this._vr * st; this.pitch += this._vp * st; this.heave += this._vh * st;
        this._vr = this._stop(this.roll, this._vr, maxR, K, st); this._vp = this._stop(this.pitch, this._vp, maxP, K, st);
        this._vh = this._stop(this.heave, this._vh, this.heave < 0 ? this.upMax * 0.8 : this.downMax * 0.7, K * 1.6, st);
        this._vt += ((wantT - this.twist) * 160 - this._vt * 16) * st; this.twist = clamp(this.twist + this._vt * st, -0.05, 0.05);
        this._vs += ((wantS - this.surge) * 200 - this._vs * 18) * st; this.surge = clamp(this.surge + this._vs * st, -0.05, 0.05);
        this._vx += ((wantX - this.slipX) * 200 - this._vx * 18) * st; this.slipX = clamp(this.slipX + this._vx * st, -0.05, 0.05);
        this._jvh += (-this._jh * 900 - this._jvh * 22) * st; this._jh = clamp(this._jh + this._jvh * st, -0.02, 0.02);
        this._jvr += (-this._jr * 900 - this._jvr * 22) * st; this._jr = clamp(this._jr + this._jvr * st, -0.02, 0.02);
        this._jvp += (-this._jp * 900 - this._jvp * 22) * st; this._jp = clamp(this._jp + this._jvp * st, -0.015, 0.015);
      }
    }
    const upv = Math.max(Math.cos(fr) * Math.cos(fp), 0.5); let lift = 0; const need = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const r = this._rest[i];
      const at = base + r.x * Math.sin(fr) * Math.cos(fp) + r.y * Math.cos(fr) * Math.cos(fp) + r.z * Math.sin(fp);
      need[i] = known ? (h[i] + this._R - at) / upv : 0;
      if (W[i].grounded) lift = Math.max(lift, need[i] - this.upMax);
    }
    base += lift * upv;
    const kw = snap ? 1 : 1 - Math.exp(-dt * 45), kd = snap ? 1 : 1 - Math.exp(-dt * 12);
    for (let i = 0; i < 4; i++) {
      let t = need[i] - lift;
      if (W[i].grounded || (known && t > -this.downMax && this.grounded > 0.5)) { t = clamp(t, -this.downMax, this.upMax); this._wy[i] += (t - this._wy[i]) * (t > this._wy[i] ? 1 : kw); }
      else this._wy[i] += (clamp(t, -this.downMax * 0.6, this.upMax) - this._wy[i]) * kd;
    }
    let br = this.roll + this._jr, bp = this.pitch + this._jp, bh = this.heave + this._jh;
    bh -= Math.abs(this.pitch) * this._wb * 0.12;
    if (sp < 6 && on > 0) { const idle = (1 - sp / 6) * (0.4 + thr); bh += Math.sin(this._clock * 71) * 0.0012 * idle; br += Math.sin(this._clock * 53) * 0.0015 * idle; }
    const fix = this._fit(bh, bp, br);
    if (snap) this._fix = fix; else { const k = 1 - Math.exp(-dt * 25); this._fix = this._fix.map((v, i) => v + (fix[i] - v) * k); }
    const hard = this._fit(bh + this._fix[0], bp + this._fix[1], br + this._fix[2]);
    bh += this._fix[0] + hard[0]; bp += this._fix[1] + hard[1]; br += this._fix[2] + hard[2];
    const piv = [0, this._R, this._mid];
    // Body Euler YXZ: pitch, twist, roll. Offset keeps the pivot at axle height.
    const cy = Math.cos(this.twist), sy = Math.sin(this.twist), cx = Math.cos(-bp), sx = Math.sin(-bp), cz = Math.cos(br), sz = Math.sin(br);
    const bx = piv[0] - (piv[0] * (cy * cz + sy * sx * sz) + piv[1] * (cz * sy * sx - cy * sz) + piv[2] * (sy * cx)) + this.slipX;
    const by = piv[1] - (piv[0] * (cx * sz) + piv[1] * (cx * cz) + piv[2] * (-sx)) + bh;
    const bz = piv[2] - (piv[0] * (cy * sx * sz - sy * cz) + piv[1] * (sy * sz + cy * cz * sx) + piv[2] * (cy * cx)) + this.surge;
    model.root.position.set(c.x, base, c.z); model.root.rotation.set(0, c.yaw, 0);
    model.chassis.rotation.set(-fp, 0, fr); model.chassis.position.set(0, 0, 0);
    model.body.rotation.set(-bp, this.twist, br); model.body.position.set(bx, by, bz);
    model.wroll = br; model.wpitch = bp; model.heave = bh;
    this._steer = snap ? c.steer : this._steer + (c.steer - this._steer) * (1 - Math.exp(-dt * 30));
    const ack = Math.tan(clamp(this._steer, -0.8, 0.8));
    let burn = 0; if (c.slide && c.slide.mode === 1 && this._rear > 0) burn = 6 * thr * c.slide.on;
    for (let i = 0; i < 4; i++) {
      const w = W[i], r = this._rest[i], left = r.x > 0 ? 1 : -1;
      const arch = bh + bp * (r.z - this._mid) + br * r.x;
      const t = clamp(this._wy[i] + this._hop[i], arch - this.downMax * 1.15, arch + this.upMax * 1.15);
      this.travel[i] = t - arch;
      let ang = 0; if (i < 2 && Math.abs(ack) > 1e-3) { const rad = this._wb / ack; ang = mix(this._steer, Math.atan(this._wb / (rad - r.x)), 0.7); }
      const camber = left * (0.02 + clamp(this.travel[i], -0.12, 0.12) * 0.35) + br * 0.3;
      if (dt > 0) { let rate = w.w || 0; if (i >= 2 && burn > 0 && w.grounded && rate > -1) rate += burn / this._R; this._spin[i] = (this._spin[i] + clamp(rate * dt, -SPIN_MAX, SPIN_MAX)) % (Math.PI * 2); }
      // ZYX: camber, then steer, then roll. That matches the Godot wheel basis. ZXY rolled the axle with the spin, so a steered wheel tumbled.
      const q = model.wheels[i]; q.position.set(r.x, r.y + t, r.z); q.rotation.order = 'ZYX'; q.rotation.set(this._spin[i], ang, camber);
    }
  }
}
