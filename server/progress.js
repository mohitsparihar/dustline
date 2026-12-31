// Progress saved for signed-in players: pieces such as best.flow.munnar, drift.rally.sela and garage. Each has a rank, and only a
// higher rank replaces what is there, so two devices can never undo each other's records. Progress is private to its player and
// does not count for leaderboards, which only take runs the server has driven again.
import { unpackGhost } from '../src/packing.js';
export const MODES = ['fusion', 'drift', 'flow', 'arcade', 'rally', 'pro', 'legacy', 'fusion+', 'drift+', 'flow+', 'rally+', 'arcade+', 'pro+'];
const num = (v, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error('number'); return v; };
const whole = (v, lo, hi) => { if (!Number.isInteger(v)) throw new Error('whole'); return num(v, lo, hi); }, car = (v) => (typeof v === 'string' ? (/^[a-z][a-z0-9]{1,23}$/.test(v) ? v : whole(NaN)) : whole(v, 0, 99));
const row = (l) => { if (!Array.isArray(l) || l.length > 40) throw new Error('list'); return l.map((v) => (v === null ? 0 : whole(v, 0, 9))); };
// Returns { rank, data } with nothing in it that was not asked for, or throws.
export function tidy(piece, data, now) {
  const [kind, mode] = piece.split('.');
  if (kind === 'best' && MODES.includes(mode)) { const g = data.g === null ? null : data.g; if (g !== null) { if (typeof g !== 'string' || g.length > 90_000) throw new Error('ghost'); unpackGhost(g); } if (!Array.isArray(data.splits) || data.splits.length > 20) throw new Error('splits'); const t = num(data.t, 5, 3600); return { rank: -t, data: { t, car: car(data.car), tune: whole(data.tune, 0, 2), splits: data.splits.map((v) => num(v, 0, 3600)), g } }; }
  if (kind === 'drift' && MODES.includes(mode)) { const points = whole(data.points, 1, 1e9); return { rank: points, data: { points } }; }
  if (piece === 'garage') { const at = Math.min(num(data.at, 0, 1e14), now), more = {}; for (const [k, v] of Object.entries(data.more || {}).slice(0, 60)) if (typeof car(k) === 'string') more[k] = { paint: whole(v.paint || 0, 0, 9), setup: whole(v.setup || 0, 0, 9) }; if (!MODES.includes(data.handling) || String(data.handling).endsWith('+')) throw new Error('handling'); return { rank: at, data: { at, car: car(data.car), paint: row(data.paint), setup: row(data.setup), more, handling: data.handling, plus: !!data.plus } }; }
  throw new Error('piece');
}
export const NAME = /^(garage|(best|drift)\.[a-z]+\+?\.[a-z][a-z0-9]{1,23}(~\d{1,6})?)$/;
