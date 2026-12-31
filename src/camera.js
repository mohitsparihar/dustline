// The chase camera. It hangs behind the direction the car is travelling, so the nose swings inside the picture by the full
// slide angle and a spin leaves the view steady. It looks a little way into the bend ahead.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const FOLLOW = 6.6, MAX_TURN = 1.6, MAX_LOOK = 0.19; // spring speed; radians a second; radians
export class Chase {
  reset(c) { this.dir = c.yaw; this.rate = 0; this.look = 0; this.tip = 0; this.slope = 0; this.y = null; this.fov = 46; this.push = 0; this.v = null; this.dip = 0; this.vd = 0; this.enhanced = !!this.enhanced; this._kick = this._vkick = this._swing = this._vswing = this._widen = this._rumble = this._lift = this._gf = this._gl = 0; this._pvx = c.vx; this._pvz = c.vz; return this; }
  // The car came down: the view sinks with it and comes back once, instead of shaking. v: 0 to 1.
  land(v) { this.vd -= 3.2 * Math.min(1, v); }
  // A collision, for the enhanced camera. v in m/s, side +1 right, -1 left.
  bump(v, side = 0) { if (!this.enhanced) return; const k = clamp(v / 12, 0, 1); this._vkick -= k * 4 * (1 - 0.6 * Math.abs(side)); this._vswing -= side * k * 3; }
  // c: the drawn car. road: { ahead: how far the road ahead turns from the direction of travel, rise: metres it climbs, ground(x, z) }
  update(c, road, dt, { high = false, calm = false } = {}) {
    // Direction of travel; when nearly stopped or backing up, the way the car faces.
    const backing = c.vf < 0 && c.speed < 8, w = backing ? 0 : clamp((c.speed - 2) / 4, 0, 1), slide = c.speed > 1 ? Math.atan2(c.vl, c.vf) : 0, want = c.yaw + slide * w;
    // Critically damped spring, solved exactly so every frame rate gives the same movement.
    const x = wrap(this.dir - want), t = (this.rate + FOLLOW * x) * dt, e = Math.exp(-FOLLOW * dt), nx = (x + t) * e; this.rate = (this.rate - FOLLOW * t) * e;
    let turn = wrap(nx - x) + 0; const most = MAX_TURN * dt; if (Math.abs(turn) > most) { turn = Math.sign(turn) * most; this.rate = Math.sign(turn) * MAX_TURN; } this.dir = wrap(this.dir + turn);
    const v = Math.min(1, c.speed / 36), ease = (r) => 1 - Math.exp(-dt * r);
    // Look into the bend, less so during a big slide, when the car itself is the thing to read.
    const look = clamp(road.ahead * 0.3, -MAX_LOOK, MAX_LOOK) * clamp(c.speed / 12, 0, 1) * (1 - 0.6 * Math.min(1, Math.abs(slide) / 0.6)); this.look += (look - this.look) * ease(2.6);
    // Under power the car pulls away a little; under braking it comes back towards the view.
    const pull = this.v === null || dt <= 0 ? 0 : clamp((c.speed - this.v) / dt, -12, 9); this.v = c.speed; this.push += ((calm ? 0 : pull * (pull > 0 ? 0.085 : 0.075)) - this.push) * ease(3.2);
    this.vd += (-this.dip * 150 - this.vd * 15) * dt; this.dip = calm ? 0 : clamp(this.dip + this.vd * dt, -0.3, 0.1);
    const D = (high ? 12 + v * 4.5 : 8.8 + v * 3) + this.push, H = high ? 6.6 + v * 1.6 : 3.6 + v * 0.9, sx = Math.sin(this.dir), cz = Math.cos(this.dir), px = c.x - sx * D, pz = c.z - cz * D, floor = road.ground(px, pz) + (high ? 2.4 : 1.6);
    const y = c.y + H; this.y = this.y === null ? y : this.y + (y - this.y) * ease(5); this.y = Math.max(this.y, floor);
    this.slope += (road.rise * 0.6 - this.slope) * ease(3); const ah = high ? 1.6 + v * 3.6 : 7 + v * 6, a = this.dir + this.look;
    this.fov += ((high ? 44 : 46) + 11 * clamp((c.speed - 10) / 45, 0, 1) - this.fov) * ease(3);
    this.tip += ((calm ? 0 : clamp(c.yawRate * c.speed * 0.0022, -0.035, 0.035)) - this.tip) * ease(4);
    const out = { x: px, y: Math.max(this.y + this.dip, floor), z: pz, lx: c.x + Math.sin(a) * ah, ly: c.y + (high ? 0.5 : 0.9 + this.slope), lz: c.z + Math.cos(a) * ah, dir: this.dir, fov: this.fov, tip: calm ? 0 : this.tip, rumble: 0 };
    if (this.enhanced) this.feel(c, dt, high, floor, out);
    return out;
  }
  // Subtle additions: the camera hangs back under power, swings a little wide in bends, widens in a slide, floats up over jumps and trembles on rough ground.
  feel(c, dt, high, floor, out) {
    const h = Math.min(dt, 0.05); if (h <= 0) return;
    const sd = Math.sin(this.dir), cd = Math.cos(this.dir); let gf, gl, slideK, rough = 0;
    if (c.plus) {
      const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), wx = (c.acc_f || 0) * sy + (c.acc_l || 0) * cy, wz = (c.acc_f || 0) * cy - (c.acc_l || 0) * sy;
      gf = wx * sd + wz * cd; gl = wx * cd - wz * sd; slideK = c.sliding || 0; rough = clamp(((c.rough || 0) - 0.12) * 1.5, 0, 1) * clamp(c.speed / 15, 0, 1);
    } else {
      const ax = (c.vx - this._pvx) / h, az = (c.vz - this._pvz) / h; gf = ax * sd + az * cd; gl = ax * cd - az * sd;
      slideK = c.speed > 6 ? clamp((Math.abs(c.driftAngle || 0) - 0.1) / 0.3, 0, 1) : 0;
    }
    this._pvx = c.vx; this._pvz = c.vz; const f = 1 - Math.exp(-6 * h);
    this._gf += (clamp(gf, -12, 10) - this._gf) * f; this._gl += (clamp(gl, -14, 14) - this._gl) * f;
    const amt = high ? 0.6 : 1;
    this._vkick += ((this._gf * 0.04 * amt - this._kick) * 30 - this._vkick * 8) * h; this._kick = clamp(this._kick + this._vkick * h, -0.6, 0.6);
    this._vswing += ((-this._gl * 0.035 * amt - this._swing) * 20 - this._vswing * 8) * h; this._swing = clamp(this._swing + this._vswing * h, -0.7, 0.7);
    this._widen += ((slideK * 2.5 + clamp(this._gf, 0, 8) * 0.15) * amt - this._widen) * (1 - Math.exp(-2.5 * h));
    this._rumble += (Math.min(1, rough) - this._rumble) * (1 - Math.exp(-8 * h));
    this._lift += (((c.air || 0) > 0.25 ? 0.5 : 0) * amt - this._lift) * (1 - Math.exp(-2 * h));
    out.x += -sd * this._kick + cd * this._swing; out.z += -cd * this._kick - sd * this._swing; out.y = Math.max(out.y + this._lift, floor);
    out.lx += cd * this._swing * 0.3; out.lz += -sd * this._swing * 0.3; out.fov += this._widen; out.rumble = this._rumble;
  }
}
