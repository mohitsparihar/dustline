// First playable Bengaluru slice in Dustline's poster language.
// Street notes used here: MG Road metro and median, Brigade Road retail, Church Street pavers,
// Dr Ambedkar Road with Vidhana Soudha and the High Court, Cubbon trees, Avenue Road umbrellas,
// and the KR Market flyover. No Street View imagery is used.
import * as THREE from 'three';
import { ink, inkMat, Geo } from '../ink.js';

const canvas = document.getElementById('view');
const streetEl = document.getElementById('street');
const speedEl = document.querySelector('#speed b');

const PAL = {
  sky: 0x86bdd6, horizon: 0xf6e3bd, sun: 0xfff3c8, ink: 0x243044,
  road: 0x5c616c, paver: 0x8a8680, edge: 0xf5f1e4, lawn: 0x6e9a48,
  park: 0x3f7a42, plaster: 0xe8d4b0, cream: 0xf3ead4, stone: 0xe4d8c0,
  glass: 0x22304a, metro: 0xf0c43a, red: 0xb4453a, leaf: 0x3f8a46,
  leaf2: 0x5aa04c, trunk: 0x6b4a38, autoG: 0x2f8f4a, autoY: 0xf0c43a,
  bus: 0x2f6fc0, tyre: 0x1c1a2b, kerbB: 0x2a2838, lamp: 0xfff2b8,
};

ink.uInk.value.set(PAL.ink);
ink.uTint.value.set(0xfff4de);
ink.uDot.value = 5;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(PAL.sky);
scene.fog = new THREE.Fog(PAL.horizon, 90, 280);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
const sun = new THREE.DirectionalLight(0xffffff, Math.PI);
sun.position.set(40, 70, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 180 });
scene.add(sun, sun.target, new THREE.HemisphereLight(0xfff6e4, 0xc8d8a0, 1.15));

const mat = inkMat();
const add = (geo, cast = true) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m;
};

const cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n);
const ico = (r) => new THREE.IcosahedronGeometry(r, 0);
const dome = (r) => new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
const M4 = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

// Driveable rectangles, metres. Layout is a readable slice, not a scale city plan.
const ROADS = [
  { name: 'Mahatma Gandhi Road', x0: -96, x1: 96, z0: -6.4, z1: 6.4 },
  { name: 'Dr Ambedkar Road', x0: -30, x1: -10, z0: -6.4, z1: 40 },
  { name: 'Brigade Road', x0: 17, x1: 33, z0: -82, z1: 6.4 },
  { name: 'Church Street', x0: 47.4, x1: 58.2, z0: -62, z1: 6.4 },
  { name: 'Avenue Road', x0: -79, x1: -65, z0: -56, z1: 6.4 },
  { name: 'Nawab Hyder Ali Khan Road', x0: -92, x1: -52, z0: -68, z1: -56 },
];

function onRoad(x, z, pad = 0.4) {
  return ROADS.some((r) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad);
}
function streetAt(x, z) {
  const hit = ROADS.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
  return hit ? hit.name : 'Cubbon side';
}

function ground() {
  const g = new Geo();
  g.box(240, 0.4, 220, 0, -0.22, -6, PAL.lawn);
  g.box(70, 0.42, 52, -22, -0.18, 32, PAL.park);
  for (const r of ROADS) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const col = r.name === 'Church Street' ? PAL.paver : PAL.road;
    g.box(w, 0.08, d, cx, 0.02, cz, col);
  }
  // MG Road black-and-white median
  for (let x = -94; x < 94; x += 2.2) g.box(1.1, 0.16, 1.1, x, 0.1, 0, (x / 2.2) & 1 ? PAL.edge : PAL.kerbB);
  add(g.build(), false);
}

