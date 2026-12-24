// Chat: messages, photos, voice notes, replies, reactions, pins, search, typing, seen
const Chat = (window.Chat = {
  msgs: [], replyTo: null, rec: null, open: false, oldestLoaded: false,

  init() {
    U.on('typing', () => {
      U.partnerTyping = true; this.updateHead();
      clearTimeout(this._tt); this._tt = setTimeout(() => { U.partnerTyping = false; this.updateHead(); }, 3500);
    });
    U.on('presence', () => this.updateHead());
    U.on('db:messages', (p) => this.onChange(p));
    U.on('resume', () => { if (this.open) { this.load(); this.markSeen(); } else this.checkHug(); this.ackLatest(); this.loadRecv(); });
    // delivery ticks: each phone keeps the id of the last message it received in settings 'recv:<its uid>'
    U.on('db:settings', (p) => { const r = p.new || {}; if (U.partner && r.key === 'recv:' + U.partner.id) { this.recv = +r.value || 0; if (this.open) this.render(false); } });
    this.checkHug(); this.ackLatest(); this.loadRecv();
  },
  recv: 0,
  async loadRecv() {
    if (!U.partner) return;
    const { data } = await U.sb.from('settings').select('*').eq('key', 'recv:' + U.partner.id).maybeSingle();
    const v = data ? +data.value || 0 : 0;
    if (v !== this.recv) { this.recv = v; if (this.open) this.render(false); }
  },
  // tell the other phone its messages reached this one
  ack(id) {
    if (!id || id <= (this._acked || 0)) return;
    this._acked = id;
    U.setSetting('recv:' + U.uid, String(id)).then(() => {}, () => { this._acked = 0; });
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

  async load() {
    const { data } = await U.sb.from('messages').select('*').order('created_at', { ascending: false }).limit(80);
    this.msgs = (data || []).reverse();
    this.oldestLoaded = (data || []).length < 80;
    this.render(true);
    // a make-up that came while the app was closed: show the hug once
    const mk = this.msgs.filter((m) => m.kind === 'makeup' && m.sender !== U.uid && !m.seen_at).pop();
    if (mk) this.hugFor(mk);
  },
  hugFor(m) {
    const k = 'us_hug_' + m.id;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) { if ((this._hugged = this._hugged || {})[k]) return; this._hugged[k] = 1; }
    const go = () => { if (!(window.Hug && Hug.show(m))) { U.burst('🤗'); U.haptic('beat'); } };
    if (window.__introP) window.__introP.then(go); else go();
  },
  async loadOlder() {
    if (this.oldestLoaded || this._loadingOld || !this.msgs.length) return;
    this._loadingOld = true;
    const { data } = await U.sb.from('messages').select('*').lt('created_at', this.msgs[0].created_at).order('created_at', { ascending: false }).limit(80);
    this._loadingOld = false;
    if (!data || !data.length) { this.oldestLoaded = true; return; }
    const box = $('#msgs'); const before = box.scrollHeight;
    this.msgs = data.reverse().concat(this.msgs);
    this.render(false);
    box.scrollTop = box.scrollHeight - before;
  },

  onChange(p) {
    const row = p.new;
    if (p.eventType === 'INSERT') {
      if (!this.msgs.some((m) => m.id === row.id)) this.msgs.push(row);
      this.msgs = this.msgs.filter((m) => !(m._tmp && m.sender === row.sender && m.body === row.body && m.kind === row.kind));
      if (row.sender !== U.uid) { this.ack(row.id); U.partnerTyping = false; if (this.open && !document.hidden) this.markSeen(); else U.beep(880, 120); if (row.kind === 'miss') { U.burst('❤️'); U.haptic('beat'); } if (row.kind === 'makeup') this.hugFor(row); }
    } else if (p.eventType === 'UPDATE') {
      const i = this.msgs.findIndex((m) => m.id === row.id); if (i >= 0) this.msgs[i] = row;
    }
    if (this.open) this.render(p.eventType === 'INSERT');
  },

  async markSeen() {
    if (!this.msgs.some((m) => m.sender !== U.uid && !m.seen_at)) return;
    await U.sb.from('messages').update({ seen_at: new Date().toISOString() }).neq('sender', U.uid).is('seen_at', null);
    U.refreshUnread();
  },

  updateHead() { const e = $('#cst'); if (e) e.textContent = U.status(); },

  // ---------- screen ----------
  screen(v) {
    this.open = true;
    v.className = 'screen noscroll';
    const wall = localStorage.getItem('us_wall');
    v.innerHTML = `
      <div class="chat-head">${U.avatarHtml(U.partner, 'sm')}
        <div class="grow"><div class="name">${h(U.partnerName())}</div><div class="st" id="cst">${h(U.status())}</div></div>
        <button class="act" id="cSearch">${I('search', 22)}</button><button class="act" id="cVid">${I('video', 26)}</button><button class="act" id="cAud">${I('phone', 23)}</button></div>
      <div id="pinbar" class="hidden"></div>
      <div id="msgs" style="${wall ? `background-image:url(${wall})` : ''}"></div>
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
    $('#cPh').onclick = () => this.sendImage();
    $('#cMic').onclick = () => this.toggleRec();
    $('#cAud').onclick = () => Calls.start('audio');
    $('#cVid').onclick = () => Calls.start('video');
    $('#cSearch').onclick = () => this.search();
    $('#msgs').onscroll = (e) => { if (e.target.scrollTop < 60) this.loadOlder(); };
    U.onLeave(() => { this.open = false; this.stopRec(true); });
    this.load().then(() => this.markSeen());
  },

  render(toBottom) {
    const box = $('#msgs'); if (!box) return;
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    const byId = {}; this.msgs.forEach((m) => (byId[m.id] = m));
    let lastDay = '', html = '';
    const lastMine = [...this.msgs].reverse().find((m) => m.sender === U.uid);
    // iMessage-style groups: a tail on the last bubble of a run, a little gap when the sender changes
    const same = (x, y) => x && y && x.sender === y.sender && new Date(x.created_at).toDateString() === new Date(y.created_at).toDateString() && Math.abs(new Date(y.created_at) - new Date(x.created_at)) < 120000;
    this.msgs.forEach((m, i) => {
      const day = new Date(m.created_at).toDateString();
      if (day !== lastDay) { html += `<div class="daysep">${U.fmtDate(m.created_at)}</div>`; lastDay = day; }
      html += this.msgHtml(m, byId, m === lastMine, !same(m, this.msgs[i + 1]), i > 0 && !same(this.msgs[i - 1], m));
    });
    box.innerHTML = html;
    U.fillMedia(box);
    $$('.msg', box).forEach((el) => (el.onclick = (e) => { if (e.target.tagName !== 'AUDIO') this.menu(+el.dataset.id); }));
    $$('[data-makeup]', box).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); this.makeUp(+b.dataset.makeup); }));
    $$('.quote', box).forEach((q) => (q.onclick = (e) => { e.stopPropagation(); this.jump(+q.dataset.to); }));
    if (toBottom || atBottom) requestAnimationFrame(() => (box.scrollTop = box.scrollHeight));
    const pins = this.msgs.filter((m) => m.pinned && !m.deleted);
    const pb = $('#pinbar');
    if (pins.length) { const last = pins[pins.length - 1]; pb.classList.remove('hidden'); pb.innerHTML = `${I('pin', 16)}<span class="grow">${h(this.preview(last))}</span>${pins.length > 1 ? `<b>${pins.length}</b>` : ''}`; pb.onclick = () => this.showPins(); }
    else pb.classList.add('hidden');
  },

  preview(m) {
    if (!m) return '';
    if (m.deleted) return t('deleted');
    return { image: '📷 ' + t('photo'), voice: '🎤 ' + t('voice'), miss: '❤️', upset: '😤', makeup: '🤗' }[m.kind] || (m.body || '').slice(0, 80);
  },

  msgHtml(m, byId, isLastMine, tail, gs) {
    const mine = m.sender === U.uid;
    const reacts = Object.values(m.reactions || {});
    const cls = ['msg', mine ? 'me' : 'them', tail ? 'tail' : '', gs ? 'gs' : '', ['miss', 'upset', 'makeup'].includes(m.kind) ? 'miss' : '', m.kind === 'image' && !m.deleted ? 'media' : '', m.deleted ? 'del' : '', reacts.length ? 'has-react' : ''].join(' ');
    let body;
    if (m.deleted) body = t('deleted');
    else if (m.kind === 'image') body = m._tmp ? `<div class="muted">${t('loading')}</div>` : `<img class="ph" data-media="${h(m.body)}" alt="">`;
    else if (m.kind === 'voice') body = m._tmp ? `<div class="muted">${t('loading')}</div>` : `<audio controls preload="none" data-media="${h(m.body)}"></audio>`;
    else if (m.kind === 'miss') body = `<span class="h">❤️</span>${h(m.body || '')}`;
    else if (m.kind === 'upset') body = `<span class="h">😤</span>${h(m.body || '')}${!mine && !this.madeUp(m, byId) ? `<button class="btn small" data-makeup="${m.id}" style="margin:8px auto 0">${t('makeUp')}</button>` : ''}`;
    else if (m.kind === 'makeup') body = `<span class="h">🤗</span>${h(m.body || '')}`;
    else body = `<span class="tx">${h(m.body)}</span>`;
    const q = m.reply_to && byId[m.reply_to] ? `<div class="quote" data-to="${m.reply_to}">${h(this.preview(byId[m.reply_to]))}</div>` : '';
    const ticks = mine ? this.ticks(m) : '';
    return `<div class="${cls}" data-id="${m.id}" id="m${m.id}">${q}${body}<div class="meta">${m.pinned ? I('pin', 11) : ''}${U.fmtTime(m.created_at)} ${ticks}</div>${reacts.length ? `<div class="reacts">${reacts.join('')}</div>` : ''}</div>`;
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

  jump(id) { const el = $('#m' + id); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 1500); } },

  // ---------- sending ----------
  async insert(kind, body) {
    const tmp = { id: 'tmp' + Date.now(), _tmp: true, sender: U.uid, kind, body, reply_to: this.replyTo, reactions: {}, created_at: new Date().toISOString() };
    if (kind === 'text' || kind === 'miss') { this.msgs.push(tmp); this.render(true); }
    const { data: row, error } = await U.sb.from('messages').insert({ kind, body, reply_to: this.replyTo }).select().single();
    this.setReply(null);
    if (error) { this.msgs = this.msgs.filter((m) => m !== tmp); this.render(); return U.toast(t('error') + ': ' + error.message); }
    // swap the temporary bubble for the saved message (in case the live update is late or lost)
    this.msgs = this.msgs.filter((m) => m !== tmp);
    if (row && !this.msgs.some((m) => m.id === row.id)) this.msgs.push(row);
    if (this.open) this.render(true);
    U.push(kind === 'miss' ? 'miss' : 'message');
    if (window.Parrot) Parrot.chatted().catch(() => {});
  },
  sendText() {
    const inp = $('#cIn'); const txt = inp.value.trim(); if (!txt) return;
    inp.value = ''; inp.oninput();
    this.insert('text', txt);
  },
  async sendImage() {
    const f = await U.pickImage(); if (!f) return;
    U.toast(t('loading'));
    try { const path = await U.upload(await U.compress(f), 'chat', 'jpg'); await this.insert('image', path); }
    catch (e) { U.toast(t('error')); }
  },
  async sendUpset() {
    const body = LANG === 'ar' && U.me && U.me.gender === 'f' ? STR.ar.upsetMsg_me_f : t('upsetMsg');
    await U.sb.from('messages').insert({ kind: 'upset', body });
    U.push('upset');
  },
  async makeUp(id) {
    if (this._makingUp) return; this._makingUp = true;
    const m = this.msgs.find((x) => x.id === id); if (m) { m.reactions = { ...(m.reactions || {}), [U.uid]: '🤍' }; this.render(); }
    try {
    await U.sb.from('messages').update({ reactions: (m && m.reactions) || { [U.uid]: '🤍' } }).eq('id', id);
    await U.sb.from('messages').insert({ kind: 'makeup', body: t('makeUpDone'), reply_to: id });
    U.push('makeup'); U.burst('🤗'); U.haptic('beat');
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
        const { data: up } = await U.sb.from('messages').select('id, reactions').eq('kind', 'upset').neq('sender', U.uid).eq('deleted', false).order('created_at', { ascending: false }).limit(1);
        const open = up && up[0] && !(up[0].reactions || {})[U.uid] ? up[0] : null;
        if (open) await U.sb.from('messages').update({ reactions: { ...(open.reactions || {}), [U.uid]: '🤍' } }).eq('id', open.id);
        const { error } = await U.sb.from('messages').insert({ kind: 'makeup', body, reply_to: open ? open.id : null });
        if (error) { $('#mks', s).disabled = false; return U.toast(t('error')); }
        close(); U.push('makeup'); U.burst('🤗'); U.haptic('beat'); U.toast(t('makeUpSent'));
      };
    });
  },
  async sendMiss() {
    await U.sb.from('messages').insert({ kind: 'miss', body: tMe('missYou') });
    U.push('miss'); U.burst('❤️'); U.toast(t('missYouSent'));
  },

  async toggleRec() {
    if (this.rec) return this.stopRec(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
      const r = new MediaRecorder(stream, { mimeType: mime }); const chunks = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (r._cancel || !chunks.length) return;
        const blob = new Blob(chunks, { type: mime });
        try { const path = await U.upload(blob, 'chat', mime.includes('mp4') ? 'm4a' : 'webm'); await this.insert('voice', path); } catch (e) { U.toast(t('error')); }
      };
      r.start(); this.rec = r;
      $('#cMic').classList.add('rec'); U.toast(t('recording'), 3000);
    } catch (e) { U.toast(t('error')); }
  },
  stopRec(cancel) {
    if (!this.rec) return; this.rec._cancel = cancel; this.rec.stop(); this.rec = null;
    const b = $('#cMic'); if (b) b.classList.remove('rec');
  },

  setReply(id) {
    this.replyTo = id; const bar = $('#replybar'); if (!bar) return;
    if (!id) return bar.classList.add('hidden');
    const m = this.msgs.find((x) => x.id === id);
    bar.classList.remove('hidden'); bar.innerHTML = `<span class="grow"><b>${t('reply')}</b>${h(this.preview(m))}</span><button id="rx" class="cbtn">${I('x', 18)}</button>`;
    $('#rx').onclick = () => this.setReply(null); $('#cIn').focus();
  },

  // ---------- message menu ----------
  menu(id) {
    const m = this.msgs.find((x) => x.id === id); if (!m || m._tmp || m.deleted) return;
    const mine = m.sender === U.uid;
    const emo = ['❤️', '😂', '😍', '😮', '😢', '👍'];
    U.sheet(`<div class="emojis">${emo.map((e) => `<button data-e="${e}">${e}</button>`).join('')}</div>
      <div class="menu">
        ${m.kind === 'image' ? `<button data-a="view">${t('photo')}${I('eye', 22)}</button>` : ''}
        <button data-a="reply">${t('reply')}${I('reply', 22)}</button>
        ${m.kind === 'text' ? `<button data-a="copy">${t('copy')}${I('copy', 22)}</button>` : ''}
        <button data-a="pin">${m.pinned ? t('unpin') : t('pin')}${I('pin', 22)}</button>
        ${mine ? `<button data-a="del" class="danger">${t('delete')}${I('trash', 22)}</button>` : ''}
      </div>`, (s, close) => {
      $$('[data-e]', s).forEach((b) => (b.onclick = async () => {
        const r = { ...(m.reactions || {}) }; if (r[U.uid] === b.dataset.e) delete r[U.uid]; else r[U.uid] = b.dataset.e;
        close(); await U.sb.from('messages').update({ reactions: r }).eq('id', id);
      }));
      $$('[data-a]', s).forEach((b) => (b.onclick = async () => {
        close();
        const a = b.dataset.a;
        if (a === 'reply') this.setReply(id);
        if (a === 'copy') navigator.clipboard.writeText(m.body).then(() => U.toast('✓'));
        if (a === 'pin') await U.sb.from('messages').update({ pinned: !m.pinned }).eq('id', id);
        if (a === 'view') this.viewImage(m.body);
        if (a === 'del' && confirm(t('confirmDelete'))) {
          if (m.kind === 'image' || m.kind === 'voice') await U.sb.storage.from('media').remove([m.body]);
          await U.sb.from('messages').update({ deleted: true, body: null, pinned: false }).eq('id', id);
        }
      }));
    });
  },
  async viewImage(path) {
    const url = await U.mediaUrl(path);
    const el = document.createElement('div'); el.className = 'sheet-bg'; el.style.alignItems = 'center'; el.style.background = '#000';
    el.innerHTML = `<img src="${url}" style="max-width:100%;max-height:100%;margin:auto">`; el.onclick = () => el.remove();
    document.body.appendChild(el);
  },
  showPins() {
    const pins = this.msgs.filter((m) => m.pinned && !m.deleted);
    U.sheet(`<h3>${t('pinned')}</h3><div class="menu">${pins.map((m) => `<button data-id="${m.id}">${h(this.preview(m))}<div class="muted">${U.fmtDate(m.created_at)}</div></button>`).join('')}</div>`, (s, close) => {
      $$('[data-id]', s).forEach((b) => (b.onclick = () => { close(); this.jump(+b.dataset.id); }));
    });
  },
  search() {
    U.sheet(`<input id="sq" placeholder="${t('search')}" style="background:var(--fill)"><div id="sr" class="menu" style="margin-top:12px"></div>`, (s, close) => {
      const q = $('#sq', s); q.focus();
      let tm;
      q.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => {
        const v = q.value.trim(); if (v.length < 2) return ($('#sr', s).innerHTML = '');
        const { data } = await U.sb.from('messages').select('id, body, created_at, sender').eq('kind', 'text').eq('deleted', false).ilike('body', `%${v}%`).order('created_at', { ascending: false }).limit(40);
        $('#sr', s).innerHTML = (data || []).length ? data.map((m) => `<button data-id="${m.id}" data-at="${m.created_at}">${h(m.body.slice(0, 120))}<div class="muted">${m.sender === U.uid ? t('you') : h(U.partnerName())} · ${U.fmtDate(m.created_at)}</div></button>`).join('') : `<div class="muted center">${t('noResults')}</div>`;
        $$('[data-id]', s).forEach((b) => (b.onclick = async () => {
          close(); const id = +b.dataset.id;
          if (!this.msgs.some((m) => m.id === id)) {
            const { data: d } = await U.sb.from('messages').select('*').gte('created_at', b.dataset.at).order('created_at').limit(300);
            const { data: before } = await U.sb.from('messages').select('*').lt('created_at', b.dataset.at).order('created_at', { ascending: false }).limit(20);
            this.msgs = (before || []).reverse().concat(d || []); this.oldestLoaded = false; this.render(false);
          }
          setTimeout(() => this.jump(id), 100);
        }));
      }, 300); };
    });
  },
});

U.screens.chat = (v) => Chat.screen(v);
