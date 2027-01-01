// Playable Bengaluru draft in Dustline's poster language.
// The detailed street map supplies viewed carriageways, joins, widths, fronts, trees, and traffic.
// Survey gaps stay unpaved. No Maps or Street View imagery is used.
import * as THREE from 'three';
import { ink, inkMat, Geo } from '../ink.js';
import { STREETS, PAVER } from './streets.js';
import { dressDetailed, onStreet } from './layout.js';

const canvas = document.getElementById('view');
const streetEl = document.getElementById('street');
const speedEl = document.querySelector('#speed b');
const mapEl = document.getElementById('map');
const map = mapEl.getContext('2d');
canvas.tabIndex = 0;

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
scene.fog = new THREE.Fog(PAL.horizon, 160, 980);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 2200);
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
  { name: 'Brigade Road', x0: 17, x1: 33, z0: -124, z1: 6.4 },
  { name: 'Church Street', x0: 47.4, x1: 58.2, z0: -62, z1: 6.4 },
  { name: 'Avenue Road', x0: -79, x1: -65, z0: -56, z1: 6.4 },
  { name: 'Nawab Hyder Ali Khan Road', x0: -92, x1: -52, z0: -68, z1: -56 },
  { name: 'Mahatma Gandhi Road', x0: 90, x1: 124, z0: -6.4, z1: 6.4 },
  { name: 'Commercial Street', x0: 108, x1: 118.6, z0: -4, z1: 50 },
  { name: 'Mahatma Gandhi Road', x0: -128, x1: -90, z0: -6.4, z1: 6.4 },
  { name: 'Chickpet', x0: -122.4, x1: -111.2, z0: -48, z1: 6.4 },
  { name: 'Gubbi Thotadappa Road', x0: -178, x1: -118, z0: -6.4, z1: 6.4 },
  { name: 'Gubbi Thotadappa Road', x0: -176, x1: -152, z0: -16, z1: 52 },
  { name: 'RV Road', x0: -6, x1: 72, z0: -136, z1: -120 },
  { name: 'Basavanagudi', x0: 22, x1: 36, z0: -214, z1: -128 },
  { name: 'Gandhi Bazaar', x0: 34, x1: 98, z0: -198, z1: -182 },
  { name: 'Jayanagar 4th Block', x0: 50, x1: 66, z0: -236, z1: -190 },
  { name: 'Jayanagar 4th Block', x0: 8, x1: 120, z0: -250, z1: -230 },
  { name: 'Silk Board', x0: 114, x1: 178, z0: -250, z1: -230 },
  { name: 'Silk Board', x0: 138, x1: 156, z0: -276, z1: -228 },
  { name: 'Mahatma Gandhi Road', x0: 118, x1: 168, z0: -6.4, z1: 6.4 },
  { name: 'Indiranagar 100 Feet Road', x0: 160, x1: 224, z0: -9, z1: 9 },
  { name: 'Sampige Road', x0: -174, x1: -154, z0: 48, z1: 114 },
  { name: '8th Cross', x0: -210, x1: -140, z0: 80, z1: 94 },
  { name: '8th Cross', x0: -252, x1: -208, z0: 80, z1: 94 },
  { name: 'Rajajinagar 17th Main', x0: -274, x1: -252, z0: 16, z1: 122 },
  { name: 'Vijayanagar', x0: -304, x1: -272, z0: 62, z1: 80 },
  { name: 'Vijayanagar', x0: -328, x1: -304, z0: 22, z1: 116 },
  { name: 'Kanakapura Road', x0: 74, x1: 94, z0: -268, z1: -236 },
  { name: 'Banashankari', x0: 72, x1: 96, z0: -374, z1: -256 },
  { name: 'Banashankari', x0: 20, x1: 120, z0: -354, z1: -334 },
  { name: 'JP Nagar 24th Main', x0: -36, x1: 28, z0: -362, z1: -338 },
  { name: 'Whitefield Main Road', x0: 222, x1: 318, z0: -8, z1: 8 },
  { name: 'BTM Link', x0: 168, x1: 206, z0: -248, z1: -230 },
  { name: 'BTM Ring Road', x0: 188, x1: 206, z0: -332, z1: -222 },
  { name: 'BTM 7th Cross', x0: 206, x1: 248, z0: -304, z1: -288 },
  { name: 'Bannerghatta Road', x0: 188, x1: 208, z0: -432, z1: -318 },
  { name: 'Magadi Road', x0: -374, x1: -352, z0: 16, z1: 122 },
  { name: 'Magadi Road', x0: -352, x1: -304, z0: 64, z1: 80 },
  { name: 'Yeshwanthpur', x0: -216, x1: -146, z0: 128, z1: 148 },
  { name: 'Yeshwanthpur', x0: -174, x1: -156, z0: 90, z1: 148 },
  { name: 'KR Puram', x0: 244, x1: 344, z0: 26, z1: 48 },
  { name: 'KR Puram', x0: 290, x1: 310, z0: 4, z1: 48 },
  ...STREETS,
];

function onRoad(x, z, pad = 0.4) {
  return ROADS.some((r) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad);
}
function streetAt(x, z) {
  let best = null, bd = 1e9;
  for (const r of ROADS) {
    if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue;
    const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
    const d = alongX ? Math.abs(z - (r.z0 + r.z1) / 2) : Math.abs(x - (r.x0 + r.x1) / 2);
    if (d < bd) { bd = d; best = r; }
  }
  return best ? best.name : 'Cubbon side';
}

function ground() {
  const g = new Geo();
  g.box(1560, 0.4, 1400, -40, -0.22, 10, PAL.lawn);
  g.box(48, 0.42, 36, 214, -0.18, -286, 0xc4b49a);
  g.box(42, 0.42, 28, -186, -0.18, 138, 0xc8b89a);
  g.box(70, 0.42, 18, 292, -0.18, 18, 0xc2b296);
  g.box(70, 0.42, 52, -22, -0.18, 32, PAL.park);
  g.box(96, 0.42, 46, 30, -0.18, -164, PAL.park);
  g.box(36, 0.42, 28, -144, -0.18, 28, 0xc8c2b4);
  for (const r of ROADS) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const col = r.name === 'Church Street' || r.name === 'Gandhi Bazaar' || PAVER.has(r.name) ? PAL.paver : PAL.road;
    g.box(w, 0.08, d, cx, 0.02, cz, col);
  }
  // MG Road black-and-white median
  for (let x = -94; x < 94; x += 2.2) g.box(1.1, 0.16, 1.1, x, 0.1, 0, (x / 2.2) & 1 ? PAL.edge : PAL.kerbB);
  add(g.build(), false);
}

