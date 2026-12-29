// Where scores live: Supabase when the game is online, plain memory for tests and trying things at home. Both offer the same
// calls, and test/online.test.js puts both through the same tests.
export class SupabaseStore {
  constructor(url, key, get = fetch) { this.url = url.replace(/\/$/, ''); this.get = get; this.head = { apikey: key, 'Content-Type': 'application/json' }; if (key.startsWith('eyJ')) this.head.Authorization = `Bearer ${key}`; } // the older kind of key wants both headers; the newer kind is refused in the second
  async call(name, args) {
    const r = await this.get(`${this.url}/rest/v1/rpc/dustline_${name}`, { method: 'POST', headers: this.head, body: JSON.stringify(Object.fromEntries(Object.entries(args).map(([k, v]) => ['p_' + k, v]))), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`database answered ${r.status} to ${name}: ${(await r.text()).slice(0, 300)}`); return r.json();
  }
  count(what, seconds) { return this.call('count', { what, seconds }); }
  player(id) { return this.call('player', { id }); }
  start(id, name, key) { return this.call('start', { id, name, key }); }
  rename(id, name) { return this.call('rename', { id, name }); }
  groups(id) { return this.call('groups', { id }); }
  make(id, code, name, groups) { return this.call('make', { id, code, name, groups }); }
  join(id, code, room, groups) { return this.call('join', { id, code, room, groups }); }
  leave(id, code) { return this.call('leave', { id, code }); }
  forget(id) { return this.call('forget', { id }); }
  run(id, place, r) { return this.call('run', { id, ...place, t: r.t, points: r.points, car: String(r.car), tune: r.tune, splits: r.splits, ghost: r.ghost }); }
  board(id, code, place) { return this.call('board', { id, code, ...place }); }
  ghost(id, code, player, place) { return this.call('ghost', { id, code, player, ...place }); }
  contentList() { return this.call('content', {}); }
  contentPiece(kind, id) { return this.call('piece', { kind, piece: id }); }
  publish(kind, id, data, solids = null) { return this.call('publish', { kind, piece: id, data, hidden: solids }); }
  hide(kind, id) { return this.call('hide', { kind, piece: id }); }
}
export class MemoryStore {
  constructor(d) { this.d = d || { players: {}, groups: {}, times: {}, drifts: {} }; this.d.content ||= {}; this.tries = new Map(); this.now = Date.now; }
  toJSON() { return this.d; }
  at({ rules, stage, preset }, id) { return `${rules}/${stage}/${preset}/${id}`; }
  async count(what, seconds) { let o = this.tries.get(what); if (!o || o.ends < this.now()) this.tries.set(what, (o = { n: 0, ends: this.now() + seconds * 1000 })); return ++o.n; }
  async player(id) { return this.d.players[id] || null; }
  async start(id, name, key) { this.d.players[id] = { name, key }; return id; }
  async rename(id, name) { this.d.players[id].name = name; return name; }
  mine(id) { return Object.entries(this.d.groups).filter(([, g]) => g.members.includes(id)); }
  async groups(id) { return this.mine(id).map(([code, g]) => ({ code, name: g.name, count: g.members.length })); }
  async make(id, code, name, groups) { if (this.d.groups[code]) return 'taken'; if (this.mine(id).length >= groups) return 'too many groups'; this.d.groups[code] = { name, members: [id] }; return 'ok'; }
  async join(id, code, room, groups) { const g = this.d.groups[code]; if (!this.d.players[id]) return 'player'; if (!g) return 'group'; if (g.members.includes(id)) return 'ok'; if (this.mine(id).length >= groups) return 'too many groups'; if (g.members.length >= room) return 'full'; g.members.push(id); return 'ok'; }
  async leave(id, code) { const g = this.d.groups[code]; if (g) { g.members = g.members.filter((m) => m !== id); if (!g.members.length) delete this.d.groups[code]; } return 'ok'; }
  async forget(id) { for (const [c] of this.mine(id)) await this.leave(id, c); delete this.d.players[id]; for (const l of [this.d.times, this.d.drifts]) for (const k of Object.keys(l)) if (k.endsWith('/' + id)) delete l[k]; return 'ok'; }
  async run(id, place, { t, points, car, tune, splits, ghost }) {
    const k = this.at(place, id), a = this.d.times[k], b = this.d.drifts[k], n = this.now(); if (!a || t < a.t) this.d.times[k] = { t, car, tune, splits, ghost, n }; if (points > (b ? b.points : 0)) this.d.drifts[k] = { points, car, tune, n };
    return { t: this.d.times[k].t, points: this.d.drifts[k] ? this.d.drifts[k].points : 0 };
  }
  async board(id, code, place) {
    const g = this.d.groups[code]; if (!g || !g.members.includes(id)) return null; const rows = (l, first) => g.members.map((m) => [m, l[this.at(place, m)]]).filter(([, o]) => o).sort(([, a], [, b]) => first(a, b) || a.n - b.n).map(([m, { splits, ghost, n, ...o }]) => ({ id: m, name: this.d.players[m].name, ...o }));
    return { count: g.members.length, times: rows(this.d.times, (a, b) => a.t - b.t), drifts: rows(this.d.drifts, (a, b) => b.points - a.points) };
  }
  async ghost(id, code, player, place) { const g = this.d.groups[code], o = this.d.times[this.at(place, player)]; return g && o && g.members.includes(id) && g.members.includes(player) ? { t: o.t, car: o.car, tune: o.tune, splits: o.splits, g: o.ghost } : null; }
  async contentList() { return Object.values(this.d.content).filter((p) => p.live).map(({ kind, id, rev }) => ({ kind, id, rev })); }
  async contentPiece(kind, id) { const p = this.d.content[`${kind}:${id}`]; return p ? structuredClone(p) : null; }
  async publish(kind, id, data, solids = null) { const k = `${kind}:${id}`, p = this.d.content[k], same = p && JSON.stringify([p.data, p.solids]) === JSON.stringify([data, solids]); this.d.content[k] = { kind, id, rev: p ? p.rev + (same ? 0 : 1) : 1, live: true, data, solids }; return this.d.content[k].rev; }
  async hide(kind, id) { const p = this.d.content[`${kind}:${id}`]; if (!p) return null; p.live = false; return id; }
}
// Vercel's Supabase connection, or the same two values typed in by hand.
export function storeFrom(env) { const url = env.SUPABASE_URL, key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY; return url && key ? new SupabaseStore(url, key) : null; }
