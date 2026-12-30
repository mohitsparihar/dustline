// Vercel's way in to the score server. The Android app is not a website, so any page may ask; there are no cookies to protect.
import { makeApi } from '../server/api.js';
import { storeFrom } from '../server/store.js';
import { googleFrom } from '../server/google.js';
const answer = makeApi(storeFrom(process.env), undefined, googleFrom(process.env)), HEAD = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
export async function POST(req) { const [status, body] = await answer(await req.text(), (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()); return new Response(JSON.stringify(body), { status, headers: HEAD }); }
