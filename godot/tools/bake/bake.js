// Bakes stages, scenery and car models from the original Dustline (Three.js) generators
// into flat binary data for Godot. Runs in headless Chrome; see tools/bake/run.mjs.
import * as THREE from 'three';
import { classify, rebuild, dress, roadUV } from './enhance.js';
import { World } from 'SRC/world.js';
import { Track, DS } from 'SRC/track.js';
import { STAGES, LEVELS } from 'SRC/stages.js';
import { buildCar, GARAGE } from 'SRC/cars.js';
import { CARS, SURFACES, HANDLING } from 'SRC/physics.js';
import { PRESETS, DEFAULT } from 'SRC/handling.js';
import { roadFrom, carFrom } from 'SRC/content.js';
import { DRIFT_STAMPS, DRIFT_NAMES } from 'SRC/score.js';
import { passing } from 'SRC/landmarks.js';
import { pages, pageOf, paperOf, places, mapWidth, rowsFor, HOME_PAGE } from 'SRC/map.js';
import { paceCar } from 'SRC/pace.js';
import { COURSES, LAB_SURFACES, labStage } from 'SRC/playground.js';

const STAMPS = { munnar: [165, 132, 112], khardung: [195, 158, 138], noida: [200, 160, 137], zuluk: [188, 154, 136], sam: [115, 95, 80], gata: [145, 115, 99], zojila: [182, 145, 123], sela: [155, 123, 105], sohra: [160, 127, 109], amboli: [161, 128, 110], ecr: [92, 79, 68] };
const hex = (v) => '#' + v.toString(16).padStart(6, '0');
const BUILTIN = CARS.length;

