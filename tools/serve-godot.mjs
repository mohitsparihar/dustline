// Serve the Godot website build with the headers browsers need for the WebAssembly files.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const ROOT = existsSync('dist/index.wasm') ? 'dist' : 'web';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.pck': 'application/octet-stream',
  '.png': 'image/png',
  '.json': 'application/json',
  '.html': 'text/html; charset=utf-8',
};
const PORT = +process.env.PORT || 5178;
const API = process.env.DUSTLINE_API || 'https://dustline-three.vercel.app';

createServer(async (q, a) => {
  if (q.url === '/api/play' && q.method === 'POST') {
    const chunks = [];
    for await (const c of q) chunks.push(c);
    try {
      const r = await fetch(`${API}/api/play`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: Buffer.concat(chunks) });
      a.writeHead(r.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      a.end(Buffer.from(await r.arrayBuffer()));
    } catch {
      a.writeHead(503, { 'Content-Type': 'application/json' });
      a.end(JSON.stringify({ error: 'offline' }));
    }
    return;
  }
  const raw = decodeURIComponent((q.url || '/').split('?')[0]);
  let name = raw === '/' ? 'index.html' : raw.replace(/^\/+/, '');
  if (name.endsWith('/')) name += 'index.html';
  else if (!extname(name) && existsSync(join(ROOT, name, 'index.html'))) name += '/index.html';
  const file = name === 'privacy.html' && !existsSync(join(ROOT, name)) ? 'src/web/privacy.html' : normalize(join(ROOT, name));
  if ((name !== 'privacy.html' && !file.startsWith(ROOT)) || !existsSync(file) || !statSync(file).isFile()) {
    a.writeHead(404); a.end(); return;
  }
  a.writeHead(200, {
    'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  a.end(readFileSync(file));
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
