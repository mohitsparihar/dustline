// Fuller trees, bushes, palms, rocks and grass for the richer look. Every plant is rebuilt from the simple shapes the scenery code
// made it of, in the same place and size, so nothing solid moves. Brought over from the Godot version.
import * as THREE from 'three';
import { rng, noise } from './noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hsl = (c) => { const o = {}; c.getHSL(o, THREE.SRGBColorSpace); return o; };
const green = (c) => { const h = hsl(c); return h.h > 0.17 && h.h < 0.5 && h.s > 0.15; };
const white = (c) => { const h = hsl(c); return h.l > 0.85; };
const shade = (c, k, warm = 0) => { const o = c.clone().multiplyScalar(k); if (warm > 0) o.lerp(new THREE.Color(0xfff0a0), warm); if (warm < 0) o.lerp(new THREE.Color(0x1c2a4a), -warm); return o; };

// ---------- mesh builder: positions, normals, colours, sway ----------
class B {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; }
  v(p, n, c, s) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.s.push(s); }
  // Triangle facing away from `ctr`. nrm(p) gives the shading normal.
  tri(a, b, c, col, ctr, nrm, sw, colf) {
    let f = b.clone().sub(a).cross(c.clone().sub(a)); if (f.lengthSq() < 1e-12) return; f.normalize();
    const mid = a.clone().add(b).add(c).multiplyScalar(1 / 3);
    if (ctr && f.dot(mid.sub(ctr)) < 0) { [b, c] = [c, b]; f.negate(); }
    for (const q of [a, b, c]) this.v(q, nrm ? nrm(q, f) : f, colf ? colf(q, col) : col, typeof sw === 'function' ? sw(q) : sw || 0);
  }
  quad(a, b, c, d, ...r) { this.tri(a, b, c, ...r); this.tri(a, c, d, ...r); }
  both(a, b, c, col, nrm, sw) { this.tri(a, b, c, col, null, nrm, sw); } // foliage is drawn two-sided
  copy(g, part, sw = 0, k = 1) {
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
    for (let i = part.a; i < part.b; i++) { const q = V(p.getX(i), p.getY(i), p.getZ(i)); this.v(q, V(n.getX(i), n.getY(i), n.getZ(i)), new THREE.Color(c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k), typeof sw === 'function' ? sw(q) : sw); }
  }
}

function info(part) {
  const pos = V(0, 0, 0), q = new THREE.Quaternion(), sc = V(1, 1, 1); part.m.decompose(pos, q, sc);
  const r = part.par.radius ?? part.par.radiusBottom ?? 1;
  return { c: pos, r: V(r * sc.x, r * sc.y, r * sc.z), R: r * Math.max(sc.x, sc.z) };
}

// A lumpy ball of leaves with smooth, outward normals and a darker underside.
function puff(b, c, r, col, R, { seg = 7, rings = 4, lump = 0.16, sw = 0.5, whole = null, flat = 0 } = {}) {
  const pts = [], ph = R() * 6.28;
  for (let j = 0; j <= rings; j++) {
    const row = [], t = j / rings, el = Math.PI * (0.5 - t * 0.92);
    for (let i = 0; i < seg; i++) {
      const a = ph + ((i + (j & 1) * 0.5) / seg) * Math.PI * 2, k = j === 0 || j === rings ? 1 : 1 + (R() - 0.4) * 2 * lump;
      let y = Math.sin(el); if (y < 0) y *= 1 - flat;
      row.push(V(c.x + Math.cos(a) * Math.cos(el) * r.x * k, c.y + y * r.y * k, c.z + Math.sin(a) * Math.cos(el) * r.z * k));
    }
    pts.push(row);
  }
  const nrm = (q) => { const n = V((q.x - c.x) / r.x, (q.y - c.y) / r.y, (q.z - c.z) / r.z).normalize(); if (whole) n.lerp(q.clone().sub(whole).normalize(), 0.35); n.y += 0.45; return n.normalize(); };
  const colf = (q, k) => { const t = Math.max(-1, Math.min(1, (q.y - c.y) / r.y)); return shade(k, 0.82 + 0.3 * (t * 0.5 + 0.5), t > 0.3 ? 0.08 : t < -0.2 ? -0.06 : 0); };
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const A = pts[j][i], Bq = pts[j][(i + 1) % seg], C = pts[j + 1][(i + 1) % seg], D = pts[j + 1][i];
    const k = shade(col, 0.93 + R() * 0.14);
    if (j === 0) b.tri(A, C, D, k, c, nrm, sw, colf); else if (j === rings - 1) b.tri(A, Bq, C, k, c, nrm, sw, colf); else b.quad(A, Bq, C, D, k, c, nrm, sw, colf);
  }
}
// Single leaves sticking out of a crown, for a broken silhouette.
function leaves(b, c, r, col, R, n, size, sw, whole) {
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, el = -0.35 + R() * 1.5, d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const o = V(c.x + d.x * r.x * 0.93, c.y + d.y * r.y * 0.93, c.z + d.z * r.z * 0.93);
    // Leaves lie mostly along the crown, drooping, so they read as clumps and not spikes.
    const tang = V(0, -1, 0).addScaledVector(d, d.y); if (tang.lengthSq() < 0.05) tang.set(1, 0, 0);
    const out = tang.normalize().multiplyScalar(1.0).addScaledVector(d, 0.35).add(V((R() - 0.5) * 0.9, 0, (R() - 0.5) * 0.9)).normalize();
    const side = out.clone().cross(d).normalize(), L = size * (0.75 + R() * 0.5);
    const m = o.clone().addScaledVector(out, L * 0.5), tip = o.clone().addScaledVector(out, L), l = m.clone().addScaledVector(side, L * 0.36), rr = m.clone().addScaledVector(side, -L * 0.36);
    const nn = (whole ? o.clone().sub(whole).normalize() : d.clone()); nn.y += 0.35; nn.normalize();
    const k = shade(col, 0.85 + R() * 0.35 + el * 0.1, el > 0.5 ? 0.1 : 0), nf = () => nn, s = (q) => (q === o ? sw : Math.min(1, sw + 0.25));
    b.both(o, l, tip, k, nf, s); b.both(o, tip, rr, k, nf, s);
  }
}
function limb(b, a, e, r0, r1, col, seg = 5, sw = 0) {
  const ax = e.clone().sub(a).normalize(), u = V(0, 0, 1).cross(ax); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); const w = ax.clone().cross(u);
  const ring = (o, r) => Array.from({ length: seg }, (_, i) => { const t = (i / seg) * 6.283; return o.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(w, Math.sin(t) * r); });
  const A = ring(a, r0), E = ring(e, r1), mid = a.clone().lerp(e, 0.5);
  const nrm = (q) => { const d = q.clone().sub(a); return d.addScaledVector(ax, -d.dot(ax)).normalize(); };
  for (let i = 0; i < seg; i++) b.quad(A[i], A[(i + 1) % seg], E[(i + 1) % seg], E[i], col, mid, nrm, sw, (q, k) => shade(k, 0.8 + 0.25 * Math.min(1, Math.max(0, q.y / 3))));
}