function kerbs() {
  const g = new Geo();
  const insideOther = (x, z, self) => ROADS.some((o) => o !== self && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);
  const strip = (r) => {
    const { x0, x1, z0, z1 } = r;
    const alongX = x1 - x0 > z1 - z0;
    if (alongX) {
      for (let x = x0; x < x1; x += 1.6) {
        if (!insideOther(x, z0 - 0.3, r)) g.box(0.8, 0.28, 0.45, x, 0.14, z0 - 0.3, ((x / 1.6) | 0) & 1 ? PAL.edge : PAL.kerbB);
        if (!insideOther(x, z1 + 0.3, r)) g.box(0.8, 0.28, 0.45, x, 0.14, z1 + 0.3, ((x / 1.6) | 0) & 1 ? PAL.edge : PAL.kerbB);
      }
    } else {
      for (let z = z0; z < z1; z += 1.6) {
        if (!insideOther(x0 - 0.3, z, r)) g.box(0.45, 0.28, 0.8, x0 - 0.3, 0.14, z, ((z / 1.6) | 0) & 1 ? PAL.edge : PAL.kerbB);
        if (!insideOther(x1 + 0.3, z, r)) g.box(0.45, 0.28, 0.8, x1 + 0.3, 0.14, z, ((z / 1.6) | 0) & 1 ? PAL.edge : PAL.kerbB);
      }
    }
  };
  for (const r of ROADS) strip(r);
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
  for (let x = -4; x <= 68; x += 10) {
    if (x > 14 && x < 36) continue;
    rainTree(g, x, -116.5, 1.15);
    if (x + 3 < 20 || x + 3 > 38) rainTree(g, x + 3, -140.5, 1.25);
  }
  for (let z = -156; z <= -146; z += 8) rainTree(g, 8, z, 1.3), rainTree(g, 48, z, 1.2);
  for (let z = 10; z <= 48; z += 9) rainTree(g, -180.5, z, 1), rainTree(g, -147.5, z, 0.95);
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
    if (!onStreet(36, z, 2)) {
      g.box(8, 9, 8, 36, 4.5, z, PAL.plaster);
      g.box(0.12, 2.4, 3.2, 40.1, 1.4, z, 0xc4b49a);
    }
    if (!onStreet(66.2, z, 2)) {
      g.box(8, 10, 8, 66.2, 5, z, 0xe7dcc8);
      g.box(0.12, 2.2, 2.8, 62.1, 1.3, z, PAL.glass);
    }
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
function wheel(g, x, z, r = 0.34, w = 0.22) {
  const spin = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  g.add(cyl(r, r, w, 10), PAL.tyre, spin.clone().setPosition(x, r, z));
  g.add(cyl(r * 0.48, r * 0.48, w + 0.02, 8), 0xe7e0cc, spin.clone().setPosition(x, r, z));
}
function busMesh(body = PAL.bus) {
  const g = new Geo();
  g.box(2.35, 1.85, 7.7, 0, 1.55, -0.15, body);
  g.box(2.42, 0.22, 7.85, 0, 2.55, -0.15, body);
  g.box(2.42, 0.32, 7.75, 0, 1.18, -0.15, PAL.cream);
  g.box(2.1, 0.95, 0.1, 0, 1.95, 3.72, PAL.glass);
  g.box(1.55, 0.28, 0.08, 0, 2.48, 3.7, 0xf0c43a);
  g.box(2.15, 0.7, 0.08, 0, 1.85, -4.02, PAL.glass);
  for (const z of [-2.5, -1.15, 0.2, 1.55]) {
    g.box(0.07, 0.72, 1.05, 1.2, 1.9, z, PAL.glass);
    g.box(0.07, 0.72, 1.05, -1.2, 1.9, z, PAL.glass);
  }
  g.box(0.08, 1.45, 0.72, 1.2, 1.2, 2.75, 0x1b2838);
  g.box(2.2, 0.18, 0.16, 0, 0.52, 3.78, 0x2a2838);
  g.box(2.2, 0.16, 0.14, 0, 0.5, -4.05, 0x2a2838);
  g.box(0.32, 0.18, 0.08, 0.72, 0.82, 3.82, PAL.lamp);
  g.box(0.32, 0.18, 0.08, -0.72, 0.82, 3.82, PAL.lamp);
  g.box(0.26, 0.14, 0.06, 0.78, 0.78, -4.08, 0xc43a32);
  g.box(0.26, 0.14, 0.06, -0.78, 0.78, -4.08, 0xc43a32);
  for (const s of [1, -1]) for (const z of [2.45, -2.35]) wheel(g, s * 1.12, z, 0.5, 0.28);
  return g.build();
}
function scooterMesh() {
  const g = new Geo();
  g.box(0.38, 0.28, 1.3, 0, 0.42, 0, 0xd84f8c).box(0.34, 0.45, 0.4, 0, 0.78, -0.15, PAL.glass);
  g.add(cyl(0.2, 0.2, 0.12, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.2, 0.48));
  g.add(cyl(0.2, 0.2, 0.12, 8), PAL.tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.2, -0.48));
  return g.build();
}
function truckMesh(cab = 0xf4f0e6, bed = 0xf7f4ea) {
  const g = new Geo();
  g.box(2.1, 1.6, 1.7, 0, 1.5, 2, cab).box(2.2, 1.8, 4.2, 0, 1.7, -0.8, bed);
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
function sedanMesh(paint, stripe = 0x243044) {
  const g = new Geo();
  g.box(1.68, 0.4, 3.7, 0, 0.5, 0, paint);
  g.box(1.58, 0.2, 1.25, 0, 0.76, 1.05, paint, 0, -0.16);
  g.box(1.52, 0.28, 0.85, 0, 0.72, -1.35, paint, 0, 0.12);
  g.box(1.46, 0.58, 1.7, 0, 1.08, -0.15, paint);
  g.box(1.34, 0.46, 0.08, 0, 1.02, 0.72, PAL.glass, 0, -0.5);
  g.box(1.32, 0.4, 0.08, 0, 1.05, -1.02, PAL.glass, 0, 0.42);
  g.box(0.06, 0.36, 1.25, 0.74, 1.1, -0.12, PAL.glass);
  g.box(0.06, 0.36, 1.25, -0.74, 1.1, -0.12, PAL.glass);
  g.box(1.42, 0.08, 1.55, 0, 1.4, -0.18, stripe);
  g.box(1.74, 0.16, 0.14, 0, 0.36, 1.88, 0x2a2838);
  g.box(1.74, 0.16, 0.14, 0, 0.36, -1.88, 0x2a2838);
  g.box(0.3, 0.14, 0.07, 0.5, 0.58, 1.9, PAL.lamp);
  g.box(0.3, 0.14, 0.07, -0.5, 0.58, 1.9, PAL.lamp);
  g.box(0.26, 0.12, 0.06, 0.52, 0.56, -1.9, 0xc43a32);
  g.box(0.26, 0.12, 0.06, -0.52, 0.56, -1.9, 0xc43a32);
  g.box(0.16, 0.1, 0.12, 0.9, 0.92, 0.42, paint);
  g.box(0.16, 0.1, 0.12, -0.9, 0.92, 0.42, paint);
  for (const s of [1, -1]) for (const z of [1.15, -1.2]) wheel(g, s * 0.8, z);
  return g.build();
}
function hatchMesh() {
  const g = new Geo();
  const paint = 0xf3efe4, stripe = 0x2f8f5a;
  g.box(1.7, 0.42, 3.35, 0, 0.52, 0.02, paint);
  g.box(1.6, 0.22, 1.05, 0, 0.78, 1.05, paint, 0, -0.2);
  g.box(1.5, 0.62, 1.55, 0, 1.12, -0.28, paint);
  g.box(1.38, 0.48, 0.08, 0, 1.06, 0.55, PAL.glass, 0, -0.48);
  g.box(1.36, 0.46, 0.08, 0, 1.08, -1.08, PAL.glass, 0, 0.38);
  g.box(0.06, 0.38, 1.15, 0.77, 1.12, -0.25, PAL.glass);
  g.box(0.06, 0.38, 1.15, -0.77, 1.12, -0.25, PAL.glass);
  g.box(1.46, 0.08, 1.45, 0, 1.46, -0.3, stripe);
  g.box(1.72, 0.1, 2.6, 0, 0.74, -0.05, stripe);
  g.box(1.78, 0.16, 0.14, 0, 0.36, 1.74, 0x2a2838);
  g.box(1.78, 0.16, 0.14, 0, 0.36, -1.7, 0x2a2838);
  g.box(0.3, 0.15, 0.07, 0.5, 0.6, 1.76, PAL.lamp);
  g.box(0.3, 0.15, 0.07, -0.5, 0.6, 1.76, PAL.lamp);
  g.box(0.26, 0.12, 0.06, 0.52, 0.56, -1.72, 0xc43a32);
  g.box(0.26, 0.12, 0.06, -0.52, 0.56, -1.72, 0xc43a32);
  g.box(0.16, 0.1, 0.12, 0.92, 0.94, 0.38, paint);
  g.box(0.16, 0.1, 0.12, -0.92, 0.94, 0.38, paint);
  g.box(0.42, 0.16, 0.04, 0, 0.58, 1.72, 0xf7f1df);
  for (const s of [1, -1]) for (const z of [1.08, -1.12]) wheel(g, s * 0.82, z);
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
  place(sedanMesh(0xd9e4f2, 0x2f6fc0), -22, 3.6, Math.PI / 2);
  place(sedanMesh(0xf0d2b0, 0xb4453a), 16, -3.8, -Math.PI / 2);
  place(sedanMesh(0xe7f0d8, 0x2f8f5a), 54, 3.4, Math.PI / 2);
  place(busMesh(), -8, -4.4, Math.PI / 2);
  place(busMesh(), -84, -62, 0);
  place(truckMesh(), 22, -30, 0.1);
  place(truckMesh(), 60, 4.6, Math.PI / 2);
  for (const [x, z, r] of [[-30, 5.6, 0.4], [14, -5.5, 2], [28, -18, 0.2], [51, -28, 1.2], [-70, -24, 0.3], [-18, 28, 1.4], [4, 4.8, 0]]) place(scooterMesh(), x, z, r);
  place(stallCart(), -80, -22, 0.4); place(stallCart(), -63.5, -40, -0.3); place(stallCart(), -78, -61, 1.2);
  const shirts = [0xe2502f, 0xf5c945, 0x2b8c96, 0xd84f8c, 0xf4efe0];
  [[-36, 7.4], [-18, 8], [10, -7.6], [26, -14], [50, -12], [-74, -14], [-20, 22], [6, 30], [-20, 48]].forEach((p, i) => place(personMesh(shirts[i % 5]), p[0], p[1], i));
  place(busMesh(0x2f8f5a), -158, 12, 0);
  place(busMesh(), -170, 26, Math.PI);
  place(busMesh(0x2f8f5a), -158, 38, 0.1);
  place(autoMesh(PAL.autoG), -156, -2, 1.4);
  place(autoMesh(PAL.autoY), -170, 4, -1.2);
  for (const [x, z, r] of [[109.2, 12, 0.2], [117.4, 18, 1.4], [109.4, 28, -0.3], [117.2, 36, 2], [-120.6, -16, 0.4], [-113, -28, 1.6], [-120.2, -36, 0.1]]) place(scooterMesh(), x, z, r);
  [[107.2, 14], [119.4, 22], [107.4, 34], [119.2, 40], [-123.2, -18], [-110.2, -26], [-123, -38], [-110.4, -12], [-123.4, -30], [-146, 20], [-146, 28], [-146, 34], [-140, 42], [-150, 14], [-178, 18], [-178, 32], [18, -138], [36, -138.4], [24, -138.6]].forEach((p, i) => place(personMesh(shirts[i % 5]), p[0], p[1], i));
  place(busMesh(), -170, 8, 0);
  place(busMesh(0x2f8f5a), -170, 42, Math.PI);
  place(busMesh(), 84, -244, Math.PI / 2);
  place(autoMesh(PAL.autoG), 40, -242, 0.2);
  place(autoMesh(PAL.autoY), 96, -246, 3);
  place(busMesh(), 188, 4.5, Math.PI / 2);
  place(autoMesh(PAL.autoG), 182, -4.2, 1.4);
  place(autoMesh(PAL.autoY), 204, 4.4, -1.5);
  place(autoMesh(PAL.autoG), 142, -236, 0.4);
  place(autoMesh(PAL.autoY), 151, -244, 2.2);
  place(busMesh(0x2f6fc0), 160, -242, Math.PI / 2);
  place(busMesh(PAL.red), 172, -268, 0);
  for (const [x, z, r] of [[48, -186, 0.3], [62, -194, 1.2], [78, -186, -0.4], [70, -194, 2], [-168, 70, 0.2], [-160, 88, 1.4], [-168, 104, 0.5], [186, 6.5, 0.3], [198, -6.4, 1.6], [210, 6.2, -0.2], [24, -170, 0.4], [33, -186, 1.1]]) place(scooterMesh(), x, z, r);
  [[20, -172], [38, -184], [46, -190], [74, -190], [88, -190], [-176, 72], [-152, 86], [-176, 100], [174, 10.4], [196, -10.4], [208, 10.2], [142, -234], [152, -246], [148, -258], [30, -200]].forEach((p, i) => place(personMesh(shirts[i % 5]), p[0], p[1], i));
  place(busMesh(0x2f8f5a), 88, -300, Math.PI);
  place(autoMesh(PAL.autoG), 78, -318, 0.2);
  place(autoMesh(PAL.autoY), 90, -336, 3.1);
  place(busMesh(0xf0c43a), -258, 44, 0);
  place(autoMesh(PAL.autoG), -268, 70, 1.4);
  place(busMesh(), -4, -346, Math.PI / 2);
  place(autoMesh(PAL.autoY), 8, -354, 0.3);
  place(autoMesh(PAL.autoG), -322, 40, 0.1);
  place(truckMesh(), -312, 96, Math.PI);
  place(busMesh(0xf0c43a), 286, 3.4, Math.PI / 2);
  place(truckMesh(), 264, -3.2, -Math.PI / 2);
  place(autoMesh(PAL.autoY), 248, 3.6, 1.5);
  for (const [x, z, r] of [[77, -292, 0.2], [91, -310, 1.3], [80, -340, -0.2], [-268, 52, 0.3], [-258, 88, 1.5], [-322, 56, 0.4], [-310, 90, 1.2], [-12, -344, 0.2], [6, -356, 1.6], [252, 5.2, 0.3], [276, -5.2, 1.4], [298, 5, -0.2]]) place(scooterMesh(), x, z, r);
  [[76, -288], [92, -308], [100, -342], [-276, 40], [-248, 66], [-330, 44], [-302, 92], [-20, -342], [14, -356], [240, 10], [270, -10], [300, 10]].forEach((p, i) => place(personMesh(shirts[i % 5]), p[0], p[1], i));
  place(busMesh(), 196, -246, Math.PI);
  place(autoMesh(PAL.autoY), 194, -268, 0.2);
  place(autoMesh(PAL.autoG), 200, -292, 3.1);
  place(busMesh(0x2f8f5a), 198, -360, Math.PI);
  place(autoMesh(PAL.autoY), 194, -388, 0.1);
  place(truckMesh(), 202, -404, Math.PI);
  place(busMesh(), -362, 48, 0);
  place(autoMesh(PAL.autoG), -366, 72, 1.4);
  place(truckMesh(0xf0c43a, 0x3a3a42), -358, 96, Math.PI);
  place(truckMesh(0xe07a32, 0xd4652c), -198, 134, Math.PI / 2);
  place(truckMesh(0xf0c43a, 0xc45a28), -168, 140, -Math.PI / 2);
  place(autoMesh(PAL.autoY), -188, 132, 1.5);
  place(busMesh(), 268, 40, Math.PI / 2);
  place(autoMesh(PAL.autoG), 286, 34, -1.4);
  place(truckMesh(0xf0c43a, 0xe8c24a), 312, 40, Math.PI / 2);
  for (const [x, z, r] of [[192, -252, 0.3], [202, -280, 1.2], [214, -292, 0.2], [230, -298, 1.5], [192, -350, 0.4], [204, -392, 1.3], [-368, 36, 0.2], [-356, 88, 1.4], [-360, 108, -0.2], [-200, 142, 0.3], [-176, 132, 1.6], [258, 32, 0.2], [274, 44, 1.4], [300, 30, 0.5], [318, 44, 1.1], [330, 32, -0.3]]) place(scooterMesh(), x, z, r);
  [[186, -240], [210, -256], [210, -296], [234, -286], [184, -348], [212, -376], [-378, 40], [-346, 70], [-378, 100], [-204, 152], [-160, 124], [256, 22], [280, 52], [308, 22], [326, 52]].forEach((p, i) => place(personMesh(shirts[i % 5]), p[0], p[1], i));
}

const movers = [];
function loop(points, speed, geo, phase = 0) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  scene.add(mesh);
  let len = 0;
  const seg = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    seg.push(d); len += d;
  }
  movers.push({ mesh, points, seg, len, speed, dist: phase * len });
}
function startTraffic() {
  const east = [];
  const west = [];
  for (let x = -88; x <= 88; x += 22) east.push([x, 3.5]);
  for (let x = 88; x >= -88; x -= 22) west.push([x, -3.5]);
  loop([...east, ...west], 7.5, autoMesh(PAL.autoG), 0.05);
  loop([...east, ...west], 6.2, autoMesh(PAL.autoY), 0.42);
  loop([...east, ...west], 5.4, busMesh(), 0.7);
  const majesticLoop = [[-170, -2], [-170, 44], [-158, 44], [-158, -2]];
  loop(majesticLoop, 5.8, busMesh(0x2f8f5a), 0.1);
  loop(majesticLoop, 6.4, busMesh(), 0.55);
  loop([[-168, 2], [-130, 2], [-130, -2], [-168, -2]], 6.8, autoMesh(PAL.autoY), 0.3);
  loop([[4, -126], [64, -126], [64, -130], [4, -130]], 4.2, autoMesh(PAL.autoG), 0.2);
  loop([[18, -238], [108, -238], [108, -244], [18, -244]], 6.2, autoMesh(PAL.autoY), 0.15);
  loop([[24, -236], [104, -236], [104, -246], [24, -246]], 5.1, busMesh(), 0.6);
  loop([[172, -3], [214, -3], [214, 3], [172, 3]], 6.4, autoMesh(PAL.autoG), 0.25);
  loop([[168, 4], [208, 4], [208, -4], [168, -4]], 5.2, busMesh(), 0.7);
  loop([[142, -234], [170, -234], [170, -246], [142, -246]], 4.4, autoMesh(PAL.autoY), 0.35);
  loop([[128, -242], [168, -242], [168, -246], [128, -246]], 3.6, busMesh(0xb4453a), 0.8);
  loop([[-168, 58], [-168, 108], [-160, 108], [-160, 58]], 4.8, autoMesh(PAL.autoG), 0.2);
  loop([[79, -270], [79, -360], [89, -360], [89, -270]], 5.4, autoMesh(PAL.autoG), 0.2);
  loop([[80, -280], [80, -350], [88, -350], [88, -280]], 4.6, busMesh(0x2f8f5a), 0.65);
  loop([[-266, 28], [-266, 112], [-258, 112], [-258, 28]], 4.8, autoMesh(PAL.autoY), 0.3);
  loop([[-320, 32], [-320, 106], [-312, 106], [-312, 32]], 4.4, autoMesh(PAL.autoG), 0.15);
  loop([[-24, -344], [16, -344], [16, -356], [-24, -356]], 4.2, autoMesh(PAL.autoY), 0.4);
  loop([[236, -3], [304, -3], [304, 3], [236, 3]], 5.6, autoMesh(PAL.autoG), 0.25);
  loop([[240, 3.5], [298, 3.5], [298, -3.5], [240, -3.5]], 4.8, busMesh(0xf0c43a), 0.7);
  loop([[192, -236], [192, -322], [202, -322], [202, -236]], 5.2, autoMesh(PAL.autoG), 0.2);
  loop([[194, -240], [194, -316], [200, -316], [200, -240]], 4.4, busMesh(), 0.65);
  loop([[194, -340], [194, -418], [204, -418], [204, -340]], 5.0, autoMesh(PAL.autoY), 0.3);
  loop([[196, -348], [196, -410], [202, -410], [202, -348]], 4.2, busMesh(0x2f8f5a), 0.7);
  loop([[-368, 28], [-368, 112], [-358, 112], [-358, 28]], 4.6, autoMesh(PAL.autoG), 0.25);
  loop([[-366, 34], [-366, 106], [-360, 106], [-360, 34]], 4.0, busMesh(), 0.6);
  loop([[-206, 132], [-156, 132], [-156, 144], [-206, 144]], 4.8, truckMesh(0xe07a32, 0xd4652c), 0.2);
  loop([[-200, 134], [-162, 134], [-162, 142], [-200, 142]], 4.2, autoMesh(PAL.autoY), 0.55);
  loop([[256, 32], [332, 32], [332, 42], [256, 42]], 5.4, autoMesh(PAL.autoG), 0.15);
  loop([[260, 34], [324, 34], [324, 44], [260, 44]], 4.6, busMesh(), 0.7);
}
function stepTraffic(dt) {
  for (const m of movers) {
    m.dist = (m.dist + m.speed * dt) % m.len;
    let left = m.dist;
    for (let i = 0; i < m.seg.length; i++) {
      if (left > m.seg[i]) { left -= m.seg[i]; continue; }
      const a = m.points[i], b = m.points[(i + 1) % m.points.length];
      const f = m.seg[i] ? left / m.seg[i] : 0;
      const x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f;
      m.mesh.position.set(x, 0, z);
      m.mesh.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
      break;
    }
  }
  canvas.dataset.traffic = movers[0] ? movers[0].mesh.position.x.toFixed(1) : '';
}

