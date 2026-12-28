// Where to draw the car. Body and wheels share one chassis that takes the car's real tilt; each wheel then moves only
// within its suspension travel, so it always stays under its arch, whatever the ground does.
export const DROOP = 0.11, BUMP = 0.09, LEAN = 0.09;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// Height of a wheel's centre as drawn, for a chassis at height y, with the wheel moved t along the car's own up direction.
export const wheelHeight = (p, w, R, t) => p.y + ((w.rl * Math.sin(p.roll) + (R + t) * Math.cos(p.roll)) * Math.cos(p.pitch) + w.rf * Math.sin(p.pitch));
export function carPose(c) {
  const S = c.spec, R = S.radius, W = c.wheels, on = W.filter((w) => w.grounded).length;
  const p = { y: c.y - S.cg, pitch: Math.atan(c.pitch), roll: Math.atan(c.roll) }, up = Math.cos(p.roll) * Math.cos(p.pitch);
  // Slope of the ground under the wheels; what is left over is lean from cornering and braking.
  const slopeP = (W[0].h + W[1].h - W[2].h - W[3].h) / (2 * S.wheelbase), slopeR = (W[0].h + W[2].h - W[1].h - W[3].h) / (2 * S.track), extra = on === 4 ? 0.65 : 0;
  p.leanP = clamp((c.pitch - slopeP) * extra, -LEAN, LEAN); p.leanR = clamp((c.roll - slopeR) * extra, -LEAN, LEAN);
  // How far each wheel must move to touch the ground. If one would need more than its suspension allows, lift the whole car.
  const need = W.map((w) => (w.h + R - wheelHeight(p, w, R, 0)) / up), lift = Math.max(0, Math.max(...need) - BUMP);
  p.y += lift * up; p.travel = W.map((w, i) => (w.grounded ? clamp(need[i] - lift, -DROOP, BUMP) : -DROOP));
  return p;
}
