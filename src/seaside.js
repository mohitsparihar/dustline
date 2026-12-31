// Scenery for Japanese coast roads: open sea, sea walls, rocky shore, pines, fishing-town houses and resort hotels,
// with tunnels and bridges wherever the route has them. Each road tunes it with plain data in `seaside`.
// As with woodland scenery, published roads remember where their obstacles stand: move them only under a new name.
import * as THREE from 'three';
import { Exact as Math } from './exact.js';
import { Geo, inkMat } from './ink.js';
import { rng, noise } from './noise.js';
import { DS, TUNNEL, BRIDGE } from './track.js';
import { M4, V, cyl, ico } from './world.js';
import { cedar, broadleaf, chevron, vending, truck, roof, rails } from './woodland.js';

// town, hotels: stretches of the road, as [from, to] shares, lined with houses or hotels. trees: how thick the woods are.
// seaward: false keeps buildings off the side facing the sea. bridge: colour of bridge steel. arch: whether long bridges carry an arch. boats: how many boats lie offshore.
export const SEASIDE = { town: [], hotels: [], trees: 1, bridge: 0xd8452f, arch: true, boats: 14, leaves: [0x3f7a48, 0x5a8f4a], seaward: true };
const WHITE = 0xf4f2ea, CONC = 0xc9c5bb, CONC2 = 0xaaa69e, DARK = 0x2c2a3a, GLASS = 0x3c5470, WOOD = 0x6a4a3c;
// Faces seen from either side; whatever holds them is drawn with a two-sided material.
const both = (g, a, b, c, d, col) => g.quad(a, b, c, d, col);
const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();

// The road surface through a tunnel or over a bridge.
export function inside(w, g, i, j, kind) {
  const T = w.track, c = w.stage.colors, h = T.w, k = kind === TUNNEL ? 0.62 : 1, P = (n, o, y = 0) => w.at(n, o, y), strip = (a, b, col, y = 0) => g.quad(P(i, a, y), P(j, a, y), P(j, b, y), P(i, b, y), col);
  const road = dim(c.road, k), edge = dim(c.edge, kind === TUNNEL ? 0.8 : 1), kerb = kind === TUNNEL ? 0x6e6a66 : CONC;
  strip(-h - 1.4, -h, kerb); strip(-h, -h + 0.3, road); strip(-h + 0.3, -h + 0.48, edge); strip(-h + 0.48, h - 0.48, road); strip(h - 0.48, h - 0.3, edge); strip(h - 0.3, h, road); strip(h, h + 1.4, kerb);
  strip(-0.11, 0.11, c.line ?? 0xf0a020, 0.05);
}

const add = (w, g, mat, shadow = false) => { if (!g.p.length) return null; const m = new THREE.Mesh(g.build(), mat || (w.twoSided ||= inkMat({ side: THREE.DoubleSide }))); m.castShadow = shadow; m.receiveShadow = !mat; w.scene.add(m); return m; };

// A strip swept along the road between two points of its cross-section.
const sweep = (w, g, a, b, p, q, col, step = 2) => { for (let i = a; i < b; i += step) { const j = Math.min(b, i + step), c = typeof col === 'function' ? col(i) : col; both(g, w.at(i, p[0], p[1]), w.at(j, p[0], p[1]), w.at(j, q[0], q[1]), w.at(i, q[0], q[1]), c); } };

