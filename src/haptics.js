// Turns what the wheels feel into short pulses, stronger where the ground is rougher.
const send = (ms, amp) => { const n = window.DustlineTilt; if (n && n.buzz) return n.buzz(Math.round(ms), Math.round(amp)); return !!navigator.vibrate && navigator.vibrate(Math.round(ms * Math.min(1, amp / 160))); };
export class Haptics {
  constructor(save) { this.save = save; this.t = 0; this.sum = 0; this.n = 0; this.comp = [0, 0, 0, 0]; this.busy = 0; }
  // Returns 0..1, how rough the ride is right now.
  feel(car, dt) { let j = 0; car.wheels.forEach((w, i) => { if (w.grounded) j += Math.abs(w.comp - this.comp[i]) / dt; this.comp[i] = w.comp; }); return Math.min(1, Math.max(0, j / 4 - 0.05) * 2.6) * Math.min(1, car.speed / 9); }
  update(car, dt) {
    const k = this.save.buzz ? (this.save.buzzAmt ?? 6) / 6 : 0; this.busy -= dt; this.sum += this.feel(car, dt); this.n++; this.t += dt; if (this.t < 0.075) return; const rough = this.sum / this.n; this.t = this.sum = this.n = 0; if (!k || this.busy > 0) return;
    let slide = 0; for (const w of car.wheels) if (w.grounded && (w.surface === 'tarmac' || w.surface === 'track' || w.surface === 'wet')) slide += w.slide; slide = Math.min(1, Math.max(0, slide / 4 - 3) / 8);
    const a = Math.max(rough, slide * 0.45); if (a > 0.06) send(46 + a * 34, Math.min(255, (55 + a * 230) * k)); // below about 50 a hand on the phone feels nothing
  }
  // One long clear buzz for the settings screen. False means the phone has no vibrator or refused.
  test() { return send(450, Math.min(255, 255 * ((this.save.buzzAmt ?? 6) / 6))) !== false; }
  hit(v) { if (!this.save.buzz) return; this.busy = 0.14; send(60 + Math.min(110, v * 10), Math.min(255, (140 + v * 18) * ((this.save.buzzAmt ?? 6) / 6))); }
}
