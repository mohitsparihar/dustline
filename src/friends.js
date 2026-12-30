// Friends: nickname, groups, leaderboards and racing somebody's ghost. Screens only; online.js does the talking.
import { Online } from './online.js';
const SITE = 'https://dustline-three.vercel.app';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const WHY = { taken: 'Another player has that name. Try a different one.', 'sign in': 'Sign in first.', offline: 'No connection to the leaderboards. Check your internet and try again.', off: 'The leaderboards are not switched on yet.', name: 'Use 2 to 16 letters or numbers.', group: 'No group has that code. Check it with your friend.', full: 'That group is full.', 'too many groups': 'You can be in 10 groups. Leave one first.', 'slow down': 'That was a lot of tries. Wait a while, then try again.', busy: 'Still checking your last run. Try again in a moment.', player: 'This phone\'s player was deleted. Pick a nickname to start again.', ghost: 'That run is no longer there.', stage: 'This road has changed. Reload the game to get the new one.', car: 'This car is no longer available.', version: 'The leaderboards use a different version of the game. Update or reload it to send times.' };
const why = (e) => WHY[e.code] || 'Something went wrong. Try again.';
export class Friends {
  constructor(game) { this.g = game; this.net = new Online({ changed: () => this.changed() }); this.show = 'times'; this.rival = null; this.want = 0; this.code = ''; addEventListener('online', () => this.net.flush()); }
  open(code) { this.net.flush(); if (code) { this.code = code.slice(0, 12); this.home(); try { history.replaceState(null, '', location.pathname); } catch {} } }
  sheet(html) { this.g.openSheet('friends', html); }
  is(view) { return this.g.sheet() === 'friends' && this.view === view; }
  head(title, back) { return `<div class="tabs"><h2>${title}</h2>${back ? `<button class="plain" data-fr="${back[0]}">${back[1]}</button>` : ''}<button class="go" data-act="close">Done</button></div>`; }
  field(id, label, value, act, button, more = '') { return `<form class="ask" data-form="${act}"><label for="${id}">${label}</label><div><input id="${id}" value="${esc(value)}" maxlength="16" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" ${more}><button class="plain" type="button" data-fr="${act}">${button}</button></div></form>`; }
  // ---- Nickname and groups
  home(problem = '') {
    this.view = 'home'; const { me } = this.net, bad = problem ? `<p class="bad" role="alert">${esc(problem)}</p>` : '';
    if (!this.net.ready) this.sheet(`${this.head('Race your friends')}<p>Share a code with friends to see each other's times and race their ghosts. No email or password.</p>${bad}<div class="row"><button class="plain" data-fr="signin">Sign in with Google to keep your progress</button></div>${this.field('fr-name', 'Your nickname', '', 'start', 'Start', 'placeholder="2 to 16 letters"')}<p class="hint">Friends in your groups see your nickname, times, drift points and ghost. Your best runs are sent to the game's server to be checked. Your player lives on this phone only: clearing the browser's data loses it.</p>`);
    else this.sheet(`${this.head(esc(me.name))}${bad}${me.groups.length ? me.groups.map((g) => `<div class="set group"><span><strong>${esc(g.name)}</strong> ${g.count} ${g.count === 1 ? 'driver' : 'drivers'}</span><b class="code">${esc(g.code)}</b><span class="acts"><button class="plain" data-fr="share" data-code="${esc(g.code)}">Share</button><button class="plain" data-fr="leave" data-code="${esc(g.code)}">Leave</button></span></div>`).join('') : '<p>Start a group and share its code, or type the code a friend sent you.</p>'}<div class="asks">${this.field('fr-join', 'Join with a code', this.code, 'join', 'Join', 'autocapitalize="characters" placeholder="Like RALLY7"')}${this.field('fr-make', 'Start a new group', '', 'make', 'Start group', 'placeholder="Group name"')}${this.field('fr-again', 'Change your nickname', me.name, 'rename', 'Change')}</div>${this.waiting()}${me.google ? '' : '<p class="hint">Your player lives on this device only. Sign in with Google to keep it safe and use it anywhere.</p>'}<div class="row">${me.google ? '' : '<button class="plain" data-fr="signin">Sign in with Google</button>'}<button class="plain" data-fr="forget">Delete my player and times</button></div>`);
    for (const f of document.querySelectorAll('[data-form]')) f.addEventListener('submit', (e) => { e.preventDefault(); this.press(f.querySelector('[data-fr]')); });
    if (this.net.ready && !problem && !this.fresh) { this.fresh = true; this.net.refresh().then(() => { if (this.is('home') && !this.typing()) this.home(); }, (e) => { if (e.code === 'player' && this.is('home')) this.home(why(e)); }); setTimeout(() => (this.fresh = false), 5000); }
  }
  typing() { return document.activeElement && document.activeElement.tagName === 'INPUT'; }
  waiting() { const n = this.net.wait.length; return n ? `<p class="hint">${n === 1 ? 'One run is' : `${n} runs are`} waiting to be sent.</p>` : ''; }
  async press(b) {
    const a = b.dataset.fr, val = (id) => document.getElementById(id).value, code = b.dataset.code, text = b.textContent;
    if (a === 'home') return this.home(); if (a === 'signin') return this.g.account(); if (a === 'show') { this.show = b.dataset.v; return this.board(this.stage); } if (a === 'again') return this.board(this.stage); if (a === 'group') { this.net.me.group = b.dataset.v; this.net.keep(); return this.board(this.stage); }
    if (a === 'share') return this.share(code, b); if (a === 'race') return this.race(b.dataset.id, b);
    if ((a === 'leave' || a === 'forget') && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = a === 'leave' ? 'Leave group?' : 'Delete for good? This cannot be undone'; setTimeout(() => { delete b.dataset.sure; b.textContent = text; }, 4000); return; }
    if (this.working) return; this.working = true; b.disabled = true; b.textContent = 'Wait…'; let bad = '';
    try { if (a === 'start') { await this.net.start(val('fr-name')); if (this.code) await this.net.join(this.code).then(() => (this.code = '')); } else if (a === 'rename') await this.net.rename(val('fr-again')); else if (a === 'join') { this.code = val('fr-join'); await this.net.join(this.code); this.code = ''; } else if (a === 'make') await this.net.make(val('fr-make')); else if (a === 'leave') await this.net.leave(code); else if (a === 'forget') { await this.net.forget(); this.rival = null; this.g.signed(); } } catch (e) { bad = why(e); }
    this.working = false; if (this.is('home')) this.home(bad);
  }
  async share(code, b) {
    const text = `Race me in Dustline. Group code ${code}`, url = `${location.protocol === 'https:' ? location.origin : SITE}/?join=${code}`, old = b.textContent;
    try { if (navigator.share) return await navigator.share({ text, url }); await navigator.clipboard.writeText(`${text}: ${url}`); b.textContent = 'Copied'; } catch (e) { if (e && e.name === 'AbortError') return; b.textContent = 'Send the code'; } setTimeout(() => (b.textContent = old), 2000);
  }
  // ---- Leaderboard of one stage
  async board(stage, quiet = false) {
    const { g, net } = this, how = g.handling(), st = g.stages.find((s) => s.id === stage); if (!net.ready || !net.me.groups.length) return this.home();
    this.view = 'board'; this.stage = stage; const seg = (k, now, l) => `<div class="seg">${l.map(([v, n]) => `<button data-fr="${k}" data-v="${esc(v)}" aria-pressed="${v === now}">${esc(n)}</button>`).join('')}</div>`;
    const draw = (body) => this.sheet(`${this.head(st.name, ['home', 'Groups'])}<div class="picks">${seg('show', this.show, [['times', 'Best times'], ['drifts', 'Drift points']])}${net.me.groups.length > 1 ? seg('group', net.me.group, net.me.groups.map((q) => [q.code, q.name])) : `<strong>${esc(net.me.groups[0].name)}</strong>`}</div>${body}`);
    if (how === 'legacy') return draw('<p>Legacy times stay on this phone. Choose Rally, Arcade or Pro in Settings to race your friends.</p>');
    const mine = ++this.want; if (!quiet) draw('<p>Getting times…</p>'); await net.flush(); let r; try { r = await net.board(stage, how); } catch (e) { if (mine === this.want && this.is('board')) { if (e.code === 'player') return this.home(why(e)); draw(`<p class="bad" role="alert">${why(e)}</p><div class="row"><button class="plain" data-fr="again">Try again</button></div>`); } return; }
    if (mine !== this.want || !this.is('board')) return; const l = r[this.show], t = this.show === 'times';
    draw(l.length ? `<table class="ranks"><caption>${g.presets[how].name} handling</caption>${l.map((q, i) => `<tr class="${q.id === net.me.id ? 'mine' : ''}"><td>${i + 1}</td><th scope="row">${esc(q.name)}<small>${g.cars[q.car] ? `${esc(g.cars[q.car].name)}, ${g.cardata[q.car].bhp[q.tune]} bhp` : 'A new car'}</small></th><td><b>${t ? g.fmt(q.t, 2) : g.num(q.points)}</b></td>${t ? `<td><button class="plain" data-fr="race" data-id="${q.id}">Race</button></td>` : ''}</tr>`).join('')}</table>${this.waiting()}` : `<p>Nobody in this group has ${t ? 'a time' : 'drift points'} here in ${g.presets[how].name} yet. Finish the stage to be first.</p>${this.waiting()}<p class="hint">Times set before leaderboards arrived have no recording to check, so they need driving again.</p>`);
    this.rows = r;
  }
  // ---- Racing a ghost
  async race(id, b) {
    if (this.working) return; const stage = this.stage, preset = this.g.handling(), row = this.rows && this.rows.times.find((q) => q.id === id), was = b.textContent; if (!row) return; this.working = true; b.textContent = 'Wait…';
    try { const r = await this.net.ghost(stage, preset, id); this.rival = { ...r, stage, preset, id, name: id === this.net.me.id ? 'yourself' : row.name }; this.working = false; this.want++; this.g.drive(stage); } catch (e) { this.working = false; b.textContent = was; const p = document.querySelector('.ranks'); if (p) p.insertAdjacentHTML('beforebegin', `<p class="bad" role="alert">${why(e)}</p>`); }
  }
  rivalFor(stage, preset) { const r = this.rival; return r && r.stage === stage && r.preset === preset ? r : null; }
  rivalHTML() { const r = this.rival; return r ? `<p><strong>Racing ${esc(r.name)}: ${this.g.fmt(r.t, 2)} in ${this.g.cars[r.car] ? `the ${esc(this.g.cars[r.car].name)}` : 'a new car'}</strong></p>` : ''; }
  drop() { this.rival = null; }
  // ---- After the finish
  finished(run, car) { this.added = this.net.add(run, car); if (this.added) this.net.flush(); }
  changed() { if (this.is('home') && !this.typing() && !this.working) this.home(); }
  async standing(run) {
    const { g, net } = this, el = document.getElementById('standing'), put = (h) => { if (el.isConnected) el.innerHTML = h; }; if (!el || run.preset === 'legacy' || run.auto && run.tried) return;
    if (!net.ready || !net.me.groups.length) return put('<p><button class="plain" data-fr="home">Race your friends</button></p>');
    put('<p>Checking your run…</p>'); await net.flush(); const stage = run.stage.id, waits = net.wait.some((r) => r.stage === stage && r.preset === run.preset);
    if (waits) return put(`<p>${net.note === 'offline' ? 'No connection. This run will be sent when you are back online.' : why({ code: net.note })}</p>`);
    if (net.note) return put(`<p>${net.note === 'version' ? why({ code: 'version' }) : 'This run could not be checked, so it is not on the leaderboard.'}</p>`);
    try { const r = await net.board(stage, run.preset), i = r.times.findIndex((q) => q.id === net.me.id), up = r.times[i - 1], group = net.me.groups.find((q) => q.code === net.me.group); this.rows = r; this.stage = stage; if (i < 0) return put('');
      put(`<p><strong>${r.times.length > 1 ? `${nth(i + 1)} of ${r.times.length}` : 'First time'} in ${esc(group.name)}.</strong> ${up ? `${esc(up.name)} is ${(r.times[i].t - up.t).toFixed(2)} s ahead.` : r.times.length > 1 ? 'Everyone is chasing you.' : 'Share your group code so friends can chase you.'}</p><div class="acts">${up && !(this.rival && this.rival.id === up.id && this.rival.t === up.t) ? `<button class="plain" data-fr="race" data-id="${up.id}">Race ${esc(up.name)}</button>` : ''}<button class="plain" data-fr="again">Leaderboard</button></div>`); } catch (e) { put(`<p>${why(e)}</p>`); }
  }
}