function shelter(g, x, z, ry) {
  const roof = new THREE.CylinderGeometry(2.4, 2.4, 7.2, 8, 1, true, 0, Math.PI);
  g.add(roof, 0xd9d3c6, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, Math.PI / 2)).setPosition(x, 2.5, z));
  g.box(0.18, 2.5, 0.18, x - 3.2, 1.25, z, 0x8a8680, ry);
  g.box(0.18, 2.5, 0.18, x + 3.2, 1.25, z, 0x8a8680, ry);
}

function majestic() {
  const g = new Geo();
  // Divided Gubbi Thotadappa Road: black-and-white median, pedestrian rail, bus bays.
  for (let z = -12; z < 50; z += 2.2) g.box(1.2, 0.18, 1.1, -164, 0.12, z, (z / 2.2) & 1 ? PAL.edge : PAL.kerbB);
  for (let z = -10; z < 48; z += 2.4) {
    g.box(0.08, 0.9, 0.08, -166.2, 0.55, z, 0xd8d2c4);
    g.box(0.08, 0.08, 2.2, -166.2, 0.95, z, 0xd8d2c4);
  }
  shelter(g, -148.5, 16, 0);
  shelter(g, -148.5, 30, 0);
  shelter(g, -180.2, 22, Math.PI);
  shelter(g, -180.2, 36, Math.PI);
  // Metro entrance and a simple skywalk across the station road.
  g.box(8, 5.2, 6, -140, 2.6, 18, 0xe8e2d4);
  g.box(8.2, 0.4, 6.2, -140, 5.4, 18, PAL.metro);
  g.box(3.2, 2.4, 0.2, -140, 1.4, 14.9, PAL.glass);
  g.box(28, 0.45, 3.2, -164, 6.4, 40, 0xb7b1a6);
  g.box(1.2, 6.2, 1.2, -176.5, 3.1, 40, 0x9a948a);
  g.box(1.2, 6.2, 1.2, -151.5, 3.1, 40, 0x9a948a);
  g.box(28, 0.9, 0.12, -164, 6.9, 38.5, 0xd8d2c4);
  g.box(28, 0.9, 0.12, -164, 6.9, 41.5, 0xd8d2c4);
  // Flags and bunting on the bus-station plaza.
  const flags = [0xe2502f, 0xf5c22e, 0x2f8f4a, 0x2f6fc0, 0xf4efe0];
  for (let i = 0; i < 6; i++) {
    const x = -146 + i * 3.2;
    g.add(cyl(0.05, 0.06, 5.4, 5), 0x5a564c, M4(x, 2.7, 44));
    g.box(1.3, 0.8, 0.06, x + 0.7, 4.8, 44, flags[i % 5]);
  }
  for (let i = 0; i < 10; i++) g.box(0.7, 0.45, 0.08, -147 + i * 1.5, 4.2, 41.5, flags[i % 5]);
  add(g.build());
}

