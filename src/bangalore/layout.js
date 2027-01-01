// Street dressing for the detailed Bangalore layout, in Dustline's poster kit.
import { STREETS } from './streets.js';

const FRONT = {
  market: [0xd9b48a, 0xc9a07a, 0xe4c8a4, 0xcfb08a],
  retail: [0xf0e4cc, 0xe7dcc8, 0xf4ead8, 0xe8d8bc],
  civic: [0xf3ead4, 0xe4d8c0, 0xf6edd8],
  avenue: [0xf0e4cc, 0xe8d4b0, 0xf3ead4],
  residential: [0xf0c8b0, 0xf3ead4, 0xe8d4c4, 0xf6d8c8, 0xe7dcc8],
  flyover: [0xe8e0d2, 0xd8d2c8, 0xf0e6d4],
  freight: [0xd8d0c4, 0xcfc6b8, 0xe4dcce],
  lake: [0xe8dcc8, 0xf0e6d4],
  highway: [0xe8e0d2, 0xf0e6d4, 0xdcc8b0],
  campus: [0xf4f0e8, 0xe8eef2, 0xf0e6d4],
};
const SIGNS = [0xe2502f, 0x2f6fc0, 0xf5c22e, 0x2b8c96, 0xd84f8c];

function overlaps(a, b) {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

export function onStreet(x, z, pad = 0.6) {
  return STREETS.some((r) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad);
}

export function dressDetailed(ctx) {
  const { Geo, add, rainTree, PAL, place, autoMesh, busMesh, scooterMesh, truckMesh, personMesh, loop } = ctx;
  const g = new Geo();
  const occupied = (x, z) => ctx.onRoad(x, z) || onStreet(x, z, 1.2);

  for (const r of STREETS) {
    const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
    const a0 = alongX ? r.x0 : r.z0;
    const a1 = alongX ? r.x1 : r.z1;
    const mid = alongX ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2;
    const half = alongX ? (r.z1 - r.z0) / 2 : (r.x1 - r.x0) / 2;
    const fronts = FRONT[r.kind] || FRONT.retail;
    const step = r.kind === 'market' || r.kind === 'residential' ? 8 : 11;
    let i = 0;
    for (let a = a0 + 4; a < a1 - 3; a += step, i++) {
      const sides = [-1, 1];
      for (const side of sides) {
        const setback = half + 5.2;
        const x = alongX ? a : mid + side * setback;
        const z = alongX ? mid + side * setback : a;
        if (occupied(x, z)) continue;
        const h = r.kind === 'market' ? 8 + (i % 3) : r.kind === 'campus' ? 12 + (i % 2) * 3 : r.kind === 'civic' ? 7 : 8 + (i % 4);
        const w = r.kind === 'market' ? 6.2 : 7.4;
        const d = 6.2;
        const hw = (alongX ? w : d) / 2, hd = (alongX ? d : w) / 2;
        if (ctx.onRoad(x - hw, z - hd) || ctx.onRoad(x + hw, z - hd) || ctx.onRoad(x - hw, z + hd) || ctx.onRoad(x + hw, z + hd)) continue;
        g.box(alongX ? w : d, h, alongX ? d : w, x, h / 2, z, fronts[i % fronts.length]);
        if (r.kind === 'market' || r.kind === 'retail' || r.kind === 'freight') {
          const sx = alongX ? x : x - side * 3.1;
          const sz = alongX ? z - side * 3.1 : z;
          g.box(alongX ? 2.4 : 0.12, 2.1, alongX ? 0.12 : 2.4, sx, 1.2, sz, r.kind === 'market' ? 0x6a4030 : PAL.glass);
          g.box(alongX ? 1.8 : 0.1, 0.55, alongX ? 0.1 : 1.8, sx, 3.2, sz, SIGNS[i % 5]);
        }
        if (r.kind === 'campus') {
          const sx = alongX ? x : x - side * 3.1;
          const sz = alongX ? z - side * 3.1 : z;
          g.box(alongX ? 3.2 : 0.12, 1.4, alongX ? 0.12 : 3.2, sx, 3.4, sz, PAL.glass);
        }
      }
      if (r.trees && i % 2 === 0) {
        const tx = alongX ? a + 1.5 : mid + half + 3.8;
        const tz = alongX ? mid + half + 3.8 : a + 1.5;
        if (!occupied(tx, tz)) rainTree(g, tx, tz, r.kind === 'avenue' || r.kind === 'lake' ? 1.15 : 0.9);
        const ux = alongX ? a - 1 : mid - half - 3.8;
        const uz = alongX ? mid - half - 3.8 : a - 1;
        if (!occupied(ux, uz)) rainTree(g, ux, uz, 0.85);
      }
    }
    if (half >= 7) {
      for (let a = a0 + 2; a < a1 - 1; a += 2.4) {
        const x = alongX ? a : mid;
        const z = alongX ? mid : a;
        g.box(alongX ? 1.1 : 0.7, 0.16, alongX ? 0.7 : 1.1, x, 0.1, z, ((a / 2.4) | 0) & 1 ? PAL.edge : PAL.kerbB);
      }
    }
    if (r.kind === 'flyover' && a1 - a0 > 28) {
      const len = Math.min(a1 - a0 - 10, 36);
      const cx = alongX ? (a0 + a1) / 2 : mid;
      const cz = alongX ? mid : (a0 + a1) / 2;
      const deck = Math.min(8, half * 2 - 1);
      if (alongX) {
        g.box(len, 0.7, deck, cx, 9.2, cz, 0xb7b1a6);
        for (let a = cx - len / 2 + 4; a < cx + len / 2; a += 12) g.box(1.2, 8.8, 1.2, a, 4.4, cz + half + 1.2, 0x9a948a);
      } else {
        g.box(deck, 0.7, len, cx, 9.2, cz, 0xb7b1a6);
        for (let a = cz - len / 2 + 4; a < cz + len / 2; a += 12) g.box(1.2, 8.8, 1.2, cx + half + 1.2, 4.4, a, 0x9a948a);
      }
    }
    if (r.kind === 'lake') {
      const fx = alongX ? (r.x0 + r.x1) / 2 : r.x1 + 1.4;
      const fz = alongX ? r.z1 + 1.4 : (r.z0 + r.z1) / 2;
      if (alongX) g.box(r.x1 - r.x0, 1.6, 0.18, fx, 0.8, fz, 0x3f7a42);
      else g.box(0.18, 1.6, r.z1 - r.z0, fx, 0.8, fz, 0x3f7a42);
    }
    if (r.kind === 'market' && i % 2 === 0) {
      const x = alongX ? (r.x0 + r.x1) / 2 : mid + half + 1.5;
      const z = alongX ? mid + half + 1.5 : (r.z0 + r.z1) / 2;
      if (!ctx.onRoad(x, z)) {
        g.box(1.3, 0.45, 0.8, x, 0.4, z, 0xc45a3a);
      }
    }
  }

  landmarks(g, ctx);
  add(g.build());

  const shirts = [0xe2502f, 0xf5c945, 0x2b8c96, 0xd84f8c, 0xf4efe0];
  const spots = [
    [42, -40, 1.5], [90, -40, 0.2], [20, -101, 1.4], [70, -101, -1.4],
    [-20, 46, 0.2], [-70, 34, 1.5], [-142, -20, 1.6], [-110, -64, 0.2],
    [180, 58, 0.3], [236, 40, 1.5], [200, 14, 0.1], [268, -120, 1.5],
    [292, -280, 0.2], [147, -320, 1.6], [430, -470, 0.3], [192, 40, -1.4],
    [330, 122, 0.2], [400, 0, 1.5], [500, -118, 0.4], [-164, 160, 1.5],
    [-316, 70, 0.2], [-450, 72, 1.4], [-20, 220, 1.5], [-20, 300, 0.2],
    [70, 360, 1.4], [150, 340, 0.3], [40, -300, 1.5], [84, -390, 0.2],
  ];
  spots.forEach((s, n) => place(n % 3 ? autoMesh(n & 1 ? PAL.autoG : PAL.autoY) : busMesh(n % 2 ? PAL.bus : 0x2f8f5a), s[0], s[1], s[2]));
  [[48, -30, 0.2], [86, -70, 1.2], [-138, -32, 0.4], [210, 20, 1.5], [250, 70, 0.3], [300, -150, 1.1], [340, -300, 0.2], [-160, 140, 1.4], [-8, 200, 0.5], [20, 280, 1.2]].forEach((s) => place(scooterMesh(), s[0], s[1], s[2]));
  [[-100, -70], [160, 90], [200, 100], [280, -160], [320, -270], [147, -400], [400, 16], [-180, 176], [-20, 250], [90, 318]].forEach((p, n) => place(personMesh(shirts[n % 5]), p[0], p[1], n));
  place(truckMesh(), -100, -78, 1.5);
  place(truckMesh(0xe07a32, 0xd4652c), -190, 160, 0.2);
  place(busMesh(), 268, -100, 0);
  place(busMesh(0x2f8f5a), -20, 250, 0);

  loop([[8, -98], [110, -98], [110, -104], [8, -104]], 6.2, autoMesh(PAL.autoG), 0.2);
  loop([[20, -157], [120, -157], [120, -163], [20, -163]], 6.4, busMesh(), 0.5);
  loop([[186, 16], [186, 60], [198, 60], [198, 16]], 6.0, autoMesh(PAL.autoY), 0.3);
  loop([[210, 118], [340, 118], [340, 126], [210, 126]], 6.6, busMesh(), 0.15);
  loop([[262, -90], [262, -180], [274, -180], [274, -90]], 5.4, autoMesh(PAL.autoG), 0.4);
  loop([[286, -270], [286, -330], [298, -330], [298, -270]], 5.2, autoMesh(PAL.autoY), 0.25);
  loop([[140, -320], [154, -320], [154, -420], [140, -420]], 6.0, busMesh(0x2f8f5a), 0.6);
  loop([[-168, 120], [-160, 120], [-160, 190], [-168, 190]], 4.8, autoMesh(PAL.autoG), 0.2);
  loop([[-27, 260], [-13, 260], [-13, 400], [-27, 400]], 5.6, busMesh(), 0.35);
  loop([[-26, 180], [-14, 180], [-14, 230], [-26, 230]], 4.6, autoMesh(PAL.autoY), 0.55);
}

function landmarks(g, ctx) {
  const { PAL, cyl, dome, ico, M4 } = ctx;
  // Russell Market clock tower and blue tarp stalls.
  g.box(16, 8, 12, 168, 4, 112, 0xb4453a);
  g.box(4.2, 10, 4.2, 168, 9, 112, 0xc45a4a);
  g.box(3.2, 3.2, 0.2, 168, 11.2, 109.8, 0xf4efe0);
  g.box(1.4, 0.2, 0.2, 168, 11.4, 109.6, 0x243044);
  for (const [x, z] of [[156, 106], [162, 106], [174, 106], [180, 106]]) {
    g.box(3.2, 0.12, 2.2, x, 2.3, z, 0x2f6fc0);
    g.box(0.1, 2.2, 0.1, x, 1.1, z, 0x5a4038);
  }
  // Ulsoor gopuram at the end of Bazaar Street.
  const tiers = [[7.2, 1.8, 0xd4653c], [5.6, 1.6, 0xf0c24a], [4.1, 1.4, 0xd4653c], [2.6, 1.2, 0xf6edd4]];
  let y = 4.2;
  for (const [w, h, c] of tiers) { g.box(w, h, 3.2, 236, y, 82, c); y += h * 0.85; }
  g.box(8, 3.4, 4, 236, 1.7, 82, 0xe6d3ae);
  // Leonard Lane shrine, green dome.
  g.box(5, 3.2, 4.2, 100, 1.6, -190, 0xf3ead4);
  g.add(dome(1.8), 0x2f8f5a, M4(100, 3.2, -190));
  // Langford painted temple arch.
  g.box(1.2, 3.4, 1.2, 104, 1.7, -208, 0xe8d4b0);
  g.box(1.2, 3.4, 1.2, 110, 1.7, -208, 0xe8d4b0);
  g.box(7.2, 0.8, 1.3, 107, 3.6, -208, 0xd4653c);
  // Mysore Bank block at the circle.
  g.box(14, 9, 10, -104, 4.5, 28, 0xe8d2a8);
  g.box(15, 0.6, 11, -104, 9.2, 28, 0xf0e2c0);
  for (let i = -2; i <= 2; i++) g.add(cyl(0.35, 0.4, 6, 7), 0xf6edd8, M4(-104 + i * 2.2, 3.2, 22.6));
  // Fort wall and gateway beside the KR Road flyover.
  g.box(28, 4.2, 2.2, -70, 2.1, -88, 0xc8b89a);
  for (let i = 0; i < 7; i++) g.box(1.5, 1.1, 2.3, -82 + i * 4, 4.6, -88, 0xbba888);
  g.box(4.2, 5.2, 2.6, -70, 2.6, -88, 0xd8c8a8);
  g.box(2.2, 3.2, 0.3, -70, 1.6, -86.6, 0x5a4038);
  // Hebbal lake fence, water kept behind it.
  g.box(36, 1.5, 0.16, -48, 0.75, 292, 0x2f6f3a);
  g.box(20, 0.2, 10, -48, 0.05, 300, 0x6e9a48);
  // Chord Road Vijayanagar deck uses cream piers.
  for (const z of [40, 64, 88]) g.box(1.5, 8.2, 1.5, -316, 4.1, z, 0xf0e6d4);
  // ITPL purple pillars on the approach.
  for (const z of [24, 40, 56]) {
    g.box(1.3, 8, 1.3, 450, 4, z, 0x7a4ea0);
    g.box(1.6, 0.28, 1.6, 450, 8.1, z, 0x5c3a7a);
  }
  // Sankey south wall.
  g.box(60, 1.8, 0.4, -105, 0.9, 78, 0xd9c7a4);
  void overlaps; void ico;
}