function kerbs() {
  const g = new Geo();
  const strip = (x0, x1, z0, z1) => {
    const alongX = x1 - x0 > z1 - z0;
    if (alongX) {
      for (let x = x0; x < x1; x += 1.6) {
        g.box(0.8, 0.28, 0.45, x, 0.14, z0 - 0.3, ((x / 1.6) | 0) & 1 ? PAL.edge : PAL.kerbB);
        g.box(0.8, 0.28, 0.45, x, 0.14, z1 + 0.3, ((x / 1.6) | 0) & 1 ? PAL.edge : PAL.kerbB);
      }
    } else {
      for (let z = z0; z < z1; z += 1.6) {
        g.box(0.45, 0.28, 0.8, x0 - 0.3, 0.14, z, ((z / 1.6) | 0) & 1 ? PAL.edge : PAL.kerbB);
        g.box(0.45, 0.28, 0.8, x1 + 0.3, 0.14, z, ((z / 1.6) | 0) & 1 ? PAL.edge : PAL.kerbB);
      }
    }
  };
  for (const r of ROADS) strip(r.x0, r.x1, r.z0, r.z1);
  add(g.build(), false);
}

function rainTree(g, x, z, s = 1) {
  g.add(cyl(0.18 * s, 0.32 * s, 4.4 * s, 5), PAL.trunk, M4(x, 2.1 * s, z));
  g.add(ico(2.1 * s), PAL.leaf, M4(x, 4.6 * s, z).scale(new THREE.Vector3(1.25, 0.75, 1.2)));
  g.add(ico(1.4 * s), PAL.leaf2, M4(x + 0.8 * s, 5.5 * s, z + 0.2 * s));
  g.add(ico(1.2 * s), PAL.leaf, M4(x - 0.7 * s, 5.3 * s, z - 0.3 * s));
}

function trees() {
  const g = new Geo();
  for (let x = -90; x <= 90; x += 11) {
    if (x > -28 && x < -12) continue;
    rainTree(g, x, 10.2, 1.05);
    rainTree(g, x + 4, -10.4, 0.95);
  }
  for (let z = 14; z < 40; z += 9) rainTree(g, -33, z, 1.1), rainTree(g, -7, z, 1);
  for (let i = 0; i < 28; i++) {
    const x = -48 + (i % 7) * 7, z = 16 + Math.floor(i / 7) * 9;
    if (x > -30 && x < -10) continue;
    rainTree(g, x, z, 1.15 + (i % 3) * 0.08);
  }
  for (let z = -74; z < -12; z += 12) rainTree(g, 35.4, z, 0.9);
  rainTree(g, 60.5, -18, 1); rainTree(g, 45.5, -34, 0.85);
  add(g.build());
}

function glassBlock(g, x, z, w, d, h, face) {
  g.box(w, h, d, x, h / 2, z, 0xf0e4cc);
  const inward = face === 'n' || face === 's' ? d : w;
  for (let y = 2.2; y < h - 1; y += 3.1) {
    if (face === 's') g.box(w - 0.8, 1.3, 0.12, x, y, z - d / 2 - 0.02, PAL.glass);
    if (face === 'n') g.box(w - 0.8, 1.3, 0.12, x, y, z + d / 2 + 0.02, PAL.glass);
    if (face === 'e') g.box(0.12, 1.3, d - 0.8, x + w / 2 + 0.02, y, z, PAL.glass);
    if (face === 'w') g.box(0.12, 1.3, d - 0.8, x - w / 2 - 0.02, y, z, PAL.glass);
  }
  g.box(w + 0.3, 0.35, d + 0.3, x, h + 0.1, z, PAL.cream);
  return inward;
}

