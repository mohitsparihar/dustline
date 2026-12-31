// Usage: DUSTLINE=/path/to/dustline OUT=/tmp/bake node tools/bake/run.mjs [all | cars | stages | courses | <id> ...]
// Needs `npm install` in the Dustline checkout, Chrome and playwright-core.
// Extra roads and cars live in tools/bake/roads (index.list gives their order; fetch-content.mjs refreshes it).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const SRC = path.resolve(process.env.DUSTLINE), OUT = path.resolve(process.env.OUT || 'bake-out');
const here = path.dirname(new URL(import.meta.url).pathname);
const req = createRequire(SRC + '/');
const { build } = req('esbuild');
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
fs.mkdirSync(OUT, { recursive: true });
const dir = process.env.ROADS || here + '/roads';
const list = fs.existsSync(dir + '/index.list') ? JSON.parse(fs.readFileSync(dir + '/index.list', 'utf8')) : [];
const extra = list.map((p) => ({ ...p, data: JSON.parse(fs.readFileSync(`${dir}/${p.id}.json`, 'utf8')) }));
const font = (f, w) => fs.readFileSync(`${SRC}/node_modules/@fontsource/${f}/files/${f}-latin-${w}-normal.woff2`).toString('base64');
const js = (await build({ entryPoints: [here + '/bake.js'], bundle: true, write: false, format: 'iife', alias: { SRC: SRC + '/src' }, nodePaths: [SRC + '/node_modules'], logLevel: 'error' })).outputFiles[0].text;
const html = `<style>@font-face{font-family:"Big Shoulders Display";font-weight:900;src:url(data:font/woff2;base64,${font('big-shoulders-display', 900)})}@font-face{font-family:Overpass;font-weight:800;src:url(data:font/woff2;base64,${font('overpass', 800)})}</style><script src="/b.js"></script>`;
const srv = createServer((q, r) => {
  if (q.method === 'POST') { const ch = []; q.on('data', (d) => ch.push(d)); q.on('end', () => { fs.writeFileSync(path.join(OUT, path.basename(q.url)), Buffer.concat(ch)); r.end('ok'); }); return; }
  r.setHeader('content-type', q.url === '/b.js' ? 'text/javascript' : 'text/html'); r.end(q.url === '/b.js' ? js : html);
}).listen(0);
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome' });
const page = async () => { const p = await b.newPage(); p.on('pageerror', (e) => { console.log(e); process.exitCode = 1; }); await p.goto(`http://localhost:${srv.address().port}/`); if (process.env.KEEP_PACE) await p.evaluate(() => { window.keepPace = true; }); p.all = await p.evaluate((e) => window.setup(e), extra); return p; };
const first = await page(), all = first.all;
const args = process.argv.slice(2); if (!args.length) args.push('all');
const todo = ['catalogue', ...args.flatMap((a) => (a === 'all' ? [...all.cars, ...all.stages, ...all.courses] : all[a] || [a]))];
fs.writeFileSync(OUT + '/list.txt', todo.slice(1).filter((w) => w !== 'catalogue').join(' '));
const work = async (p) => { while (todo.length) { const w = todo.shift(); console.log(w, JSON.stringify(await p.evaluate((w) => window.bake(w), w))); } };
const n = Math.min(+(process.env.JOBS || 2), todo.length);
await Promise.all([first, ...(await Promise.all(Array.from({ length: n - 1 }, page)))].map(work));
await b.close(); srv.close();