// ---------- kinds ----------
function broadleaf(g, parts, R, lod) {
  const b = new B(), trunks = parts.filter((p) => p.type === 'CylinderGeometry'), balls = parts.filter((p) => p.type === 'IcosahedronGeometry').map((p) => ({ ...info(p), col: p.col }));
  const big = balls.filter((q) => q.R > 0.5), small = balls.filter((q) => q.R <= 0.5);
  const whole = big.reduce((s, q) => s.add(q.c), V(0, 0, 0)).multiplyScalar(1 / big.length);
  const top = Math.max(...big.map((q) => q.c.y + q.r.y));
  const sw = (q) => Math.min(1, Math.max(0, (q.y - 1) / top)) * 0.8;
  const t0 = trunks[0], ti = info(t0), th = t0.par.height, base = ti.c.y - th / 2, r0 = t0.par.radiusBottom;
  limb(b, V(ti.c.x, base - 0.3, ti.c.z), V(ti.c.x, ti.c.y + th / 2, ti.c.z), r0 * 1.05, t0.par.radiusTop, t0.col, lod ? 4 : 6, (q) => sw(q) * 0.5);
  if (!lod) limb(b, V(ti.c.x, base - 0.2, ti.c.z), V(ti.c.x, base + 0.7, ti.c.z), r0 * 1.6, r0 * 0.95, shade(t0.col, 0.85), 6);
  for (const t of trunks.slice(1)) b.copy(g, t, sw);
  const low = Math.min(...big.map((q) => q.c.y));
  big.forEach((q, i) => {
    if (!lod && Math.hypot(q.c.x, q.c.z) > 0.3) limb(b, V(ti.c.x, Math.max(base + 1, low - 1.3), ti.c.z), q.c, r0 * 0.5, r0 * 0.2, t0.col, 4, sw);
    const s = Math.min(1, Math.max(0.2, (q.c.y - 1) / top)) * 0.7;
    const grow = big.length > 2 && q.R < 1.4 ? 1.15 : 1.0; q.r.multiplyScalar(grow);
    puff(b, q.c, q.r.clone().multiplyScalar(lod ? 1.02 : 0.86), q.col, R, { seg: lod ? 6 : 7, rings: lod ? 3 : 4, lump: 0.12, sw: s, whole, flat: 0.25 });
    if (lod) return;
    const n = big.length > 2 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + R() * 1.2 + i, up = (k % 2 ? 0.45 : -0.05) + R() * 0.2;
      const o = V(q.c.x + Math.cos(a) * q.r.x * 0.66, q.c.y + up * q.r.y, q.c.z + Math.sin(a) * q.r.z * 0.66), f = 0.4 + R() * 0.14;
      puff(b, o, V(q.r.x * f, Math.max(q.r.y, q.r.x * 0.6) * f, q.r.z * f), shade(q.col, up > 0.3 ? 1.12 : 0.95, up > 0.3 ? 0.06 : 0), R, { seg: 5, rings: 3, lump: 0.1, sw: s + 0.1, whole, flat: 0.3 });
    }
    leaves(b, q.c, q.r.clone().multiplyScalar(1.05), q.col, R, Math.round(Math.min(14, 7 * q.R) / (big.length > 3 ? 2 : 1)), Math.min(0.5, 0.25 + q.R * 0.13), s, whole);
  });
  if (!lod) for (const q of small) puff(b, q.c, q.r.clone().multiplyScalar(1.1), q.col, R, { seg: 4, rings: 2, sw: 0.6, lump: 0.1 });
  return b;
}