// ---------- output packing ----------
const srgb = new Map();
function col32(r, g, b) {
  const key = r + ',' + g + ',' + b; let v = srgb.get(key);
  if (v === undefined) { const c = new THREE.Color().setRGB(r, g, b).convertLinearToSRGB(); v = Math.round(c.r * 255) | (Math.round(c.g * 255) << 8) | (Math.round(c.b * 255) << 16); srgb.set(key, v); }
  return v;
}
class Pack {
  constructor() { this.parts = []; this.size = 0; this.geos = []; this.gid = new Map(); this.tex = []; this.tid = new Map(); }
  put(arr) { const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); const off = this.size; this.parts.push(b); this.size += b.length; const pad = (8 - (b.length % 8)) % 8; if (pad) { this.parts.push(new Uint8Array(pad)); this.size += pad; } return [off, b.length]; }
  // Positions are snapped to `q` metres so they compress well. Normals are left out: the shader shades flat faces.
  geo(src, { q = 0, slot = null, matrix = null, normals = false, ruv = null } = {}) {
    if (!matrix && this.gid.has(src)) return this.gid.get(src);
    let g = src.index ? src.toNonIndexed() : src;
    if (matrix) { g = g.clone(); g.applyMatrix4(matrix); }
    const p = g.attributes.position, c = g.attributes.color, uv = g.attributes.uv, N = p.count;
    const P = new Float32Array(N * 3), K = new Uint8Array(N * 4), U = new Float32Array(N * 2);
    const snap = q ? (v) => Math.round(v / q) * q : (v) => v;
    for (let t = 0; t < N; t += 3) for (let k = 0; k < 3; k++) {
      const i = t + k, o = t + (k === 0 ? 0 : 3 - k); // three.js is counter-clockwise, Godot clockwise
      P[o * 3] = snap(p.getX(i)); P[o * 3 + 1] = snap(p.getY(i)); P[o * 3 + 2] = snap(p.getZ(i));
      if (c) { const v = col32(c.getX(i), c.getY(i), c.getZ(i)); K[o * 4] = v & 255; K[o * 4 + 1] = (v >> 8) & 255; K[o * 4 + 2] = (v >> 16) & 255; K[o * 4 + 3] = slot ? slot[i] : 255; }
      if (uv) { U[o * 2] = uv.getX(i); U[o * 2 + 1] = 1 - uv.getY(i); }
    }
    const e = { n: N, p: this.put(P) };
    if (ruv) { for (let t = 0; t < N; t += 3) for (let k = 0; k < 3; k++) { const i = t + k, o = t + (k === 0 ? 0 : 3 - k); U[o * 2] = Math.round(ruv.uv[i * 2] * 64) / 64; U[o * 2 + 1] = Math.round(ruv.uv[i * 2 + 1] * 64) / 64; K[o * 4 + 3] = ruv.kind[i] * 16; } }
    if (c) e.c = this.put(K);
    if (ruv) e.uv = this.put(U);
    if (normals) { const n = g.attributes.normal, A = new Float32Array(N * 3); for (let t = 0; t < N; t += 3) for (let k = 0; k < 3; k++) { const i = t + k, o = t + (k === 0 ? 0 : 3 - k); A[o * 3] = n.getX(i); A[o * 3 + 1] = n.getY(i); A[o * 3 + 2] = n.getZ(i); } e.nrm = this.put(A); }
    if (uv && !c) e.uv = this.put(U);
    this.geos.push(e); const id = this.geos.length - 1; if (!matrix) this.gid.set(src, id); return id;
  }
  built(b) {
    const N = b.p.length / 3, P = new Float32Array(N * 3), Nn = new Float32Array(N * 3), K = new Uint8Array(N * 4), col = new THREE.Color();
    for (let t = 0; t < N; t += 3) for (let k = 0; k < 3; k++) {
      const i = t + k, o = t + (k === 0 ? 0 : 3 - k);
      for (let a = 0; a < 3; a++) { P[o * 3 + a] = Math.round(b.p[i * 3 + a] * 256) / 256; Nn[o * 3 + a] = Math.round(b.n[i * 3 + a] * 32) / 32; }
      col.setRGB(Math.min(1, b.c[i * 3]), Math.min(1, b.c[i * 3 + 1]), Math.min(1, b.c[i * 3 + 2])).convertLinearToSRGB();
      K[o * 4] = Math.round(col.r * 255); K[o * 4 + 1] = Math.round(col.g * 255); K[o * 4 + 2] = Math.round(col.b * 255); K[o * 4 + 3] = Math.round(Math.min(1, b.s[i]) * 255);
    }
    this.geos.push({ n: N, p: this.put(P), nrm: this.put(Nn), c: this.put(K) }); return this.geos.length - 1;
  }
  texture(t, lossy = true) { if (!this.tid.has(t)) { this.tid.set(t, this.tex.length); this.tex.push(lossy ? t.image.toDataURL('image/webp', 0.9) : t.image.toDataURL('image/png')); } return this.tid.get(t); }
  done(meta) { return { meta: { ...meta, geos: this.geos }, tex: this.tex, blob: new Blob(this.parts) }; }
}
const xf = (m) => { const e = m.elements; return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10], e[12], e[13], e[14]]; };

// ---------- cars ----------
// Paint slots ride in the alpha channel: 255 fixed colour, 0 first paint, 128 second paint, 64 first paint darkened (door seams).
function bakeCar(i) {
  const info = GARAGE[i], keep = info.paints;
  info.paints = [[0x804020, 0x208040], [0x402080, 0x808020]];
  const A = buildCar(i, 0), B = buildCar(i, 1); info.paints = keep;
  const slots = (ga, gb) => { const a = ga.attributes.color, b = gb.attributes.color, s = new Uint8Array(a.count).fill(255), one = new THREE.Color(0x804020), two = new THREE.Color(0x208040), is = (k, q) => Math.abs(a.getX(k) - q.r) < 1e-5 && Math.abs(a.getY(k) - q.g) < 1e-5;
    for (let k = 0; k < a.count; k++) if (a.getX(k) !== b.getX(k) || a.getY(k) !== b.getY(k)) s[k] = is(k, one) ? 0 : is(k, two) ? 128 : 64; return s; };
  const pk = new Pack(), [mesh, line, ...plates] = A.body.children, wm = A.wheels[0].children[0];
  const meta = { kind: 'car', body: pk.geo(mesh.geometry, { normals: true, slot: slots(mesh.geometry, B.body.children[0].geometry) }), hull: pk.geo(line.geometry), mid: mesh.position.z,
    wheel: pk.geo(wm.geometry, { normals: true, slot: slots(wm.geometry, B.wheels[0].children[0].geometry) }), wheels: A.wheels.map((w) => [w.position.x, w.position.y, w.position.z]),
    plate: pk.geo(plates[0].geometry), plateTex: pk.texture(plates[0].material.map, false), plates: plates.map((d) => { d.updateMatrix(); return xf(d.matrix); }) };
  return pk.done(meta);
}

