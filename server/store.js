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
  // Both answer 'ok', or 'taken' when another player has the name.
  start(id, name, key) { return this.call('begin', { id, name, key }); }
  rename(id, name) { return this.call('call', { id, name }); }
  groups(id) { return this.call('groups', { id }); }
  make(id, code, name, groups) { return this.call('make', { id, code, name, groups }); }
  join(id, code, room, groups) { return this.call('join', { id, code, room, groups }); }
  leave(id, code) { return this.call('leave', { id, code }); }
  forget(id) { return this.call('forget', { id }); }
  run(id, place, r) { return this.call('run', { id, ...place, t: r.t, points: r.points, car: String(r.car), tune: r.tune, splits: r.splits, ghost: r.ghost }); }
  board(id, code, place) { return this.call('board', { id, code, ...place }); }
  ghost(id, code, player, place) { return this.call('ghost', { id, code, player, ...place }); }
  login(google, old, id, name, key, groups) { return this.call('login', { google, old, id, name, key, groups }); }
  logout(id, key) { return this.call('logout', { id, key }); }
  ticket(ticket, google, challenge, seconds) { return this.call('ticket', { ticket, google, challenge, seconds }); }
  redeem(ticket) { return this.call('redeem', { ticket }); }
  keep(id, piece, rank, data) { return this.call('keep', { id, piece, rank, data }); }
  kept(id) { return this.call('kept', { id }); }
  fetch(id, pieces) { return this.call('fetch', { id, pieces }); }
  contentList() { return this.call('content', {}); }
  contentPiece(kind, id) { return this.call('piece', { kind, piece: id }); }
  publish(kind, id, data, solids = null) { return this.call('publish', { kind, piece: id, data, hidden: solids }); }
  hide(kind, id) { return this.call('hide', { kind, piece: id }); }
}
export class MemoryStore {
  constructor(d) { this.d = d || { players: {}, groups: {}, times: {}, drifts: {} }; for (const k of ['content', 'accounts', 'progress', 'tickets']) this.d[k] ||= {}; this.tries = new Map(); this.now = Date.now; }
  toJSON() { return this.d; }
  at({ rules, stage, preset }, id) { return `${rules}/${stage}/${preset}/${id}`; }
  async count(what, seconds) { let o = this.tries.get(what); if (!o || o.ends < this.now()) this.tries.set(what, (o = { n: 0, ends: this.now() + seconds * 1000 })); return ++o.n; }
  async player(id) { const p = this.d.players[id]; return p ? { ...p, keys: p.keys || [], google: Object.values(this.d.accounts).includes(id) } : null; }
  taken(name, id) { const fold = (s) => s.normalize('NFKC').replace(/[ ._'-]/g, '').toLowerCase(); return Object.entries(this.d.players).some(([k, p]) => k !== id && fold(p.name) === fold(name)); }
  async start(id, name, key) { if (this.taken(name)) return 'taken'; this.d.players[id] = { name, key }; return 'ok'; }
  async rename(id, name) { if (this.taken(name, id)) return 'taken'; this.d.players[id].name = name; return 'ok'; }
  mine(id) { return Object.entries(this.d.groups).filter(([, g]) => g.members.includes(id)); }
  async groups(id) { return this.mine(id).map(([code, g]) => ({ code, name: g.name, count: g.members.length })); }
  async make(id, code, name, groups) { if (this.d.groups[code]) return 'taken'; if (this.mine(id).length >= groups) return 'too many groups'; this.d.groups[code] = { name, members: [id] }; return 'ok'; }
  async join(id, code, room, groups) { const g = this.d.groups[code]; if (!this.d.players[id]) return 'player'; if (!g) return 'group'; if (g.members.includes(id)) return 'ok'; if (this.mine(id).length >= groups) return 'too many groups'; if (g.members.length >= room) return 'full'; g.members.push(id); return 'ok'; }
  async leave(id, code) { const g = this.d.groups[code]; if (g) { g.members = g.members.filter((m) => m !== id); if (!g.members.length) delete this.d.groups[code]; } return 'ok'; }
  async forget(id) { for (const [c] of this.mine(id)) await this.leave(id, c); delete this.d.players[id]; delete this.d.progress[id]; for (const [g, p] of Object.entries(this.d.accounts)) if (p === id) delete this.d.accounts[g]; for (const l of [this.d.times, this.d.drifts]) for (const k of Object.keys(l)) if (k.endsWith('/' + id)) delete l[k]; return 'ok'; }
  async run(id, place, { t, points, car, tune, splits, ghost }) {
    const k = this.at(place, id), a = this.d.times[k], b = this.d.drifts[k], n = this.now(); if (!a || t < a.t) this.d.times[k] = { t, car, tune, splits, ghost, n }; if (points > (b ? b.points : 0)) this.d.drifts[k] = { points, car, tune, n };
    return { t: this.d.times[k].t, points: this.d.drifts[k] ? this.d.drifts[k].points : 0 };
  }
  async board(id, code, place) {
    const g = this.d.groups[code]; if (!g || !g.members.includes(id)) return null; const rows = (l, first) => g.members.map((m) => [m, l[this.at(place, m)]]).filter(([, o]) => o).sort(([, a], [, b]) => first(a, b) || a.n - b.n).map(([m, { splits, ghost, n, ...o }]) => ({ id: m, name: this.d.players[m].name, ...o }));
    return { count: g.members.length, times: rows(this.d.times, (a, b) => a.t - b.t), drifts: rows(this.d.drifts, (a, b) => b.points - a.points) };
  }
  async ghost(id, code, player, place) { const g = this.d.groups[code], o = this.d.times[this.at(place, player)]; return g && o && g.members.includes(id) && g.members.includes(player) ? { t: o.t, car: o.car, tune: o.tune, splits: o.splits, g: o.ghost } : null; }
  async login(google, old, id, name, key, groups) {
    const { players, accounts, times, drifts } = this.d; let v = accounts[google]; if (old && (!players[old] || Object.values(accounts).includes(old))) old = null;
    if (!v) { v = old || id; if (!old) { while (this.taken(name)) name = `Driver ${100000 + Math.floor(Math.random() * 900000)}`; players[id] = { name }; } players[v].key = '-'; accounts[google] = v; }
    else if (old) {
      for (const [l, better] of [[times, (a, b) => a.t < b.t], [drifts, (a, b) => a.points > b.points]]) for (const k of Object.keys(l)) if (k.endsWith('/' + old)) { const to = k.slice(0, -old.length) + v; if (!l[to] || better(l[k], l[to])) l[to] = l[k]; }
      for (const [, g] of this.mine(old)) if (!g.members.includes(v) && this.mine(v).length < groups) g.members[g.members.indexOf(old)] = v; await this.forget(old);
    }
    players[v].keys = [...(players[v].keys || []), key].slice(-20); return { id: v, name: players[v].name };
  }
  async logout(id, key) { const p = this.d.players[id]; p.keys = (p.keys || []).filter((k) => k !== key); return 'ok'; }
  async ticket(ticket, google, challenge, seconds) { this.d.tickets[ticket] = { google, challenge, ends: this.now() + seconds * 1000 }; return 'ok'; }
  async redeem(ticket) { const t = this.d.tickets[ticket]; delete this.d.tickets[ticket]; return t && t.ends > this.now() ? { google: t.google, challenge: t.challenge } : null; }
  async keep(id, piece, rank, data) { const p = (this.d.progress[id] ||= {}); if (!p[piece] || rank > p[piece].rank) p[piece] = { rank, data }; return 'ok'; }
  async kept(id) { return Object.fromEntries(Object.entries(this.d.progress[id] || {}).map(([k, v]) => [k, v.rank])); }
  async fetch(id, pieces) { const p = this.d.progress[id] || {}; return Object.fromEntries(pieces.filter((k) => Object.hasOwn(p, k)).map((k) => [k, structuredClone(p[k].data)])); }
  async contentList() { return Object.values(this.d.content).filter((p) => p.live).map(({ kind, id, rev }) => ({ kind, id, rev })); }
  async contentPiece(kind, id) { const p = this.d.content[`${kind}:${id}`]; return p ? structuredClone(p) : null; }
  async publish(kind, id, data, solids = null) { const k = `${kind}:${id}`, p = this.d.content[k], same = p && JSON.stringify([p.data, p.solids]) === JSON.stringify([data, solids]); this.d.content[k] = { kind, id, rev: p ? p.rev + (same ? 0 : 1) : 1, live: true, data, solids }; return this.d.content[k].rev; }
  async hide(kind, id) { const p = this.d.content[`${kind}:${id}`]; if (!p) return null; p.live = false; return id; }
}
// Vercel's Supabase connection, or the same two values typed in by hand.
export function storeFrom(env) { const url = env.SUPABASE_URL, key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY; return url && key ? new SupabaseStore(url, key) : null; }
