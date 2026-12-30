// Finds scenery whose parts do not touch, such as leaves hanging above a trunk. node tools/lab/floating.mjs [stage ...]
const GAP = 0.1, STEP = 0.14; // metres: how far apart still looks joined; how finely surfaces are sampled
// geo: triangles, three corners each. Returns the pieces that hang loose, biggest gap first: [{ gap, y }].
export function loose(geo) {
  const p = geo.attributes.position.array, n = p.length / 9, own = Array.from({ length: n }, (_, i) => i), find = (i) => { while (own[i] !== i) i = own[i] = own[own[i]]; return i; }, at = new Map();
  for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) { const k = [0, 1, 2].map((q) => Math.round(p[t * 9 + v * 3 + q] * 500)).join(); if (at.has(k)) own[find(t)] = find(at.get(k)); else at.set(k, t); }
  const parts = new Map(); for (let t = 0; t < n; t++) { const r = find(t); (parts.get(r) || parts.set(r, []).get(r)).push(t); }
  const S = [...parts.values()].map((l) => { const o = [], tri = l.map((t) => [0, 3, 6].map((v) => [p[t * 9 + v], p[t * 9 + v + 1], p[t * 9 + v + 2]])); for (const [a, b, c] of tri) { const e = Math.max(Math.hypot(...a.map((v, i) => v - b[i])), Math.hypot(...b.map((v, i) => v - c[i])), Math.hypot(...a.map((v, i) => v - c[i]))), m = Math.min(24, Math.max(1, Math.ceil(e / STEP))); for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) o.push(a.map((v, k) => v + ((b[k] - v) * i) / m + ((c[k] - v) * j) / m)); }
    return { o, tri, lo: [0, 1, 2].map((k) => Math.min(...o.map((q) => q[k]))), hi: [0, 1, 2].map((k) => o.reduce((m, q) => Math.max(m, q[k]), -1e9)) }; });
  const near = (q, [a, b, c]) => { // distance from a point to a triangle
    const sub = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]], dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], ab = sub(b, a), ac = sub(c, a), ap = sub(q, a), d1 = dot(ab, ab), d2 = dot(ab, ac), d3 = dot(ac, ac), d4 = dot(ap, ab), d5 = dot(ap, ac), D = d1 * d3 - d2 * d2; let u = D ? (d3 * d4 - d2 * d5) / D : 0, v = D ? (d1 * d5 - d2 * d4) / D : 0;
    if (u >= 0 && v >= 0 && u + v <= 1) return Math.hypot(...ap.map((x, i) => x - u * ab[i] - v * ac[i])); const seg = (x, y) => { const e = sub(y, x), f = sub(q, x), t = Math.max(0, Math.min(1, dot(f, e) / (dot(e, e) || 1))); return Math.hypot(...f.map((z, i) => z - t * e[i])); }; return Math.min(seg(a, b), seg(b, c), seg(a, c)); };
  const gap = (A, B) => { if ([0, 1, 2].some((k) => A.lo[k] - B.hi[k] > 1.5 || B.lo[k] - A.hi[k] > 1.5)) return 9; let d = 9; for (const [X, Y] of [[A, B], [B, A]]) for (const q of X.o) for (const t of Y.tri) { d = Math.min(d, near(q, t)); if (d < GAP) return d; } return d; };
  // Everything joined, piece by piece, to what stands on the ground.
  const floor = Math.min(...S.map((s) => s.lo[1])), ok = new Set(S.keys()), todo = [...S.keys()].filter((i) => S[i].lo[1] < floor + 0.45); todo.forEach((i) => ok.delete(i));
  while (todo.length) { const i = todo.pop(); for (const j of [...ok]) if (gap(S[i], S[j]) < GAP) { ok.delete(j); todo.push(j); } }
  return [...ok].map((j) => ({ gap: +Math.min(...[...S.keys()].filter((i) => !ok.has(i)).map((i) => gap(S[i], S[j]))).toFixed(2), y: +((S[j].lo[1] + S[j].hi[1]) / 2).toFixed(1) })).sort((a, b) => b.gap - a.gap);
}
// Every repeated piece of scenery on a stage (trees, plants, props) with loose parts.
export async function check(id) {
  const { solidsOf } = await import('../build-solids.mjs'), { STAGES } = await import('../../src/stages.js'), { Track } = await import('../../src/track.js'), st = typeof id === 'object' ? id : STAGES.find((s) => s.id === id); await solidsOf(st); const { World } = await import('../../src/world.js'), w = new World(new Track(st).prepare()), seen = new Set(), bad = [];
  w.scene.traverse((m) => { if (!m.isInstancedMesh || seen.has(m.geometry)) return; seen.add(m.geometry); const g = m.geometry, n = g.attributes.position.count / 3; if (n > 1500) return; const l = loose(g); if (!l.length) return; g.computeBoundingBox(); const c = g.attributes.color.array, hex = (i) => '#' + [0, 1, 2].map((k) => Math.round(255 * Math.min(1, c[i + k]) ** (1 / 2.2)).toString(16).padStart(2, '0')).join(''); bad.push({ stage: st.id, triangles: n, tall: +(g.boundingBox.max.y - g.boundingBox.min.y).toFixed(1), first: hex(0), last: hex(c.length - 3), loose: l.length, gap: l[0].gap, y: l[0].y }); }); return { bad, checked: seen.size };
}
if (process.argv[1].endsWith('floating.mjs')) { const { STAGES } = await import('../../src/stages.js'); for (const s of process.argv.slice(2).length ? process.argv.slice(2) : STAGES.map((q) => q.id)) { const r = await check(s); console.log(s, 'pieces', r.checked, 'with loose parts', r.bad.length); for (const b of r.bad) console.log('  ', JSON.stringify(b)); } }