// ---------- stages ----------
function stageInfo(s, T) {
  const c = {}; for (const [k, v] of Object.entries(s.colors)) c[k] = Array.isArray(v) ? v.map(hex) : hex(v);
  return { id: s.id, name: s.name, road: s.road || '', region: s.region || '', place: s.place || '', surface: s.surface, off: s.off, surfaceName: s.surfaceName,
    patch: s.patch ? s.patch.surface : '', tight: !!s.tight, level: s.level || 1, lat: s.lat || 0, page: pageOf(s), times: STAMPS[s.id] || s.times || [0, 0, 0], drift: DRIFT_STAMPS[s.id] || [1e9, 1e9, 1e9],
    colors: c, tint: hex(s.tint), light: s.light, fog: s.fog, night: !!s.night, weather: s.weather || '', scenery: s.scenery, lab: s.lab || '',
    sights: s.lab ? [] : passing(s).map((p) => [p[1], p[4]]), km: (T.finish - T.start) / 1000 };
}

function bakeWorld(s) {
  const T = new Track(s).prepare(), W = new World(T), pk = new Pack(), items = [];
  const cull = new Map(W.cull.map(([m, , d]) => [m, d]));
  // Find spinning parts (wind turbines) by running the world's tickers.
  const before = new Map(); W.scene.traverse((o) => before.set(o, o.rotation.z));
  for (const f of W.tick) f(1, new THREE.Vector3());
  const spin = new Map(); let si = 0; W.scene.traverse((o) => { if (o.rotation.z !== before.get(o)) { spin.set(o, si++); o.rotation.z = 0; } });
  W.scene.updateMatrixWorld(true);
  const mtx = new THREE.Matrix4();
  const E = new Pack(), swap = {}, counts = new Map(), stats = {}; let roadAt = 0, seed = 7;
  if (!s.lab) W.scene.traverse((o) => { if (o.isInstancedMesh) counts.set(o.geometry, (counts.get(o.geometry) || 0) + o.count); });
  W.scene.traverse((o) => {
    if (o === W.dome) return;
    if (o.isLineSegments && o.frustumCulled) { items.push({ lines: pk.put(new Float32Array(o.geometry.attributes.position.array)), color: '#' + o.material.color.getHexString(), opacity: o.material.opacity }); return; }
    if (!o.isMesh) return;
    const far = cull.get(o) || 0;
    if (o.isInstancedMesh) {
      const buf = new Float32Array(o.count * 12);
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, mtx); const e = mtx.elements; const r = (v) => Math.round(v * 512) / 512, o3 = (v) => Math.round(v * 128) / 128; buf.set([r(e[0]), r(e[4]), r(e[8]), o3(e[12]), r(e[1]), r(e[5]), r(e[9]), o3(e[13]), r(e[2]), r(e[6]), r(e[10]), o3(e[14])], i * 12); }
      const gid = pk.geo(o.geometry, { q: 1 / 512 });
      if (!s.lab && !(gid in swap)) { const kind = classify(o.geometry, s); if (kind) { const r = rebuild(o.geometry, kind, counts.get(o.geometry), seed++); swap[gid] = { kind, near: E.built(r.near), far: r.far ? E.built(r.far) : -1 }; stats[kind] = (stats[kind] || 0) + counts.get(o.geometry); } }
      items.push({ g: gid, inst: pk.put(buf), count: o.count, cast: o.castShadow, far });
      return;
    }
    const ident = o.matrixWorld.equals(new THREE.Matrix4());
    const it = { cast: o.castShadow, far };
    if (!o.receiveShadow) it.norecv = true;
    if (o.material.map) { it.g = pk.geo(o.geometry); it.tex = pk.texture(o.material.map); it.two = o.material.side === THREE.DoubleSide; }
    else if (o.material !== W.mat) { it.g = pk.geo(o.geometry); it.color = '#' + o.material.color.getHexString(); }
    else if (o.userData.kind === 'road' && !s.lab) { it.g = pk.geo(o.geometry, { q: 1 / 256, ruv: roadUV(o.geometry, T, s, roadAt) }); roadAt += 60; it.kind = 'road'; }
    else { it.g = pk.geo(o.geometry, { q: o.receiveShadow || o.castShadow ? 1 / 256 : 1 / 16 }); if (o.userData.kind) it.kind = o.userData.kind; }
    if (!ident) it.xf = xf(o.matrixWorld);
    if (spin.has(o)) it.spin = spin.get(o);
    items.push(it);
  });
  // Track data for the physics.
  const n = T.n, flags = new Uint8Array(n), names = [s.surface];
  for (let i = 0; i < n; i++) { const sn = T.mix ? T.mix[i] : T.patch[i] ? s.patch.surface : s.surface; let k = names.indexOf(sn); if (k < 0) k = names.push(sn) - 1; flags[i] = (T.wall[0][i] ? 1 : 0) | (T.wall[1][i] ? 2 : 0) | (k << 2); }
  // Only ground near the road can be driven on; flatten the rest so it compresses.
  const far = new Float32Array(T.far); for (let i = 0; i < far.length; i++) if (T.dist[i] > 110) far[i] = 0;
  const track = { n, w: T.w, blend0: T.blend0, blend: T.blend, length: T.length, start: T.start, finish: T.finish, minX: T.minX, minZ: T.minZ, cell: T.cell, nx: T.nx, nz: T.nz, names,
    x: pk.put(T.x), y: pk.put(T.y), z: pk.put(T.z), a: pk.put(T.a), k: pk.put(Float64Array.from(T.k)), flags: pk.put(flags), far: pk.put(far),
    solids: pk.put(Float64Array.from(W.solids.list.flat())), notes: T.notes.map((q) => [q.s, q.end, q.dir, q.grade]) };
  // The pace car: one clean run by the automatic driver, replayed at whatever speed the next stamp needs.
  let pace = null;
  if (!s.lab) {
    if (window.keepPace) pace = 'keep'; else for (const [ci, how] of [[3, 'rally'], [4, 'arcade'], [2, 'rally']]) {
      const P = PRESETS[how], car = new P.physics.Vehicle(CARS[ci], (x, z) => T.ground(x, z), 0, P.how); car.assist = 0.5;
      const p = paceCar(T, car, P.physics, (x, z) => W.near(x, z), 1);
      if (p) { pace = { g: pk.put(Float32Array.from(p.g)), rate: p.rate, splits: p.splits }; break; }
    }
    if (!pace) throw new Error('no pace run for ' + s.id);
  }
  const out = pk.done({ kind: 'world', id: s.id, items, track, pace });
  if (!s.lab) { const D = dress(W, T, s), ids = D.protos.map((b) => E.built(b));
    out.extra = E.done({ swap, look: D.look, w: T.w, stats, grass: D.kinds.map((k) => ({ g: ids[k.g], far: k.far, chunks: k.chunks.map((c) => E.put(Float32Array.from(c))) })) }); }
  return out;
}