function commercialStreet() {
  const g = new Geo();
  const fronts = [0xe7c9a4, 0xd9b48a, 0xf0e0c4, 0xc9a07a];
  const signs = [0xe2502f, 0x2b8c96, 0xf5c22e, 0xd84f8c, 0x2f6fc0];
  for (let z = 8; z <= 46; z += 7) {
    const h = 11 + ((z / 7) | 0) % 3;
    g.box(7.2, h, 6.2, 102.2, h / 2, z, fronts[((z / 7) | 0) % 4]);
    g.box(7.2, h + 1, 6.2, 124.6, (h + 1) / 2, z, fronts[((z / 7) | 0 + 1) % 4]);
    g.box(0.12, 2.3, 2.6, 105.9, 1.3, z, 0x6a4030);
    g.box(0.12, 2.3, 2.6, 120.9, 1.3, z, PAL.glass);
    g.box(1.6, 0.7, 0.08, 106.2, 3.4, z, signs[((z / 7) | 0) % 5]);
    g.box(1.6, 0.7, 0.08, 120.6, 3.6, z + 0.4, signs[((z / 7) | 0 + 2) % 5]);
    g.box(0.08, 1.8, 1.1, 106.4, 5.2, z, signs[((z / 7) | 0 + 1) % 5]);
  }
  for (let z = 18; z <= 44; z += 8) {
    g.box(11.2, 0.12, 0.55, 113.3, 8.6, z, signs[((z / 8) | 0) % 5]);
    g.box(0.45, 1.5, 0.08, 108.6, 6.8, z, 0xf5c22e);
    g.box(0.45, 1.5, 0.08, 118, 6.8, z, 0xe2502f);
  }
  add(g.build());
}

function chickpet() {
  const g = new Geo();
  const fronts = [0xd9b48a, 0xc9a07a, 0xe4c8a4, 0xcfb08a];
  for (let z = -44; z <= 2; z += 6.5) {
    const h = 10 + ((z / 6.5) | 0) % 3;
    g.box(6.4, h, 5.8, -128.2, h / 2, z, fronts[((z / 6.5) | 0) % 4]);
    g.box(6.4, h + 0.8, 5.8, -105.4, (h + 0.8) / 2, z, fronts[((z / 6.5) | 0 + 1) % 4]);
    g.box(0.12, 2.2, 2.4, -124.9, 1.2, z, 0x5a3a2a);
    g.box(0.12, 2.2, 2.4, -108.7, 1.2, z, 0x6a4030);
    g.box(1.1, 0.35, 0.7, -123.6, 0.4, z + 1.6, 0xc45a3a);
  }
  for (let i = 0; i < 8; i++) {
    const z = -42 + i * 5.5;
    g.box(14, 0.04, 0.04, -116.8, 7.4, z, 0x2a2838);
    g.box(0.04, 0.04, 5.2, -120 + (i % 3), 7.1, z + 1.4, 0x3a3850);
    g.box(0.04, 1.6, 0.04, -121.5, 6.6, z, 0x2a2838);
  }
  add(g.build());
}

function lalbagh() {
  const g = new Geo();
  // West Gate: stone piers and an arch, with bougainvillea on the park side.
  g.box(2.2, 7.2, 2.2, 22, 3.6, -143.5, 0xe4d2b0);
  g.box(2.2, 7.2, 2.2, 34, 3.6, -143.5, 0xe4d2b0);
  g.box(14.4, 1.6, 2.4, 28, 7.6, -143.5, 0xeadcc0);
  for (let i = 0; i <= 8; i++) {
    const t = Math.PI * (i / 8);
    g.box(1.35, 1.05, 2.1, 28 + Math.cos(t) * 5.1, 3.4 + Math.sin(t) * 3.6, -143.5, 0xe8d8b8);
  }
  g.box(3.4, 2.6, 2.2, 16.5, 1.3, -139.2, 0xf0e6d0);
  g.box(1.6, 0.7, 0.08, 16.5, 2.2, -138, 0x2f6fc0);
  g.box(1.8, 0.7, 1.1, 38.5, 0.55, -139, 0xc47a3a);
  g.box(0.4, 0.28, 0.4, 38.2, 1.05, -139, 0xe2502f);
  g.box(0.35, 0.25, 0.35, 38.9, 1.02, -138.7, 0xf5c22e);
  for (const [x, z] of [[18, -148], [38, -149], [12, -152], [46, -151]]) {
    g.add(ico(1.3), 0xd84f8c, M4(x, 2.2, z));
    g.add(ico(0.9), 0xc43a78, M4(x + 0.8, 2.8, z + 0.3));
  }
  add(g.build());
}

function bullTemple(g, x, z) {
  g.box(22, 0.35, 16, x, 0.18, z, PAL.stone);
  g.box(0.45, 2.4, 16, x - 11, 1.2, z, 0xd9c7a4);
  g.box(0.45, 2.4, 16, x + 11, 1.2, z, 0xd9c7a4);
  g.box(7.4, 2.6, 0.5, x - 7.1, 1.3, z + 8, 0xd9c7a4);
  g.box(7.4, 2.6, 0.5, x + 7.1, 1.3, z + 8, 0xd9c7a4);
  g.box(1.7, 5.4, 1.7, x - 2.7, 2.7, z + 7.5, 0xe8d4b0);
  g.box(1.7, 5.4, 1.7, x + 2.7, 2.7, z + 7.5, 0xe8d4b0);
  g.box(3.4, 3.6, 0.28, x, 1.9, z + 7.1, 0x5a3428);
  const tiers = [[9.4, 2.2, 0xd4653c], [7.6, 2.0, 0xf0c24a], [5.8, 1.8, 0xd4653c], [4.1, 1.6, 0xf6edd4], [2.4, 1.4, 0xd4653c]];
  let y = 6.2;
  for (const [w, h, c] of tiers) { g.box(w, h, 3.4, x, y, z + 7.3, c); y += h * 0.86; }
  g.add(cyl(0.22, 0.38, 1.5, 6), 0xe8c45a, M4(x, y + 0.35, z + 7.3));
  g.box(11, 4.4, 7.2, x, 2.3, z - 1.2, 0xe6d3ae);
  g.box(2.6, 1.15, 1.15, x, 0.9, z + 4.1, 0x3a342c);
  g.box(0.85, 0.75, 0.75, x, 1.2, z + 5.05, 0x3a342c);
  g.box(0.18, 0.55, 0.18, x - 0.28, 1.7, z + 5.15, 0xe8d4b0);
  g.box(0.18, 0.55, 0.18, x + 0.28, 1.7, z + 5.15, 0xe8d4b0);
}

function basavanagudi() {
  const g = new Geo();
  for (let z = -200; z <= -146; z += 10) {
    rainTree(g, 16.2, z, 1.28);
    rainTree(g, 41.8, z, 1.22);
    g.box(7.2, 4.8, 6.4, 8.2, 2.4, z, 0xe8d4b0);
    g.box(7.2, 4.4, 6.4, 50.2, 2.2, z, 0xf0e0c8);
    g.box(1.5, 1.1, 0.08, 11.7, 2.2, z, 0x6a8aaa);
    g.box(1.4, 1.0, 0.08, 46.7, 2.0, z, 0x8a5a3a);
  }
  bullTemple(g, 29, -220);
  for (const [x, z] of [[18.8, -162], [39.2, -174], [18.6, -188], [39.4, -198]]) {
    g.box(1.5, 0.55, 0.9, x, 0.42, z, 0xc47a3a);
    g.box(0.4, 0.32, 0.4, x, 0.88, z, 0xe8a0b8);
    g.box(0.32, 0.24, 0.32, x + 0.4, 0.84, z, 0xf5c22e);
    g.box(0.28, 0.2, 0.28, x - 0.32, 0.8, z + 0.15, 0xd84f8c);
  }
  add(g.build());
}

function gandhiBazaar() {
  const g = new Geo();
  g.box(62, 0.1, 3.2, 66, 0.08, -179.2, PAL.paver);
  g.box(62, 0.1, 3.2, 66, 0.08, -200.8, PAL.paver);
  for (let x = 40; x <= 92; x += 4.2) {
    g.add(cyl(0.12, 0.14, 0.9, 6), PAL.kerbB, M4(x, 0.45, -181.1));
    g.add(cyl(0.12, 0.14, 0.9, 6), PAL.edge, M4(x, 0.45, -198.9));
  }
  const fronts = [0xe8d4b0, 0xf0e2c8, 0xd9c4a4, 0xe4cbb0];
  for (let x = 42; x <= 92; x += 8) {
    g.box(7.2, 6.4, 5.2, x, 3.2, -173.6, fronts[((x / 8) | 0) % 4]);
    g.box(7.2, 6.8, 5.2, x, 3.4, -206.4, fronts[((x / 8) | 0 + 1) % 4]);
    g.box(2.4, 1.6, 0.1, x, 2.2, -177.8, 0x8a5a3a);
    g.box(1.5, 0.45, 0.9, x, 0.7, -179.6, 0xf0d7a0);
    g.box(1.1, 0.7, 0.7, x + 2.2, 0.55, -200.2, 0xc45a6a);
    rainTree(g, x + 1.5, -179.4, 1.05);
    rainTree(g, x - 1, -200.6, 1.0);
  }
  g.box(5.5, 6.2, 16, 101.5, 3.1, -190, 0xe8d4b0);
  g.box(0.12, 1.8, 3.2, 98.7, 2.2, -190, 0x8a5a3a);
  add(g.build());
}

