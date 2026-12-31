// Turns a real road line (OpenStreetMap, ODbL) and open elevation tiles into one route for the game.
// Used by tools/build-routes.mjs for the built-in roads and tools/make-road.mjs for roads that go into the database.
import { readFileSync } from 'node:fs'; import { inflateSync } from 'node:zlib'; import { shoreline } from './coast.mjs';
const R = 111320, Z = 13, N = 2 ** Z, tiles = new Map(); let moved = 0;
function png(buf) { // 8-bit RGB(A), non-interlaced
  let o = 8, w, h, ch, d = []; while (o < buf.length) { const L = buf.readUInt32BE(o), t = buf.toString('latin1', o + 4, o + 8), b = buf.subarray(o + 8, o + 8 + L); if (t === 'IHDR') { w = b.readUInt32BE(0); h = b.readUInt32BE(4); ch = { 2: 3, 6: 4 }[b[9]]; if (b[8] !== 8 || !ch || b[12]) throw Error('png type'); } if (t === 'IDAT') d.push(b); o += L + 12; }
  const r = inflateSync(Buffer.concat(d)), st = w * ch, out = new Uint8Array(st * h);
  for (let y = 0; y < h; y++) { const f = r[y * (st + 1)]; for (let x = 0; x < st; x++) { const v = r[y * (st + 1) + 1 + x], a = x >= ch ? out[y * st + x - ch] : 0, b = y ? out[(y - 1) * st + x] : 0, c = x >= ch && y ? out[(y - 1) * st + x - ch] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } out[y * st + x] = v + p; } }
  const e = new Float32Array(w * h); for (let i = 0; i < e.length; i++) e[i] = out[i * ch] * 256 + out[i * ch + 1] + out[i * ch + 2] / 256 - 32768; return e;
}
const px = (X, Y) => { const k = (X >> 8) + '_' + (Y >> 8); if (!tiles.has(k)) tiles.set(k, png(readFileSync(new URL(`./raw/dem/${k}.png`, import.meta.url)))); return tiles.get(k)[(Y & 255) * 256 + (X & 255)]; };
function elev(la, lo) { const X = ((lo + 180) / 360) * N * 256 - 0.5, Y = ((1 - Math.asinh(Math.tan((la * Math.PI) / 180)) / Math.PI) / 2) * N * 256 - 0.5, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j; return (px(i, j) * (1 - f) + px(i + 1, j) * f) * (1 - g) + (px(i, j + 1) * (1 - f) + px(i + 1, j + 1) * f) * g; }
const resample = (P, ds) => { const o = [P[0]]; let need = ds; for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let d = need; while (d <= L) { o.push([a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L]); d += ds; } need = d - L; } return o; };
const gauss = (A, s, loop) => { const r = Math.ceil(s * 3), n = A.length; return A.map((_, i) => { let t = 0, w = 0; for (let d = -r; d <= r; d++) { let j = i + d; if (loop) j = ((j % n) + n) % n; else if (j < 0 || j >= n) continue; const g = Math.exp((-d * d) / (2 * s * s)); t += A[j] * g; w += g; } return t / w; }); };
// Opens bends tighter than minR by spreading their turn along the road, keeping total angle and both ends in place.
function open(Q, minR) {
  const n = Q.length, h = []; let p = 0; for (let i = 0; i < n - 1; i++) { let a = Math.atan2(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]); while (a - p > Math.PI) a -= 2 * Math.PI; while (a - p < -Math.PI) a += 2 * Math.PI; h.push(a); p = a; }
  let k = h.map((a, i) => (i ? a - h[i - 1] : 0)); k = gauss(k, 2); const m = 2 / minR;
  for (let q = 0; q < 4000; q++) { let bad = 0; const e = new Float64Array(k.length); for (let i = 1; i < k.length - 1; i++) { const x = Math.abs(k[i]) - m; if (x > 1e-5) { bad++; const s = Math.sign(k[i]) * x; e[i] -= s; e[i - 1] += s / 2; e[i + 1] += s / 2; } } if (!bad) break; for (let i = 0; i < k.length; i++) k[i] += e[i]; }
  k = gauss(k, 1.5); const o = [[...Q[0]]]; let a = h[0]; for (let i = 0; i < k.length; i++) { a += k[i]; const l = o[i]; o.push([l[0] + Math.sin(a) * 2, l[1] + Math.cos(a) * 2]); }
  const ex = Q[n - 1][0] - o[n - 1][0], ez = Q[n - 1][1] - o[n - 1][1]; moved = Math.hypot(ex, ez); return o.map((c, i) => [c[0] + (ex * i) / (n - 1), c[1] + (ez * i) / (n - 1)]);
}
// Which elevation tiles cover a box of latitude and longitude.
export function tilesFor(la0, lo0, la1, lo1) { const f = (la, lo) => [((lo + 180) / 360) * N, ((1 - Math.asinh(Math.tan((la * Math.PI) / 180)) / Math.PI) / 2) * N], [x0, y1] = f(la0, lo0), [x1, y0] = f(la1, lo1), o = []; for (let x = Math.floor(x0); x <= x1; x++) for (let y = Math.floor(y0); y <= y1; y++) o.push([Z, x, y]); return o; }
// J: ll (points), from, len, scale, smooth, minR, grade, pad, loop. passes: how hard the slope limit is enforced (60 for the built-in roads).
// spans: [kind, from, to] in metres along the line, for tunnels and bridges; the road runs straight through them in height.
// coast: coastline points; the sea is then cut into the terrain and stored with the route. floor: least height of the road above the sea.
export function makeRoute(J) {
  moved = 0; let ll = J.ll.filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]); const k = J.scale || 1, [la0, lo0] = ll[ll.length >> 1], c = Math.cos((la0 * Math.PI) / 180);
  let P = ll.map(([a, b]) => [-(b - lo0) * R * c * k, (a - la0) * R * k]);
  if (J.loop) { P.push(P[0]); P = resample(P, 2); } else P = resample(P, 2).slice((J.from * k) / 2, ((J.from + J.len) * k) / 2);
  const geo = (x, z) => elev(la0 + z / k / R, lo0 - x / k / R / c) * k;
  if (J.loop) { P.pop(); const s = P.length - Math.round(J.loop / 2); P = [...P.slice(s), ...P.slice(0, s)]; }
  let X = gauss(P.map((p) => p[0]), J.smooth / 2, J.loop), Zz = gauss(P.map((p) => p[1]), J.smooth / 2, J.loop);
  let Q = X.map((x, i) => [x, Zz[i]]); if (J.loop) Q = [...Q, ...Q.slice(0, 52)]; Q = resample(Q, 2); if (J.minR) Q = resample(open(Q, J.minR), 2);
  const raw = Q.map((p) => geo(p[0], p[1])), spans = (J.spans || []).map(([kind, a, b]) => { const f = (m) => Math.max(0, Math.min(Q.length - 1, Math.round(((m - J.from) * k / 2) * (Q.length / P.length)))); return [kind, f(a), f(b)]; }).filter(([, a, b]) => b - a >= 10);
  for (const [, a, b] of spans) { const avg = (i, s) => { let t = 0, n = 0; for (let d = 0; d < 15; d++) { const j = i + s * d; if (j >= 0 && j < raw.length) { t += raw[j]; n++; } } return t / n; }, ya = avg(a, -1), yb = avg(b, 1); for (let i = a; i <= b; i++) raw[i] = ya + ((yb - ya) * (i - a)) / (b - a); }
  if (J.coast) for (let i = 0; i < raw.length; i++) raw[i] = Math.max(raw[i], (J.floor ?? 6) * k);
  let y = gauss(raw, J.coast ? 45 : 28, false); const m = J.grade * 2; const passes = J.passes || 60; for (let q = 0; q < passes; q++) for (let i = 1; i < y.length; i++) { const d = y[i] - y[i - 1]; if (Math.abs(d) > m) { const e = (Math.abs(d) - m) * Math.sign(d) * 0.5; y[i - 1] += e; y[i] -= e; } } y = gauss(y, 6);
  if (J.loop) { const n = Q.length - 50, d = y[n] - y[0]; y = y.map((v, i) => v - (d * Math.min(i, n)) / n); for (let i = n; i < y.length; i++) y[i] = y[i - n]; }
  const [ox, oz] = Q[0], base = Math.round(y[0]), pad = J.pad || 2600, C = 50, xs = Q.map((p) => p[0]), zs = Q.map((p) => p[1]), x0 = Math.min(...xs) - pad, z0 = Math.min(...zs) - pad, nx = Math.ceil((Math.max(...xs) + pad - x0) / C) + 1, nz = Math.ceil((Math.max(...zs) + pad - z0) / C) + 1, D = new Int16Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) D[j * nx + i] = Math.round((geo(x0 + i * C, z0 + j * C) - base) * 4);
  let extra = {};
  if (spans.length) extra.spans = spans;
  if (J.coast) {
    const shore = shoreline(J.coast.map((l) => l.map(([a, b]) => [(b - lo0) * R * c * k, (a - la0) * R * k]))), at = (x, z) => shore(-x, z, 400);
    // Far from any shore, the height data says which it is.
    const wet = (x, z, h) => { const d = at(x, z); return d === null ? (h < 0.5 ? 400 : -400) : d; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * C, z = z0 + j * C, h = geo(x, z), d = wet(x, z, h); D[j * nx + i] = Math.round(((d > 0 ? -Math.min(30, 4 + d * 0.2) : Math.max(h, 2)) - base) * 4); }
    // A finer map of the shore near the road: metres out to sea, in steps of 2 m, from -128 to 126.
    const c2 = 12, m = 260, sx = Math.min(...xs) - m, sz = Math.min(...zs) - m, mx = Math.ceil((Math.max(...xs) + m - sx) / c2) + 1, mz = Math.ceil((Math.max(...zs) + m - sz) / c2) + 1, S = new Int8Array(mx * mz);
    for (let j = 0; j < mz; j++) for (let i = 0; i < mx; i++) { const x = sx + i * c2, z = sz + j * c2; S[j * mx + i] = Math.max(-64, Math.min(63, Math.round(wet(x, z, geo(x, z)) / 2))); }
    extra = { ...extra, sea: -base, shore: { x: +(sx - ox).toFixed(1), z: +(sz - oz).toFixed(1), c: c2, nx: mx, nz: mz, d: Buffer.from(S.buffer).toString('base64') } };
  }
  const dx = Int16Array.from(D, (v, i) => (i % nx ? v - D[i - 1] : v));
  const route = { base: Math.round(y[0] / k), x: Q.map((p) => Math.round((p[0] - ox) * 100)), z: Q.map((p) => Math.round((p[1] - oz) * 100)), y: y.map((v) => Math.round((v - base) * 100)), dem: { x: +(x0 - ox).toFixed(1), z: +(z0 - oz).toFixed(1), c: C, nx, nz, d: Buffer.from(dx.buffer).toString('base64') }, ...extra };
  let mk = 0; for (let i = 3; i < Q.length - 3; i++) { const h = (a, b) => Math.atan2(Q[b][0] - Q[a][0], Q[b][1] - Q[a][1]); let d = h(i, i + 3) - h(i - 3, i); d = Math.atan2(Math.sin(d), Math.cos(d)); mk = Math.max(mk, Math.abs(d) / 6); }
  return { route, moved, say: ['m', Q.length * 2, 'min radius', (1 / mk).toFixed(1), 'alt', (y[0] / k).toFixed(0), '->', (y.at(-1) / k).toFixed(0), 'grid', nx + 'x' + nz] };
}
