// A pretend Google for tests and trying things at home: its own signing key, and notes for made-up accounts. Never used online.
import { generateKeyPairSync, sign } from 'node:crypto'; import { Google } from '../../server/google.js';
export const ID = '12345-dustlinetest.apps.googleusercontent.com';
export function fakeGoogle(now = Date.now) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }, b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); let asked = 0;
  const note = (sub, nonceHash, more = {}, head = {}, key = privateKey) => { const t = Math.floor(now() / 1000), text = `${b({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...head })}.${b({ iss: 'https://accounts.google.com', aud: ID, sub, nonce: nonceHash, iat: t, exp: t + 3600, name: 'Real Name', email: 'someone@example.com', ...more })}`; return `${text}.${sign('RSA-SHA256', Buffer.from(text), key).toString('base64url')}`; };
  return { note, get asked() { return asked; }, google: new Google(ID, { now, get: async () => { asked++; return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'cache-control': 'public, max-age=20000' } }); } }) };
}
