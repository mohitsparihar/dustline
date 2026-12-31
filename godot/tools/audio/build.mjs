// Builds every audio asset and scripts/audio_bank.gd.
// Usage: node tools/audio/build.mjs /path/to/dustline   (needs Node 18+, Chrome and ffmpeg)
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './browser.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..');
const src = join(process.argv[2] || '.', 'src'), sounds = join(src, 'sounds');
const out = join(root, 'assets', 'audio');
for (const d of ['rec', 'synth', 'baked']) { rmSync(join(out, d), { recursive: true, force: true }); mkdirSync(join(out, d), { recursive: true }); }
mkdirSync(join(root, 'scripts'), { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'dl-audio-'));

// ---- tables from the original source ----
const audioJs = readFileSync(join(src, 'audio.js'), 'utf8'), engJs = readFileSync(join(sounds, 'engines.js'), 'utf8');
const VOICE = new Function(`return ${audioJs.match(/const VOICE = (\{[\s\S]*?\n\});/)[1]}`)();
const table = (name) => new Function(`with (new Proxy({}, { has: () => true, get: (_, k) => (k === Symbol.unscopables ? undefined : k) })) return ${engJs.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`))[1]}`)();
const ENGINES = table('ENGINES'), COAST = table('COAST');

const CFG = { scores: 7, pops: 4, masses: [0.6, 1.0, 1.22, 1.7], loose: [0, 0.5, 1], landRef: 0.7 };
const WIND = { f: 600, q: 0.5, rate: 32000 }, TURBO = { f: 3200, q: 9, rate: 32000 };
const GRAVEL = [900, 1800, 3600], SKID = 880;
const REC = 22050;

// ---- io ----
function decode(file, rate = REC) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}
const peak = (x) => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); return p; };
// Writes an Ogg file scaled to a healthy peak and returns the gain that restores the original level.
function ogg(name, x, rate, q = 3, outRate = rate) {
  const g = Math.max(peak(x), 1e-6) / 0.7, y = x.map((v) => v / g), f = join(tmp, 'a.f32');
  writeFileSync(f, Buffer.from(y.buffer));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', f, '-ar', String(outRate), '-c:a', 'libvorbis', '-q:a', String(q), '-fflags', '+bitexact', join(out, name + '.ogg')]);
  return +g.toPrecision(5);
}

// ---- Web Audio biquads ----
function biquad(type, f, q, gainDb, rate) {
  f = Math.min(f, rate * 0.499);
  const w = (2 * Math.PI * f) / rate, c = Math.cos(w), s = Math.sin(w), A = 10 ** (gainDb / 40);
  let b, a;
  if (type === 'lowpass') { const al = s / (2 * 10 ** (q / 20)); b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + al, -2 * c, 1 - al]; }
  else if (type === 'highpass') { const al = s / (2 * 10 ** (q / 20)); b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]; }
  else if (type === 'bandpass') { const al = s / (2 * q); b = [al, 0, -al]; a = [1 + al, -2 * c, 1 - al]; }
  else if (type === 'lowshelf') { const k = s * Math.SQRT2 * Math.sqrt(A); b = [A * (A + 1 - (A - 1) * c + k), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - k)]; a = [A + 1 + (A - 1) * c + k, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - k]; }
  else if (type === 'highshelf') { const k = s * Math.SQRT2 * Math.sqrt(A); b = [A * (A + 1 + (A - 1) * c + k), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - k)]; a = [A + 1 - (A - 1) * c + k, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - k]; }
  return { b: b.map((v) => v / a[0]), a: [a[1] / a[0], a[2] / a[0]] };
}
function filter(x, { b, a }) {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
function mag({ b, a }, f, rate) {
  const w = (2 * Math.PI * f) / rate, re = (k) => k[0] + k[1] * Math.cos(w) + k[2] * Math.cos(2 * w), im = (k) => -k[1] * Math.sin(w) - k[2] * Math.sin(2 * w), A = [1, ...a];
  return Math.hypot(re(b), im(b)) / Math.hypot(re(A), im(A));
}

// ---- perfectly periodic filtered noise ----
let rs = 99; const rnd = () => ((rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296);
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
// White noise of variance 1/3 at 48 kHz (as in the original) through a bandpass, shaped in the frequency domain.
function noiseLoop({ f, q, rate }, n = 1 << 17) {
  const H = biquad('bandpass', f, q, 0, 48000), re = new Float64Array(n), im = new Float64Array(n);
  const amp = Math.sqrt((n * (1 / 3) * rate) / 48000 / 2);
  for (let k = 1; k < n / 2; k++) {
    const m = mag(H, (k * rate) / n, 48000) * amp, r = Math.sqrt(-2 * Math.log(1 - rnd())), t = 2 * Math.PI * rnd();
    re[k] = m * r * Math.cos(t); im[k] = m * r * Math.sin(t); re[n - k] = re[k]; im[n - k] = -im[k];
  }
  fft(re, im);
  return Float32Array.from(re, (v) => v / n);
}

// ---- recordings ----
for (const f of readdirSync(sounds)) if (f.endsWith('.mp3')) copyFileSync(join(sounds, f), join(out, 'rec', f));

// ---- synth ----
const S = await run(src, join(here, 'synth.mjs'), { '/cfg.json': CFG });
const gains = {};
for (const [name, x] of Object.entries(S)) {
  const low = /^(thump|knock)/.test(name);
  gains[name] = name === 'music' ? ogg('synth/music', x, 48000, 4, 44100) : ogg('synth/' + name, x, 48000, 4, low ? 16000 : /^(pop|grit|thud)/.test(name) ? 48000 : 32000);
}
gains.wind = ogg('synth/wind', noiseLoop(WIND), WIND.rate, 3);
gains.turbo = ogg('synth/turbo', noiseLoop(TURBO), TURBO.rate, 3);

// ---- baked filter variants for sample playback (web) ----
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cut = (v, red, gas) => (1500 + red * 2200 + gas * (2600 + red * 5200)) * v.air;
const MAXLEN = 8.2; // keeps the full 6.4 s stretch length while bounding decode cost on web
function trim(x) {
  if (x.length <= MAXLEN * REC) return x;
  const y = x.slice(0, MAXLEN * REC), n = Math.round(0.012 * REC);
  for (let i = 0; i < n; i++) y[y.length - 1 - i] *= i / n;
  return y;
}
function bake(name, x, v, r0, anchors) {
  let y = filter(x, biquad('lowshelf', (v.warmHz * 1.6) / r0, 0, v.warm, REC));
  y = filter(y, biquad('highshelf', 420 / r0, 0, v.bite, REC));
  return anchors.map((c, i) => [Math.round(c), ogg(`baked/${name}_${i}`, filter(y, biquad('lowpass', c, 0.3, 0, REC)), REC, 3)]);
}
const baked = {};
for (const [car, list] of Object.entries(ENGINES)) {
  const v = VOICE[car];
  const rpmAt = (red) => v.idle + (v.top - v.idle) * clamp((red - 0.13) / 0.87, 0, 1.03);
  const sample = (fn) => { const pts = []; for (let red = 0.13; red <= 1.03; red += 0.01) { const p = fn(red, rpmAt(red)); if (p && p.w > 0.05) pts.push(p); } return pts; };
  const plan = (pts, g0, g1) => {
    let sw = 0, sr = 0, slo = 0, shi = 0;
    for (const p of pts) { sw += p.w; sr += p.w * Math.log(p.r); slo += p.w * Math.log(cut(v, p.red, g0) / p.r); shi += p.w * Math.log(cut(v, p.red, g1) / p.r); }
    return { r0: Math.exp(sr / sw), lo: Math.exp(slo / sw), hi: Math.min(Math.exp(shi / sw), 10000) };
  };
  list.forEach(([rpm, name], i) => {
    const pts = sample((red, e) => {
      const x = Math.log(e), m = Math.log(rpm), a = i ? Math.log(list[i - 1][0]) : null, b = i < list.length - 1 ? Math.log(list[i + 1][0]) : null;
      const w = x < m ? (a === null ? 1 : (x - a) / (m - a)) : b === null ? 1 : (b - x) / (b - m);
      return { red, r: clamp(e / rpm, 0.35, 2.2), w: Math.sin((clamp(w, 0, 1) * Math.PI) / 2) ** 2 };
    });
    const p = plan(pts, 0, 1);
    baked[name] = bake(name, trim(decode(join(sounds, name + '.mp3'))), v, p.r0, [p.lo, p.hi]);
  });
  const [rpm, name] = COAST[car];
  const pts = sample((red, e) => ({ red, r: clamp(e / rpm, 0.45, 1.8), w: clamp((red - 0.18) / 0.35, 0, 1) }));
  const p = plan(pts, 0, 0.2);
  baked[name] = bake(name, trim(decode(join(sounds, name + '.mp3'))), v, p.r0, [p.lo * 1.2]);
}
{
  const x = trim(decode(join(sounds, 'gravel.mp3')));
  baked.gravel = GRAVEL.map((c, i) => [c, ogg(`baked/gravel_${i}`, filter(x, biquad('lowpass', c, 0.4, 0, REC)), REC, 3)]);
  baked.skid = [[SKID, ogg('baked/skid_0', filter(x, biquad('highpass', SKID, 0.4, 0, REC)), REC, 3)]];
}

// ---- bank ----
const gd = (o) => JSON.stringify(o);
const lines = (o) => '{\n' + Object.entries(o).map(([k, v]) => `\t"${k}": ${gd(v)},`).join('\n') + '\n}';
writeFileSync(join(root, 'scripts', 'audio_bank.gd'), `# Generated by tools/audio/build.mjs. Do not edit.
extends RefCounted

const VOICE := ${lines(VOICE)}
const ENGINES := ${lines(ENGINES)}
const COAST := ${lines(COAST)}

const SCORES := ${CFG.scores}
const POPS := ${CFG.pops}
const MASSES := ${gd(CFG.masses)}
const LOOSE := ${gd(CFG.loose)}
const LAND_REF := ${CFG.landRef}
const WIND_HZ := ${WIND.f.toFixed(1)}
const TURBO_HZ := ${TURBO.f.toFixed(1)}

# Gain that restores each normalised synth file to its original level.
const GAIN := ${lines(gains)}

# Pre-filtered copies for sample playback: [lowpass/highpass cutoff in source Hz, gain].
const BAKED := ${lines(baked)}
`);
rmSync(tmp, { recursive: true, force: true });
let total = 0;
for (const d of ['rec', 'synth', 'baked']) { const n = readdirSync(join(out, d)).reduce((s, f) => s + statSync(join(out, d, f)).size, 0); total += n; console.log(d, (n / 1e6).toFixed(2), 'MB'); }
console.log('total', (total / 1e6).toFixed(2), 'MB');
