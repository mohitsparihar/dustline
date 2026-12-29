import { Exact as Math } from './exact.js';
// Drift points. A slide earns by angle, speed and time; it is banked when it ends cleanly and multiplied by the streak.
export const LINK = 0.7; // seconds allowed between slides that count as one
export const MAX_STREAK = 6;
// Drift stamps: points needed on each stage, set from simulated sliding runs, then eased after playing on a phone.
export const DRIFT_NAMES = ['Loose', 'Sideways', 'Wild'];
export const DRIFT_STAMPS = { munnar: [3000, 9000, 20000], khardung: [3000, 8500, 18000], noida: [4000, 12000, 28000], zuluk: [3500, 11000, 24000], sam: [250, 1000, 3000],
  gata: [1200, 3000, 6000], zojila: [2000, 7000, 19000], sela: [2500, 7000, 16000], sohra: [3500, 10000, 19000], amboli: [4000, 14000, 30000], ecr: [200, 800, 2000] };
export const stampsFor = (id, points, times = 1) => DRIFT_STAMPS[id].filter((n) => points >= n * times).length;

export class DriftScore {
  constructor() { this.total = 0; this.streak = 1; this.best = 1; this.longest = 0; this.clear(); this.far = 0; }
  clear() { this.live = 0; this.time = 0; this.gap = 0; this.side = 0; this.links = 0; }
  // state: { slip rad, speed m/s, loose 0..1, onRoad, s metres along the stage }. Returns an event or null.
  update(dt, st) {
    const deg = Math.abs(st.slip) * 57.3, fresh = st.s > this.far; this.far = Math.max(this.far, st.s);
    if (!st.onRoad) return this.crash('Off the road');
    if (deg > 100 && st.speed > 4) return this.crash('Spun');
    const min = 5 + 6 * st.loose; // tarmac slides are smaller, so they count sooner and pay more per degree
    if (deg > min && st.speed > 8 && fresh) {
      const side = Math.sign(st.slip); if (this.side && side !== this.side && this.time > 0.4) this.links++;
      this.side = side; this.gap = 0; this.time += dt;
      this.live += Math.min(deg - min + 5, 45) * (1.9 - 0.9 * st.loose) * (st.speed / 10) * Math.min(2, 0.8 + this.time * 0.25) * 9.6 * dt;
      return null;
    }
    if (this.time > 0 && (this.gap += dt) > LINK) return this.bank();
    return null;
  }
  get value() { return Math.round((this.live * (1 + this.links * 0.25)) / 10) * 10; }
  bank() {
    const points = this.value * this.streak, long = this.time; this.longest = Math.max(this.longest, long); const links = this.links; this.clear();
    if (long < 0.5 || points < 150) return null; // a twitch is not a slide
    this.total += points; const streak = this.streak; this.streak = Math.min(MAX_STREAK, this.streak + 1); this.best = Math.max(this.best, streak);
    return { type: 'bank', points, streak, links, long };
  }
  crash(why) { const had = this.live > 150 || this.streak > 1; this.clear(); this.streak = 1; return had ? { type: 'lost', why } : null; }
}
