// Calls: voice, video, "sleep together", call log
const Calls = (window.Calls = {
  cur: null, // { id, kind, role: 'caller'|'callee', pc, local, remote, state }
  seen: {},

  init() {
    U.on('call:ring', (p) => this.onRing(p));
    U.on('call:accept', (p) => this.onAccept(p));
    U.on('call:offer', (p) => this.onOffer(p));
    U.on('call:answer', (p) => this.onAnswer(p));
    U.on('call:ice', (p) => this.onIce(p));
    U.on('call:decline', (p) => this.isCur(p) && this.finish('declined'));
    U.on('call:cancel', (p) => this.isCur(p) && this.finish('missed', true));
    U.on('call:end', (p) => this.isCur(p) && this.finish('ended', true));
    U.on('connected', () => this.checkPending());
    U.on('resume', () => this.checkPending());
    this.checkPending();
  },
  isCur(p) { return this.cur && p.id === this.cur.id; },

  // if the app was opened from a call notification, look for a call that is still ringing
  async checkPending() {
    if (this.cur) return;
    const since = new Date(Date.now() - 45000).toISOString();
    const { data } = await U.sb.from('calls').select('*').eq('status', 'ringing').neq('caller', U.uid).gte('started_at', since).order('started_at', { ascending: false }).limit(1);
    if (data && data[0]) this.onRing({ id: data[0].id, kind: data[0].kind });
  },

  async ice() {
    try { const { data } = await U.sb.functions.invoke('turn'); if (data && data.iceServers) return data.iceServers; } catch (e) {}
    return [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  },
  async media(kind, facing = 'user') {
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: kind === 'video' ? { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    });
  },

  // ---------- caller ----------
  async start(kind) {
    if (this.cur) return;
    const id = crypto.randomUUID();
    this.cur = { id, kind, role: 'caller', state: 'calling', facing: 'user', pending: [] };
    this.ui();
    const c = this.cur;
    let local;
    try { local = await this.media(kind); } catch (e) { U.toast(t('error')); return this.cur === c && this.finish('ended'); }
    if (this.cur !== c) return local.getTracks().forEach((tr) => tr.stop()); // hung up while waiting
    c.local = local;
    this.attachLocal();
    c.iceServers = await this.ice();
    if (this.cur !== c) return;
    await U.sb.from('calls').insert({ id, kind, status: 'ringing' });
    if (this.cur !== c) return U.sb.from('calls').update({ status: 'missed', ended_at: new Date().toISOString() }).eq('id', id).then(() => {});
    U.push(kind === 'video' ? 'video' : 'call', 'call-' + id);
    const ring = () => U.send('call:ring', { id, kind });
    ring(); this.cur.ringIv = setInterval(ring, 3000);
    this.cur.ringTone = setInterval(() => U.beep(440, 400), 2500);
    this.cur.timeout = setTimeout(() => {
      if (this.cur && this.cur.id === id && this.cur.state === 'calling') { U.send('call:cancel', { id }); U.push('missed'); this.finish('missed'); }
    }, 45000);
  },
  async onAccept(p) {
    if (!this.isCur(p) || this.cur.role !== 'caller' || this.cur.pc) return;
    this.stopRinging();
    this.cur.state = 'connecting'; this.ui();
    const pc = this.makePc();
    this.cur.local.getTracks().forEach((tr) => pc.addTrack(tr, this.cur.local));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    U.send('call:offer', { id: this.cur.id, sdp: pc.localDescription });
    U.sb.from('calls').update({ status: 'answered', answered_at: new Date().toISOString() }).eq('id', this.cur.id).then(() => {});
  },
  async onAnswer(p) {
    if (!this.isCur(p) || !this.cur.pc) return;
    await this.cur.pc.setRemoteDescription(p.sdp);
    this.flushIce();
  },

  // ---------- callee ----------
  onRing(p) {
    if (this.cur) { if (this.cur.id !== p.id && this.cur.state === 'incoming') return; return; }
    if (this.seen[p.id]) return;
    this.seen[p.id] = true;
    this.cur = { id: p.id, kind: p.kind, role: 'callee', state: 'incoming', facing: 'user', pending: [] };
    this.ui();
    this.cur.ringTone = setInterval(() => { U.beep(660, 250); setTimeout(() => U.beep(880, 250), 300); }, 2000);
    this.cur.timeout = setTimeout(() => { if (this.cur && this.cur.id === p.id && this.cur.state === 'incoming') this.finish('missed', true); }, 45000);
  },
  async accept() {
    const c = this.cur; if (!c) return;
    this.stopRinging();
    c.state = 'connecting'; this.ui();
    let local;
    try { local = await this.media(c.kind); } catch (e) { U.toast(t('error')); return this.cur === c && this.decline(); }
    if (this.cur !== c) return local.getTracks().forEach((tr) => tr.stop()); // caller hung up meanwhile
    c.local = local;
    this.attachLocal();
    c.iceServers = await this.ice();
    if (this.cur !== c) return c.local.getTracks().forEach((tr) => tr.stop());
    this.makePc();
    c.local.getTracks().forEach((tr) => c.pc.addTrack(tr, c.local));
    U.send('call:accept', { id: c.id });
  },
  async onOffer(p) {
    if (!this.isCur(p) || this.cur.role !== 'callee' || !this.cur.pc) return;
    const pc = this.cur.pc;
    await pc.setRemoteDescription(p.sdp);
    const ans = await pc.createAnswer();
    await pc.setLocalDescription(ans);
    U.send('call:answer', { id: this.cur.id, sdp: pc.localDescription });
    this.flushIce();
  },
  decline() {
    if (!this.cur) return;
    U.send('call:decline', { id: this.cur.id });
    U.sb.from('calls').update({ status: 'declined', ended_at: new Date().toISOString() }).eq('id', this.cur.id).then(() => {});
    this.finish('declined', true);
  },

  // ---------- shared ----------
  makePc() {
    const c = this.cur;
    const pc = new RTCPeerConnection({ iceServers: c.iceServers, iceCandidatePoolSize: 2 });
    c.pc = pc;
    c.remote = new MediaStream();
    pc.ontrack = (e) => { c.remote.addTrack(e.track); this.attachRemote(); };
    pc.onicecandidate = (e) => { if (e.candidate) U.send('call:ice', { id: c.id, c: e.candidate }); };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'connected') { if (c.state !== 'live') { c.state = 'live'; c.liveAt = Date.now(); this.ui(); this.startTimer(); } clearTimeout(c.failT); }
      if (s === 'disconnected') { c.failT = setTimeout(() => { if (pc.connectionState !== 'connected') this.tryRestart(); }, 4000); }
      if (s === 'failed') this.tryRestart();
    };
    return pc;
  },
  async tryRestart() {
    const c = this.cur; if (!c || !c.pc) return;
    if ((c.restarts = (c.restarts || 0) + 1) > 2) { U.toast(t('callFailed'), 4000); return this.hangup(); }
    if (c.role === 'caller') {
      const offer = await c.pc.createOffer({ iceRestart: true });
      await c.pc.setLocalDescription(offer);
      U.send('call:offer', { id: c.id, sdp: c.pc.localDescription });
    }
  },
  async onIce(p) {
    if (!this.isCur(p)) return;
    const pc = this.cur.pc;
    if (!pc || !pc.remoteDescription) return this.cur.pending.push(p.c);
    try { await pc.addIceCandidate(p.c); } catch (e) {}
  },
  async flushIce() { const c = this.cur; if (!c) return; for (const x of c.pending.splice(0)) { try { await c.pc.addIceCandidate(x); } catch (e) {} } },

  hangup() {
    const c = this.cur; if (!c) return;
    if (c.state === 'calling') { U.send('call:cancel', { id: c.id }); return this.finish('missed'); }
    U.send('call:end', { id: c.id });
    this.finish('ended');
  },
  stopRinging() { const c = this.cur; if (!c) return; clearInterval(c.ringIv); clearInterval(c.ringTone); clearTimeout(c.timeout); },
  async finish(status, remote) {
    const c = this.cur; if (!c) return;
    this.stopRinging(); clearInterval(c.timerIv); clearTimeout(c.failT);
    try { c.pc && c.pc.close(); } catch (e) {}
    c.local && c.local.getTracks().forEach((tr) => tr.stop());
    if (c.wake) c.wake.release().catch(() => {});
    if (c.role === 'caller' && !remote) {
      const upd = { ended_at: new Date().toISOString() };
      if (status === 'missed') upd.status = 'missed';
      U.sb.from('calls').update(upd).eq('id', c.id).then(() => {});
    } else if (c.role === 'caller' && remote && c.state === 'live') {
      U.sb.from('calls').update({ ended_at: new Date().toISOString() }).eq('id', c.id).then(() => {});
    } else if (c.role === 'callee' && !remote && c.state === 'live') {
      U.sb.from('calls').update({ ended_at: new Date().toISOString() }).eq('id', c.id).then(() => {});
    }
    this.cur = null;
    const el = $('#callscreen'); if (el) el.remove();
    if (status === 'declined' && c.role === 'caller') U.toast(t('declinedCall'));
    if (U.tab === 'calls') U.go('calls');
  },

  attachLocal() { const v = $('#localVideo'); if (v && this.cur && this.cur.local) { v.srcObject = this.cur.local; v.play().catch(() => {}); } },
  attachRemote() {
    const c = this.cur; if (!c) return;
    const v = $('#remoteVideo'), a = $('#remoteAudio');
    if (c.kind === 'video' && v) { v.srcObject = c.remote; v.play().catch(() => {}); }
    else if (a) { a.srcObject = c.remote; a.play().catch(() => {}); }
  },
  startTimer() {
    const c = this.cur;
    c.timerIv = setInterval(() => {
      const s = Math.floor((Date.now() - c.liveAt) / 1000);
      const el = $('#csStatus'); if (el) el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }, 1000);
    if (c.kind === 'sleep' && navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => (c.wake = w)).catch(() => {});
  },

  // ---------- call screen ----------
  ui() {
    const c = this.cur; if (!c) return;
    let el = $('#callscreen');
    if (!el) { el = document.createElement('div'); el.id = 'callscreen'; document.body.appendChild(el); }
    el.className = c.kind === 'sleep' && c.state === 'live' ? 'sleep' : '';
    const status = { calling: t('calling'), incoming: c.kind === 'video' ? t('videoCall') : c.kind === 'sleep' ? t('sleepCall') : t('incoming'), connecting: t('connecting'), live: '0:00' }[c.state];
    const btn = (id, ic, lbl, cls = '') => `<div><button class="cs-btn ${cls}" id="${id}">${ic}</button><div class="cs-lbl">${lbl}</div></div>`;
    let btns;
    if (c.state === 'incoming') btns = btn('csDecline', I('end', 32), t('decline'), 'red') + `<div style="width:60px"></div>` + btn('csAccept', I(c.kind === 'video' ? 'videoF' : 'phoneF', 30), t('accept'), 'green');
    else {
      btns = btn('csMute', I(c.muted ? 'micOff' : 'mic'), t('mute'), c.muted ? 'on' : '');
      if (c.kind === 'video') btns += btn('csCam', I(c.camOff ? 'camOff' : 'video'), t('camera'), c.camOff ? 'on' : '') + btn('csFlip', I('flip'), t('flip'));
      btns += btn('csEnd', I('end', 32), t('hangup'), 'red');
    }
    el.innerHTML = `
      ${c.kind === 'video' ? '<video id="remoteVideo" playsinline autoplay></video><video id="localVideo" playsinline autoplay muted></video>' : ''}
      <audio id="remoteAudio" autoplay playsinline></audio>
      <div class="cs-top cs-ui">${c.kind === 'video' && c.state === 'live' ? '' : U.avatarHtml(U.partner)}
        <div class="cs-name">${h(U.partnerName())}</div><div class="cs-status" id="csStatus">${status}</div>
        ${c.kind === 'sleep' && c.state === 'live' ? `<div class="muted" style="margin-top:10px">${t('sleepHint')}</div>` : ''}</div>
      <div class="cs-bottom cs-ui"><div class="cs-btns">${btns}</div></div>`;
    U.fillMedia(el);
    this.attachLocal(); this.attachRemote();
    const on = (id, fn) => { const b = $('#' + id, el); if (b) b.onclick = (e) => { e.stopPropagation(); fn(); }; };
    on('csAccept', () => this.accept());
    on('csDecline', () => this.decline());
    on('csEnd', () => this.hangup());
    on('csMute', () => { c.muted = !c.muted; c.local && c.local.getAudioTracks().forEach((tr) => (tr.enabled = !c.muted)); this.ui(); });
    on('csCam', () => { c.camOff = !c.camOff; c.local && c.local.getVideoTracks().forEach((tr) => (tr.enabled = !c.camOff)); this.ui(); });
    on('csFlip', () => this.flip());
    if (c.kind === 'sleep') el.onclick = () => { el.classList.add('show'); clearTimeout(c.showT); c.showT = setTimeout(() => el.classList.remove('show'), 4000); };
  },
  async flip() {
    const c = this.cur; if (!c || !c.pc) return;
    c.facing = c.facing === 'user' ? 'environment' : 'user';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: c.facing } });
      const nt = s.getVideoTracks()[0];
      const sender = c.pc.getSenders().find((x) => x.track && x.track.kind === 'video');
      if (sender) await sender.replaceTrack(nt);
      c.local.getVideoTracks().forEach((tr) => { tr.stop(); c.local.removeTrack(tr); });
      c.local.addTrack(nt); this.attachLocal();
      const lv = $('#localVideo'); if (lv) lv.style.transform = c.facing === 'user' ? 'scaleX(-1)' : 'none';
    } catch (e) { U.toast(t('error')); }
  },
});

