// Vercel's way in for roads and cars. The list is checked with the database at most once a minute; a piece never changes under its
// number, so Vercel and browsers may keep it for good. That keeps the database quiet however many people play.
import { Library } from '../server/content.js';
import { storeFrom } from '../server/store.js';
import { contentAnswer } from '../server/api.js';
const store = storeFrom(process.env), library = store && new Library(store);
export async function GET(req) { const [status, body, keep] = await contentAnswer(library, new URL(req.url).searchParams); return new Response(JSON.stringify(body), { status, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', 'Cache-Control': keep } }); }
