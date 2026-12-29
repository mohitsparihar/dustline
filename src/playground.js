// Developer test courses. Simple shapes on flat ground, built from numbers so they never change by accident.
const DS = 2, LEAD = 30, OUT = 70;
const flat = () => 0;
// segs: [length m, turn degrees (right +)]. y(s): height along the course.
function route(segs, y = flat, lead = LEAD, out = OUT) {
  const x = [0], z = [0], h = []; let a = 0;
  for (const [len, deg] of [[lead, 0], ...segs, [out, 0]]) { const n = Math.max(1, Math.round(len / DS)), k = (deg * Math.PI) / 180 / n; for (let i = 0; i < n; i++) { a -= k / 2; x.push(x.at(-1) + Math.sin(a) * DS); z.push(z.at(-1) + Math.cos(a) * DS); a -= k / 2; } }
  for (let i = 0; i < x.length; i++) h.push(Math.round(y(i * DS) * 100));
  const pad = 400, c = 50, x0 = Math.min(...x) - pad, z0 = Math.min(...z) - pad;
  return { base: 0, x: x.map((v) => Math.round(v * 100)), z: z.map((v) => Math.round(v * 100)), y: h, dem: { x: x0, z: z0, c, nx: Math.ceil((Math.max(...x) + pad - x0) / c) + 1, nz: Math.ceil((Math.max(...z) + pad - z0) / c) + 1, d: null } };
}
const ramp = (s, at, len, height) => (s > at && s <= at + len ? ((s - at) / len) ** 2 * height : 0);
const climb = (s, a, b, g) => Math.max(0, Math.min(b - a, s - a)) * g, ease = (y) => (s) => (y(s - 8) + y(s - 4) + y(s) + y(s + 4) + y(s + 8)) / 5;
const SURF = { tarmac: 0x6b7480, gravel: 0xc2a47e, mud: 0x8a6243, sand: 0xe2b565, snow: 0xe6edf4, ice: 0x86c3dc };
export const LAB_SURFACES = Object.keys(SURF);
const MIX = ['tarmac', 'gravel', 'mud', 'sand', 'snow', 'ice'];
export const COURSES = [
  { id: 'skidpad', name: 'Skidpad', about: 'Constant 30 m circle', width: 12, open: true, route: () => route([[2 * Math.PI * 30, 360]], flat, 2, 2) },
  { id: 'slalom', name: 'Slalom', about: 'Cones every 18 m', width: 16, route: () => route([[360, 0]]) },
  { id: 'straight', name: 'Straight', about: 'Acceleration and braking', width: 14, route: () => route([[1000, 0]]) },
  { id: 'hairpin', name: 'Hairpins', about: '12 m radius, both ways', width: 9, route: () => route([[110, 0], [Math.PI * 12, 180], [90, 0], [Math.PI * 12, -180], [110, 0]]) },
  { id: 'sbends', name: 'S-bends', about: 'Linked 35 m corners', width: 9, route: () => route([[80, 0], ...[1, -1, 1, -1, 1, -1].map((d) => [43, d * 70]), [60, 0]]) },
  { id: 'mixed', name: 'Mixed', about: 'Six surfaces, one road', width: 10, mix: true, route: () => route([[80, 0], [60, 50], [80, 0], [60, -70], [80, 0], [60, 60], [120, 0], [50, -40], [120, 0]]) },
  { id: 'jump', name: 'Jumps', about: 'Small, then large', width: 11, route: () => route([[560, 0]], (s) => ramp(s, 150, 12, 0.8) + ramp(s, 330, 14, 1.6)) },
  { id: 'hills', name: 'Hills', about: '20% up, 20% down', width: 10, route: () => route([[520, 0]], ease((s) => climb(s, 100, 220, 0.2) - climb(s, 280, 400, 0.2))) },
];
export function labStage(id, surface = 'tarmac') {
  const c = COURSES.find((q) => q.id === id) || COURSES[0], s = SURF[surface] ? surface : 'tarmac', color = SURF[s];
  const pick = (i) => MIX[Math.floor(Math.max(0, i * DS - 40) / 60) % MIX.length];
  return { id: 'lab-' + c.id, lab: c.id, name: c.name, routeData: c.route(), surface: c.mix ? 'tarmac' : s, off: c.open ? s : 'grass', surfaceName: s, width: c.width, bumps: 0, fine: true, mix: c.mix ? pick : null, mixColor: (n) => SURF[n], land: flat,
    colors: { sky: 0x6fb7c4, sky2: 0xe8eedd, sun: 0xffffff, ink: 0x23204a, road: color, rut: color, edge: 0xf4f0e4, lands: c.open ? [color, color, color, color] : [0xa9c08a, 0x9db57e, 0xa9c08a, 0x9db57e], dust: 0xe8dcc0 }, light: [0.5, 0.75, -0.3], tint: 0xffffff, fog: [200, 1500], scenery: 'lab', ground: 'lab' };
}
