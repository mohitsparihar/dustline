// Drift mode through the real on-screen pedals, one right thumb and tilt or the wheel for steering: node tools/lab/thumbs.mjs
import * as P from '../../src/physics.js'; import { rig } from './scenarios.mjs';
const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const el = (extra = {}) => ({ on: {}, dataset: {}, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} }, setPointerCapture() {}, addEventListener(n, f) { this.on[n] = f; }, ...extra });
const RECT = { hand: box(650, 100, 84, 70), brake: box(648, 210, 86, 164), gas: box(742, 171, 96, 203) }; // a phone screen 844 wide
let Input;
export async function thumbs(save = {}) {
  const btns = Object.keys(RECT).map((p) => el({ dataset: { p }, getBoundingClientRect: () => RECT[p] })), zone = el({ querySelectorAll: () => btns }), pad = el(), all = { pedals: zone, steer: pad, wheel: el({ getBoundingClientRect: () => box(0, 0, 200, 200) }), wheelart: el() };
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { getElementById: (n) => all[n], addEventListener() {} } });
  Input ||= (await import('../../src/input.js')).Input;
  const input = new Input({ tilt: true, tiltSens: 5, tiltDead: 2, tiltSmooth: 4, tiltCentre: 0, wheelSens: 5, pedal: 7, analog: true, ...save }); let down = false, tilt = 0;
  globalThis.DustlineTilt = { angle: () => tilt };
  // at: 0 the bottom of the pedal, 1 the top. The thumb takes about a tenth of a second to hop between pedals.
  const put = (p, at) => { const r = RECT[p], e = { pointerId: 1, clientX: r.left + r.width / 2, clientY: r.bottom - r.height * at, preventDefault() {} }; zone.on[down ? 'pointermove' : 'pointerdown'](e); down = true; };
  const lift = () => { if (down) zone.on.pointerup({ pointerId: 1 }); down = false; };
  return { input, put, lift, tilt: (d) => { tilt = d; } };
}
// Steps: [seconds, pedal or null, tilt in degrees]
export const MOVES = {
  Handbrake: { v: 18, steps: [[0.8, 'gas', 0], [0.25, 'hand', 16], [0.12, null, 18], [0.6, 'gas', 18]] },
  'Brake tap': { v: 22, steps: [[0.8, 'gas', 0], [0.1, null, 18], [0.25, 'brake', 22], [0.1, null, 22], [0.6, 'gas', 22]] },
  'Lift-off': { v: 24, steps: [[1.2, 'gas', 0], [0.4, null, 24], [0.6, 'gas', 24]] },
  Flick: { v: 22, steps: [[1.5, 'gas', 0], [0.6, 'gas', -22], [0.7, 'gas', 24]] },
};
export async function move(how, car, at, save, mode = 'drift') {
  const h = await thumbs(save), r = rig(P, car, { how: mode, v: MOVES[how].v }); h.input.drift = true; let got = '';
  for (const [sec, pedal, deg] of MOVES[how].steps) { h.tilt(deg); if (pedal) h.put(pedal, at); else h.lift(); r.go(sec, () => h.input.read(1 / 60), () => { if (r.c.slide.mode === 1) got = r.c.slide.how; }); }
  // and is it still going a second later with the thumb where it was?
  r.go(1, () => h.input.read(1 / 60)); return got === how ? (r.c.slide.mode === 1 && Math.abs(r.slip()) > 10 ? 2 : 1) : 0;
}
if (process.argv[1].endsWith('thumbs.mjs')) for (const how of Object.keys(MOVES)) { const out = []; for (const at of [0.35, 0.5, 0.65, 0.8, 0.95]) { let n = 0, held = 0; for (let c = 0; c < P.CARS.length; c++) { const q = await move(how, c, at); if (q) n++; if (q === 2) held++; } out.push(`thumb ${at * 100}%: ${n}/8 start, ${held} held`); } console.log(how.padEnd(10), out.join(' | ')); }
