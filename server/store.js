// Where scores live. Both stores take Redis commands: Upstash over the web, or plain memory for tests and trying things at home.
export class RestStore {
  constructor(url, token, get = fetch) { this.url = url.replace(/\/$/, ''); this.token = token; this.get = get; }
  async many(cmds) {
    const r = await this.get(this.url + '/pipeline', { method: 'POST', headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
    if (!r.ok) throw new Error(`database answered ${r.status}`); return (await r.json()).map((o) => { if (o.error) throw new Error(`database: ${o.error}`); return o.result; });
  }
  async one(...cmd) { return (await this.many([cmd]))[0]; }
}
export class MemoryStore {
  constructor(data = {}) { this.d = new Map(Object.entries(data)); this.ends = new Map(); this.now = Date.now; }
  toJSON() { return Object.fromEntries([...this.d].filter(([k]) => !this.ends.has(k))); }
  async many(cmds) { return cmds.map((c) => this.run(...c.map(String))); }
  async one(...cmd) { return (await this.many([cmd]))[0]; }
  hash(k) { if (!this.d.has(k)) this.d.set(k, {}); return this.d.get(k); }
  run(op, k, ...a) {
    if (this.ends.has(k) && this.ends.get(k) <= this.now()) { this.d.delete(k); this.ends.delete(k); }
    const h = this.d.get(k) || {}, tidy = () => { if (!Object.keys(this.d.get(k) || {}).length) this.d.delete(k); };
    switch (op) {
      case 'GET': return this.d.get(k) ?? null;
      case 'SET': { if (a.includes('NX') && this.d.has(k)) return null; this.d.set(k, a[0]); this.ends.delete(k); const e = a.indexOf('EX'); if (e > 0) this.ends.set(k, this.now() + a[e + 1] * 1000); return 'OK'; }
      case 'DEL': { const n = this.d.delete(k) ? 1 : 0; this.ends.delete(k); return n; }
      case 'INCR': { const n = String(Number(this.d.get(k) || 0) + 1); this.d.set(k, n); return Number(n); }
      case 'HSET': { const o = this.hash(k); let n = 0; for (let i = 0; i < a.length; i += 2) { if (!Object.hasOwn(o, a[i])) n++; o[a[i]] = a[i + 1]; } return n; }
      case 'HGET': return Object.hasOwn(h, a[0]) ? h[a[0]] : null;
      case 'HMGET': return a.map((f) => (Object.hasOwn(h, f) ? h[f] : null));
      case 'HDEL': { const n = Object.hasOwn(h, a[0]) ? 1 : 0; delete h[a[0]]; tidy(); return n; }
      case 'SADD': { const o = this.hash(k), n = Object.hasOwn(o, a[0]) ? 0 : 1; o[a[0]] = '1'; return n; }
      case 'SREM': { const n = Object.hasOwn(h, a[0]) ? 1 : 0; delete h[a[0]]; tidy(); return n; }
      case 'SMEMBERS': return Object.keys(h);
      case 'SCARD': return Object.keys(h).length;
      case 'SISMEMBER': return Object.hasOwn(h, a[0]) ? 1 : 0;
      default: throw new Error(`unknown command ${op}`);
    }
  }
}
export function storeFrom(env) { const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL, token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN; return url && token ? new RestStore(url, token) : null; }