function conifer(g, parts, R, lod) {
  const b = new B(), trunk = parts.find((p) => p.type === 'CylinderGeometry'), cones = parts.filter((p) => p.type === 'ConeGeometry');
  const top = Math.max(...cones.map((p) => info(p).c.y + p.par.height / 2));
  const sw = (q) => Math.min(1, Math.max(0, q.y / top)) * 0.7;
  const ti = info(trunk); limb(b, V(0, ti.c.y - trunk.par.height / 2 - 0.3, 0), V(0, ti.c.y + trunk.par.height / 2 + 0.5, 0), trunk.par.radiusBottom * 1.1, trunk.par.radiusTop, trunk.col, 5, sw);
  const tier = (c, r, h, col, seg, droop, cap) => {
    const apex = V(c.x, c.y + h / 2, c.z), y0 = c.y - h / 2, ph = R() * 6.28, ctr = V(c.x, y0 + h * 0.2, c.z);
    const rim = [], mid = [];
    for (let i = 0; i < seg * 2; i++) {
      const a = ph + (i / (seg * 2)) * 6.283, tip = i % 2 === 0, k = (tip ? 1.08 : 0.74) * (0.92 + R() * 0.16);
      rim.push(V(c.x + Math.cos(a) * r * k, y0 + (tip ? -droop * r : droop * r * 0.9), c.z + Math.sin(a) * r * k));
      mid.push(V(c.x + Math.cos(a) * r * 0.55, y0 + h * 0.42, c.z + Math.sin(a) * r * 0.55));
    }
    const nrm = (q) => V(q.x - c.x, r * 0.9 + 0.3, q.z - c.z).normalize();
    const colf = (q, k) => { const t = Math.max(0, Math.min(1, (q.y - y0) / h)); return shade(k, 1.12 - t * 0.4, t < 0.1 ? 0.05 : 0); };
    const under = V(c.x, y0 + h * 0.18, c.z), dark = shade(col, 0.55);
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length, k = shade(col, i % 2 ? 0.94 : 1.06);
      if (lod) b.tri(apex, rim[i], rim[j], k, ctr, nrm, sw, colf);
      else { b.tri(apex, mid[i], mid[j], k, ctr, nrm, sw, colf); b.quad(mid[i], rim[i], rim[j], mid[j], k, ctr, nrm, sw, colf); }
      if (!cap) b.tri(under, rim[i], rim[j], dark, apex, () => V(0, -1, 0), sw);
    }
  };
  for (const p of cones) {
    const c = info(p).c, r = p.par.radius, h = p.par.height, cap = white(p.col);
    if (cap) { tier(c.clone().add(V(0, 0.08, 0)), r * 1.12, h, p.col, lod ? 4 : 6, 0.1, true); continue; }
    const n = 1;
    for (let k = 0; k < n; k++) {
      if (n === 1) tier(c, r, h, p.col, lod ? 5 : 7, 0.16);
      else { const hh = h * (k ? 0.72 : 0.62), rr = r * (k ? 0.74 : 1.04), cc = V(c.x, k ? c.y + h / 2 - hh / 2 : c.y - h / 2 + hh / 2, c.z); tier(cc, rr, hh, shade(p.col, k ? 1.08 : 0.96), 7, 0.16); }
    }
  }
  return b;
}

