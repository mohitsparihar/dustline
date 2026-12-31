import { Exact as Math } from './exact.js';
import { noise } from './noise.js';
import { Slide } from './drift.js';
// Vehicle model. Pure JS, no rendering. Units: SI.
// Axes: Y up, yaw 0 faces +Z, positive yaw turns LEFT. "L" is the car's left.
export const G = 9.81;
export const STEP = 1 / 240;
const CORNER = 0.5; // radius of the body's corners, in metres
// A slide the driver builds on purpose grows slowly; a swing that is getting away grows fast. Early help leaves the first alone.
const QUICK = 1.2, GENTLE = 0.2; // radians a second for full early help; share of it for slow changes
const LOOSE = 0.2; // most extra grip that big soft tyres find on loose ground

// mu: grip at the limit. side / fore: slip at the limit when cornering, and when driving or braking (higher = more gradual).
// tail: grip left in a full slide. bite: metres a tyre rolls before it takes a set. roll: drag. loose: how much big soft tyres help.
export const SURFACES = {
  track: { mu: 1.24, side: 0.15, fore: 0.12, tail: 0.86, bite: 0.25, roll: 0.011, dust: 0.05, loose: 0 },
  tarmac: { mu: 1.14, side: 0.16, fore: 0.13, tail: 0.87, bite: 0.28, roll: 0.012, dust: 0.1, loose: 0 },
  wet: { mu: 0.98, side: 0.17, fore: 0.14, tail: 0.86, bite: 0.3, roll: 0.013, dust: 0.2, loose: 0.1, bump: 0.004 },
  broken: { mu: 0.96, side: 0.2, fore: 0.17, tail: 0.89, bite: 0.35, roll: 0.018, dust: 0.35, loose: 0.3, bump: 0.018 },
  gravel: { mu: 0.8, side: 0.27, fore: 0.24, tail: 0.92, bite: 0.5, roll: 0.022, dust: 1, loose: 0.5 },
  sand: { mu: 0.7, side: 0.34, fore: 0.32, tail: 0.95, bite: 0.6, roll: 0.05, dust: 1.2, loose: 1, bump: 0.018 },
  mud: { mu: 0.62, side: 0.33, fore: 0.3, tail: 0.93, bite: 0.6, roll: 0.045, dust: 0.9, loose: 1, bump: 0.03 },
  snow: { mu: 0.5, side: 0.28, fore: 0.26, tail: 0.93, bite: 0.5, roll: 0.024, dust: 0.8, loose: 0.6 },
  ice: { mu: 0.27, side: 0.2, fore: 0.18, tail: 0.88, bite: 0.4, roll: 0.012, dust: 0.25, loose: 0 },
  grass: { mu: 0.6, side: 0.28, fore: 0.26, tail: 0.92, bite: 0.5, roll: 0.05, dust: 0.6, loose: 0.7, bump: 0.03 },
  rough: { mu: 0.64, side: 0.34, fore: 0.32, tail: 0.93, bite: 0.6, roll: 0.075, dust: 1.1, loose: 1, bump: 0.055 },
  drift: { mu: 0.42, side: 0.34, fore: 0.34, tail: 0.93, bite: 0.6, roll: 0.1, dust: 1.2, loose: 1, bump: 0.03 },
  dune: { mu: 0.56, side: 0.38, fore: 0.36, tail: 0.95, bite: 0.7, roll: 0.1, dust: 1.4, loose: 1, bump: 0.045 },
};

