// Core: login, profiles, navigation, realtime channel, helpers
const C = window.US_CONFIG;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// running inside the iPhone app (Capacitor) or in a browser?
const NATIVE = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
const P = NATIVE ? Capacitor.Plugins : {};

const U = (window.U = {
  sb: null, uid: null, me: null, partner: null, chan: null, online: false, partnerTyping: false,
  handlers: {}, screens: {}, tab: 'home', unread: 0, mediaCache: {},

  // themes: each phone keeps its own choice (localStorage 'us_theme'); 'us' is the black-and-star look of the icon
  THEMES: [['us', 1, '#000', '#fff'], ['auto', 0, 'linear-gradient(135deg,#f2f2f7 50%,#000 50%)', '#007aff'], ['light', 0, '#f2f2f7', '#007aff'], ['dark', 1, '#1c1c1e', '#0a84ff'], ['midnight', 1, '#0b1330', '#5aa9ff'], ['plum', 1, '#1d0f24', '#e36bff'], ['rose', 0, '#fff0f5', '#ff2d78'], ['lavender', 0, '#f3efff', '#7c4dff'], ['sand', 0, '#f7f0e6', '#c27a2c'], ['mint', 0, '#ecf8f3', '#14a37f']],
  theme() { try { return localStorage.getItem('us_theme') || 'us'; } catch (e) { return 'us'; } },
  applyTheme(id) {
    id = id || this.theme();
    const th = this.THEMES.find((x) => x[0] === id) || this.THEMES[0];
    const dark = th[1] || (id === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.th = id; document.documentElement.classList.toggle('th-dark', !!dark);
    document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || (dark ? '#000' : '#f2f2f7')));
    this._dark = !!dark; this.bars();
  },
  // the iPhone's clock, battery and keyboard follow the app's theme, not the phone's (white clock on a black app).
  // bars(true): a screen that is always dark, like Ludo or a call
  bars(dark) {
    if (!NATIVE) return; const style = dark || this._dark || (window.Calls && Calls.cur) ? 'DARK' : 'LIGHT';
    try { if (P.StatusBar) P.StatusBar.setStyle({ style }).catch(() => {}); if (P.Keyboard) P.Keyboard.setStyle({ style }).catch(() => {}); } catch (e) {}
  },
  themeSheet() {
    const cur = this.theme();
    this.sheet(`<h3>${t('theme')}</h3><div class="th-grid">${this.THEMES.map(([id, , bg, ac]) => `<button class="th-sw ${id === cur ? 'on' : ''}" data-th="${id}"><span class="th-prev" style="background:${bg}"><i style="background:${ac}"></i><i style="background:${ac};opacity:.5"></i>${id === 'us' ? '<b>✦</b>' : ''}</span><span>${t('th_' + id)}</span></button>`).join('')}</div>`, (sh, close) => {
      sh.querySelectorAll('[data-th]').forEach((b) => (b.onclick = () => {
        try { localStorage.setItem('us_theme', b.dataset.th); } catch (e) {}
        this.applyTheme(b.dataset.th); sh.querySelectorAll('.th-sw').forEach((x) => x.classList.toggle('on', x === b)); this.haptic && this.haptic('light');
        setTimeout(() => { close(); if (this.tab === 'profile') this.go('profile'); }, 250);
      }));
    });
  },
  partnerName() { return (this.me && this.me.partner_nick) || (this.partner && this.partner.name) || '…'; },

  // ---------- start ----------
  async start() {
    this.sb = supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
    if (NATIVE) this.nativeSetup();
    else if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
      navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.open) this.go(e.data.open); });
    }
    this.applyTheme(); try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.theme() === 'auto' && this.applyTheme()); } catch (e) {}
    addEventListener('online', () => { this.netPill(); if (this._off) location.reload(); else if (this.uid) { this.connect(); this.emitLocal('resume'); this.refreshUnread(); } });
    addEventListener('offline', () => this.netPill());
    this.photoGuard();
    // sound stops when the phone locks or a call comes in: wake it with the next touch
    addEventListener('pointerdown', () => this._ac && this._ac.state !== 'running' && this.ac(), { passive: true });
    // a saved login opens the app; with no internet it says so, and never falls back to the login page
    const slow = setTimeout(() => this.showOffline(), 7000);
    let ses = null;
    try { const r = await this.sb.auth.getSession(); ses = r.data && r.data.session; } catch (e) {}
    clearTimeout(slow);
    if (ses) return this.boot(ses.user);
    if (this.savedLogin()) return this.showOffline();
    this.showLogin();
  },
  savedLogin() { try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k) && localStorage.getItem(k)); } catch (e) { return false; } },
  showOffline() {
    this._off = true; $('#tabs').classList.add('hidden');
    $('#view').innerHTML = `<div class="col center" style="max-width:380px;margin:26vh auto 0"><div style="font-size:52px">📡</div><h3 style="font-size:20px">${t('offline')}</h3><div class="muted" style="line-height:1.6">${t('offlineHint')}</div><button class="btn" id="rt" style="margin-top:10px">${t('retry')}</button></div>`;
    $('#rt').onclick = () => location.reload();
  },
  // a small pill at the top while there is no internet
  netPill() {
    const off = navigator.onLine === false && !!this.uid; let el = $('#net');
    if (!off) return el && el.remove();
    if (!el) { el = document.createElement('div'); el.id = 'net'; document.body.appendChild(el); }
    el.textContent = t('offlinePill');
  },

  async boot(user) {
    this.uid = user.id; this._off = false;
    if (!(await this.loadProfiles()) && !this.cachedProfiles()) return this.showOffline();
    if (!this.me || !this.me.name) return this.showSetup();
    if (this.me.lang && this.me.lang !== LANG) setLang(this.me.lang);
    // keep my timezone fresh
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (this.me.tz !== tz) this.sb.from('profiles').update({ tz }).eq('id', this.uid).then(() => {});
    if (localStorage.getItem('us_pin') && !this._ans) await this.askPin(); // a call you have just answered comes first
    this.connect();
    this.netPill();
    this.renderTabs();
    const hash = location.hash.replace('#', '');
    this.go(hash && this.screens[hash] ? hash : 'home');
    document.addEventListener('visibilitychange', () => this.onVisibility());
    this.watchTables();
    this.refreshUnread();
    if (NATIVE) {
      if (this._apns) this.saveApns();
      if (this._voip) this.saveVoip();
      P.PushNotifications.checkPermissions().then((st) => (st.receive === 'prompt' || st.receive === 'prompt-with-rationale' ? this.enablePush() : st.receive === 'granted' && P.PushNotifications.register())).catch(() => {});
    }
    if (window.Calls) Calls.init();
    if (window.Chat) Chat.init();
    if (window.Draw) Draw.init();
    if (window.Walkie) Walkie.init();
    if (window.ParrotMore) ParrotMore.init();
    if (window.News) News.init();
    if (window.Backup) Backup.auto();
    this.seedMemories();
  },

  // memories waiting in the private database (settings 'seed:memories'): added once by the first phone that signs in
  async seedMemories() {
    try {
      const K = 'us_seed'; let raw = null;
      const { data } = await this.sb.from('settings').select('*').eq('key', 'seed:memories').maybeSingle();
      if (data) {
        // both phones may open together: only the one whose delete really removed the row adds the memories
        localStorage.setItem(K, data.value || '[]');
        const { data: mine } = await this.sb.from('settings').delete().eq('key', 'seed:memories').select();
        if (mine && mine.length) raw = data.value; else localStorage.removeItem(K);
      } else raw = localStorage.getItem(K); // the app was closed half way last time: finish it
      if (!raw) return;
      const list = JSON.parse(raw);
      const { error } = list.length ? await this.sb.from('memories').insert(list.map((m) => ({ title: m.title, note: m.note, day: m.day }))) : {};
      if (!error) { localStorage.removeItem(K); if (this.tab === 'memories') this.go('memories'); }
    } catch (e) {}
  },
  // true when the answer really came from the server; a failed request keeps what we had
  async loadProfiles() {
    const { data, error } = await this.sb.from('profiles').select('*');
    if (error || !data) return false;
    const me = data.find((p) => p.id === this.uid) || null;
    if (!me && this.cachedProfiles(true)) return false; // an expired login reads an empty list, that isn't a new user
    this.me = me; this.partner = data.find((p) => p.id !== this.uid) || null;
    try { if (this.me && this.me.name) localStorage.setItem('us_prof', JSON.stringify([this.me, this.partner])); if (this.me && this.partner) localStorage.setItem('us_names', JSON.stringify([this.me.name, this.partner.name])); } catch (e) {}
    return true;
  },
  // the last profiles this phone saw, so the app opens with no internet
  cachedProfiles(peek) {
    let c = null; try { c = JSON.parse(localStorage.getItem('us_prof') || 'null'); } catch (e) {}
    if (!c || !c[0] || c[0].id !== this.uid) return false;
    if (!peek) { this.me = c[0]; this.partner = c[1] || null; }
    return true;
  },

  // ---------- login ----------
  // the two accounts are made by hand, there is no way to sign up from here
  showLogin() {
    $('#tabs').classList.add('hidden');
    $('#view').innerHTML = `
      <form class="col" id="lf" style="max-width:380px;margin:12vh auto 0">
        <div class="center"><img src="icons/icon-180.png" width="88" height="88" style="border-radius:20px"><h1 style="margin:14px 0 4px">Us</h1><div class="muted">${t('welcome')}</div></div>
        <input id="em" type="email" placeholder="${t('email')}" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next">
        <input id="pw" type="password" placeholder="${t('password')}" autocomplete="current-password" enterkeyhint="go">
        <button class="btn" id="go" type="submit">${t('login')}</button>
        <div id="err" class="center" role="alert" style="color:var(--bad);line-height:1.5"></div>
        <button class="link" id="lg" type="button">${LANG === 'ar' ? 'English' : 'عربي'}</button>
      </form>`;
    $('#lg').onclick = () => { setLang(LANG === 'ar' ? 'en' : 'ar'); this.showLogin(); };
    $('#lf').onsubmit = async (e) => {
      e.preventDefault();
      const email = $('#em').value.trim(), password = $('#pw').value, err = $('#err');
      if (!email || !password) return (err.textContent = t('fillBoth'));
      $('#go').disabled = true; err.textContent = '';
      let r; try { r = await this.sb.auth.signInWithPassword({ email, password }); } catch (x) { r = { error: x }; }
      if ($('#go')) $('#go').disabled = false;
      if (r.error) return (err.textContent = this.authErr(r.error.message));
      if (!r.data.session) return (err.textContent = t('confirmMail'));
      this.boot(r.data.user);
    };
  },
  // sign-in errors come in English from the server: say them in plain words
  authErr(m) {
    m = String(m || '');
    if (/invalid login|invalid.*credentials/i.test(m)) return t('errLogin');
    if (/not confirmed/i.test(m)) return t('confirmMail');
    if (/different from the old|should be different/i.test(m)) return t('errSamePw');
    if (/password/i.test(m)) return t('pwShort');
    if (/rate|too many|security purposes/i.test(m)) return t('errMany');
    if (/fetch|load failed|network|timeout/i.test(m)) return t('offline');
    if (/invalid.*email|validate email/i.test(m)) return t('errEmail');
    return t('error') + ' (' + m + ')';
  },

  showSetup() {
    $('#tabs').classList.add('hidden');
    $('#view').innerHTML = `
      <div class="col" style="max-width:380px;margin:10vh auto 0">
        <h1 class="center">Us</h1>
        <div class="group">
          <label class="cell plain"><span>${t('yourName')}</span><input id="nm"></label>
          <label class="cell plain"><span>${t('iAm')}</span><select id="gd"><option value="m">${t('male')}</option><option value="f">${t('female')}</option></select></label>
          <label class="cell plain"><span>${t('city')}</span><select id="ct"><option value="">${t('chooseCity')}</option>${CITIES.map((c, i) => `<option value="${i}">${LANG === 'ar' ? c[0] : c[1]}</option>`).join('')}</select></label>
        </div>
        <button class="btn" id="ok">${t('save')}</button>
      </div>`;
    $('#ok').onclick = async () => {
      const name = $('#nm').value.trim(); if (!name) return;
      const c = CITIES[$('#ct').value];
      const row = { id: this.uid, name, gender: $('#gd').value, lang: LANG, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
      if (c) Object.assign(row, { city: c[1], lat: c[2], lon: c[3] });
      $('#ok').disabled = true;
      const { error } = await this.sb.from('profiles').upsert(row);
      if (error) { $('#ok').disabled = false; return this.toast(t('error')); }
      this.boot({ id: this.uid });
    };
  },

  // ---------- realtime ----------
  // both live channels on a fresh connection: after the phone sleeps the old one can look alive while nothing arrives.
  // "us" is private: joining takes a signed-in account, so a stranger can't listen in, or ring and answer your calls
  async connect(priv = true) {
    const n = (this._cn = (this._cn || 0) + 1);
    try { await Promise.race([this.sb.realtime.setAuth(), new Promise((r) => setTimeout(r, 3000))]); } catch (e) {} // the join carries my login
    if (n !== this._cn) return; // a newer connect took over
    const again = !!this.chan;
    [this.chan, this.dbc].forEach((c) => c && this.sb.removeChannel(c));
    if (again) try { this.sb.realtime.disconnect(); } catch (e) {}
    const chan = (this.chan = this.sb.channel('us', { config: { private: priv, broadcast: { self: false }, presence: { key: this.uid } } }));
    chan.on('broadcast', { event: '*' }, ({ event, payload }) => {
      (this.handlers[event] || []).slice().forEach((fn) => { try { fn(payload || {}); } catch (e) { console.error(e); } });
    });
    chan.on('presence', { event: 'sync' }, () => {
      const was = this.online;
      this.online = Object.keys(chan.presenceState()).some((k) => k !== this.uid);
      if (was !== this.online) this.emitLocal('presence');
    });
    chan.subscribe(async (s, err) => {
      if (this.chan !== chan) return;
      if (s === 'SUBSCRIBED') { await chan.track({ at: Date.now() }); this.emitLocal('connected'); }
      // no private channel on this server: use the ordinary one
      else if (priv && s === 'CHANNEL_ERROR' && /unauthorized|permission/i.test(String((err && err.message) || err || ''))) this.connect(false);
    });
    this.dbc = this.sb.channel('db')
      .on('postgres_changes', { event: '*', schema: 'public' }, (p) => this.emitLocal('db:' + p.table, p))
      .subscribe();
  },
  on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); },
  off(ev, fn) { this.handlers[ev] = (this.handlers[ev] || []).filter((f) => f !== fn); },
  emitLocal(ev, p = {}) { (this.handlers[ev] || []).slice().forEach((fn) => { try { fn(p); } catch (e) { console.error(ev, e); } }); },
  send(ev, payload = {}) { if (this.chan) this.chan.send({ type: 'broadcast', event: ev, payload }); },
  push(type, tag) { this.sb.functions.invoke('push', { body: { type, tag } }).catch(() => {}); },

  onVisibility() {
    if (document.hidden) {
      this.sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', this.uid).then(() => {});
      this.chan && this.chan.untrack();
    } else {
      if (!this.chan || this.chan.state !== 'joined' || Date.now() - (this._hiddenAt || 0) > 15000) this.connect(); else this.chan.track({ at: Date.now() });
      if (localStorage.getItem('us_pin') && !this._ans && Date.now() - (this._hiddenAt || 0) > 60000) this.askPin();
      this.emitLocal('resume');
      this.refreshUnread();
    }
    if (document.hidden) this._hiddenAt = Date.now();
  },

  watchTables() {
    // "last seen" changes all day long: only a change you can see redraws the page
    const look = () => JSON.stringify([this.me, this.partner].map((p) => p && [p.name, p.gender, p.partner_nick, p.avatar, p.mood, p.city, p.lat, p.lon, p.tz]));
    this.on('db:profiles', async () => { const was = look(); await this.loadProfiles(); this.emitLocal('profiles', { look: was !== look() }); });
    this.on('db:messages', () => this.refreshUnread());
  },

  async refreshUnread() {
    if (!this.uid) return;
    const { count, error } = await this.sb.from('messages').select('id', { count: 'exact', head: true }).neq('sender', this.uid).is('seen_at', null);
    if (error) return;
    this.unread = count || 0;
    this.renderTabs();
    if (navigator.setAppBadge) (this.unread ? navigator.setAppBadge(this.unread) : navigator.clearAppBadge()).catch(() => {});
  },

  // ---------- navigation ----------
  renderTabs() {
    const tabs = [['home', 'home'], ['chat', 'chat'], ['parrot', 'parrot'], ['calls', 'phone'], ['memories', 'photo'], ['more', 'more']];
    const nav = $('#tabs');
    nav.classList.remove('hidden');
    nav.innerHTML = tabs.map(([k, ic]) => { const on = this.tab === k || (k === 'more' && !tabs.some((x) => x[0] === this.tab)); const n = k === 'chat' ? this.unread : k !== 'home' && window.News ? News.tab(k) : 0; return `<button data-k="${k}" class="${on ? 'on' : ''}">${I(on ? ic + 'F' : ic)}${t(k)}${n ? `<span class="badge" dir="ltr">${k === 'chat' ? (n > 99 ? '99+' : n) : News.num(n)}</span>` : ''}</button>`; }).join('');
    // the tab you are already on scrolls to the top (the chat to its last message), like any iPhone app
    $$('#tabs button').forEach((b) => (b.onclick = () => {
      if (b.dataset.k !== this.tab) return this.go(b.dataset.k);
      if (this.tab === 'chat') return window.Chat && Chat.toEnd(true);
      const v = $('#view'); if (v.scrollTo) v.scrollTo({ top: 0, behavior: 'smooth' });
    }));
  },
  go(name, arg) {
    if (!this.screens[name]) name = 'home';
    const old = $('#view'), same = name === this.tab, keep = same ? old.scrollTop : 0;
    if (this._leave) { try { this._leave(); } catch (e) {} this._leave = null; }
    if (!same) $$('.sheet-bg').forEach((s) => (s._close ? s._close() : s.remove()));
    this.tab = name;
    history.replaceState(null, '', '#' + name);
    // every visit draws into its own new element: a slow screen you already left can't write over the current one
    const v = document.createElement('div'); v.id = 'view'; v.className = 'screen'; old.replaceWith(v);
    this.renderTabs();
    // the same page drawn again (something changed) stays where you were reading
    let r; try { r = this.screens[name](v, arg); } catch (e) { r = Promise.reject(e); }
    return Promise.resolve(r).then(() => { if (keep && v.isConnected) v.scrollTop = keep; if (window.News && this.tab === name) News.saw(name); }).catch((e) => {
      console.error(name, e); if (v.isConnected && !v.textContent.trim()) { v.innerHTML = `<div class="card center" style="margin-top:30vh">${t('error')}<button class="btn" style="margin-top:12px" id="again">${t('retry')}</button></div>`; $('#again').onclick = () => this.go(name, arg); }
    });
  },
  // something you saved is ready: draw its page again, unless you have moved on to another one
  again(name) { if (this.tab === name) this.go(name); },
  // what to clean up when leaving; a screen that finished loading after you left cleans up right away
  onLeave(fn, v) { if (v && !v.isConnected) { try { fn(); } catch (e) {} return; } this._leave = fn; },
  // iOS large title, with an optional back button and right-side button
  title(text, back, right = '') {
    return `${back ? `<button class="backbtn" onclick="U.go('${back}')">${I('back', 26)}${t(back)}</button>` : ''}<div class="titlebar"><h1>${text}</h1>${right}</div>`;
  },

  // ---------- UI helpers ----------
  toast(msg, ms = 2200) {
    let el = $('#toast'); if (el) el.remove();
    el = document.createElement('div'); el.id = 'toast'; el.textContent = msg; document.body.appendChild(el);
    setTimeout(() => (el.style.opacity = 0), ms); setTimeout(() => el.remove(), ms + 400);
  },
  sheet(html, onMount) {
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="sheet"><div class="grab"></div>${html}</div>`;
    const sh = bg.firstElementChild, hooks = [];
    const close = () => { if (bg._gone) return; bg._gone = true; hooks.splice(0).forEach((f) => { try { f(); } catch (e) {} }); bg.remove(); };
    close.on = (fn) => hooks.push(fn); // runs when the sheet goes away, however it was closed (stops a recording, for example)
    bg._close = close;
    // tapping outside or pulling down closes it; something you wrote isn't thrown away without asking
    const dismiss = async () => { const dirty = $$('textarea', sh).some((x) => x.value.trim() && x.value !== x.defaultValue); if (dirty && !(await this.ask(t('discard'), t('discardYes')))) return false; close(); return true; };
    bg.onclick = (e) => { if (e.target === bg) dismiss(); };
    const grab = sh.firstElementChild; let y0 = null, dy = 0;
    grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; dy = 0; sh.style.animation = 'none'; sh.style.transition = 'none'; try { grab.setPointerCapture(e.pointerId); } catch (x) {} });
    grab.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sh.style.transform = `translateY(${dy}px)`; });
    const up = async () => { if (y0 === null) return; y0 = null; sh.style.transition = 'transform .22s ease'; if (dy > 80 && (await dismiss())) return; sh.style.transform = ''; };
    grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', up);
    document.body.appendChild(bg);
    onMount && onMount(sh, close);
    return close;
  },
  // an iPhone-style question box in the app's own words: resolves true for yes
  ask(msg, yes = t('yes'), bad = true) {
    return new Promise((res) => {
      const el = document.createElement('div'); el.className = 'ask-bg'; el.setAttribute('role', 'alertdialog');
      el.innerHTML = `<div class="ask"><div class="ask-t">${h(msg)}</div><div class="ask-b"><button data-v="">${t('cancel')}</button><button data-v="1" class="${bad ? 'bad' : ''}">${h(yes)}</button></div></div>`;
      el.onclick = (e) => { const b = e.target.closest('button'); if (!b && e.target !== el) return; el.remove(); res(!!(b && b.dataset.v)); };
      document.body.appendChild(el);
    });
  },
  askDel() { return this.ask(t('confirmDelete'), t('delete')); },
  burst(emoji) {
    const el = document.createElement('div'); el.id = 'burst'; el.textContent = emoji; document.body.appendChild(el);
    setTimeout(() => el.remove(), 1700);
  },
  ac() { const a = this._ac || (this._ac = new (window.AudioContext || window.webkitAudioContext)()); if (a.state !== 'running' && a.resume) a.resume().catch(() => {}); return a; },
  beep(freq = 660, ms = 160, vol = 0.08) {
    try {
      const ac = this.ac();
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = freq; g.gain.value = vol; o.connect(g); g.connect(ac.destination);
      o.start(); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + ms / 1000); o.stop(ac.currentTime + ms / 1000);
    } catch (e) {}
  },

  // the phone's own voice, in Arabic or English by the words. Picks a voice the phone really has, or Arabic comes out silent
  speak(text, { pitch = 1, rate = 1, volume = 1, max = 4000 } = {}) {
    if (!('speechSynthesis' in window) || (window.Calls && Calls.cur)) return Promise.resolve();
    return new Promise((res) => {
      const u = new SpeechSynthesisUtterance(text), ar = /[\u0600-\u06FF]/.test(text);
      const vs = speechSynthesis.getVoices().filter((x) => x.lang.slice(0, 2) === (ar ? 'ar' : 'en')), v = vs.find((x) => x.lang === (ar ? 'ar-EG' : 'en-US')) || vs[0];
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = ar ? 'ar-SA' : 'en-US';
      u.pitch = pitch; u.rate = rate; u.volume = volume; u.onend = u.onerror = res; speechSynthesis.cancel(); speechSynthesis.speak(u); setTimeout(res, max);
    });
  },

  // ---------- media ----------
  // a second copy of a photo, so deleting it in one place doesn't break the other
  async copyMedia(path, folder) {
    const vid = window.Viewer && Viewer.isVideo(path), tail = vid ? (/_\d+_\d+x\d+(?=\.\w+$)/.exec(path) || [''])[0] : '';
    const to = `${folder}/${this.uid}/${this.fileId()}${tail}.${path.split('.').pop()}`, S = this.sb.storage.from('media');
    if (vid) await S.copy(Viewer.info(path).cover, Viewer.info(to).cover).catch(() => {}); // a video goes with its cover
    const { error } = await S.copy(path, to); if (error) throw error; return to;
  },
  // take a photo or video off the server (a video has a cover next to it)
  dropMedia(paths) { const all = paths.filter(Boolean).flatMap((p) => (window.Viewer && Viewer.isVideo(p) ? [p, Viewer.info(p).cover] : [p])); return all.length ? this.sb.storage.from('media').remove(all) : Promise.resolve({}); },
  fileId() { return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`; },
  async upload(blob, folder, ext, { name, onProgress } = {}) {
    const path = `${folder}/${this.uid}/${name || this.fileId()}.${ext}`;
    const { error } = onProgress && !this.sb.storage.fake ? await this.sendFile(path, blob, onProgress) : await this.sb.storage.from('media').upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: '31536000' });
    if (error) throw error;
    if (folder === 'chat') this.cleanupMedia();
    return path;
  },
  // the same upload, but it says how far it got: a video takes a while
  async sendFile(path, blob, onProgress) {
    const { data } = await this.sb.auth.getSession(), token = data && data.session && data.session.access_token;
    return new Promise((res) => {
      const x = new XMLHttpRequest(), f = new FormData(); x.open('POST', `${C.supabaseUrl}/storage/v1/object/media/${path}`);
      x.setRequestHeader('authorization', 'Bearer ' + token); x.setRequestHeader('apikey', C.supabaseAnonKey); x.setRequestHeader('x-upsert', 'false');
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      x.onload = () => res(x.status >= 200 && x.status < 300 ? { error: null } : { error: { message: x.responseText || String(x.status) } });
      x.onerror = x.onabort = x.ontimeout = () => res({ error: { message: 'Load failed' } });
      f.append('cacheControl', '31536000'); f.append('', blob); x.send(f);
    });
  },
  async mediaUrl(path) {
    if (!path) return '';
    if (!this._mc) { this._mc = {}; try { this._mc = JSON.parse(localStorage.getItem('us_media') || '{}'); } catch (e) {} }
    const c = this.mediaCache[path] || this._mc[path];
    if (c && c.url && c.exp > Date.now()) return c.url;
    // links last a week and are kept on the phone, so photos open from the phone instead of downloading again
    const wait = (this._mw = this._mw || {}); if (wait[path]) return wait[path];
    return (wait[path] = (async () => {
      let url = '';
      try { const { data } = await this.sb.storage.from('media').createSignedUrl(path, 7 * 86400); url = (data && data.signedUrl) || ''; } catch (e) {}
      delete wait[path];
      if (url) {
        this.mediaCache[path] = { url, exp: Date.now() + 6 * 86400e3 };
        clearTimeout(this._mct); this._mct = setTimeout(() => { try { const all = Object.assign({}, this._mc, this.mediaCache), now = Date.now(); this._mc = Object.fromEntries(Object.entries(all).filter(([, x]) => x.url && x.exp > now && !/^blob:|^data:/.test(x.url)).slice(-200)); localStorage.setItem('us_media', JSON.stringify(this._mc)); } catch (e) {} }, 1500);
      }
      return url;
    })());
  },
  // a link the phone itself can download from (a photo I have just sent only has a local one)
  async netUrl(path) { const u = await this.mediaUrl(path); if (/^https?:/.test(u)) return u; const { data } = await this.sb.storage.from('media').createSignedUrl(path, 3600); return (data && data.signedUrl) || ''; },
  async fillMedia(root) {
    await Promise.all($$('[data-media]', root).map(async (el) => {
      const url = await this.mediaUrl(el.dataset.media); if (!url) return;
      if (el.tagName === 'DIV') el.style.backgroundImage = `url("${url}"), linear-gradient(180deg,#a5abb7,#858a95)`; else el.src = url;
      el.dataset.p = el.dataset.media; el.removeAttribute('data-media');
    }));
  },
  // a photo that can't load (no internet, an old link) shows a quiet frame instead of the phone's broken-picture sign,
  // and is tried again with a new link when the internet is back
  photoGuard() {
    document.addEventListener('error', (e) => { const i = e.target; if (i.tagName !== 'IMG' || !i.dataset.p) return; i.classList.add('noimg'); delete this.mediaCache[i.dataset.p]; if (this._mc) delete this._mc[i.dataset.p]; }, true);
    document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') e.target.classList.remove('noimg'); }, true);
    this.on('resume', () => { const l = $$('img.noimg'); l.forEach((i) => (i.dataset.media = i.dataset.p)); if (l.length) this.fillMedia(document); });
  },
  // a long text, cut after a whole word
  short(s, n) { const a = [...String(s || '').replace(/\s+/g, ' ').trim()]; return a.length <= n ? a.join('') : a.slice(0, n).join('').replace(/\s+\S*$/, '') + '…'; },
  async copy(text) {
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch (e) { // not allowed or not there: the old way
      const a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px'; document.body.appendChild(a); a.select(); a.setSelectionRange(0, text.length);
      try { ok = document.execCommand('copy'); } catch (x) { ok = false; } a.remove();
    }
    this.toast(ok ? '✓' : t('error'));
  },
  // shrink photos before upload so the free space lasts
  async compress(file, max = 1600, q = 0.8) {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
    if (!img) return file;
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise((r) => cv.toBlob(r, 'image/jpeg', q));
  },
  pickImage() { return this.pickFile('image/*'); },
  pickFile(accept) {
    return new Promise((res) => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
      i.onchange = () => res(i.files[0] || null); i.click();
    });
  },
  // a video's length, size and cover picture
  async videoInfo(blob) {
    const v = document.createElement('video'), url = URL.createObjectURL(blob); v.muted = true; v.playsInline = true; v.preload = 'auto';
    try {
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('video')); setTimeout(() => no(new Error('video')), 15000); v.src = url; v.load(); });
      await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 2500); v.currentTime = Math.min(0.3, (v.duration || 1) / 2); });
      const w = v.videoWidth, hh = v.videoHeight, k = Math.min(1, 720 / Math.max(w, hh)), cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(hh * k); cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
      return { d: Math.max(1, Math.round(isFinite(v.duration) ? v.duration : 1)), w, h: hh, cover: await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.75)) };
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  },
  // when photos near the 1 GB free limit, delete the oldest CHAT videos, then photos (memories are never deleted)
  async cleanupMedia() {
    if (this._cleaning) return; this._cleaning = true;
    try {
      const { data: used } = await this.sb.rpc('media_usage');
      if ((used || 0) < 900 * 1024 * 1024) return;
      const oldest = (kinds, n) => this.sb.from('messages').select('id, body').in('kind', kinds).eq('deleted', false).order('created_at').limit(n);
      let { data: old } = await oldest(['video'], 8);
      if (!old || !old.length) old = (await oldest(['image', 'voice'], 40)).data;
      if (!old || !old.length) return;
      await this.dropMedia(old.map((m) => m.body));
      // the name stays, so the copies on your phones know it was the server making room and keep theirs
      for (const m of old) await this.sb.from('messages').update({ deleted: true, body: 'old:' + m.body }).eq('id', m.id);
    } finally { this._cleaning = false; }
  },

  // the microphone or camera didn't open: say what to do about it
  micErr(e) { return /NotAllowed|Permission|Security/i.test((e && (e.name + ' ' + e.message)) || '') ? t('micDenied') : t('error'); },

  // ---------- time ----------
  loc() { return LANG === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'; }, // Arabic words with the same 123 digits everywhere
  day(d = new Date()) { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }, // today on this phone, not in London
  fmtTime(d, tz) { try { return new Date(d).toLocaleTimeString(this.loc(), { hour: 'numeric', minute: '2-digit', timeZone: tz || undefined }); } catch (e) { return new Date(d).toLocaleTimeString(); } },
  fmtDate(d) { return new Date(d).toLocaleDateString(this.loc(), { day: 'numeric', month: 'long', year: 'numeric' }); },
  ago(d) {
    const s = (Date.now() - new Date(d)) / 1000;
    if (s < 60) return LANG === 'ar' ? 'دلوقتي' : 'just now';
    if (s < 3600) return LANG === 'ar' ? `من ${nAr(Math.floor(s / 60), 'min')}` : `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return LANG === 'ar' ? `من ${nAr(Math.floor(s / 3600), 'hour')}` : `${Math.floor(s / 3600)} h ago`;
    return this.fmtDate(d);
  },
  status() {
    if (this.partnerTyping) return t('typing');
    if (this.online) return t('online');
    return this.partner && this.partner.last_seen ? `${t('lastSeen')} ${this.ago(this.partner.last_seen)}` : '';
  },
  avatarHtml(p, cls = '') {
    const mood = p && p.mood ? `<span class="mood">${h(p.mood)}</span>` : '';
    if (p && p.avatar) return `<div class="avatar ${cls}" data-media="${h(p.avatar)}">${mood}</div>`;
    return `<div class="avatar ${cls}">${p ? h((p.name || '?')[0]) : '?'}${mood}</div>`;
  },

  // ---------- settings (shared dates) ----------
  async getSettings() {
    const { data, error } = await this.sb.from('settings').select('*').in('key', ['since_date', 'wedding_date', 'meet_date']);
    if (error || !data) { try { return JSON.parse(localStorage.getItem('us_set') || '{}'); } catch (e) { return {}; } }
    const o = {}; data.forEach((r) => (o[r.key] = r.value));
    try { localStorage.setItem('us_set', JSON.stringify(o)); } catch (e) {}
    return o;
  },
  // a shared list or object kept under one settings key. A failed read throws, so a bad connection can't replace it with an empty one
  async getJson(key, def) {
    const { data, error } = await this.sb.from('settings').select('value').eq('key', key).maybeSingle();
    if (error) throw error;
    if (!data || !data.value) return def;
    try { return JSON.parse(data.value); } catch (e) { return def; }
  },
  setSetting(key, value) { return this.sb.from('settings').upsert({ key, value }); },

  // ---------- iPhone app (native) ----------
  nativeSetup() {
    // while typing, the tab bar steps aside so the message box sits right on the keyboard
    if (P.Keyboard) { P.Keyboard.addListener('keyboardWillShow', () => document.body.classList.add('kb')); P.Keyboard.addListener('keyboardWillHide', () => document.body.classList.remove('kb')); }
    const tabFor = (type) => (['call', 'video', 'missed'].includes(type) ? 'calls' : type === 'letter' ? 'letters' : ['moon', 'moonboth'].includes(type) ? 'moon' : type === 'game' ? 'games' : ['vent', 'heard'].includes(type) ? 'vent' : ['thought', 'comment'].includes(type) ? 'thoughts' : type === 'koko' ? 'parrot' : type === 'quiz' ? 'quiz' : type === 'touch' ? 'home' : 'chat');
    P.PushNotifications.addListener('registration', ({ value }) => { this._apns = value; if (this.uid) this.saveApns(); });
    P.PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
      const d = (a.notification && a.notification.data) || {};
      // tapped while the app was closed: wait until it has opened
      const open = (n) => { if (!this.uid || $('#tabs').classList.contains('hidden')) return n > 0 && setTimeout(() => open(n - 1), 400); this.go(tabFor(d.type)); if (d.type === 'touch' && window.Extras) Extras.touch(); };
      setTimeout(() => open(40), 300);
    });
    if (P.UsNative) {
      P.UsNative.addListener('voipToken', ({ value }) => { this._voip = value; if (this.uid) this.saveVoip(); });
      P.UsNative.addListener('callAnswered', (p) => { this._ans = p; if (window.Calls && Calls.ready) Calls.nativeAnswer(p); });
      P.UsNative.addListener('callEnded', (p) => { if (window.Calls && Calls.ready) Calls.nativeEnd(p); });
    }
    P.App.addListener('appStateChange', ({ isActive }) => { if (isActive) P.PushNotifications.removeAllDeliveredNotifications().catch(() => {}); });
  },
  saveApns() { return this.sb.from('push_subs').upsert({ endpoint: 'apns:' + this._apns, owner: this.uid, sub: { apns: this._apns } }).then(() => {}, () => {}); },
  // the address for calls that ring like a phone
  saveVoip() { return this.sb.from('push_subs').upsert({ endpoint: 'voip:' + this._voip, owner: this.uid, sub: { voip: this._voip } }).then(() => {}, () => {}); },
  // the PIN was skipped to let a call through: ask for it once the call is over
  afterCall() { if (!this._ans) return; this._ans = null; if (localStorage.getItem('us_pin')) this.askPin(); },
  // the Home Screen widget shows the counter: leave it the date and our names when they change
  feedWidget(since) {
    if (!P.UsNative || !since) return;
    const d = { since: String(+sinceDay(since)), me: this.me.name, partner: this.partner ? this.partner.name : '', lang: LANG }, k = JSON.stringify(d);
    if (localStorage.getItem('us_widget') === k) return;
    P.UsNative.widget(d).then(() => localStorage.setItem('us_widget', k)).catch(() => {});
  },
  // leaving this account: this phone must stop getting its notifications, and the next account starts clean
  async logout() {
    try {
      let ep = this._apns ? 'apns:' + this._apns : null;
      if (!NATIVE && navigator.serviceWorker) { const reg = await navigator.serviceWorker.getRegistration(), sub = reg && (await reg.pushManager.getSubscription()); if (sub) ep = sub.endpoint; }
      if (ep) await this.sb.from('push_subs').delete().eq('endpoint', ep);
      if (this._voip) await this.sb.from('push_subs').delete().eq('endpoint', 'voip:' + this._voip);
    } catch (e) {}
    try { await this.sb.auth.signOut(); } catch (e) {}
    ['us_pin', 'us_prof', 'us_set', 'us_media', 'us_outbox', 'us_chat', 'us_koko', 'us_koko_wk_seen', 'us_koko_stage', 'us_seen', 'us_news', 'us_xo', 'us_ludo', 'us_uno'].forEach((k) => localStorage.removeItem(k));
    location.reload();
  },
  haptic(kind = 'heavy') {
    if (NATIVE) { if (kind === 'beat') P.Haptics.vibrate({ duration: 300 }).catch(() => {}); else P.Haptics.impact({ style: kind === 'light' ? 'LIGHT' : 'HEAVY' }).catch(() => {}); }
    else if (navigator.vibrate) navigator.vibrate(kind === 'beat' ? [80, 60, 120] : 60);
  },

  // ---------- notifications ----------
  async enablePush() {
    if (NATIVE) {
      let st = await P.PushNotifications.checkPermissions();
      if (st.receive !== 'granted') st = await P.PushNotifications.requestPermissions();
      if (st.receive !== 'granted') { this.toast(LANG === 'ar' ? 'فعّل الإشعارات من الإعدادات > Us' : 'Allow notifications in Settings > Us', 4000); return false; }
      await P.PushNotifications.register();
      this.toast(t('notifOn'));
      return true;
    }
    if (!('PushManager' in window) || !navigator.serviceWorker) return this.toast(t('notifNeedHome'), 4000);
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return this.toast(t('error'));
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { data: k } = await this.sb.functions.invoke('push', { body: { type: 'vapid' } });
      if (!k || !k.key) return this.toast(t('error'));
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(k.key) });
    }
    const j = sub.toJSON();
    await this.sb.from('push_subs').upsert({ endpoint: j.endpoint, owner: this.uid, sub: j });
    this.toast(t('notifOn'));
    return true;
  },
  async pushEnabled() {
    if (NATIVE) { try { return (await P.PushNotifications.checkPermissions()).receive === 'granted'; } catch (e) { return false; } }
    try { const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return false; return !!(await reg.pushManager.getSubscription()) && Notification.permission === 'granted'; } catch (e) { return false; }
  },

  // ---------- PIN lock ----------
  askPin() {
    if ($('#lock')) return Promise.resolve();
    return new Promise((res) => {
      const el = document.createElement('div'); el.id = 'lock';
      let v = '';
      const draw = () => {
        el.innerHTML = `${I('lock', 34)}<div style="font-size:20px">${t('enterPin')}</div>
          <div class="pin-dots">${[0, 1, 2, 3].map((i) => `<span class="${i < v.length ? 'f' : ''}"></span>`).join('')}</div>
          <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k) => `<button data-k="${k}" ${k === '' ? 'aria-hidden="true" tabindex="-1"' : ''}>${k}</button>`).join('')}</div>
          <button class="link" id="fpin" style="font-size:15px">${t('forgotPin')}</button>`;
        $('#fpin', el).onclick = async () => { if (await this.ask(t('forgotPinAsk'), t('logout'))) this.logout(); };
        $$('.pad button', el).forEach((b) => (b.onclick = async () => {
          const k = b.dataset.k; if (k === '' || (v.length === 4 && k !== '⌫')) return;
          v = k === '⌫' ? v.slice(0, -1) : (v + k).slice(0, 4);
          draw();
          if (v.length === 4) {
            if ((await sha(v)) === localStorage.getItem('us_pin')) { el.remove(); res(); }
            else { $('.pin-dots', el).classList.add('shake'); setTimeout(() => { v = ''; draw(); }, 450); }
          }
        }));
      };
      draw(); document.body.appendChild(el);
    });
  },
});

async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('us:' + s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
function b64ToU8(b) { const p = '='.repeat((4 - (b.length % 4)) % 4); const s = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, (c) => c.charCodeAt(0)); }
function km(a, b) {
  const R = 6371, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(x)));
}
function countdown(to) {
  let s = Math.max(0, Math.floor((new Date(to) - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s %= 86400; const hh = Math.floor(s / 3600); s %= 3600; const mm = Math.floor(s / 60); const ss = s % 60;
  return { d, hh, mm, ss, txt: `${d} ${t('days')} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` };
}

// twinkling star background
function drawSky() {
  const cv = $('#sky'), ctx = cv.getContext('2d');
  let stars = [];
  const size = () => {
    cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
    stars = Array.from({ length: 140 }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: Math.random() * 1.3 * devicePixelRatio + 0.2, p: Math.random() * 6.28, s: 0.5 + Math.random() * 1.5 }));
  };
  size(); addEventListener('resize', size);
  const g = () => { const gr = ctx.createRadialGradient(cv.width * 0.7, cv.height * 0.2, 0, cv.width * 0.5, cv.height * 0.5, cv.height); gr.addColorStop(0, '#2a1f6e'); gr.addColorStop(0.6, '#120f33'); gr.addColorStop(1, '#07061a'); return gr; };
  let last = 0;
  const loop = (ts) => {
    requestAnimationFrame(loop);
    if (document.hidden || ts - last < 66) return; last = ts;
    ctx.fillStyle = g(); ctx.fillRect(0, 0, cv.width, cv.height);
    for (const s of stars) { ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(s.p + ts / 1000 * s.s * 0.6)); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill(); }
    ctx.globalAlpha = 1;
  };
  requestAnimationFrame(loop);
}

// the counter starts at midnight in Egypt on that day, so it reads the same on both phones
const sinceDay = (v) => new Date(new Date(+new Date(v) + 7200e3).toISOString().slice(0, 10) + 'T00:00:00+02:00');

// ================= HOME =================
U.screens.home = async (v) => {
  const me = U.me, p = U.partner;
  v.innerHTML = `
    <div class="hstars" aria-hidden="true">${Array.from({ length: 34 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;animation-delay:${(Math.random() * 4).toFixed(1)}s;--s:${(1 + Math.random() * 2).toFixed(1)}px"></i>`).join('')}</div>
    <div class="hbar"><div class="hbrand">Us<svg viewBox="0 0 16 16" width="15" height="15"><path d="M8 .5C8.7 5.6 10.4 7.3 15.5 8 10.4 8.7 8.7 10.4 8 15.5 7.3 10.4 5.6 8.7.5 8 5.6 7.3 7.3 5.6 8 .5Z" fill="currentColor"/></svg></div><button id="gear" class="link" aria-label="${t('settings')}" style="padding:6px">${I('gear', 24)}</button></div>
    <div class="couple" style="margin-top:30px">${U.avatarHtml(me)}${U.avatarHtml(p)}</div>
    <div class="hello">${h(me.name)} <span class="hstar">✦</span> ${h(U.partnerName())}</div><div class="muted center" id="hst">${h(U.status())}</div>
    <div id="sinceTop"></div>
    <div class="card hidden" id="newsCard"></div>
    <div class="card" style="margin-top:12px"><div class="clocks">
      <div><div class="muted">${t('timeHere')}</div><div class="tm" id="tmA"></div></div>
      <div><div class="muted">${t('timeThere')}</div><div class="tm" id="tmB"></div></div></div></div>
    <div class="widget-row">
      <button class="widget" id="miss" style="color:var(--pink)">${I('heartF')}<span style="color:var(--text)">${tMe('missYou').replace(' ❤️', '')}</span></button>
      <button class="widget" id="touchB" style="color:var(--blue)">${I('hand')}<span style="color:var(--text)">${t('touch')}</span></button>
    </div>
    <div class="card pet-home" id="petCard" style="margin-top:12px"></div>
    <div id="counters"></div>
    <div class="card" style="margin-top:12px" id="distCard"></div>`;
  U.fillMedia(v); if (window.News) News.card($('#newsCard', v));
  const tick = () => {
    $('#tmA') && ($('#tmA').textContent = U.fmtTime(Date.now(), me.tz));
    $('#tmB') && ($('#tmB').textContent = p && p.tz ? U.fmtTime(Date.now(), p.tz) : '—');
    $$('[data-cd]').forEach((el) => (el.textContent = countdown(el.dataset.cd).txt));
    $$('[data-since]').forEach((el) => {
      const ms = Math.max(0, Date.now() - sinceDay(el.dataset.since)), d = Math.floor(ms / 86400000), r = Math.floor((ms % 86400000) / 1000);
      const p2 = (n) => String(n).padStart(2, '0');
      el.innerHTML = `<span class="sd">${d}</span> <span class="su">${nWord(d, 'day')}</span><span class="sclock">${p2(Math.floor(r / 3600))}:${p2(Math.floor(r / 60) % 60)}:${p2(r % 60)}</span>`;
    });
  };
  tick();
  const st = await U.getSettings(); U.feedWidget(st.since_date);
  if (!v.isConnected) return;
  const ctr = (key, label, mode) => {
    const val = st[key];
    // the wedding day came: the countdown becomes "married for"
    if (val && mode !== 'since' && new Date(val) < Date.now()) { label = t('marriedFor'); mode = 'since'; }
    if (!val) return `<button class="cell plain" data-set="${key}"><span class="grow">${label}</span><span class="link">${t('setDate')}</span></button>`;
    return `<button class="cell plain counter" data-set="${key}" style="display:block"><div class="lbl">${label}</div><div class="big" ${mode === 'since' ? `data-since="${val}"` : `data-cd="${val}"`}></div></button>`;
  };
  $('#sinceTop').innerHTML = st.since_date
    ? `<button class="since-top" data-set="since_date"><div class="lbl">${t('together')}</div><div class="since-val" data-since="${st.since_date}"></div></button>`
    : `<button class="cell plain" data-set="since_date" style="margin-top:14px;border-radius:12px"><span class="grow">${t('together')}</span><span class="link">${t('setDate')}</span></button>`;
  $('#counters').innerHTML = `<div class="group" style="margin-top:12px">${ctr('wedding_date', t('untilWedding'))}</div>`;
  $$('[data-set]').forEach((b) => (b.onclick = () => editDate(b.dataset.set, st[b.dataset.set])));
  tick(); const iv = setInterval(tick, 1000);
  const onP = () => { const e = $('#hst'); if (e) e.textContent = U.status(); };
  U.on('presence', onP);
  U.onLeave(() => { clearInterval(iv); U.off('presence', onP); }, v);
  $('#gear').onclick = () => U.go('profile');
  $('#miss').onclick = () => Chat.sendMiss();
  $('#touchB').onclick = () => Extras.touch();
  Extras.distanceCard($('#distCard'));
  if (window.Parrot) Parrot.card($('#petCard'));
};

function editDate(key, cur) {
  const isSince = key === 'since_date';
  const lbl = { meet_date: t('meetDate'), wedding_date: t('weddingDate'), since_date: t('sinceDate') }[key];
  const val = cur ? new Date(cur) : new Date();
  const local = new Date(val.getTime() - val.getTimezoneOffset() * 60000).toISOString().slice(0, isSince ? 10 : 16);
  U.sheet(`<h3>${lbl}</h3><input id="dt" type="${isSince ? 'date' : 'datetime-local'}" value="${local}"><div class="row" style="margin-top:12px"><button class="btn" id="sv">${t('save')}</button>${cur ? `<button class="btn ghost" id="rm">${t('delete')}</button>` : ''}</div>`, (s, close) => {
    $('#sv', s).onclick = async () => { const d = $('#dt', s).value; if (!d) return; const { error } = await U.setSetting(key, new Date(d).toISOString()); if (error) return U.toast(t('error')); close(); U.again('home'); };
    const rm = $('#rm', s); if (rm) rm.onclick = async () => { const { error } = await U.sb.from('settings').delete().eq('key', key); if (error) return U.toast(t('error')); close(); U.again('home'); };
  });
}
// home redraws only when something on it changed; Koko's news redraws just his card
U.on('db:settings', (p) => {
  if (U.tab !== 'home') return;
  const k = (p && ((p.new && p.new.key) || (p.old && p.old.key))) || '';
  if (/^(since|wedding|meet)_date$/.test(k)) U.go('home');
  else if (k === 'parrot' && window.Parrot) Parrot.card($('#petCard'));
});
U.on('profiles', (p) => { if (U.tab !== 'home') return; if (p.look) return U.go('home'); const e = $('#hst'); if (e) e.textContent = U.status(); });

// ================= MORE =================
U.screens.more = (v) => {
  const cell = ([k, ic, col, l]) => `<button class="cell" data-k="${k}" style="--c:${col[0] === '#' ? col : 'var(--' + col + ')'}"><span class="mic">${I(ic)}</span><span class="grow">${l}</span>${window.News ? News.mark(k) : ''}${I('chevron', 18, 'chev')}</button>`;
  const g1 = [['games', 'game', 'green', t('games')], ['star', 'starF', 'indigo', t('star')], ['moon', 'moonF', 'teal', t('moon')]];
  const g0 = [['walkie', 'radio', 'teal', t('walkie')]];
  const g2 = [['vent', 'lock', 'purple', t('vent')], ['thoughts', 'sparkles', 'yellow', t('thoughts')], ['letters', 'envelope', 'pink', t('letters')], ['dreams', 'list', 'orange', t('dreams')], ['touch', 'hand', '#0a84ff', t('touch')], ['punch', 'fist', 'red', t('punch')], ['makeup', 'hug', 'pink', t('makeUpIcon')]];
  const g3 = [['profile', 'gear', 'gray', t('settings')]];
  v.innerHTML = `${U.title(t('more'))}<div class="group mlist">${[...g0, ...g1, ...g2].map(cell).join('')}</div><div class="group mlist">${g3.map(cell).join('')}</div>`;
  $$('.cell', v).forEach((b) => (b.onclick = () => (b.dataset.k === 'touch' ? Extras.touch() : b.dataset.k === 'makeup' ? Chat.makeUpSheet() : U.go(b.dataset.k))));
};

// ================= PROFILE =================
U.screens.profile = async (v) => {
  const me = U.me;
  const cityIdx = CITIES.findIndex((c) => c[1] === me.city);
  const moods = ['😊', '🥰', '😴', '😔', '😤', '🤒', '🤩', '😌', '🥺', '😂'];
  const push = await U.pushEnabled();
  if (!v.isConnected) return;
  const sq = (ic, col) => `<span class="sq" style="background:var(--${col})">${I(ic)}</span>`;
  v.innerHTML = `${U.title(t('settings'), 'more')}
    <div class="center" style="margin:6px 0 18px"><button id="av" style="display:inline-block">${U.avatarHtml(me)}</button><div class="link" style="font-size:15px;margin-top:6px">${t('edit')}</div></div>
    <div class="group">
      <label class="cell plain"><span>${t('yourName')}</span><input id="nm" value="${h(me.name)}"></label>
      <label class="cell plain"><span style="flex:none">${LANG === 'ar' ? 'اسم الدلع' : 'Pet name'}</span><input id="nk" value="${h(me.partner_nick || '')}" placeholder="${h(U.partner ? U.partner.name : '')}"></label>
      <label class="cell plain"><span>${t('city')}</span><select id="ct">${cityIdx < 0 ? `<option value="">${t('chooseCity')}</option>` : ''}${CITIES.map((c, i) => `<option value="${i}" ${i === cityIdx ? 'selected' : ''}>${LANG === 'ar' ? c[0] : c[1]}</option>`).join('')}</select></label>
      <label class="cell plain"><span>${t('iAm')}</span><select id="gd"><option value="m" ${me.gender !== 'f' ? 'selected' : ''}>${t('male')}</option><option value="f" ${me.gender === 'f' ? 'selected' : ''}>${t('female')}</option></select></label>
      <label class="cell plain"><span>${t('language')}</span><select id="lg"><option value="ar" ${LANG === 'ar' ? 'selected' : ''}>عربي</option><option value="en" ${LANG === 'en' ? 'selected' : ''}>English</option></select></label>
    </div>
    <div class="foot">${t('nickname')}</div>
    <button class="btn" id="sv" style="margin-top:14px">${t('save')}</button>
    <h2>${t('mood')}</h2>
    <div class="emojis moods">${moods.map((m) => `<button data-m="${m}" style="padding:2px 4px;${me.mood === m ? 'background:var(--fill2);border-radius:10px' : ''}">${m}</button>`).join('')}</div>
    <div class="group">
      <button class="cell" id="nt">${sq('bell', 'red')}<span class="grow">${t('notifications')}</span><span class="val">${push ? '✓' : t('enableNotif')}</span></button>
      <button class="cell" id="pin">${sq('lock', 'blue')}<span class="grow">${t('lock')}</span><span class="val">${localStorage.getItem('us_pin') ? '✓' : ''}</span></button>
      <button class="cell" id="thm">${sq('sparkles', 'purple')}<span class="grow">${t('theme')}</span><span class="val">${h(t('th_' + U.theme()))}</span>${I('chevron', 18, 'chev')}</button>
      <button class="cell" id="ouch">${sq('mic', 'orange')}<span class="grow">${tMe('ouchVoice')}</span>${I('chevron', 18, 'chev')}</button>
      <button class="cell" id="wp">${sq('wall', 'indigo')}<span class="grow">${t('wallpaper')}</span>${I('chevron', 18, 'chev')}</button>
      ${localStorage.getItem('us_wall') ? `<button class="cell" id="wpx">${sq('x', 'orange')}<span class="grow">${t('removeWallpaper')}</span></button>` : ''}
    </div>
    <div class="group"><button class="cell" id="bkp">${sq('box', 'green')}<span class="grow">${t('backup')}</span><span class="val">${window.Backup ? Backup.label() : ''}</span>${I('chevron', 18, 'chev')}</button></div>
    <div class="group"><button class="cell" id="cpw">${sq('lock', 'gray')}<span class="grow">${t('changePw')}</span>${I('chevron', 18, 'chev')}</button></div>
    <div class="group"><button class="cell plain" id="lo" style="justify-content:center;color:var(--red)">${t('logout')}</button></div>`;
  U.fillMedia(v);
  $('#av').onclick = async () => {
    const f = await U.pickImage(); if (!f) return;
    U.toast(t('loading'));
    try {
      const path = await U.upload(await U.compress(f, 600), 'avatars', 'jpg'), was = U.me.avatar;
      const { error } = await U.sb.from('profiles').update({ avatar: path }).eq('id', U.uid); if (error) throw error;
      if (was) U.sb.storage.from('media').remove([was]);
      await U.loadProfiles(); if (v.isConnected) $('#av').innerHTML = U.avatarHtml(U.me), U.fillMedia(v);
    } catch (e) { U.toast(t('error')); }
  };
  $('#sv').onclick = async () => {
    const c = CITIES[$('#ct').value];
    const lang = $('#lg').value;
    const row = { name: $('#nm').value.trim() || me.name, partner_nick: $('#nk').value.trim() || null, lang, gender: $('#gd').value };
    if (c) Object.assign(row, { city: c[1], lat: c[2], lon: c[3] });
    const { error } = await U.sb.from('profiles').update(row).eq('id', U.uid);
    if (error) return U.toast(t('error'));
    setLang(lang); await U.loadProfiles(); U.toast('✓'); U.again('profile');
  };
  // the mood saves by itself and leaves whatever you were typing alone; tap it again to clear it
  $$('[data-m]', v).forEach((b) => (b.onclick = async () => {
    const m = U.me.mood === b.dataset.m ? null : b.dataset.m;
    const { error } = await U.sb.from('profiles').update({ mood: m }).eq('id', U.uid); if (error) return U.toast(t('error'));
    U.me.mood = m; if (!v.isConnected) return; U.haptic('light');
    $$('[data-m]', v).forEach((x) => { x.style.background = x.dataset.m === m ? 'var(--fill2)' : ''; x.style.borderRadius = '10px'; });
    $('#av').innerHTML = U.avatarHtml(U.me); U.fillMedia(v);
  }));
  $('#wp').onclick = async () => {
    const f = await U.pickImage(); if (!f) return;
    const b = await U.compress(f, 1200, 0.7);
    const r = new FileReader(); r.onload = () => { try { localStorage.setItem('us_wall', r.result); U.toast('✓'); U.again('profile'); } catch (e) { U.toast(t('error')); } }; r.readAsDataURL(b);
  };
  const wpx = $('#wpx'); if (wpx) wpx.onclick = () => { localStorage.removeItem('us_wall'); U.go('profile'); };
  $('#pin').onclick = async () => {
    if (localStorage.getItem('us_pin')) { if (await U.ask(t('pinOff'), t('yes'))) { localStorage.removeItem('us_pin'); U.again('profile'); } return; }
    U.sheet(`<h3>${t('setPin')}</h3><input id="pn" inputmode="numeric" maxlength="4" pattern="[0-9]*" style="font-size:28px;text-align:center;letter-spacing:12px"><button class="btn" id="ok" style="margin-top:12px">${t('save')}</button>`, (s, close) => {
      $('#ok', s).onclick = async () => { const p = $('#pn', s).value.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)); if (!/^\d{4}$/.test(p)) return U.toast(t('setPin')); localStorage.setItem('us_pin', await sha(p)); close(); U.again('profile'); };
    });
  };
  $('#ouch').onclick = () => ouchSheet();
  $('#thm').onclick = () => U.themeSheet();
  $('#bkp').onclick = () => Backup.sheet();
  $('#nt').onclick = async () => { if (await U.enablePush()) U.again('profile'); };
  // change your own password (e.g. after someone else set it up for you)
  $('#cpw').onclick = () => U.sheet(`<h3>${t('changePw')}</h3>
      <input id="np1" type="password" autocomplete="new-password" placeholder="${t('newPw')}">
      <input id="np2" type="password" autocomplete="new-password" placeholder="${t('newPw2')}" style="margin-top:8px">
      <div id="npe" class="muted" style="color:var(--bad);min-height:20px;margin-top:6px" aria-live="polite"></div>
      <button class="btn" id="nps">${t('save')}</button>`, (sh, close) => {
    const e = sh.querySelector('#npe');
    sh.querySelector('#nps').onclick = async () => {
      const a = sh.querySelector('#np1').value, b = sh.querySelector('#np2').value;
      if (a.length < 6) return (e.textContent = t('pwShort'));
      if (a !== b) return (e.textContent = t('pwNoMatch'));
      const { error } = await U.sb.auth.updateUser({ password: a });
      if (error) return (e.textContent = U.authErr(error.message));
      close(); U.toast(t('pwChanged'));
    };
  });
  $('#lo').onclick = async () => { if (await U.ask(t('logoutAsk'), t('logout'))) U.logout(); };
};

// ---------- my "ouch" voices (played on my 3D figure when it is hit) ----------
function ouchList(uid) { return U.getJson('ouch:' + uid, []); }
function ouchSheet() {
  U.sheet(`<h3>${tMe('ouchVoice')}</h3><div class="muted" style="margin-bottom:12px">${tMe('ouchHelp')}</div><div id="ol" class="group"></div>
    <button class="btn" id="orec" style="margin-top:12px" disabled>${I('mic', 20)} ${t('ouchRec')}</button>`, (s, close) => {
    let list = [], rec = null, stopT, gone = false;
    close.on(() => { gone = true; clearTimeout(stopT); if (rec) { rec._drop = true; rec.stop(); rec = null; } });
    const save = () => U.setSetting('ouch:' + U.uid, JSON.stringify(list));
    const draw = () => {
      $('#ol', s).classList.toggle('hidden', !list.length);
      $('#ol', s).innerHTML = list.map((p, i) => `<div class="cell plain" style="display:flex;align-items:center;gap:12px"><button class="link" data-p="${i}">${I('play', 22)}</button><span class="grow">${t('ouchOne')} ${i + 1}</span><button class="muted" data-d="${i}">${I('trash', 20)}</button></div>`).join('');
      $$('[data-p]', s).forEach((b) => (b.onclick = async () => { const a = new Audio(await U.mediaUrl(list[+b.dataset.p])); a.play().catch(() => {}); }));
      $$('[data-d]', s).forEach((b) => (b.onclick = async () => { const [p] = list.splice(+b.dataset.d, 1); draw(); await save(); U.sb.storage.from('media').remove([p]); }));
      const btn = $('#orec', s); btn.disabled = !rec && list.length >= 6;
      btn.innerHTML = rec ? `${I('stop', 20)} ${t('ouchStop')}` : list.length >= 6 ? t('ouchMax') : `${I('mic', 20)} ${t('ouchRec')}`;
      btn.classList.toggle('rec', !!rec);
    };
    const stop = () => { clearTimeout(stopT); if (rec) { rec.stop(); rec = null; draw(); } };
    $('#orec', s).onclick = async () => {
      if (rec) return stop();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (gone) return stream.getTracks().forEach((tr) => tr.stop());
        const mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
        const r = new MediaRecorder(stream, { mimeType: mime }); const chunks = [];
        r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        r.onstop = async () => {
          stream.getTracks().forEach((tr) => tr.stop());
          if (r._drop || !chunks.length) return;
          try { const p = await U.upload(new Blob(chunks, { type: mime }), 'voices', mime.includes('mp4') ? 'm4a' : 'webm'); list.push(p); await save(); draw(); }
          catch (e) { U.toast(t('error')); }
        };
        r.start(); rec = r; draw();
        stopT = setTimeout(stop, 2500); // short sounds only
      } catch (e) { U.toast(U.micErr(e)); }
    };
    ouchList(U.uid).then((l) => { if (gone) return; list = l; $('#orec', s).disabled = false; draw(); }).catch(() => { close(); U.toast(t('offline')); });
  });
}
