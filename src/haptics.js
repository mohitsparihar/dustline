// Vibration as information. A car whose tyres are working normally is silent. It speaks up when wheels leave the road,
// when they lock, spin or slide hard, and when something is hit. Rumble is one continuous feeling, never a row of pulses.
const native = () => { const n = window.DustlineTilt; return n && n.buzz ? n : null; };
const send = (ms, amp) => { const n = native(); if (n) return n.buzz(Math.round(ms), Math.round(amp)); return !!navigator.vibrate && navigator.vibrate(Math.round(ms)); };
const quiet = () => { const n = native(); if (n) { if (n.still) n.still(); } else if (navigator.vibrate) navigator.vibrate(0); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const PATIENCE = 0.25; // seconds of lost grip before it is worth mentioning; brief slips are part of normal driving
export const HOLD = 420, REFRESH = 0.3; // each rumble lasts longer than the wait before the next, so there are no gaps
export class Haptics {
  constructor(save) { this.save = save; this.reset(); }
  reset() { this.level = 0; this.sent = 0; this.age = 9; this.busy = 0; this.rest = 0; this.slip = 0; this.prev = null; }
  get strength() { return this.save.buzz ? (this.save.buzzAmt ?? 6) / 6 : 0; }

  // What the driver should feel, 0 to 1. off: the surface beside the road, or null where there is no road edge.
  want(car, off, dt = 1) {
    if (car.speed < 3) { this.slip = 0; return 0; } const R = car.spec.radius; let out = 0, lost = 0;
    for (const w of car.wheels) {
      if (!w.grounded) continue;
      if (off && w.surface === off) { out += 0.25; continue; }
      // How far the tyre is from rolling cleanly, in metres per second. Loose roads always slip a little, so they need more.
      const soft = /^(tarmac|track|wet)$/.test(w.surface) ? 0 : 1, locked = Math.abs(w.w * R) < 0.25 * car.speed && car.speed > 6 ? 1 : 0;
      // A driven wheel spinning up on loose or icy ground is ordinary driving there, so it stays silent.
      if (soft && w.w * R > car.speed * 1.15 && Math.abs(car.vl) < 3) continue;
      lost += 0.25 * Math.max(clamp((w.slide - (soft ? 9 : 6)) / (soft ? 12 : 8), 0, 1), locked * (soft ? 0.35 : 0.6));
    }
    this.slip = lost > 0.12 ? this.slip + dt : Math.max(0, this.slip - dt * 3);
    const fast = clamp(car.speed / 22, 0.35, 1); return Math.max(out ? (0.22 + 0.5 * out) * fast : 0, lost > 0.12 && this.slip > PATIENCE ? lost * 0.7 : 0);
  }

  update(car, dt, off = null) {
    const k = this.strength; this.busy -= dt; this.rest -= dt; this.age += dt;
    // One thump for a single big jolt, well spaced so a rough road never turns into a rattle.
    let jolt = 0; if (this.prev) car.wheels.forEach((w, i) => { if (w.grounded && this.prev[i] !== null) jolt = Math.max(jolt, (w.comp - this.prev[i]) / dt); }); this.prev = car.wheels.map((w) => (w.grounded ? w.comp : null));
    if (!k) { if (this.sent) this.stop(); return; }
    if (jolt > 2.4 && this.rest <= 0 && this.busy <= 0 && car.speed > 6) { this.rest = 0.7; this.pulse(38, 80 + Math.min(70, (jolt - 2.4) * 30), 0.06); return; }
    const w = this.want(car, off, dt); this.level += (w - this.level) * (1 - Math.exp(-dt / (w > this.level ? 0.05 : 0.09)));
    if (this.busy > 0) return; const now = this.level < 0.09 ? 0 : this.level;
    if (!now) { if (this.sent) { quiet(); this.sent = 0; } return; }
    if (!this.sent || Math.abs(now - this.sent) > 0.12 || this.age > REFRESH) { send(HOLD, Math.min(255, (28 + now * 170) * k)); this.sent = now; this.age = 0; }
  }
  pulse(ms, amp, hold = 0.14) { this.busy = ms / 1000 + hold; this.sent = 0; send(ms, Math.min(255, amp * this.strength)); }
  // Coming down: a longer, fuller push for a heavy car. v: 0 to 1.
  land(v, mass = 1100) { if (this.strength) { const h = clamp(mass / 1150, 0.6, 1.7); this.pulse(45 + 60 * v * h, 90 + 110 * v * Math.sqrt(h), 0.08); } }
  hit(v) { if (this.strength) this.pulse(60 + Math.min(110, v * 10), 140 + v * 18); }
  // Called when driving stops, so a rumble never carries on into a menu.
  stop() { quiet(); this.reset(); }
  // One clear buzz for the settings screen. False means the phone has no vibrator or refused.
  test() { return send(450, Math.min(255, 255 * ((this.save.buzzAmt ?? 6) / 6))) !== false; }
}
