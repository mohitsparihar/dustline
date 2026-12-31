// Which pieces of a save are kept online, and how two copies are joined. A piece's rank says which copy is better: the quicker
// time, the higher score, or the later choice of car. No screens and no internet in here.
import { packGhost, unpackGhost } from './packing.js';
const MODES = ['fusion', 'drift', 'flow', 'arcade', 'rally', 'pro', 'legacy', 'fusion+', 'drift+', 'flow+', 'rally+', 'arcade+', 'pro+'], part = (save, mode) => (mode === 'legacy' ? save : (save.books || {})[mode]) || {};
// Name of each piece this save has, with its rank.
export function ranks(save) {
  const o = {}; for (const m of MODES) { const b = part(save, m); for (const [id, r] of Object.entries(b.best || {})) if (r && r.t > 0) o[`best.${m}.${id}`] = -r.t; for (const [id, p] of Object.entries(b.drift || {})) if (p > 0) o[`drift.${m}.${id}`] = p; }
  o.garage = save.touched || 1; return o;
}
export function read(save, name) {
  const [kind, mode, id] = name.split('.'); if (kind === 'garage') return { at: save.touched || 1, car: save.car, paint: Array.from(save.paint, (v) => v || 0), setup: Array.from(save.setup, (v) => v || 0), more: save.more || {}, handling: save.handling, plus: !!save.plus };
  const b = part(save, mode)[kind][id]; return kind === 'drift' ? { points: b } : { t: b.t, car: b.car, tune: b.tune || 0, splits: b.splits || [], g: b.g && b.g.length ? packGhost(b.g) : null };
}
// Puts a piece from the server into the save, unless the save has something better by now.
export function write(save, name, d) {
  const [kind, mode, id] = name.split('.'); if (kind === 'garage') { if (d.at <= (save.touched || 1)) return false; Object.assign(save, { touched: d.at, car: d.car, paint: d.paint, setup: d.setup, more: { ...save.more, ...d.more }, handling: d.handling, plus: !!d.plus }); return true; }
  if (!MODES.includes(mode) || !id || !['best', 'drift'].includes(kind)) return false; const b = mode === 'legacy' ? save : ((save.books ||= {})[mode] ||= { best: {}, drift: {} }), l = (b[kind] ||= {});
  if (kind === 'drift') { if (!(d.points > (l[id] || 0))) return false; l[id] = d.points; return true; }
  if (l[id] && l[id].t <= d.t) return false; l[id] = { t: d.t, car: d.car, tune: d.tune, preset: mode, splits: d.splits, ...(d.g ? { g: unpackGhost(d.g) } : {}) }; return true;
}
export function wipe(save) { save.best = {}; save.drift = {}; save.books = {}; delete save.touched; }

const LOT = 6; // pieces sent or fetched at once
export class Sync {
  // changed(names): something new arrived from another device.
  constructor(save, net, store, changed = () => {}) { Object.assign(this, { save, net, store, changed, done: 0, note: '', odd: new Set() }); }
  // Safe to call at any time and as often as wanted: calls that overlap share one round, plus one more for what came in meanwhile.
  run() { if (!this.net.me.google) return Promise.resolve(false); if (this.busy) { this.again = true; return this.busy; } return (this.busy = this.round().finally(() => { this.busy = null; })); }
  async round() {
    const { net, save } = this; this.note = ''; try { do {
      this.again = false; const who = net.me.id, { pieces: far } = await net.ask('kept'), here = ranks(save), lots = (l) => Array.from({ length: Math.ceil(l.length / LOT) }, (_, i) => l.slice(i * LOT, i * LOT + LOT)), got = [];
      for (const lot of lots(Object.keys(far).filter((k) => !(here[k] >= far[k])))) { const r = await net.ask('fetch', { pieces: lot }); if (net.me.id !== who) return false; for (const [k, d] of Object.entries(r.pieces)) if (write(save, k, d)) got.push(k); }
      if (got.length) { this.store(); this.changed(got); }
      for (const lot of lots(Object.keys(here).filter((k) => !(far[k] >= here[k]) && !this.odd.has(k + here[k])))) { if (net.me.id !== who) return false; const now = ranks(save), pieces = Object.fromEntries(lot.filter((k) => k in now).map((k) => [k, read(save, k)])); const { took } = await net.ask('keep', { pieces }); for (const k of lot) if (!took.includes(k)) this.odd.add(k + here[k]); }
    } while (this.again); this.done = Date.now(); return true; } catch (e) { this.note = e.code || 'offline'; return false; }
  }
}
