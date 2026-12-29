// Roads and cars kept in the database, as the score server and the game see them.
import { roadFrom, carFrom, roadId } from '../src/content.js';
import { STAGES } from '../src/stages.js';
const FRESH = 60_000; // how long the list of what exists is trusted, in milliseconds
export class Library {
  constructor(store) { this.store = store; this.at = -Infinity; this.items = []; this.pieces = new Map(); this.now = Date.now; }
  async list() { if (this.now() - this.at > FRESH) { this.items = await this.store.contentList(); this.at = this.now(); } return this.items; }
  async piece(kind, id, rev) {
    const k = `${kind}:${id}:${rev}`; if (!this.pieces.has(k)) { const p = await this.store.contentPiece(kind, id); if (!p || p.rev !== rev) return null; if (this.pieces.size > 60) this.pieces.clear(); this.pieces.set(k, p); } return this.pieces.get(k);
  }
  // The road a run or leaderboard names, or null. Built-in roads need no database. A database road with a built-in name replaces it.
  async road(id) {
    const own = STAGES.find((s) => s.id === id), found = (await this.list()).find((p) => p.kind === 'road' && (roadId(p.id, p.rev) === id || (own && p.id === id))); if (!found) return own ? { stage: own } : null;
    if (roadId(found.id, found.rev) !== id) return null; const p = await this.piece('road', found.id, found.rev); return p && { stage: (p.stage ||= roadFrom(p.id, p.rev, p.data)), solids: p.solids };
  }
  async car(id) { const f = (await this.list()).find((p) => p.kind === 'car' && p.id === id), p = f && (await this.piece('car', id, f.rev)); return p ? (p.car ||= carFrom(id, p.data).spec) : null; }
}