function tunnel(w, { a, b }) {
  const T = w.track, W = T.w + 1.4, top = 9.6, prof = [[W, 0], [W, 1.2], [W, 4.6], [W * 0.86, 7], [W * 0.55, 8.9], [0, top]], g = new Geo(), shell = new Geo();
  const cols = [0x8a8478, 0xb4ab98, 0x6a645e, 0x55504e, 0x48444a];
  for (const s of [1, -1]) for (let k = 0; k < prof.length - 1; k++) { const p = [s * prof[k][0], prof[k][1]], q = [s * prof[k + 1][0], prof[k + 1][1]]; sweep(w, g, a, b, p, q, (i) => ((i >> 2) % 3 === 0 ? dim(cols[k], 0.86) : cols[k])); }
  for (const s of [1, -1]) {
    sweep(w, g, a, b, [s * (W - 0.05), 1.2], [s * (W - 0.05), 1.5], 0x3f6f8a);
    for (let i = a + 4; i < b - 4; i += 8) { const x = s * W * 0.7, y = 7.9; both(g, w.at(i, x, y), w.at(i + 2, x, y), w.at(i + 2, x - s * 0.7, y + 0.5), w.at(i, x - s * 0.7, y + 0.5), 0xffc46a); both(g, w.at(i, s * (W - 0.08), 0.7), w.at(i + 1, s * (W - 0.08), 0.7), w.at(i + 1, s * (W - 0.08), 0.9), w.at(i, s * (W - 0.08), 0.9), 0xffe2a0); }
  }
  add(w, g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  // Concrete faces at both ends, and a mound over the first metres where the hillside was cut away.
  const out = W + 9, hi = 13.5, land = w.stage.colors.lands[1];
  for (const [e, dir] of [[a, 1], [b, -1]]) {
    const P = (o, y) => w.at(e, o, y), ring = [...prof.map(([o, y]) => [o, y]), ...prof.slice(0, -1).reverse().map(([o, y]) => [-o, y])];
    const frame = ring.map(([o, y], k) => { const u = k / (ring.length - 1); return k === 0 ? [out, -3] : k === ring.length - 1 ? [-out, -3] : [out - 2 * out * Math.min(1, Math.max(0, (u - 0.1) / 0.8)), u <= 0.1 || u >= 0.9 ? y : hi]; });
    for (let k = 0; k < ring.length - 1; k++) both(shell, P(...ring[k]), P(...ring[k + 1]), P(...frame[k + 1]), P(...frame[k]), CONC);
    for (let k = 0; k < ring.length - 1; k++) { const f = (r) => [r[0] * 1.08, r[1] * 1.06], n = e - dir * 0.2, Q = (r) => { const [x, y, z] = w.at(e, r[0], r[1]), d = (n - e) * DS; return [x + Math.sin(T.a[e]) * d, y, z + Math.cos(T.a[e]) * d]; }; both(shell, Q(ring[k]), Q(ring[k + 1]), Q(f(ring[k + 1])), Q(f(ring[k])), CONC2); }
    const len = Math.min(16, (b - a) >> 1), i0 = dir > 0 ? e : e - len, i1 = dir > 0 ? e + len : e;
    sweep(w, shell, i0, i1, [out, hi - 0.3], [0, hi + 1], land); sweep(w, shell, i0, i1, [0, hi + 1], [-out, hi - 0.3], land);
    for (const s of [1, -1]) sweep(w, shell, i0, i1, [s * out, hi - 0.3], [s * (out + 10), -4], w.stage.colors.lands[0]);
  }
  add(w, shell);
}

function bridge(w, { a, b }, o) {
  const T = w.track, W = T.w + 1.4, g = new Geo(), steel = o.bridge;
  sweep(w, g, a, b, [W, -1.6], [-W, -1.6], CONC2);
  for (const s of [1, -1]) {
    sweep(w, g, a, b, [s * W, 0], [s * W, -1.6], steel); sweep(w, g, a, b, [s * (W - 0.4), 0], [s * (W - 0.4), 0.5], CONC); sweep(w, g, a, b, [s * (W - 0.4), 0.5], [s * W, 0.5], WHITE); sweep(w, g, a, b, [s * W, 0.5], [s * W, 0], CONC2);
    sweep(w, g, a, b, [s * (W - 0.2), 1.05], [s * (W - 0.2), 1.2], WHITE); sweep(w, g, a, b, [s * (W - 0.2), 0.75], [s * (W - 0.2), 0.85], WHITE);
    for (let i = a; i <= b; i += 2) { const [x, y, z] = w.at(i, s * (W - 0.2)); g.box(0.12, 0.7, 0.12, x, y + 0.8, z, WHITE, T.a[i]); }
  }
  for (let i = a + 10; i < b - 6; i += 20) { const [x, y, z] = w.at(i, 0), low = Math.min(T.farHeight(x, z), y - 2) - 6, h = y - 1.6 - low; g.box(T.w * 1.2, h, 2.4, x, low + h / 2, z, CONC2, T.a[i]).box(W * 1.8, 1.2, 3, x, y - 2.1, z, CONC, T.a[i]); }
  // Steel arches over the middle of a long bridge.
  const len = b - a; if (o.arch && len > 50) {
    const n = Math.max(1, Math.round(len / 90)), each = Math.floor((len - 8) / n);
    for (let k = 0; k < n; k++) { const s0 = a + 4 + k * each, H = Math.min(20, 8 + each * 0.16), at = (i) => { const u = (i - s0) / each; return 1 + H * 4 * u * (1 - u); };
      for (let i = s0; i < s0 + each; i += 2) { const j = Math.min(s0 + each, i + 2); for (const s of [1, -1]) { const x = s * (W + 0.3); both(g, w.at(i, x, at(i)), w.at(j, x, at(j)), w.at(j, x, at(j) + 1.1), w.at(i, x, at(i) + 1.1), steel); both(g, w.at(i, x, at(i) + 1.1), w.at(j, x, at(j) + 1.1), w.at(j, x + s * 0.7, at(j) + 1.1), w.at(i, x + s * 0.7, at(i) + 1.1), dim(steel, 0.8));
        if ((i - s0) % 6 === 0 && at(i) > 2.5) { const [px, py, pz] = w.at(i, x); g.box(0.18, at(i), 0.18, px, py + at(i) / 2, pz, steel); } }
        if ((i - s0) % 8 === 0 && at(i) > 11) { const [px, py, pz] = w.at(i, 0); g.box(W * 2 + 0.8, 0.6, 0.6, px, py + at(i) + 0.5, pz, steel, T.a[i]); } } }
  }
  add(w, g, null, true);
}

// Buildings face +z, toward the road. Their footings run deep so they sit on slopes.
const house = (wall, tile, floors, shop) => {
  const g = new Geo(), H = floors * 2.9, W = 7, D = 6.5; g.box(W, H + 8, D, 0, (H - 8) / 2, 0, wall).box(W + 0.1, 8.6, D + 0.1, 0, -3.7, 0, CONC2);
  for (let f = 0; f < floors; f++) { const y = f * 2.9; if (f === 0 && shop) { g.box(5, 2.2, 0.1, 0, 1.2, D / 2 + 0.03, GLASS).box(6.4, 0.7, 0.2, 0, 2.75, D / 2 + 0.1, shop).box(6.6, 0.12, 1.3, 0, 2.35, D / 2 + 0.6, shop, 0, 0.25); continue; }
    for (const x of [-1.8, 1.8]) g.box(1.9, 1.3, 0.1, x, y + 1.6, D / 2 + 0.03, GLASS).box(2.1, 0.1, 0.16, x, y + 0.92, D / 2 + 0.06, WHITE).box(0.08, 1.3, 0.14, x, y + 1.6, D / 2 + 0.05, WHITE);
    for (const s of [1, -1]) g.box(0.1, 1.2, 1.8, s * (W / 2 + 0.03), y + 1.6, 0, GLASS);
    if (f === 1) g.box(5.6, 0.15, 1, 0, y + 0.1, D / 2 + 0.5, CONC).box(5.6, 0.9, 0.08, 0, y + 0.6, D / 2 + 0.98, dim(wall, 0.85)); }
  if (!shop) g.box(1, 2.1, 0.12, 0, 1.1, D / 2 + 0.04, WOOD);
  g.box(W + 0.8, 0.25, D + 0.8, 0, H + 0.1, 0, dim(tile, 0.8)).box(W, 1.6, 0.4, 0, H + 0.8, 0, tile); roof(g, W + 0.8, D + 0.8, H + 0.2, 1.6, tile, dim(tile, 0.82)); return g.build();
};
const hotel = (wall, band, floors, W) => {
  const g = new Geo(), H = floors * 3.2, D = 12; g.box(W, H + 14, D, 0, (H - 14) / 2, 0, wall).box(W + 0.4, 14.5, D + 0.4, 0, -6.75, 0, CONC2);
  for (let f = 1; f < floors; f++) { const y = f * 3.2; g.box(W - 1.5, 1.7, D + 0.12, 0, y + 1.6, 0, GLASS).box(W + 0.12, 1.5, D - 3, 0, y + 1.6, 0, GLASS).box(W + 0.3, 0.3, D + 2, 0, y + 0.3, 0, WHITE).box(W + 0.3, 0.8, 0.15, 0, y + 0.85, D / 2 + 0.95, band); for (let x = -W / 2 + 4; x < W / 2 - 1; x += 5) g.box(0.4, 3, 0.3, x, y + 1.6, D / 2 + 0.1, wall); }
  g.box(W * 0.5, 2.4, 0.2, 0, 1.6, D / 2 + 0.1, GLASS).box(8, 0.5, 4, 0, 3.2, D / 2 + 2, band); for (const x of [-3.5, 3.5]) g.box(0.4, 6, 0.4, x, 0, D / 2 + 3.6, WHITE);
  return g.box(W + 0.6, 0.6, D + 0.6, 0, H + 0.3, 0, band).box(6, 3, 5, W * 0.2, H + 2, -1, wall).box(W * 0.45, 2.2, 0.4, -W * 0.15, H + 2.2, D / 2 - 1, band).box(W * 0.45 - 2, 0.6, 0.5, -W * 0.15, H + 2.2, D / 2 - 1, WHITE).box(0.3, 1.2, 0.3, -W * 0.3, H + 1, D / 2 - 1, DARK).box(0.3, 1.2, 0.3, 0, H + 1, D / 2 - 1, DARK).build();
};
const pine = () => { const g = new Geo(), lean = (y, x, r) => g.add(cyl(r * 0.8, r, 2.6, 5), 0x5a4038, new THREE.Matrix4().makeRotationZ(-0.18).setPosition(x, y, 0)); lean(1, 0, 0.32); lean(3.2, 0.4, 0.26); lean(5.3, 0.8, 0.2); for (const [x, y, z, r] of [[1, 6.8, 0, 2.4], [-0.9, 5.2, 0.4, 1.8], [2.6, 5.6, -0.3, 1.7], [0.4, 4.2, -1, 1.4]]) g.add(ico(r), y > 6 ? 0x3a6a48 : 0x2f5c42, M4(x, y, z).scale(V(1.25, 0.42, 1.1))); return g.box(3.4, 0.2, 0.2, 0.9, 5.3, 0, 0x5a4038).build(); };
const boat = (c) => { const g = new Geo().box(2.4, 1.2, 6, 0, 0.3, -0.5, WHITE).box(2.46, 0.3, 6.05, 0, 0.5, -0.5, c).add(cyl(1.2, 0.5, 1.2, 4).rotateY(Math.PI / 4), WHITE, M4(0, 0.3, 3.2).scale(V(1.41, 1, 1.6))).box(1.6, 1.5, 1.8, 0, 1.6, -1.2, WHITE).box(1.66, 0.5, 1.86, 0, 1.9, -1.2, GLASS).box(1.9, 0.15, 2.1, 0, 2.4, -1.2, c).box(0.12, 3.4, 0.12, 0, 2.5, 1, CONC2).box(0.05, 0.6, 0.9, 0, 3.9, 1.45, c); return g.build(); };
const lamp = () => new Geo().add(cyl(0.08, 0.13, 8, 6), 0xd8dadc, M4(0, 3.8, 0)).box(0.1, 0.1, 2, 0, 7.7, 0.95, 0xd8dadc).box(0.4, 0.18, 0.8, 0, 7.6, 2, 0xfff4d0).build();
const tetrapod = () => { const g = new Geo(); for (const [rx, rz] of [[0, 0], [1.9, 0], [1.9, 2.1], [1.9, 4.2]]) g.add(cyl(0.3, 0.6, 1.6, 6).translate(0, 0.7, 0), 0xb4b0a8, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, rz, 0, 'YXZ')).setPosition(0, 0.5, 0)); return g.build(); };

