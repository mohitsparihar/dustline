// Browsers refuse sound values that are not real numbers, and the refusal loses that whole frame. Found on a phone: a frame can
// be drawn before a new car has taken its first physics step.
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
import * as NEW from '../src/physics.js'; import * as OLD from '../src/legacy/physics33.js';
registerHooks({ load: (url, ctx, next) => (/\.(wav|mp3|ogg|m4a|webm)$/.test(url) ? { format: 'module', source: 'export default new Uint8Array(8)', shortCircuit: true } : next(url, ctx)) });
const { Audio, engineMix } = await import('../src/audio.js');
const num = (v) => { if (!Number.isFinite(v)) throw new TypeError('The provided float value is non-finite.'); };
const param = () => ({ value: 0, setTargetAtTime: (v) => num(v), setValueAtTime: (v) => num(v), linearRampToValueAtTime: (v) => num(v), exponentialRampToValueAtTime: (v) => num(v) });
const node = () => ({ gain: param(), frequency: param(), Q: param(), threshold: param(), ratio: param(), playbackRate: param(), connect() {}, start() {}, stop() {} });
class Ctx { constructor() { this.currentTime = 1; this.sampleRate = 100; this.state = 'running'; this.destination = {}; } createGain() { return node(); } createBiquadFilter() { return node(); } createDynamicsCompressor() { return node(); } createBufferSource() { return node(); } createOscillator() { return node(); } createBuffer() { return { getChannelData: () => new Float32Array(200) }; } decodeAudioData() { return Promise.resolve({ duration: 1 }); } }
const sound = async () => { const real = globalThis.setInterval; globalThis.window = { AudioContext: Ctx }; globalThis.setInterval = () => 0; const a = new Audio({ sound: true, music: false }); a.unlock(); globalThis.setInterval = real; await new Promise((r) => setTimeout(r, 5)); return a; };
const flat = () => ({ h: 0, s: 'gravel', nx: 0, ny: 1, nz: 0 });
for (const [name, P, modes] of [['3.3', OLD, [undefined]], ['3.4', NEW, Object.values(NEW.HANDLING)]]) test(`${name}: a car that has not moved yet makes valid sound`, async () => { const a = await sound(); for (const how of modes) for (const spec of P.CARS) { const c = new P.Vehicle(spec, flat, 0, how); c.reset(0, 0, 0); assert.doesNotThrow(() => a.drive(c), spec.id); c.launch(0, 0, 0, 9); assert.doesNotThrow(() => a.drive(c), `${spec.id} after a reset`); } });
test('idle, a rev and a gear shift are different engine notes', () => {
  const car = (rpm, throttle, speed, shift = 0, gear = 1) => ({ spec: { id: 'titli', redline: 6600 }, rpm, throttle, speed, shift, gear });
  const idle = engineMix(car(860, 0, 0)), rev = engineMix(car(5200, 1, 18)), drop = engineMix(car(3400, 1, 22, 0.1, 2)), lift = engineMix(car(4800, 0, 20));
  assert.equal(idle.parked, true); assert.ok(idle.rpm < 900);
  assert.equal(rev.parked, false); assert.ok(rev.rpm > idle.rpm * 2.4);
  assert.ok(drop.rpm < rev.rpm * 0.75); assert.equal(drop.shift, true);
  assert.equal(lift.lift, true); assert.equal(rev.lift, false);
});
