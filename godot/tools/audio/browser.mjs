// Runs a page script in headless Chrome with the original Dustline audio code available.
// The page script is an ES module served at /job.mjs. It imports from /harness.mjs.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';

const HARNESS = `
import { Audio } from '/src/audio.js';
export { Audio };
export { ENGINES, COAST } from '/src/sounds/engines.js';
export function seed(s = 12345) { let a = s >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
seed();
// Builds the original graph inside an OfflineAudioContext.
export async function make(seconds, rate = 48000, save = { sound: true, music: true }) {
  const ctx = new OfflineAudioContext(1, Math.round(seconds * rate), rate);
  window.AudioContext = function () { return ctx; };
  const si = window.setInterval; window.setInterval = () => 0;
  const a = new Audio(save); a.unlock(); window.setInterval = si;
  const ready = () => Object.values(a.sets).every((s) => s.every((l) => l.stretch)) && Object.keys(a.coasts).length === 5 && a.sq && a.sq2 && a.gr;
  while (!ready()) await new Promise((r) => setTimeout(r, 5));
  return a;
}
// A bare synth using the original tone() and hiss(), with no compressor.
export function synth(seconds, rate = 48000) {
  const ctx = new OfflineAudioContext(1, Math.round(seconds * rate), rate);
  const a = new Audio({ sound: true, music: true }); a.ctx = ctx;
  const b = (a.noise = ctx.createBuffer(1, rate * 2, rate)), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  a.sfx = ctx.createGain(); a.sfx.connect(ctx.destination); a.music = a.sfx;
  return a;
}
export async function render(a) { return (await a.ctx.startRendering()).getChannelData(0); }
// Steps an OfflineAudioContext frame by frame, calling fn(t, i) before each frame renders.
export async function drive(a, seconds, fn, fps = 60) {
  const n = Math.floor(seconds * fps) - 1, q = 128 / a.ctx.sampleRate;
  for (let i = 1; i < n; i++) { const t = Math.round(i / fps / q) * q; a.ctx.suspend(t).then(() => { fn(a.ctx.currentTime, i); a.ctx.resume(); }); }
  fn(0, 0); return render(a);
}
export async function put(name, data) {
  const body = data instanceof Float32Array ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : JSON.stringify(data);
  await fetch('/out/' + name, { method: 'POST', body });
}
export async function decode(bytes, rate) { return (await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes.buffer.slice(0))).getChannelData(0); }
`;

function chrome() {
  for (const c of [process.env.CHROME, '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']) if (c && existsSync(c)) return c;
  throw new Error('Chrome not found; set CHROME');
}

export function run(srcDir, jobFile, extra = {}) {
  return new Promise((resolve, reject) => {
    const out = {};
    const profile = mkdtempSync(join(tmpdir(), 'dl-chrome-'));
    let proc;
    const finish = (err) => { proc.kill('SIGKILL'); server.close(); server.closeAllConnections(); setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch {} err ? reject(err) : resolve(out); }, 200); };
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url);
      const send = (type, body) => { res.writeHead(200, { 'content-type': type }); res.end(body); };
      if (req.method === 'POST') {
        const parts = []; req.on('data', (d) => parts.push(d));
        req.on('end', () => {
          const b = Buffer.concat(parts); send('text/plain', 'ok');
          if (url === '/done') finish();
          else if (url === '/fail') finish(new Error(b.toString()));
          else if (url === '/log') console.log(b.toString());
          else { const name = url.slice(5); out[name] = name.endsWith('.json') ? JSON.parse(b.toString()) : new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
        });
        return;
      }
      try {
        if (url === '/') return send('text/html', `<script type="module">try { await import('/job.mjs'); await fetch('/done', { method: 'POST' }); } catch (e) { await fetch('/fail', { method: 'POST', body: String(e.stack || e) }); }</script>`);
        if (url === '/harness.mjs') return send('text/javascript', HARNESS);
        if (url === '/job.mjs') return send('text/javascript', readFileSync(jobFile));
        if (extra[url] !== undefined) return send('application/json', JSON.stringify(extra[url]));
        if (url.startsWith('/src/')) {
          const f = join(srcDir, normalize(url.slice(5)));
          if (f.endsWith('.mp3')) return send('text/javascript', `export default new Uint8Array(await (await fetch('${url.replace('/src/', '/bin/')}')).arrayBuffer());`);
          return send('text/javascript', readFileSync(f));
        }
        if (url.startsWith('/bin/')) return send('audio/mpeg', readFileSync(join(srcDir, normalize(url.slice(5)))));
      } catch (e) { console.error(e.message); }
      res.writeHead(404); res.end();
    });
    server.listen(0, '127.0.0.1', () => {
      proc = spawn(chrome(), ['--headless=new', '--no-sandbox', '--disable-gpu', '--mute-audio', '--no-first-run', `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
    });
  });
}
