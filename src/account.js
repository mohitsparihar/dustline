// Signing in with Google, so progress follows the player. Always optional. Google's script is fetched only when somebody opens the
// sign-in screen. The app cannot show Google's page itself (Google does not allow it), so it borrows the phone's browser.
import { Sync, wipe } from './progress.js'; import { esc } from './friends.js';
const SCRIPT = 'https://accounts.google.com/gsi/client', WORD = 'dustline.word', SITE = 'https://dustline-three.vercel.app';
const NONAME = /^Driver \d{4,6}$/; // the stand-in a new account gets until its player picks a name
const WHY = { taken: 'Another player has that name. Try a different one.', name: 'Use 2 to 16 letters or numbers.', offline: 'No connection. Check your internet and try again.', off: 'Signing in is not switched on yet.', google: 'That sign-in did not work or took too long. Try again.', script: 'Google\'s sign-in could not load. A blocker or the connection may be stopping it.', 'slow down': 'That was a lot of tries. Wait a while, then try again.', player: 'You have been signed out here. Sign in again to keep saving.', unsaved: 'Your latest progress is not saved yet. Connect to the internet, then sign out.' }, why = (e) => WHY[e.code] || 'Something went wrong. Try again.';
const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
const scramble = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');
export class Account {
  // game: { net, save, store, openSheet, sheet(), changed(names) }
  constructor(game) { this.g = game; this.net = game.net; this.sync = new Sync(game.save, game.net, game.store, (l) => game.changed(l)); this.app = window.DustlineTilt && window.DustlineTilt.signIn ? window.DustlineTilt : null; addEventListener('online', () => this.sync.run()); }
  get signed() { return !!this.net.me.google; }
  // app: set when this page was opened by the Android app to sign in there. ticket: the app has just been handed one back.
  open(app, ticket) { if (/^[a-f0-9]{64}$/.test(app || '')) { this.forApp = app; document.body.classList.add('signing'); /* browsers open upright, so no "turn your phone" cover here */ try { history.replaceState(null, '', location.pathname); } catch {} return this.home(); } if (ticket) return this.back(ticket); this.sync.run(); this.label(); }
  label() { const b = document.getElementById('account-open'); if (b) b.textContent = this.signed ? 'Account' : 'Sign in'; }
  is() { return this.g.sheet() === 'account'; }
  ready() { const f = document.getElementById('nameform'); if (f) f.addEventListener('submit', (e) => { e.preventDefault(); this.press(f.querySelector('[data-ac]')); }); }
  draw(body, title) { this.g.openSheet('account', `<div class="tabs"><h2>${title ? title : this.forApp ? 'Sign in for the app' : this.signed ? 'Your account' : 'Keep your progress'}</h2><button class="go" data-act="close">Done</button></div>${body}`); }
  async home(problem = '') {
    this.label(); const bad = problem ? `<p class="bad" role="alert">${esc(problem)}</p>` : '';
    if (this.signed && !this.forApp) {
      const ask = NONAME.test(this.net.me.name), form = `<form class="ask" id="nameform"><label for="ac-name">${ask ? 'Your name in the game' : 'Change your name'}</label><div><input id="ac-name" value="${ask ? '' : esc(this.net.me.name)}" maxlength="16" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="2 to 16 letters"><button class="${ask ? 'go' : 'plain'}" type="button" data-ac="name">${ask ? 'Save' : 'Change'}</button></div></form>`;
      if (ask) { this.draw(`<p><strong>You are signed in.</strong> Pick a name for the leaderboards. Friends in your groups see it, and no other player can have the same one.</p>${bad}${form}<p class="hint">You can change it later. Until you pick one, you are ${esc(this.net.me.name)}.</p>`, 'Choose your name'); this.ready(); this.sync.run(); return; }
      this.draw(`${bad}<p><strong>Signed in with Google as ${esc(this.net.me.name)}.</strong> Your best times, ghosts, drift points and garage are saved online. Sign in on another device to carry on there.</p><p id="saved" role="status">Saving…</p>${form}<div class="row"><button class="plain" data-ac="friends">Friends</button><button class="plain" data-ac="out">Sign out</button></div><p class="hint">Signing out removes your times from this device. They stay in your account.</p>`);
      this.ready(); const ok = await this.sync.run(), p = document.getElementById('saved'); if (!this.signed) { if (this.is()) this.home(WHY.player); return; } if (p) p.textContent = ok ? 'Everything is saved.' : 'Not saved yet. It will be when you are back online.'; return;
    }
    const say = this.forApp ? '<p>You came here from the Dustline app. Choose your Google account, then go back to the app. If you did not open this from the app, close this page.</p>' : '<p>Sign in to save your times, ghosts and garage online, and carry on with them on any phone or laptop. You can also just play: signing in is optional.</p>';
    this.draw(`${bad}${say}<div id="google"><p>One moment…</p></div><p class="hint">Dustline keeps only a scrambled account number, not your name, email or picture. Times already on this device join your account. <a href="${this.app ? SITE + '/' : ''}privacy.html" target="_blank" rel="noopener">Privacy</a></p>`);
    const mine = (this.turn = (this.turn || 0) + 1), put = (h) => { const e = document.getElementById('google'); if (e && mine === this.turn && this.is()) e.innerHTML = h; return e; };
    try {
      const { google } = await this.net.ask('hello', {}, false); if (!google) throw { code: 'off' };
      if (this.app) return put('<button class="go" data-ac="app">Sign in with Google</button><p class="hint">This opens your browser, then brings you back.</p>');
      const nonce = secret(), hashed = await scramble(nonce); await this.script(); const box = put(''); if (!box || mine !== this.turn) return;
      const G = window.google.accounts.id; G.initialize({ client_id: google, nonce: hashed, callback: (r) => this.got(r.credential, nonce), use_fedcm_for_button: true }); G.renderButton(box, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular' });
    } catch (e) { put(`<p class="bad" role="alert">${why(e)}</p>${e.code === 'off' ? '' : '<button class="plain" data-ac="again">Try again</button>'}`); }
  }
  script() {
    if (window.google && window.google.accounts) return Promise.resolve(); return (this.loading ||= new Promise((ok, no) => { const s = document.createElement('script'), fail = () => { this.loading = null; s.remove(); no({ code: 'script' }); }, t = setTimeout(fail, 15000); s.src = SCRIPT; s.async = true; s.onload = () => { clearTimeout(t); ok(); }; s.onerror = () => { clearTimeout(t); fail(); }; document.head.append(s); }));
  }
  async got(token, nonce) {
    if (this.working) return; this.working = true; const e = document.getElementById('google'); if (e) e.innerHTML = '<p>Signing in…</p>'; let bad = '';
    try { if (this.forApp) { const { ticket } = await this.net.ask('ticket', { token, nonce, challenge: this.forApp }, false); if (/^[a-f0-9]{48}$/.test(ticket)) { const to = `dustline://signin?ticket=${ticket}`; this.draw(`<p><strong>You are signed in.</strong> Go back to the app to finish.</p><div class="row"><a class="go" href="${to}">Back to Dustline</a></div>`); location.href = to; } return; }
      await this.net.login({ token, nonce }); } catch (x) { bad = why(x); } finally { this.working = false; } if (this.is()) this.home(bad); else { this.label(); this.sync.run(); }
  }
  // Back in the app with a ticket. It only works together with the word this app made before it left.
  async back(ticket) { let word = null; try { word = localStorage.getItem(WORD); localStorage.removeItem(WORD); } catch {} if (!word || !/^[a-f0-9]{48}$/.test(ticket)) return; this.draw('<p>Signing in…</p>'); let bad = ''; try { await this.net.login({ ticket, word }); } catch (e) { bad = why(e); } this.home(bad); }
  async press(b) {
    const a = b.dataset.ac; if (a === 'again') return this.home(); if (a === 'friends') return this.g.friends();
    if (a === 'app') { const word = secret(); try { localStorage.setItem(WORD, word); } catch {} this.app.signIn(this.app.hash(word)); return; }
    if (a === 'name') { if (this.working) return; const v = document.getElementById('ac-name').value, was = b.textContent; this.working = true; b.disabled = true; b.textContent = 'Wait…'; let bad = ''; try { await this.net.rename(v); } catch (e) { bad = why(e); } this.working = false; if (!this.is()) return; if (!bad) return this.home(); b.disabled = false; b.textContent = was; let p = document.getElementById('namebad'); if (!p) { p = document.createElement('p'); p.id = 'namebad'; p.className = 'bad'; p.setAttribute('role', 'alert'); document.getElementById('nameform').after(p); } p.textContent = bad; return; } // what was typed stays, so it is easy to alter
    if (a === 'out') { if (this.working) return; this.working = true; b.disabled = true; b.textContent = 'Saving…'; let bad = ''; const ok = await this.sync.run(); if (!ok && this.signed) bad = WHY.unsaved; else { try { if (this.signed) await this.net.logout(); wipe(this.g.save); this.g.store(); this.g.changed(['out']); } catch (e) { bad = why(e); } } this.working = false; this.home(bad); }
  }
}
