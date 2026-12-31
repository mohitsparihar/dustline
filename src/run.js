// One run of a stage: the rules, without any drawing or sound. The game and the server both use this, so the server can drive
// a run again from its recorded inputs and arrive at the same time. Anything that changes how a run turns out belongs here or
// in the files below it, and needs a new number in RULES (test/replay.test.js notices when it was forgotten).
import { Exact as Math } from './exact.js';
import { DS } from './track.js';
import { DriftScore } from './score.js';
import { edge } from './drift.js';
export const RULES = 1;
export const STEP = 1 / 60;
const quiet = () => {}, OFF = { count: quiet, hit: quiet, split: quiet, drift: quiet, recover: quiet, wrong: quiet, finish: quiet };
// Inputs are rounded to what the recording can hold before the car sees them. The steps are far too small to feel.
export const coarse = (i) => ({ steer: Math.round(Math.max(-1, Math.min(1, i.steer)) * 2047) || 0, gas: Math.round(Math.max(0, Math.min(1, i.gas)) * 255), brake: Math.round(Math.max(0, Math.min(1, i.brake)) * 127), hand: i.hand > 0.5 ? 1 : 0 });
const fine = (q) => ({ steer: q.steer / 2047, gas: q.gas / 255, brake: q.brake / 127, hand: q.hand });

export class Run {
  // P: the physics in use. near(x, z): things to hit. on: what the game shows and plays.
  constructor(track, car, P, near, { lab = false, on = {} } = {}) { Object.assign(this, { track, car, P, near, lab, on: { ...OFF, ...on } }); }
  begin() {
    const T = this.track, p = T.pose(T.start); T.hint = Math.round(T.start / DS); this.car.reset(p.x, p.z, p.a);
    Object.assign(this, { state: this.lab ? 'run' : 'count', cd: 3.2, last: 9, t: 0, tick: 0, rec: [], recT: 0, splits: [], next: 0, off: 0, stuck: 0, wrong: 0, cool: 0, knock: 0, s: T.start, d: 0, hit: 0, drift: new DriftScore(this.car.slide ? 3 : undefined), log: [], notes: [], assist: this.car.assist });
    this.drift.far = this.s; this.assist0 = this.assist; return this;
  }
  help(v) { if (v === this.assist) return; this.assist = this.car.assist = v; if (this.state === 'count' || this.state === 'run') this.notes.push([this.tick, 'h', Math.round(v * 10)]); }
  // Back on the road, already rolling. asked: the player pressed Reset.
  recover(asked = false) {
    if (this.state !== 'run' || this.cool > 0) return false; if (asked) this.notes.push([this.tick, 'r']);
    const T = this.track, c = this.car, q = T.nearest(c.x, c.z, Math.round(this.s / DS), 45), s = Math.max(T.start, q.s - 2), p = T.pose(s);
    c.launch(p.x, p.z, p.a, 9); T.hint = Math.round(s / DS); this.off = this.stuck = this.wrong = 0; this.cool = 1.5; this.on.drift(this.drift.crash('Reset')); this.on.recover(p); return true;
  }
  bump(v, kind) { if (v > 1) { if (v > 2.5) this.hit = Math.max(this.hit, v); this.on.hit(v, kind); } }
  step(raw) {
    const c = this.car, T = this.track, dt = STEP; let inp;
    if (this.state === 'done') inp = { steer: 0, gas: 0, brake: c.vf > 1.5 ? 0.55 : 0, hand: c.vf <= 1.5 ? 1 : 0 };
    else { const q = coarse(raw); if (!this.lab) this.log.push(q); inp = fine(q); }
    if (this.state === 'count') { this.cd -= dt; const n = Math.ceil(this.cd - 0.2); inp = { steer: inp.steer, gas: 0, brake: 0, hand: 1 }; if (n !== this.last) { this.last = n; this.on.count(n); } if (n <= 0) this.state = 'run'; }
    this.tick++; this.inp = inp; if (c.slide && c.how.guard) c.edge = (c.slide.mode === 1 || (c.how.settle && Math.abs(c.slipAngle) > 0.1)) && !this.lab ? edge(T, c, c.how.ahead) : 0; if (c.plus && c.how.guard && !this.lab && !(c.slide && c.slide.mode === 1)) c.sense_road(T); c.update(inp, dt);
    this.bump(T.fence(c, T.hint), 'fence'); for (const [x, z, r] of this.near(c.x, c.z)) this.bump(c.collide(x, z, r), 'solid');
    const q = T.nearest(c.x, c.z, T.hint); this.s = q.s; this.d = q.d;
    if (this.lab) { this.t += dt; if (T.city && this.t > 0.5) this.cruise(q, dt); } else if (this.state === 'run') this.race(q, inp, dt);
  }
  // Driving about in the city: no clock and no finish, but slides still count.
  cruise(q, dt) { const c = this.car; this.odo = (this.odo || 0) + c.speed * dt; this.on.drift(this.hit > 2.5 ? this.drift.crash('Crashed') : this.drift.update(dt, { slip: c.speed > 4 ? Math.atan2(c.vl, c.vf) : 0, speed: c.speed, loose: this.P.SURFACES[c.wheels[2].surface].loose, onRoad: true, s: this.odo })); this.hit = 0; }
  race(q, inp, dt) {
    const c = this.car, T = this.track, st = T.stage; this.t += dt; this.recT -= dt;
    if (this.recT <= 0) { this.recT += 0.1; this.rec.push(+c.x.toFixed(2), +(c.y - c.spec.cg).toFixed(2), +c.z.toFixed(2), +c.yaw.toFixed(3)); }
    if (this.next < 3 && q.s > T.start + ((T.finish - T.start) * (this.next + 1)) / 4) { this.splits.push(+this.t.toFixed(2)); this.on.split(this.next++); }
    this.off = q.d > T.w + (st.tight ? 9 : st.id === 'noida' ? 45 : 26) || c.y < q.h - 14 || (c.speed < 1 && q.d > T.w + 3) ? this.off + dt : 0;
    this.on.drift(this.hit > 2.5 ? this.drift.crash('Crashed') : this.drift.update(dt, { slip: c.speed > 4 ? Math.atan2(c.vl, c.vf) : 0, speed: c.speed, loose: this.P.SURFACES[c.wheels[2].surface].loose, onRoad: q.d < T.w + 3, s: q.s })); this.hit = 0;
    this.cool -= dt;
    // Stuck: pressing a pedal and going nowhere, once the start is well behind.
    this.stuck = c.speed < 2.5 && inp.gas + inp.brake > 0.3 && q.s > T.start + 15 ? this.stuck + dt : 0;
    if (this.off > 1.2 || this.stuck > 2.5) this.recover();
    if (Math.cos(c.yaw - T.a[q.i]) < -0.3 && c.speed > 5 && c.vf > 0) { this.wrong += dt; if (this.wrong > 1.2) this.on.wrong(); } else this.wrong = 0;
    if (q.s >= T.finish) { this.state = 'done'; this.on.drift(this.drift.bank()); this.on.finish(); }
  }
}