// ---------- catalogue ----------
function catalogue() {
  const tracks = STAGES.map((s) => new Track(s)), stages = STAGES.map((s, i) => stageInfo(s, tracks[i]));
  const pg = pages(STAGES).map((p) => {
    const here = STAGES.map((s, i) => i).filter((i) => pageOf(STAGES[i]) === p.id), home = p === HOME_PAGE, rows = home ? 3 : rowsFor(here.length);
    const sp = places(here.map((i) => STAGES[i]), rows, 0);
    here.forEach((i, k) => { const T = tracks[i], pts = []; for (let j = 0; j < T.n; j += 3) pts.push(Math.round(T.x[j]), Math.round(T.z[j])); pts.push(Math.round(T.x[T.n - 1]), Math.round(T.z[T.n - 1]));
      stages[i].spot = [sp[k].x, sp[k].y]; stages[i].shape = pts; });
    return { id: p.id, label: p.label, about: p.about || '', paper: paperOf(p), width: mapWidth(here.length, rows), rows };
  });
  const presets = {}; for (const [k, v] of Object.entries(PRESETS)) presets[k] = { name: v.name, pace: v.pace, drift: v.drift || 1, about: v.about, ...(v.goals ? { goals: v.goals } : {}) };
  return { cars: CARS, garage: GARAGE.map((g, i) => ({ ...g, body: g.body ?? i, paints: g.paints.map((p) => p.map(hex)) })), surfaces: SURFACES, handling: HANDLING, presets, presetIds: Object.keys(PRESETS), defaultPreset: DEFAULT,
    levels: LEVELS, stampNames: ['Home', 'Quick', 'Flying'], driftNames: DRIFT_NAMES, home: [1, 1.25, 1.12, 1.05, 1], start: 'mumbai', pages: pg, stages,
    courses: COURSES.map((c) => ({ ...stageInfo(labStage(c.id), new Track(labStage(c.id))), about: c.about, open: !!c.open, mix: !!c.mix })), labSurfaces: LAB_SURFACES, labColors: Object.fromEntries(LAB_SURFACES.map((n) => [n, hex(labStage('straight', n).colors.road)])) };
}

