// Generates tests/data/legacy_ref.json from the original JavaScript Legacy 3.3 physics.
// Usage: node tools/legacy/gen_ref.mjs <path to dustline checkout at bb83f0a> [output.json]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = process.argv[2];
if (!root) { console.error('Usage: node tools/legacy/gen_ref.mjs <dustline checkout> [output.json]'); process.exit(2); }
const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[3] || resolve(here, '../../tests/data/legacy_ref.json');
const src = (p) => resolve(root, p);
const P = await import(pathToFileURL(src('src/legacy/physics33.js')).href);
const { noise } = await import(pathToFileURL(src('src/noise.js')).href);
const lab = await import(pathToFileURL(src('tools/lab/scenarios.mjs')).href);

// The same scenarios with rounding switched off, so the comparison can be tighter than the lab's display rounding.
const text = readFileSync(src('tools/lab/scenarios.mjs'), 'utf8');
const raw = text.replace(/Math\.round\(/g, '((v) => v)(').replace('const r1 = (x) => ((v) => v)(x * 10) / 10, r2 = (x) => ((v) => v)(x * 100) / 100;', 'const r1 = (x) => x, r2 = (x) => x;');
if (!raw.includes('const r1 = (x) => x, r2 = (x) => x;')) throw new Error('scenarios.mjs rounding helpers not recognised');
const exact = await import('data:text/javascript;base64,' + Buffer.from(raw).toString('base64'));

const STATE = ['x', 'y', 'z', 'yaw', 'vx', 'vy', 'vz', 'yawRate', 'pitch', 'roll', 'pitchRate', 'rollRate', 'steer', 'gear', 'shift', 'rpm', 'vf', 'vl', 'speed', 'air', 'landed', 'throttle', 'boost', 'shiftW'];
const WHEEL = ['w', 'spin', 'load', 'comp', 'slip', 'slide', 'h', 'x', 'z'];
const snap = (c) => ({
  ...Object.fromEntries(STATE.map((k) => [k, c[k]])),
  drift: c.driftAngle,
  wheels: c.wheels.map((w) => ({ ...Object.fromEntries(WHEEL.map((k) => [k, w[k] ?? 0])), surface: w.surface, grounded: w.grounded })),
});

// Records every car a scenario builds and the number of frames it ran.
function recorder() {
  const made = [];
  class Vehicle extends P.Vehicle {
    constructor(...a) { super(...a); this.frames = 0; made.push(this); }
    update(i, dt) { this.frames++; super.update(i, dt); }
  }
  return { made, mod: { ...P, Vehicle } };
}

const SURF = ['tarmac', 'gravel', 'snow'];
const BUMPY = ['rough', 'mud', 'broken', 'sand', 'grass'];
const plan = {
  acceleration: (i) => ['tarmac', ['gravel', 'snow', 'rough', 'snow', 'gravel'][i]],
  topSpeed: (i) => [['tarmac', 'gravel', 'tarmac', 'rough', 'tarmac'][i]],
  braking: (i) => [...SURF, BUMPY[i]],
  fullLock60: (i) => [...SURF, BUMPY[i]],
  slalom: (i) => [i % 2 ? 'gravel' : 'tarmac', BUMPY[i]],
  handbrakeTurn: (i) => [...SURF, BUMPY[i]],
  holdSlide: (i) => [...SURF, BUMPY[i]],
  handsOffSpin: (i) => [...SURF, BUMPY[i]],
  jump: (i) => [i % 2 ? 'gravel' : 'tarmac', BUMPY[i]],
  hill: (i) => ['tarmac', i % 2 ? 'snow' : 'gravel'],
  lowSpeed: (i) => [i % 2 ? 'tarmac' : BUMPY[i]],
};

const cases = [];
let frames = 0;
const add = (name, car, opts) => {
  const rounded = lab.SCENARIOS[name](P, car, opts);
  const { made, mod } = recorder();
  const metrics = exact.SCENARIOS[name](mod, car, opts);
  for (const c of made) frames += c.frames;
  cases.push({ name, car, ...opts, rounded, metrics, end: made.map((c) => ({ frames: c.frames, ...snap(c) })) });
};
for (let i = 0; i < P.CARS.length; i++) {
  for (const [name, list] of Object.entries(plan)) for (const surface of list(i)) add(name, i, { surface, tune: 0, assist: 0.5 });
  if (i === 0 || i === 4) add('acceleration', i, { surface: 'track', tune: 2, assist: 0.5 });
  add('handbrakeTurn', i, { surface: 'gravel', tune: 1, assist: i % 2 ? 0 : 1 });
  add('holdSlide', i, { surface: 'ice', tune: 1, assist: 0.8 });
  if (i === 1) add('symmetry', i, { surface: 'gravel', tune: 0, assist: 0.5 });
}

// Extra scenarios for paths the lab does not cover. Mirrored in tests/legacy_test.gd.
const DT = 1 / 60;
const flat = (surface) => () => ({ h: 0, surface });
const none = { steer: 0, gas: 0, brake: 0, hand: 0 };
const drive = (c, n, inp, each, dt = DT) => { for (let f = 0; f < n; f++) { c.update({ ...none, ...(typeof inp === 'function' ? inp(f, c) : inp) }, dt); if (each) each(f, c); } };

const EXTRA = {
  // Glancing hit, head-on hit, a hit from behind, a miss and a dead-centre overlap.
  collision(spec, surface) {
    const c = new P.Vehicle(spec, flat(surface));
    c.launch(3, -2, 0.3, 20);
    const hits = [];
    const posts = [[3 + Math.sin(0.3) * 12 + 0.9, -2 + Math.cos(0.3) * 12, 0.8]];
    let peak = 0;
    drive(c, 90, { gas: 0.5 }, () => { for (const p of posts) peak = Math.max(peak, c.collide(...p)); });
    hits.push(peak);
    const after = snap(c);
    c.launch(0, 0, 0, 15);
    hits.push(c.collide(0, 1.5, 0.5));
    const headOn = snap(c);
    c.launch(0, 0, 1.0, 10); c.vx = -c.vx; c.vz = -c.vz;
    hits.push(c.collide(-Math.sin(1.0) * 1.6 + 0.4, -Math.cos(1.0) * 1.6, 0.6));
    const rear = snap(c);
    hits.push(c.collide(100, 100, 1));
    c.reset(0, 0, 0);
    hits.push(c.collide(0, spec.wheelbase * 0.42, 0.5));
    return { metrics: { glance: hits[0], headOn: hits[1], rear: hits[2], miss: hits[3], centre: hits[4] }, end: [after, headOn, rear, snap(c)] };
  },
  // Reverse, stop, reverse again and pull away; then a backwards J-turn at speed.
  reverse(spec, surface) {
    const c = new P.Vehicle(spec, flat(surface));
    drive(c, 150, { brake: 1, steer: 0.5 });
    const back = snap(c);
    drive(c, 120, { gas: 1, steer: -0.3 });
    const away = snap(c);
    c.reset(0, 0, 0);
    drive(c, 50, { brake: 1 });
    drive(c, 30, { gas: 0.8 });
    const slow = snap(c);
    c.launch(0, 0, 0, 14); c.yaw = 2.8;
    drive(c, 150, { gas: 0.8 });
    return { metrics: { reverseVf: back.vf }, end: [back, away, slow, snap(c)] };
  },
  // Rolling ground with changing surfaces, cross slope, a crest and odd frame times.
  mixed(spec, surface) {
    const g = (x, z) => ({
      h: 0.04 * x + 0.6 * Math.sin(z * 0.08) + (z > 60 && z < 70 ? (z - 60) * 0.25 : 0),
      surface: Math.floor(x / 6) % 2 !== 0 ? 'grass' : z > 30 && z < 60 ? 'mud' : z > 90 ? 'ice' : surface,
    });
    const c = new P.Vehicle(spec, g, 1);
    c.assist = 0.7;
    c.launch(0.5, 0, 0.02, 22);
    let landed = 0;
    const end = [];
    const dts = [1 / 60, 1 / 30, 1 / 144, 0.021, 0.001];
    for (let s = 0; s < 5; s++) {
      const dt = dts[s], n = Math.round(1.5 / dt);
      drive(c, n, (f) => ({ steer: (s % 2 ? 0.6 : -0.6) * Math.sin(f * dt * 4.2), gas: s === 3 ? 0 : 0.9, brake: s === 3 ? 0.3 : 0, hand: s === 1 && f < 10 ? 1 : 0 }), () => { landed = Math.max(landed, c.landed); }, dt);
      end.push(snap(c));
    }
    return { metrics: { landed }, end };
  },
  // A drop from height onto a steep slope, to reach the bump stops and the tilt limit.
  drop(spec, surface) {
    const c = new P.Vehicle(spec, (x, z) => ({ h: 0.5 * z + 0.3 * x, surface }));
    c.launch(0, 0, 0.4, 8);
    c.y += 4; c.pitchRate = 6; c.rollRate = -6;
    drive(c, 20, {});
    const mid = snap(c);
    let landed = 0;
    drive(c, 120, { gas: 0.3 }, () => { landed = Math.max(landed, c.landed); });
    return { metrics: { landed }, end: [mid, snap(c)] };
  },
};

const extras = [];
for (let i = 0; i < P.CARS.length; i++) {
  for (const name of Object.keys(EXTRA)) {
    const surface = name === 'collision' ? 'tarmac' : ['gravel', 'tarmac', 'wet', 'dune', 'drift'][i];
    extras.push({ name, car: i, surface, ...EXTRA[name](P.CARS[i], surface) });
  }
}
// A short run on every surface.
Object.keys(P.SURFACES).forEach((surface, j) => {
  const i = j % P.CARS.length;
  const c = new P.Vehicle(P.CARS[i], flat(surface));
  c.launch(-5, -7, 0.2, 16);
  drive(c, 90, { steer: -0.7, gas: 0.8 });
  extras.push({ name: 'sweep', car: i, surface, metrics: {}, end: [snap(c)] });
});

// Noise samples, including negative and large coordinates. Bits are stored so the check is exact.
const bits = (v) => { const b = Buffer.alloc(8); b.writeDoubleLE(v); return b.toString('hex'); };
const pts = [[0, 0], [0.5, 0.25], [-0.5, -0.25], [-1, 3], [-123.456, 789.01], [4321.7, -9876.5], [1e6 + 0.3, -2e6 - 0.7], [3e9 + 0.5, -3e9 - 0.25], [2 ** 31 - 0.5, -(2 ** 31) - 0.5]];
for (let i = 0; i < 200; i++) pts.push([(i * 37.31) % 400 - 200, (i * 91.77) % 500 - 250]);
const noises = pts.map(([x, y]) => [bits(x), bits(y), bits(noise(x, y))]);

const derived = P.CARS.flatMap((spec, i) => [0, 1, 2].map((tune) => {
  const c = new P.Vehicle(spec, () => ({ h: 2.5, surface: 'tarmac' }), tune);
  return { car: i, tune, bhp: c.bhp, torque: c.torque, a: c.a, k: c.k, c: c.c, sag: c.sag, Iy: c.Iy, Ip: c.Ip, Ir: c.Ir, y: c.y, assist: c.assist, wheels: c.wheels.map((w) => ({ rl: w.rl, rf: w.rf, front: w.front, surface: w.surface, grounded: w.grounded })) };
}));

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ source: 'dustline bb83f0a', G: P.G, STEP: P.STEP, GRIP: P.GRIP, cars: P.CARS, surfaces: P.SURFACES, derived, noise: noises, cases, extras }) + '\n');
console.log(`Wrote ${out}: ${cases.length} lab cases (${(frames / 60).toFixed(0)} simulated s), ${extras.length} extra cases, ${noises.length} noise samples`);
