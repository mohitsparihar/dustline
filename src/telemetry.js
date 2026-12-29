// Live numbers for the developer view. Everything is worked out from the car's state, so watching never changes the physics.
const D = 180 / Math.PI, G = 9.81;
export function read(c, prev, dt) {
  const R = c.spec.radius, wheels = c.wheels.map((w) => {
    const d = w.front ? c.steer : 0, cd = Math.cos(d), sd = Math.sin(d), pf = c.vf - c.yawRate * w.rl, pl = c.vl + c.yawRate * w.rf, lf = pf * cd + pl * sd, ll = -pf * sd + pl * cd, moving = Math.hypot(lf, ll) > 0.5;
    return { load: w.load, angle: moving ? Math.atan2(ll, Math.abs(lf)) * D : 0, slip: moving ? (w.w * R - lf) / Math.max(Math.abs(lf), Math.abs(w.w * R), 2.6) : 0, travel: (w.comp - c.sag) * 100, grounded: w.grounded, surface: w.surface };
  });
  const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), ax = prev ? (c.vx - prev.vx) / dt : 0, az = prev ? (c.vz - prev.vz) / dt : 0;
  return { wheels, rpm: c.rpm, gear: c.gear + 1, steer: c.steer * D, throttle: c.throttle, yawRate: c.yawRate * D, slide: c.speed > 3 ? Math.atan2(c.vl, c.vf) * D : 0, gLong: (ax * sy + az * cy) / G, gSide: (ax * cy - az * sy) / G, kmh: c.speed * 3.6, pitch: Math.atan(c.pitch) * D, roll: Math.atan(c.roll) * D };
}
// Frame times over the last two seconds or so.
export class Pace {
  constructor(n = 180) { this.n = n; this.a = []; this.still = 0; this.moves = []; }
  add(ms, moved) { this.a.push(ms); this.moves.push(moved ? 1 : 0); if (this.a.length > this.n) { this.a.shift(); this.moves.shift(); } }
  get stats() { const s = [...this.a].sort((x, y) => x - y), n = s.length || 1; const avg = s.reduce((x, y) => x + y, 0) / n; return { fps: avg ? 1000 / avg : 0, avg, worst: s[Math.floor(n * 0.99)] || 0, max: s[n - 1] || 0, slow: s.filter((x) => x > 33.4).length / n, frames: this.a.length, still: this.moves.length ? 1 - this.moves.reduce((x, y) => x + y, 0) / this.moves.length : 0 }; }
}
// Signs on screen: right is positive.
export const f = (v, n = 0) => { const s = (Number.isFinite(v) ? v : 0).toFixed(n); return (Number(s) === 0 ? s.replace('-', '') : s).replace('-', '−'); };
export function draw(el, t, p, name) {
  if (!el.firstChild) el.innerHTML = '<div class="tw"></div><pre></pre>';
  const max = Math.max(1, ...t.wheels.map((w) => w.load));
  el.firstChild.innerHTML = t.wheels.map((w, i) => `<div class="${w.grounded ? '' : 'up'}"><b style="--v:${Math.round((w.load / max) * 100)}%"></b><span>${['FL', 'FR', 'RL', 'RR'][i]} ${f(w.load)} N</span><span>angle ${f(-w.angle)}°</span><span>slip ${f(w.slip * 100)}%</span><span>travel ${f(w.travel)} cm</span></div>`).join('');
  el.lastChild.textContent = `${name}\n${f(t.kmh)} km/h  gear ${t.gear}  ${f(t.rpm)} rpm\nsteer ${f(-t.steer)}°  gas ${f(t.throttle * 100)}%\nslide ${f(t.slide)}°  turn ${f(-t.yawRate)}°/s\nforward ${f(t.gLong, 2)} g  side ${f(-t.gSide, 2)} g\npitch ${f(t.pitch)}°  roll ${f(-t.roll)}°\n${f(p.fps)} fps  ${f(p.avg, 1)} ms  worst ${f(p.worst, 1)} ms\nframes with no movement ${f(p.still * 100)}%`;
}
