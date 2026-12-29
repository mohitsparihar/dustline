// Posts, trees, rocks and huts a car can hit, filed by 12 metre squares. The game fills this while drawing a stage; the server
// fills it from server/solids.json. The order things are added in matters, because a car can touch two at once.
const key = (a, b) => (a + 5000) * 10007 + b + 5000, sq = (v) => Math.floor(v / 12);
export class Solids {
  constructor(list = []) { this.cells = new Map(); this.list = []; for (const [x, z, r] of list) this.add(x, z, r); }
  add(x, z, r) { const k = key(sq(x), sq(z)), s = [x, z, r]; this.list.push(s); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(s); }
  near(x, z) { const o = [], a = sq(x), b = sq(z); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = this.cells.get(key(a + i, b + j)); if (l) o.push(...l); } return o; }
}
