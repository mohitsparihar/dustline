// The feeling of weight. The body sits on its wheels like a load on springs: it leans a moment after the car turns, dips under
// braking, sits back under power, drops on landing, goes a little too far and settles. Heavy, soft cars do this slowly and deeply,
// light and stiff ones quickly and little. This is only how the car is drawn; it never reaches the physics, so times stay the same.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ROLL = 0.15, PITCH = 0.1, DROP = 0.085, RISE = 0.05; // furthest the body moves on its wheels: radians, radians, metres, metres
export class Weight {
  constructor(spec) {
    const stiff = spec.stiff || 110, mass = spec.mass || 1100; this.soft = clamp(110 / stiff, 0.65, 1.45); this.heft = clamp(mass / 1200, 0.6, 1.6);
    this.w = 0.92 * Math.sqrt(stiff) * clamp(1.08 - 0.08 * this.heft, 0.9, 1.05); // how fast it moves, radians a second
    this.z = clamp((spec.damp || 0.6) * 0.72, 0.34, 0.5); this.reset(); // how soon it settles: 1 would not swing at all
  }
  reset() { this.roll = this.pitch = this.heave = 0; this.vr = this.vp = this.vh = 0; this.ax = this.al = 0; this.was = null; this.air = 0; }
  // v: 0 to 1, how hard the car came down.
  land(v) { this.vh -= clamp(v, 0, 1) * (0.95 + 0.5 * this.heft); this.vp -= clamp(v, 0, 1) * 0.25 * this.soft; }
  // c: the drawn car. lean: what the physics already asks for, [pitch, roll].
  update(c, lean, dt) {
    if (!dt || !this.was) { if (!this.was) { this.pitch = clamp(lean[0], -PITCH, PITCH); this.roll = clamp(lean[1], -ROLL, ROLL); } this.was = [c.vx, c.vz]; return this; }
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = (c.vx - this.was[0]) / dt, dz = (c.vz - this.was[1]) / dt, f = 1 - Math.exp(-dt / 0.07); this.was[0] = c.vx; this.was[1] = c.vz;
    this.ax += (clamp(dx * s + dz * k, -13, 11) - this.ax) * f; this.al += (clamp(dx * k - dz * s, -13, 13) - this.al) * f;
    const up = c.wheels.some((q) => q.grounded) ? 0 : 1, sway = (c.how && c.how.sway) || 1, tr = lean[1] + this.al * 0.0036 * this.soft * sway, tp = lean[0] + this.ax * 0.0032 * this.soft * sway, th = up * 0.045 - Math.abs(this.al) * 0.0012 * this.soft;
    for (let left = dt; left > 1e-6; ) { const h = Math.min(left, 1 / 240); left -= h; const W = this.w * this.w, Z = 2 * this.z * this.w;
      this.vr += ((tr - this.roll) * W - this.vr * Z) * h; this.vp += ((tp - this.pitch) * W - this.vp * Z) * h; this.vh += ((th - this.heave) * W * 1.3 - this.vh * Z * 1.15) * h;
      this.roll += this.vr * h; this.pitch += this.vp * h; this.heave += this.vh * h;
      // Bump stops: firm, without a bounce.
      if (Math.abs(this.roll) > ROLL) { this.roll = Math.sign(this.roll) * ROLL; this.vr = 0; } if (Math.abs(this.pitch) > PITCH) { this.pitch = Math.sign(this.pitch) * PITCH; this.vp = 0; }
      if (this.heave < -DROP) { this.heave = -DROP; this.vh = 0; } else if (this.heave > RISE) { this.heave = RISE; this.vh = 0; } }
    return this;
  }
}