// Handling presets. grip scales the tyres. The rest is help, scaled by the player's slider (middle = as listed here):
// steer: how much the front wheels follow a slide by themselves. sense: how early they do it, in seconds, from how fast the slide is changing. catch: turning force that ends a slide (Arcade only).
// spin: gentle turning force beyond about 43 degrees only. traction / brakes: share of wheelspin and lock-up prevented. carry: speed kept in slides.
// Collisions: bounce is how springy a hit is, scrape the friction along a surface, wall how much a wall turns the car along itself (Arcade only).
// flow: how firmly the car is eased into, held in and swung between slides (Flow only). angle: the deepest slide the wheel asks for, in radians.
// slide: the Drift mode's controller (src/drift.js), which takes over only once the driver starts a slide.
// Fusion has both: Flow's guidance while gripping, fading out as a started slide takes over. tight: how hard a slide can turn,
// cruise: the speed it settles at, scrub: how much steering it takes before the slide sheds speed. Left out, they are Drift's own.
// Flair is Fusion with weight in it. build and settle: seconds the tail takes to swing out and to come back. pedals: how far it swings
// with the foot off the gas, as a share of flat out. soft: how much deeper slides go on loose ground. sway: how far the body leans (drawing only).
// guard: how firmly a slide about to leave the road is turned back, looking ahead so many seconds.
export const HANDLING = {
  // Easy, Medium and Hard come from the Godot version and only run on its car (physics_plus.js). Medium drives like Fusion.
  easy: { name: 'Easy', grip: 1.4, steer: 0.85, sense: 0.28, catch: 0.7, spin: 1, traction: 0.8, brakes: 1, carry: 0.5, flow: 1, angle: 0.65, tight: 1.15, cruise: 0.93, scrub: 0.53, guard: 0.95, ahead: 1.5, bounce: 0.12, scrape: 0.12, wall: 0.25 },
  medium: { name: 'Medium', grip: 1.36, steer: 0.78, sense: 0.27, catch: 0, spin: 1, traction: 0.5, brakes: 0.9, carry: 0.44, flow: 1, slide: 0.95, angle: 0.65, tight: 1.15, cruise: 0.93, scrub: 0.53, guard: 0.95, ahead: 1.5, bounce: 0.13, scrape: 0.16, wall: 0.2 },
  hard: { name: 'Hard', grip: 1.06, steer: 0.62, sense: 0.24, catch: 0, spin: 0.6, traction: 0.35, brakes: 0.7, carry: 0, slide: 1, angle: 0.62, bounce: 0.13, scrape: 0.16, wall: 0.2 },
  flair: { name: 'Flair', grip: 1.32, steer: 0.76, sense: 0.27, catch: 0, spin: 1, traction: 0.45, brakes: 0.9, carry: 0.76, flow: 1, slide: 0.95, angle: 0.72, tight: 1.15, cruise: 1, scrub: 0.53, guard: 1.2, ahead: 1.13, build: 0.26, settle: 0.7, pedals: 0.82, trail: 0.6, soft: 0.41, sway: 1.5, bounce: 0.13, scrape: 0.16, wall: 0.2 },
  fusion: { name: 'Fusion', grip: 1.36, steer: 0.78, sense: 0.27, catch: 0, spin: 1, traction: 0.5, brakes: 0.9, carry: 0.44, flow: 1, slide: 0.95, angle: 0.65, tight: 1.15, cruise: 0.93, scrub: 0.53, guard: 0.95, ahead: 1.5, bounce: 0.13, scrape: 0.16, wall: 0.2 },
  drift: { name: 'Drift', grip: 1.25, steer: 0.8, sense: 0.28, catch: 0.7, spin: 1, traction: 0.75, brakes: 1, carry: 0.4, slide: 1, angle: 0.62, bounce: 0.13, scrape: 0.16, wall: 0.2 },
  flow: { name: 'Flow', grip: 1.2, steer: 0.7, sense: 0.26, catch: 0, spin: 0.8, traction: 0.5, brakes: 0.9, carry: 0.4, flow: 1, angle: 0.6, bounce: 0.13, scrape: 0.16, wall: 0.15 },
  arcade: { name: 'Arcade', grip: 1.4, steer: 0.85, sense: 0.28, catch: 0.7, spin: 1, traction: 0.8, brakes: 1, carry: 0.5, bounce: 0.12, scrape: 0.12, wall: 0.25 },
  rally: { name: 'Rally', grip: 1.06, steer: 0.62, sense: 0.24, catch: 0, spin: 0.6, traction: 0.35, brakes: 0.7, carry: 0, bounce: 0.15, scrape: 0.25, wall: 0 },
  pro: { name: 'Pro', grip: 0.96, steer: 0.2, sense: 0.08, catch: 0, spin: 0, traction: 0, brakes: 0, carry: 0, bounce: 0.18, scrape: 0.3, wall: 0 },
};