// ---------- calls tab ----------
U.screens.calls = async (v) => {
  const sq = (ic, col) => `<span class="sq" style="background:var(--${col})">${I(ic)}</span>`;
  v.innerHTML = `${U.title(t('calls'))}
    <div class="group">
      <button class="cell" id="ca">${sq('phoneF', 'green')}<span class="grow">${t('audioCall')}</span>${I('chevron', 18, 'chev')}</button>
      <button class="cell" id="cv">${sq('videoF', 'green')}<span class="grow">${t('videoCall')}</span>${I('chevron', 18, 'chev')}</button>
      <button class="cell" id="cs">${sq('moonF', 'indigo')}<span class="grow">${t('sleepCall')}</span>${I('chevron', 18, 'chev')}</button>
    </div>
    <div class="card counter" style="margin-top:20px"><div class="lbl">${t('totalTalk')}</div><div class="big" id="tot">…</div></div>
    <h2>${t('callLog')}</h2><div class="card" id="log" style="padding-top:4px;padding-bottom:4px"><div class="muted">${t('loading')}</div></div>`;
  $('#ca').onclick = () => Calls.start('audio');
  $('#cv').onclick = () => Calls.start('video');
  $('#cs').onclick = () => Calls.start('sleep');
  const { data } = await U.sb.from('calls').select('*').order('started_at', { ascending: false }).limit(60);
  const first = new Date(); first.setDate(1); first.setHours(0, 0, 0, 0);
  const { data: month } = await U.sb.from('calls').select('answered_at, ended_at').gte('started_at', first.toISOString()).not('answered_at', 'is', null);
  const secs = (month || []).reduce((a, c) => a + (c.ended_at ? Math.max(0, (new Date(c.ended_at) - new Date(c.answered_at)) / 1000) : 0), 0);
  const tot = $('#tot'); if (tot) tot.textContent = `${Math.floor(secs / 3600)} ${t('hours')} ${Math.floor((secs % 3600) / 60)} ${t('minutes')}`;
  const icon = { audio: 'phone', video: 'video', sleep: 'moon' };
  const log = $('#log'); if (!log) return;
  log.innerHTML = (data || []).length ? data.map((c) => {
    const mine = c.caller === U.uid;
    const dur = c.answered_at && c.ended_at ? Math.round((new Date(c.ended_at) - new Date(c.answered_at)) / 60000) : null;
    const st = c.status === 'missed' ? `<span style="color:var(--bad)">${t('missed')}</span>` : c.status === 'declined' ? t('declinedCall') : dur !== null ? `${dur} ${t('minutes')}` : '';
    const missed = c.status === 'missed' && !mine;
    return `<div class="list-item">${I(icon[c.kind] || 'phone', 20)}<div class="grow"><div style="${missed ? 'color:var(--red)' : ''}">${h(U.partnerName())}</div><div class="muted" style="font-size:14px">${mine ? (LANG === 'ar' ? 'صادرة' : 'Outgoing') : (LANG === 'ar' ? 'واردة' : 'Incoming')}${st ? ' · ' + st : ''}</div></div><div class="muted" style="font-size:14px">${U.fmtDate(c.started_at)}<br>${U.fmtTime(c.started_at)}</div></div>`;
  }).join('') : `<div class="muted center">${t('noCalls')}</div>`;
};
