import * as THREE from 'three';
const MAX = 260, SK = 900;
export class Fx {
  constructor(scene, colour, inkColour) {
    this.i = 0; this.life = new Float32Array(MAX); this.vel = new Float32Array(MAX * 3); this.max = new Float32Array(MAX).fill(1);
    const g = (this.g = new THREE.BufferGeometry()); this.pos = new Float32Array(MAX * 3).fill(-999); this.size = new Float32Array(MAX); this.tone = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('tone', new THREE.BufferAttribute(this.tone, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(colour) }, k: { value: new THREE.Color(colour).lerp(new THREE.Color(inkColour), 0.3) }, h: { value: 700 } },
      vertexShader: 'attribute float size, tone; varying float t; uniform float h; void main(){ t = tone; vec4 m = modelViewMatrix*vec4(position,1.); gl_PointSize = size*h/-m.z; gl_Position = projectionMatrix*m; }',
      fragmentShader: 'varying float t; uniform vec3 c,k; void main(){ vec2 p = gl_PointCoord-.5; if(length(p)>.5) discard; float s = step(.34, length(p-vec2(-.1,-.12))); gl_FragColor = vec4(mix(c,k,s), t); \n#include <colorspace_fragment>\n}' });
    const m = (this.points = new THREE.Points(g, this.mat)); m.frustumCulled = false; scene.add(m);
    const s = (this.sg = new THREE.BufferGeometry()); this.sp = new Float32Array(SK * 18); s.setAttribute('position', new THREE.BufferAttribute(this.sp, 3)); this.si = 0; this.last = [null, null, null, null];
    const q = new THREE.Mesh(s, new THREE.MeshBasicMaterial({ color: inkColour, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); q.frustumCulled = false; scene.add(q);
  }
  puff(x, y, z, vx, vy, vz, size, life) { const i = (this.i = (this.i + 1) % MAX); this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.life[i] = this.max[i] = life; this.size[i] = size; }
  update(car, dt, surf) {
    car.wheels.forEach((w, i) => {
      const s = surf[w.surface], amt = w.grounded ? Math.min(1, w.slide / 9) * s.dust + (car.speed > 8 ? 0.12 * s.dust : 0) : 0;
      if (Math.random() < amt * dt * 60 * 0.55) this.puff(w.x + (Math.random() - 0.5) * 0.4, w.h + 0.15, w.z + (Math.random() - 0.5) * 0.4, car.vx * 0.22 + (Math.random() - 0.5) * 1.6, 0.7 + Math.random() * 1.3, car.vz * 0.22 + (Math.random() - 0.5) * 1.6, 0.25 + Math.random() * 0.3 + amt * 0.3, 0.45 + Math.random() * 0.5);
      this.skid(i, w, car);
    });
    for (let i = 0; i < MAX; i++) { if (this.life[i] <= 0) { this.tone[i] = 0; continue; } this.life[i] -= dt; for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt; this.vel[i * 3 + 1] *= 1 - 1.5 * dt; this.size[i] += dt * 1.5; this.tone[i] = Math.max(0, Math.min(0.7, (this.life[i] / this.max[i]) * 1.6)); }
    for (const k of ['position', 'size', 'tone']) this.g.attributes[k].needsUpdate = true;
  }
  // Dark marks where a tyre slides.
  skid(i, w, car) {
    const on = w.grounded && w.slide > (w.surface === 'tarmac' || w.surface === 'wet' || w.surface === 'track' ? 3.2 : 1.6), sx = Math.cos(car.yaw) * 0.1, sz = -Math.sin(car.yaw) * 0.1, L = this.last[i], y = w.h + 0.03;
    if (!on) this.last[i] = null;
    else if (!L) this.last[i] = [w.x, y, w.z, sx, sz];
    else if (Math.hypot(w.x - L[0], w.z - L[2]) > 0.45) {
      const a = [L[0] + L[3], L[1], L[2] + L[4]], b = [L[0] - L[3], L[1], L[2] - L[4]], c = [w.x - sx, y, w.z - sz], d = [w.x + sx, y, w.z + sz];
      this.sp.set([...a, ...b, ...c, ...a, ...c, ...d], this.si * 18); this.si = (this.si + 1) % SK; this.last[i] = [w.x, y, w.z, sx, sz]; this.sg.attributes.position.needsUpdate = true;
    }
  }
  // Dust thrown out from under the wheels when the car comes down.
  land(car, v, surf) { for (const w of car.wheels) { const d = surf[w.surface].dust; for (let i = 0; i < Math.round(7 * v * Math.min(1, d + 0.12)); i++) { const a = Math.random() * 6.283, q = 1.2 + Math.random() * 2.2; this.puff(w.x, w.h + 0.12, w.z, car.vx * 0.3 + Math.cos(a) * q, 0.5 + Math.random() * 1.1, car.vz * 0.3 + Math.sin(a) * q, 0.3 + Math.random() * 0.35, 0.4 + Math.random() * 0.4); } } }
  clear() { this.life.fill(0); this.sp.fill(0); this.sg.attributes.position.needsUpdate = true; this.last = [null, null, null, null]; }
}
