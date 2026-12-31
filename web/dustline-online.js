// Browser helpers for the Godot website: the same player store as the JavaScript game, and Google's sign-in button.
(function () {
  const HOME = 'https://dustline-three.vercel.app';
  const SCRIPT = 'https://accounts.google.com/gsi/client';
  let loading = null;
  let pending = null;

  function box() {
    return {
      get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
      set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
      del: (k) => { try { localStorage.removeItem(k); } catch {} },
    };
  }

  function overlay() {
    let el = document.getElementById('dustline-online');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'dustline-online';
    el.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:#23204a;z-index:20;font:15px/1.45 system-ui,sans-serif;color:#23204a';
    el.innerHTML = '<div style="background:#f1f4e6;max-width:520px;width:calc(100% - 24px);padding:20px 24px;border-radius:3px;box-shadow:0 8px 24px rgba(0,0,0,.25)"><div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><h2 style="margin:0;font:700 28px/1.1 \'Big Shoulders Display\',sans-serif">Keep your progress</h2><button type="button" id="dustline-google-done" style="background:#e2452b;color:#fff;border:0;padding:8px 16px;font-weight:700;cursor:pointer">Done</button></div><p>Sign in to save your times, ghosts and garage online, and carry on with them on any phone or laptop. You can also just play: signing in is optional.</p><div id="dustline-google"><p>One moment…</p></div><p style="font-size:14px">Dustline keeps only a scrambled account number, not your name, email or picture. Times already on this device join your account. <a href="privacy.html" target="_blank" rel="noopener">Privacy</a></p></div>';
    document.body.appendChild(el);
    el.querySelector('#dustline-google-done').onclick = () => { hide(); if (window.dustlineGoogleClosed) window.dustlineGoogleClosed(); };
    return el;
  }

  function hide() {
    const el = document.getElementById('dustline-online');
    if (el) el.style.display = 'none';
  }

  function loadScript() {
    if (window.google && window.google.accounts) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((ok, no) => {
      const s = document.createElement('script');
      const fail = () => { loading = null; s.remove(); no(new Error('script')); };
      const t = setTimeout(fail, 15000);
      s.src = SCRIPT; s.async = true;
      s.onload = () => { clearTimeout(t); ok(); };
      s.onerror = () => { clearTimeout(t); fail(); };
      document.head.appendChild(s);
    });
    return loading;
  }

  async function sha256hex(s) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function secret() {
    return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  window.DustlineOnline = {
    home: location.protocol.startsWith('http') ? location.origin : HOME,
    get: (k) => box().get(k),
    set: (k, v) => box().set(k, v),
    del: (k) => box().del(k),
    hideGoogle: hide,
    share: async (code) => {
      const text = `Race me in Dustline. Group code ${code}`;
      const url = `${location.protocol === 'https:' ? location.origin : HOME}/?join=${code}`;
      try {
        if (navigator.share) { await navigator.share({ text, url }); return 'Shared'; }
        await navigator.clipboard.writeText(`${text}: ${url}`);
        return 'Copied';
      } catch (e) {
        if (e && e.name === 'AbortError') return '';
        return 'Send the code';
      }
    },
    showGoogle: async (clientId) => {
      const el = overlay();
      el.style.display = 'flex';
      const put = (h) => { const g = document.getElementById('dustline-google'); if (g) g.innerHTML = h; };
      try {
        const nonce = secret();
        const hashed = await sha256hex(nonce);
        await loadScript();
        put('');
        const boxEl = document.getElementById('dustline-google');
        const G = window.google.accounts.id;
        G.initialize({
          client_id: clientId,
          nonce: hashed,
          callback: (r) => { hide(); if (window.dustlineGoogleGot) window.dustlineGoogleGot(r.credential, nonce); },
          use_fedcm_for_button: true,
        });
        G.renderButton(boxEl, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular' });
      } catch (e) {
        put('<p style="color:#b3261a">Google\'s sign-in could not load. A blocker or the connection may be stopping it.</p>');
      }
    },
  };
}());
