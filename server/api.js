// The score server. One address, one JSON message in, one out. It knows a nickname and a random player ID, nothing else.
// Scores are only ever shown to people in the same group.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { replay, BOARDS } from './replay.js';
import { STAGES } from '../src/stages.js';
import { RULES } from '../src/run.js';
import { packGhost } from '../src/packing.js';
const ROOM = 50, GROUPS = 10, BIG = 400_000, LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0 or 1: they are easy to misread
class No extends Error { constructor(status, code) { super(code); this.status = status; } }
const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
const NAME = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ._'-]{1,15}$/u;
const named = (v) => { const s = typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : ''; if (!NAME.test(s)) throw new No(400, 'name'); return s; };
const coded = (v) => { const s = typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') : ''; if (!/^[A-Z0-9]{6}$/.test(s)) throw new No(404, 'group'); return s; };
const K = { player: (id) => `player:${id}`, mine: (id) => `player:${id}:groups`, group: (c) => `group:${c}`, members: (c) => `group:${c}:members`, times: (s, p) => `v${RULES}:times:${s}:${p}`, drifts: (s, p) => `v${RULES}:drifts:${s}:${p}`, ghost: (s, p, id) => `v${RULES}:ghost:${s}:${p}:${id}` };

export function makeApi(store) {
  // At most `most` calls an hour for one visitor or player.
  async function limit(what, who, most) { const k = `limit:${what}:${hash(who).slice(0, 20)}`, [, n] = await store.many([['SET', k, 0, 'EX', 3600, 'NX'], ['INCR', k]]); if (n > most) throw new No(429, 'slow down'); }
  async function who(m) {
    if (typeof m.id !== 'string' || typeof m.secret !== 'string' || !/^[a-f0-9]{16}$/.test(m.id)) throw new No(401, 'player');
    const key = await store.one('HGET', K.player(m.id), 'key'); if (!key || !timingSafeEqual(Buffer.from(key), Buffer.from(hash(m.secret)))) throw new No(401, 'player'); return m.id;
  }
  async function inside(id, c) { if (!(await store.one('SISMEMBER', K.members(c), id))) throw new No(403, 'group'); }
  const place = (m) => { if (!STAGES.some((s) => s.id === m.stage) || !BOARDS.includes(m.preset)) throw new No(400, 'stage'); return [m.stage, m.preset]; };
  async function groups(id) {
    const codes = await store.one('SMEMBERS', K.mine(id)); if (!codes.length) return [];
    const r = await store.many(codes.flatMap((c) => [['HGET', K.group(c), 'name'], ['SCARD', K.members(c)]])); return codes.map((code, i) => ({ code, name: r[i * 2], count: r[i * 2 + 1] })).filter((g) => g.name).sort((a, b) => a.name.localeCompare(b.name));
  }
  async function enter(id, c) {
    const [there, mine, size] = await store.many([['SISMEMBER', K.members(c), id], ['SCARD', K.mine(id)], ['SCARD', K.members(c)]]); if (there) return;
    if (mine >= GROUPS) throw new No(409, 'too many groups'); if (size >= ROOM) throw new No(409, 'full'); await store.many([['SADD', K.members(c), id], ['SADD', K.mine(id), c]]);
  }
  async function exit(id, c) { const r = await store.many([['SREM', K.members(c), id], ['SREM', K.mine(id), c], ['SCARD', K.members(c)]]); if (!r[2]) await store.one('DEL', K.group(c)); }

  const ops = {
    async start(m, ip) { const name = named(m.name); await limit('start', ip, 20); const id = randomBytes(8).toString('hex'), secret = randomBytes(24).toString('hex'); await store.one('HSET', K.player(id), 'name', name, 'key', hash(secret)); return { id, secret, name }; },
    async rename(m) { const id = await who(m), name = named(m.name); await limit('rename', id, 20); await store.one('HSET', K.player(id), 'name', name); return { name }; },
    async me(m) { const id = await who(m); return { name: await store.one('HGET', K.player(id), 'name'), groups: await groups(id) }; },
    async make(m) {
      const id = await who(m), name = named(m.name); await limit('make', id, 10); let c; if ((await store.one('SCARD', K.mine(id))) >= GROUPS) throw new No(409, 'too many groups');
      do c = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (!(await store.one('SET', `code:${c}`, 1, 'NX')));
      await store.one('HSET', K.group(c), 'name', name); await enter(id, c); return { code: c, groups: await groups(id) };
    },
    async join(m, ip) { const id = await who(m); await limit('join', ip, 60); const c = coded(m.code); if (!(await store.one('HGET', K.group(c), 'name'))) throw new No(404, 'group'); await enter(id, c); return { code: c, groups: await groups(id) }; },
    async leave(m) { const id = await who(m), c = coded(m.code); await exit(id, c); return { groups: await groups(id) }; },
    async run(m) {
      const id = await who(m); if (m.run && m.run.rules !== RULES) throw new No(410, 'version'); await limit('run', id, 120); const [s, p] = place(m.run || {});
      // One run at a time for each player, so a slower one can never overwrite a faster one.
      const busy = `busy:${id}`; if (!(await store.one('SET', busy, 1, 'EX', 30, 'NX'))) throw new No(429, 'busy');
      try {
        let r; try { r = replay(m.run); } catch (e) { throw new No(422, e.message); }
        const [a, b] = (await store.many([['HGET', K.times(s, p), id], ['HGET', K.drifts(s, p), id]])).map((v) => (v ? JSON.parse(v) : null)), w = [], base = { car: m.run.car, tune: m.run.tune, at: Date.now() };
        if (!a || r.t < a.t) w.push(['HSET', K.times(s, p), id, JSON.stringify({ t: r.t, ...base })], ['SET', K.ghost(s, p, id), JSON.stringify({ t: r.t, car: m.run.car, tune: m.run.tune, splits: r.splits, g: packGhost(r.ghost) })]);
        if (r.points > (b ? b.points : 0)) w.push(['HSET', K.drifts(s, p), id, JSON.stringify({ points: r.points, ...base })]);
        if (w.length) await store.many(w); return { t: r.t, points: r.points, best: { t: Math.min(r.t, a ? a.t : Infinity), points: Math.max(r.points, b ? b.points : 0) } };
      } finally { await store.one('DEL', busy); }
    },
    async board(m) {
      const id = await who(m), c = coded(m.code), [s, p] = place(m); await inside(id, c); const ids = await store.one('SMEMBERS', K.members(c));
      const [times, drifts, ...names] = await store.many([['HMGET', K.times(s, p), ...ids], ['HMGET', K.drifts(s, p), ...ids], ...ids.map((i) => ['HGET', K.player(i), 'name'])]);
      const rows = (l, order) => ids.map((i, k) => (l[k] && names[k] ? { id: i, name: names[k], ...JSON.parse(l[k]) } : null)).filter(Boolean).sort(order);
      return { count: ids.length, times: rows(times, (a, b) => a.t - b.t || a.at - b.at), drifts: rows(drifts, (a, b) => b.points - a.points || a.at - b.at) };
    },
    async ghost(m) { const id = await who(m), c = coded(m.code), [s, p] = place(m); await inside(id, c); if (typeof m.player !== 'string' || !/^[a-f0-9]{16}$/.test(m.player)) throw new No(400, 'player'); await inside(m.player, c); const g = await store.one('GET', K.ghost(s, p, m.player)); if (!g) throw new No(404, 'ghost'); return JSON.parse(g); },
    async forget(m) {
      const id = await who(m); for (const c of await store.one('SMEMBERS', K.mine(id))) await exit(id, c);
      await store.many([...STAGES.flatMap((s) => BOARDS.flatMap((p) => [['HDEL', K.times(s.id, p), id], ['HDEL', K.drifts(s.id, p), id], ['DEL', K.ghost(s.id, p, id)]])), ['DEL', K.player(id)]]); return {};
    },
  };
  // text: the message as it arrived. Returns [status, answer].
  return async function answer(text, ip = '') {
    try {
      if (!store) throw new No(503, 'off'); if (text.length > BIG) throw new No(413, 'too big');
      let m; try { m = JSON.parse(text); } catch { throw new No(400, 'message'); } if (!m || typeof m !== 'object' || !Object.hasOwn(ops, m.op)) throw new No(400, 'message'); return [200, await ops[m.op](m, ip)];
    } catch (e) { if (e instanceof No) return [e.status, { error: e.message }]; console.error(e); return [500, { error: 'server' }]; }
  };
}
