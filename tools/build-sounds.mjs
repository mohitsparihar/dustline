// Cuts seamless loops from real CC0 recordings (freesound.org, see README) into src/sounds/*.wav. Needs macOS afconvert or ffmpeg.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const R = 32000, OUT = 24000, tmp = mkdtempSync(join(tmpdir(), 'snd-'));
function load(id) { const w = join(tmp, id + '.wav'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `tools/raw/sounds/${id}.mp3`, '-ac', '1', '-ar', String(R), '-c:a', 'pcm_s16le', w]); const b = readFileSync(w); let o = 12; while (b.toString('latin1', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4); const n = Math.min(b.readUInt32LE(o + 4), b.length - o - 8) >> 1, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = b.readInt16LE(o + 8 + i * 2) / 32768; return a; }
function save(name, a, rms = 0.2) { // loop-safe resample to 24 kHz, level, write
  const n = Math.round((a.length * OUT) / R), o = new Float32Array(n); let e = 0; for (let i = 0; i < n; i++) { const p = (i * a.length) / n, k = Math.floor(p), f = p - k; o[i] = a[k] * (1 - f) + a[(k + 1) % a.length] * f; e += o[i] * o[i]; } const g = rms / Math.sqrt(e / n); let pk = 0; for (let i = 0; i < n; i++) { o[i] = Math.tanh(o[i] * g * 1.05); pk = Math.max(pk, Math.abs(o[i])); }
  const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(OUT, 24); b.writeUInt32LE(OUT * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(o[i] * 32000), 44 + i * 2); writeFileSync(`src/sounds/${name}.wav`, b); console.log(name, (n / OUT).toFixed(2) + 's', (b.length / 1024).toFixed(0) + ' KB', 'peak', pk.toFixed(2)); }
const cut = (a, from, len, fade = 0.25) => { const s = Math.round(from * R), n = Math.round(len * R), f = Math.round(fade * R), o = a.slice(s, s + n); for (let i = 0; i < f; i++) { const t = i / f; o[i] = a[s + i] * Math.sqrt(t) + a[s + n + i] * Math.sqrt(1 - t); } return o; };

