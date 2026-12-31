import { Exact as Math } from './exact.js';
// Drift points. A slide earns by angle, speed and time; it is banked when it ends cleanly and multiplied by the streak.
export const LINK = 0.7; // seconds allowed between slides that count as one
export const MAX_STREAK = 6;
// Drift stamps: points needed on each stage, set from simulated sliding runs, then eased after playing on a phone.
export const DRIFT_NAMES = ['Loose', 'Sideways', 'Wild'];
export const DRIFT_STAMPS = { munnar: [3000, 9000, 20000], khardung: [3000, 8500, 18000], noida: [4000, 12000, 28000], zuluk: [3500, 11000, 24000], sam: [250, 1000, 3000],
  gata: [1200, 3000, 6000], zojila: [2000, 7000, 19000], sela: [2500, 7000, 16000], sohra: [3500, 10000, 19000], amboli: [4000, 14000, 30000], ecr: [200, 800, 2000] };
// Drift mode holds slides for far longer than the others, so it has its own list, from drivers of three skills (tools/lab/driftgoals.mjs):
// Loose is within reach of somebody learning, Sideways is a tidy run, Wild takes a very good one.
export const DRIFT_GOALS = { munnar: [30e3, 200e3, 500e3], khardung: [40e3, 100e3, 220e3], noida: [100e3, 250e3, 450e3], zuluk: [30e3, 150e3, 350e3], sam: [10e3, 30e3, 75e3], gata: [30e3, 100e3, 180e3],
  zojila: [30e3, 150e3, 340e3], sela: [25e3, 130e3, 200e3], sohra: [50e3, 240e3, 480e3], amboli: [20e3, 170e3, 450e3], ecr: [2e3, 15e3, 60e3], mumbai: [10e3, 30e3, 100e3], delhi: [80e3, 200e3, 350e3],
  kolkata: [10e3, 25e3, 55e3], kolli: [30e3, 200e3, 350e3], valparai: [30e3, 160e3, 310e3], penukonda: [30e3, 150e3, 380e3], nandi: [30e3, 170e3, 240e3], mandalpatti: [50e3, 110e3, 180e3], spiti: [60e3, 170e3, 330e3],
  postroad: [25e3, 80e3, 205e3], steamvalley: [35e3, 80e3, 215e3], northwind: [25e3, 145e3, 235e3], copperleaf: [20e3, 85e3, 135e3], stonespire: [20e3, 160e3, 260e3], azalea: [30e3, 100e3, 220e3], orchard: [25e3, 190e3, 400e3], seaward: [25e3, 95e3, 300e3],
  wayfarer: [45e3, 170e3, 340e3], craterrim: [70e3, 220e3, 500e3], plumhill: [25e3, 100e3, 275e3] }; // from postroad on, the roads come from the database
// Flair slides last longest of all, so it is measured on its own in the same way.
export const FLAIR_GOALS = { amboli: [110e3, 250e3, 560e3], azalea: [120e3, 230e3, 450e3], copperleaf: [110e3, 280e3, 500e3], craterrim: [75e3, 200e3, 530e3], delhi: [70e3, 200e3, 400e3], ecr: [2e3, 15e3, 60e3],
  gata: [60e3, 90e3, 180e3], khardung: [40e3, 250e3, 450e3], kolkata: [45e3, 100e3, 180e3], kolli: [100e3, 170e3, 350e3], mandalpatti: [45e3, 210e3, 430e3], mumbai: [5e3, 12e3, 40e3],
  munnar: [125e3, 280e3, 680e3], nandi: [80e3, 120e3, 240e3], noida: [60e3, 180e3, 450e3], northwind: [90e3, 165e3, 390e3], orchard: [160e3, 300e3, 660e3], penukonda: [110e3, 240e3, 480e3],
  plumhill: [110e3, 230e3, 450e3], postroad: [65e3, 130e3, 200e3], sam: [12e3, 36e3, 130e3], seaward: [120e3, 270e3, 650e3], sela: [70e3, 130e3, 250e3], sohra: [120e3, 215e3, 440e3],
  spiti: [90e3, 165e3, 270e3], steamvalley: [85e3, 110e3, 230e3], stonespire: [140e3, 320e3, 740e3], valparai: [95e3, 160e3, 250e3], wayfarer: [90e3, 160e3, 390e3], zojila: [90e3, 170e3, 340e3],
  zuluk: [90e3, 125e3, 290e3] };
export const stampsFor = (id, points, times = 1) => DRIFT_STAMPS[id].filter((n) => points >= n * times).length;

export class DriftScore {
  // most: how many swings from side to side can add to one slide. Drift mode sets it, or weaving down a straight would beat every bend.
  constructor(most = Infinity) { this.most = most; this.total = 0; this.streak = 1; this.best = 1; this.longest = 0; this.clear(); this.far = 0; }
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
  get value() { return Math.round((this.live * (1 + Math.min(this.links, this.most) * 0.25)) / 10) * 10; }
  bank() {
    const points = this.value * this.streak, long = this.time; this.longest = Math.max(this.longest, long); const links = this.links; this.clear();
    if (long < 0.5 || points < 150) return null; // a twitch is not a slide
    this.total += points; const streak = this.streak; this.streak = Math.min(MAX_STREAK, this.streak + 1); this.best = Math.max(this.best, streak);
    return { type: 'bank', points, streak, links, long };
  }
  crash(why) { const had = this.live > 150 || this.streak > 1; this.clear(); this.streak = 1; return had ? { type: 'lost', why } : null; }
}
