// Smoke, dust, spray, sparks, gravel and kicked-up leaves for the richer look. Brought over from the Godot version. Drawing only.
import * as THREE from 'three';
import { Fx } from './fx.js';
import { fx, plainMat, look } from './rich.js';
const PUFF = 150, BITS = 140, rnd = (a, b) => a + Math.random() * (b - a), QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], HARD = { tarmac: 1, track: 1 };
const quads = (n, parts) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(QUAD, 3)); for (const [k, size] of Object.entries(parts)) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = n; return g; };
export class FxRich extends Fx {
  // leaves: { colours, much }: what lies beside the road.
  constructor(scene, colour, inkColour, { leaves = [], much = 0, wet = false } = {}) {
    super(scene, colour, inkColour); this.points.visible = false; Object.assign(this, { dust: new THREE.Color(colour), leaves: leaves.map((c) => new THREE.Color(c)), much: leaves.length ? much : 0, wet, amount: look.grass < 0.8 ? 0.55 : 0.75 });
    const s = (this.sq = quads(PUFF, { at: 4, tint: 4, seed: 2 })), b = (this.bq = quads(BITS, { at: 4, dir: 4, tint: 3 })); this.pl = Array.from({ length: PUFF }, () => ({ t: 0 })); this.bl = Array.from({ length: BITS }, () => ({ t: 0 })); this.pi = this.bi = 0; this.busy = false;
    const sm = plainMat({}, 'attribute vec4 at, tint; attribute vec2 seed; varying vec2 u; varying vec4 c; varying float sd, z; void main(){ float a = seed.x*6.28+seed.y; vec4 e = viewMatrix*vec4(at.xyz,1.); z = -e.z; u = position.xy; c = tint; sd = seed.x; gl_Position = tint.a<=0. ? vec4(2.,2.,2.,1.) : projectionMatrix*vec4(e.xyz+vec3(mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*at.w*.5,0.),1.); }',
      // A darker rim keeps sand and snow readable on ground of the same colour.
      'varying vec2 u; varying vec4 c; varying float sd, z; void main(){ float n = texture2D(uNoise,(u*.5+.5)*.35+sd*7.3).r, a = (1.-smoothstep(.45,.95,length(u)+(n-.5)*.7))*c.a*smoothstep(1.,4.,z); if (a<.01) discard; vec3 o = mix(c.rgb*mix(vec3(.74),uInk*2.2+.4,.35),c.rgb*1.06,smoothstep(.35,.6,n+u.y*.25))*mix(vec3(1.),uTint,.45); if (uNight>.5) o *= .45; gl_FragColor = vec4(grade(o),a); }', { transparent: true, depthWrite: false });
    const bm = plainMat({}, 'attribute vec4 at, dir; attribute vec3 tint; varying vec2 u; varying vec3 c; varying float k; void main(){ u = position.xy; c = tint; k = dir.w; vec4 e = viewMatrix*vec4(at.xyz,1.); vec2 q = position.xy; if (dir.w==1.) { vec2 d = (viewMatrix*vec4(dir.xyz,0.)).xy; float l = max(length(d),.001); d /= l; q = d*q.x*(.08+l*.013)+vec2(-d.y,d.x)*q.y*.018; } else { float a = dir.x; q = mat2(cos(a),sin(a),-sin(a),cos(a))*(q*vec2(1.,dir.w==0. ? .35+.65*abs(sin(dir.y)) : 1.))*at.w; } gl_Position = at.w<=0. ? vec4(2.,2.,2.,1.) : projectionMatrix*vec4(e.xyz+vec3(q,0.),1.); }',
      'varying vec2 u; varying vec3 c; varying float k; void main(){ if (k==0.&&abs(u.y)>1.-u.x*u.x) discard; gl_FragColor = vec4(grade(k==1. ? c*2. : c*mix(vec3(1.),uTint,.8)),1.); }', { side: THREE.DoubleSide });
    for (const [g, m] of [[b, bm], [s, sm]]) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; scene.add(o); }
  }
  emit(x, y, z, vx, vy, vz, size, t, c, a, grow) { const p = this.pl[(this.pi = (this.pi + 1) % PUFF)]; Object.assign(p, { x, y, z, vx, vy, vz, size, t, span: t, a, grow, seed: Math.random(), r: c.r, g: c.g, b: c.b }); }
  // kind: 0 leaf, 1 spark, 2 chip of gravel.
  bit(x, y, z, vx, vy, vz, c, kind, t, floor) { const p = this.bl[(this.bi = (this.bi + 1) % BITS)]; Object.assign(p, { x, y, z, vx, vy, vz, kind, t, floor, r: c.r, g: c.g, b: c.b, spin: Math.random() * 6 }); this.busy = true; }
  // v: how hard, in metres a second.
  sparks(c, v) {
    const n = v < 1 ? 1 : Math.min(24, Math.floor(4 + v * 2.5)), x = c.hit_x ?? c.x, z = c.hit_z ?? c.z, y = c.y - 0.1;
    for (let i = 0; i < n; i++) { const k = rnd(0.3, 0.9); this.bit(x, y, z, c.vx * k + rnd(-4, 4), rnd(1, 5), c.vz * k + rnd(-4, 4), { r: 1, g: rnd(0.25, 0.7), b: 0.05 }, 1, rnd(0.2, 0.5), c.y - 0.6); }
    for (let i = 0; i < 3 && v >= 1; i++) this.emit(x, y, z, c.vx * 0.3, 1, c.vz * 0.3, 0.6, 0.7, { r: 0.6, g: 0.6, b: 0.64 }, 0.4, 2);
  }
  update(car, dt, surf) {
    if (dt <= 0) return; const rate = dt * 60 * this.amount, sx = Math.cos(car.yaw) * 0.11, sz = -Math.sin(car.yaw) * 0.11, D = this.dust, vx = car.vx, vz = car.vz;
    car.wheels.forEach((w, i) => {
      const d = surf[w.surface].dust, hard = HARD[w.surface]; this.skid(i, w, car); if (!w.grounded) return; const slide = Math.min(1, w.slide / 9), jx = Math.random() - 0.5, jz = Math.random() - 0.5;
      if (hard) { const sl = Math.max(w.slide, (car.sliding || 0) * 7); if (sl > 3 && Math.random() < Math.min(1, sl / 9) * rate * (w.front ? 0.3 : 0.9)) this.emit(w.x, w.h + 0.3, w.z, vx * 0.15 + jx * 1.5, 0.6, vz * 0.15 + jz * 1.5, 1.15, rnd(1.3, 2.1), { r: 0.85, g: 0.85, b: 0.89 }, 0.72, 3); }
      else if (w.surface === 'wet' || (this.wet && d < 0.5)) { if (car.speed > 10 && !w.front && Math.random() < rate * 0.35) this.emit(w.x, w.h + 0.25, w.z, vx * 0.55 + jx, 1, vz * 0.55 + jz, 0.7, 0.7, { r: 0.64, g: 0.75, b: 0.89 }, 0.42, 2.6); }
      else {
        const amt = slide * d + (car.speed > 8 ? 0.12 * d : 0), k = w.surface === 'snow' || w.surface === 'ice' ? 1.15 : w.surface === 'sand' || w.surface === 'dune' ? 0.72 : 1;
        if (Math.random() < amt * rate * 0.5) this.emit(w.x + jx * 0.4, w.h + 0.3, w.z + jz * 0.4, vx * 0.25 + jx * 2, 0.8 + Math.random(), vz * 0.25 + jz * 2, 1.1 + amt * 0.85, rnd(1.1, 1.9), { r: D.r * k, g: D.g * k, b: D.b * k }, 0.7, 2.7);
        if (slide > 0.3 && !w.front && Math.random() < slide * rate * 0.25) this.bit(w.x, w.h + 0.1, w.z, vx * 0.4 + jx * 4, rnd(2, 4.5), vz * 0.4 + jz * 4, { r: D.r * 0.4, g: D.g * 0.4, b: D.b * 0.4 }, 2, 0.7, w.h);
      }
    });
    if (car.scrape > 6 && Math.random() < 0.6 * Math.min(1, dt * 60)) this.sparks(car, 0.5);
    if (this.much && car.speed > 9 && Math.random() < this.much * rate * 0.22 * Math.min(1.5, car.speed / 20)) { const w = car.wheels[Math.random() < 0.5 ? 2 : 3], s = w.rl > 0 ? 8 : -8, o = rnd(0.5, 3), k = rnd(0.35, 0.6), c = this.leaves[Math.floor(Math.random() * this.leaves.length)]; this.bit(w.x + sx * s * o, w.h + 0.1, w.z + sz * s * o, vx * k - sx * s * 1.5 + rnd(-1, 1), rnd(1.5, 3.5), vz * k - sz * s * 1.5 + rnd(-1, 1), c, 0, rnd(1, 1.8), w.h); }
    this.move(dt);
  }
  move(dt) {
    const A = this.sq.attributes, slow = 1 - Math.min(1, 2.2 * dt); this.pl.forEach((p, i) => {
      if (p.t > 0) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= slow; p.vz *= slow; p.vy = p.vy * slow + 0.5 * dt; p.size += dt * p.grow; }
      if (!(p.t > 0)) { A.tint.array[i * 4 + 3] = 0; return; } const u = 1 - p.t / p.span; A.at.array.set([p.x, p.y, p.z, p.size], i * 4); A.tint.array.set([p.r, p.g, p.b, p.a * Math.min(1, u * 8) * (1 - u * u)], i * 4); A.seed.array.set([p.seed, u * 1.5], i * 2); });
    for (const k of ['at', 'tint', 'seed']) A[k].needsUpdate = true;
    if (!this.busy) return; this.busy = false; const B = this.bq.attributes; this.bl.forEach((p, i) => {
      if (p.t > 0) { this.busy = true; p.t -= dt; if (p.kind === 0) { const q = 1 - Math.min(1, 1.8 * dt); p.vx = p.vx * q + Math.sin(p.t * 7 + i) * 4 * dt; p.vy = p.vy * q - 2.5 * dt; p.vz *= q; } else p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.kind && p.y < p.floor) { p.y = p.floor; p.vy *= -0.18; p.vx *= 0.6; p.vz *= 0.6; } }
      if (!(p.t > 0)) { B.at.array[i * 4 + 3] = 0; return; } B.at.array.set([p.x, p.y, p.z, p.kind === 0 ? 0.08 * Math.min(1, p.t * 4) : 0.035], i * 4); B.dir.array.set(p.kind === 1 ? [p.vx, p.vy, p.vz, 1] : [p.spin + p.t * 5, p.t * 8 + i, 0, p.kind], i * 4); B.tint.array.set([p.r, p.g, p.b], i * 3); });
    for (const k of ['at', 'dir', 'tint']) B[k].needsUpdate = true;
  }
  land(car, v, surf) { for (const w of car.wheels) { const d = surf[w.surface].dust; for (let i = 0; i < Math.round(4 * v * Math.min(1, d + 0.2)); i++) { const a = Math.random() * 6.283, q = rnd(1.5, 4); this.emit(w.x, w.h + 0.2, w.z, car.vx * 0.3 + Math.cos(a) * q, 0.6, car.vz * 0.3 + Math.sin(a) * q, 0.7, 0.9, this.dust, 0.5, 2.4); } } }
  clear() { super.clear(); for (const p of [...this.pl, ...this.bl]) p.t = 0; this.busy = true; this.move(0); }
}
