// Talks to the score server. Everything works without it: runs wait here until there is a connection and a nickname.
import { RULES } from './run.js';
import { packInputs, unpackGhost } from './packing.js';
import { CARS } from './physics.js';
const HOME = 'https://dustline-three.vercel.app', ME = 'dustline.online', WAIT = 'dustline.waiting', MOST = 20;
export class Online {
  constructor({ box = localStorage, get = (...a) => fetch(...a), base = location.protocol.startsWith('http') ? location.origin : HOME, changed = () => {} } = {}) {
    Object.assign(this, { box, get, base, changed }); const read = (k, d) => { try { return JSON.parse(box.getItem(k)) || d; } catch { return d; } };
    this.me = read(ME, {}); this.me.groups ||= []; this.me.sent ||= {}; if (this.me.rules !== RULES) { this.me.sent = {}; this.me.rules = RULES; } this.wait = read(WAIT, []).filter((r) => r.rules === RULES); this.note = '';
  }
  get ready() { return !!this.me.id; }
  keep() {
    try { this.box.setItem(ME, JSON.stringify(this.me)); } catch {}
    for (;;) try { if (this.wait.length) this.box.setItem(WAIT, JSON.stringify(this.wait)); else this.box.removeItem(WAIT); return; } catch { if (!this.wait.length) return; this.wait.shift(); } // storage full: let the oldest go
  }
  // Fails with .code: 'offline' when nothing useful came back, otherwise the server's own word.
  async ask(op, more = {}, sign = true) {
    const used = this.me.secret, stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000), fail = (code) => Object.assign(new Error(code), { code }); let r, body;
    try { r = await this.get(`${this.base}/api/play`, { method: 'POST', body: JSON.stringify({ op, ...(sign ? { id: this.me.id, secret: this.me.secret } : {}), ...more }), signal: stop.signal }); body = await r.json(); } catch { throw fail('offline'); } finally { clearTimeout(timer); }
    if (r.ok) return body; const code = (body && body.error) || 'offline';
    if (code === 'player' && r.status === 401 && used === this.me.secret) { this.me = { groups: [], sent: {}, rules: RULES }; this.keep(); } throw fail(r.status >= 500 && code !== 'off' ? 'offline' : code);
  }
  async start(name) { const r = await this.ask('start', { name }, false); Object.assign(this.me, r); this.keep(); this.flush(); }
  // Signs this device in. proof: Google's note, or the ticket the app was handed. The nickname player here, if any, joins the account.
  async login(proof) { while (this.busy) await this.busy; const had = this.ready && !this.me.google, r = await this.ask('login', { ...(had ? { id: this.me.id, secret: this.me.secret } : {}), ...proof }, false); this.me = { groups: r.groups, sent: {}, rules: RULES, id: r.id, secret: r.secret, name: r.name, google: true, group: r.groups[0] && r.groups[0].code }; this.keep(); this.flush(); }
  async logout() { await this.ask('logout'); this.me = { groups: [], sent: {}, rules: RULES }; this.wait = []; this.keep(); }
  async rename(name) { this.me.name = (await this.ask('rename', { name })).name; this.keep(); }
  took(r) { this.me.groups = r.groups; if (r.code) this.me.group = r.code; if (!r.groups.some((g) => g.code === this.me.group)) this.me.group = r.groups[0] && r.groups[0].code; this.keep(); }
  async refresh() { this.took(await this.ask('me')); }
  async make(name) { this.took(await this.ask('make', { name })); }
  async join(code) { this.took(await this.ask('join', { code })); }
  async leave(code) { this.took(await this.ask('leave', { code })); }
  async forget() { await this.ask('forget'); this.me = { groups: [], sent: {}, rules: RULES }; this.wait = []; this.keep(); }
  board(stage, preset, code = this.me.group) { return this.ask('board', { code, stage, preset, cars: CARS.length }); }
  async ghost(stage, preset, player) { const r = await this.ask('ghost', { code: this.me.group, stage, preset, player, cars: CARS.length }); return { ...r, g: unpackGhost(r.g) }; }
  // Keeps a finished run for sending if it beats what the server has and what is already waiting.
  add(run, car) {
    const o = { rules: RULES, stage: run.track.stage.id, preset: run.preset, car, tune: run.car.tune, assist: Math.round(run.assist0 * 10), t: +run.t.toFixed(3), points: run.drift.total }; if (o.preset === 'legacy') return false;
    const same = (r) => r.stage === o.stage && r.preset === o.preset, had = [this.me.sent[`${o.stage}.${o.preset}`], ...this.wait.filter(same)].filter(Boolean);
    if (had.length && had.some((r) => r.t <= o.t) && had.some((r) => r.points >= o.points)) return false;
    this.wait = this.wait.filter((r) => !(same(r) && r.t >= o.t && r.points <= o.points)); this.wait.push({ ...o, notes: run.notes, log: packInputs(run.log) }); while (this.wait.length > MOST) this.wait.shift(); this.keep(); return true;
  }
  flush() { return (this.busy ||= this.send().finally(() => { this.busy = null; this.changed(); })); }
  async send() {
    this.note = ''; while (this.ready && this.wait.length) {
      const run = this.wait[0]; try { const r = await this.ask('run', { run }); this.me.sent[`${run.stage}.${run.preset}`] = r.best; } catch (e) { this.note = e.code; if (['offline', 'off', 'slow down', 'busy', 'player'].includes(e.code)) return; } // wait and try again later
      this.wait = this.wait.filter((r) => r !== run); this.keep(); // taken, or refused for good
    }
  }
}
