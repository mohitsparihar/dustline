// Steering wheel, phone tilt, pedals and keyboard, all shaped by the player's settings.
import { watchTilt } from './web.js';
import { Keys } from './keys.js';
import { Easy, wayOf, bendAhead } from './easy.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export class Input {
  constructor(save) {
    this.save = save; this.keys = {}; this.want = { gas: 0, brake: 0, hand: 0 }; this.ped = { gas: 0, brake: 0, hand: 0 }; this.steerKey = 0; this.ids = new Map(); this.raw = null; this.flt = 0; this.ang = 0; this.steer = 0;
    this.hands = new Keys(); this.easy = new Easy(); this.road = null; this.at = null; this.x = 0; this.typing = false; // typing: the last thing used was the keyboard
    addEventListener('keydown', (e) => { this.keys[e.code] = 1; if (/Arrow|Key[WASD]|Space/.test(e.code)) this.typing = true; }); addEventListener('keyup', (e) => { this.keys[e.code] = 0; }); addEventListener('blur', () => this.release());
    watchTilt((v) => { this.web = v; });
    const pad = document.getElementById('steer'); this.art = document.getElementById('wheelart'); this.pad = pad;
    const at = (e) => { const r = document.getElementById('wheel').getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; return Math.hypot(x, y) < 16 ? null : Math.atan2(x, -y); };
    // Buttons: whichever half of the pad the thumb is on. Thumb: how far it has moved from where it landed.
    const across = (e) => { const r = pad.getBoundingClientRect(); this.x = this.way === 'arrows' ? (e.clientX < r.left + r.width / 2 ? -1 : 1) : clamp((e.clientX - this.st.x0) / 62, -1, 1); if (this.way === 'thumb' && Math.abs(e.clientX - this.st.x0) > 62) this.st.x0 = e.clientX - this.x * 62; };
    pad.addEventListener('pointerdown', (e) => { this.typing = false; e.preventDefault(); if (this.simple) { this.st = { id: e.pointerId, x0: e.clientX }; across(e); try { pad.setPointerCapture(e.pointerId); } catch {} pad.classList.add('on'); return; } if (this.st) return; this.st = { id: e.pointerId, a: at(e) }; this.ang = this.steer * this.lock(); try { pad.setPointerCapture(e.pointerId); } catch {} pad.classList.add('on'); });
    pad.addEventListener('pointermove', (e) => { if (!this.st || e.pointerId !== this.st.id) return; if (this.simple) return across(e); const a = at(e); if (a === null) return; if (this.st.a !== null) { let d = a - this.st.a; d = Math.atan2(Math.sin(d), Math.cos(d)); this.ang = clamp(this.ang + (d * 180) / Math.PI, -this.lock(), this.lock()); } this.st.a = a; });
    const up = (e) => { if (this.st && e.pointerId === this.st.id) { this.st = null; this.x = 0; pad.classList.remove('on'); } }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    // Pedals share one zone so a thumb can slide between them.
    const zone = document.getElementById('pedals'), btns = [...zone.querySelectorAll('[data-p]')];
    this.btns = btns;
    // Each finger holds a pedal and how far it is pressed: low on the pedal is light, near the top is flat out.
    // In Drift the moves are quick jabs, so the pedal is flat out from the middle up and only its lower part is for light gas.
    const press = (b, y) => { if (b.dataset.p === 'hand' || !this.save.analog) return 1; const r = b.getBoundingClientRect(), u = clamp((r.bottom - r.height * 0.08 - y) / (r.height * 0.76 * (this.drift ? 0.55 : 1)), 0, 1); return 0.06 + 0.94 * u ** 1.25; };
    const apply = () => { for (const b of btns) { let v = 0; for (const f of this.ids.values()) if (f.b === b) v = Math.max(v, f.v); this.want[b.dataset.p] = v; b.classList.toggle('on', v > 0); } };
    const hit = (e) => btns.find((b) => { const r = b.getBoundingClientRect(); return e.clientX > r.left - 8 && e.clientX < r.right + 8 && e.clientY > r.top - 8 && e.clientY < r.bottom + 8; });
    zone.addEventListener('pointerdown', (e) => { this.typing = false; e.preventDefault(); const b = hit(e); if (!b) return; try { zone.setPointerCapture(e.pointerId); } catch {} this.ids.set(e.pointerId, { b, v: press(b, e.clientY) }); apply(); });
    zone.addEventListener('pointermove', (e) => { if (!this.ids.has(e.pointerId)) return; const b = hit(e) || this.ids.get(e.pointerId).b; this.ids.set(e.pointerId, { b, v: press(b, e.clientY) }); apply(); });
    for (const n of ['pointerup', 'pointercancel']) zone.addEventListener(n, (e) => { this.ids.delete(e.pointerId); apply(); });
    this.release = () => { this.keys = {}; this.ids.clear(); apply(); this.st = null; this.x = 0; pad.classList.remove('on'); };
  }
  get way() { return wayOf(this.save); }
  get simple() { return this.way === 'thumb' || this.way === 'arrows'; }
  // The game hands over the road when any of the easy ways needs it.
  get wantsRoad() { return this.typing || this.simple || !!this.save.autoGas; }
  lock() { return 185 - this.save.wheelSens * 13; } // degrees of wheel for full steering: 172 (calm) to 55 (quick)
  range() { return 50 - this.save.tiltSens * 4; } // degrees of tilt for full steering: 46 (calm) to 10 (quick)
  sense() { const n = window.DustlineTilt; if (n) { const v = n.angle(); return v > -900 ? v : null; } return this.web ?? null; }
  get hasTilt() { return this.sense() !== null; }
  centre() { const v = this.sense(); if (v !== null) { this.save.tiltCentre = v; this.flt = 0; } }
  tiltSteer(dt) {
    const v = this.sense(); if (v === null) return 0; const a = clamp(v - (this.save.tiltCentre || 0), -80, 80);
    this.flt += (a - this.flt) * (this.save.tiltSmooth ? 1 - Math.exp(-dt / (this.save.tiltSmooth * 0.022)) : 1);
    const d = this.save.tiltDead, m = Math.max(0, Math.abs(this.flt) - d) / Math.max(4, this.range() - d); return Math.sign(this.flt) * Math.min(1, m) ** 1.2;
  }
  read(dt) {
    if (this.typing) return this.readKeys(dt);
    const k = this.keys, s = this.save, want = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0); this.steerKey += clamp(want - this.steerKey, -dt * 5, dt * 5);
    const tilt = s.tilt ? this.tiltSteer(dt) : 0; let v;
    if (this.st) v = Math.sign(this.ang) * Math.abs(this.ang / this.lock()) ** 1.2;
    else { this.ang -= clamp(this.ang, -dt * 520, dt * 520); v = s.tilt && this.hasTilt ? tilt : Math.sign(this.ang) * Math.abs(this.ang / this.lock()) ** 1.2; }
    if (this.simple) { const far = this.way === 'thumb' ? Math.sign(this.x) * Math.abs(this.x) ** 1.3 : this.x, ready = dt > 0 && this.at; v = ready ? this.easy.turn(far, this.road, (s.steerHelp ?? 6) / 10, dt, { firm: this.way === 'arrows', hand: !!this.want.hand, bend: this.want.hand ? bendAhead(this.at.track, this.at.car) : 0 }) : this.easy.steer; }
    this.steer = clamp(v + this.steerKey, -1, 1);
    const rate = s.pedal >= 10 ? 1e3 : Math.max(this.drift ? 7 : 0, 1.2 + s.pedal * 1.1), W = { gas: k.ArrowUp || k.KeyW ? 1 : this.want.gas, brake: k.ArrowDown || k.KeyS ? 1 : this.want.brake, hand: k.Space ? 1 : this.want.hand };
    for (const p of ['gas', 'brake']) this.ped[p] += clamp(W[p] - this.ped[p], -dt * 14, dt * rate); this.ped.hand = W.hand;
    if (s.autoGas && this.at && dt > 0) { const p = this.easy.pedals(this.at.track, this.at.car, dt, { brake: this.ped.brake, hand: W.hand, road: this.road }); return { steer: this.steer, gas: p.gas, brake: p.brake, hand: W.hand }; }
    return { steer: this.steer, ...this.ped };
  }
  // road comes from the game each step. The handbrake is for throwing the car about, so it switches the help off.
  readKeys(dt) { const k = this.keys, hand = k.Space ? 1 : 0, h = this.hands.update({ left: k.ArrowLeft || k.KeyA, right: k.ArrowRight || k.KeyD, gas: k.ArrowUp || k.KeyW, brake: k.ArrowDown || k.KeyS }, this.save.keyHelp !== false && !hand && this.road && this.road.speed > -1 ? this.road : null, dt); this.steer = h.steer; Object.assign(this.ped, { gas: h.gas, brake: h.brake, hand }); return { steer: h.steer, gas: h.gas, brake: h.brake, hand }; }
  // auto: what the self-driving test is pressing, shown on the same pedals with the amount in figures.
  draw(steer, auto = null) {
    for (const b of this.btns) {
      const k = b.dataset.p, pct = `${Math.round((auto || this.ped)[k] * 100)}%`; b.style.setProperty('--f', pct);
      if (auto) { b.dataset.v = pct; b.classList.toggle('on', auto[k] > 0); } else if (b.dataset.v) { delete b.dataset.v; b.classList.toggle('on', this.want[k] > 0); }
    }
    if (this.simple) { const e = auto ? steer : this.x; if (this.way === 'thumb') (this.knob ||= document.querySelector('#tray i')).style.transform = `translateX(${(e * 74).toFixed(1)}px)`; else (this.lr ||= document.querySelectorAll('#ways span')).forEach((b, i) => b.classList.toggle('on', e * (i ? 1 : -1) > 0.3)); return; }
    this.art.style.transform = `rotate(${(this.st ? this.ang : steer * 105).toFixed(1)}deg)`;
  }
}