function shops() {
  const g = new Geo();
  // MG Road mid-rise glass, both sides
  for (let x = -88; x <= 84; x += 14) {
    if (x > -84 && x < -60) continue;
    if (x > -42 && x < -4) continue;
    if (x > 12 && x < 38) continue;
    if (x > 42 && x < 64) continue;
    glassBlock(g, x, 28.5, 12, 10, 14 + (x & 1) * 3, 's');
    glassBlock(g, x, -28.8, 12, 10, 12 + ((x + 2) & 1) * 4, 'n');
  }
  // Brigade Road glass retail and railings
  for (let z = -76; z <= -16; z += 13) {
    glassBlock(g, 8.5, z, 9, 11, 13, 'e');
    glassBlock(g, 42, z, 9, 11, 15, 'w');
    g.box(0.12, 1.1, 8, 17.2, 0.7, z, 0x8a9098);
    g.box(0.12, 1.1, 8, 32.8, 0.7, z, 0x8a9098);
  }
  g.add(cyl(0.08, 0.1, 7, 6), 0xd8d2c4, M4(34.5, 3.5, -20));
  g.box(1.4, 0.9, 0.08, 35.2, 6.4, -20, 0xe2502f);
  // Church Street shutters, quieter fronts
  for (let z = -56; z <= -14; z += 10) {
    g.box(8, 9, 8, 39.5, 4.5, z, PAL.plaster);
    g.box(0.12, 2.4, 3.2, 43.6, 1.4, z, 0xc4b49a);
    g.box(8, 10, 8, 66.2, 5, z, 0xe7dcc8);
    g.box(0.12, 2.2, 2.8, 62.1, 1.3, z, PAL.glass);
  }
  for (let z = -58; z <= -16; z += 8) g.add(cyl(0.12, 0.14, 0.9, 6), PAL.edge, M4(48.6, 0.45, z)), g.add(cyl(0.12, 0.14, 0.9, 6), PAL.kerbB, M4(57, 0.45, z));
  // Avenue Road plaster shops and shutters
  for (let z = -50; z <= -12; z += 8) {
    g.box(7.5, 8.5, 7, -87.4, 4.2, z, [PAL.plaster, 0xd9b48a, 0xc9a07a][((z / 8) | 0) % 3]);
    g.box(0.12, 2.5, 3.4, -83.5, 1.4, z, 0x8a5a3a);
    g.box(7.5, 9, 7, -56.4, 4.5, z, 0xe4c8a4);
    g.box(0.12, 2.5, 3.2, -60.3, 1.4, z, 0x6a4030);
  }
  add(g.build());
}

function umbrellas() {
  const g = new Geo();
  const cols = [0xe2502f, 0xf5c22e, 0x2b8c96, 0xd84f8c, 0x2f9a5a];
  for (let i = 0, z = -48; z <= -14; z += 5.5, i++) {
    const x = i & 1 ? -63.6 : -80.4;
    g.add(cyl(0.05, 0.05, 2.2, 5), 0x5a4038, M4(x, 1.1, z));
    g.add(dome(1.15), cols[i % 5], M4(x, 2.15, z));
    g.box(1.3, 0.35, 0.8, x, 0.4, z + 0.7, 0xc45a3a);
    g.box(0.35, 0.28, 0.35, x + 0.3, 0.7, z + 0.7, 0x6aaa44);
  }
  add(g.build());
}

function metro() {
  const g = new Geo();
  g.box(188, 0.55, 4.2, 0, 7.2, 0, 0xb7b1a6);
  g.box(188, 0.2, 4.5, 0, 7.55, 0, 0x9e988c);
  for (let x = -88; x <= 88; x += 12) {
    g.box(1.15, 7.0, 1.15, x, 3.5, 0, PAL.metro);
    g.box(1.4, 0.3, 1.4, x, 6.95, 0, 0xe8b428);
  }
  add(g.build());
}

function flyover() {
  const g = new Geo();
  g.box(10, 1.1, 42, -72, 8.2, -78, 0xb7b1a6);
  g.box(10.4, 0.3, 42, -72, 8.85, -78, 0xa39d92);
  for (const z of [-68, -78, -88]) g.box(1.6, 8, 1.6, -72, 4, z, 0x9a948a);
  add(g.build());
}

