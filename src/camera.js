// The chase camera. It hangs behind the direction the car is travelling, so the nose swings inside the picture by the full
// slide angle and a spin leaves the view steady. It looks a little way into the bend ahead.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const FOLLOW = 6.6, MAX_TURN = 1.6, MAX_LOOK = 0.19; // spring speed; radians a second; radians
export class Chase {
  reset(c) { this.dir = c.yaw; this.rate = 0; this.look = 0; this.tip = 0; this.slope = 0; this.y = null; this.fov = 46; this.push = 0; this.v = null; this.dip = 0; this.vd = 0; this.swing = this.vs = this.open = this.float = this.side = 0; this.was = null; return this; }
  // The car came down: the view sinks with it and comes back once, instead of shaking. v: 0 to 1.
  land(v) { this.vd -= 3.2 * Math.min(1, v); }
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
    if (calm || !c.how || !c.how.sway) this.swing = this.vs = this.open = this.float = 0; else this.alive(c, slide, dt, high ? 0.6 : 1);
    return { x: px + cz * this.swing, y: Math.max(this.y + this.dip, floor) + this.float, z: pz - sx * this.swing, lx: c.x + Math.sin(a) * ah, ly: c.y + (high ? 0.5 : 0.9 + this.slope), lz: c.z + Math.cos(a) * ah, dir: this.dir, fov: this.fov + this.open, tip: calm ? 0 : this.tip };
  }
  // Flair only: the view hangs a little wide as the car is thrown into a bend, opens up while it slides and floats over jumps. All of
  // it is slow and small, so the picture stays readable. The idea comes from the Enhanced car experiment.
  alive(c, slide, dt, much) {
    if (dt <= 0) return; const sx = Math.sin(this.dir), cz = Math.cos(this.dir), v = [c.vx, c.vz], was = this.was || v; this.was = v;
    const across = clamp(((v[0] - was[0]) * cz - (v[1] - was[1]) * sx) / dt, -13, 13), ease = (r) => 1 - Math.exp(-dt * r);
    this.side += (across - this.side) * ease(6); const want = clamp(-this.side * 0.05, -0.55, 0.55) * much;
    for (let left = dt; left > 1e-6; ) { const h = Math.min(left, 1 / 240); left -= h; this.vs += ((want - this.swing) * 20 - this.vs * 8.5) * h; this.swing += this.vs * h; }
    this.open += (clamp((Math.abs(slide) - 0.12) / 0.45, 0, 1) * 4 * much - this.open) * ease(2.4);
    this.float += ((c.air > 0.2 ? 0.5 : 0) * much - this.float) * ease(2.2);
  }
}