// curve: engine torque by share of the redline, as [revs, torque]. launch: revs held by the clutch when setting off, as a share of the redline. travel: suspension [up, down] in metres before the stops.
// diff: how strongly each differential locks. preload in Nm, then the share of drive torque it can move on the gas and off it.
// stiff: spring rate per kg (low = soft and floaty), damp: damping ratio, hands: steering quickness,
// turbo: share of torque that arrives late, lag: seconds to arrive, loose: ability on sand, mud and snow, pitch: engine note
export const CARS = [
  { id: 'titli', mass: 690, wheelbase: 2.18, track: 1.24, cg: 0.55, front: 0.62, radius: 0.27, bhp: [70, 85, 105], redline: 6600, gears: [11, 19, 29, 42], drive: [1, 0], bias: 0.64, hand: 1500,
    lock: 0.66, inertia: 0.88, tyre: [1.02, 0.94], soak: 0.6, drag: 0.33, stiff: 100, damp: 0.42, hands: 6.2, turbo: 0, lag: 0.1, loose: 0.1, pitch: 1.18,
    curve: [[0.15, 0.62], [0.4, 0.88], [0.62, 1], [0.85, 0.94], [1, 0.8]], engineBrake: 0.2, launch: 0.42, travel: [0.12, 0.1], diff: { front: { preload: 15, power: 0.08, coast: 0.05 } } },
  { id: 'nawab', mass: 1180, wheelbase: 2.46, track: 1.38, cg: 0.6, front: 0.53, radius: 0.33, bhp: [100, 130, 165], redline: 5200, gears: [12, 21, 32, 46], drive: [0, 1], bias: 0.6, hand: 2500,
    lock: 0.7, inertia: 1.12, tyre: [0.92, 0.99], soak: 0.7, drag: 0.5, stiff: 66, damp: 0.34, hands: 3.3, turbo: 0, lag: 0.1, loose: 0.3, pitch: 0.72,
    curve: [[0.15, 0.75], [0.35, 0.96], [0.5, 1], [0.75, 0.93], [1, 0.72]], engineBrake: 0.22, launch: 0.4, travel: [0.16, 0.14], diff: { rear: { preload: 40, power: 0.45, coast: 0.2 } } },
  { id: 'pahadi', mass: 1420, wheelbase: 2.4, track: 1.5, cg: 0.66, front: 0.52, radius: 0.38, bhp: [140, 175, 215], redline: 4300, gears: [10, 17, 26, 36, 47], drive: [0.5, 0.5], bias: 0.58, hand: 2900,
    lock: 0.62, inertia: 1.05, tyre: [0.97, 0.95], soak: 0.22, drag: 0.72, stiff: 84, damp: 0.5, hands: 3.8, turbo: 0.25, lag: 0.3, loose: 1, pitch: 0.6,
    curve: [[0.15, 0.7], [0.32, 0.98], [0.45, 1], [0.7, 0.84], [1, 0.5]], engineBrake: 0.36, launch: 0.42, travel: [0.2, 0.17], diff: { front: { preload: 20, power: 0.15, coast: 0.1 }, rear: { preload: 50, power: 0.5, coast: 0.3 }, centre: { preload: 80, power: 0.5, coast: 0.4 } } },
  { id: 'raftaar', mass: 1090, wheelbase: 2.56, track: 1.52, cg: 0.47, front: 0.61, radius: 0.31, bhp: [180, 220, 265], redline: 6500, gears: [15, 25, 36, 49, 64], drive: [1, 0], bias: 0.64, hand: 2300,
    lock: 0.6, inertia: 0.95, tyre: [1.07, 0.985], soak: 1, drag: 0.36, stiff: 185, damp: 0.72, hands: 7, turbo: 0.35, lag: 0.35, loose: 0, pitch: 1,
    curve: [[0.15, 0.45], [0.35, 0.82], [0.5, 1], [0.8, 0.98], [1, 0.84]], engineBrake: 0.24, launch: 0.5, travel: [0.1, 0.09], diff: { front: { preload: 40, power: 0.32, coast: 0.12 } } },
  { id: 'garuda', mass: 1160, wheelbase: 2.5, track: 1.52, cg: 0.44, front: 0.52, radius: 0.32, bhp: [300, 360, 420], redline: 7000, gears: [16, 26, 38, 52, 68], drive: [0.34, 0.66], bias: 0.6, hand: 2900,
    lock: 0.7, inertia: 0.96, tyre: [1.05, 1.0], soak: 0.6, drag: 0.42, stiff: 150, damp: 0.62, hands: 6.6, turbo: 0.35, lag: 0.45, loose: 0.6, pitch: 0.86,
    curve: [[0.15, 0.3], [0.38, 0.55], [0.6, 0.92], [0.75, 1], [0.92, 0.96], [1, 0.82]], engineBrake: 0.28, launch: 0.68, travel: [0.16, 0.14], diff: { front: { preload: 40, power: 0.3, coast: 0.15 }, rear: { preload: 60, power: 0.5, coast: 0.35 }, centre: { preload: 60, power: 0.4, coast: 0.3 } } },
  // voice: the recorded engine a car borrows. New cars go at the end: leaderboards know them by their place in this list.
  { id: 'mayur', voice: 'raftaar', mass: 1340, wheelbase: 2.68, track: 1.56, cg: 0.5, front: 0.52, radius: 0.33, bhp: [190, 235, 285], redline: 6600, gears: [15, 25, 37, 50, 66], drive: [0, 1], bias: 0.61, hand: 2800,
    lock: 0.66, inertia: 1, tyre: [0.99, 1.075], soak: 0.8, drag: 0.37, stiff: 135, damp: 0.6, hands: 5.6, turbo: 0.3, lag: 0.3, loose: 0.15, pitch: 0.94,
    curve: [[0.15, 0.55], [0.35, 0.88], [0.5, 1], [0.8, 0.96], [1, 0.82]], engineBrake: 0.24, launch: 0.46, travel: [0.12, 0.1], diff: { rear: { preload: 45, power: 0.36, coast: 0.18 } } },
  { id: 'cheetal', voice: 'garuda', mass: 1180, wheelbase: 2.46, track: 1.55, cg: 0.43, front: 0.51, radius: 0.32, bhp: [205, 245, 290], redline: 7300, gears: [16, 26, 38, 52, 69], drive: [0, 1], bias: 0.6, hand: 2800,
    lock: 0.7, inertia: 1.12, tyre: [1.0, 1.14], soak: 0.75, drag: 0.35, stiff: 160, damp: 0.66, hands: 6.8, turbo: 0, lag: 0.1, loose: 0.05, pitch: 1.06,
    curve: [[0.15, 0.45], [0.4, 0.74], [0.6, 0.92], [0.78, 1], [0.93, 0.97], [1, 0.86]], engineBrake: 0.27, launch: 0.5, travel: [0.1, 0.09], diff: { rear: { preload: 50, power: 0.4, coast: 0.3 } } },
  { id: 'gajraj', voice: 'pahadi', mass: 1950, wheelbase: 2.95, track: 1.64, cg: 0.72, front: 0.55, radius: 0.42, bhp: [185, 230, 280], redline: 4200, gears: [10, 17, 26, 36, 47], drive: [0.45, 0.55], bias: 0.6, hand: 4000,
    lock: 0.6, inertia: 1.05, tyre: [0.95, 0.95], soak: 0.18, drag: 0.85, stiff: 78, damp: 0.5, hands: 3.4, turbo: 0.3, lag: 0.35, loose: 0.8, pitch: 0.54,
    curve: [[0.15, 0.7], [0.32, 0.98], [0.45, 1], [0.7, 0.84], [1, 0.5]], engineBrake: 0.36, launch: 0.42, travel: [0.22, 0.19], diff: { front: { preload: 30, power: 0.15, coast: 0.1 }, rear: { preload: 70, power: 0.5, coast: 0.3 }, centre: { preload: 110, power: 0.5, coast: 0.4 } } },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
// Force builds smoothly to the limit, stays near it over a wide range, then settles to the sliding grip.
const tyreCurve = (x, tail) => { if (x <= 1) return (2 * x) / (1 + x * x); const t = Math.min(1, (x - 1) / 5); return 1 - (1 - tail) * t * t * (3 - 2 * t); };

// Torque at a share of the redline, 0 to 1. Nothing beyond the limiter.
export function engine(spec, e) {
  const C = spec.curve; if (e > 1.03) return 0; if (e <= C[0][0]) return C[0][1]; for (let i = 1; i < C.length; i++) if (e <= C[i][0]) { const [a, p] = C[i - 1], [b, q] = C[i]; return p + ((q - p) * (e - a)) / (b - a); } return C.at(-1)[1];
}
// Peak torque that gives exactly the quoted power somewhere on the curve.
const peakTorque = (spec, bhp) => { let m = 0; for (let e = 0.2; e <= 1; e += 0.005) m = Math.max(m, engine(spec, e) * e); return (bhp * 745.7) / ((m * spec.redline * Math.PI) / 30); };
const OPEN = { preload: 0, power: 0, coast: 0 };
// Torque a differential passes from the faster side to the slower one, up to what its locking allows.
const lock = (d, dw, T) => clamp(dw * 90, -1, 1) * Math.min(Math.abs(dw) * 90, d.preload + Math.abs(T) * (T >= 0 ? d.power : d.coast));

export class Vehicle {
  // ground(x, z) -> { h, surface }
  constructor(spec, ground, tune = 0, how = HANDLING.rally) {
    this.spec = spec; this.how = how; this.tune = tune; this.bhp = spec.bhp[tune];
    this.torque = peakTorque(spec, this.bhp); this.diff = { front: spec.diff.front || OPEN, rear: spec.diff.rear || OPEN, centre: spec.diff.centre || OPEN };
    this.ground = ground;
    const a = spec.wheelbase * (1 - spec.front), b = spec.wheelbase * spec.front, t = spec.track / 2;
    this.a = a;
    this.wheels = [[t, a], [-t, a], [t, -b], [-t, -b]].map(([rl, rf], i) => ({
      rl, rf, front: i < 2, w: 0, spin: 0, load: 0, comp: 0, prev: null, slip: 0, h: 0,
      surface: 'gravel', x: 0, z: 0, grounded: true,
    }));
    this.k = (spec.mass / 4) * spec.stiff;
    this.c = 2 * spec.damp * Math.sqrt((this.k * spec.mass) / 4);
    this.sag = (spec.mass * G) / (4 * this.k);
    this.Iy = ((spec.mass * Math.pow(spec.wheelbase * 1.55, 2)) / 12) * 1.2 * spec.inertia;
    this.Ip = this.Iy * 0.95;
    this.Ir = spec.mass * 0.34;
    this.assist = 0.5; this.edge = 0;
    if (how.slide) this.slide = new Slide(this);
    this.reset(0, 0, 0);
  }

  reset(x, z, yaw) {
    const g = this.ground(x, z);
    Object.assign(this, { x, z, yaw, y: g.h + this.spec.cg, vx: 0, vz: 0, vy: 0, yawRate: 0, spinUp: 0, pitch: 0, roll: 0,
      pitchRate: 0, rollRate: 0, steer: 0, gear: 0, shift: 0, rpm: 900, vf: 0, vl: 0, speed: 0, air: 0, landed: 0, slipAngle: 0, lastAngle: 0, slideRate: 0, helpYaw: 0, tyreYaw: 0, lastHit: null, throttle: 0, boost: 0, flow: 0, lean: 0 });
    for (const w of this.wheels) { w.w = 0; w.prev = null; w.slip = 0; w.slide = 0; w.side = 0; w.fore = 0; w.load = 0; w.comp = 0; w.h = 0; w.surface = 'gravel'; w.grounded = true; } // nothing may carry over from the last run
    if (this.slide) this.slide.reset();
  }

  // Grip at the limit on a surface, for the car's weaker axle.
  gripOn(name) { const u = SURFACES[name]; return u.mu * this.how.grip * (1 + LOOSE * this.spec.loose * u.loose) * Math.min(...this.spec.tyre); }

  // Put the car down already rolling, so a reset does not cost a standing start.
  launch(x, z, yaw, v) {
    this.reset(x, z, yaw); this.vx = Math.sin(yaw) * v; this.vz = Math.cos(yaw) * v; this.speed = this.vf = v;
    for (const w of this.wheels) w.w = v / this.spec.radius;
  }

  // input: { steer -1..1 (right +), gas 0..1, brake 0..1, hand 0..1 }
  update(input, dt) {
    const n = Math.max(1, Math.round(dt / STEP));
    this.landed = 0;
    for (let i = 0; i < n; i++) this.step(input, dt / n);
  }

  step(input, dt) {
    const S = this.spec, R = S.radius;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const vf = this.vx * sy + this.vz * cy, vl = this.vx * cy - this.vz * sy;
    this.vf = vf; this.vl = vl; this.speed = Math.hypot(this.vx, this.vz);

    // Help, from the preset and the player's slider (0.5 = as the preset intends).
    const H = this.how, ask = clamp(this.assist * 2, 0, 2), help = (v) => Math.min(1, v * ask), follow = help(H.steer) * (input.hand > 0.2 ? 0.5 : 1);

    // Steering is a real wheel angle. Full input gives the angle where the front tyres reach their limit at this speed, so
    // it shrinks as speed rises. Turning into a slide opens the range again, up to full lock.
    const fs = SURFACES[this.wheels[0].surface], nose = Math.atan2(vl + this.yawRate * this.a, Math.max(Math.abs(vf), 1.5)), rolling = clamp((vf - 2) / 5, 0, 1);
    const bend = Math.atan((S.wheelbase * fs.mu * H.grip * G) / Math.max(vf * vf, 6)), limit = Math.min(S.lock, bend * (1 - follow) + Math.atan(fs.side) * 1.2);
    const into = -input.steer * nose > 0 ? Math.abs(nose) * (1 - follow) * clamp((Math.abs(this.slipAngle) - 0.05) / 0.15, 0, 1) : 0;
    // Good drivers catch a slide by its speed, not only its size. The same steering help reads both.
    const angle = this.speed > 3 ? Math.atan2(vl, vf) : 0; let change = angle - this.lastAngle; change = Math.atan2(Math.sin(change), Math.cos(change)); this.lastAngle = angle; this.slideRate += (change / dt - this.slideRate) * Math.min(1, dt / 0.03);
    const early = clamp(this.slideRate * H.sense * ask * clamp(Math.abs(this.slideRate) / QUICK, GENTLE, 1), -0.5, 0.5) * (input.hand > 0.2 ? 0.3 : 1);
    let target = clamp(-input.steer * (S.lock * (1 - rolling) + (limit + into) * rolling) + (nose * follow + early) * rolling, -S.lock, S.lock);
    if (this.slide && this.slide.on > 0) target += (clamp(nose * 0.9 - input.steer * 0.12, -S.lock, S.lock) - target) * this.slide.on * rolling; // in a held drift the fronts point down the road
    const rate = S.hands * 1.2 * dt;
    this.steer += clamp(target - this.steer, -rate, rate);

    // Pedals; brake becomes reverse once stopped.
    let gas = input.gas, brake = input.brake, reverse = false;
    if (brake > 0.1 && gas < 0.1 && vf < 0.8) { reverse = true; gas = brake * 0.6; brake = 0; }
    else if (gas > 0.1 && vf < -1) { if (this.speed < 5) brake = Math.max(brake, gas); gas = 0; } // at speed, roll and let the nose swing round
    this.throttle = gas;

    // Gearbox follows road speed, so wheelspin does not cause hunting.
    const av = Math.abs(vf);
    if (this.shift > 0) this.shift -= dt;
    else if (this.gear < S.gears.length - 1 && gas > 0.05 && Math.abs(this.slipAngle) < 0.26 && av > S.gears[this.gear] * (0.67 + 0.26 * gas)) { this.gear++; this.shift = 0.13; }
    else if (this.gear > 0 && av < S.gears[this.gear - 1] * (0.45 + 0.25 * gas)) { this.gear--; this.shift = 0.09; }
    const red = (S.redline * Math.PI) / 30;
    const ratio = (red * R) / S.gears[reverse ? 0 : this.gear];
    const ws = this.wheels;
    const wf = (ws[0].w + ws[1].w) / 2, wr = (ws[2].w + ws[3].w) / 2;
    const driven = Math.abs(wf * S.drive[0] + wr * S.drive[1]);
    const er = (driven * ratio) / red;
    const idle = 0.13 + gas * (S.launch - 0.13); // full gas from rest slips the clutch at the car's launch revs
    this.rpm += (Math.max(er, idle) * S.redline - this.rpm) * Math.min(1, dt * 22);
    let T = 0;
    if (this.shift <= 0) {
      const e = Math.max(er, idle);
      const curve = engine(S, e);
      this.boost += (gas * Math.min(1, e * 1.7) - this.boost) * Math.min(1, dt / S.lag);
      T = gas * this.torque * (1 - S.turbo + S.turbo * this.boost) * curve * ratio * 0.9;
      T *= 1 - help(H.traction) * clamp((this.spinUp - 1.5) / 2, 0, 0.85); // eases the power when the driven wheels spin up
      if (gas < 0.2 && er > 0.18) T -= (1 - gas * 5) * (1 - 0.8 * brake) * Math.sign(vf) * this.torque * S.engineBrake * er * ratio;
    }
    if (reverse) T = -Math.abs(T);
    const viscC = S.drive[0] && S.drive[1] && input.hand < 0.2 ? lock(this.diff.centre, wf - wr, T) : 0; // the handbrake frees the centre differential

    // Suspension per corner
    let N = 0, mp = 0, mr = 0, contacts = 0, deep = 0;
    for (const w of ws) {
      w.x = this.x + cy * w.rl + sy * w.rf;
      w.z = this.z - sy * w.rl + cy * w.rf;
      const g = this.ground(w.x, w.z);
      w.surface = g.surface;
      // Loose and broken ground is bumpy; long soft suspension hides most of it.
      const bp = SURFACES[g.surface].bump; w.h = g.h; const gh = bp ? g.h + bp * S.soak * (noise(w.x * 0.8, w.z * 0.8) * 2 - 1) : g.h;
      const body = this.y - S.cg + w.rf * this.pitch + w.rl * this.roll;
      const comp = gh + this.sag - body;
      const v = w.prev === null ? 0 : clamp((comp - w.prev) / dt, -9, 9);
      w.prev = comp; w.comp = comp;
      // Dampers resist rebound more than bump, so the car does not spring back. Past its travel a wheel meets a firm, well damped stop.
      let f = comp > 0 ? this.k * comp + this.c * v * (v > 0 ? 0.85 : 1.35) : 0; const past = comp - this.sag - S.travel[0];
      if (past > -0.02) f += this.k * 14 * Math.max(0, past + 0.02) + this.c * 3 * Math.max(0, v);
      if (past > deep) deep = past;
      w.load = clamp(f, 0, S.mass * G * 4.5);
      w.grounded = w.load > 0;
      if (w.grounded) contacts++;
      N += w.load; mp += w.load * w.rf; mr += w.load * w.rl;
    }
    if (contacts === 0) this.air += dt;
    else { if (this.air > 0.18) this.landed = Math.max(this.landed, Math.min(1, -this.vy / 5)); this.air = 0; }
    const sf = clamp((ws[0].h + ws[1].h - ws[2].h - ws[3].h) / (2 * S.wheelbase), -0.7, 0.7);
    const sl = clamp((ws[0].h + ws[2].h - ws[1].h - ws[3].h) / (2 * S.track), -0.7, 0.7);

    // Metal to metal: beyond the stop the body simply cannot go lower, and the hit is absorbed, not bounced.
    if (deep > 0.03) { this.y += deep - 0.03; for (const w of ws) if (w.prev !== null) { w.prev -= deep - 0.03; w.comp = w.prev; } this.vy = Math.max(this.vy, sf * vf + sl * vl); this.pitchRate *= 0.6; this.rollRate *= 0.6; }

    // Tyres
    let FF = 0, FL = 0, MZ = 0, up = 0;
    const spin = ws.map((w) => w.w); // wheel speeds before this step, so left and right are treated alike
    const N0 = (S.mass * G) / 4;
    for (let i = 0; i < 4; i++) {
      const w = ws[i], sur = SURFACES[w.surface], d = w.front ? this.steer : 0;
      const cd = Math.cos(d), sd = Math.sin(d);
      const pf = vf - this.yawRate * w.rl, pl = vl + this.yawRate * w.rf;
      const lf = pf * cd + pl * sd, ll = -pf * sd + pl * cd;
      const mate = spin[i ^ 1];
      const share = S.drive[w.front ? 0 : 1];
      const I = 0.9 + (share ? 0.7 : 0);
      const den = Math.max(Math.abs(lf), Math.abs(w.w * R), 2.6);
      // Slip each way, as a share of the slip at the limit. Sideways slip builds as the tyre rolls, so forces arrive progressively.
      const kx = (w.w * R - lf) / den, ky = -ll / den; w.side += (ky - w.side) * Math.min(1, (den * dt) / sur.bite);
      const nx = kx / sur.fore, ny = w.side / sur.side, x = Math.hypot(nx, ny);
      const mu = sur.mu * H.grip * (1 + LOOSE * S.loose * sur.loose) * S.tyre[w.front ? 0 : 1] * clamp(1 - 0.11 * (w.load / N0 - 1), 0.7, 1.1);
      const F = mu * w.load * tyreCurve(x, sur.tail), per = x > 1e-6 ? F / x : mu * w.load * 2;
      const fx = per * nx, fy = per * ny;
      w.fore = nx; w.slip = x; w.slide = Math.hypot(w.w * R - lf, ll); if (share && nx > up) up = nx;
      // Wheel spin, solved semi-implicitly because tyre stiffness is high at low speed.
      const K = per / sur.fore / den;
      const TA = T * share * (w.front ? 1 : 1 - input.hand), visc = share ? lock(w.front ? this.diff.front : this.diff.rear, w.w - mate, TA) / 2 : 0;
      const Td = TA / 2 - visc - (w.front ? viscC : -viscC) / 2;
      const J = I + dt * R * R * K;
      w.w += (dt * (Td - fx * R)) / J;
      // Full pedal is a little beyond what dry tarmac can hold. Brake help lets go of a wheel that is about to lock.
      const full = 1.3 * S.mass * G * R * (w.front ? S.bias : 1 - S.bias) * 0.5 * 1.15 * H.grip, ease = nx < -1 ? 1 - help(H.brakes) * clamp((-nx - 1) / 0.7, 0, 1) : 1;
      const Tb = Math.pow(brake, 1.2) * full * ease + (w.front ? 0 : input.hand * S.hand) + sur.roll * (1 - 0.7 * S.loose * sur.loose) * w.load * R;
      w.w = Math.sign(w.w) * Math.max(0, Math.abs(w.w) - (dt * Tb) / J);
      w.spin += w.w * dt;
      const bf = fx * cd - fy * sd, bl = fx * sd + fy * cd;
      const drag = w.grounded ? sur.roll * (1 - 0.7 * S.loose * sur.loose) * w.load * clamp(lf, -1, 1) * 0.7 : 0;
      FF += bf - drag; FL += bl;
      MZ += w.rf * bl - w.rl * (bf - drag);
    }

    // Body
    const drag = S.drag * this.speed;
    this.spinUp = up;
    if (H.carry && this.speed > 5 && (gas > 0.15 || H.pedals) && !brake && contacts) { const push = Math.max(0, -(FF * vf + FL * vl) / this.speed) * H.carry * (H.pedals ? mix(0.55, 1, Math.min(1, gas * 1.4)) : Math.min(1, gas * 1.4)); FF += (push * vf) / this.speed; FL += (push * vl) / this.speed; }
    if (H.flow) { const e = this.drift(input, gas, brake, FF, FL, fs, contacts, help(H.flow) * (this.slide ? 1 - this.slide.on : 1), dt); FF += e[0]; FL += e[1]; MZ += e[2]; }
    let dip = 0, held = 0;
    if (this.slide) { const e = this.slide.step(input, FF, FL, MZ, fs.mu * H.grip * (1 + LOOSE * S.loose * fs.loose), fs.loose, contacts, N, sf, sl, help(H.slide), dt); FF += e[0]; FL += e[1]; MZ += e[2]; dip = e[3]; held = this.slide.on * help(H.slide); }
    const ax = (FF - N * sf) / S.mass, al = (FL - N * sl) / S.mass;
    this.vx += (ax * sy + al * cy - (drag * this.vx) / S.mass) * dt;
    this.vz += (ax * cy - al * sy - (drag * this.vz) / S.mass) * dt;
    this.vy += (N / S.mass - G) * dt;
    // Turning help. Rally only steps in on a real spin and Pro never does; Arcade also catches ordinary slides.
    const slip = this.speed > 3 ? Math.atan2(vl, vf) : 0, A = Math.abs(slip), free = input.hand > 0.2 || !contacts ? 0 : Math.min(1, this.speed / 8);
    const help1 = free * ask * (H.spin * 5 * clamp((A - 0.75) / 0.5, 0, 1) + H.catch * 7 * clamp(A - 0.12 - 0.35 * Math.abs(input.steer), 0, 1)), damp = free * ask * (H.spin * clamp((A - 0.75) / 0.5, 0, 1) + H.catch * 1.2 * clamp(A * 2, 0, 1)) * this.yawRate;
    this.slipAngle = slip; this.helpYaw = Math.sign(slip) * help1 - damp; if (held) this.helpYaw *= 1 - held; this.tyreYaw = MZ / this.Iy;
    this.yawRate += (this.tyreYaw + this.helpYaw) * dt;
    this.pitchRate += ((mp + FF * S.cg * 0.85) / this.Ip) * dt; if (dip) this.pitchRate += (dip / this.Ip) * dt;
    this.rollRate += ((mr + FL * S.cg * 0.8) / this.Ir) * dt;
    if (!contacts) { this.pitchRate *= 1 - 1.2 * dt; this.rollRate *= 1 - 1.2 * dt; }
    // Parked with the handbrake on: locked tyres hold the car still unless the hill is steeper than their grip.
    if (input.hand > 0.5 && this.speed < 0.25 && contacts > 1 && Math.hypot(sf, sl) < SURFACES[ws[2].surface].mu * H.grip * 0.7) { this.vx = this.vz = this.yawRate = 0; }
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    this.yaw += this.yawRate * dt;
    const TILT = 1; // about 45 degrees; stop there instead of storing up spin against the limit
    this.pitch = clamp(this.pitch + this.pitchRate * dt, -TILT, TILT); if (Math.abs(this.pitch) === TILT) this.pitchRate = 0;
    this.roll = clamp(this.roll + this.rollRate * dt, -TILT, TILT); if (Math.abs(this.roll) === TILT) this.rollRate = 0;
  }

  // Flow handling: the wheel asks for a slide angle, and the car is eased towards it, whatever is driving the wheels.
  // Returns extra force forward and left, and extra turning force. Grip in the bend never goes past what the tyres could give.
  drift(input, gas, brake, FF, FL, sur, contacts, most, dt) {
    // Rear-driven and powerful cars hang the tail out further, quick-handed ones swing faster, and loose ground lets every car go deeper.
    const C = this.spec, own = (0.78 + 0.32 * C.drive[1] + 0.35 * clamp(this.bhp / C.mass - 0.13, 0, 0.25)) * (1 + (this.how.soft || 0.2) * sur.loose), quick = clamp(C.hands / 5.5, 0.7, 1.2);
    const v = this.speed, m = C.mass, steer = input.steer, turn = Math.abs(steer), slip = v > 3 ? Math.atan2(this.vl, this.vf) : 0, A = Math.abs(slip);
    const H = this.how, foot = H.pedals ? mix(mix(0.45, H.pedals, clamp((turn - 0.55) / 0.3, 0, 1)), 0.85, gas) : 0.45 + 0.4 * gas; // share of the slide asked for by the pedals
    const wants = v > 7 && this.vf > 0 ? Math.max(input.hand > 0.2 ? 1 : 0, clamp((turn - 0.1) / 0.25, 0, 1) * (H.pedals ? 1 : Math.min(1, gas * 3)), clamp((A - 0.05) / 0.1, 0, 1)) : 0; this.flow += (wants - this.flow) * Math.min(1, dt / (wants > this.flow ? 0.22 : 0.5));
    const deep = clamp((turn - 0.25) / 0.7, 0, 1), aim = Math.sign(steer) * this.how.angle * own * deep * (foot + 0.15 * input.hand) * (1 - (H.trail || 0.5) * Math.min(1, brake)) * clamp((v - 6) / 6, 0, 1);
    // Flair takes its time: the tail swings out as the weight moves over, and comes back slowly. A swing to the other side is quicker.
    if (H.settle && this.slide && this.slide.on > 0.5) this.lean = slip;
    const slow = !H.settle ? 0.11 : aim * this.lean < 0 ? H.build * 0.8 : Math.abs(aim) > Math.abs(this.lean) ? H.build : H.settle;
    this.lean += (aim - this.lean) * Math.min(1, (dt * quick) / slow); // smooth hands: the asked-for angle glides, it never jumps
    if (v < 5 || !contacts || A > 1.4) return [0, 0, 0];
    const on = this.flow * most * (contacts / 4) * clamp((v - 5) / 4, 0, 1), limit = sur.mu * this.how.grip * G * m, pull = (-FF * this.vl + FL * this.vf) / v;
    const way = H.settle && this.edge ? clamp(steer + this.edge * (H.guard || 0) * Math.min(1, A / 0.2), -1, 1) : steer, far = Math.abs(way);
    const add = (clamp(pull + ((-2 * way) / (1 + far * far) * limit * 0.95 - pull) * (0.65 + 0.25 * far * far), -limit, limit) - pull) * on, path = (pull + add) / (m * v);
    const rate = clamp(path - 4.2 * quick * (this.lean - slip), -2.6, 2.6), twist = clamp((rate - this.yawRate) * 9 - this.tyreYaw * 0.35, -14, 14) * on;
    return [(-add * this.vl) / v, (add * this.vf) / v, twist * this.Iy];
  }

  // The body as a rectangle around the centre of mass, in metres.
  get box() { const S = this.spec, mid = S.wheelbase * (0.5 - S.front); return { side: S.track / 2 + 0.13, front: mid + S.wheelbase / 2 + 0.62, back: mid - S.wheelbase / 2 - 0.6 }; }
  // World position of a point given in the car's own left and forward directions.
  point(left, fwd) { const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); return [this.x + left * cy + fwd * sy, this.z - left * sy + fwd * cy]; }

  // One rigid contact at a point on the body. (nx, nz) points from the obstacle to the car. Speed and spin both change, so an
  // off-centre hit turns the car. Friction only ever slows the slide along the surface. Returns the impact speed.
  contact(left, fwd, nx, nz, depth) {
    this.x += nx * depth; this.z += nz * depth;
    const m = this.spec.mass, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), rx = left * cy + fwd * sy, rz = -left * sy + fwd * cy, w = this.yawRate;
    const vx = this.vx + w * rz, vz = this.vz - w * rx, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
    const push = (jx, jz) => { this.vx += jx / m; this.vz += jz / m; this.yawRate += (rz * jx - rx * jz) / this.Iy; };
    const rn = rz * nx - rx * nz, jn = (-(1 + this.how.bounce) * vn) / (1 / m + (rn * rn) / this.Iy); push(nx * jn, nz * jn);
    const tx = -nz, tz = nx, vt = (this.vx + this.yawRate * rz) * tx + (this.vz - this.yawRate * rx) * tz, rt = rz * tx - rx * tz, most = this.how.scrape * jn, jt = clamp(-vt / (1 / m + (rt * rt) / this.Iy), -most, most); push(tx * jt, tz * jt);
    this.speed = Math.hypot(this.vx, this.vz); this.lastHit = { speed: -vn, left, forward: fwd, nx, nz }; if (this.slide) this.slide.knock(-vn);
    return -vn;
  }

  // Hit a solid post, tree or rock of radius r. Returns the impact speed.
  collide(cx, cz, r) {
    const B = this.box, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), dx = cx - this.x, dz = cz - this.z, l = dx * cy - dz * sy, f = dx * sy + dz * cy; if (Math.abs(l) > B.side + r || f > B.front + r || f < B.back - r) return 0;
    // Corners are rounded: a slightly smaller rectangle with a soft edge of CORNER metres all round.
    const cl = clamp(l, -B.side + CORNER, B.side - CORNER), cf = clamp(f, B.back + CORNER, B.front - CORNER), d = Math.hypot(l - cl, f - cf); if (d >= r + CORNER) return 0;
    let nl, nf, depth, pl = cl, pf = cf;
    if (d > 1e-6) { nl = (cl - l) / d; nf = (cf - f) / d; depth = r + CORNER - d; pl = cl - nl * CORNER; pf = cf - nf * CORNER; }
    else { const side = B.side - Math.abs(l), fore = f > (B.front + B.back) / 2 ? B.front - f : f - B.back; if (fore < side) { const s = f > (B.front + B.back) / 2 ? 1 : -1; nl = 0; nf = -s; depth = fore + r; pf = s > 0 ? B.front : B.back; } else { const s = Math.sign(l) || 1; nl = -s; nf = 0; depth = side + r; pl = s * B.side; } }
    return this.contact(pl, pf, nl * cy + nf * sy, -nl * sy + nf * cy, depth);
  }

  get driftAngle() { return this.speed > 3 ? Math.atan2(this.vl, this.vf) : 0; }
}