function vidhana() {
  const g = new Geo();
  const x = -20, z = 56;
  g.box(52, 1.4, 20, x, 0.7, z, PAL.stone);
  g.box(48, 16, 16, x, 9.2, z, 0xf6edd8);
  g.box(50, 1.2, 17.5, x, 17.4, z, PAL.stone);
  for (let i = -8; i <= 8; i++) g.add(cyl(0.42, 0.46, 12, 8), 0xf3ead4, M4(x + i * 2.4, 7.2, z - 8.2));
  g.box(12, 4.8, 12, x, 20.2, z, 0xf6edd8);
  g.add(dome(5.6), 0xf0e2b8, M4(x, 22.6, z));
  g.add(cyl(0.4, 0.4, 1.8, 8), 0xe8c45a, M4(x, 28.4, z));
  g.box(54, 0.2, 10, x, 0.12, z - 12, PAL.lawn);
  g.box(9, 3.6, 1.4, x, 1.8, z - 14.5, PAL.stone);
  add(g.build());
}

function highCourt() {
  const g = new Geo();
  const x = 8, z = 38;
  g.box(28, 8.5, 12, x, 4.4, z, PAL.red);
  g.box(29, 0.7, 13, x, 8.9, z, 0xf0e6d4);
  for (let i = -5; i <= 5; i++) g.add(cyl(0.32, 0.36, 6.4, 8), 0xf4efe4, M4(x + i * 2.2, 3.3, z - 6.2));
  g.box(30, 0.18, 10, x, 0.1, z - 12, PAL.lawn);
  add(g.build());
}

function autoMesh(body) {
  const g = new Geo();
  g.box(1.2, 0.7, 1.7, 0, 0.62, -0.3, body).box(0.8, 0.8, 0.4, 0, 0.75, 0.75, body);
  g.box(1.24, 0.1, 2.0, 0, 1.75, -0.1, PAL.autoY).box(1.2, 0.72, 0.06, 0, 1.35, -1.12, PAL.autoY);
  g.box(1.0, 0.6, 0.05, 0, 1.4, 0.86, PAL.glass, 0, -0.2);
  for (const s of [1, -1]) g.add(cyl(0.24, 0.24, 0.14, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.58, 0.24, -0.75));
  g.add(cyl(0.24, 0.24, 0.14, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.24, 1));
  g.add(cyl(0.11, 0.11, 0.06, 8), PAL.lamp, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.85, 0.97));
  return g.build();
}
function busMesh() {
  const g = new Geo();
  g.box(2.4, 2.3, 8.4, 0, 1.8, 0, PAL.bus).box(2.44, 0.5, 8.44, 0, 1.25, 0, PAL.cream);
  g.box(2.46, 0.8, 7.4, 0, 2.35, -0.2, PAL.glass).box(1.6, 0.3, 0.1, 0, 0.95, 4.22, PAL.lamp);
  for (const s of [1, -1]) for (const z of [2.7, -2.5]) g.add(cyl(0.52, 0.52, 0.34, 10), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 1.08, 0.52, z));
  return g.build();
}
function scooterMesh() {
  const g = new Geo();
  g.box(0.38, 0.28, 1.3, 0, 0.42, 0, 0xd84f8c).box(0.34, 0.45, 0.4, 0, 0.78, -0.15, PAL.glass);
  g.add(cyl(0.2, 0.2, 0.12, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.2, 0.48));
  g.add(cyl(0.2, 0.2, 0.12, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.2, -0.48));
  return g.build();
}
function truckMesh() {
  const g = new Geo();
  g.box(2.1, 1.6, 1.7, 0, 1.5, 2, 0xf4f0e6).box(2.2, 1.8, 4.2, 0, 1.7, -0.8, 0xf7f4ea);
  g.box(1.9, 0.5, 0.08, 0, 1.7, 2.86, PAL.glass);
  for (const s of [1, -1]) for (const z of [1.8, -1.6]) g.add(cyl(0.42, 0.42, 0.3, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.95, 0.42, z));
  return g.build();
}
function personMesh(shirt) {
  const g = new Geo();
  g.add(cyl(0.16, 0.22, 0.9, 6), shirt, M4(0, 0.5, 0));
  g.add(ico(0.14), 0x9a6244, M4(0, 1.08, 0));
  g.add(ico(0.13), 0x2a2030, M4(0, 1.16, -0.03));
  return g.build();
}
function hatchMesh() {
  const g = new Geo();
  g.box(1.7, 0.55, 3.6, 0, 0.55, 0, 0xe8efe0);
  g.box(1.55, 0.5, 1.8, 0, 1.05, -0.15, PAL.glass);
  g.box(1.72, 0.12, 3.62, 0, 0.86, 0, 0x2f8f5a);
  g.box(1.4, 0.16, 0.08, 0, 0.55, 1.82, PAL.lamp);
  for (const s of [1, -1]) for (const z of [1.15, -1.15]) g.add(cyl(0.32, 0.32, 0.24, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.78, 0.32, z));
  return g.build();
}
function stallCart() {
  const g = new Geo();
  g.box(1.4, 0.7, 0.8, 0, 0.55, 0, 0xc47a3a).box(1.5, 0.08, 0.9, 0, 0.92, 0, 0xf0e2c4);
  g.add(cyl(0.18, 0.18, 0.1, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.45, 0.18, 0.4));
  g.add(cyl(0.18, 0.18, 0.1, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-0.45, 0.18, 0.4));
  return g.build();
}