function palm(g, parts, R, lod) {
  const b = new B(), trunk = parts.find((p) => p.type === 'CylinderGeometry'), fr = parts.filter((p) => p.type === 'box'), balls = parts.filter((p) => p.type === 'IcosahedronGeometry');
  const H = trunk.par.height, ti = info(trunk), y0 = ti.c.y - H / 2;
  const sw = (q) => Math.pow(Math.max(0, (q.y - y0) / H), 2) * 0.4;
  const bark = trunk.col.clone().lerp(new THREE.Color(0x8a6238), 0.35);
  const n = lod ? 6 : 12, lean = 0.38 + R() * 0.28, face = R() * 6.283, lx = Math.sin(face), lz = Math.cos(face);
  let px = 0, pz = 0;
  for (let i = 0; i < n; i++) {
    const a = y0 + (H * i) / n, e = y0 + (H * (i + 1)) / n, t = (i + 1) / n;
    const r = (y) => trunk.par.radiusBottom * 1.85 + ((trunk.par.radiusTop * 1.15 - trunk.par.radiusBottom * 1.85) * (y - y0)) / H;
    const nx = lx * lean * t * t, nz = lz * lean * t * t, ring = i % 2 ? 1.12 : 0.9;
    limb(b, V(px, a, pz), V(nx, e, nz), r(a) * ring, r(e) * (i % 2 ? 0.94 : 1.08), shade(bark, i % 2 ? 1.16 : 0.78), lod ? 6 : 8, sw);
    px = nx; pz = nz;
  }
  limb(b, V(0, y0 - 0.25, 0), V(0, y0 + 0.85, 0), trunk.par.radiusBottom * 2.4, trunk.par.radiusBottom * 1.5, shade(bark, 0.72), lod ? 6 : 8);
  const top = V(px, y0 + H + 0.08, pz), crownCol = balls[0] ? balls[0].col : fr[0].col;
  puff(b, top.clone().add(V(0, 0.05, 0)), V(0.38, 0.3, 0.38), shade(crownCol, 0.85), R, { seg: 6, rings: 3, sw: 0.3, lump: 0.05 });
  if (!lod) for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.15; puff(b, top.clone().add(V(Math.cos(a) * 0.28, -0.28, Math.sin(a) * 0.28)), V(0.13, 0.15, 0.13), new THREE.Color(k & 1 ? 0xc4923a : 0xa8742c), R, { seg: 5, rings: 2, sw: 0.12, lump: 0.03 }); }
  const cnt = lod ? 11 : 16, len0 = lod ? 3.7 : 4.5;
  for (let k = 0; k < cnt; k++) {
    const a = (k / cnt) * 6.283 + R() * 0.08, d = V(Math.sin(a), 0, Math.cos(a)), side = V(d.z, 0, -d.x), col = fr[k % fr.length].col;
    const young = k % 4 === 0, len = len0 * (young ? 0.55 : 0.9 + R() * 0.14);
    // Mostly outward, with a shallow arch and a short droop at the tip.
    const at = (t) => {
      const lift = young ? 1.2 : 0.95, drop = young ? 0.28 : 1.15, reach = len * (young ? 0.62 : 1);
      return top.clone().addScaledVector(d, reach * t).add(V(0, lift * Math.sin(t * Math.PI * 0.9) - drop * t * t, 0));
    };
    const nrm = () => V(d.x * 0.2, 1, d.z * 0.2).normalize(), fs = (q) => 0.28 + 0.72 * Math.min(1, Math.hypot(q.x - top.x, q.z - top.z) / len);
    const seg = lod ? 6 : 10;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg, t1 = (i + 1) / seg, A = at(t0), E = at(t1);
      const along = E.clone().sub(A); if (along.lengthSq() > 1e-8) along.normalize();
      const fan = (t) => (lod ? 0.38 : 0.5) * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.98)) * (1 - t * 0.12);
      const w0 = fan(t0), w1 = fan(t1);
      const rib = lod ? 0.08 : 0.055;
      b.both(A.clone().addScaledVector(side, rib), E.clone().addScaledVector(side, rib), E.clone().addScaledVector(side, -rib), shade(col, 0.68), nrm, fs);
      b.both(A.clone().addScaledVector(side, rib), E.clone().addScaledVector(side, -rib), A.clone().addScaledVector(side, -rib), shade(col, 0.64), nrm, fs);
      // A solid feather under the leaflets so the frond still reads from the driving camera.
      b.both(A, A.clone().addScaledVector(side, w0), E.clone().addScaledVector(side, w1), shade(col, 1.08, 0.03), nrm, fs);
      b.both(A, E.clone().addScaledVector(side, w1), E, shade(col, 1.02), nrm, fs);
      b.both(A, E, E.clone().addScaledVector(side, -w1), shade(col, 0.9), nrm, fs);
      b.both(A, E.clone().addScaledVector(side, -w1), A.clone().addScaledVector(side, -w0), shade(col, 0.86), nrm, fs);
      if (lod) continue;
      for (let p = 0; p < 2; p++) {
        const t = t0 + ((p + 0.5) / 2) * (t1 - t0), base = at(t), span = fan(t) * 1.35;
        for (const sd of [1, -1]) {
          const root = base.clone().addScaledVector(side, sd * w0 * 0.55);
          const tip = base.clone().addScaledVector(side, sd * span).addScaledVector(along, span * 0.38).add(V(0, -span * 0.08, 0));
          const lead = tip.clone().addScaledVector(along, 0.1);
          const heel = base.clone().addScaledVector(along, span * 0.28).addScaledVector(side, sd * span * 0.35);
          const kcol = shade(col, sd > 0 ? 1.16 : 0.92, t > 0.55 ? 0.04 : 0);
          b.both(root, tip, heel, kcol, nrm, fs); b.both(root, lead, tip, shade(kcol, 1.04), nrm, fs);
        }
      }
    }
  }
  return b;
}

