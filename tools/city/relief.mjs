// The lie of the land: reads open elevation tiles (Terrarium PNG) and gives smoothed ground heights in metres above the sea.
// Tiles: Terrain Tiles on AWS, made by Mapzen from SRTM and other open sources.
import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

export const ZOOM = 12;
const n = 2 ** ZOOM;
export const tileAt = (lat, lon) => [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n];

// Just enough PNG for these tiles: 8 bits a channel, three or four channels, not interlaced.
export function png(b) {
  let at = 8, w = 0, h = 0, ch = 3; const data = [];
  while (at < b.length) {
    const len = b.readUInt32BE(at), type = b.toString('latin1', at + 4, at + 8), d = b.subarray(at + 8, at + 8 + len); at += 12 + len;
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[8] !== 8 || ![2, 6].includes(d[9]) || d[12]) throw new Error('unexpected tile format'); ch = d[9] === 2 ? 3 : 4; } else if (type === 'IDAT') data.push(d);
  }
  const raw = inflateSync(Buffer.concat(data)), row = w * ch, out = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= ch ? out[y * row + x - ch] : 0, u = y ? out[(y - 1) * row + x] : 0, c = y && x >= ch ? out[(y - 1) * row + x - ch] : 0;
      let p = 0; if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      out[y * row + x] = (raw[y * (row + 1) + 1 + x] + p) & 255;
    }
  }
  return { w, h, ch, out };
}

/** Heights on a grid of nx by nz points. pos(i, j) gives [lat, lon]. Roofs and treetops in the survey are smoothed away over `blur` grid steps. */
export function relief(dir, nx, nz, pos, blur) {
  const tiles = new Map(), px = (x, y) => {
    const k = `${x >> 8}_${y >> 8}`; if (!tiles.has(k)) { const f = `${dir}/${k}.png`; if (!existsSync(f)) throw new Error(`missing elevation tile ${f}: run tools/city/fetch.mjs`); tiles.set(k, png(readFileSync(f))); }
    const t = tiles.get(k), i = ((y & 255) * t.w + (x & 255)) * t.ch; return t.out[i] * 256 + t.out[i + 1] + t.out[i + 2] / 256 - 32768;
  };
  let g = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const [a, b] = tileAt(...pos(i, j)), x = a * 256 - 0.5, y = b * 256 - 0.5; let s = 0; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) s += px(Math.round(x) + u, Math.round(y) + v); g[j * nx + i] = s / 9; }
  const k = [], R = Math.ceil(blur * 3); for (let i = -R; i <= R; i++) k.push(Math.exp(-(i * i) / (2 * blur * blur)));
  for (const [dx, dz] of [[1, 0], [0, 1]]) { const o = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let s = 0, w = 0; for (let q = -R; q <= R; q++) { const x = i + q * dx, z = j + q * dz; if (x < 0 || z < 0 || x >= nx || z >= nz) continue; s += g[z * nx + x] * k[q + R]; w += k[q + R]; } o[j * nx + i] = s / w; } g = o; }
  return g;
}
