// Chat: messages, photos, voice notes, replies, reactions, pins, search, typing, seen
const Chat = (window.Chat = {
  msgs: [], pins: [], qs: {}, replyTo: null, rec: null, open: false, oldestLoaded: false, newestLoaded: true, stick: true,

  init() {
    try { if (!this.msgs.length) this.msgs = JSON.parse(localStorage.getItem('us_chat') || '[]'); } catch (e) {}
    this.loadOut();
    U.on('typing', () => {
      U.partnerTyping = true; this.updateHead();
      clearTimeout(this._tt); this._tt = setTimeout(() => { U.partnerTyping = false; this.updateHead(); }, 3500);
    });
    U.on('presence', () => this.updateHead());
    U.on('profiles', () => this.updateHead());
    U.on('db:messages', (p) => this.onChange(p));
    // load first, then mark as seen: marking before the new ones arrive would leave them without blue ticks
    U.on('resume', () => { if (this.open) this.load().then(() => this.markSeen()); else this.checkHug(); this.ackLatest(); this.loadRecv(); this.flushOut(); });
    U.on('connected', () => { this.flushOut(); if (this.open && this._gap) this.load().then(() => this.markSeen()); this._gap = true; });
    // delivery ticks: each phone keeps the id of the last message it received in settings 'recv:<its uid>'
    U.on('db:settings', (p) => { const r = p.new || {}; if (U.partner && r.key === 'recv:' + U.partner.id) { this.recv = +r.value || 0; if (this.open) this.render(false); } });
    this.checkHug(); this.ackLatest(); this.loadRecv(); this.flushOut();
  },
  recv: 0,
  async loadRecv() {
    if (!U.partner) return;
    const { data, error } = await U.sb.from('settings').select('*').eq('key', 'recv:' + U.partner.id).maybeSingle();
    if (error) return;
    const v = data ? +data.value || 0 : 0;
    if (v !== this.recv) { this.recv = v; if (this.open) this.render(false); }
  },
  // tell the other phone its messages reached this one
  ack(id) {
    if (!id || id <= (this._acked || 0)) return;
    const was = this._acked || 0; this._acked = id;
    U.setSetting('recv:' + U.uid, String(id)).then((r) => { if (r && r.error) this._acked = was; }, () => { this._acked = was; });
  },
  async ackLatest() {
    const { data } = await U.sb.from('messages').select('id').neq('sender', U.uid).order('id', { ascending: false }).limit(1);
    if (data && data[0]) this.ack(data[0].id);
  },
  // a make-up that came while the app was closed: play the hug as soon as the app opens, whatever the screen
  async checkHug() {
    const { data } = await U.sb.from('messages').select('*').eq('kind', 'makeup').neq('sender', U.uid).is('seen_at', null).order('created_at', { ascending: false }).limit(1);
    if (data && data[0]) this.hugFor(data[0]);
  },

  // the newest messages. What is already on the screen stays, so coming back to the app doesn't move you
  async load() {
    const { data, error } = await U.sb.from('messages').select('*').order('created_at', { ascending: false }).limit(80);
    if (error || !data) { this.render(!this._shown); return; }
    const fresh = data.slice().reverse(), real = this.msgs.filter((m) => !m._tmp), last = real[real.length - 1];
    const joins = this.newestLoaded && last && fresh.length && real.some((m) => m.id === fresh[0].id); // the two lists overlap: keep the older part
    const older = joins ? real.filter((m) => m.id < fresh[0].id) : [];
    if (!joins) this.oldestLoaded = data.length < 80;
    this.msgs = older.concat(fresh, this.pending()); this.newestLoaded = true;
    this.render(!this._shown); this._shown = true; this.cache(); this.loadPins();
    // a make-up that came while the app was closed: show the hug once
    const mk = this.msgs.filter((m) => m.kind === 'makeup' && m.sender !== U.uid && !m.seen_at).pop();
    if (mk) this.hugFor(mk);
  },
  cache() { clearTimeout(this._ct); this._ct = setTimeout(() => { if (this.newestLoaded) try { localStorage.setItem('us_chat', JSON.stringify(this.msgs.filter((m) => !m._tmp).slice(-60))); } catch (e) {} }, 800); },
  async loadPins() { const { data } = await U.sb.from('messages').select('*').eq('pinned', true).eq('deleted', false).order('created_at', { ascending: true }).limit(100); if (data) { this.pins = data; this.pinbar(); } },
  hugFor(m) {
    const k = 'us_hug_' + m.id;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) { if ((this._hugged = this._hugged || {})[k]) return; this._hugged[k] = 1; }
    const go = () => { if (!(window.Hug && Hug.show(m))) { U.burst('🤗'); U.haptic('beat'); } };
    if (window.__introP) window.__introP.then(go); else go();
  },
  async loadOlder() {
    const first = this.msgs.find((m) => !m._tmp);
    if (this.oldestLoaded || this._loadingOld || !first || !this._shown) return;
    this._loadingOld = true;
    const { data, error } = await U.sb.from('messages').select('*').lt('created_at', first.created_at).order('created_at', { ascending: false }).limit(80);
    this._loadingOld = false;
    if (error) return;
    if (!data || !data.length) { this.oldestLoaded = true; return; }
    const box = $('#msgs'); if (!box) return; const before = box.scrollHeight - box.scrollTop;
    this.msgs = data.reverse().concat(this.msgs);
    this.render(false);
    box.scrollTop = box.scrollHeight - before;
  },

  onChange(p) {
    const row = p.new;
    if (p.eventType === 'INSERT') {
      if (row.sender === U.uid) this.settle(row);
      if (this.newestLoaded && !this.msgs.some((m) => m.id === row.id)) this.add(row);
      if (row.sender !== U.uid) { this.ack(row.id); U.partnerTyping = false; this.updateHead(); if (this.open && !document.hidden && this.newestLoaded) this.markSeen(); else U.beep(880, 120); if (row.kind === 'miss') { U.burst('❤️'); U.haptic('beat'); } if (row.kind === 'makeup') this.hugFor(row); }
    } else if (p.eventType === 'UPDATE') {
      const i = this.msgs.findIndex((m) => m.id === row.id); if (i >= 0) this.msgs[i] = row;
      const j = this.pins.findIndex((m) => m.id === row.id), on = row.pinned && !row.deleted;
      if (j >= 0 && !on) this.pins.splice(j, 1); else if (j >= 0) this.pins[j] = row; else if (on) { this.pins.push(row); this.pins.sort((x, y) => x.id - y.id); }
    }
    this.cache();
    if (this.open) this.render(p.eventType === 'INSERT' && row.sender === U.uid);
  },
  // a saved message goes after the other saved ones, before anything still being sent
  add(row) { const i = this.msgs.findIndex((m) => m._tmp); if (i < 0) this.msgs.push(row); else this.msgs.splice(i, 0, row); },

  async markSeen() {
    if (!this.msgs.some((m) => m.sender !== U.uid && !m._tmp && !m.seen_at)) return;
    await U.sb.from('messages').update({ seen_at: new Date().toISOString() }).neq('sender', U.uid).is('seen_at', null);
    U.refreshUnread();
  },

  updateHead() { const e = $('#cst'); if (e) e.textContent = U.status(); },

  // ---------- screen ----------
  screen(v) {
    this.open = true;
    v.className = 'screen noscroll';
    const wall = localStorage.getItem('us_wall');
    this._shown = false; this.stick = true;
    v.innerHTML = `
      <div class="chat-head">${U.avatarHtml(U.partner, 'sm')}
        <div class="grow"><div class="name">${h(U.partnerName())}</div><div class="st" id="cst">${h(U.status())}</div></div>
        <button class="act" id="cSearch">${I('search', 22)}</button><button class="act" id="cVid">${I('video', 26)}</button><button class="act" id="cAud">${I('phone', 23)}</button></div>
      <div id="pinbar" class="hidden"></div>
      <div class="msgwrap"><div id="msgs" style="${wall ? `background-image:url(${wall})` : ''}"></div><button id="cEnd" class="hidden" aria-label="${t('newest')}">${I('chevron', 20)}</button></div>
      <div id="replybar" class="hidden"></div>
      <div class="composer">
        <button class="cbtn round" id="cPh">${I('plus', 22)}</button>
        <div class="inputwrap"><textarea id="cIn" rows="1" placeholder="${LANG === 'ar' ? 'رسالة' : 'Message'}"></textarea>
        <button class="cbtn mic" id="cMic">${I('mic', 22)}</button>
        <button class="cbtn send hidden" id="cSend">${I('up', 30)}</button></div>
      </div>`;
    U.fillMedia(v);
    const inp = $('#cIn');
    inp.oninput = () => {
      inp.style.height = 'auto'; inp.style.height = Math.min(110, inp.scrollHeight) + 'px';
      const has = inp.value.trim().length > 0;
      $('#cSend').classList.toggle('hidden', !has); $('#cMic').classList.toggle('hidden', has);
      if (has && Date.now() - (this._lastTyping || 0) > 2000) { this._lastTyping = Date.now(); U.send('typing'); }
    };
    $('#cSend').onclick = () => this.sendText();
    $('#cPh').onclick = () => this.sendMedia();
    $('#cMic').onclick = () => this.toggleRec();
    $('#cAud').onclick = () => Calls.start('audio');
    $('#cVid').onclick = () => Calls.start('video');
    $('#cSearch').onclick = () => this.search();
    const box = $('#msgs'), end = $('#cEnd');
    box.onscroll = () => {
      const left = box.scrollHeight - box.scrollTop - box.clientHeight;
      this.stick = left < 120; end.classList.toggle('hidden', left < 500 && this.newestLoaded);
      if (box.scrollTop < 60) this.loadOlder();
    };
    end.onclick = () => this.toEnd(true);
    // a photo that finishes loading makes its bubble taller: stay at the last message
    for (const ev of ['load', 'error']) box.addEventListener(ev, () => { if (this.stick) box.scrollTop = box.scrollHeight; }, true);
    // the keyboard opening makes the chat shorter: keep the last message in view
    if (window.ResizeObserver) new ResizeObserver(() => { if (this.stick) box.scrollTop = box.scrollHeight; }).observe(box);
    // hold a message for its menu; a tap on a photo or video opens it
    let hold = null, held = false, hx = 0, hy = 0; const drop = () => { clearTimeout(hold); hold = null; };
    box.addEventListener('pointerdown', (e) => { held = false; drop(); const m = e.target.closest('.msg'); if (!m || e.target.closest('audio, a, button') || m.classList.contains('fail')) return; hx = e.clientX; hy = e.clientY; hold = setTimeout(() => { held = true; U.haptic('light'); this.menu(+m.dataset.id); }, 420); });
    box.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hx, e.clientY - hy) > 8) drop(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => box.addEventListener(ev, drop)); box.oncontextmenu = (e) => e.preventDefault();
    box.onclick = (e) => {
      if (held) { held = false; return; }
      const x = e.target, mk = x.closest('[data-makeup]'), q = x.closest('.quote'), m = x.closest('.msg');
      if (mk) return this.makeUp(+mk.dataset.makeup);
      if (x.closest('a') || x.tagName === 'AUDIO' || !m) return;
      if (q) return this.jump(+q.dataset.to);
      if (m.classList.contains('fail')) return this.failMenu(m.dataset.id);
      if (x.closest('.ph, .vd')) return this.view(+m.dataset.id);
      this.menu(+m.dataset.id);
    };
    U.onLeave(() => { this.open = false; this.stopRec(true); if (!this.newestLoaded) { this.msgs = this.pending(); this.newestLoaded = true; } });
    if (this.msgs.length) this.render(true); // what this phone already has shows at once
    return this.load().then(() => this.markSeen());
  },
  async toEnd(smooth) {
    if (!this.newestLoaded) { this.msgs = this.pending(); this._shown = false; await this.load(); this.markSeen(); }
    const box = $('#msgs'); if (box) box.scrollTo({ top: box.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  },

  // only what changed is redrawn: a voice note keeps playing and photos don't flash
  render(toBottom) {
    const box = $('#msgs'); if (!box) return;
    const atBottom = this.stick || box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    const byId = {}; this.msgs.forEach((m) => (byId[m.id] = m));
    // iMessage-style groups: a tail on the last bubble of a run, a little gap when the sender changes
    const same = (x, y) => x && y && x.sender === y.sender && new Date(x.created_at).toDateString() === new Date(y.created_at).toDateString() && Math.abs(new Date(y.created_at) - new Date(x.created_at)) < 120000;
    let lastDay = ''; const items = [], need = [];
    this.msgs.forEach((m, i) => {
      const day = new Date(m.created_at).toDateString();
      if (day !== lastDay) { items.push({ k: 'd' + day, cls: 'daysep', b: U.fmtDate(m.created_at) }); lastDay = day; }
      if (m.reply_to && !byId[m.reply_to] && !(m.reply_to in this.qs)) need.push(m.reply_to);
      items.push(this.parts(m, byId, !same(m, this.msgs[i + 1]), i > 0 && !same(this.msgs[i - 1], m)));
    });
    this.patch(box, items);
    U.fillMedia(box);
    if (toBottom || atBottom) { this.stick = true; box.scrollTop = box.scrollHeight; requestAnimationFrame(() => { if (this.stick) box.scrollTop = box.scrollHeight; }); }
    if (need.length) this.loadQuotes([...new Set(need)]);
    this.pinbar();
  },
  patch(box, items) {
    const have = box._have || (box._have = new Map()), keep = new Set(); let at = box.firstChild;
    for (const it of items) {
      keep.add(it.k); let e = have.get(it.k);
      if (!e) {
        const el = document.createElement('div'); e = { el, v: {} }; have.set(it.k, e);
        if (it.id !== undefined) { el.id = 'm' + it.id; el.dataset.id = it.id; el.innerHTML = '<div class="pt"></div><div class="pt"></div><div class="meta"></div><div class="pt"></div>'; e.p = [...el.children]; }
      }
      if (e.v.cls !== it.cls) { const hl = e.el.classList.contains('hl'); e.el.className = e.v.cls = it.cls; if (hl) e.el.classList.add('hl'); }
      if (!e.p) { if (e.v.b !== it.b) e.el.textContent = e.v.b = it.b; }
      else ['q', 'b', 'm', 'r'].forEach((k, i) => { if (e.v[k] !== it[k]) e.p[i].innerHTML = e.v[k] = it[k]; });
      if (e.el === at) at = at.nextSibling; else box.insertBefore(e.el, at);
    }
    have.forEach((e, k) => { if (!keep.has(k)) { e.el.remove(); have.delete(k); } });
  },
  // a reply to a message from long ago: get that message so the quote shows
  async loadQuotes(ids) {
    ids.forEach((id) => (this.qs[id] = null));
    const { data, error } = await U.sb.from('messages').select('*').in('id', ids);
    if (error) return ids.forEach((id) => delete this.qs[id]);
    (data || []).forEach((m) => (this.qs[m.id] = m)); if (this.open && data && data.length) this.render(false);
  },
  pinbar() {
    const pb = $('#pinbar'), pins = this.pins; if (!pb) return;
    pb.classList.toggle('hidden', !pins.length); if (!pins.length) return;
    pb.innerHTML = `${I('pin', 16)}<span class="grow" dir="auto">${h(this.preview(pins[pins.length - 1]))}</span>${pins.length > 1 ? `<b>${pins.length}</b>` : ''}`; pb.onclick = () => this.showPins();
  },

  gone(m) { return /^old:/.test(m.body || '') ? t('oldMedia') : t('deleted'); }, // dropped by the server to make room, not by one of you
  preview(m) {
    if (!m) return '';
    if (m.deleted) return this.gone(m);
    return { image: '📷 ' + t('photo'), video: '🎥 ' + t('video'), voice: '🎤 ' + t('voice'), miss: '❤️', upset: '😤', makeup: '🤗' }[m.kind] || U.short(m.body, 80);
  },
  // links in a message open in Safari
  linked(txt) { return String(txt || '').split(/((?:https?:\/\/|www\.)[^\s<]+[^\s<.,:;!?،؛؟)\]}"'])/i).map((x, i) => (i % 2 ? `<a href="${h(/^www/i.test(x) ? 'https://' + x : x)}" target="_blank" rel="noopener noreferrer" dir="ltr">${h(x)}</a>` : h(x))).join(''); },

  parts(m, byId, tail, gs) {
    const mine = m.sender === U.uid;
    const reacts = Object.values(m.reactions || {});
    const cls = ['msg', mine ? 'me' : 'them', tail ? 'tail' : '', gs ? 'gs' : '', ['miss', 'upset', 'makeup'].includes(m.kind) ? 'miss' : '', ['image', 'video'].includes(m.kind) && !m.deleted ? 'media' : '', m.deleted ? 'del' : '', m._fail ? 'fail' : '', reacts.length ? 'has-react' : ''].filter(Boolean).join(' ');
    const src = m._url ? `src="${m._url}"` : `data-media="${h(m.body)}"`;
    let b;
    if (m.deleted) b = this.gone(m);
    else if (m.kind === 'image') b = `<img class="ph" ${src} alt="${t('photo')}">`;
    else if (m.kind === 'video') b = Viewer.coverHtml(m._name || m.body, m._cover) + (m._tmp && !m._fail ? '<span class="vd-up"><svg viewBox="0 0 36 36" width="46" height="46"><circle cx="18" cy="18" r="15.5"/><circle class="p" cx="18" cy="18" r="15.5" pathLength="100"/></svg></span>' : '');
    else if (m.kind === 'voice') b = `<audio controls preload="none" ${src}></audio>`;
    else if (m.kind === 'miss') b = `<span class="h">❤️</span>${h(m.body || '')}`;
    else if (m.kind === 'upset') b = `<span class="h">😤</span>${h(m.body || '')}${!mine && !this.madeUp(m, byId) ? `<button class="btn small" data-makeup="${m.id}" style="margin:8px auto 0">${t('makeUp')}</button>` : ''}`;
    else if (m.kind === 'makeup') b = `<span class="h">🤗</span>${h(m.body || '')}`;
    else b = `<span class="tx">${this.linked(m.body)}</span>`;
    const qm = m.reply_to && (byId[m.reply_to] || this.qs[m.reply_to]);
    return { k: 'm' + m.id, id: m.id, cls, b, q: qm ? `<div class="quote" dir="auto" data-to="${m.reply_to}">${h(this.preview(qm))}</div>` : '',
      m: m._fail ? `<span class="nosend">${t('notSent')}</span>` : `${m.pinned ? I('pin', 11) : ''}${U.fmtTime(m.created_at)} ${mine ? this.ticks(m) : ''}`, r: reacts.length ? `<div class="reacts">${reacts.map(h).join('')}</div>` : '' };
  },

  // WhatsApp-style ticks: clock while sending, one grey tick sent, two grey delivered, two blue seen
  ticks(m) {
    if (m._tmp) return '<svg class="tk wait" viewBox="0 0 16 16" width="13" height="13"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.3 1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
    const seen = !!m.seen_at, got = seen || (this.recv && m.id <= this.recv);
    const one = '<path d="M1.5 8.6l3.4 3.4L12 4.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>';
    const two = '<path d="M1 8.6l3.4 3.4L11.5 4.6M7.6 11.4l.6.6 7.1-7.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>';
    const lbl = seen ? t('tickSeen') : got ? t('tickGot') : t('tickSent');
    return `<svg class="tk ${seen ? 'seen' : got ? 'got' : 'sent'}" viewBox="0 0 17 16" width="${got ? 17 : 14}" height="14" role="img" aria-label="${lbl}">${got ? two : one}</svg>`;
  },

  // an upset message counts as answered once I reacted to it or a make-up message replies to it
  madeUp(m, byId) { return !!(m.reactions || {})[U.uid] || Object.values(byId).some((x) => x.kind === 'makeup' && x.reply_to === m.id); },

  jump(id) {
    const el = $('#m' + id), m = this.qs[id] || this.pins.find((x) => x.id === id);
    if (!el) return m && this.goTo(id, m.created_at);
    this.stick = false; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 1500);
  },
  // open the chat around a message from long ago
  async goTo(id, at) {
    if (!this.msgs.some((m) => m.id === id)) {
      const [{ data: d, error }, { data: before }] = await Promise.all([
        U.sb.from('messages').select('*').gte('created_at', at).order('created_at').limit(300),
        U.sb.from('messages').select('*').lt('created_at', at).order('created_at', { ascending: false }).limit(20)]);
      if (error || !d || !d.length) return U.toast(t('error'));
      this.newestLoaded = d.length < 300; this.oldestLoaded = (before || []).length < 20;
      this.msgs = (before || []).slice().reverse().concat(d, this.newestLoaded ? this.pending() : []); this.stick = false; this.render(false);
    }
    setTimeout(() => this.jump(id), 60);
  },

  // ---------- sending ----------
  // everything written goes to the waiting list first: if there is no internet it stays in the chat and goes out by itself later
  out: [],
  loadOut() { try { this.out = JSON.parse(localStorage.getItem('us_outbox') || '[]').filter((m) => m.sender === U.uid).map((m) => Object.assign(m, { _tmp: true, _busy: false, _fail: true })); } catch (e) { this.out = []; } this.msgs = this.msgs.filter((m) => !m._tmp).concat(this.out); },
  saveOut() { try { localStorage.setItem('us_outbox', JSON.stringify(this.out.filter((m) => !m._blob))); } catch (e) {} },
  pending() { return this.out.slice(); },
  insert(kind, body, reply, blob, ext, extra) {
    const real = this.msgs.filter((m) => !m._tmp);
    const m = { id: 'tmp' + Date.now() + Math.random().toString(36).slice(2, 5), _tmp: true, sender: U.uid, kind, body, reply_to: reply || this.replyTo || null, reactions: {}, created_at: new Date().toISOString(), after: real.length ? real[real.length - 1].id : 0 };
    if (blob) Object.assign(m, { _blob: blob, _ext: ext, _url: URL.createObjectURL(blob) }, extra);
    this.setReply(null);
    this.out.push(m); this.saveOut();
    if (this.newestLoaded) { this.msgs.push(m); this.render(true); } else this.toEnd();
    return this.deliver(m);
  },
  async deliver(m) {
    if (m._busy) return false; m._busy = true;
    if (m._fail) { m._fail = false; if (this.open) this.render(false); }
    let row = null, error = null;
    try {
      if (m._blob && !m.body) { m.body = m.kind === 'video' ? await this.upVideo(m) : await U.upload(m._blob, 'chat', m._ext); U.mediaCache[m.body] = { url: m._url, exp: Date.now() + 864e5 }; }
      const r = await U.sb.from('messages').insert({ kind: m.kind, body: m.body, reply_to: m.reply_to }).select().single(); row = r.data; error = r.error;
    } catch (e) { error = e; }
    m._busy = false;
    if (error) { if (this.out.includes(m)) { m._fail = true; this.saveOut(); } if (this.open) this.render(false); return false; }
    this.done(m);
    if (row && this.newestLoaded && !this.msgs.some((x) => x.id === row.id)) this.add(row);
    if (this.open) this.render(true);
    this.cache();
    U.push(['miss', 'upset', 'makeup'].includes(m.kind) ? m.kind : 'message');
    if (window.Parrot && ['text', 'image', 'video', 'voice'].includes(m.kind)) Parrot.chatted().catch(() => {});
    return true;
  },
  done(m) { this.out = this.out.filter((x) => x !== m && x.id !== m.id); this.msgs = this.msgs.filter((x) => x.id !== m.id); this.saveOut(); },
  // the live copy of my own message can arrive before the answer to sending it: drop its waiting bubble (just one, the same words may be sent twice)
  settle(row) { const m = this.out.find((x) => x.kind === row.kind && x.body === row.body); if (m) this.done(m); },
  async flushOut() {
    if (this._fl || !this.out.length) return; this._fl = true;
    try {
      for (const m of this.out.slice()) {
        if (m._busy || !this.out.includes(m)) continue;
        // it may have arrived the first time even though the answer got lost
        if (m.body) {
          const { data, error } = await U.sb.from('messages').select('*').eq('sender', U.uid).eq('kind', m.kind).eq('body', m.body).gt('id', m.after || 0).order('id').limit(5);
          if (error) break;
          const got = (data || []).find((r) => !this.msgs.some((x) => x.id === r.id));
          if (got) { this.done(m); if (this.newestLoaded) this.add(got); if (this.open) this.render(false); continue; }
        }
        if (!(await this.deliver(m))) break;
      }
    } finally { this._fl = false; }
  },
  failMenu(id) {
    const m = this.out.find((x) => x.id === id); if (!m) return;
    U.sheet(`<div class="menu"><button data-r="1">${t('sendAgain')}${I('up', 22)}</button><button data-r="" class="danger">${t('delete')}${I('trash', 22)}</button></div>`, (s, close) => {
      $$('[data-r]', s).forEach((b) => (b.onclick = () => { close(); if (b.dataset.r) this.deliver(m); else { this.done(m); this.render(false); } }));
    });
  },
  sendText() {
    const inp = $('#cIn'); const txt = inp.value.trim(); if (!txt) return;
    inp.value = ''; inp.oninput(); inp.focus();
    this.insert('text', txt);
  },
  // a photo or a video. On the iPhone app the phone itself makes the video smaller first
  async sendMedia() {
    if (P.UsNative) return U.sheet(`<div class="menu"><button data-s="library">${t('fromLibrary')}${I('photo', 22)}</button><button data-s="camera">${t('fromCamera')}${I('camera', 22)}</button></div>`, (s, close) => {
      $$('[data-s]', s).forEach((b) => (b.onclick = () => { close(); this.pickNative(b.dataset.s); }));
    });
    const f = await U.pickFile('image/*,video/*'); if (f) await this.sendFile(f);
  },
  async pickNative(source) {
    let note = null; const say = (p) => { const x = p >= 1 ? '' : ` ${Math.round(p * 100)}%`; if (!note) { note = document.createElement('div'); note.id = 'busy'; document.body.appendChild(note); } note.textContent = t('videoPrep') + x; };
    const on = P.UsNative.addListener('pickProgress', (e) => say(e.p || 0));
    try {
      const r = await P.UsNative.pick({ source }); if (!r || !r.path) return;
      const blob = await (await fetch(Capacitor.convertFileSrc(r.path))).blob();
      if (r.kind !== 'video') return await this.insert('image', null, null, await U.compress(blob), 'jpg');
      const cover = await (await fetch(Capacitor.convertFileSrc(r.cover))).blob();
      await this.sendVideo(new Blob([blob], { type: 'video/mp4' }), { d: r.d, w: r.w, h: r.h, cover: new Blob([cover], { type: 'image/jpeg' }) }, 'mp4');
    } catch (e) { const m = String((e && e.message) || e || ''); if (!/cancel/i.test(m)) U.toast(/too long|big/i.test(m) ? t('videoBig') : t('error'), 3500); }
    finally { if (note) note.remove(); Promise.resolve(on).then((x) => x && x.remove && x.remove()); }
  },
  async sendFile(f) {
    try {
      if (!/^video\//.test(f.type)) return await this.insert('image', null, null, await U.compress(f), 'jpg');
      if (f.size > this.MAX_VIDEO) return U.toast(t('videoBig'), 4000);
      U.toast(t('loading')); await this.sendVideo(f, await U.videoInfo(f), f.type.includes('webm') ? 'webm' : 'mp4');
    } catch (e) { U.toast(t('error')); }
  },
  MAX_VIDEO: 48 * 1024 * 1024, // the server takes files up to 50 MB
  sendVideo(blob, i, ext) { const name = `${U.fileId()}_${Math.round(i.d)}_${i.w}x${i.h}`; return this.insert('video', null, null, blob, ext, { _name: `${name}.${ext}`, _coverBlob: i.cover, _cover: URL.createObjectURL(i.cover) }); },
  // the cover goes up first, then the video with a ring that fills
  async upVideo(m) {
    const name = m._name.replace(/\.\w+$/, ''), show = (p) => { const c = $(`[data-id="${m.id}"] .vd-up .p`); if (c) c.style.strokeDashoffset = 100 - Math.round(p * 100); };
    if (!m._coverUp) { m._coverUp = await U.upload(m._coverBlob, 'chat', 'jpg', { name }).catch((e) => { if (/exist|duplicate/i.test(String(e && e.message))) return true; throw e; }); if (m._coverUp !== true) U.mediaCache[m._coverUp] = { url: m._cover, exp: Date.now() + 864e5 }; }
    return U.upload(m._blob, 'chat', m._ext, { name, onProgress: show });
  },
  sendUpset() { return this.insert('upset', LANG === 'ar' && U.me && U.me.gender === 'f' ? STR.ar.upsetMsg_me_f : t('upsetMsg')); },
  async makeUp(id) {
    if (this._makingUp) return; this._makingUp = true;
    const m = this.msgs.find((x) => x.id === id), was = m && m.reactions; if (m) { m.reactions = { ...(m.reactions || {}), [U.uid]: '🤍' }; this.render(); }
    try {
      const { error } = await U.sb.from('messages').update({ reactions: (m && m.reactions) || { [U.uid]: '🤍' } }).eq('id', id);
      if (error) { if (m) m.reactions = was; this.render(); return U.toast(t('offline')); }
      U.burst('🤗'); U.haptic('beat');
      await this.insert('makeup', t('makeUpDone'), id);
    } finally { this._makingUp = false; }
  },
  // make up any time (not only as an answer to an upset message): pick a line or write one, the partner gets the hug
  makeUpSheet() {
    const sorry = U.me && U.me.gender === 'f' ? t('mkSorry_me_f') : t('mkSorry');
    const lines = [t('mkRight'), sorry, t('mkDont'), t('mkLove')];
    U.sheet(`<h3>${t('makeUpTitle')}</h3><div class="muted" style="margin-bottom:10px">${t('makeUpHelp')}</div>
      <div class="menu">${lines.map((l, i) => `<button data-l="${i}">${h(l)}</button>`).join('')}</div>
      <textarea id="mk" rows="2" placeholder="${t('makeUpOwn')}" style="margin-top:10px"></textarea>
      <button class="btn" id="mks" style="margin-top:10px;background:var(--pink)">${I('hug', 20)} ${t('makeUpSend')}</button>`, (s, close) => {
      $$('[data-l]', s).forEach((b) => (b.onclick = () => { $('#mk', s).value = lines[+b.dataset.l]; }));
      $('#mks', s).onclick = async () => {
        const body = $('#mk', s).value.trim() || lines[0];
        $('#mks', s).disabled = true;
        // answer the latest upset message from the partner if there is one still open
        const { data: up, error } = await U.sb.from('messages').select('id, reactions').eq('kind', 'upset').neq('sender', U.uid).eq('deleted', false).order('created_at', { ascending: false }).limit(1);
        if (error) { $('#mks', s).disabled = false; return U.toast(t('saveFailed')); }
        const open = up && up[0] && !(up[0].reactions || {})[U.uid] ? up[0] : null;
        if (open) await U.sb.from('messages').update({ reactions: { ...(open.reactions || {}), [U.uid]: '🤍' } }).eq('id', open.id);
        close(); const ok = await this.insert('makeup', body, open ? open.id : null);
        if (ok) { U.burst('🤗'); U.haptic('beat'); U.toast(t('makeUpSent')); } else U.toast(t('offlinePill'), 3500);
      };
    });
  },
  async sendMiss() {
    if (this._missing) return; this._missing = true;
    U.burst('❤️'); U.haptic('beat');
    const ok = await this.insert('miss', tMe('missYou')); this._missing = false;
    U.toast(ok ? t('missYouSent') : t('offlinePill'), ok ? 2200 : 3500);
  },

  // voice note: tap the mic to record, then send it or throw it away
  async toggleRec() {
    if (this.rec) return this.stopRec(false);
    if (this._asking) return; this._asking = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!this.open) return stream.getTracks().forEach((x) => x.stop()); // left the chat while the phone was asking
      const mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
      const r = new MediaRecorder(stream, { mimeType: mime }), chunks = [], t0 = Date.now();
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((x) => x.stop());
        if (r._cancel || !chunks.length || Date.now() - t0 < 500) return;
        this.insert('voice', null, null, new Blob(chunks, { type: mime }), mime.includes('mp4') ? 'm4a' : 'webm');
      };
      r.start(); this.rec = r; U.haptic('light');
      const w = $('.inputwrap'), bar = document.createElement('div'); bar.id = 'recbar';
      bar.innerHTML = `<button class="cbtn" id="rcX" aria-label="${t('cancel')}">${I('trash', 22)}</button><i></i><b>0:00</b><span class="grow"></span><button class="cbtn send" id="rcS" aria-label="${t('send')}">${I('up', 30)}</button>`;
      w.appendChild(bar); $('#rcX').onclick = () => this.stopRec(true); $('#rcS').onclick = () => this.stopRec(false);
      this._recT = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000), e = $('#recbar b'); if (e) e.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= 600) this.stopRec(false); }, 300);
    } catch (e) { U.toast(U.micErr(e), 3500); } finally { this._asking = false; }
  },
  stopRec(cancel) {
    clearInterval(this._recT); const b = $('#recbar'); if (b) b.remove();
    if (!this.rec) return; this.rec._cancel = cancel; this.rec.stop(); this.rec = null;
  },

  setReply(id) {
    this.replyTo = id; const bar = $('#replybar'); if (!bar) return;
    if (!id) return bar.classList.add('hidden');
    const m = this.msgs.find((x) => x.id === id);
    bar.classList.remove('hidden'); bar.innerHTML = `<span class="grow"><b>${t('reply')}</b><bdi>${h(this.preview(m))}</bdi></span><button id="rx" class="cbtn">${I('x', 18)}</button>`;
    $('#rx').onclick = () => this.setReply(null); $('#cIn').focus();
  },

  // ---------- message menu ----------
  menu(id) {
    const m = this.msgs.find((x) => x.id === id); if (!m || m._tmp || m.deleted) return;
    const mine = m.sender === U.uid;
    const emo = ['❤️', '😂', '😍', '😮', '😢', '👍'];
    U.sheet(`<div class="emojis">${emo.map((e) => `<button data-e="${e}">${e}</button>`).join('')}</div>
      <div class="menu">
        ${['image', 'video'].includes(m.kind) ? `<button data-a="view">${t(m.kind === 'video' ? 'watch' : 'zoomPhoto')}${I('eye', 22)}</button><button data-a="mem">${t('toMemories')}${I('photo', 22)}</button>` : ''}
        <button data-a="reply">${t('reply')}${I('reply', 22)}</button>
        ${m.kind === 'text' ? `<button data-a="copy">${t('copy')}${I('copy', 22)}</button>` : ''}
        <button data-a="pin">${m.pinned ? t('unpin') : t('pin')}${I('pin', 22)}</button>
        ${mine ? `<button data-a="del" class="danger">${t('delete')}${I('trash', 22)}</button>` : ''}
      </div>`, (s, close) => {
      $$('[data-e]', s).forEach((b) => (b.onclick = async () => {
        const r = { ...(m.reactions || {}) }; if (r[U.uid] === b.dataset.e) delete r[U.uid]; else r[U.uid] = b.dataset.e;
        close(); const { error } = await U.sb.from('messages').update({ reactions: r }).eq('id', id); if (error) U.toast(t('offline'));
      }));
      $$('[data-a]', s).forEach((b) => (b.onclick = async () => {
        close();
        const a = b.dataset.a;
        if (a === 'reply') this.setReply(id);
        if (a === 'copy') U.copy(m.body);
        if (a === 'pin') { const { error } = await U.sb.from('messages').update({ pinned: !m.pinned }).eq('id', id); if (error) U.toast(t('offline')); }
        if (a === 'view') this.view(id);
        if (a === 'mem') memoryForm(null, { from: m.body, day: U.day(new Date(m.created_at)) });
        if (a === 'del' && (await U.askDel())) {
          const { error } = await U.sb.from('messages').update({ deleted: true, body: null, pinned: false }).eq('id', id);
          if (error) return U.toast(t('offline'));
          if (['image', 'voice', 'video'].includes(m.kind)) U.dropMedia([m.body]);
        }
      }));
    });
  },
  view(id) {
    const m = this.msgs.find((x) => x.id === id); if (!m || m.deleted || m._tmp) return;
    return Viewer.open({ path: m.body, who: m.sender === U.uid ? t('you') : U.partnerName(), at: m.created_at, menu: () => this.menu(id) });
  },
  showPins() {
    const pins = this.pins;
    U.sheet(`<h3>${t('pinned')}</h3><div class="menu two">${pins.map((m) => `<button data-id="${m.id}"><bdi>${h(this.preview(m))}</bdi><div class="muted">${U.fmtDate(m.created_at)}</div></button>`).join('')}</div>`, (s, close) => {
      $$('[data-id]', s).forEach((b) => (b.onclick = () => { close(); this.jump(+b.dataset.id); }));
    });
  },
  search() {
    U.sheet(`<input id="sq" placeholder="${t('search')}" style="background:var(--fill)"><div id="sr" class="menu two" style="margin-top:12px"></div>`, (s, close) => {
      const q = $('#sq', s); q.focus();
      let tm;
      q.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => {
        const v = q.value.trim(); if (v.length < 2) return ($('#sr', s).innerHTML = '');
        const part = (b) => { const at = b.toLowerCase().indexOf(v.toLowerCase()), from = at > 80 ? b.lastIndexOf(' ', at - 25) + 1 : 0; return (from ? '… ' : '') + U.short(b.slice(from), 120); }; // the found word is always in sight
        const { data } = await U.sb.from('messages').select('id, body, created_at, sender').eq('kind', 'text').eq('deleted', false).ilike('body', `%${v}%`).order('created_at', { ascending: false }).limit(40);
        $('#sr', s).innerHTML = (data || []).length ? data.map((m) => `<button data-id="${m.id}" data-at="${m.created_at}"><bdi>${h(part(m.body))}</bdi><div class="muted"><bdi>${m.sender === U.uid ? t('you') : h(U.partnerName())}</bdi> · ${U.fmtDate(m.created_at)}</div></button>`).join('') : `<div class="muted center">${t('noResults')}</div>`;
        $$('[data-id]', s).forEach((b) => (b.onclick = async () => {
          close(); this.goTo(+b.dataset.id, b.dataset.at);
        }));
      }, 300); };
    });
  },
});

U.screens.chat = (v) => Chat.screen(v);
