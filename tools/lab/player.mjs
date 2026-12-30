// A stand-in for a person with a phone: steers by tilting, has one thumb for the pedals, sees late and is not perfectly steady.
// node tools/lab/player.mjs [stage ...]   The function below is self-contained, so it can also be handed to the game on a real phone.
export function makePlayer(hw, { late = 9, shaky = 1.2, care = 0.8, slide = false, seed = 1, far = 0.9, brave = 1.15, long = 24, gate = 45 } = {}) {
  let k = 0, deg = 0, wob = 0, wobTo = 0, on = null, hop = 0, pull = 0, rest = 0, dir = 0, rnd = seed * 7919 % 2147483647; const plan = [], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dice = () => (rnd = (rnd * 48271) % 2147483647) / 2147483647;
  const wheelFor = (l) => { if (l < 0.15) return clamp((l - 0.15) / 0.9, -0.5, 0); const y = clamp((l - 0.15) / 0.93, 0, 0.999); return (1 - Math.sqrt(1 - y * y)) / Math.max(y, 1e-6); };
  // What the eyes and head decide right now.
  const decide = (r) => {
    const c = r.car, T = r.track, q = T.nearest(c.x, c.z, T.hint), v = Math.max(3, c.speed), bend = (d) => T.k[Math.min(T.n - 1, Math.round((q.s + d) / 2))], S = c.slide, held = S && S.mode === 1;
    const L = 3.5 + v * ((held ? far : 0.42) + late * 0.012), p = T.pose(q.s + L), want = Math.atan2(p.x - c.x, p.z - c.z), A = v > 4 ? Math.atan2(c.vl, c.vf) : 0, flow = c.how && c.how.flow;
    let lim = 60; for (let d = 0; d < 200; d += 4) { const i = Math.min(T.n - 1, Math.round((q.s + d) / 2)), sur = T.mix ? T.mix[i] : T.patch[i] ? T.stage.patch.surface : T.stage.surface, mu = (c.gripOn ? c.gripOn(sur) : r.P.SURFACES[sur].mu * r.P.GRIP * Math.min(...c.spec.grip)) * 0.92 * care; lim = Math.min(lim, Math.sqrt((mu * 9.81) / Math.max(Math.abs(T.k[i]), 1e-4) + 1.1 * mu * 9.81 * Math.max(0, d - v * late / 60))); }
    const room = lim - v; rest -= 1 / 60;
    if (slide && (S || !flow) && !held && rest <= 0 && Math.abs(A) < 0.15 && v > 11) { const b = bend(6 + v * 0.35); if (Math.abs(b) > 1 / gate && Math.abs(bend(long + v * 0.35)) > 1 / 70 && b * bend(long + v * 0.35) > 0 && room > -3) { pull = 0.22; dir = -Math.sign(b); rest = 2.5; } }
    if (pull > 0) { pull -= 1 / 60; return { steer: dir * 0.75, pedal: 'hand', amount: 1 }; }
    if (held) { const e = turn(want - c.yaw - A), need = ((-2 * Math.sin(e)) / L) * v * v / (S.mu * 9.81) * S.side; if (Math.abs(bend(8)) < 0.01 && Math.abs(need) < 0.5) return { steer: 0, pedal: null }; if (need > brave && v > 9) return { steer: S.side, pedal: 'brake', amount: 0.8 }; return { steer: (need < -0.3 ? -0.6 : wheelFor(need)) * S.side, pedal: 'gas', amount: room > 0 ? 0.95 : 0.45 }; }
    const e = turn(want - c.yaw - A * (flow ? 0.6 : 0.25)), steer = clamp(-(e * 2.5 - c.yawRate * 0.14), -1, 1), wide = Math.abs(A) > 0.2 && !flow && !slide;
    return { steer, pedal: room > 0 ? 'gas' : room < -1.2 ? 'brake' : null, amount: room > 0 ? clamp(room * 0.4, 0.25, wide ? 0.4 : 1) : clamp(-room * 0.22, 0.3, 1) };
  };
  return (r) => {
    k++; plan.push(decide(r)); const u = plan[Math.max(0, plan.length - 1 - late)]; if (plan.length > 60) plan.shift();
    if (k % 25 === 0) wobTo = (dice() * 2 - 1) * shaky; wob += (wobTo - wob) * 0.06; const a = Math.abs(u.steer), to = a < 0.01 ? 0 : Math.sign(u.steer) * (2 + 28 * a ** (1 / 1.2)); deg += clamp(to - deg, -2.6, 2.6); hw.tilt(deg + wob); // hands turn the phone at up to about 150 degrees a second
    if (u.pedal !== on) { if (on) { hw.lift(); hop = 4; } on = u.pedal; } if (hop > 0) { hop--; return; } // the thumb needs a moment between pedals
    if (on) hw.put(on, on === 'hand' ? 0.5 : 0.08 + 0.76 * (r.car.slide ? 0.55 : 1) * clamp((u.amount - 0.06) / 0.94, 0, 1) ** 0.8 + 0.01);
  };
}
export const SKILL = { expert: { late: 6, shaky: 0.6 }, average: { late: 12, shaky: 1.8 }, beginner: { late: 18, shaky: 3.5 } };
export async function finish(stage, preset, car, o) {
  const { thumbs } = await import('./thumbs.mjs'), { drive } = await import('./record.mjs'), h = await thumbs(), play = makePlayer(h, o); let off = 0, outs = 0, was = false, resets = 0, hits = 0, sl = 0, n = 0;
  const { run } = drive(stage, { preset, car, tune: 0, each: (r) => { if (!r.seen) { r.seen = 1; const f = r.on.recover, g = r.on.hit; r.on = { ...r.on, recover: (p) => { resets++; f(p); }, hit: (v, w) => { if (v > 2.5) hits++; g(v, w); } }; } if (r.tick > 60 * 420) r.state = 'done'; h.input.drift = !!r.car.slide; n++; const out = r.d > r.track.w; if (out) off++; if (out && !was) outs++; was = out; if (Math.abs(r.car.driftAngle) > 0.2 && r.car.speed > 6) sl++; play(r); return h.input.read(1 / 60); } });
  return { t: run.t, off: off / 60, outs, resets, hits, sliding: sl / n, points: run.drift.total, done: run.s >= run.track.finish };
}
if (typeof process !== 'undefined' && process.argv[1].endsWith('player.mjs')) { const slide = process.argv[2] === 'slide', roads = process.argv.slice(3);
  for (const st of roads) for (const p of ['fusion', 'flow', 'drift', 'arcade', 'rally', 'pro', 'legacy']) { const out = []; for (const [name, q] of Object.entries(SKILL)) { let s = name.padEnd(8); for (const care of slide ? [0.7] : [0.55, 0.75, 0.95]) { let ok = 0, t = 0, off = 0, rs = 0, N = 0, sl = 0; for (const car of p === 'legacy' ? [0, 4, 3] : [0, 4, 7]) for (const seed of [1, 2]) { const r = await finish(st, p, car, { ...q, care, seed, slide }); N++; if (r.done && r.off < 0.5 && !r.resets && !r.hits) ok++; t += r.t; off += r.off; rs += r.resets; sl += r.sliding; } s += ` ${care}:${ok}/${N} ${Math.round(t / N)}s off${(off / N).toFixed(0)} r${rs} s${Math.round(100 * sl / N)}%`; } out.push(s); } console.log(st.padEnd(9), p.padEnd(7), out.join(' | ')); } }
