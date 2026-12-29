// Real road lines (OpenStreetMap, ODbL) + open elevation tiles -> src/routes.json
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'; import { inflateSync } from 'node:zlib';
const R = 111320, Z = 13, N = 2 ** Z, tiles = new Map();
function png(buf) { // 8-bit RGB(A), non-interlaced
  let o = 8, w, h, ch, d = []; while (o < buf.length) { const L = buf.readUInt32BE(o), t = buf.toString('latin1', o + 4, o + 8), b = buf.subarray(o + 8, o + 8 + L); if (t === 'IHDR') { w = b.readUInt32BE(0); h = b.readUInt32BE(4); ch = { 2: 3, 6: 4 }[b[9]]; if (b[8] !== 8 || !ch || b[12]) throw Error('png type'); } if (t === 'IDAT') d.push(b); o += L + 12; }
  const r = inflateSync(Buffer.concat(d)), st = w * ch, out = new Uint8Array(st * h);
  for (let y = 0; y < h; y++) { const f = r[y * (st + 1)]; for (let x = 0; x < st; x++) { const v = r[y * (st + 1) + 1 + x], a = x >= ch ? out[y * st + x - ch] : 0, b = y ? out[(y - 1) * st + x] : 0, c = x >= ch && y ? out[(y - 1) * st + x - ch] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } out[y * st + x] = v + p; } }
  const e = new Float32Array(w * h); for (let i = 0; i < e.length; i++) e[i] = out[i * ch] * 256 + out[i * ch + 1] + out[i * ch + 2] / 256 - 32768; return e;
}
const px = (X, Y) => { const k = (X >> 8) + '_' + (Y >> 8); if (!tiles.has(k)) tiles.set(k, png(readFileSync(`tools/raw/dem/${k}.png`))); return tiles.get(k)[(Y & 255) * 256 + (X & 255)]; };
function elev(la, lo) { const X = ((lo + 180) / 360) * N * 256 - 0.5, Y = ((1 - Math.asinh(Math.tan((la * Math.PI) / 180)) / Math.PI) / 2) * N * 256 - 0.5, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j; return (px(i, j) * (1 - f) + px(i + 1, j) * f) * (1 - g) + (px(i, j + 1) * (1 - f) + px(i + 1, j + 1) * f) * g; }
const way = (n, id) => JSON.parse(readFileSync(`tools/raw/${n}.json`)).elements.find((e) => e.id === id).geometry.map((p) => [p.lat, p.lon]);
const resample = (P, ds) => { const o = [P[0]]; let need = ds; for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let d = need; while (d <= L) { o.push([a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L]); d += ds; } need = d - L; } return o; };
const gauss = (A, s, loop) => { const r = Math.ceil(s * 3), n = A.length; return A.map((_, i) => { let t = 0, w = 0; for (let d = -r; d <= r; d++) { let j = i + d; if (loop) j = ((j % n) + n) % n; else if (j < 0 || j >= n) continue; const g = Math.exp((-d * d) / (2 * s * s)); t += A[j] * g; w += g; } return t / w; }); };
// Opens bends tighter than minR by spreading their turn along the road, keeping total angle and both ends in place.
function open(Q, minR) {
  const n = Q.length, h = []; let p = 0; for (let i = 0; i < n - 1; i++) { let a = Math.atan2(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]); while (a - p > Math.PI) a -= 2 * Math.PI; while (a - p < -Math.PI) a += 2 * Math.PI; h.push(a); p = a; }
  let k = h.map((a, i) => (i ? a - h[i - 1] : 0)); k = gauss(k, 2); const m = 2 / minR;
  for (let q = 0; q < 4000; q++) { let bad = 0; const e = new Float64Array(k.length); for (let i = 1; i < k.length - 1; i++) { const x = Math.abs(k[i]) - m; if (x > 1e-5) { bad++; const s = Math.sign(k[i]) * x; e[i] -= s; e[i - 1] += s / 2; e[i + 1] += s / 2; } } if (!bad) break; for (let i = 0; i < k.length; i++) k[i] += e[i]; }
  k = gauss(k, 1.5); const o = [[...Q[0]]]; let a = h[0]; for (let i = 0; i < k.length; i++) { a += k[i]; const l = o[i]; o.push([l[0] + Math.sin(a) * 2, l[1] + Math.cos(a) * 2]); }
  const ex = Q[n - 1][0] - o[n - 1][0], ez = Q[n - 1][1] - o[n - 1][1]; console.log('  opened bends, end moved', Math.hypot(ex, ez).toFixed(0) + ' m before correction'); return o.map((c, i) => [c[0] + (ex * i) / (n - 1), c[1] + (ez * i) / (n - 1)]);
}
// Roads chosen by tools/routes.py-style searches and saved as one short list of points each (OpenStreetMap, ODbL).
const PICKED = JSON.parse(readFileSync('tools/raw/picked.json')), pick = (n) => () => PICKED[n];
const JOBS = {
  munnar: { ll: () => way('munnar', 798451990), from: 7750, len: 3100, smooth: 9, minR: 25, grade: 0.08 },
  khardung: { ll: () => way('khardung', 388040546), from: 10500, len: 3150, smooth: 7, minR: 30, grade: 0.085 },
  noida: { ll: () => [188020620, 188020619, 169886195, 188020614, 188020617, 188020613].flatMap((i) => way('noida', i)), loop: 270, smooth: 5, grade: 0.03 },
  zuluk: { ll: () => way('zuluk', 243754227), from: 23000, len: 2000, scale: 1.6, smooth: 9, minR: 19, grade: 0.1 },
  gata: { ll: () => way('gata', 45768046), from: 2000, len: 2000, scale: 1.6, smooth: 9, minR: 19, grade: 0.1 },
  zojila: { ll: () => way('zojila', 387903973), from: 1400, len: 3050, smooth: 9, minR: 21, grade: 0.095 },
  sela: { ll: () => way('sela', 884729744), from: 0, len: 3050, smooth: 9, minR: 25, grade: 0.085 },
  sohra: { ll: () => way('sohra', 44768992), from: 16200, len: 3100, smooth: 8, minR: 25, grade: 0.08 },
  amboli: { ll: () => way('amboli', 200636895), from: 2700, len: 3050, smooth: 8, minR: 23, grade: 0.09 },
  ecr: { ll: () => way('ecr', 45399749), from: 200, len: 3700, smooth: 10, minR: 45, grade: 0.03 },
  sam: { ll: () => way('sam', 674742712), from: 7500, len: 3100, smooth: 8, grade: 0.05 },
  mumbai: { ll: pick('mumbai'), from: 1500, len: 3700, smooth: 10, minR: 30, grade: 0.05, pad: 1500 },
  delhi: { ll: pick('delhi'), from: 150, len: 3750, smooth: 6, minR: 20, grade: 0.02, pad: 1500 },
  kolkata: { ll: pick('kolkata'), from: 0, len: 2150, scale: 1.5, smooth: 4, minR: 13, grade: 0.02, pad: 1200 },
  kolli: { ll: pick('kolli'), from: 2400, len: 2000, scale: 1.6, smooth: 9, minR: 19, grade: 0.1, pad: 2000 },
  valparai: { ll: pick('valparai'), from: 3300, len: 2000, scale: 1.6, smooth: 9, minR: 20, grade: 0.09, pad: 2000 },
  penukonda: { ll: pick('penukonda'), from: 2600, len: 3050, smooth: 9, minR: 21, grade: 0.095, pad: 2000 },
  nandi: { ll: pick('nandi'), from: 900, len: 2300, scale: 1.4, smooth: 9, minR: 20, grade: 0.09, pad: 2000 },
  mandalpatti: { ll: pick('mandalpatti'), from: 60, len: 3150, smooth: 8, minR: 22, grade: 0.13, pad: 2000 },
  spiti: { ll: pick('spiti'), from: 6800, len: 2000, scale: 1.6, smooth: 9, minR: 19, grade: 0.1, pad: 2000 },
};
const out = {};
for (const [id, J] of Object.entries(JOBS)) {
  let ll = J.ll().filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]); const k = J.scale || 1, [la0, lo0] = ll[ll.length >> 1], c = Math.cos((la0 * Math.PI) / 180);
  let P = ll.map(([a, b]) => [-(b - lo0) * R * c * k, (a - la0) * R * k]);
  if (J.loop) { P.push(P[0]); P = resample(P, 2); } else P = resample(P, 2).slice((J.from * k) / 2, ((J.from + J.len) * k) / 2);
  const geo = (x, z) => elev(la0 + z / k / R, lo0 - x / k / R / c) * k;
  if (J.loop) { P.pop(); const s = P.length - Math.round(J.loop / 2); P = [...P.slice(s), ...P.slice(0, s)]; }
  let X = gauss(P.map((p) => p[0]), J.smooth / 2, J.loop), Zz = gauss(P.map((p) => p[1]), J.smooth / 2, J.loop);
  let Q = X.map((x, i) => [x, Zz[i]]); if (J.loop) Q = [...Q, ...Q.slice(0, 52)]; Q = resample(Q, 2); if (J.minR) Q = resample(open(Q, J.minR), 2);
  let y = gauss(Q.map((p) => geo(p[0], p[1])), 28, false); const m = J.grade * 2; for (let q = 0; q < 60; q++) for (let i = 1; i < y.length; i++) { const d = y[i] - y[i - 1]; if (Math.abs(d) > m) { const e = (Math.abs(d) - m) * Math.sign(d) * 0.5; y[i - 1] += e; y[i] -= e; } } y = gauss(y, 6);
  if (J.loop) { const n = Q.length - 50, d = y[n] - y[0]; y = y.map((v, i) => v - (d * Math.min(i, n)) / n); for (let i = n; i < y.length; i++) y[i] = y[i - n]; }
  const [ox, oz] = Q[0], base = Math.round(y[0]), pad = J.pad || 2600, C = 50, xs = Q.map((p) => p[0]), zs = Q.map((p) => p[1]), x0 = Math.min(...xs) - pad, z0 = Math.min(...zs) - pad, nx = Math.ceil((Math.max(...xs) + pad - x0) / C) + 1, nz = Math.ceil((Math.max(...zs) + pad - z0) / C) + 1, D = new Int16Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) D[j * nx + i] = Math.round((geo(x0 + i * C, z0 + j * C) - base) * 4);
  const dx = Int16Array.from(D, (v, i) => (i % nx ? v - D[i - 1] : v));
  out[id] = { base: Math.round(y[0] / k), x: Q.map((p) => Math.round((p[0] - ox) * 100)), z: Q.map((p) => Math.round((p[1] - oz) * 100)), y: y.map((v) => Math.round((v - base) * 100)), dem: { x: +(x0 - ox).toFixed(1), z: +(z0 - oz).toFixed(1), c: C, nx, nz, d: Buffer.from(dx.buffer).toString('base64') } };
  let mk = 0; for (let i = 3; i < Q.length - 3; i++) { const h = (a, b) => Math.atan2(Q[b][0] - Q[a][0], Q[b][1] - Q[a][1]); let d = h(i, i + 3) - h(i - 3, i); d = Math.atan2(Math.sin(d), Math.cos(d)); mk = Math.max(mk, Math.abs(d) / 6); }
  console.log(id, 'm', Q.length * 2, 'min radius', (1 / mk).toFixed(1), 'alt', (y[0] / k).toFixed(0), '->', (y.at(-1) / k).toFixed(0), 'grid', nx + 'x' + nz);
}
writeFileSync('src/routes.json', JSON.stringify(out)); console.log((JSON.stringify(out).length / 1024).toFixed(0), 'KB');
