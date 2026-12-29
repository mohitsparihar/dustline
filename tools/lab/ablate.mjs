// Switches off one artificial force at a time, in throwaway copies of the physics, to show what each one does.
// node tools/lab/ablate.mjs [physics.js]   Only understands the 3.3 model.
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { pathToFileURL } from 'node:url';
import { run } from './scenarios.mjs';
const file = process.argv[2] || 'src/physics.js', src = readFileSync(file, 'utf8'), dir = mkdtempSync(join(tmpdir(), 'lab-')); copyFileSync(join(dirname(file), 'noise.js'), join(dir, 'noise.js')); writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
const cut = (s, a, b) => { if (s.split(a).length !== 2) throw Error('not found once: ' + a); return s.replace(a, b); };
const yaw = (s) => cut(cut(s, '((MZ - damp) / this.Iy + right) * dt', '(MZ / this.Iy) * dt'), 'const back = this.speed > 4', 'const back = 0 && this.speed > 4');
const slide = (s) => cut(s, 'const short = wantSlide ?', 'const short = 0 && wantSlide ?'), carry = (s) => cut(s, 'const push = this.speed > 5', 'const push = 0 && this.speed > 5');
const wheel = (s) => cut(s, '+ nose * follow * roll', ''), grip = (s) => cut(s, 'export const GRIP = 1.95', 'export const GRIP = 1');
const V = { 'as shipped': (s) => s, 'no yaw correction': yaw, 'no slide target': slide, 'no speed carry': carry, 'no self-steer': wheel, 'grip x1.0': grip, 'tyres only (grip kept)': (s) => carry(slide(yaw(s))), 'tyres only, grip x1.0': (s) => grip(carry(slide(yaw(s)))) };
const inst = (s) => cut(cut(s, 'this.yawRate += ((MZ', 'this.tA = (this.tA || 0) + Math.abs(right - damp / this.Iy) * dt; this.tT = (this.tT || 0) + Math.abs(MZ / this.Iy) * dt; this.pW = (this.pW || 0) + push * this.speed * dt; this.yawRate += ((MZ'), 'const ax = (FF', 'this.eW = (this.eW || 0) + Math.max(0, T) * 0; const ax = (FF');
let n = 0; const load = (s) => { const f = join(dir, `v${n++}.js`); writeFileSync(f, s); return import(pathToFileURL(f)); };
const rows = []; for (const [name, f] of Object.entries(V)) {
  const P = await load(f(src)), all = P.CARS.map((_, i) => i), avg = (g) => all.reduce((a, i) => a + g(i), 0) / all.length, R = (x, d = 1) => +x.toFixed(d);
  rows.push({ variant: name, 'held slide s (gravel)': R(avg((i) => run(P, i, 'holdSlide', { surface: 'gravel' }).heldSec)), 'spun of 5': all.filter((i) => run(P, i, 'holdSlide', { surface: 'gravel' }).spun).length,
    'hands-off spin s': R(avg((i) => run(P, i, 'handsOffSpin', { surface: 'gravel' }).sec)), 'recovers': all.filter((i) => run(P, i, 'handsOffSpin', { surface: 'gravel' }).straight).length + '/5', 'handbrake peak deg': R(avg((i) => run(P, i, 'handbrakeTurn', { surface: 'gravel' }).peak), 0),
    'corner g tarmac': R(avg((i) => run(P, i, 'fullLock60').g), 2), 'corner g snow': R(avg((i) => run(P, i, 'fullLock60', { surface: 'snow' }).g), 2), 'kept km/h sand': R(avg((i) => run(P, i, 'fullLock60', { surface: 'sand' }).keptKmh), 0),
    'RWD power slide': run(P, 1, 'balance', { surface: 'gravel' }).powerSlide, 'AWD power slide': run(P, 4, 'balance', { surface: 'gravel' }).powerSlide, 'FWD lift slide': run(P, 3, 'balance', { surface: 'gravel' }).liftSlide, '0-100 tarmac/snow': R(avg((i) => run(P, i, 'acceleration').to100)) + '/' + R(avg((i) => run(P, i, 'acceleration', { surface: 'snow' }).to100 || 40)) });
}
for (const r of rows) console.log(Object.entries(r).map(([k, v]) => (k === 'variant' ? '\n' + v + '\n  ' : `${k} ${v}`)).join(' | '));
const P = await load(inst(src)); console.log('\nShare of the turning effort that is artificial (flick, then hold the slide):');
for (const surface of ['tarmac', 'gravel', 'sand', 'snow']) console.log(' ', surface.padEnd(7), P.CARS.map((c, i) => { const v = new P.Vehicle(c, () => ({ h: 0, surface })); v.vz = 19; for (const w of v.wheels) w.w = 19 / c.radius; for (let f = 0; f < 150; f++) v.update({ steer: f < 90 ? 0.8 : -0.2, gas: f < 25 ? 0 : 0.7, brake: 0, hand: f < 22 ? 1 : 0 }, 1 / 60); return `${c.id} ${Math.round((100 * v.tA) / (v.tA + v.tT))}% (+${Math.round(v.pW / 745.7 / 2.5)} bhp carry)`; }).join('  '));
