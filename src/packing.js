// Small text forms of a recorded run and a ghost, for sending over the internet.
const text = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.slice(i, i + 8192)); return btoa(s); };
const bytes = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const zig = (n) => (n < 0 ? -n * 2 - 1 : n * 2), zag = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);
const put = (o, n) => { while (n > 127) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); };
class Reader { constructor(t) { this.b = bytes(t); this.i = 0; } get more() { return this.i < this.b.length; }
  byte() { if (!this.more) throw new Error('cut short'); return this.b[this.i++]; } num() { let v = 0, m = 1; for (let k = 0; k < 5; k++) { const c = this.byte(); v += (c & 127) * m; if (c < 128) return v; m *= 128; } throw new Error('number too long'); } }
// Equal inputs in a row are stored once: how many, change of steering, gas, brake and handbrake.
export function packInputs(log) {
  const o = []; let was = 0; for (let i = 0; i < log.length;) { const a = log[i]; let n = 1; while (i + n < log.length && ['steer', 'gas', 'brake', 'hand'].every((k) => log[i + n][k] === a[k])) n++; put(o, n); put(o, zig(a.steer - was)); o.push(a.gas, (a.brake << 1) | a.hand); was = a.steer; i += n; } return text(o);
}
export function unpackInputs(t, most = 60 * 60 * 10) {
  const r = new Reader(t), log = []; let steer = 0; while (r.more) { const n = r.num(); steer += zag(r.num()); const gas = r.byte(), b = r.byte(); if (n < 1 || log.length + n > most || Math.abs(steer) > 2047) throw new Error('not a run'); const q = { steer, gas, brake: b >> 1, hand: b & 1 }; for (let i = 0; i < n; i++) log.push(q); } return log;
}
// Ghost: x, y, z in centimetres and heading in thousandths, each as the change from the point before.
const UNIT = [100, 100, 100, 1000];
export function packGhost(g) { const o = [], was = [0, 0, 0, 0]; g.forEach((v, i) => { const n = Math.round(v * UNIT[i % 4]); put(o, zig(n - was[i % 4])); was[i % 4] = n; }); return text(o); }
export function unpackGhost(t) { const r = new Reader(t), g = [], was = [0, 0, 0, 0]; while (r.more) { const k = g.length % 4; was[k] += zag(r.num()); g.push(was[k] / UNIT[k]); } if (g.length % 4) throw new Error('cut short'); return g; }
