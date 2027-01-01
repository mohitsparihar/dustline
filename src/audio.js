// Car sounds come from real public-domain recordings (see README); the menu loop is original and synthesised.
import { ENGINES, COAST, SHIFT } from './sounds/engines.js';
import squeal from './sounds/squeal.mp3'; import squeal2 from './sounds/squeal2.mp3'; import gravel from './sounds/gravel.mp3';
// Each car has its own recorded engine. idle/top: engine speed played at rest and at the redline. warm and bite: clean low and high lift in dB.
const VOICE = {
  titli: { idle: 790, top: 6100, warmHz: 160, warm: 1, bite: 0, air: 1, whistle: 0, level: 0.85 }, nawab: { idle: 800, top: 4100, warmHz: 110, warm: 0, bite: 9, air: 0.9, whistle: 0, level: 1 },
  pahadi: { idle: 730, top: 2600, warmHz: 85, warm: 1, bite: 5, air: 0.8, whistle: 0.12, level: 1.05 }, raftaar: { idle: 960, top: 6700, warmHz: 130, warm: 2, bite: 0, air: 1, whistle: 0.3, level: 0.95 }, garuda: { idle: 730, top: 6400, warmHz: 100, warm: 0, bite: 15, air: 1.15, whistle: 0.5, level: 1.1 },
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Maps a car into the racing-game engine note: parked idle, a rev that follows rpm, lift-off, and the shift drop.
export function engineMix(car) {
  const id = car.spec.voice || car.spec.id, v = VOICE[id], gas = car.throttle || 0, red = car.rpm / car.spec.redline, speed = car.speed || 0;
  const parked = gas < 0.12 && speed < 3 && red < 0.28;
  const lift = !parked && gas < 0.18 && speed > 4 && red > 0.2;
  let rpm = v.idle + (v.top - v.idle) * clamp((red - 0.13) / 0.87, 0, 1.03);
  if (parked) rpm = v.idle;
  return { id, rpm, parked, lift, gas, red, shift: car.shift > 0, gear: car.gear | 0 };
}

// Plays a recorded stretch as overlapping grains that walk through the take, so a held note does not restart as a short loop.
class Stretch {
  constructor(ctx, dest) {
    this.ctx = ctx; this.gain = ctx.createGain(); this.gain.gain.value = 1; this.gain.connect(dest);
    this.buf = null; this.rate = 1; this.voices = []; this.next = 0; this.cursor = 0;
  }
  setBuffer(buf) { this.buf = buf; this.next = 0; this.cursor = 0; }
  grain() {
    const fade = Math.min(0.5, Math.max(0.08, this.buf.duration * 0.16));
    const span = Math.max(fade * 2 + 0.12, Math.min(6.4, this.buf.duration - 0.02));
    return { fade, span };
  }
  spawn(now) {
    if (!this.buf) return;
    const start = Math.max(now, this.ctx.currentTime);
    const { fade, span } = this.grain();
    const rate = Math.max(0.35, this.rate);
    let offset = this.cursor;
    if (offset > this.buf.duration - fade - 0.04) offset = 0;
    const dur = Math.min(span, Math.max(fade * 2 + 0.08, (this.buf.duration - offset) / rate - 0.02));
    const src = this.ctx.createBufferSource(); src.buffer = this.buf; src.playbackRate.value = this.rate;
    const g = this.ctx.createGain();
    const inn = Math.min(fade, dur * 0.35);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(1, start + inn);
    g.gain.setValueAtTime(1, start + Math.max(inn, dur - fade));
    g.gain.linearRampToValueAtTime(0.0001, start + dur);
    src.connect(g); g.connect(this.gain);
    src.start(start, offset); src.stop(start + dur + 0.02);
    this.voices.push({ src, g, end: start + dur });
    this.cursor = offset + Math.max(0.04, dur * rate - fade);
    this.next = start + Math.max(0.18, dur - fade);
  }
  tick(now) {
    if (!this.buf) return;
    this.voices = this.voices.filter((v) => v.end > now - 0.05);
    if (this.next < now) this.next = now;
    // Keep the next stretches queued so a hitch does not leave a hole in the note.
    for (let n = 0; n < 3 && this.next < now + 3.2; n++) this.spawn(this.next);
  }
  setRate(rate, t, snap) {
    this.rate = rate;
    for (const v of this.voices) v.src.playbackRate.setTargetAtTime(rate, t, snap ? 0.012 : 0.028);
  }
}

export class Audio {
  constructor(save) { this.save = save; this.ctx = null; }
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running' && !this.paused) this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = (this.ctx = new A()), G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, q, to) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    this.master = G(0.9, comp); this.sfx = G(0, this.master); this.music = G(0, this.master);
    // Engine: longer recorded stretches, crossfaded by revs. Pitch follows the recording.
    this.engG = G(0, this.sfx); this.engLP = F('lowpass', 3000, 0.3, this.engG); this.engBite = F('highshelf', 420, 0.7, this.engLP); this.engWarm = F('lowshelf', 120, 0.7, this.engBite); this.engIn = G(1, this.engWarm); this.sets = {}; this.coasts = {}; this.shifts = {}; this.wob = 0; this.heardGear = null; this.heardRpm = 0;
    this.coastG = G(0, this.engIn); this.shiftG = G(0.7, this.engIn);
    this.sqG = G(0, this.sfx); this.sq2G = G(0, this.sfx); this.grG = G(0, this.sfx); this.grF = F('lowpass', 2600, 0.4, this.grG); this.skG = G(0, this.sfx); this.skF = F('highpass', 900, 0.4, this.skG);
    const decode = (data) => c.decodeAudioData(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    for (const [car, list] of Object.entries(ENGINES)) {
      const set = (this.sets[car] = list.map(([rpm]) => ({ rpm, g: G(0, this.engIn), stretch: null })));
      list.forEach(([, data], i) => decode(data).then((b) => { const st = new Stretch(c, set[i].g); st.setBuffer(b); set[i].stretch = st; }, () => {}));
      const coast = COAST[car];
      if (coast) decode(coast[1]).then((b) => { const st = new Stretch(c, this.coastG); st.setBuffer(b); this.coasts[car] = { rpm: coast[0], stretch: st }; }, () => {});
      const shift = SHIFT[car];
      if (shift) decode(shift[1]).then((b) => { this.shifts[car] = { rpm: shift[0], buf: b }; }, () => {});
    }
    const tyre = (data, dest, done) => decode(data).then((b) => { const st = new Stretch(c, dest); st.setBuffer(b); done(st); }, () => {});
    tyre(squeal, this.sqG, (s) => (this.sq = s)); tyre(squeal2, this.sq2G, (s) => (this.sq2 = s));
    tyre(gravel, this.grF, (s) => { this.gr = s; this.gr.gain.connect(this.skF); });
    // Wind and turbo are simple filtered air
    const b = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = c.createBufferSource(); n.buffer = b; n.loop = true; n.start(); this.wiG = G(0, this.sfx); this.wiF = F('bandpass', 500, 0.5, this.wiG); n.connect(this.wiF); this.tuG = G(0, this.sfx); this.tuF = F('bandpass', 3000, 9, this.tuG); n.connect(this.tuF);
    this.levels(); this.next = c.currentTime + 0.1; this.beat = 0; setInterval(() => this.sched(), 60);
  }
  levels() { if (!this.ctx) return; this.sfx.gain.value = this.save.sound ? 1 : 0; this.music.gain.value = this.save.music ? 0.32 : 0; }
  pause(p) { this.paused = p; if (this.ctx) p ? this.ctx.suspend() : this.ctx.resume(); }
  voice(id) { const v = VOICE[id]; if (this.vid !== id) { this.vid = id; this.engWarm.frequency.value = v.warmHz * 1.6; this.engWarm.gain.value = v.warm; this.engBite.gain.value = v.bite; for (const [k, set] of Object.entries(this.sets)) if (k !== id) for (const l of set) l.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); } return v; }
  drive(car) {
    if (!this.ctx) return; const t = this.ctx.currentTime, s = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k);
    if (!car) { for (const g of [this.engG, this.sqG, this.sq2G, this.grG, this.skG, this.wiG, this.tuG, this.coastG]) s(g.gain, 0, 0.06); this.heardGear = null; return; }
    const mix = engineMix(car), v = this.voice(mix.id), gas = mix.gas, red = mix.red;
    // Real engines never hold a perfectly even note, so the speed wanders very slightly.
    this.wob += (Math.random() - 0.5) * 0.004 - this.wob * 0.12;
    const rpm = mix.rpm * (1 + this.wob), x = Math.log(rpm), set = this.sets[mix.id];
    const falling = this.heardRpm > 0 && rpm < this.heardRpm * 0.92;
    const snap = mix.shift || falling;
    set.forEach((l, i) => {
      if (!l.stretch) return;
      l.stretch.tick(t);
      let w;
      if (mix.parked) w = i === 0 ? 1 : 0;
      else {
        const m = Math.log(l.rpm), a = i ? Math.log(set[i - 1].rpm) : null, b = i < set.length - 1 ? Math.log(set[i + 1].rpm) : null;
        w = x < m ? (a === null ? 1 : (x - a) / (m - a)) : b === null ? 1 : (b - x) / (b - m);
      }
      s(l.g.gain, Math.sin((Math.max(0, Math.min(1, w)) * Math.PI) / 2) * (mix.lift ? 0.42 : 1), snap ? 0.02 : 0.035);
      l.stretch.setRate(Math.max(0.45, Math.min(2.4, rpm / l.rpm)), t, snap);
    });
    const coast = this.coasts[mix.id];
    if (coast && coast.stretch) { coast.stretch.tick(t); coast.stretch.setRate(Math.max(0.5, Math.min(1.8, rpm / coast.rpm)), t, snap); }
    s(this.coastG.gain, mix.lift ? 0.9 : 0, 0.05);
    if (this.heardGear != null && mix.gear > this.heardGear) this.clack(mix, t);
    this.heardGear = mix.gear; this.heardRpm = rpm;
    // Pressing the gas opens the sound up; lifting off brings in the recorded coast and a duller note. A shift cuts the note, then the revs fall.
    s(this.engLP.frequency, (mix.parked ? 1400 : mix.lift ? 1600 + red * 1800 : 1800 + red * 2400 + gas * (2800 + red * 5400)) * v.air, mix.lift ? 0.05 : 0.06);
    s(this.engG.gain, (mix.parked ? 0.4 : 0.42 + gas * 0.5 + red * 0.2) * v.level * (mix.shift ? 0.55 : 1), snap ? 0.02 : 0.04);
    s(this.tuG.gain, v.whistle * car.boost * red * 0.12, 0.12); s(this.tuF.frequency, 1800 + car.boost * red * 4200, 0.1);
    // Lifting off at high revs lets the exhaust pop
    if (this.gas > 0.6 && gas < 0.1 && red > 0.6 && v.whistle >= 0.5) for (let k = 0; k < 3; k++) this.hiss(t + 0.05 + k * 0.07 + Math.random() * 0.05, 0.05, 0.07, 300, this.sfx); this.gas = gas;
    // Tyres: hard ground screeches, loose ground rumbles and sprays
    let hard = 0, soft = 0, wet = 0; for (const w of car.wheels) if (w.grounded) { const L = w.surface, sl = w.slide || 0; if (L === 'track' || L === 'tarmac') hard += sl; else if (L === 'wet' || L === 'broken') { hard += sl * 0.45; soft += sl * 0.4; wet = 1; } else if (L !== 'ice') soft += sl; else hard += sl * 0.2; }
    hard /= 4; soft /= 4; const cry = Math.min(1, Math.max(0, (hard - 2.2) / 6)), on = car.wheels[2].grounded ? 1 : 0, L = car.wheels[2].surface, loose = L === 'track' || L === 'tarmac' ? 0.12 : L === 'wet' ? 0.25 : L === 'ice' ? 0.15 : L === 'snow' ? 0.5 : 1;
    if (this.sq) { this.sq.tick(t); this.sq.setRate(0.86 + Math.min(0.3, car.speed * 0.006) + 0.04, t); }
    if (this.sq2) { this.sq2.tick(t); this.sq2.setRate(0.9 + Math.min(0.22, hard * 0.012), t); }
    if (this.gr) { this.gr.tick(t); this.gr.setRate(0.75 + Math.min(0.55, car.speed * 0.013), t); }
    s(this.sqG.gain, cry ** 1.2 * 1.5, 0.05); s(this.sq2G.gain, Math.min(1, Math.max(0, (hard - 5) / 7)) * 1.1, 0.06);
    s(this.grG.gain, on * loose * Math.min(0.55, car.speed * 0.018), 0.08); s(this.grF.frequency, L === 'snow' ? 900 : 1300 + car.speed * 60, 0.1);
    s(this.engIn.gain, 1 - 0.3 * cry, 0.06); // the engine dips a little while the tyres cry
    s(this.skG.gain, Math.min(0.5, soft * 0.05), 0.05); s(this.wiG.gain, Math.min(0.16, (car.speed / 60) ** 2 * 0.16), 0.2); s(this.wiF.frequency, 350 + car.speed * 14, 0.2);
  }
  clack(mix, t) {
    const sh = this.shifts[mix.id]; if (!sh || !this.ctx) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = sh.buf; src.playbackRate.value = clamp(mix.rpm / sh.rpm, 0.75, 1.35);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.85, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.42, sh.buf.duration));
    src.connect(g); g.connect(this.shiftG); src.start(t); src.stop(t + sh.buf.duration + 0.02);
  }
  tone(f, t, len, vol, type = 'triangle', out = this.sfx, slide = 0) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02); }
  hiss(t, len, vol, hp, out) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = hp; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + len); }
  click() { this.ctx && this.tone(520, this.ctx.currentTime, 0.07, 0.16, 'triangle', this.sfx, 300); }
  score(n) { if (!this.ctx) return; const t = this.ctx.currentTime, f = 392 * 2 ** ((n - 1) / 6); this.tone(f, t, 0.14, 0.2, 'triangle'); this.tone(f * 1.5, t + 0.09, 0.28, 0.2, 'triangle'); }
  count(go) { this.ctx && this.tone(go ? 880 : 440, this.ctx.currentTime, go ? 0.5 : 0.16, 0.25, 'square'); }
  // Coming down on the wheels: a low thump, lower and longer for a heavy car, with grit on loose ground.
  land(v, mass = 1100, loose = 0) { if (!this.ctx) return; const t = this.ctx.currentTime, h = Math.max(0.6, Math.min(1.7, mass / 1150)), n = Math.min(1, v); this.tone(118 / Math.sqrt(h), t, 0.16 + 0.12 * h, 0.2 + 0.4 * n, 'sine', this.sfx, 34); this.tone(210 / h, t + 0.012, 0.07, 0.1 * n, 'triangle', this.sfx, 90); this.hiss(t, 0.08 + 0.14 * loose, (0.08 + 0.2 * loose) * n, loose ? 700 : 1500, this.sfx); if (n > 0.45) this.tone(74 / Math.sqrt(h), t + 0.2, 0.14, 0.12 * n, 'sine', this.sfx, 40); }
  thud(v) { if (!this.ctx) return; const t = this.ctx.currentTime; this.tone(110, t, 0.18, Math.min(0.6, v * 0.08), 'sine', this.sfx, 40); this.hiss(t, 0.1, Math.min(0.3, v * 0.04), 900, this.sfx); }
  sched() {
    const c = this.ctx; if (c.state !== 'running') { this.next = c.currentTime + 0.1; return; }
    const on = this.wantMusic && this.save.music; if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.18) {
      if (on) {
        const b = this.beat % 64, bar = b >> 4, q = b % 16, t = this.next, root = [50, 46, 53, 48][bar], hz = (m) => 440 * 2 ** ((m - 69) / 12), M = this.music;
        if ([0, 3, 6, 10, 13].includes(q)) this.tone(hz(root - 12 + (q === 10 ? 7 : q === 13 ? 10 : 0)), t, 0.2, 0.5, 'triangle', M);
        if (q === 0 || q === 8 || q === 11) this.tone(130, t, 0.13, 0.7, 'sine', M, 42);
        if (q === 4 || q === 12) this.hiss(t, 0.11, 0.22, 1800, M);
        if (q % 2 === 0) this.hiss(t, 0.03, q % 4 === 2 ? 0.14 : 0.06, 7500, M);
        const chord = [[0, 3, 7, 14], [0, 4, 9, 11], [0, 4, 7, 14], [0, 5, 7, 9]][bar], k = [0, -1, 2, 3, -1, 1, -1, 2, 0, -1, 3, -1, 2, 1, -1, 3][q]; if (k >= 0) this.tone(hz(root + 12 + chord[k]), t, 0.26, 0.12, 'square', M);
        if (q === 0) chord.forEach((n) => this.tone(hz(root + 12 + n), t, 1.7, 0.07, 'sawtooth', M));
      }
      this.beat++; this.next += 60 / 104 / 4;
    }
  }
}