function place(geo, x, z, ry = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, 0, z); m.rotation.y = ry; m.castShadow = true; scene.add(m);
}

function traffic() {
  const autos = [autoMesh(PAL.autoG), autoMesh(PAL.autoY)];
  const spots = [
    [-40, 4.6, 0.2], [-12, -4.5, 3.2], [8, 4.7, -0.1], [42, -4.6, 3], [70, 4.5, 0.1],
    [-20, 18, 1.5], [-20, 36, 1.6], [25, -22, 1.6], [25, -48, -1.5],
    [52.6, -20, 1.5], [-72, -18, 1.6], [-72, -36, -1.5], [-60, -62, 1.4],
  ];
  spots.forEach((s, i) => place(autos[i % 2], s[0], s[1], s[2]));
  place(busMesh(), -8, -4.4, Math.PI / 2);
  place(busMesh(), -84, -62, 0);
  place(truckMesh(), 22, -30, 0.1);
  place(truckMesh(), 60, 4.6, Math.PI / 2);
  for (const [x, z, r] of [[-30, 5.6, 0.4], [14, -5.5, 2], [28, -18, 0.2], [51, -28, 1.2], [-70, -24, 0.3], [-18, 28, 1.4], [4, 4.8, 0]]) place(scooterMesh(), x, z, r);
  place(stallCart(), -80, -22, 0.4); place(stallCart(), -63.5, -40, -0.3); place(stallCart(), -78, -61, 1.2);
  const shirts = [0xe2502f, 0xf5c945, 0x2b8c96, 0xd84f8c, 0xf4efe0];
  [[-36, 7.4], [-18, 8], [10, -7.6], [26, -14], [50, -12], [-74, -14], [-20, 22], [6, 30], [-20, 48]].forEach((p, i) => place(personMesh(shirts[i % 5]), p[0], p[1], i));
}

function lamps() {
  const g = new Geo();
  for (let x = -84; x <= 84; x += 18) {
    g.add(cyl(0.06, 0.1, 6.2, 5), 0x3a3850, M4(x, 3.1, 8.2));
    g.add(ico(0.24), PAL.lamp, M4(x, 6.2, 8.2));
  }
  add(g.build(), false);
}

ground(); kerbs(); trees(); shops(); umbrellas(); metro(); flyover(); vidhana(); highCourt(); traffic(); lamps();

const car = new THREE.Mesh(hatchMesh(), mat);
car.castShadow = true;
scene.add(car);

const keys = new Set();
const touch = { gas: false, brake: false, left: false, right: false };
addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  keys.add(key);
  if (key === '2') hop(-20, 18, 0);
  if (key === '3') hop(25, -24, Math.PI);
  if (key === '4') hop(-72, -44, 0);
  if (key === '5') hop(52.8, -22, Math.PI);
  if (key === 'r') reset();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
