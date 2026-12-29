// The chase camera. It hangs behind the direction the car is travelling, so the nose swings inside the picture by the full
// slide angle and a spin leaves the view steady. It looks a little way into the bend ahead.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const FOLLOW = 6.6, MAX_TURN = 1.6, MAX_LOOK = 0.19; // spring speed; radians a second; radians
export class Chase {
  reset(c) { this.dir = c.yaw; this.rate = 0; this.look = 0; this.tip = 0; this.slope = 0; this.y = null; this.fov = 46; return this; }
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
    const D = high ? 12 + v * 4.5 : 8.8 + v * 3, H = high ? 6.6 + v * 1.6 : 3.6 + v * 0.9, sx = Math.sin(this.dir), cz = Math.cos(this.dir), px = c.x - sx * D, pz = c.z - cz * D, floor = road.ground(px, pz) + (high ? 2.4 : 1.6);
    const wantY = c.y + H; this.y = this.y === null ? wantY : this.y + (wantY - this.y) * ease(5); this.y = Math.max(this.y, floor);
    this.slope += (road.rise * 0.6 - this.slope) * ease(3); const ah = high ? 1.6 + v * 3.6 : 7 + v * 6, a = this.dir + this.look;
    this.fov += ((high ? 44 : 46) + 11 * clamp((c.speed - 10) / 45, 0, 1) - this.fov) * ease(3);
    this.tip += ((calm ? 0 : clamp(c.yawRate * c.speed * 0.0022, -0.035, 0.035)) - this.tip) * ease(4);
    let lx = c.x + Math.sin(a) * ah, ly = c.y + (high ? 0.5 : 0.9 + this.slope), lz = c.z + Math.cos(a) * ah, camY = this.y;
    // Off the road, look back toward the tarmac so the way home stays in the picture.
    if (road.see) { const k = clamp(road.see.w, 0, 1); lx += (road.see.x - lx) * k; lz += (road.see.z - lz) * k; ly += ((road.see.y ?? ly) - ly) * k * 0.55; camY += 3.2 * k; }
    return { x: px, y: camY, z: pz, lx, ly, lz, dir: this.dir, fov: this.fov, tip: calm ? 0 : this.tip };
  }
}