function jayanagar() {
  const g = new Geo();
  g.box(46, 10, 14, 36, 5, -262, 0xf0e6d2);
  g.box(46.4, 0.5, 14.4, 36, 10.2, -262, 0xe4d8c0);
  for (let x = 18; x <= 54; x += 6) {
    g.box(4.4, 2.4, 0.14, x, 3.4, -254.85, PAL.glass);
    g.box(4.4, 2.2, 0.14, x, 6.6, -254.85, PAL.glass);
  }
  g.box(8, 1.1, 0.12, 36, 8.6, -254.8, 0x2f6fc0);
  g.box(16, 6.5, 10, 86, 3.3, -262, 0xe7dcc8);
  g.box(18, 0.4, 8, 86, 5.2, -255.2, 0xd8d2c4);
  g.box(0.35, 5, 0.35, 78, 2.5, -255.2, 0x8a8680);
  g.box(0.35, 5, 0.35, 94, 2.5, -255.2, 0x8a8680);
  g.box(3.4, 0.7, 0.1, 86, 4.2, -256.8, 0x2f8f4a);
  for (let x = 14; x <= 112; x += 12) {
    if (x > 46 && x < 70) continue;
    rainTree(g, x, -226.5, 1.05);
    rainTree(g, x + 4, -253.5, 1.05);
  }
  for (let z = -224; z <= -198; z += 10) rainTree(g, 44.5, z, 1), rainTree(g, 71.5, z, 1);
  const signs = [0x2f6fc0, 0xe2502f, 0x2b8c96, 0xf5c22e];
  for (let x = 16; x <= 108; x += 14) {
    if (x > 46 && x < 70) continue;
    g.box(10, 8, 7, x, 4, -223.2, 0xf3ead4);
    g.box(3.2, 0.7, 0.1, x, 5.4, -219.6, signs[((x / 14) | 0) % 4]);
  }
  add(g.build());
}

function malleswaram() {
  const g = new Geo();
  const fronts = [0xf0e4cc, 0xe7d3b0, 0xdcc8a8];
  for (let z = 56; z <= 108; z += 8) {
    if (z > 76 && z < 98) continue;
    g.box(8, 9.5, 7, -182.5, 4.8, z, fronts[((z / 8) | 0) % 3]);
    g.box(8, 10, 7, -145.5, 5, z, fronts[((z / 8) | 0 + 1) % 3]);
    g.box(5.2, 2.8, 0.16, -178.2, 2.8, z, 0xc43a78);
    g.box(5.0, 2.6, 0.16, -149.8, 2.7, z, 0xe8c45a);
    g.box(2.6, 1.5, 0.12, -178.2, 5.6, z, PAL.glass);
    g.box(2.4, 1.4, 0.12, -149.8, 5.5, z, PAL.glass);
    rainTree(g, -176.4, z + 3.2, 0.85);
    rainTree(g, -151.6, z - 2.4, 0.82);
  }
  for (let x = -204; x <= -146; x += 10) {
    if (x > -178 && x < -150) continue;
    g.box(8, 8.5, 6.5, x, 4.3, 74.2, 0xe8d8bc);
    g.box(8, 8.5, 6.5, x, 4.3, 99.8, 0xf0e6d0);
    rainTree(g, x, 76.2, 0.95);
  }
  g.box(0.16, 2.6, 5.4, -178.1, 3.1, 78.6, 0xc43a78);
  g.box(0.16, 2.4, 5.2, -149.9, 3.0, 95.2, 0xe8c45a);
  for (const [x, z] of [[-176.2, 78.4], [-151.6, 78.2], [-176.0, 95.4]]) {
    g.add(cyl(0.06, 0.06, 2.3, 5), 0x5a4038, M4(x, 1.15, z));
    g.add(dome(1.35), 0x2f9a5a, M4(x, 2.2, z));
    g.box(1.6, 0.5, 1.05, x, 0.48, z + 0.7, 0xc45a3a);
    g.box(0.4, 0.32, 0.4, x + 0.3, 0.85, z + 0.7, 0x6aaa44);
    g.box(0.35, 0.28, 0.35, x - 0.28, 0.8, z + 0.85, 0xf5c22e);
  }
  add(g.build());
}

function indiranagar() {
  const g = new Geo();
  const signs = [0xe2502f, 0x2f6fc0, 0xf5c22e, 0x2b8c96, 0xd84f8c];
  for (let x = 168; x <= 216; x += 12) {
    g.box(10, 12, 8, x, 6, 16.5, 0xf0e4cc);
    g.box(10, 11, 8, x, 5.5, -16.5, 0xe7dcc8);
    g.box(4.6, 1.15, 0.12, x, 4.4, 12.35, signs[((x / 12) | 0) % 5]);
    g.box(4.4, 1.05, 0.12, x, 4.0, -12.35, signs[((x / 12) | 0 + 2) % 5]);
    rainTree(g, x + 2, 11.2, 1.2);
    rainTree(g, x - 1, -11.2, 1.15);
  }
  g.box(0.4, 7.2, 0.4, 198, 3.6, 10.4, 0x3a3850);
  g.box(0.4, 7.2, 0.4, 198, 3.6, -10.4, 0x3a3850);
  g.box(0.45, 0.45, 21.4, 198, 7.1, 0, 0x3a3850);
  g.box(0.55, 1.1, 0.28, 198, 6.1, 2.4, 0xe2502f);
  g.box(0.55, 1.1, 0.28, 198, 6.1, -2.4, 0x2f9a5a);
  g.box(0.28, 0.28, 0.28, 198, 6.7, 2.4, 0xf5c22e);
  // Metro viaduct beyond the junction.
  g.box(8, 0.5, 36, 232, 7.1, 0, 0xb7b1a6);
  for (const z of [-12, 0, 12]) g.box(1.2, 7, 1.2, 232, 3.5, z, 0xc9843a);
  add(g.build());
}

function silkBoard() {
  const g = new Geo();
  g.box(62, 1.3, 14, 146, 13.9, -240, 0xb7b1a6);
  g.box(62, 1.2, 12, 146, 19.1, -240, 0xa39d92);
  g.box(12, 1.1, 40, 147, 19.1, -240, 0xa8a298);
  for (const x of [124, 138, 154, 168]) {
    g.box(2.6, 13.2, 2.6, x, 6.6, -227.4, 0x9a948a);
    g.box(2.6, 13.2, 2.6, x, 6.6, -252.6, 0x9a948a);
    g.box(2.3, 5.4, 2.3, x, 16.4, -227.4, 0x8f897e);
    g.box(2.3, 5.4, 2.3, x, 16.4, -252.6, 0x8f897e);
  }
  g.box(8, 0.45, 20, 170, 8.4, -254, 0xb7b1a6, 0, 0.28);
  g.box(0.14, 1.2, 52, 136.5, 0.75, -228.2, 0x3f8a46);
  for (let x = 120; x <= 172; x += 2) {
    g.box(0.9, 0.22, 0.4, x, 0.12, -229.2, ((x / 2) | 0) & 1 ? PAL.edge : PAL.kerbB);
  }
  g.box(0.16, 2.6, 30, 157.4, 1.3, -262, 0x8a9098);
  g.box(5.2, 3.6, 0.14, 161, 3.6, -266.2, 0xe2502f);
  g.box(4.2, 2.8, 0.14, 160.6, 3.2, -257.6, 0x2f6fc0);
  g.box(0.16, 3.4, 5.4, 158.5, 3.6, -228.6, 0xf5c22e);
  g.box(0.16, 3.0, 4.6, 166, 3.3, -251.4, 0xe2502f);
  for (const [x, z] of [[141.2, -232.6], [150.2, -232.8], [141.4, -247.2], [150.4, -247.4], [143.5, -258.5], [150.8, -262.2]]) {
    g.box(2.3, 1.9, 1.7, x, 0.95, z, 0xd8c4a0);
    g.box(2.5, 0.14, 1.9, x, 1.95, z, 0x2b8c96);
  }
  add(g.build(), false);
}

function banashankari() {
  const g = new Geo();
  // Green Line deck over Kanakapura Road, teal piers, produce carts, temple compound wall.
  g.box(22, 0.7, 78, 84, 13.6, -314, 0x8a6a4a);
  g.box(22.4, 0.22, 78.4, 84, 14.05, -314, 0x6e543c);
  for (let z = -348; z <= -276; z += 12) {
    for (const x of [74.2, 93.8]) {
      g.box(1.35, 13.2, 1.35, x, 6.6, z, 0x2f8f78);
      g.box(1.55, 0.28, 1.55, x, 13.15, z, 0x24685a);
      g.box(0.08, 0.9, 0.7, x + (x < 84 ? 0.75 : -0.75), 5.2, z, 0xf0e2c4);
    }
  }
  g.box(6.4, 1.5, 0.16, 96.6, 5.4, -292, 0x1f6b4a);
  g.box(4.2, 0.35, 0.08, 96.6, 5.9, -292.1, 0xf4efe0);
  for (let z = -366; z <= -270; z += 11) {
    g.box(7.4, 6.2, 6.6, 64.2, 3.1, z, 0xe8d4b0);
    g.box(1.3, 1.1, 0.08, 68.1, 2.6, z, 0x8aa0b4);
    rainTree(g, 68.6, z + 3.4, 0.95);
  }
  for (const [x, z] of [[73.6, -286], [73.4, -304], [73.8, -322]]) {
    g.box(1.7, 0.62, 0.95, x, 0.48, z, 0xc47a3a);
    g.box(0.42, 0.28, 0.42, x - 0.28, 0.92, z, 0x6aaa44);
    g.box(0.36, 0.24, 0.36, x + 0.22, 0.88, z + 0.1, 0xf0e2b8);
    g.box(0.3, 0.2, 0.3, x + 0.05, 0.84, z - 0.18, 0xd8c878);
  }
  g.box(18, 3.4, 0.45, 104, 1.7, -346, 0xe4d2b0);
  g.box(8.5, 2.2, 0.12, 104, 1.9, -345.7, 0x2f8f4a);
  g.add(ico(1.1), 0x3f8a46, M4(104, 2.3, -345.5));
  for (let i = 0; i < 5; i++) {
    g.box(1.5, 0.7, 0.28, 96.5 + i * 2.1, 0.45, -342.2, i & 1 ? 0xf0c43a : 0x2a2838);
  }
  g.box(7, 2.4, 4.5, 108, 1.2, -358, 0xd4653c);
  g.box(4.2, 1.4, 2.6, 108, 2.8, -358, 0xf0c24a);
  add(g.build(), false);
}

