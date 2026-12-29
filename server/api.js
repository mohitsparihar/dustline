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
export function makeApi(store) {
  // At most `most` calls an hour for one visitor or player.
  async function limit(what, who, most) { if ((await store.count(`${what}:${hash(who).slice(0, 20)}`, 3600)) > most) throw new No(429, 'slow down'); }
  async function who(m) {
    if (typeof m.id !== 'string' || typeof m.secret !== 'string' || !/^[a-f0-9]{16}$/.test(m.id)) throw new No(401, 'player');
    const p = await store.player(m.id); if (!p || !timingSafeEqual(Buffer.from(p.key), Buffer.from(hash(m.secret)))) throw new No(401, 'player'); return m.id;
  }
  const place = (m) => { if (!STAGES.some((s) => s.id === m.stage) || !BOARDS.includes(m.preset)) throw new No(400, 'stage'); return { rules: RULES, stage: m.stage, preset: m.preset }; };
  const done = (word) => { if (word !== 'ok') throw new No({ player: 401, group: 404 }[word] || 409, word); };

  const ops = {
    async start(m, ip) { const name = named(m.name); await limit('start', ip, 20); const id = randomBytes(8).toString('hex'), secret = randomBytes(24).toString('hex'); await store.start(id, name, hash(secret)); return { id, secret, name }; },
    async rename(m) { const id = await who(m), name = named(m.name); await limit('rename', id, 20); await store.rename(id, name); return { name }; },
    async me(m) { return { groups: await store.groups(await who(m)) }; },
    async make(m) {
      const id = await who(m), name = named(m.name); await limit('make', id, 10); let code, word;
      do { code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); word = await store.make(id, code, name, GROUPS); } while (word === 'taken'); done(word); return { code, groups: await store.groups(id) };
    },
    async join(m, ip) { const id = await who(m); await limit('join', ip, 60); const code = coded(m.code); done(await store.join(id, code, ROOM, GROUPS)); return { code, groups: await store.groups(id) }; },
    async leave(m) { const id = await who(m); await store.leave(id, coded(m.code)); return { groups: await store.groups(id) }; },
    async run(m) {
      const id = await who(m); if (m.run && m.run.rules !== RULES) throw new No(410, 'version'); const at = place(m.run || {}); await limit('run', id, 120);
      let r; try { r = replay(m.run); } catch (e) { throw new No(422, e.message); }
      return { t: r.t, points: r.points, best: await store.run(id, at, { t: r.t, points: r.points, car: m.run.car, tune: m.run.tune, splits: r.splits, ghost: packGhost(r.ghost) }) };
    },
    async board(m) { const id = await who(m), b = await store.board(id, coded(m.code), place(m)); if (!b) throw new No(403, 'group'); return b; },
    async ghost(m) { const id = await who(m); if (typeof m.player !== 'string' || !/^[a-f0-9]{16}$/.test(m.player)) throw new No(400, 'player'); const g = await store.ghost(id, coded(m.code), m.player, place(m)); if (!g) throw new No(404, 'ghost'); return g; },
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