function bush(g, parts, R, lod, many) {
  const b = new B();
  for (const p of parts) {
    const q = info(p);
    if (q.R < 0.3) { puff(b, q.c, q.r, p.col, R, { seg: 5, rings: 2, sw: 0.6 }); continue; }
    const sw = (v) => Math.min(1, Math.max(0, v.y / (q.c.y + q.r.y)));
    if (many) { puff(b, q.c, q.r.clone().multiplyScalar(1.05), p.col, R, { seg: lod ? 5 : 7, rings: lod ? 2 : 3, lump: 0.12, sw, flat: 0.5 });  continue; }
    puff(b, q.c, q.r.clone().multiplyScalar(0.95), p.col, R, { seg: 6, rings: 3, sw, flat: 0.5 });
    if (lod) continue;
    for (let k = 0; k < (parts.length > 1 ? 1 : 2); k++) { const a = R() * 6.28; puff(b, V(q.c.x + Math.cos(a) * q.r.x * 0.6, q.c.y + q.r.y * 0.15, q.c.z + Math.sin(a) * q.r.z * 0.6), q.r.clone().multiplyScalar(0.6), shade(p.col, 1.1, 0.06), R, { seg: 5, rings: 3, sw, flat: 0.5 }); }
    leaves(b, q.c, q.r, p.col, R, 5, 0.28, 0.7);
  }
  return b;
}

function hedge(g, parts, R, lod) {
  const b = new B(), [h, f] = parts;
  for (let i = 0; i < 4; i++) { const c = V(0, 0.45, -1.3 + i * 0.87); puff(b, c, V(0.55, 0.55, 0.62), h.col, R, { seg: lod ? 5 : 6, rings: 3, sw: 0.3, flat: 0.3 }); if (!lod) puff(b, V((R() - 0.5) * 0.3, 0.95, c.z), V(0.3, 0.16, 0.32), f.col, R, { seg: 5, rings: 2, sw: 0.4 }); }
  return b;
}

function tuft(b, o, h, w, n, c1, c2, R, seg = 2) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + R(), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), L = h * (0.65 + R() * 0.5), lean = L * (0.25 + R() * 0.35), base = o.clone().addScaledVector(d, w * 0.8);
    const col = i % 2 ? c1 : c2, nrm = () => V(d.x * 0.3, 1, d.z * 0.3).normalize();
    const at = (t) => base.clone().addScaledVector(d, lean * t * t).add(V(0, L * t, 0));
    const put = (A, Bq, C) => { for (const [x, y, z] of [[A, Bq, C]]) for (const [q, t] of [x, y, z]) b.v(q, nrm(), shade(col, 0.62 + 0.55 * t, t > 0.8 ? 0.1 : 0), t); };
    let pl = [base.clone().addScaledVector(s, w), 0], pr = [base.clone().addScaledVector(s, -w), 0];
    for (let k = 1; k <= seg; k++) {
      const t = k / seg, m = at(t);
      if (k === seg) { put(pl, pr, [m, 1]); break; }
      const l = [m.clone().addScaledVector(s, w * 0.6), t], r = [m.clone().addScaledVector(s, -w * 0.6), t];
      put(pl, pr, r); put(pl, r, l); pl = l; pr = r;
    }
  }
}
function scrub(g, parts, R) { const b = new B(), h = parts[0].par.height; tuft(b, V(0, -0.05, 0), h * 1.05, 0.09, 9, parts[0].col, parts[1].col, R); return b; }

function rock(g, parts, R, lod) {
  const b = new B();
  for (const p of parts) {
    const q = info(p), snow = white(p.col), seed = R() * 50;
    const geo = new THREE.IcosahedronGeometry(1, lod ? 0 : p.par.detail ? 1 : 1), a = geo.attributes.position;
    const f = (i) => { const d = V(a.getX(i), a.getY(i), a.getZ(i)); let k = 1 + (noise(d.x * 1.7 + seed + d.y, d.z * 1.7 + seed) - 0.5) * (snow ? 0.15 : 0.45); let y = d.y * k; if (!snow && y > 0.55) y = 0.55 + (y - 0.55) * 0.6; return { d, p: V(q.c.x + d.x * k * q.r.x, q.c.y + y * q.r.y, q.c.z + d.z * k * q.r.z) }; };
    for (let i = 0; i < a.count; i += 3) {
      const t = [f(i), f(i + 1), f(i + 2)], fn = t[1].p.clone().sub(t[0].p).cross(t[2].p.clone().sub(t[0].p)).normalize();
      for (const v of t) { const n = snow || p.par.detail ? v.d.clone().lerp(fn, 0.3).normalize() : fn.clone().lerp(v.d, 0.25).normalize(); b.v(v.p, n, shade(p.col, snow ? 0.95 + 0.05 * v.d.y : 0.78 + 0.3 * (v.d.y * 0.5 + 0.5) + (fn.y > 0.6 ? 0.06 : 0)), 0); }
    }
  }
  return b;
}

