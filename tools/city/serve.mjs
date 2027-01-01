// Serves the exported city: node tools/city/serve.mjs [folder] then open http://localhost:5190
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
const ROOT = resolve(process.argv[2] || 'godot/build/namma'), PORT = +process.env.PORT || 5190;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.pck': 'application/octet-stream', '.png': 'image/png' };
createServer((q, a) => {
  let f; try { f = resolve(join(ROOT, decodeURIComponent(q.url.split('?')[0]))); } catch { a.writeHead(400); return a.end(); }
  if (f === ROOT) f = join(ROOT, 'index.html');
  if (!f.startsWith(ROOT + sep) || !existsSync(f) || !statSync(f).isFile()) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream', 'Content-Length': statSync(f).size, 'Cache-Control': 'no-cache', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
  createReadStream(f).pipe(a);
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