const post = (name, body) => fetch('/out/' + name, { method: 'POST', body });
window.setup = async (extra) => {
  await document.fonts.load('900 40px "Big Shoulders Display"'); await document.fonts.load('800 40px Overpass');
  for (const { kind, id, rev, data } of extra) {
    if (kind === 'car') { const c = carFrom(id, data); CARS[id] = c.spec; CARS.push(c.spec); GARAGE.push(c.look); } else STAGES.push(roadFrom(id, rev, data));
  }
  return { stages: STAGES.map((s) => s.id), cars: CARS.map((c) => c.id), courses: COURSES.map((c) => 'lab-' + c.id) };
};
window.bake = async (what) => {
  if (what === 'catalogue') { await post('game.json', JSON.stringify(catalogue())); return 'ok'; }
  const ci = CARS.findIndex((c) => c.id === what);
  const r = ci >= 0 ? bakeCar(ci) : bakeWorld(what.startsWith('lab-') ? labStage(what.slice(4)) : STAGES.find((s) => s.id === what));
  if (r.extra) { await post(what + '.e.json', JSON.stringify(r.extra.meta)); await post(what + '.e.bin', r.extra.blob); }
  await post(what + '.json', JSON.stringify(r.meta)); await post(what + '.bin', r.blob);
  for (let i = 0; i < r.tex.length; i++) await post(`${what}_${i}.${r.tex[i].startsWith('data:image/webp') ? 'webp' : 'png'}`, await (await fetch(r.tex[i])).blob());
  return { stats: r.extra?.meta.stats, geos: r.meta.geos.length, items: r.meta.items?.length, bytes: r.blob.size, tex: r.tex.length };
};
