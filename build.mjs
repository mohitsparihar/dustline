import { build, context } from 'esbuild';
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';

// The live site serves the Godot web export in web/. `npm run dev` still plays the JavaScript game from src/.
if (!process.argv.includes('--serve')) {
  const need = ['index.html', 'index.js', 'index.wasm', 'index.pck', 'dustline-online.js'];
  for (const f of need) if (!existsSync(`web/${f}`)) throw new Error(`Godot web export is missing web/${f}. Export from godot/ first.`);
  rmSync('dist', { recursive: true, force: true });
  mkdirSync('dist', { recursive: true });
  cpSync('web', 'dist', { recursive: true });
  cpSync('src/web/privacy.html', 'dist/privacy.html');
  const bangalore = await import('node:child_process').then(({ spawnSync }) => spawnSync(process.execPath, ['tools/build-bangalore.mjs', 'dist/bangalore'], { stdio: 'inherit' }));
  if (bangalore.status) process.exit(bangalore.status);
  process.exit(0);
}

// Roads not yet published, from preview/ (or --roads=folder). The local JavaScript server can still show them.
const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3), FROM = arg('roads') || 'preview';
const roads = () => Object.fromEntries((existsSync(FROM) ? readdirSync(FROM) : []).filter((f) => f.endsWith('.json')).sort().map((f) => [f.slice(0, -5), JSON.parse(readFileSync(`${FROM}/${f}`, 'utf8'))]));
const DRAFTS = false;
mkdirSync('dist', { recursive: true }); rmSync('dist/preview.json', { force: true }); if (DRAFTS) writeFileSync('dist/preview.json', JSON.stringify(roads())); cpSync('src/index.html', 'dist/index.html'); cpSync('src/web', 'dist', { recursive: true });
const o = { entryPoints: { game: 'src/main.js' }, bundle: true, format: 'iife', target: ['chrome90', 'safari15'], outdir: 'dist', minify: true, loader: { '.mp3': 'binary' }, define: { DRAFTS: String(DRAFTS) } };
const css = { entryPoints: ['src/game.css'], bundle: true, minify: true, target: ['chrome90', 'safari15'], outdir: 'dist', loader: { '.woff2': 'dataurl' } };
await build(css);
// Trying the game at home, with a pretend score server whose scores are kept in dist/scores.json. Nothing goes on the internet.
if (process.argv.includes('--serve')) {
  const { createServer } = await import('node:http'), { readFileSync, writeFileSync, existsSync } = await import('node:fs'), { makeApi, contentAnswer } = await import('./server/api.js'), { Library } = await import('./server/content.js'), { MemoryStore } = await import('./server/store.js');
  const FILE = 'dist/scores.json', store = new MemoryStore(existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null);
  // The same roads go into the pretend server, so their leaderboards can be tried too.
  const { roadFrom } = await import('./src/content.js'), { solidsOf } = await import('./tools/build-solids.mjs'), tried = roads();
  for (const k of Object.keys(store.d.content)) if (store.d.content[k].tried && !tried[store.d.content[k].id]) delete store.d.content[k];
  for (const [id, d] of Object.entries(tried)) { await store.publish('road', id, d, await solidsOf(roadFrom(id, 1, d))); store.d.content[`road:${id}`].tried = true; }
  const FAKE = process.argv.includes('--fake-google') ? (await import('./tools/lab/fake-google.mjs')).fakeGoogle() : null, answer = makeApi(store, undefined, FAKE && FAKE.google), c = await context(o); await c.watch();
  const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
  createServer((q, a) => {
    if (q.url === '/api/play' && q.method === 'POST') { const l = []; q.on('data', (d) => l.push(d)); q.on('end', async () => { const [status, body] = await answer(Buffer.concat(l).toString(), q.socket.remoteAddress); writeFileSync(FILE, JSON.stringify(store)); a.writeHead(status, { 'Content-Type': 'application/json' }); a.end(JSON.stringify(body)); }); return; }
    if (q.url.startsWith('/api/content')) { contentAnswer(new Library(store), new URL(q.url, 'http://x').searchParams).then(([status, body, keep]) => { a.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': keep.includes('immutable') ? keep : 'no-store' }); a.end(JSON.stringify(body)); }); return; }
    if (FAKE && q.url.startsWith('/fake-google')) { const p = new URL(q.url, 'http://x').searchParams; a.writeHead(200); return a.end(FAKE.note(p.get('sub'), p.get('nonce'))); } // a pretend sign-in, only when asked for
    const name = q.url.split('?')[0].slice(1) || 'index.html', type = TYPES[name.split('.').pop()]; if (!type || !/^[\w-]+\.\w+$/.test(name) || !existsSync('dist/' + name)) { a.writeHead(404); return a.end(); } a.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); a.end(readFileSync('dist/' + name));
  }).listen(+process.env.PORT || 5178, () => console.log(`http://localhost:${process.env.PORT || 5178}`));
} else await build(o);