function water(w) {
  const T = w.track, c = w.stage.colors, mid = T.pose(T.length / 2);
  const m = new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { a: { value: new THREE.Color(c.sea ?? 0x2a7fb0) }, b: { value: new THREE.Color(c.sky2) }, t: { value: 0 } }]),
    vertexShader: 'varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `uniform vec3 a,b; uniform float t; varying vec3 vW;
#include <fog_pars_fragment>
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ float d = length(vW.xz-cameraPosition.xz); vec2 p = vW.xz*vec2(.09,.28)+vec2(t*.25,t*.1); vec2 id = floor(p); vec2 f = fract(p)-.5; float r = h(id);
  float s = step(.72,r)*step(abs(f.x),.32*fract(r*7.))*step(abs(f.y),.07)*(1.-smoothstep(150.,700.,d));
  vec3 c = mix(a, mix(a,b,.35), smoothstep(100.,2500.,d)); c = mix(c, vec3(1.), s*.55); gl_FragColor = vec4(c,1.);
#include <colorspace_fragment>
#include <fog_fragment>
}` });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), m); sea.position.set(mid.x, T.sea, mid.z); w.scene.add(sea); w.tick.push((t) => { m.uniforms.t.value = t; });
  // Foam along the shore.
  const S = T.route.shore, g = new Geo(), y = T.sea + 0.08;
  for (let j = 0; j < S.nz - 1; j++) for (let i = 0; i < S.nx - 1; i++) {
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => [S.x + u * S.c, S.z + v * S.c, T.S[v * S.nx + u]]), pts = [];
    for (let k = 0; k < 4; k++) { const A = q[k], B = q[(k + 1) % 4]; if (A[2] > 0 !== B[2] > 0) { const t = A[2] / (A[2] - B[2]); pts.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } }
    if (pts.length !== 2) continue; const [[x0, z0], [x1, z1]] = pts, L = Math.hypot(x1 - x0, z1 - z0) || 1; let nx = -(z1 - z0) / L, nz = (x1 - x0) / L; if (T.offshore((x0 + x1) / 2 + nx * 4, (z0 + z1) / 2 + nz * 4) < 0) { nx = -nx; nz = -nz; }
    const P = (x, z, o) => [x + nx * o, y, z + nz * o]; g.quad(P(x0, z0, -2), P(x1, z1, -2), P(x1, z1, 5), P(x0, z0, 5), 0xf2f8f6); g.quad(P(x0, z0, 5), P(x1, z1, 5), P(x1, z1, 16), P(x0, z0, 16), new THREE.Color(c.sea ?? 0x2a7fb0).lerp(new THREE.Color(0x7fd0d0), 0.45).getHex());
  }
  add(w, g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

export function seaside(w) {
  const T = w.track, st = w.stage, o = { ...SEASIDE, ...st.seaside }, R = rng(311), km = T.length / 3000, sea = T.sea ?? -1e9;
  const open = (i) => !(T.span && (T.span[i] || T.spans.some((s) => i > s.a - 8 && i < s.b + 8)));
  const within = (l, i) => l.some(([a, b]) => i >= a * T.n && i <= b * T.n), off = (x, z) => (T.S ? T.offshore(x, z) : -100);
  const wetSide = (i, s, d = 40) => { const [x, , z] = w.at(i, s * (T.w + d)); return off(x, z) > 0; };
  if (T.S) water(w);
  for (const s of T.spans) (s.kind === TUNNEL ? tunnel : bridge)(w, s, o);

  // Sea walls on the water side, guardrails elsewhere.
  const seawall = [new Uint8Array(T.n), new Uint8Array(T.n)]; for (let i = 0; i < T.n; i++) for (const k of [0, 1]) seawall[k][i] = open(i) && wetSide(i, k ? -1 : 1, 30) ? 1 : 0;
  rails(w, (i, k) => (T.span && T.span[i]) || seawall[k][i] || within(o.town, i));
  for (let q = 0; q < T.n - 1; q += 60) { const g = new Geo(), e = Math.min(T.n - 1, q + 60); for (let i = q; i < e; i += 2) { const j = Math.min(e, i + 2); if (T.span && T.span[i]) continue; for (const k of [0, 1]) { const s = k ? -1 : 1, a = s * (T.w + 1.05), town = within(o.town, i); if (!seawall[k][i] && !town) continue; if (!T.wall[k][i]) continue; const h = seawall[k][i] ? 1 : 0.25, b = a + s * 0.45, P = (n, x, y) => w.at(n, x, y);
    both(g, P(i, a, -0.6), P(j, a, -0.6), P(j, a, h), P(i, a, h), (i >> 2) & 1 ? CONC : 0xc0bcb2); both(g, P(i, a, h), P(j, a, h), P(j, b, h), P(i, b, h), WHITE); both(g, P(i, b, h), P(j, b, h), P(j, b, -0.6), P(i, b, -0.6), CONC2); } } add(w, g); }

  (st.signs || []).forEach(() => w.board('', '', 0, 1));
  const used = []; for (const sg of st.signs || []) for (const s of [1, -1]) { const [x, , z] = w.at(sg[2] * T.n, s * (T.w + 3)); used.push([x, z, 4]); }
  for (const [kind, f, s, d] of st.sights || []) if (kind) { const [x, , z] = w.at(f * T.n, s * (T.w + d + 5)); used.push([x, z, 16]); }
  const free = (x, z, r = 0) => !used.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + r);

  // Finds room for a building beside the road: dry, clear of other bends, and not too steep.
  const lot = (i, s, gap, half, depth, steep) => {
    if (o.seaward === false && wetSide(i, s, 110)) return null;
    const a = T.a[i], cx = Math.cos(a) * s, cz = -Math.sin(a) * s, ax = Math.sin(a), az = Math.cos(a), d = T.w + gap + depth / 2, x = T.x[i] + cx * d, z = T.z[i] + cz * d; let lo = 1e9, hi = -1e9;
    for (const u of [-0.5, 0, 0.5]) for (const v of [-1, 0, 1]) { const px = x + cx * u * depth + ax * v * half, pz = z + cz * u * depth + az * v * half, q = T.nearest(px, pz); if (q.d < T.w + gap - 0.8 || off(px, pz) > -3) return null; const h = w.landY(px, pz, q); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > steep || !free(x, z, half)) return null; used.push([x, z, half]); return { x, z, y: Math.max(lo + 0.5, Math.min(hi, (lo + hi) / 2 + (depth > 10 ? 3 : 0))), r: a + (s > 0 ? -Math.PI / 2 : Math.PI / 2), s: 1 };
  };
  const houses = [house(0xeee6d2, 0x4a5468, 2), house(0xd8c4a4, 0x7a4a3c, 2), house(0xc8d4d8, 0x3e4a5e, 1), house(0xf2eee4, 0x3f6a8a, 2, 0x2f6fb0), house(0xe6d2c0, 0x5a4a50, 2, 0xc8452f), house(0xdfe4cc, 0x4f6a58, 2, 0x3f8a5a)], hl = houses.map(() => []);
  const hotels = [hotel(0xf2eee6, 0x3f7fb0, 9, 30), hotel(0xe8d8c0, 0xb0603c, 6, 26), hotel(0xdfe6ea, 0x5a6a80, 13, 22), hotel(0xf0e0d8, 0x4a8a7a, 7, 34)], tl = hotels.map(() => []);
  for (const [a, b] of o.hotels) for (let i = Math.ceil(a * T.n); i < b * T.n; i += 22) for (const s of [1, -1]) { const k = Math.floor(R() * 4), gap = 8 + R() * 10; if (!open(i)) continue; const p = lot(i, s, gap, 17, 14, 22); if (p) { tl[k].push(p); w.solid(p.x, p.z, 8); } }
  for (const [a, b] of [...o.town, ...o.hotels]) for (const row of [0, 1]) for (let i = Math.ceil(a * T.n) + row * 3; i < b * T.n; i += 6) for (const s of [1, -1]) { const k = Math.floor(R() * 6), gap = row ? 16 + R() * 14 : 3.2 + R() * 1.5, skip = R() < (row ? 0.35 : 0.12); if (skip || !open(i)) continue; const p = lot(i, s, gap, 4.2, 7, 7); if (p) { hl[k].push(p); if (!row) w.solid(p.x, p.z, 3.6); } }
  // A few houses scattered along the rest of the coast.
  for (let i = 40; i < T.n - 40; i += 70) { const s = R() < 0.5 ? 1 : -1, k = Math.floor(R() * 3); if (!open(i) || within(o.town, i)) continue; const p = lot(i, s, 8, 4.2, 7, 7); if (p) { hl[k].push(p); w.solid(p.x, p.z, 3.6); } }
  hl.forEach((l, k) => l.length && w.scatter(houses[k], l, true, 520)); tl.forEach((l, k) => l.length && w.scatter(hotels[k], l, true, 1400));

  // Lamps, machines and a parked truck in the built-up stretches.
  const lamps = [], vend = [[], []], trucks = [];
  for (let i = 20, n = 0; i < T.n - 20; i += 18, n++) { if (!open(i)) continue; const built = within(o.town, i) || within(o.hotels, i); if (!built && n % 3) continue; const s = wetSide(i, 1, 25) ? -1 : wetSide(i, -1, 25) ? 1 : n & 1 ? 1 : -1, [x, y, z] = w.at(i, s * (T.w + 2)); if (T.nearest(x, z).d < T.w + 1.8) continue; lamps.push({ x, y, z, r: T.a[i] + (s > 0 ? -Math.PI / 2 : Math.PI / 2), s: 1 });
    if (built && n % 4 === 1) { const j = i + 5, [vx, vy, vz] = w.at(j, s * (T.w + 2.4)); if (open(j) && T.nearest(vx, vz).d > T.w + 2.2) { vend[n % 2].push({ x: vx, y: vy, z: vz, r: T.a[j] + (s > 0 ? -Math.PI / 2 : Math.PI / 2), s: 1 }); w.solid(vx, vz, 0.7); } } }
  if (lamps.length) w.scatter(lamp(), lamps, false, 400); vend.forEach((l, k) => l.length && w.scatter(vending(k ? 0xd8452f : 0x2f6fc0), l, false, 260));
  for (const f of [0.3, 0.7]) { const i = Math.round(f * T.n); if (!open(i)) continue; const p = lot(i, 1, 3, 2, 2, 3) || lot(i, -1, 3, 2, 2, 3); if (p) { p.r += Math.PI / 2; trucks.push(p); w.solid(p.x, p.z, 1.4); } }
  if (trucks.length) w.scatter(truck(), trucks, true, 300);
  const chev = [[], []]; for (const n of T.notes) { if (n.grade > 3) continue; for (const u of [0.35, 0.7]) { const i = Math.min(T.n - 1, Math.round((n.s + (n.end - n.s) * u) / DS)); if (!open(i)) continue; const [x, y, z] = w.at(i, n.dir * (T.w + 2.1)); if (T.nearest(x, z).d > T.w + 1.8) chev[n.dir > 0 ? 0 : 1].push({ x, y: y - 0.1, z, r: T.a[i] + Math.PI + n.dir * 0.7, s: 1 }); } }
  chev.forEach((l, k) => l.length && w.scatter(chevron(k ? -1 : 1), l, false, 300));

  // Pines near the water, woods further in.
  const reach = Math.min(100, (st.reach || 110) - 4), dry = (x, z, q) => off(x, z) < -6 && (o.seaward || !wetSide(q.i, q.left > 0 ? 1 : -1, 110)) && free(x, z, 2) && !(T.span && T.span[q.i] && (T.span[q.i] === BRIDGE || T.deep[q.i] < 40) && q.d < T.w + 20);
  const all = w.spots(Math.round(1500 * o.trees * km), 5, reach, dry), pines = [], ced = [], leaf = o.leaves.map(() => []);
  for (const t of all) { const r = R(); if (off(t.x, t.z) > -70 || r < 0.15) pines.push(t); else if (noise(t.x * 0.02, t.z * 0.02) < 0.4) ced.push(t); else leaf[Math.floor(R() * leaf.length)].push(t); }
  w.block(all.filter((t) => t.d < T.w + 25 && !(T.span && T.span[T.nearest(t.x, t.z).i])), 0.4);
  if (pines.length) w.scatter(pine(), pines, true, 450); if (ced.length) w.scatter(cedar([0x2c5a48, 0x3a6e52]), ced, true, 450); leaf.forEach((l, k) => l.length && w.scatter(broadleaf(o.leaves[k]), l, true, 450));
  const bush = w.spots(Math.round(500 * km), 2.6, 24, dry); if (bush.length) w.scatter(new Geo().add(ico(0.7), 0x4f8446, M4(0, 0.2, 0).scale(V(1.4, 0.75, 1.1))).build(), bush, false, 170);
  if (!T.S) return;

  // Rocks and concrete blocks at the water's edge, stacks offshore, and boats.
  const rocks = [], pods = [], stacks = [];
  for (let i = 0; i < T.n; i += 3) for (const s of [1, -1]) { const r = R(), sc = 0.8 + R() * 1.4; if (T.span && T.span[i]) continue; for (let d = 6; d < 90; d += 4) { const [x, , z] = w.at(i, s * (T.w + d)); if (off(x, z) < 1) continue; if (r < 0.55) (noise(i * 0.02, s) > 0.55 ? pods : rocks).push({ x, z, y: sea - 0.3, r: r * 40, s: sc }); break; } }
  for (let k = 0; k < 60 && stacks.length < 10; k++) { const i = Math.floor(R() * T.n), s = R() < 0.5 ? 1 : -1, [x, , z] = w.at(i, s * (120 + R() * 120)), sc = 0.7 + R() * 1.2; if (off(x, z) > 60 && T.nearest(x, z).d > 90) stacks.push({ x, z, y: sea - 1, r: k, s: sc }); }
  if (rocks.length) w.scatter(new Geo().add(ico(1.3), 0x6e6a6c, M4(0, 0.4, 0).scale(V(1.3, 0.9, 1))).add(ico(0.8), 0x7e7a7a, M4(1.3, 0.2, 0.5)).build(), rocks, false, 400);
  if (pods.length) w.scatter(tetrapod(), pods, false, 300);
  if (stacks.length) w.scatter(new Geo().add(ico(9, 1), 0x6a6468, M4(0, 5, 0).scale(V(1, 1.3, 0.8))).add(ico(5, 1), 0x7a7478, M4(8, 2, 2)).add(ico(6, 1), 0x3f6e48, M4(0, 15, 0).scale(V(1.1, 0.5, 0.9))).build(), stacks, false, 1500);
  const boats = [[], []]; for (let k = 0; k < 400 && boats[0].length + boats[1].length < o.boats; k++) { const i = Math.floor(R() * T.n), s = R() < 0.5 ? 1 : -1, [x, , z] = w.at(i, s * (40 + R() * 200)), r = R() * 6.28; if (off(x, z) > 24 && T.nearest(x, z).d > 35) boats[k & 1].push({ x, z, y: sea, r, s: 1.3 }); }
  boats.forEach((l, k) => l.length && w.scatter(boat(k ? 0xd8452f : 0x2f6fc0), l, false, 900));
}
