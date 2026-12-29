// Cuts steady holds from the existing CC0 recordings (freesound.org, see README).
// Pitch is left as recorded. Playback crossfades overlapping stretches instead of short loops.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const R = 32000, OUT = 22050, tmp = mkdtempSync(join(tmpdir(), 'snd-'));

function load(id) {
  const w = join(tmp, id + '.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `tools/raw/sounds/${id}.mp3`, '-ac', '1', '-ar', String(R), '-c:a', 'pcm_s16le', w]);
  const b = readFileSync(w);
  let o = 12;
  while (b.toString('latin1', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4);
  const n = Math.min(b.readUInt32LE(o + 4), b.length - o - 8) >> 1, a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = b.readInt16LE(o + 8 + i * 2) / 32768;
  return a;
}

function save(name, a, rms = 0.18) {
  const n = Math.round((a.length * OUT) / R), o = new Float32Array(n);
  let e = 0;
  for (let i = 0; i < n; i++) {
    const p = (i * a.length) / n, k = Math.floor(p), f = p - k;
    o[i] = a[k] * (1 - f) + a[Math.min(a.length - 1, k + 1)] * f;
    e += o[i] * o[i];
  }
  const g = rms / Math.sqrt(e / n + 1e-12);
  let pk = 0;
  for (let i = 0; i < n; i++) { o[i] = Math.tanh(o[i] * g); pk = Math.max(pk, Math.abs(o[i])); }
  // Short fades so a stretch can start and stop without a click. The body keeps the recorded pitch.
  const fade = Math.min(Math.round(0.012 * OUT), Math.floor(n / 8));
  for (let i = 0; i < fade; i++) { const t = i / fade; o[i] *= t; o[n - 1 - i] *= t; }
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(OUT, 24); b.writeUInt32LE(OUT * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, o[i])) * 32000), 44 + i * 2);
  const w = join(tmp, `out-${name}.wav`), out = `src/sounds/${name}.mp3`; writeFileSync(w, b);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', w, '-c:a', 'libmp3lame', '-b:a', '64k', out]); // a fifth of the size, tone kept within 1 dB
  console.log(name, (n / OUT).toFixed(2) + 's', (readFileSync(out).length / 1024).toFixed(0) + ' KB', 'peak', pk.toFixed(2));
}

function cut(a, t0, t1) {
  const s = Math.max(0, Math.round(t0 * R)), e = Math.min(a.length, Math.round(t1 * R));
  return a.slice(s, e);
}

// Steady recorded holds, pitch left as recorded. rpm is the measured note of that hold.
// A layer is only as long as the recording holds that note, so a short high rev stays a short stretch.
const ENGINES = {
  titli: { file: '141240', layers: [[0.40, 3.40, 790], [56.2, 70.4, 2490], [40.20, 41.40, 4030], [7.15, 8.35, 6320]], coast: [50.0, 56.0, 3600], shift: [4.62, 5.18, 3600] },
  nawab: { file: '433584', layers: [[18.20, 19.15, 800], [2.40, 10.20, 1430], [13.55, 15.05, 2790]], coast: [16.90, 18.35, 1500] },
  pahadi: { file: '379914', layers: [[29.50, 31.85, 730], [27.00, 28.85, 1520], [47.50, 65.40, 2740]], coast: [32.05, 34.10, 1100] },
  raftaar: { file: '18620', layers: [[1.10, 2.55, 960], [3.30, 5.50, 2000], [17.20, 18.45, 4710], [24.70, 27.40, 5780]], coast: [28.30, 32.30, 1400] },
  garuda: { file: '273334', layers: [[0.80, 6.80, 730], [16.95, 18.30, 2910], [23.40, 24.40, 3750]], coast: [26.15, 27.35, 2100] },
};

const meta = {};
for (const [car, E] of Object.entries(ENGINES)) {
  const a = load(E.file);
  meta[car] = { layers: [], coast: null };
  E.layers.forEach(([t0, t1, rpm], n) => {
    save(`${car}${n}`, cut(a, t0, t1), 0.18);
    meta[car].layers.push(rpm);
    console.log('  ', car, n, t0, t1, 'rpm', rpm, 'dur', (t1 - t0).toFixed(2));
  });
  save(`${car}c`, cut(a, E.coast[0], E.coast[1]), 0.16);
  meta[car].coast = E.coast[2];
  console.log('  ', car, 'coast', E.coast[0], E.coast[1], 'rpm', E.coast[2]);
  if (E.shift) {
    save(`${car}s`, cut(a, E.shift[0], E.shift[1]), 0.2);
    meta[car].shift = E.shift[2];
    console.log('  ', car, 'shift', E.shift[0], E.shift[1], 'rpm', E.shift[2]);
  }
}

const layerNames = Object.entries(meta).flatMap(([c, m]) => m.layers.map((_, i) => `${c}${i}`));
const coastNames = Object.keys(meta).map((c) => `${c}c`);
const shiftNames = Object.entries(meta).filter(([, m]) => m.shift).map(([c]) => `${c}s`);
writeFileSync('src/sounds/engines.js',
  '// Written by tools/build-sounds.mjs: steady recorded holds, pitch left as recorded.\n'
  + [...layerNames, ...coastNames, ...shiftNames].map((n) => `import ${n} from './${n}.mp3';\n`).join('')
  + 'export const ENGINES = {\n'
  + Object.entries(meta).map(([c, m]) => `  ${c}: [${m.layers.map((rpm, i) => [rpm, i]).sort((x, y) => x[0] - y[0]).map(([rpm, i]) => `[${rpm}, ${c}${i}]`).join(', ')}],\n`).join('')
  + '};\n'
  + 'export const COAST = {\n'
  + Object.entries(meta).map(([c, m]) => `  ${c}: [${m.coast}, ${c}c],\n`).join('')
  + '};\n'
  + 'export const SHIFT = {\n'
  + Object.entries(meta).filter(([, m]) => m.shift).map(([c, m]) => `  ${c}: [${m.shift}, ${c}s],\n`).join('')
  + '};\n');

save('squeal', cut(load('71741'), 4.8, 7.5), 0.2);
save('squeal2', cut(load('71738'), 5.4, 10.2), 0.2);
save('gravel', cut(load('637162'), 4.5, 23.2), 0.18);