// Engines: real recordings, one per car. Each piece is a stretch of the original sound; where the engine was speeding up or
// slowing down, its pitch is evened out so it can loop. ratio = tracked line / engine cycles per second.
const ENGINES = {
  titli: { file: '141240', ratio: 2, cuts: [[0.4, 3.0, 27, 27], [58, 60.6, 83, 83], [45.4, 46.9, 122, 141], [46.9, 48.4, 141, 167], [48.4, 49.8, 167, 198]] },
  nawab: { file: '433584', ratio: 2, cuts: [[4.2, 7.2, 47, 47], [18.1, 19.0, 70, 54], [13.9, 15.3, 76, 82], [16.0, 17.0, 108, 98]] },
  pahadi: { file: '379914', ratio: 2, cuts: [[23.95, 25.2, 24.5, 24.5], [26.1, 27.0, 36, 43], [28.1, 28.75, 52, 56], [29.65, 30.3, 53, 56]] },
  raftaar: { file: '18620', ratio: 2, cuts: [[4.2, 5.6, 64, 70], [6.3, 7.0, 105, 145], [30.2, 31.3, 163, 158], [19.25, 19.85, 215, 222]] },
  garuda: { file: '273334', ratio: 3, cuts: [[1.0, 4.0, 19, 19], [27.7, 28.6, 80, 62], [23.95, 25.5, 92, 92], [26.2, 26.8, 110, 107]] },
};
const only = process.argv[2]; const meta = {};
for (const [car, E] of Object.entries(ENGINES)) {
  if (only && only !== car) continue; const a = load(E.file); meta[car] = [];
  E.cuts.forEach(([t0, t1, g0, g1], n) => {
    // Follow the engine note through the piece
    const D = 8, r = R / D, s0 = Math.max(0, Math.round((t0 - 0.12) * r)), len = Math.round((t1 - t0 + 0.24) * r), d = new Float32Array(len); for (let i = 0; i < len; i++) { let v = 0; for (let k = 0; k < D; k++) v += a[(s0 + i) * D + k] || 0; d[i] = v / D; }
    const hop = 0.02, W = Math.round(Math.max(0.11, 3.2 / Math.min(g0, g1)) * r), T = Math.floor((t1 - t0) / hop) + 1, C = 41, span = g0 === g1 ? 0.09 : 0.13, sc = []; const H = E.ratio === 3 ? [1, 2 / 3, 4 / 3, 5 / 3, 2] : [1, 2, 3, 4, 0.5];
    for (let q = 0; q < T; q++) { const c = Math.round((q * hop + 0.12) * r), g = g0 + ((g1 - g0) * q) / Math.max(1, T - 1), row = []; for (let k = 0; k < C; k++) { const f = g * (1 - span + (2 * span * k) / (C - 1)); let m = 0; H.forEach((h, hi) => { let x = 0, y = 0; const w = (2 * Math.PI * f * h) / r; for (let i = -(W >> 1); i < W >> 1; i += 1) { const v = (d[c + i] || 0) * (0.5 + 0.5 * Math.cos((2 * Math.PI * i) / W)); x += v * Math.cos(w * i); y += v * Math.sin(w * i); } m += Math.sqrt(Math.hypot(x, y)) * (hi ? 0.6 : 1); }); row.push(m); } const mx = Math.max(...row); sc.push(row.map((v) => v / mx)); }
    const best = sc.map((r2) => r2.slice()), from = sc.map(() => new Int16Array(C)); for (let q = 1; q < T; q++) for (let k = 0; k < C; k++) { let b = -1e9; for (let z = Math.max(0, k - 3); z <= Math.min(C - 1, k + 3); z++) { const v = best[q - 1][z] - 0.03 * (z - k) ** 2; if (v > b) { b = v; from[q][k] = z; } } best[q][k] += b; }
    let k = best[T - 1].indexOf(Math.max(...best[T - 1])); const f = new Array(T); for (let q = T - 1; q >= 0; q--) { f[q] = (g0 + ((g1 - g0) * q) / Math.max(1, T - 1)) * (1 - span + (2 * span * k) / (C - 1)); k = from[q][k]; } const fs = f.map((_, q) => { let v = 0, w = 0; for (let z = -4; z <= 4; z++) if (f[q + z]) { const g = 5 - Math.abs(z); v += f[q + z] * g; w += g; } return v / w; });
    // Even out the pitch
    const mean = Math.exp(fs.reduce((x, v) => x + Math.log(v), 0) / T), out = []; let p = t0 * R; const end = t1 * R; while (p < end) { const u = (p / R - t0) / hop, q = Math.min(T - 2, Math.floor(u)), fr = fs[q] + (fs[q + 1] - fs[q]) * Math.min(1, u - q), z = Math.floor(p), e = p - z; out.push(a[z] * (1 - e) + (a[z + 1] || 0) * e); p += mean / fr; }
    const o = Float32Array.from(out); { const g = []; const w = Math.round(0.12 * R); for (let i = 0; i < o.length; i += w) { let e = 0, c = 0; for (let z = Math.max(0, i - w); z < Math.min(o.length, i + w); z++) { e += o[z] * o[z]; c++; } g.push(1 / Math.sqrt(e / c + 1e-7)); } for (let i = 0; i < o.length; i++) { const u = i / w, q = Math.min(g.length - 2, Math.floor(u)); o[i] *= g[q] + (g[Math.min(g.length - 1, q + 1)] - g[q]) * Math.min(1, u - q); } }
    // Join end to start where the waveforms line up, over a few engine cycles
    const cyc = (R * E.ratio) / mean, X = Math.round(Math.min(o.length * 0.22, Math.max(0.07 * R, cyc * 1.5))); let bs = 0, bl = 0, bc = -9;
    const match = (s, L, st) => { let c = 0, e1 = 0, e2 = 0; for (let i = 0; i < X; i += st) { const x = o[s + i], y = o[s + L + i]; c += x * y; e1 += x * x; e2 += y * y; } return c / Math.sqrt(e1 * e2 + 1e-9); };
    const low = Math.round(o.length * 0.5); for (let s = 0; s + low + X < o.length; s += Math.round(cyc / 3)) for (let L = low; s + L + X <= o.length; L += 6) { const c = match(s, L, 12) + 0.12 * (L / o.length); if (c > bc) { bc = c; bs = s; bl = L; } }
    { let b = -9, S0 = bs, L0 = bl; for (let L = L0 - 8; L <= L0 + 8; L++) if (S0 + L + X <= o.length) { const c = match(S0, L, 2); if (c > b) { b = c; bl = L; } } bc = b; }
    const loop = o.slice(bs, bs + bl); for (let i = 0; i < X; i++) { const t = i / X, x = Math.sqrt(1 / (t * t + (1 - t) ** 2 + 2 * Math.max(0, bc) * t * (1 - t))); loop[i] = (o[bs + i] * t + o[bs + bl + i] * (1 - t)) * x; }
    save(`${car}${n}`, loop, 0.2); const rpm = Math.round((mean / E.ratio) * (E.ratio === 3 ? 120 : 60)); meta[car].push(rpm); console.log('   note', fs[0].toFixed(1), '->', fs.at(-1).toFixed(1), 'held at', mean.toFixed(1), 'Hz =', rpm, 'rpm, join match', bc.toFixed(2));
  });
}
if (!only) { const names = Object.entries(meta).flatMap(([c, r]) => r.map((_, i) => c + i)); writeFileSync('src/sounds/engines.js', '// Written by tools/build-sounds.mjs: each loop with the engine speed it was recorded at.\n' + names.map((n) => `import ${n} from './${n}.wav';\n`).join('') + 'export const ENGINES = {\n' + Object.entries(meta).map(([c, r]) => `  ${c}: [${r.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]).map(([v, i]) => `[${v}, ${c}${i}]`).join(', ')}],\n`).join('') + '};\n'); }
save('squeal', cut(load('71741'), 6.02, 0.72, 0.18), 0.22); save('squeal2', cut(load('71738'), 8.05, 1.0, 0.3), 0.22); save('gravel', cut(load('637162'), 11, 3.6, 0.6), 0.2);
