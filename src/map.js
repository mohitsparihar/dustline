// Draws the folding road map from the real stage geometry.
import { fbm } from './noise.js';
// Easiest roads on the left, hardest on the right, and within each group the northern ones higher up. Three rows; the map grows wider
// as roads are added. COL is the room one road and its label need, LEFT the room for the title card, in pixels.
const ROWS = 3, COL = 318, LEFT = 268;
export const mapWidth = (n) => LEFT + Math.ceil(n / ROWS) * COL + 24;
export function places(stages) {
  const order = stages.map((s, i) => i).sort((a, b) => stages[a].level - stages[b].level || stages[b].lat - stages[a].lat), spot = []; for (let c = 0; c * ROWS < order.length; c++) order.slice(c * ROWS, c * ROWS + ROWS).sort((a, b) => stages[b].lat - stages[a].lat).forEach((i, r) => { spot[i] = { x: LEFT + c * COL + 58 + (r === 1 ? 14 : 0), y: (r + 0.5) / ROWS }; }); return spot;
}
export function drawMap(cv, tracks, sel) {
  const W = cv.clientWidth || innerWidth, H = cv.clientHeight || innerHeight, r = Math.min(2, devicePixelRatio || 1); cv.width = W * r; cv.height = H * r;
  const x = cv.getContext('2d'); x.scale(r, r); x.fillStyle = '#d9e6d6'; x.fillRect(0, 0, W, H);
  const C = 9, f = (a, b) => fbm(a * 0.0062 + 3, b * 0.0062 + 8), nx = Math.ceil(W / C), ny = Math.ceil(H / C), g = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) g.push(f(i * C, j * C));
  const v = (i, j) => g[j * (nx + 1) + i];
  const tint = (lo, col) => { x.fillStyle = col; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], out = []; for (let k = 0; k < 4; k++) { const a = p[k], b = p[(k + 1) % 4], va = v(...a) - lo, vb = v(...b) - lo; if (va > 0) out.push(a); if (va > 0 !== vb > 0) { const t = va / (va - vb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } if (out.length > 2) { x.beginPath(); out.forEach((q, n) => x[n ? 'lineTo' : 'moveTo'](q[0] * C, q[1] * C)); x.fill(); } } };
  tint(0.1, '#c9dcbc'); tint(0.32, '#b9d0a2');
  const line = (lv, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const e = [[i, j, i + 1, j], [i + 1, j, i + 1, j + 1], [i, j + 1, i + 1, j + 1], [i, j, i, j + 1]], pt = []; for (const [a, b, c, d] of e) { const p = v(a, b) - lv, q = v(c, d) - lv; if (p > 0 !== q > 0) { const t = p / (p - q); pt.push([(a + (c - a) * t) * C, (b + (d - b) * t) * C]); } } for (let k = 0; k + 1 < pt.length; k += 2) { x.moveTo(...pt[k]); x.lineTo(...pt[k + 1]); } } x.stroke(); };
  for (let k = -8, n = 0; k <= 9; k++, n++) line(k * 0.08, n % 4 ? '#7fa58a88' : '#5d8c74aa', n % 4 ? 0.8 : 1.4);
  x.strokeStyle = '#2b8c96'; x.lineWidth = 5; x.lineJoin = x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60; x[i ? 'lineTo' : 'moveTo'](W * (0.2 + t * 0.85), H * (1.02 - t * 0.55) + Math.sin(t * 9) * H * 0.07); } x.stroke();
  x.strokeStyle = '#23204a22'; x.lineWidth = 1; x.beginPath(); for (let a = 0; a < W; a += 90) { x.moveTo(a, 0); x.lineTo(a, H); } for (let a = 0; a < H; a += 90) { x.moveTo(0, a); x.lineTo(W, a); } x.stroke();
  const spot = places(tracks.map((T) => T.stage));
  return tracks.map((T, n) => {
    const cx = spot[n].x / W, cy = spot[n].y, sw = 92 / W, sh = 0.22, side = 1, X = [...T.x], Z = [...T.z], a = Math.min(...X), b = Math.max(...X), c = Math.min(...Z), d = Math.max(...Z), s = Math.min((W * sw) / (b - a), (H * sh) / (d - c));
    const P = X.map((q, i) => [W * cx - (q - (a + b) / 2) * s, H * cy - (Z[i] - (c + d) / 2) * s]);
    for (const [w, col] of [[8, '#23204a'], [4.4, sel === n ? '#ffc52e' : '#e2452b']]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.stroke(); }
    for (const [p, col] of [[P[0], '#f1f4e6'], [P[P.length - 1], '#23204a']]) { x.fillStyle = col; x.strokeStyle = '#23204a'; x.lineWidth = 2.5; x.beginPath(); x.arc(p[0], p[1], 6, 0, 7); x.fill(); x.stroke(); }
    const hw = ((b - a) * s) / 2, hh = ((d - c) * s) / 2; const o = side === -1 ? { x: W * cx - hw - 14, y: H * cy - 6, side } : side === 1 ? { x: W * cx + hw + 14, y: H * cy, side } : { x: W * cx, y: side === 2 ? H * cy - hh - 34 : Math.min(H - 28, H * cy + hh + 32), side }; o.cx = W * cx + 60; return o;
  });
}
