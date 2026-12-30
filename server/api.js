// The score server. One address, one JSON message in, one out. It knows a nickname and a random player ID, nothing else.
// Scores are only ever shown to people in the same group.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { replay, BOARDS } from './replay.js';
import { RULES } from '../src/run.js';
import { CARS } from '../src/physics.js';
import { Library } from './content.js';
import { packGhost } from '../src/packing.js';
import { sha } from './google.js';
import { tidy, NAME as PIECE } from './progress.js';
const ROOM = 50, GROUPS = 10, BIG = 400_000, ATONCE = 12, TICKET = 600, LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0 or 1: they are easy to misread
class No extends Error { constructor(status, code) { super(code); this.status = status; } }
const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
const NAME = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ._'-]{1,15}$/u;
const named = (v) => { const s = typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : ''; if (!NAME.test(s)) throw new No(400, 'name'); return s; };
const coded = (v) => { const s = typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') : ''; if (!/^[A-Z0-9]{6}$/.test(s)) throw new No(404, 'group'); return s; };
// Answers the game's questions about roads and cars: the whole list, or one piece. Third comes how long the answer may be kept.
export async function contentAnswer(library, q) {
  const never = 'no-store'; if (!library) return [503, { error: 'off' }, never];
  try {
    if (!q.has('id')) return [200, await library.list(), 'public, max-age=0, s-maxage=60, stale-while-revalidate=600']; const kind = q.get('kind'), id = q.get('id'), rev = Number(q.get('rev'));
    if (!['road', 'car'].includes(kind) || !/^[a-z][a-z0-9]{1,23}$/.test(id) || !Number.isInteger(rev) || rev < 1) return [400, { error: 'message' }, never]; if (!(await library.list()).some((p) => p.kind === kind && p.id === id && p.rev === rev)) return [404, { error: 'gone' }, never];
    const p = await library.piece(kind, id, rev); return p ? [200, p.data, 'public, max-age=31536000, s-maxage=31536000, immutable'] : [404, { error: 'gone' }, never];
  } catch (e) { console.error(e); return [500, { error: 'server' }, never]; }
}
// The game says how many built-in cars it has. App 3.5 breaks on a car it has never heard of, so games that know fewer
// are told the car whose engine the new one borrows. Games before 3.9 say nothing and have five.
const known = (o, cars) => { const n = Number.isInteger(cars) && cars > 0 ? cars : 5, c = o.car; return Number.isInteger(c) && c >= n ? { ...o, car: Math.max(0, CARS.findIndex((q) => q.id === (CARS[c] || {}).voice)) } : o; };
// google: checks sign-ins; without it the game does not offer them.
export function makeApi(store, library = store && new Library(store), google = null) {
  // At most `most` calls an hour for one visitor or player.
  async function limit(what, who, most) { if ((await store.count(`${what}:${hash(who).slice(0, 20)}`, 3600)) > most) throw new No(429, 'slow down'); }
  async function who(m) {
    if (typeof m.id !== 'string' || typeof m.secret !== 'string' || !/^[a-f0-9]{16}$/.test(m.id)) throw new No(401, 'player');
    const p = await store.player(m.id), mine = Buffer.from(hash(m.secret)), fits = (k) => { const b = Buffer.from(k); return b.length === mine.length && timingSafeEqual(b, mine); }; if (!p || ![p.key, ...(p.keys || [])].some(fits)) throw new No(401, 'player'); m.google = !!p.google; return m.id;
  }
  // Which leaderboard, and the road itself when it is not a built-in one.
  async function where(m) { const road = typeof m.stage === 'string' && BOARDS.includes(m.preset) ? await library.road(m.stage) : null; if (!road) throw new No(400, 'stage'); return [{ rules: RULES, stage: m.stage, preset: m.preset }, road.solids ? road : undefined]; }
  const done = (word) => { if (word !== 'ok') throw new No({ player: 401, group: 404 }[word] || 409, word); };

  const signed = async (m) => { const id = await who(m); if (!m.google) throw new No(403, 'sign in'); return id; };
  const names = (l) => { if (!Array.isArray(l) || !l.length || l.length > ATONCE || l.some((k) => typeof k !== 'string' || !PIECE.test(k))) throw new No(400, 'message'); return l; };
  const noted = async (m, ip) => { if (!google) throw new No(503, 'off'); await limit('login', ip, 60); const g = await google.check(m.token, m.nonce); if (!g) throw new No(401, 'google'); return g; };
  const ops = {
    // What this server offers, asked before showing a sign-in button. The number is Google's public name for the game, not a secret.
    async hello() { return { google: google ? google.id : null }; },
    // From a page: Google's note. From the app: the ticket its browser page was given, and the word that ticket was tied to.
    async login(m, ip) {
      let g; if (m.ticket !== undefined) { if (!google) throw new No(503, 'off'); await limit('login', ip, 60); const t = typeof m.ticket === 'string' && /^[a-f0-9]{48}$/.test(m.ticket) ? await store.redeem(hash(m.ticket)) : null; if (!t || typeof m.word !== 'string' || sha(m.word) !== t.challenge) throw new No(401, 'google'); g = t.google; } else g = await noted(m, ip);
      let old = null; if (m.id !== undefined) try { old = await who(m); } catch (e) { if (!(e instanceof No)) throw e; } // a player that is gone is no reason to refuse
      const secret = randomBytes(24).toString('hex'), r = await store.login(g, old, randomBytes(8).toString('hex'), `Driver ${randomInt(1000, 10000)}`, hash(secret), GROUPS); return { ...r, secret, groups: await store.groups(r.id) };
    },
    async ticket(m, ip) { if (typeof m.challenge !== 'string' || !/^[a-f0-9]{64}$/.test(m.challenge)) throw new No(400, 'message'); const g = await noted(m, ip), t = randomBytes(24).toString('hex'); await store.ticket(hash(t), g, m.challenge, TICKET); return { ticket: t }; },
    async logout(m) { const id = await who(m); await store.logout(id, hash(m.secret)); return {}; },
    async kept(m) { return { pieces: await store.kept(await signed(m)) }; },
    async fetch(m) { return { pieces: await store.fetch(await signed(m), names(m.pieces)) }; },
    // Pieces that make no sense are left out rather than holding up the rest.
    async keep(m) {
      const id = await signed(m), l = names(Object.keys(m.pieces || {})), took = []; await limit('keep', id, 600);
      for (const k of l) { const stage = k.split('.')[2]; let q; try { q = tidy(k, m.pieces[k], Date.now()); } catch { continue; } if (stage && !(await library.road(stage))) continue; await store.keep(id, k, q.rank, q.data); took.push(k); } return { took };
    },
    async start(m, ip) { const name = named(m.name); await limit('start', ip, 20); const id = randomBytes(8).toString('hex'), secret = randomBytes(24).toString('hex'); done(await store.start(id, name, hash(secret))); return { id, secret, name }; },
    async rename(m) { const id = await who(m), name = named(m.name); await limit('rename', id, 20); done(await store.rename(id, name)); return { name }; },
    async me(m) { return { groups: await store.groups(await who(m)) }; },
    async make(m) {
      const id = await who(m), name = named(m.name); await limit('make', id, 10); let code, word;
      do { code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); word = await store.make(id, code, name, GROUPS); } while (word === 'taken'); done(word); return { code, groups: await store.groups(id) };
    },
    async join(m, ip) { const id = await who(m); await limit('join', ip, 60); const code = coded(m.code); done(await store.join(id, code, ROOM, GROUPS)); return { code, groups: await store.groups(id) }; },
    async leave(m) { const id = await who(m); await store.leave(id, coded(m.code)); return { groups: await store.groups(id) }; },
    async run(m) {
      const id = await who(m); if (m.run && m.run.rules !== RULES) throw new No(410, 'version'); const [at, road] = await where(m.run || {}), car = typeof m.run.car === 'string' ? await library.car(m.run.car) : undefined; if (car === null) throw new No(400, 'car'); await limit('run', id, 120);
      let r; try { r = replay(m.run, { road, car }); } catch (e) { throw new No(422, e.message); }
      return { t: r.t, points: r.points, best: await store.run(id, at, { t: r.t, points: r.points, car: m.run.car, tune: m.run.tune, splits: r.splits, ghost: packGhost(r.ghost) }) };
    },
    async board(m) { const id = await who(m), b = await store.board(id, coded(m.code), (await where(m))[0]); if (!b) throw new No(403, 'group'); return { ...b, times: b.times.map((o) => known(o, m.cars)), drifts: b.drifts.map((o) => known(o, m.cars)) }; },
    async ghost(m) { const id = await who(m); if (typeof m.player !== 'string' || !/^[a-f0-9]{16}$/.test(m.player)) throw new No(400, 'player'); const g = await store.ghost(id, coded(m.code), m.player, (await where(m))[0]); if (!g) throw new No(404, 'ghost'); return known(g, m.cars); },
    async forget(m) { await store.forget(await who(m)); return {}; },
  };
  // text: the message as it arrived. Returns [status, answer].
  return async function answer(text, ip = '') {
    try {
      if (!store) throw new No(503, 'off'); if (text.length > BIG) throw new No(413, 'too big');
      let m; try { m = JSON.parse(text); } catch { throw new No(400, 'message'); } if (!m || typeof m !== 'object' || !Object.hasOwn(ops, m.op)) throw new No(400, 'message'); return [200, await ops[m.op](m, ip)];
    } catch (e) { if (e instanceof No) return [e.status, { error: e.message }]; console.error(e); return [500, { error: 'server' }]; }
  };
}