function jpNagar() {
  const g = new Geo();
  for (let x = -28; x <= 20; x += 2.4) g.box(1.2, 0.16, 0.7, x, 0.1, -350, ((x / 2.4) | 0) & 1 ? PAL.edge : PAL.kerbB);
  const homes = [0xf0c8b0, 0xf3ead4, 0xe8d4c4, 0xf6d8c8];
  for (let x = -30; x <= 20; x += 10) {
    rainTree(g, x, -334.2, 1.2);
    rainTree(g, x + 4, -365.6, 1.15);
    g.box(8.2, 8.4, 7, x, 4.2, -327.4, homes[((x / 10) | 0) % 4]);
    g.box(8.2, 7.6, 7, x, 3.8, -372.4, homes[((x / 10) | 0 + 1) % 4]);
    g.box(2.2, 1.3, 0.1, x, 2.4, -331.1, 0x8aa0b4);
    g.box(3.4, 2.6, 0.35, x, 1.3, -368.6, 0xe8d4b0);
    g.box(2.2, 1.5, 0.12, x, 1.2, -368.3, 0xc4a888);
  }
  g.box(6.4, 5.2, 5.4, 16, 2.6, -328.2, 0xf0c43a);
  g.box(6.2, 4.8, 5.2, 16, 2.4, -371.6, 0xc45a4a);
  g.box(5.4, 0.18, 1.3, 16, 3.3, -331.2, 0xe2502f);
  g.box(5.2, 0.16, 1.2, 16, 3.1, -368.6, 0xf4efe0);
  add(g.build());
}

function rajajinagar() {
  const g = new Geo();
  const fronts = [0xf4efe4, 0xe8e0d0, 0xf0e6d4];
  for (let z = 24; z <= 114; z += 9) {
    if (z > 74 && z < 100) continue;
    rainTree(g, -278.4, z, 1.2);
    rainTree(g, -247.6, z + 3, 1.15);
    g.box(8, 8.6, 7.2, -284.5, 4.3, z, fronts[((z / 9) | 0) % 3]);
    g.box(8, 8.2, 7.2, -241.5, 4.1, z, fronts[((z / 9) | 0 + 1) % 3]);
    g.box(5.4, 1.5, 0.14, -280.2, 2.5, z, 0x2f6fc0);
    g.box(0.7, 0.45, 1.1, -280.2, 1.7, z - 1.6, 0x2f6fc0);
    g.box(0.7, 0.45, 1.1, -280.2, 1.7, z, 0x3a7ad0);
    g.box(0.7, 0.45, 1.1, -280.2, 1.7, z + 1.6, 0x2f6fc0);
    g.box(2.4, 2.2, 0.12, -245.8, 1.3, z, 0x6a5848);
    g.box(1.6, 0.55, 0.08, -245.6, 3.4, z, 0xc45a3a);
  }
  g.box(2.2, 1.6, 1.6, -248.4, 0.9, 48, 0xf0c43a);
  g.box(1.1, 1.1, 0.35, -248.4, 1.5, 47.4, 0x2a2838);
  shelter(g, -248.2, 62, Math.PI / 2);
  add(g.build());
}

function vijayanagar() {
  const g = new Geo();
  g.box(20, 1.05, 52, -316, 13.4, 70, 0xb7b1a6);
  g.box(20.4, 0.28, 52.4, -316, 14.05, 70, 0xa39d92);
  for (const z of [52, 70, 88]) {
    for (const x of [-324.2, -307.8]) {
      g.box(1.45, 13.1, 1.45, x, 6.55, z, 0x2f6fc0);
      g.box(1.85, 0.32, 1.85, x, 13.0, z, 0x2458a0);
    }
  }
  const shops = [0xe8d4b0, 0xf0e6d2, 0xdcc8b0];
  for (let z = 28; z <= 108; z += 8) {
    if (z > 58 && z < 84) continue;
    g.box(7.2, 7.4, 6.4, -336.2, 3.7, z, shops[((z / 8) | 0) % 3]);
    g.box(7.2, 7.8, 6.4, -295.6, 3.9, z, shops[((z / 8) | 0 + 1) % 3]);
    g.box(0.12, 2.3, 2.6, -332.4, 1.3, z, 0x8a3040);
    g.box(1.8, 0.55, 0.1, -332.2, 3.3, z, 0x8a3040);
    g.box(0.7, 0.9, 0.08, -299.4, 2.2, z - 0.8, 0xf4efe0);
    g.box(0.55, 1.1, 0.08, -299.4, 2.0, z + 0.5, 0x2f6fc0);
  }
  for (const [x, z, tarp] of [[-330.4, 46, 0xf0c43a], [-330.2, 96, 0x2f6fc0], [-301.2, 50, 0x2f6fc0], [-301.4, 98, 0xf0c43a]]) {
    g.box(1.8, 0.55, 1.05, x, 0.48, z, 0xc47a3a);
    g.box(2.0, 0.08, 1.2, x, 2.15, z, tarp);
    g.add(cyl(0.05, 0.05, 2.1, 5), 0x5a4038, M4(x, 1.05, z));
    g.box(0.38, 0.28, 0.38, x - 0.3, 0.88, z, 0xf5c22e);
    g.box(0.34, 0.26, 0.34, x + 0.28, 0.84, z + 0.1, 0x6aaa44);
  }
  add(g.build(), false);
}

function btmLayout() {
  const g = new Geo();
  // Ring-road flyover with a purple pier set off the carriageway, then a signed 7th Cross.
  g.box(28, 1.15, 14, 206, 13.6, -268, 0xb7b1a6);
  g.box(28.4, 0.24, 14.4, 206, 14.25, -268, 0xa39d92);
  for (const x of [186.4, 207.6]) {
    g.box(1.5, 13.2, 1.5, x, 6.6, -268, 0x7a4ea0);
    g.box(1.9, 0.3, 1.9, x, 13.1, -268, 0x5c3a7a);
  }
  const fronts = [0xf0e4cc, 0xe7d7c4, 0xf4ead8];
  const signs = [0xe2502f, 0x2f6fc0, 0xf5c22e, 0x2b8c96, 0xd84f8c];
  for (let z = -324; z <= -236; z += 11) {
    if (z > -256 && z < -224) continue;
    g.box(8.2, 9.2, 7.4, 178.4, 4.6, z, fronts[((z / 11) | 0) % 3]);
    if (z < -310 || z > -282) g.box(8.2, 8.6, 7.4, 215.6, 4.3, z, fronts[((z / 11) | 0 + 1) % 3]);
    g.box(2.6, 0.7, 0.1, 182.6, 3.5, z, signs[((z / 11) | 0) % 5]);
    g.box(0.12, 2.2, 2.4, 182.6, 1.3, z, PAL.glass);
    rainTree(g, 183.2, z + 4, 0.9);
  }
  g.box(5.4, 3.2, 0.14, 216, 5.2, -248, 0xf4efe0);
  g.box(4.4, 1.4, 0.08, 216, 5.4, -247.9, 0x2f6fc0);
  g.box(0.16, 2.8, 70, 186.2, 1.5, -280, 0xd8d2c4);
  for (let x = 210; x <= 244; x += 8) {
    g.box(7.2, 8.4, 6.6, x, 4.2, -280.4, 0xf3ead4);
    g.box(7.2, 7.8, 6.6, x, 3.9, -311.6, 0xe8dcc8);
    g.box(3.2, 1.8, 0.12, x, 2.2, -283.8, PAL.glass);
    g.box(2.4, 0.55, 0.08, x, 3.6, -283.7, signs[((x / 8) | 0) % 5]);
    g.box(2.2, 2.0, 0.12, x, 1.2, -308.2, 0x6a5848);
  }
  for (let i = 0; i < 6; i++) g.box(0.7, 0.04, 3.2, 214 + i * 1.3, 0.08, -296, 0xf4efe0);
  g.box(0.1, 0.9, 28, 209, 0.55, -296, 0xc8c2b4);
  add(g.build());
}

