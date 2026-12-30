// Roads and cars that come from the database instead of the game's own files. The game starts with what it has, then asks for
// anything new, keeps it on the phone, and adds it to the map and garage. The server uses the same two functions to check runs.
import { stageFrom, STAGES } from './stages.js';
import { CARS } from './physics.js';
const plain = (v) => (typeof v === 'string' ? v.replace(/[<>&"'`]/g, '') : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, plain(q)])) : v);
// A road that changes gets a new number, and with it fresh leaderboards and records, because old runs no longer fit it.
const BUILT = new Set(STAGES.map((s) => s.id));
export const roadId = (id, rev) => (rev > 1 || BUILT.has(id) ? `${id}~${rev}` : id);
export function roadFrom(id, rev, data) { const { route, draft, ...d } = data, s = stageFrom({ ...plain(d), id: roadId(id, rev) }); s.base = id; s.routeData = route; return s; }
// A new car borrows the body, size and engine sound of the car it is like, and changes the rest.
const KEEP = ['wheelbase', 'track', 'radius', 'front', 'id', 'voice'];
export function carFrom(id, data) {
  const d = plain(data), like = CARS.findIndex((c) => c.id === d.like), base = CARS[like]; if (!base) throw new Error(`no car called ${d.like}`);
  const own = Object.fromEntries(Object.entries(d.spec || {}).filter(([k]) => !KEEP.includes(k))); return { spec: { ...base, ...own, id, voice: base.voice || base.id }, look: { name: d.name, short: d.short, kind: d.kind || '', line: d.line, stats: d.stats, num: d.num, paints: d.paints, body: like } };
}
// ---- On the phone: a small store that holds each piece as it arrived
const open = () => new Promise((ok, no) => { const r = indexedDB.open('dustline-content', 1); r.onupgradeneeded = () => r.result.createObjectStore('pieces'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const act = async (mode, f) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('pieces', mode), r = f(t.objectStore('pieces')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } };
export const phoneShelf = { all: () => act('readonly', (s) => s.getAll()), put: (p) => act('readwrite', (s) => s.put(p, `${p.kind}:${p.id}`)), drop: (p) => act('readwrite', (s) => s.delete(`${p.kind}:${p.id}`)) };

export class Content {
  // add(kind, id, rev, data): puts a piece into the game; throws if it is unusable. get: fetch. shelf: where pieces are kept.
  constructor({ base, add, get = (...a) => fetch(...a), shelf = phoneShelf }) { Object.assign(this, { base, add, get, shelf, have: new Map() }); }
  use(p) { try { this.add(p.kind, p.id, p.rev, p.data); this.have.set(`${p.kind}:${p.id}`, p.rev); return true; } catch (e) { console.warn('left out', p.kind, p.id, e.message); return false; } }
  async ask(q = '') { const r = await this.get(`${this.base}/api/content${q}`); if (!r.ok) throw new Error(`content ${r.status}`); return r.json(); }
  // What was kept from last time, before anything is asked over the internet.
  async start() { let l = []; try { l = await this.shelf.all(); } catch {} let n = 0; for (const p of l) if (this.use(p)) n++; this.kept = l; return n; }
  // Fetches only pieces that are new or changed. Returns how many were added. Without a connection it quietly does nothing.
  async refresh() {
    let list; try { list = await this.ask(); if (!Array.isArray(list)) return 0; } catch { return 0; } let n = 0;
    for (const { kind, id, rev } of list) if (this.have.get(`${kind}:${id}`) !== rev) try { const data = await this.ask(`?kind=${kind}&id=${id}&rev=${rev}`), p = { kind, id, rev, data }; if (this.use(p)) { n++; await this.shelf.put(p); } } catch {}
    for (const p of this.kept || []) if (!list.some((q) => q.kind === p.kind && q.id === p.id)) try { await this.shelf.drop(p); } catch {} // taken down: gone the next time the game opens
    return n;
  }
}
// Roads waiting to be published, shown only on preview builds (build.mjs). A published road of the same name wins.
export async function drafts({ have, add, get = (...a) => fetch(...a) }) {
  let list; try { const r = await get('preview.json'); if (!r.ok) return 0; list = await r.json(); } catch { return 0; } let n = 0;
  for (const [id, data] of Object.entries(list || {})) if (!have.has(`road:${id}`)) try { add('road', id, 1, data, true); n++; } catch (e) { console.warn('left out', id, e.message); }
  return n;
}
export const isRoad = (s, id) => (s.base || s.id) === id;
