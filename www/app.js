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
    const { data } = await this.sb.auth.getSession();
    if (!data.session) return this.showLogin();
    await this.boot(data.session.user);
  },

  async boot(user) {
    this.uid = user.id;
    await this.loadProfiles();
    if (!this.me || !this.me.name) return this.showSetup();
    if (this.me.lang && this.me.lang !== LANG) setLang(this.me.lang);
    // keep my timezone fresh
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (this.me.tz !== tz) this.sb.from('profiles').update({ tz }).eq('id', this.uid).then(() => {});
    if (localStorage.getItem('us_pin')) await this.askPin();
    this.connect();
    this.renderTabs();
    const hash = location.hash.replace('#', '');
    this.go(hash && this.screens[hash] ? hash : 'home');
    document.addEventListener('visibilitychange', () => this.onVisibility());
    this.watchTables();
    this.refreshUnread();
    if (NATIVE) {
      if (this._apns) this.sb.from('push_subs').upsert({ endpoint: 'apns:' + this._apns, owner: this.uid, sub: { apns: this._apns } }).then(() => {});
      P.PushNotifications.checkPermissions().then((st) => (st.receive === 'prompt' || st.receive === 'prompt-with-rationale' ? this.enablePush() : st.receive === 'granted' && P.PushNotifications.register())).catch(() => {});
    }
    if (window.Calls) Calls.init();
    if (window.Chat) Chat.init();
    if (window.Draw) Draw.init();
    if (window.Walkie) Walkie.init();
    if (window.ParrotMore) ParrotMore.init();
    this.seedMemories();
  },

  // memories waiting in the private database (settings 'seed:memories'): added once by the first phone that signs in
  async seedMemories() {
    try {
      const { data } = await this.sb.from('settings').select('*').eq('key', 'seed:memories').maybeSingle();
      if (!data) return;
      await this.sb.from('settings').delete().eq('key', 'seed:memories');
      const list = JSON.parse(data.value || '[]');
      const { error } = list.length ? await this.sb.from('memories').insert(list.map((m) => ({ title: m.title, note: m.note, day: m.day }))) : {};
      if (error) await this.setSetting('seed:memories', data.value);
    } catch (e) {}
  },
  async loadProfiles() {
    const { data } = await this.sb.from('profiles').select('*');
    this.me = (data || []).find((p) => p.id === this.uid) || null;
    this.partner = (data || []).find((p) => p.id !== this.uid) || null;
    try { if (this.me && this.partner) localStorage.setItem('us_names', JSON.stringify([this.me.name, this.partner.name])); } catch (e) {}
  },

  // ---------- login ----------
  showLogin(signup = false) {
    $('#tabs').classList.add('hidden');
    $('#view').innerHTML = `
      <div class="col" style="max-width:380px;margin:12vh auto 0">
        <div class="center"><img src="icons/icon-180.png" width="88" height="88" style="border-radius:20px"><h1 style="margin:14px 0 4px">Us</h1><div class="muted">${t('welcome')}</div></div>
        <input id="em" type="email" placeholder="${t('email')}" autocomplete="email">
        <input id="pw" type="password" placeholder="${t('password')}" autocomplete="${signup ? 'new-password' : 'current-password'}">
        <button class="btn" id="go">${signup ? t('signup') : t('login')}</button>
        <button class="btn ghost" id="sw">${signup ? t('haveAcc') : t('noAcc')}</button>
        <button class="link" id="lg">${LANG === 'ar' ? 'English' : 'عربي'}</button>
        <div id="err" class="center" style="color:var(--bad)"></div>
      </div>`;
    $('#sw').onclick = () => this.showLogin(!signup);
    $('#lg').onclick = () => { setLang(LANG === 'ar' ? 'en' : 'ar'); this.showLogin(signup); };
    $('#go').onclick = async () => {
      const email = $('#em').value.trim(), password = $('#pw').value;
      $('#go').disabled = true; $('#err').textContent = '';
      const r = signup ? await this.sb.auth.signUp({ email, password }) : await this.sb.auth.signInWithPassword({ email, password });
      $('#go').disabled = false;
      if (r.error) return ($('#err').textContent = r.error.message);
      if (!r.data.session) return ($('#err').textContent = LANG === 'ar' ? 'افتح الإيميل واضغط على لينك التأكيد، وبعدين ادخل.' : 'Open your email, confirm, then log in.');
      this.boot(r.data.user);
    };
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
      const { error } = await this.sb.from('profiles').upsert(row);
      if (error) return this.toast(error.message);
      this.boot({ id: this.uid });
    };
  },

  // ---------- realtime ----------
  connect() {
    if (this.chan) this.sb.removeChannel(this.chan);
    this.chan = this.sb.channel('us', { config: { broadcast: { self: false }, presence: { key: this.uid } } });
    this.chan.on('broadcast', { event: '*' }, ({ event, payload }) => {
      (this.handlers[event] || []).forEach((fn) => { try { fn(payload || {}); } catch (e) { console.error(e); } });
    });
    this.chan.on('presence', { event: 'sync' }, () => {
      const st = this.chan.presenceState();
      const was = this.online;
      this.online = Object.keys(st).some((k) => k !== this.uid);
      if (was !== this.online) this.emitLocal('presence');
    });
    this.chan.subscribe(async (s) => {
      if (s === 'SUBSCRIBED') { await this.chan.track({ at: Date.now() }); this.emitLocal('connected'); }
    });
  },
  on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); },
  off(ev, fn) { this.handlers[ev] = (this.handlers[ev] || []).filter((f) => f !== fn); },
  emitLocal(ev, p = {}) { (this.handlers[ev] || []).forEach((fn) => fn(p)); },
  send(ev, payload = {}) { if (this.chan) this.chan.send({ type: 'broadcast', event: ev, payload }); },
  push(type, tag) { this.sb.functions.invoke('push', { body: { type, tag } }).catch(() => {}); },

  onVisibility() {
    if (document.hidden) {
      this.sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', this.uid).then(() => {});
      this.chan && this.chan.untrack();
    } else {
      if (!this.chan || this.chan.state !== 'joined') this.connect(); else this.chan.track({ at: Date.now() });
      if (localStorage.getItem('us_pin') && Date.now() - (this._hiddenAt || 0) > 60000) this.askPin();
      this.emitLocal('resume');
      this.refreshUnread();
    }
    if (document.hidden) this._hiddenAt = Date.now();
  },

  watchTables() {
    this.sb.channel('db')
      .on('postgres_changes', { event: '*', schema: 'public' }, (p) => this.emitLocal('db:' + p.table, p))
      .subscribe();
    this.on('db:profiles', async () => { await this.loadProfiles(); this.emitLocal('profiles'); });
    this.on('db:messages', () => this.refreshUnread());
  },

  async refreshUnread() {
    if (!this.uid) return;
    const { count } = await this.sb.from('messages').select('id', { count: 'exact', head: true }).neq('sender', this.uid).is('seen_at', null);
    this.unread = count || 0;
    this.renderTabs();
    if (navigator.setAppBadge) (this.unread ? navigator.setAppBadge(this.unread) : navigator.clearAppBadge()).catch(() => {});
  },

  // ---------- navigation ----------
  renderTabs() {
    const tabs = [['home', 'home'], ['chat', 'chat'], ['parrot', 'parrot'], ['calls', 'phone'], ['memories', 'photo'], ['more', 'more']];
    const nav = $('#tabs');
    nav.classList.remove('hidden');
    nav.innerHTML = tabs.map(([k, ic]) => { const on = this.tab === k || (k === 'more' && !tabs.some((x) => x[0] === this.tab)); return `<button data-k="${k}" class="${on ? 'on' : ''}">${I(on ? ic + 'F' : ic)}${t(k)}${k === 'chat' && this.unread ? `<span class="badge">${this.unread}</span>` : ''}</button>`; }).join('');
    $$('#tabs button').forEach((b) => (b.onclick = () => this.go(b.dataset.k)));
  },
  go(name, arg) {
    if (!this.screens[name]) name = 'home';
    if (this._leave) { try { this._leave(); } catch (e) {} this._leave = null; }
    this.tab = name;
    history.replaceState(null, '', '#' + name);
    const v = $('#view');
    v.className = 'screen';
    v.scrollTop = 0;
    this.renderTabs();
    this.screens[name](v, arg);
  },
  onLeave(fn) { this._leave = fn; },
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
    bg.onclick = (e) => { if (e.target === bg) bg.remove(); };
    document.body.appendChild(bg);
    const close = () => bg.remove();
    onMount && onMount(bg.querySelector('.sheet'), close);
    return close;
  },
  burst(emoji) {
    const el = document.createElement('div'); el.id = 'burst'; el.textContent = emoji; document.body.appendChild(el);
    setTimeout(() => el.remove(), 1700);
  },
  beep(freq = 660, ms = 160) {
    try {
      const ac = this._ac || (this._ac = new (window.AudioContext || window.webkitAudioContext)());
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = freq; g.gain.value = 0.08; o.connect(g); g.connect(ac.destination);
      o.start(); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + ms / 1000); o.stop(ac.currentTime + ms / 1000);
    } catch (e) {}
  },

  // ---------- media ----------
  async upload(blob, folder, ext) {
    const path = `${folder}/${this.uid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await this.sb.storage.from('media').upload(path, blob, { contentType: blob.type, upsert: false });
    if (error) throw error;
    if (folder === 'chat') this.cleanupMedia();
    return path;
  },
  async mediaUrl(path) {
    if (!path) return '';
    const c = this.mediaCache[path];
    if (c && c.exp > Date.now()) return c.url;
    const { data } = await this.sb.storage.from('media').createSignedUrl(path, 60 * 60 * 24);
    const url = data ? data.signedUrl : '';
    this.mediaCache[path] = { url, exp: Date.now() + 23 * 3600 * 1000 };
    return url;
  },
  async fillMedia(root) {
    for (const el of $$('[data-media]', root)) {
      const url = await this.mediaUrl(el.dataset.media);
      if (el.tagName === 'DIV') el.style.backgroundImage = `url("${url}")`; else el.src = url;
      el.removeAttribute('data-media');
    }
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
  pickImage() {
    return new Promise((res) => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
      i.onchange = () => res(i.files[0] || null); i.click();
    });
  },
  // when photos near the 1 GB free limit, delete the oldest CHAT photos (memories are never deleted)
  async cleanupMedia() {
    if (this._cleaning) return; this._cleaning = true;
    try {
      const { data: used } = await this.sb.rpc('media_usage');
      if ((used || 0) < 900 * 1024 * 1024) return;
      const { data: old } = await this.sb.from('messages').select('id, body').in('kind', ['image', 'voice']).eq('deleted', false).order('created_at').limit(40);
      if (!old || !old.length) return;
      await this.sb.storage.from('media').remove(old.map((m) => m.body));
      await this.sb.from('messages').update({ deleted: true, body: null }).in('id', old.map((m) => m.id));
    } finally { this._cleaning = false; }
  },

  // ---------- time ----------
  fmtTime(d, tz) { try { return new Date(d).toLocaleTimeString(LANG === 'ar' ? 'ar-EG' : 'en-GB', { hour: 'numeric', minute: '2-digit', timeZone: tz || undefined }); } catch (e) { return new Date(d).toLocaleTimeString(); } },
  fmtDate(d) { return new Date(d).toLocaleDateString(LANG === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); },
  ago(d) {
    const s = (Date.now() - new Date(d)) / 1000;
    if (s < 60) return LANG === 'ar' ? 'دلوقتي' : 'just now';
    if (s < 3600) return LANG === 'ar' ? `من ${Math.floor(s / 60)} دقيقة` : `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return LANG === 'ar' ? `من ${Math.floor(s / 3600)} ساعة` : `${Math.floor(s / 3600)} h ago`;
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
    const { data } = await this.sb.from('settings').select('*');
    const o = {}; (data || []).forEach((r) => (o[r.key] = r.value)); return o;
  },
  setSetting(key, value) { return this.sb.from('settings').upsert({ key, value }); },

  // ---------- iPhone app (native) ----------
  nativeSetup() {
    const tabFor = (type) => (['call', 'video', 'missed'].includes(type) ? 'calls' : type === 'letter' ? 'letters' : ['moon', 'moonboth'].includes(type) ? 'moon' : type === 'game' ? 'games' : 'chat');
    P.PushNotifications.addListener('registration', async ({ value }) => {
      if (!this.uid) return (this._apns = value);
      await this.sb.from('push_subs').upsert({ endpoint: 'apns:' + value, owner: this.uid, sub: { apns: value } });
    });
    P.PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
      const d = (a.notification && a.notification.data) || {};
      setTimeout(() => this.uid && this.go(tabFor(d.type)), 300);
    });
    P.App.addListener('appStateChange', ({ isActive }) => { if (isActive) P.PushNotifications.removeAllDeliveredNotifications().catch(() => {}); });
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
          <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k) => `<button data-k="${k}">${k}</button>`).join('')}</div>`;
        $$('button', el).forEach((b) => (b.onclick = async () => {
          const k = b.dataset.k; if (k === '') return;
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

// ================= HOME =================
U.screens.home = async (v) => {
  const me = U.me, p = U.partner;
  v.innerHTML = `
    <div class="hstars" aria-hidden="true">${Array.from({ length: 34 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;animation-delay:${(Math.random() * 4).toFixed(1)}s;--s:${(1 + Math.random() * 2).toFixed(1)}px"></i>`).join('')}</div>
    <div class="hbar"><div class="hbrand">Us<svg viewBox="0 0 16 16" width="15" height="15"><path d="M8 .5C8.7 5.6 10.4 7.3 15.5 8 10.4 8.7 8.7 10.4 8 15.5 7.3 10.4 5.6 8.7.5 8 5.6 7.3 7.3 5.6 8 .5Z" fill="currentColor"/></svg></div><button id="gear" class="link" aria-label="${t('settings')}" style="padding:6px">${I('gear', 24)}</button></div>
    <div class="couple" style="margin-top:30px">${U.avatarHtml(me)}${U.avatarHtml(p)}</div>
    <div class="hello">${h(me.name)} <span class="hstar">✦</span> ${h(U.partnerName())}</div><div class="muted center" id="hst">${h(U.status())}</div>
    <div id="sinceTop"></div>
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
  U.fillMedia(v);
  const tick = () => {
    $('#tmA') && ($('#tmA').textContent = U.fmtTime(Date.now(), me.tz));
    $('#tmB') && ($('#tmB').textContent = p && p.tz ? U.fmtTime(Date.now(), p.tz) : '—');
    $$('[data-cd]').forEach((el) => (el.textContent = countdown(el.dataset.cd).txt));
    $$('[data-since]').forEach((el) => {
      const ms = Math.max(0, Date.now() - new Date(String(el.dataset.since).slice(0, 10) + 'T00:00:00')), d = Math.floor(ms / 86400000), r = Math.floor((ms % 86400000) / 1000);
      const p2 = (n) => String(n).padStart(2, '0');
      el.innerHTML = `<span class="sd">${d}</span> <span class="su">${t('days')}</span><span class="sclock">${p2(Math.floor(r / 3600))}:${p2(Math.floor(r / 60) % 60)}:${p2(r % 60)}</span>`;
    });
  };
  const st = await U.getSettings();
  const ctr = (key, label, mode) => {
    const val = st[key];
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
  U.onLeave(() => { clearInterval(iv); U.off('presence', onP); });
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
    $('#sv', s).onclick = async () => { const d = $('#dt', s).value; if (!d) return; await U.setSetting(key, new Date(d).toISOString()); close(); U.go('home'); };
    const rm = $('#rm', s); if (rm) rm.onclick = async () => { await U.sb.from('settings').delete().eq('key', key); close(); U.go('home'); };
  });
}
U.on('db:settings', (p) => { const k = (p && p.new && p.new.key) || ''; if (/^recv:/.test(k)) return; if (U.tab === 'home') U.go('home'); });
U.on('profiles', () => { if (U.tab === 'home') U.go('home'); });

// ================= MORE =================
U.screens.more = (v) => {
  const cell = ([k, ic, col, l]) => `<button class="cell" data-k="${k}" style="--c:${col[0] === '#' ? col : 'var(--' + col + ')'}"><span class="mic">${I(ic)}</span><span class="grow">${l}</span>${I('chevron', 18, 'chev')}</button>`;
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
    <div class="emojis" style="flex-wrap:wrap;border-radius:12px">${moods.map((m) => `<button data-m="${m}" style="padding:2px 4px;${me.mood === m ? 'background:var(--fill2);border-radius:10px' : ''}">${m}</button>`).join('')}</div>
    <div class="group">
      <button class="cell" id="nt">${sq('bell', 'red')}<span class="grow">${t('notifications')}</span><span class="val">${push ? '✓' : t('enableNotif')}</span></button>
      <button class="cell" id="pin">${sq('lock', 'blue')}<span class="grow">${t('lock')}</span><span class="val">${localStorage.getItem('us_pin') ? '✓' : ''}</span></button>
      <button class="cell" id="thm">${sq('sparkles', 'purple')}<span class="grow">${t('theme')}</span><span class="val">${h(t('th_' + U.theme()))}</span>${I('chevron', 18, 'chev')}</button>
      <button class="cell" id="ouch">${sq('mic', 'orange')}<span class="grow">${tMe('ouchVoice')}</span>${I('chevron', 18, 'chev')}</button>
      <button class="cell" id="wp">${sq('wall', 'indigo')}<span class="grow">${t('wallpaper')}</span>${I('chevron', 18, 'chev')}</button>
      ${localStorage.getItem('us_wall') ? `<button class="cell" id="wpx">${sq('x', 'orange')}<span class="grow">${t('removeWallpaper')}</span></button>` : ''}
    </div>
    <div class="group"><button class="cell" id="cpw">${sq('lock', 'gray')}<span class="grow">${t('changePw')}</span>${I('chevron', 18, 'chev')}</button></div>
    <div class="group"><button class="cell plain" id="lo" style="justify-content:center;color:var(--red)">${t('logout')}</button></div>`;
  U.fillMedia(v);
  $('#av').onclick = async () => {
    const f = await U.pickImage(); if (!f) return;
    const path = await U.upload(await U.compress(f, 600), 'avatars', 'jpg');
    await U.sb.from('profiles').update({ avatar: path }).eq('id', U.uid); await U.loadProfiles(); U.go('profile');
  };
  $('#sv').onclick = async () => {
    const c = CITIES[$('#ct').value];
    const lang = $('#lg').value;
    const row = { name: $('#nm').value.trim() || me.name, partner_nick: $('#nk').value.trim() || null, lang, gender: $('#gd').value };
    if (c) Object.assign(row, { city: c[1], lat: c[2], lon: c[3] });
    const { error } = await U.sb.from('profiles').update(row).eq('id', U.uid);
    if (error) return U.toast(t('error'));
    setLang(lang); await U.loadProfiles(); U.toast('✓'); U.go('profile');
  };
  $$('[data-m]', v).forEach((b) => (b.onclick = async () => { await U.sb.from('profiles').update({ mood: b.dataset.m }).eq('id', U.uid); await U.loadProfiles(); U.go('profile'); }));
  $('#wp').onclick = async () => {
    const f = await U.pickImage(); if (!f) return;
    const b = await U.compress(f, 1200, 0.7);
    const r = new FileReader(); r.onload = () => { try { localStorage.setItem('us_wall', r.result); U.toast('✓'); U.go('profile'); } catch (e) { U.toast(t('error')); } }; r.readAsDataURL(b);
  };
  const wpx = $('#wpx'); if (wpx) wpx.onclick = () => { localStorage.removeItem('us_wall'); U.go('profile'); };
  $('#pin').onclick = () => {
    if (localStorage.getItem('us_pin')) { localStorage.removeItem('us_pin'); return U.go('profile'); }
    U.sheet(`<h3>${t('setPin')}</h3><input id="pn" inputmode="numeric" maxlength="4" pattern="[0-9]*" style="font-size:28px;text-align:center;letter-spacing:12px"><button class="btn" id="ok" style="margin-top:12px">${t('save')}</button>`, (s, close) => {
      $('#ok', s).onclick = async () => { const p = $('#pn', s).value; if (!/^\d{4}$/.test(p)) return; localStorage.setItem('us_pin', await sha(p)); close(); U.go('profile'); };
    });
  };
  $('#ouch').onclick = () => ouchSheet();
  $('#thm').onclick = () => U.themeSheet();
  $('#nt').onclick = async () => { if (await U.enablePush()) U.go('profile'); };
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
      if (error) return (e.textContent = error.message);
      close(); U.toast(t('pwChanged'));
    };
  });
  $('#lo').onclick = async () => { await U.sb.auth.signOut(); localStorage.removeItem('us_pin'); location.reload(); };
};

// ---------- my "ouch" voices (played on my 3D figure when it is hit) ----------
async function ouchList(uid) {
  const { data } = await U.sb.from('settings').select('value').eq('key', 'ouch:' + uid).maybeSingle();
  try { return JSON.parse((data && data.value) || '[]'); } catch (e) { return []; }
}
function ouchSheet() {
  U.sheet(`<h3>${tMe('ouchVoice')}</h3><div class="muted" style="margin-bottom:12px">${tMe('ouchHelp')}</div><div id="ol" class="group"></div>
    <button class="btn" id="orec" style="margin-top:12px">${I('mic', 20)} ${t('ouchRec')}</button>`, (s) => {
    let list = [], rec = null, stopT;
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
        const mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
        const r = new MediaRecorder(stream, { mimeType: mime }); const chunks = [];
        r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        r.onstop = async () => {
          stream.getTracks().forEach((tr) => tr.stop());
          if (!chunks.length) return;
          try { const p = await U.upload(new Blob(chunks, { type: mime }), 'voices', mime.includes('mp4') ? 'm4a' : 'webm'); list.push(p); await save(); draw(); }
          catch (e) { U.toast(t('error')); }
        };
        r.start(); rec = r; draw();
        stopT = setTimeout(stop, 2500); // short sounds only
      } catch (e) { U.toast(t('error')); }
    };
    ouchList(U.uid).then((l) => { list = l; draw(); });
  });
}