function bannerghatta() {
  const g = new Geo();
  // Metro deck, square white piers, green works mesh, mall glass, spiral station stair.
  g.box(18, 1.05, 78, 198, 13.7, -378, 0xb7b1a6);
  g.box(18.4, 0.22, 78.4, 198, 14.3, -378, 0xa39d92);
  for (let z = -412; z <= -344; z += 12) {
    for (const x of [187.3, 208.7]) {
      g.box(1.35, 13.3, 1.35, x, 6.65, z, 0xf0ece4);
      g.box(1.6, 0.28, 1.6, x, 13.15, z, 0xd8d2c8);
    }
  }
  g.box(0.18, 2.4, 64, 186.6, 1.3, -376, 0x3f8a46);
  for (let z = -406; z <= -348; z += 3.2) g.box(0.08, 2.2, 2.6, 186.6, 1.3, z, 0x2f6f3a);
  for (let z = -424; z <= -336; z += 2.2) g.box(0.7, 0.16, 0.55, 198, 0.1, z, ((z / 2.2) | 0) & 1 ? 0xf0c43a : 0x2a2838);
  g.box(0.14, 0.9, 40, 209.4, 0.55, -370, 0xd45a7a);
  for (let z = -420; z <= -340; z += 12) {
    if (z > -392 && z < -360) continue;
    g.box(8, 8.8, 7.2, 178.2, 4.4, z, 0xe8dcc8);
    g.box(2.4, 0.6, 0.08, 182.4, 3.4, z, 0x2f6fc0);
    rainTree(g, 182.6, z + 4, 0.95);
  }
  g.box(12, 11, 9, 215.2, 5.5, -372, 0xf4f0e8);
  g.box(0.16, 6.6, 8.2, 209.1, 6.2, -372, 0x3aa0a8);
  g.box(0.14, 3.2, 3.4, 209.0, 7.6, -372, 0x7ec8c4);
  g.box(3.4, 0.35, 6.4, 210.2, 3.3, -372, 0xf0e6d4);
  g.box(7.2, 8.4, 7.2, 214.6, 4.2, -350, 0xf4efe4);
  g.box(0.12, 0.7, 2.8, 210.9, 4.1, -350, 0x2f6fc0);
  g.add(cyl(1.45, 1.65, 8.6, 8), 0xe8e2d6, M4(211.4, 4.3, -362));
  for (let i = 0; i < 6; i++) g.box(1.5, 0.18, 0.55, 211.4 + Math.cos(i) * 1.3, 1.2 + i * 1.15, -362 + Math.sin(i) * 1.3, 0xd8d2c4, i * 0.7);
  g.box(3.6, 1.15, 0.12, 211.4, 8.9, -360.2, 0x1f6b4a);
  g.box(0.22, 3.2, 28, 186.4, 1.7, -368, 0x3f9a48);
  rainTree(g, 214, -408, 1.45);
  add(g.build(), false);
}

function magadiRoad() {
  const g = new Geo();
  // Purple metro piers over shutter shops, red cylinder stacks, goods trucks.
  g.box(20, 1.05, 78, -363, 13.5, 68, 0xb7b1a6);
  g.box(20.4, 0.24, 78.4, -363, 14.1, 68, 0xa39d92);
  for (let z = 32; z <= 108; z += 12) {
    for (const x of [-375.3, -350.7]) {
      g.add(cyl(0.72, 0.82, 13.1, 8), 0x7a4ea0, M4(x, 6.55, z));
      g.add(cyl(1.05, 1.05, 0.32, 8), 0x2f6fc0, M4(x, 13.05, z));
    }
  }
  for (let z = 28; z <= 114; z += 2.2) g.box(0.55, 0.18, 0.7, -363, 0.12, z, ((z / 2.2) | 0) & 1 ? 0xf0c43a : 0x2a2838);
  const shops = [0xf0e6d4, 0xe8dcc8, 0xf4eadc];
  for (let z = 24; z <= 114; z += 9) {
    g.box(7.4, 7.6, 6.6, -382.2, 3.8, z, shops[((z / 9) | 0) % 3]);
    if (z < 60 || z > 84) g.box(7.2, 7.2, 6.4, -343.6, 3.6, z, shops[((z / 9) | 0 + 1) % 3]);
    g.box(0.12, 2.3, 2.5, -378.3, 1.25, z, 0x6a5848);
    g.box(1.8, 0.5, 0.08, -378.1, 3.3, z, 0xc45a3a);
    rainTree(g, -378.4, z + 3.5, 0.9);
  }
  for (const z of [40, 52, 100]) {
    for (let i = 0; i < 4; i++) g.add(cyl(0.28, 0.3, 0.85, 7), 0xc43a32, M4(-377.2, 0.5, z + i * 0.7));
  }
  g.box(6.2, 4.4, 5.2, -382, 2.2, 86, 0xd8d2c8);
  g.box(2.2, 2.4, 0.1, -378.2, 1.3, 86, PAL.glass);
  add(g.build(), false);
}

function yeshwanthpur() {
  const g = new Geo();
  // Freight flyover, sack piles, godown shutters, apartment towers behind.
  g.box(52, 1.15, 16, -182, 13.5, 138, 0xb7b1a6);
  g.box(52.4, 0.24, 16.4, -182, 14.15, 138, 0xa39d92);
  for (const x of [-204, -168]) {
    g.box(1.6, 13.1, 1.6, x, 6.55, 126.2, 0x9a948a);
    g.box(1.6, 13.1, 1.6, x, 6.55, 149.8, 0x9a948a);
  }
  g.box(8, 0.7, 0.12, -182, 8.4, 146.2, 0x2f6fc0);
  const godowns = [0xd8d0c4, 0xcfc6b8, 0xe4dcce];
  for (let x = -210; x <= -154; x += 12) {
    if (x > -180 && x < -150) {
      g.box(10, 6.2, 7, x, 3.1, 156.4, godowns[((x / 12) | 0) % 3]);
      g.box(3.4, 2.6, 0.12, x, 1.4, 152.8, 0x8a8680);
    } else {
      g.box(10, 6.4, 7, x, 3.2, 119.6, godowns[((x / 12) | 0) % 3]);
      g.box(3.6, 2.8, 0.12, x, 1.5, 123.2, 0x7a766e);
      g.box(10, 6.2, 7, x, 3.1, 156.4, godowns[((x / 12) | 0 + 1) % 3]);
      g.box(3.4, 2.6, 0.12, x, 1.4, 152.8, 0x8a8680);
    }
    g.box(2.6, 0.55, 0.08, x, 3.6, 123.3, 0xf0c43a);
    rainTree(g, x + 4, 152, 1.15);
  }
  for (const [x, z, col] of [[-198, 125.4, 0xc43a32], [-195.2, 125.2, 0xf4efe4], [-192.4, 125.5, 0xc43a32], [-190, 150.4, 0xf4efe4], [-187.2, 150.6, 0xc43a32], [-184.4, 150.3, 0xf4efe4]]) {
    g.box(2.1, 1.25, 1.4, x, 0.65, z, col);
    g.box(1.6, 0.8, 1.1, x + 0.15, 1.55, z, col === 0xc43a32 ? 0xf4efe4 : 0xc43a32);
  }
  g.box(7, 16, 7, -214, 8, 162, 0xf0ece4);
  g.box(6.4, 18, 6.4, -148, 9, 162, 0xe8e4dc);
  g.box(1.6, 1.2, 1.2, -190, 0.7, 124.6, 0x2f8f4a);
  add(g.build());
}

function krPuram() {
  const g = new Geo();
  // White cable-stay pylons, elevated deck, station scaffold, packed two-wheeler verge.
  g.box(52, 0.9, 12, 296, 16.6, 37, 0xf4f0e8);
  g.box(52.4, 0.2, 12.4, 296, 17.15, 37, 0xe4e0d6);
  const cable = (ax, ay, az, bx, by, bz) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const mid = new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(new THREE.BoxGeometry(0.28, len, 0.28), 0xfff8ee, new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
  };
  for (const z of [22.4, 51.6]) {
    g.box(1.7, 25.2, 1.7, 286, 12.6, z, 0xf7f4ec);
    g.box(2.4, 0.55, 2.4, 286, 25.2, z, 0xe8e4da);
    for (const x of [274, 280, 292, 300, 308]) cable(286, 24.6, z, x, 16.8, 37);
  }
  for (let i = 0; i < 14; i++) {
    const x = 250 + (i % 7) * 1.5, z = 21.2 + Math.floor(i / 7) * 1.6;
    g.box(0.42, 0.35, 1.15, x, 0.4, z, i & 1 ? 0xd84f8c : 0x2f6fc0);
  }
  g.box(10, 8.5, 8, 328, 4.3, 56, 0x9aa0a6);
  g.box(10.4, 0.3, 8.4, 328, 8.7, 56, 0x7a8086);
  for (let i = 0; i < 4; i++) g.box(0.12, 7.2, 0.12, 323.4 + i * 2.4, 4.2, 51.6, 0x6a7076);
  g.box(10.2, 6.4, 0.12, 328, 4.4, 51.8, 0x3f8a46);
  g.box(22, 0.4, 2.6, 300, 7.2, 50.5, 0x2f6fc0);
  g.box(0.8, 7, 0.8, 290, 3.5, 50.5, 0x8aa0b4);
  g.box(0.8, 7, 0.8, 310, 3.5, 50.5, 0x8aa0b4);
  g.box(3.4, 1.6, 0.12, 262, 3.4, 22.2, 0x2f6fc0);
  g.box(1.2, 1.2, 0.1, 268, 2.6, 22.2, 0xf0c43a);
  for (let x = 252; x <= 336; x += 14) {
    if (x > 286 && x < 314) continue;
    rainTree(g, x, 54.5, 1.15);
    rainTree(g, x + 5, 19.2, 1.05);
    g.box(8.4, 7.2, 6.4, x, 3.6, 58.5, 0xe8e0d2);
  }
  add(g.build(), false);
}

function whitefield() {
  const g = new Geo();
  const signs = [0xe2502f, 0x2f6fc0, 0xf5c22e, 0x2b8c96, 0xd84f8c];
  for (let x = 232; x <= 308; x += 12) {
    rainTree(g, x, 12.4, 1.35);
    rainTree(g, x + 5, -12.2, 1.25);
    const h = 8 + ((x / 12) | 0) % 3;
    g.box(9.2, h, 7.2, x, h / 2, 17.2, 0xf0e4cc);
    g.box(9.2, h - 0.6, 7.2, x, (h - 0.6) / 2, -17.2, 0xe7dcc8);
    g.box(3.4, 0.85, 0.1, x, 3.6, 13.45, signs[((x / 12) | 0) % 5]);
    g.box(3.2, 0.75, 0.1, x, 3.3, -13.45, signs[((x / 12) | 0 + 2) % 5]);
    g.box(2.2, 1.6, 0.1, x, 1.5, 13.5, 0x6a5848);
  }
  rainTree(g, 246, 13.6, 1.7);
  g.box(2.4, 0.7, 1.3, 258.5, 0.5, 11.4, 0xc47a3a);
  const toys = [0xe2502f, 0xf5c22e, 0x2b8c96, 0xd84f8c, 0x2f9a5a];
  for (let i = 0; i < 5; i++) g.box(0.28, 0.42, 0.22, 257.6 + i * 0.4, 1.15, 11.4, toys[i]);
  g.box(2.6, 0.1, 1.5, 258.5, 2.2, 11.4, 0xf0c43a);
  for (let x = 236; x <= 300; x += 16) g.box(0.05, 0.05, 22, x, 6.4, 0, 0x2a2838);
  add(g.build());
}

