// Car sounds come from real public-domain recordings (see README); the menu loop is original and synthesised.
import { ENGINES } from './sounds/engines.js';
import squeal from './sounds/squeal.wav'; import squeal2 from './sounds/squeal2.wav'; import gravel from './sounds/gravel.wav';
// Each car has its own recorded engine. idle/top: engine speed played at rest and at the redline. warm and bite: clean low and high lift in dB.
const VOICE = {
  titli: { idle: 850, top: 6100, warmHz: 160, warm: 1, bite: 0, air: 1, whistle: 0, level: 0.85 }, nawab: { idle: 1000, top: 4100, warmHz: 110, warm: 0, bite: 9, air: 0.9, whistle: 0, level: 1 },
  pahadi: { idle: 740, top: 2600, warmHz: 85, warm: 1, bite: 5, air: 0.8, whistle: 0.12, level: 1.05 }, raftaar: { idle: 1150, top: 6700, warmHz: 130, warm: 2, bite: 0, air: 1, whistle: 0.3, level: 0.95 }, garuda: { idle: 850, top: 6400, warmHz: 100, warm: 0, bite: 15, air: 1.15, whistle: 0.5, level: 1.1 },
};
export class Audio {
  constructor(save) { this.save = save; this.ctx = null; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.paused) this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = (this.ctx = new A()), G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, q, to) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    this.master = G(0.9, comp); this.sfx = G(0, this.master); this.music = G(0, this.master);
    // Engine: real loops crossfaded by revs, then only a gentle tone control. No distortion.
    this.engG = G(0, this.sfx); this.engLP = F('lowpass', 3000, 0.3, this.engG); this.engBite = F('highshelf', 420, 0.7, this.engLP); this.engWarm = F('lowshelf', 120, 0.7, this.engBite); this.engIn = G(1, this.engWarm); this.sets = {}; this.wob = 0;
    this.sqG = G(0, this.sfx); this.sq2G = G(0, this.sfx); this.grG = G(0, this.sfx); this.grF = F('lowpass', 2600, 0.4, this.grG); this.skG = G(0, this.sfx); this.skF = F('highpass', 900, 0.4, this.skG);
    const loop = (data, to, done) => c.decodeAudioData(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)).then((b) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(0, Math.random() * b.duration); done(s); }, () => {});
    for (const [car, list] of Object.entries(ENGINES)) { const set = (this.sets[car] = list.map(([rpm]) => ({ rpm, g: G(0, this.engIn), s: null }))); list.forEach(([, data], i) => loop(data, set[i].g, (n) => (set[i].s = n))); }
    loop(squeal, this.sqG, (s) => (this.sq = s)); loop(squeal2, this.sq2G, (s) => (this.sq2 = s)); loop(gravel, this.grF, (s) => { this.gr = s; s.connect(this.skF); });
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
    if (!car) { for (const g of [this.engG, this.sqG, this.sq2G, this.grG, this.skG, this.wiG, this.tuG]) s(g.gain, 0, 0.06); return; }
    const v = this.voice(car.spec.id), gas = car.throttle, red = car.rpm / car.spec.redline;
    // Real engines never hold a perfectly even note, so the speed wanders very slightly.
    this.wob += (Math.random() - 0.5) * 0.004 - this.wob * 0.12; const rpm = (v.idle + (v.top - v.idle) * Math.max(0, Math.min(1.03, (red - 0.13) / 0.87))) * (1 + this.wob), x = Math.log(rpm), set = this.sets[car.spec.id];
    set.forEach((l, i) => { if (!l.s) return; const m = Math.log(l.rpm), a = i ? Math.log(set[i - 1].rpm) : null, b = i < set.length - 1 ? Math.log(set[i + 1].rpm) : null; const w = x < m ? (a === null ? 1 : (x - a) / (m - a)) : b === null ? 1 : (b - x) / (b - m); s(l.g.gain, Math.sin((Math.max(0, Math.min(1, w)) * Math.PI) / 2), 0.035); s(l.s.playbackRate, Math.max(0.35, Math.min(2.2, rpm / l.rpm)), 0.03); });
    // Pressing the gas opens the sound up; lifting off makes it duller and quieter, as from inside a real car.
    s(this.engLP.frequency, (1500 + red * 2200 + gas * (2600 + red * 5200)) * v.air, 0.07); s(this.engG.gain, (0.46 + gas * 0.46 + red * 0.16) * v.level * (car.shift > 0 ? 0.6 : 1), 0.04);
    s(this.tuG.gain, v.whistle * car.boost * red * 0.12, 0.12); s(this.tuF.frequency, 1800 + car.boost * red * 4200, 0.1);
    // Lifting off at high revs lets the exhaust pop
    if (this.gas > 0.6 && gas < 0.1 && red > 0.6 && v.whistle >= 0.5) for (let k = 0; k < 3; k++) this.hiss(t + 0.05 + k * 0.07 + Math.random() * 0.05, 0.05, 0.07, 300, this.sfx); this.gas = gas;
    // Tyres: hard ground screeches, loose ground rumbles and sprays
    let hard = 0, soft = 0, wet = 0; for (const w of car.wheels) if (w.grounded) { const L = w.surface, sl = w.slide || 0; if (L === 'track' || L === 'tarmac') hard += sl; else if (L === 'wet' || L === 'broken') { hard += sl * 0.45; soft += sl * 0.4; wet = 1; } else if (L !== 'ice') soft += sl; else hard += sl * 0.2; }
    hard /= 4; soft /= 4; const cry = Math.min(1, Math.max(0, (hard - 2.2) / 6)), on = car.wheels[2].grounded ? 1 : 0, L = car.wheels[2].surface, loose = L === 'track' || L === 'tarmac' ? 0.12 : L === 'wet' ? 0.25 : L === 'ice' ? 0.15 : L === 'snow' ? 0.5 : 1;
    s(this.sqG.gain, cry ** 1.2 * 1.5, 0.05); s(this.sq2G.gain, Math.min(1, Math.max(0, (hard - 5) / 7)) * 1.1, 0.06); if (this.sq) s(this.sq.playbackRate, 0.86 + Math.min(0.3, car.speed * 0.006) + 0.04, 0.08); if (this.sq2) s(this.sq2.playbackRate, 0.9 + Math.min(0.22, hard * 0.012), 0.08);
    s(this.grG.gain, on * loose * Math.min(0.55, car.speed * 0.018), 0.08); s(this.grF.frequency, L === 'snow' ? 900 : 1300 + car.speed * 60, 0.1); if (this.gr) s(this.gr.playbackRate, 0.75 + Math.min(0.55, car.speed * 0.013), 0.1);
    s(this.engIn.gain, 1 - 0.3 * cry, 0.06); // the engine dips a little while the tyres cry
    s(this.skG.gain, Math.min(0.5, soft * 0.05), 0.05); s(this.wiG.gain, Math.min(0.16, (car.speed / 60) ** 2 * 0.16), 0.2); s(this.wiF.frequency, 350 + car.speed * 14, 0.2);
  }
  tone(f, t, len, vol, type = 'triangle', out = this.sfx, slide = 0) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02); }
  hiss(t, len, vol, hp, out) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = hp; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + len); }
  click() { this.ctx && this.tone(520, this.ctx.currentTime, 0.07, 0.16, 'triangle', this.sfx, 300); }
  score(n) { if (!this.ctx) return; const t = this.ctx.currentTime, f = 392 * 2 ** ((n - 1) / 6); this.tone(f, t, 0.14, 0.2, 'triangle'); this.tone(f * 1.5, t + 0.09, 0.28, 0.2, 'triangle'); }
  count(go) { this.ctx && this.tone(go ? 880 : 440, this.ctx.currentTime, go ? 0.5 : 0.16, 0.25, 'square'); }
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
