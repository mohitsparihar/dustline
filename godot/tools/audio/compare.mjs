// Compares recorded output of the Godot port with the original Web Audio code.
// Usage: node tools/audio/compare.mjs /path/to/dustline <work_dir> [live|baked ...]
// Needs Chrome and a display for Godot's movie writer (use xvfb-run on servers).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './browser.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..');
const [game, workArg, ...modes] = process.argv.slice(2), work = resolve(workArg);
const list = JSON.parse(readFileSync(join(here, 'scenarios.json'), 'utf8'));
const R = 48000, N = 4096, EDGES = [40, 80, 160, 320, 640, 1280, 2560, 5120, 10240];

const ref = join(work, 'ref');
if (!existsSync(join(ref, list.at(-1).name + '.f32'))) {
  mkdirSync(ref, { recursive: true });
  const o = await run(join(game, 'src'), join(here, 'reference.mjs'), { '/scenarios.json': list });
  for (const [k, v] of Object.entries(o)) writeFileSync(join(ref, k + '.f32'), Buffer.from(v.buffer));
}
const read = (f) => { const b = readFileSync(f); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

function power(re, im) {
  for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
    const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + len / 2, tr = re[q] * c - im[q] * s, ti = re[q] * s + im[q] * c;
    re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
  }
}
const db = (p) => 10 * Math.log10(p + 1e-14);
function measure(x, s) {
  const y = s.call && s.call !== 'music' ? x.subarray(Math.round(0.4 * R), Math.round(1.4 * R)) : x.subarray(R, Math.round((s.dur - 0.1) * R));
  let e = 0, pk = 0; for (const v of y) { e += v * v; pk = Math.max(pk, Math.abs(v)); }
  const bands = new Float64Array(EDGES.length - 1); let frames = 0, cw = 0, cs = 0;
  for (let o = 0; o + N <= y.length; o += N / 2) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = y[o + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    power(re, im); frames++;
    for (let k = 1; k < N / 2; k++) {
      const f = (k * R) / N, p = re[k] ** 2 + im[k] ** 2;
      cw += p * Math.log(f); cs += p;
      for (let b = 0; b < bands.length; b++) if (f >= EDGES[b] && f < EDGES[b + 1]) { bands[b] += p; break; }
    }
  }
  return { rms: db(e / y.length), peak: pk, centre: Math.exp(cw / cs), bands: Array.from(bands, (b) => db(b / frames)) };
}

const base = Object.fromEntries(list.map((s) => [s.name, measure(read(join(ref, s.name + '.f32')), s)]));
for (const mode of modes.length ? modes : ['live', 'baked']) {
  const dir = join(work, mode);
  if (!existsSync(join(dir, list.at(-1).name + '.f32'))) {
    mkdirSync(dir, { recursive: true });
    execFileSync(process.env.GODOT || 'godot', ['--path', root, '--rendering-driver', 'opengl3', '--write-movie', join(work, 'movie.avi'), '--fixed-fps', '60', '--disable-vsync', '-s', 'res://tools/audio/record.gd', '--', dir, mode], { stdio: 'ignore' });
  }
  console.log(`\n== ${mode}: Godot minus original ==\n${'scenario'.padEnd(18)} ref dB  diff dB  centroid ref/godot  band err  bands ${EDGES.slice(0, -1).join(' ')}`);
  let sum = 0, worst = 0, bsum = 0;
  for (const s of list) {
    const a = base[s.name], b = measure(read(join(dir, s.name + '.f32')), s), d = b.rms - a.rms, top = Math.max(...a.bands);
    // Only bands within 25 dB of the loudest count towards the spectral error.
    const diffs = a.bands.map((v, i) => (v > top - 25 ? b.bands[i] - v : null)), used = diffs.filter((v) => v !== null);
    const err = used.reduce((t, v) => t + Math.abs(v), 0) / used.length;
    sum += Math.abs(d); bsum += err; worst = Math.max(worst, Math.abs(d));
    console.log(`${s.name.padEnd(18)} ${a.rms.toFixed(1).padStart(6)} ${d.toFixed(1).padStart(7)}  ${a.centre.toFixed(0).padStart(8)}/${b.centre.toFixed(0).padEnd(8)} ${err.toFixed(1).padStart(8)}  ${diffs.map((v) => (v === null ? '.' : v.toFixed(1)).padStart(5)).join('')}`);
  }
  console.log(`mean |level diff| ${(sum / list.length).toFixed(2)} dB, worst ${worst.toFixed(2)} dB, mean band error ${(bsum / list.length).toFixed(2)} dB`);
}
