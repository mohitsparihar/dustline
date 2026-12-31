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
};
const PORT = +process.env.PORT || 5178;

createServer((q, a) => {
  const raw = decodeURIComponent((q.url || '/').split('?')[0]);
  const name = raw === '/' ? 'index.html' : raw.replace(/^\/+/, '');
  const file = normalize(join(ROOT, name));
  if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) {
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
