import { build, context } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';
mkdirSync('dist', { recursive: true }); cpSync('src/index.html', 'dist/index.html'); cpSync('src/web', 'dist', { recursive: true });
const o = { entryPoints: { game: 'src/main.js' }, bundle: true, format: 'iife', target: ['chrome90', 'safari15'], outdir: 'dist', minify: true, loader: { '.mp3': 'binary' } };
const css = { entryPoints: ['src/game.css'], bundle: true, minify: true, target: ['chrome90', 'safari15'], outdir: 'dist', loader: { '.woff2': 'dataurl' } };
await build(css);
// Trying the game at home, with a pretend score server whose scores are kept in dist/scores.json. Nothing goes on the internet.
if (process.argv.includes('--serve')) {
  const { createServer } = await import('node:http'), { readFileSync, writeFileSync, existsSync } = await import('node:fs'), { makeApi, contentAnswer } = await import('./server/api.js'), { Library } = await import('./server/content.js'), { MemoryStore } = await import('./server/store.js');
  const FILE = 'dist/scores.json', store = new MemoryStore(existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null), answer = makeApi(store), c = await context(o); await c.watch();
  const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
  createServer((q, a) => {
    if (q.url === '/api/play' && q.method === 'POST') { const l = []; q.on('data', (d) => l.push(d)); q.on('end', async () => { const [status, body] = await answer(Buffer.concat(l).toString(), q.socket.remoteAddress); writeFileSync(FILE, JSON.stringify(store)); a.writeHead(status, { 'Content-Type': 'application/json' }); a.end(JSON.stringify(body)); }); return; }
    if (q.url.startsWith('/api/content')) { contentAnswer(new Library(store), new URL(q.url, 'http://x').searchParams).then(([status, body, keep]) => { a.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': keep.includes('immutable') ? keep : 'no-store' }); a.end(JSON.stringify(body)); }); return; }
    const name = q.url.split('?')[0].slice(1) || 'index.html', type = TYPES[name.split('.').pop()]; if (!type || !/^[\w-]+\.\w+$/.test(name) || !existsSync('dist/' + name)) { a.writeHead(404); return a.end(); } a.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); a.end(readFileSync('dist/' + name));
  }).listen(5178, () => console.log('http://localhost:5178'));
} else await build(o);
