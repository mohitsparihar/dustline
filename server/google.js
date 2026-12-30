// Checks a sign-in from Google. The browser hands over a short signed note from Google; this makes sure Google really signed it,
// for this game, just now, and for the page that is sending it. Only a scrambled form of the account number leaves this file.
import { createHash, createPublicKey, verify } from 'node:crypto';
const KEYS = 'https://www.googleapis.com/oauth2/v3/certs', FROM = ['https://accounts.google.com', 'accounts.google.com'], SLACK = 120; // seconds clocks may differ
export const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
const part = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
export class Google {
  constructor(id, { get = fetch, now = Date.now } = {}) { Object.assign(this, { id, get, now, keys: null, until: 0, asked: 0 }); }
  async key(kid) {
    const fetchNow = !this.keys || this.now() > this.until || (!this.keys.has(kid) && this.now() - this.asked > 60e3); // Google changes its keys now and then
    if (fetchNow) { this.asked = this.now(); const r = await this.get(KEYS, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`Google keys answered ${r.status}`); const age = /max-age=(\d+)/.exec((r.headers.get('cache-control') || '')); this.keys = new Map((await r.json()).keys.map((k) => [k.kid, k])); this.until = this.now() + Math.min(86400, age ? +age[1] : 3600) * 1000; }
    return this.keys.get(kid);
  }
  // Returns the scrambled account number, or null when anything at all is wrong with the note.
  async check(token, nonce) {
    if (typeof token !== 'string' || token.length > 5000 || typeof nonce !== 'string' || !/^[a-f0-9]{32,64}$/.test(nonce)) return null; const p = token.split('.'); if (p.length !== 3) return null;
    let head, body; try { head = part(p[0]); body = part(p[1]); } catch { return null; } if (!head || !body || head.alg !== 'RS256' || typeof head.kid !== 'string') return null;
    const jwk = await this.key(head.kid); if (!jwk || jwk.kty !== 'RSA') return null;
    if (!verify('RSA-SHA256', Buffer.from(`${p[0]}.${p[1]}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(p[2], 'base64url'))) return null;
    const t = this.now() / 1000; if (body.aud !== this.id || !FROM.includes(body.iss) || !(body.exp > t - SLACK) || !(body.iat < t + SLACK) || body.nonce !== sha(nonce) || typeof body.sub !== 'string' || !/^\d{5,40}$/.test(body.sub)) return null;
    return sha(`dustline google ${body.sub}`);
  }
}
export const googleFrom = (env) => (/^[\w-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID || '') ? new Google(env.GOOGLE_CLIENT_ID) : null);