export function classify(g, st) {
  const parts = g.userData.parts || []; if (!parts.length) return null;
  if (parts.reduce((s, p) => s + p.b - p.a, 0) !== g.attributes.position.count) return null;
  const of = (t) => parts.filter((p) => p.type === t), ico = of('IcosahedronGeometry'), cyl = of('CylinderGeometry'), cone = of('ConeGeometry'), box = of('box');
  if (ico.length + cyl.length + cone.length + box.length !== parts.length) return null;
  const leafy = (c) => green(c) || st.scenery === 'woodland';
  if (cyl.length === 1 && ico.length && box.length >= 6 && box.every((p) => p.par.h < 0.1 && p.par.d > 1.5 && green(p.col))) return 'palm';
  if (box.length === 2 && parts.length === 2 && green(box[0].col) && box[0].par.d > 3 && box[0].par.h < 1.2) return 'hedge';
  if (box.length) return null;
  if (cyl.length && cone.length && !ico.length && cone.some((p) => green(p.col))) return 'conifer';
  if (cone.length >= 4 && cone.length === parts.length && cone.every((p) => p.par.radius < 0.2)) return 'scrub';
  if (cyl.length && ico.length && !cone.length && cyl.every((p) => p.par.radiusBottom < 0.5) && ico.some((p) => leafy(p.col) && info(p).R > 0.5)) return 'broadleaf';
  if (ico.length === parts.length) {
    const big = ico.reduce((m, p) => (info(p).R > info(m).R ? p : m));
    if (green(big.col) || (st.scenery === 'woodland' && parts.length === 2)) return 'bush';
    if (ico.every((p) => info(p).R >= 0.45)) return 'rock';
  }
  return null;
}

export function rebuild(g, kind, count, seed) {
  const parts = g.userData.parts, make = (lod) => { const R = rng(seed); switch (kind) {
    case 'broadleaf': return broadleaf(g, parts, R, lod); case 'conifer': return conifer(g, parts, R, lod); case 'palm': return palm(g, parts, R, lod);
    case 'bush': return bush(g, parts, R, lod, count > 3000); case 'hedge': return hedge(g, parts, R, lod); case 'scrub': return scrub(g, parts, R); default: return rock(g, parts, R, lod); } };
  return { near: make(false), far: kind === 'scrub' ? null : make(true) };
}


