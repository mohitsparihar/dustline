// Where the sea is, from OpenStreetMap coastlines (land on the left of each line, water on the right).
// lines: lists of [east, north] in metres. Returns at(east, north): signed distance to the shore, positive out at sea.
export function shoreline(lines, cell = 100) {
  const segs = [], grid = new Map(), key = (i, j) => i * 100003 + j;
  for (const l of lines) for (let n = 1; n < l.length; n++) {
    const [ax, ay] = l[n - 1], [bx, by] = l[n]; if (ax === bx && ay === by) continue; const s = [ax, ay, bx - ax, by - ay], len = Math.hypot(s[2], s[3]); s.push(len); segs.push(s);
    const seen = new Set(); for (let d = 0; d <= len + cell / 2; d += cell / 2) { const t = Math.min(1, d / len), k = key(Math.floor((ax + s[2] * t) / cell), Math.floor((ay + s[3] * t) / cell)); if (!seen.has(k)) { seen.add(k); (grid.get(k) || grid.set(k, []).get(k)).push(s); } }
  }
  return (x, y, most = 600) => {
    const ci = Math.floor(x / cell), cj = Math.floor(y / cell), R = Math.ceil(most / cell); let best = Infinity, side = 0;
    for (let r = 0; r <= R; r++) {
      if ((r - 1) * cell > best) break;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        for (const [ax, ay, dx, dy, len] of grid.get(key(i, j)) || []) {
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (len * len))), px = x - ax - dx * t, py = y - ay - dy * t, d = Math.hypot(px, py), cross = (dx * py - dy * px) / len / (d || 1);
          // At a shared corner the line that faces the point most squarely decides.
          if (d < best - 1e-6 || (d < best + 1e-6 && Math.abs(cross) > Math.abs(side))) { best = Math.min(best, d); side = cross; }
        }
      }
    }
    return best === Infinity ? null : side < 0 ? best : -best;
  };
}

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
export async function fetchCoast([s, w, n, e]) {
  const q = `[out:json][timeout:60];way(${[s, w, n, e].map((v) => v.toFixed(4)).join(',')})[natural=coastline];out geom;`; let last;
  for (const url of SERVERS) try { const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'dustline-road-builder/1.0' }, signal: AbortSignal.timeout(70000) }); if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`); return (await r.json()).elements.filter((w) => w.geometry).map((w) => w.geometry.map((p) => [p.lat, p.lon])); } catch (err) { last = err; }
  throw new Error(`could not fetch the coastline (${last.message}); give "coast" as lists of points`);
}
