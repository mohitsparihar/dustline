import { build, context } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';
mkdirSync('dist', { recursive: true }); cpSync('src/index.html', 'dist/index.html');
const o = { entryPoints: { game: 'src/main.js' }, bundle: true, format: 'iife', target: 'chrome90', outdir: 'dist', minify: true, loader: { '.wav': 'binary' } };
const css = { entryPoints: ['src/game.css'], bundle: true, minify: true, outdir: 'dist', loader: { '.woff2': 'dataurl' } };
await build(css);
if (process.argv.includes('--serve')) { const c = await context(o); const s = await c.serve({ servedir: 'dist', port: 5178 }); console.log('http://localhost:' + s.port); } else await build(o);