// Ready for the graphics chip. sway: how far each corner moves in the wind.
const built = (b) => { const g = new THREE.BufferGeometry(); for (const [k, l] of [['position', b.p], ['normal', b.n], ['color', b.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(b.s, 1)); return g; };
export function richer(geo, st, count) { const kind = classify(geo, st); if (!kind) return null; const { near, far } = rebuild(geo, kind, count, 7 + (geo.attributes.position.count % 97)); return { kind, near: built(near), far: far && built(far) }; }

// ---------- per-setting dressing ----------
// grass: tufts per metre of road on each side. leaf: colours of drifting leaves. air: what floats in the air.
const LOOK = {
  tea: { grass: 3, gh: 0.5, flower: [0xf6f2e6, 0xf2c14e], leaf: [0x5c9a58, 0x8fbf5a, 0xd8c060], leaves: 0.6, cloud: 0.5 },
  ladakh: { grass: 0, pebbles: 0.6, air: 'none', cloud: 0.25 },
  circuit: { grass: 2, gh: 0.35, from: 5.2, leaf: [0x7fa04a, 0xc8b060], leaves: 0.15, cloud: 0.45 },
  sikkim: { grass: 3, gh: 0.6, flower: [0xe0405a, 0xf08aa0], leaf: [0xe0405a, 0xf08aa0, 0x6f9a4a], leaves: 0.5, cloud: 0.8 },
  desert: { grass: 0.35, gh: 0.45, gc: [0xa89a50, 0xc8b070], air: 'sand', cloud: 0.12 },
  highdesert: { grass: 0.5, gh: 0.4, gc: [0xa9a060, 0x8f8a50], pebbles: 0.8, air: 'motes', cloud: 0.3 },
  cliff: { grass: 0.7, gh: 0.4, pebbles: 0.8, leaf: [0xa8b060, 0x7f9a58], leaves: 0.2, cloud: 0.6 },
  pass: { grass: 0.4, gh: 0.35, pebbles: 0.5, air: 'none', cloud: 0.7 },
  plateau: { grass: 3.5, gh: 0.6, flower: [0xf4f0e0, 0xc8a0e0], leaf: [0x55994f, 0x7fb060], leaves: 0.5, cloud: 0.85 },
  ghat: { grass: 3, gh: 0.65, flower: [0xf08a3c, 0xf5d040], leaf: [0x4a8f45, 0x9ab050, 0xd8a040], leaves: 0.8, cloud: 0.5 },
  coast: { grass: 1.6, gh: 0.45, gc: [0x8fae54, 0xb0b868], flower: [0xe070a0], leaf: [0x9ab050, 0xc8a860], leaves: 0.15, cloud: 0.45 },
  boulders: { grass: 1.3, gh: 0.5, gc: [0x9a9a50, 0xb8a860], leaf: [0x7fa850, 0xc8a850], leaves: 0.3, cloud: 0.4 },
  trail: { grass: 4, gh: 0.7, flower: [0xf4f0e0, 0xe8c040], leaf: [0x44834c, 0x7fae48], leaves: 0.5, cloud: 0.8 },
  woodland: { grass: 3, gh: 0.55, flower: [0xf6f2e6, 0xf2d060], cloud: 0.5 },
  streets: { grass: 0, cloud: 0.4 },
  city: { grass: 0, cloud: 0.45, leaf: [0x6aa24c, 0xe0708a, 0xd8b050], leaves: 0.2 },
};


// What a setting is dressed with: grass, drifting leaves, clouds.
export function dressing(st) {
  const L = { ...(LOOK[st.scenery] || { grass: 1, gh: 0.5, cloud: 0.4 }) };
  if (st.scenery === 'woodland') {
    const lv = (st.woods && st.woods.leaves) || [0x5f9446, 0x7aa84c], h = hsl(new THREE.Color(lv[0]));
    const autumn = h.h < 0.14, spring = h.h > 0.8;
    L.leaf = autumn ? lv : spring ? lv.slice(0, 2) : [...lv, 0xc8b050]; L.leaves = autumn ? 1.6 : spring ? 1.4 : st.night ? 0.3 : 0.6; L.litter = autumn ? 1 : spring ? 0.6 : 0.15;
    if (autumn) { L.gc = [0xb08a48, 0xc8a050]; L.flower = null; }
    if (spring) L.flower = [0xf6d0d8, 0xffffff];
    if (st.night) { L.air = 'fireflies'; L.flower = null; }
    if (st.fog[1] < 1200) L.cloud = 0.8;
  }
  if (st.scenery === 'streets') { if (st.city === 'delhi' || (!st.city && st.id === 'delhi') || st.id === 'delhi') Object.assign(L, { grass: 2.5, gh: 0.35, from: 2.2, flower: [0xe0708a, 0xf5c040], leaf: [0x6aa24c, 0xe0708a, 0xd8b050], leaves: 0.5 }); else if (st.id === 'mumbai') Object.assign(L, { cloud: 0.55 }); else Object.assign(L, { leaf: [0xf0a030, 0x8aa050], leaves: 0.15 }); }
  if (st.green) Object.assign(L, { grass: 2.5, gc: null, leaves: 0.6, flower: [0xf4f0e0, 0xe8c040] });
  if (st.id === 'spiti') L.grass = 0.25;
  if (st.weather === 'rain') L.leaves = (L.leaves || 0) * 0.5;

  return { ...L, leaf: L.leaf || [], leaves: L.leaves || 0, litter: L.litter ?? (L.leaves ? 0.12 : 0), air: L.air || (L.leaves ? 'leaves' : 'none'), cloud: L.cloud ?? 0.4 };
}

// Grass, flowers and pebbles beside the road. They are only planted around the car, 40 m of road at a time, so loading stays quick.
const CH = 20, PLANT = 12; // points of road in a stretch; most stretches planted before the first picture
export class Grass {
  // make(geometry, far, count): an empty group of plants to fill in.
  constructor(W, L, much, make) {
    const T = (this.T = W.track), st = W.stage, R = rng(1234), lands = st.colors.lands.map((c) => new THREE.Color(c)), gc = L.gc ? L.gc.map((c) => new THREE.Color(c)) : [shade(lands[1], 0.85), shade(lands[2], 1.05, 0.08)]; Object.assign(this, { W, much, make, kinds: [], at: null, todo: [], H: new Map(), sea: -1e9 });
    this.edge = st.scenery === 'circuit' ? 5 : T.blend0 + 1; W.scene.traverse((m) => { if (m.userData.sea) this.sea = m.position.y; });
    const proto = (fn) => { const b = new B(); fn(b); return built(b); };
    if (L.grass > 0) {
      const gh = L.gh || 0.5, from = L.from ?? 0.5;
      this.kind(proto((b) => tuft(b, V(0, 0, 0), gh, 0.09, 6, gc[0], gc[1], R, 2)), L.grass * 0.6, from, 16, 55);
      this.kind(proto((b) => tuft(b, V(0, 0, 0), gh * 1.3, 0.06, 5, shade(gc[0], 1.1), shade(gc[1], 0.9, 0.1), R, 2)), L.grass * 0.4, from + 0.6, 22, 55, { patch: 0.4 });
      if (L.flower) this.kind(proto((b) => { tuft(b, V(0, 0, 0), gh * 0.8, 0.06, 4, gc[0], gc[1], R, 1); for (let i = 0; i < 4; i++) { const c = V((R() - 0.5) * 0.5, gh * (0.8 + R() * 0.4), (R() - 0.5) * 0.5), col = new THREE.Color(L.flower[i % L.flower.length]), r = 0.08, n = () => V(0, 1, 0); b.both(c.clone().add(V(-r, 0, 0)), c.clone().add(V(0, 0.03, r)), c.clone().add(V(r, 0, 0)), col, n, 1); b.both(c.clone().add(V(-r, 0, 0)), c.clone().add(V(r, 0, 0)), c.clone().add(V(0, 0.03, -r)), col, n, 1); } }), 0.35, from + 0.3, 10, 55, { patch: 0.55 });
    }
    if (L.pebbles) this.kind(proto((b) => { for (let i = 0; i < 3; i++) { const c = V((R() - 0.5) * 0.8, 0, (R() - 0.5) * 0.8), r = 0.1 + R() * 0.14, col = shade(lands[3], 0.8 + R() * 0.4), t = c.clone().add(V(0.03, r, 0)), ring = [0, 1, 2, 3].map((k) => c.clone().add(V(Math.cos(k * 1.57) * r * 1.3, -0.03, Math.sin(k * 1.57) * r))); for (let k = 0; k < 4; k++) b.tri(ring[k], ring[(k + 1) % 4], t, col, c); } }), L.pebbles, 0.4, 14, 60);
  }
  kind(geo, per, from, to, far, { patch = 0.25 } = {}) { const n = Math.round(per * 2 * CH * 2 * 1.6 * this.much); if (n) this.kinds.push({ geo, n, from, to, far, patch, planted: new Map() }); }
  // Height of the ground as drawn.
  corner(i, j) { const T = this.T, C = this.W.stage.mesh || 5, k = i + ':' + j; let h = this.H.get(k); if (h === undefined) { const x = T.minX + i * C, z = T.minZ + j * C, near = T.dist[Math.min(T.nz - 1, Math.max(0, Math.round((j * C) / T.cell))) * T.nx + Math.min(T.nx - 1, Math.max(0, Math.round((i * C) / T.cell)))]; h = near > T.w + T.blend0 + T.blend + 14 ? T.farHeight(x, z) : this.W.landY(x, z, T.nearest(x, z)); this.H.set(k, h); } return h; }
  ground(x, z) { const T = this.T, C = this.W.stage.mesh || 5, u = (x - T.minX) / C, v = (z - T.minZ) / C, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = this.corner(i, j), b = this.corner(i + 1, j), d = this.corner(i, j + 1), e = this.corner(i + 1, j + 1); return g > f ? a + (e - d) * f + (d - a) * g : a + (b - a) * f + (e - b) * g; }
  plant(k, c, which) {
    const T = this.T, R = rng(977 * c + 31 * which + 5), c0 = c * CH, out = [];
    for (let m = 0; m < k.n; m++) {
      const i = Math.min(T.n - 1, c0 + Math.floor(R() * CH)), s = R() < 0.5 ? 1 : -1, wall = T.wall[s > 0 ? 0 : 1][i], from = wall ? Math.max(k.from, 1.7) : k.from, off = from + Math.pow(R(), 1.7) * (k.to - from), al = (R() - 0.5) * 2, turn = R() * 6.283, big = (0.7 + R() * 0.7) * (off < 1.5 ? 0.75 : 1);
      const x = T.x[i] + Math.cos(T.a[i]) * s * (T.w + off) + Math.sin(T.a[i]) * al, z = T.z[i] - Math.sin(T.a[i]) * s * (T.w + off) + Math.cos(T.a[i]) * al; if (noise(x * 0.08, z * 0.08) < k.patch) continue;
      const q = T.nearest(x, z, i, 30); if (q.d < T.w + from - 0.2 || Math.abs(q.i - i) > 25) continue; const d = Math.abs(q.left) - T.w, h = q.h; if (off > 3 && T.nearest(x, z).d < T.w + 0.3) continue;
      let y = this.ground(x, z); if (d < this.edge) y = Math.max(y, h - (0.5 * Math.max(0, d)) / this.edge); if (y < this.sea + 0.6) continue;
      if (Math.abs(this.ground(x + 1, z) - this.ground(x - 1, z)) + Math.abs(this.ground(x, z + 1) - this.ground(x, z - 1)) > 2.6 || this.W.near(x, z).some(([a, b, r]) => r > 1.2 && Math.hypot(a - x, b - z) < r)) continue;
      out.push([x, y - 0.04, z, turn, big]);
    }
    return out;
  }
  // s: metres along the road. all: plant everything in view now, for a start or a reset; otherwise one stretch a picture.
  stream(s, all = false) {
    const T = this.T, hint = T.hint, at = Math.floor(s / 40);
    if (at !== this.at) { this.at = at; this.todo = []; this.kinds.forEach((k, w) => { const reach = Math.ceil(k.far / 40); for (const [c, m] of k.planted) if (Math.abs(c - at) > reach + 1) { if (m) { this.W.scene.remove(m); m.dispose(); } k.planted.delete(c); } for (const o of [0, 1, -1, 2, -2]) { const c = at + o; if (Math.abs(o) <= reach && c >= 0 && c * CH < T.n && !k.planted.has(c)) this.todo.push([Math.abs(o), k, c, w]); } }); this.todo.sort((a, b) => a[0] - b[0]); }
    for (let n = all ? PLANT * 2 : 1; n > 0 && this.todo.length; n--) { const [, k, c, w] = this.todo.shift(), l = this.plant(k, c, w); k.planted.set(c, l.length ? this.make(k.geo, l, k.far) : null); }
    T.hint = hint;
  }
}