for (const b of document.querySelectorAll('#pad button')) {
  const set = (v) => { touch[b.dataset.k] = v; };
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
  b.addEventListener('pointerup', () => set(false));
  b.addEventListener('pointerleave', () => set(false));
}

const state = { x: -48, z: 4.5, a: Math.PI / 2, v: 0 };
function reset() { state.x = -48; state.z = 4.5; state.a = Math.PI / 2; state.v = 0; snapCam(); }
function hop(x, z, a) { state.x = x; state.z = z; state.a = a; state.v = 0; snapCam(); }
function snapCam() {
  camera.position.set(state.x - Math.sin(state.a) * 11, 10.6, state.z - Math.cos(state.a) * 11);
  const civic = streetAt(state.x, state.z) === 'Dr Ambedkar Road' && state.z > 22;
  camera.lookAt(state.x + Math.sin(state.a) * 12, civic ? 8 : 1.1, state.z + Math.cos(state.a) * 12);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
snapCam();

let last = performance.now();
function tick(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  const gas = keys.has('w') || keys.has('arrowup') || touch.gas;
  const brake = keys.has('s') || keys.has('arrowdown') || keys.has(' ') || touch.brake;
  const left = keys.has('a') || keys.has('arrowleft') || touch.left;
  const right = keys.has('d') || keys.has('arrowright') || touch.right;
  if (gas) state.v += 14 * dt;
  else state.v -= 6 * dt;
  if (brake) state.v -= 22 * dt;
  state.v = Math.max(-5, Math.min(14, state.v));
  if (!gas && !brake && Math.abs(state.v) < 0.2) state.v = 0;
  const steer = (right ? 1 : 0) - (left ? 1 : 0);
  state.a += steer * 2.1 * dt * Math.min(1, Math.abs(state.v) / 5) * Math.sign(state.v || 1);

  const nx = state.x + Math.sin(state.a) * state.v * dt;
  const nz = state.z + Math.cos(state.a) * state.v * dt;
  if (onRoad(nx, nz, 0)) { state.x = nx; state.z = nz; }
  else if (onRoad(nx, state.z, 0)) { state.x = nx; state.v *= 0.9; }
  else if (onRoad(state.x, nz, 0)) { state.z = nz; state.v *= 0.9; }
  else {
    let best = null, bd = 1e9;
    for (const r of ROADS) {
      const cx = Math.min(r.x1 - 0.2, Math.max(r.x0 + 0.2, state.x)), cz = Math.min(r.z1 - 0.2, Math.max(r.z0 + 0.2, state.z));
      const d = (cx - state.x) ** 2 + (cz - state.z) ** 2;
      if (d < bd) { bd = d; best = { x: cx, z: cz }; }
    }
    if (best) { state.x = best.x; state.z = best.z; }
    state.v *= 0.72;
  }

  car.position.set(state.x, 0, state.z);
  car.rotation.y = state.a;

  const back = 11 + Math.abs(state.v) * 0.06;
  const height = 10.6 + Math.abs(state.v) * 0.03;
  const cx = state.x - Math.sin(state.a) * back;
  const cz = state.z - Math.cos(state.a) * back;
  camera.position.lerp(new THREE.Vector3(cx, height, cz), 1 - Math.pow(0.001, dt));
  const civic = streetAt(state.x, state.z) === 'Dr Ambedkar Road' && state.z > 22;
  camera.lookAt(state.x + Math.sin(state.a) * 12, civic ? 8 : 1.1, state.z + Math.cos(state.a) * 12);
  camera.fov = 46 + Math.min(11, Math.abs(state.v) * 0.45);
  camera.updateProjectionMatrix();
  sun.position.set(state.x - 28, 64, state.z - 36);
  sun.target.position.set(state.x, 0, state.z);

  streetEl.textContent = streetAt(state.x, state.z);
  speedEl.textContent = String(Math.round(Math.abs(state.v) * 3.6));
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
