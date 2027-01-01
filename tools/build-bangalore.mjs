// Bundle the Bengaluru first draft beside Dustline. Does not touch the Godot website files.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';

const out = process.argv.find((a) => !a.startsWith('-') && a !== process.argv[0] && a !== process.argv[1]) || 'dist/bangalore';
mkdirSync(out, { recursive: true });
cpSync('src/bangalore/index.html', join(out, 'index.html'));
cpSync('src/bangalore/style.css', join(out, 'style.css'));
await build({
  entryPoints: ['src/bangalore/main.js'],
  bundle: true,
  format: 'iife',
  target: ['chrome90', 'safari15'],
  outfile: join(out, 'bangalore.js'),
  minify: true,
});

if (process.argv.includes('--serve')) {
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
  const port = +process.env.PORT || 5180;
  createServer((q, a) => {
    const name = (q.url || '/').split('?')[0];
    const file = join(out, name === '/' ? 'index.html' : name.replace(/^\/+/, ''));
    if (!file.startsWith(out) || !existsSync(file)) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    a.end(readFileSync(file));
  }).listen(port, () => console.log(`http://localhost:${port}`));
}
