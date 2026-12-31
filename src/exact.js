// Maths that gives the same answer, to the last bit, in every browser and on the server.
// Browsers may round Math.sin, atan2, pow and hypot differently. In a slide those tiny differences grow, and a recorded run
// would end somewhere else when the server drives it again. Only + - * / and square roots are exact everywhere, so the rest is
// built from them, with the well-known fdlibm approximations. Files that decide how a run turns out import this as Math;
// a function that is missing here is missing on purpose, and `**` must not be used in them (test/replay.test.js checks both).
const M = globalThis.Math, { abs, floor, round, sqrt } = M, PI = M.PI;
const P1 = 1.57079632673412561417, P2 = 6.07710050630396597660e-11, P3 = 2.02226624871116645580e-21;
const ks = (x, z) => x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)))));
const kc = (z) => 1 - 0.5 * z + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))));
function wave(x, turn) { const k = floor(x * 0.6366197723675814 + 0.5), r = x - k * P1 - k * P2 - k * P3, z = r * r, q = (((k + turn) % 4) + 4) % 4; return q === 0 ? ks(r, z) : q === 1 ? kc(z) : q === 2 ? -ks(r, z) : -kc(z); }
const sin = (x) => wave(x, 0), cos = (x) => wave(x, 1);
const HI = [4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.57079632679489655800], LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
function atan(v) {
  let x = abs(v), id = -1; if (x !== x) return v;
  if (x >= 0.4375) { if (x < 1.1875) { if (x < 0.6875) { id = 0; x = (2 * x - 1) / (2 + x); } else { id = 1; x = (x - 1) / (x + 1); } } else if (x < 2.4375) { id = 2; x = (x - 1.5) / (1 + 1.5 * x); } else { id = 3; x = -1 / x; } }
  const z = x * x, s = z * (3.33333333333329318027e-1 + z * (-1.99999999998764832476e-1 + z * (1.42857142725034663711e-1 + z * (-1.11111104054623557880e-1 + z * (9.09088713343650656196e-2 + z * (-7.69187620504482999495e-2 + z * (6.66107313738753120669e-2 + z * (-5.83357013379057348645e-2 + z * (4.97687799461593236017e-2 + z * (-3.65315727442169155270e-2 + z * 1.62858201153657823623e-2))))))))));
  const a = id < 0 ? x - x * s : HI[id] - (x * s - LO[id] - x); return v < 0 ? -a : a;
}
function atan2(y, x) { if (x === 0) return y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0; const a = atan(abs(y / x)), b = x > 0 ? a : PI - (a - 1.2246467991473532e-16); return y < 0 ? -b : b; }
function hypot(x, y, z = 0) { return sqrt(x * x + y * y + z * z); }
function log(v) {
  let k = 0, x = v; while (x < 0.7071067811865476) { x *= 2; k--; } while (x >= 1.4142135623730951) { x /= 2; k++; }
  const f = x - 1, s = f / (2 + f), z = s * s, R = z * (6.666666666666735130e-1 + z * (3.999999999940941908e-1 + z * (2.857142874366239149e-1 + z * (2.222219843214978396e-1 + z * (1.818357216161805012e-1 + z * (1.531383769920937332e-1 + z * 1.479819860511658591e-1)))))), h = 0.5 * f * f;
  return k * 6.93147180369123816490e-1 - (h - (s * (h + R) + k * 1.90821492927058770002e-10) - f);
}
function exp(x) {
  const k = floor(x * 1.4426950408889634 + 0.5), hi = x - k * 6.93147180369123816490e-1, lo = k * 1.90821492927058770002e-10, r = hi - lo, t = r * r;
  const c = r - t * (1.66666666666666019037e-1 + t * (-2.77777777770155933842e-3 + t * (6.61375632143793436117e-5 + t * (-1.65339022054652515390e-6 + t * 4.13813679705723846039e-8))));
  let y = 1 - (lo - (r * c) / (2 - c) - hi); for (let i = 0; i < k; i++) y *= 2; for (let i = 0; i > k; i--) y /= 2; return y;
}
// For x of zero or more, which is all the game needs, and any x with a small whole power.
function pow(x, p) { if (p >= 0 && p <= 8 && floor(p) === p) { let r = 1; for (let i = 0; i < p; i++) r *= x; return r; } return x === 0 ? 0 : exp(p * log(x)); }
export const Exact = Object.freeze({ PI, abs, floor, round, sqrt, ceil: M.ceil, min: M.min, max: M.max, sign: M.sign, imul: M.imul, sin, cos, atan, atan2, hypot, pow, exp });