function lamps() {
  const g = new Geo();
  for (let x = -84; x <= 84; x += 18) {
    g.add(cyl(0.06, 0.1, 6.2, 5), 0x3a3850, M4(x, 3.1, 8.2));
    g.add(ico(0.24), PAL.lamp, M4(x, 6.2, 8.2));
  }
  add(g.build(), false);
}

ground(); kerbs(); trees(); shops(); umbrellas(); metro(); flyover(); vidhana(); highCourt();
majestic(); commercialStreet(); chickpet(); lalbagh();
basavanagudi(); gandhiBazaar(); jayanagar(); malleswaram(); indiranagar(); silkBoard();
banashankari(); jpNagar(); rajajinagar(); vijayanagar(); whitefield();
btmLayout(); bannerghatta(); magadiRoad(); yeshwanthpur(); krPuram();
traffic(); startTraffic(); lamps();
dressDetailed({
  Geo, add, rainTree, PAL, cyl, dome, ico, M4, place,
  autoMesh, busMesh, scooterMesh, truckMesh, personMesh, loop,
  onRoad,
});

const car = new THREE.Mesh(hatchMesh(), mat);
car.castShadow = true;
scene.add(car);

const keys = new Set();
const touch = { gas: false, brake: false, left: false, right: false };
addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  keys.add(key);
  if (['w', 'a', 's', 'd'].includes(key)) e.preventDefault();
  if (key === '2') hop(-20, 18, 0);
  if (key === '3') hop(25, -24, Math.PI);
  if (key === '4') hop(-72, -44, 0);
  if (key === '5') hop(52.8, -22, Math.PI);
  if (key === '6') hop(113.3, 16, 0);
  if (key === '7') hop(-116.8, -22, Math.PI);
  if (key === '8') hop(-158, 14, 0);
  if (key === '9') hop(28, -128, Math.PI);
  if (key === '0') hop(29, -168, Math.PI);
  if (key === 'g') hop(70, -190, Math.PI / 2);
  if (key === 'j') hop(28, -240, Math.PI / 2);
  if (key === 'm') hop(-164, 68, 0);
  if (key === 'i') hop(184, 0, Math.PI / 2);
  if (key === 'k') hop(146, -240, Math.PI / 2);
  if (key === 'b') hop(88, -328, Math.PI);
  if (key === 'p') hop(-8, -350, Math.PI / 2);
  if (key === 'y') hop(-263, 36, 0);
  if (key === 'v') hop(-316, 64, 0);
  if (key === 'f') hop(248, 0, Math.PI / 2);
  if (key === 't') hop(197, -258, Math.PI);
  if (key === 'h') hop(198, -356, Math.PI);
  if (key === 'e') hop(-363, 40, 0);
  if (key === 'q') hop(-208, 138, Math.PI / 2);
  if (key === 'u') hop(248, 37, Math.PI / 2);
  if (key === 'c') hop(40, -101, Math.PI / 2);
  if (key === 'l') hop(268, -120, 0);
  if (key === 'n') hop(-20, 300, 0);
  if (key === 'o') hop(292, -318, 0);
  if (key === 'x') hop(420, -104, Math.PI / 2);
  if (key === 'z') hop(-20, 470, 0);
  if (key === 'r') reset();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
for (const b of document.querySelectorAll('#pad button')) {
  const set = (v) => { touch[b.dataset.k] = v; };
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  const release = () => { set(false); b.blur(); };
  b.addEventListener('pointerdown', (e) => {
    stop(e);
    if (e.pointerId != null) {
      try { b.setPointerCapture(e.pointerId); } catch {}
    }
    set(true);
    b.blur();
  });
  b.addEventListener('pointerup', release);
  b.addEventListener('pointercancel', release);
  b.addEventListener('lostpointercapture', release);
  addEventListener('pointerup', release);
  b.addEventListener('contextmenu', stop);
  b.addEventListener('selectstart', stop);
  b.addEventListener('dragstart', stop);
  b.addEventListener('touchstart', stop, { passive: false });
  b.addEventListener('touchend', stop, { passive: false });
  b.addEventListener('touchcancel', release, { passive: false });
}

const state = { x: -48, z: 4.5, a: Math.PI / 2, v: 0 };
function reset() { state.x = -48; state.z = 4.5; state.a = Math.PI / 2; state.v = 0; snapCam(); }
function hop(x, z, a) { state.x = x; state.z = z; state.a = a; state.v = 0; snapCam(); }
function lookHeight() {
  const name = streetAt(state.x, state.z);
  if (name === 'Dr Ambedkar Road' && state.z > 22) return 8;
  if (name === 'RV Road') return 4.4;
  if (name === 'Gubbi Thotadappa Road') return 3.6;
  if (name === 'Basavanagudi') return 8.4;
  if (name === 'Silk Board') return 4.2;
  if (name === 'Indiranagar 100 Feet Road') return 3.8;
  if (name === 'Sampige Road' || name === '8th Cross') return 2.4;
  if (name === 'Banashankari' || name === 'Kanakapura Road') return 4.6;
  if (name === 'Vijayanagar') return 4.4;
  if (name === 'JP Nagar 24th Main' || name === 'Rajajinagar 17th Main') return 2.2;
  if (name === 'Whitefield Main Road') return 1.6;
  if (name === 'BTM Ring Road' || name === 'BTM Link' || name === 'BTM 7th Cross') return 3.6;
  if (name === 'Bannerghatta Road' || name === 'Magadi Road') return 4.5;
  if (name === 'Yeshwanthpur') return 4.2;
  if (name === 'KR Puram') return 12;
  if (/Flyover|NH 44|Chord Road|Old Madras|Silk|Hebbal|Marathahalli|Jayadeva|Ring Road|AH4|Bannerghatta|Hosur Road/.test(name)) return 4.4;
  if (name === 'Dr Ambedkar Veedhi' || name === 'Vidhana') return 8;
  return 1.1;
}
function snapCam() {
  camera.position.set(state.x - Math.sin(state.a) * 8.4, 5.1, state.z - Math.cos(state.a) * 8.4);
  camera.lookAt(state.x + Math.sin(state.a) * 10, lookHeight(), state.z + Math.cos(state.a) * 10);
}
function drawMap() {
  const w = mapEl.width, h = mapEl.height;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const r of ROADS) {
    x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1);
    z0 = Math.min(z0, r.z0); z1 = Math.max(z1, r.z1);
  }
  const pad = 18;
  x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
  const sx = (w - 16) / (x1 - x0), sz = (h - 16) / (z1 - z0), s = Math.min(sx, sz);
  const ox = (w - (x1 - x0) * s) / 2, oz = (h - (z1 - z0) * s) / 2;
  const px = (x) => ox + (x - x0) * s;
  const pz = (z) => oz + (z1 - z) * s;
  map.fillStyle = '#f6f1e2';
  map.fillRect(0, 0, w, h);
  map.fillStyle = '#5c616c';
  for (const r of ROADS) map.fillRect(px(r.x0), pz(r.z1), Math.max(2, (r.x1 - r.x0) * s), Math.max(2, (r.z1 - r.z0) * s));
  const x = px(state.x), z = pz(state.z);
  map.save();
  map.translate(x, z);
  map.rotate(-state.a);
  map.fillStyle = '#b4453a';
  map.beginPath();
  map.moveTo(0, -7);
  map.lineTo(5, 6);
  map.lineTo(-5, 6);
  map.closePath();
  map.fill();
  map.restore();
  map.fillStyle = '#243044';
  map.font = '700 11px Overpass, sans-serif';
  map.fillText('MAP', 8, 14);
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
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const gas = keys.has('w') || keys.has('arrowup') || touch.gas;
  const back = keys.has('s') || keys.has('arrowdown') || touch.brake;
  const brake = back || keys.has(' ');
  const left = keys.has('a') || keys.has('arrowleft') || touch.left;
  const right = keys.has('d') || keys.has('arrowright') || touch.right;
  if (gas) {
    state.v += (state.v < 0 ? 42 : 30) * dt;
    if (state.v >= 0 && state.v < 5.5) state.v = 5.5;
  } else if (back) {
    if (state.v > 0.35) state.v -= 38 * dt;
    else state.v -= 18 * dt;
  } else if (keys.has(' ')) {
    state.v -= Math.sign(state.v || 1) * 36 * dt;
  } else {
    state.v -= Math.sign(state.v) * 12 * dt;
  }
  state.v = Math.max(-7, Math.min(16, state.v));
  if (!gas && !brake && Math.abs(state.v) < 0.25) state.v = 0;
  const steer = (right ? 1 : 0) - (left ? 1 : 0);
  const grip = Math.min(1, Math.abs(state.v) / 2.4);
  if (steer && grip > 0.08) state.a -= steer * 2.7 * dt * (0.55 + 0.45 * grip) * Math.sign(state.v);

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

  const backCam = 8.4 + Math.abs(state.v) * 0.05;
  const height = 5.1 + Math.abs(state.v) * 0.03;
  const cx = state.x - Math.sin(state.a) * backCam;
  const cz = state.z - Math.cos(state.a) * backCam;
  camera.position.lerp(new THREE.Vector3(cx, height, cz), 1 - Math.pow(0.001, dt));
  camera.lookAt(state.x + Math.sin(state.a) * 10, lookHeight(), state.z + Math.cos(state.a) * 10);
  camera.fov = 46 + Math.min(11, Math.abs(state.v) * 0.45);
  camera.updateProjectionMatrix();
  sun.position.set(state.x - 28, 64, state.z - 36);
  sun.target.position.set(state.x, 0, state.z);

  stepTraffic(dt);
  streetEl.textContent = streetAt(state.x, state.z);
  streetEl.dataset.pos = `${state.x.toFixed(1)},${state.z.toFixed(1)}`;
  speedEl.textContent = String(Math.round(Math.abs(state.v) * 3.6));
  drawMap();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
