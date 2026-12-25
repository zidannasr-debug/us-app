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
    U.on('call:got', (p) => { if (this.isCur(p)) this.cur.got = true; }); // it is ringing on the other phone
    // "decline" pressed on the iPhone's own call screen while the app was closed: the news comes through the database
    U.on('db:calls', (p) => { const r = p.new || {}, c = this.cur; if (c && r.id === c.id && r.status === 'declined' && c.role === 'caller' && c.state === 'calling') this.finish('declined', true); });
    U.on('call:end', (p) => this.isCur(p) && this.finish('ended', true));
    U.on('connected', () => this.checkPending());
    U.on('resume', () => { this.checkPending(); this.awake(); });
    this.ready = true; if (U._ans) this.nativeAnswer(U._ans); else this.checkPending();
    // a call left "ringing" because the app was closed in the middle of it
    U.sb.from('calls').update({ status: 'missed' }).eq('status', 'ringing').eq('caller', U.uid).lt('started_at', new Date(Date.now() - 120000).toISOString()).then(() => {}, () => {});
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
    if (!U.partner) return U.toast(t('noPartner'), 3000);
    if (navigator.onLine === false) return U.toast(t('offline'));
    const id = crypto.randomUUID();
    this.cur = { id, kind, role: 'caller', state: 'calling', facing: 'user', pending: [] };
    this.ui();
    const c = this.cur;
    let local;
    try { local = await this.media(kind); } catch (e) { U.toast(U.micErr(e), 3500); return this.cur === c && this.finish('ended', true); }
    if (this.cur !== c) return local.getTracks().forEach((tr) => tr.stop()); // hung up while waiting
    c.local = local;
    this.attachLocal();
    c.iceServers = await this.ice();
    if (this.cur !== c) return;
    const { error } = await U.sb.from('calls').insert({ id, kind, status: 'ringing' });
    if (this.cur !== c) return c.gone ? this.drop(id) : U.sb.from('calls').update({ status: 'missed', ended_at: new Date().toISOString() }).eq('id', id).then(() => {});
    if (error) { U.toast(t('callFailed'), 3500); return this.finish('ended', true); }
    // with the app open there, it rings by itself; otherwise, or when nothing answers "ringing" quickly, wake their phone
    c.wakeT = setTimeout(() => { if (this.cur === c && c.state === 'calling' && !c.got) { c.pushed = true; U.push(kind === 'video' ? 'video' : 'call', 'call-' + id); } }, U.online ? 1500 : 0);
    const ring = () => U.send('call:ring', { id, kind });
    ring(); this.cur.ringIv = setInterval(ring, 3000);
    this.cur.ringTone = setInterval(() => U.beep(440, 400), 2500);
    this.cur.timeout = setTimeout(() => {
      if (this.cur && this.cur.id === id && this.cur.state === 'calling') { U.send('call:cancel', { id }); U.push('missed', 'call-' + id); this.finish('missed'); }
    }, 45000);
  },
  drop(id) { U.sb.from('calls').delete().eq('id', id).then(() => {}, () => {}); },
  async onAccept(p) {
    const c = this.cur; if (!this.isCur(p) || c.role !== 'caller' || !c.local) return;
    // "accepted" came again: our offer got lost on the way, send it again
    if (c.pc) { if (c.pc.localDescription && !c.pc.remoteDescription) U.send('call:offer', { id: c.id, sdp: c.pc.localDescription }); return; }
    this.stopRinging();
    c.state = 'connecting'; this.ui(); this.giveUp(c);
    const pc = this.makePc();
    c.local.getTracks().forEach((tr) => pc.addTrack(tr, c.local));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (this.cur !== c) return;
    U.send('call:offer', { id: c.id, sdp: pc.localDescription });
    U.sb.from('calls').update({ status: 'answered', answered_at: new Date().toISOString() }).eq('id', c.id).then(() => {});
  },
  async onAnswer(p) {
    if (!this.isCur(p) || !this.cur.pc || this.cur.pc.signalingState !== 'have-local-offer') return;
    await this.cur.pc.setRemoteDescription(p.sdp);
    this.flushIce();
  },
  // connecting for too long: say so instead of waiting for ever
  giveUp(c) { clearTimeout(c.conT); c.conT = setTimeout(() => { if (this.cur !== c || c.state === 'live') return; U.toast(t('callFailed'), 4000); this.hangup(); }, 35000); },

  // ---------- callee ----------
  onRing(p) {
    if (this.cur) {
      // you both pressed call at the same moment: one side gives way and answers the other's call
      const m = this.cur; if (m.id !== p.id && m.role === 'caller' && m.state === 'calling' && U.partner && U.uid > U.partner.id && !this.seen[p.id]) this.giveWay(p);
      return;
    }
    if (this.seen[p.id]) return;
    this.seen[p.id] = true; U.send('call:got', { id: p.id });
    const intro = $('#intro'); if (intro) intro.click();
    const c = (this.cur = { id: p.id, kind: p.kind, role: 'callee', state: 'incoming', facing: 'user', pending: [] });
    this.ui();
    const tune = () => { U.haptic('beat'); [880, 1175, 880, 1175].forEach((f, i) => setTimeout(() => this.cur === c && c.state === 'incoming' && U.beep(f, 190, 0.35), i * 190)); };
    tune(); c.ringTone = setInterval(tune, 2200);
    c.timeout = setTimeout(() => { if (this.cur === c && c.state === 'incoming') this.finish('missed', true); }, 45000);
  },
  // answered on the iPhone's own call screen (the app may have been closed): take the call over from there.
  // iOS lets go of the microphone only when its call screen is gone, and that waits until our app is on the screen
  async nativeAnswer(p) {
    if (this._na === p.id) return; this._na = p.id;
    for (let i = 0; i < 80 && document.hidden; i++) await new Promise((r) => setTimeout(r, 250));
    const free = () => (P.UsNative ? P.UsNative.callTaken({ id: p.id }).catch(() => {}) : Promise.resolve());
    if (this.cur && this.cur.id !== p.id) { U.afterCall(); return free(); }
    if (!this.cur) {
      const { data } = await U.sb.from('calls').select('*').eq('id', p.id).maybeSingle();
      if (!data || data.status !== 'ringing') { await free(); if (data) U.toast(t('missedNow'), 4000); return U.afterCall(); }
      if (!this.cur) { this.seen[p.id] = true; this.cur = { id: p.id, kind: data.kind, role: 'callee', state: 'incoming', facing: 'user', pending: [] }; this.ui(); }
    }
    this.stopRinging(); await free(); await new Promise((r) => setTimeout(r, 400));
    if (this.isCur(p) && this.cur.state === 'incoming') this.accept();
  },
  // hung up or declined there
  nativeEnd(p) { if (!this.isCur(p)) return; if (this.cur.state === 'incoming') this.decline(); else this.hangup(); },
  giveWay(p) {
    const m = this.cur; this.seen[p.id] = true; this.stopRinging(); m.gone = true; this.drop(m.id);
    const fits = m.local && (p.kind !== 'video' || m.kind === 'video'); // my camera or mic is already open: use it
    if (m.local && !fits) m.local.getTracks().forEach((tr) => tr.stop());
    this.cur = { id: p.id, kind: p.kind, role: 'callee', state: 'incoming', facing: 'user', pending: [], local: fits ? m.local : null };
    if (fits && p.kind !== 'video') m.local.getVideoTracks().forEach((tr) => { tr.stop(); m.local.removeTrack(tr); });
    this.accept();
  },
  async accept() {
    const c = this.cur; if (!c) return;
    this.stopRinging(); if (P.UsNative) P.UsNative.callTaken({ id: c.id }).catch(() => {});
    c.state = 'connecting'; this.ui();
    let local = c.local;
    if (!local) try { local = await this.media(c.kind); } catch (e) { U.toast(U.micErr(e), 3500); return this.cur === c && this.decline(); }
    if (this.cur !== c) return local.getTracks().forEach((tr) => tr.stop()); // caller hung up meanwhile
    c.local = local;
    this.attachLocal();
    c.iceServers = await this.ice();
    if (this.cur !== c) return c.local.getTracks().forEach((tr) => tr.stop());
    this.makePc();
    c.local.getTracks().forEach((tr) => c.pc.addTrack(tr, c.local));
    // say it again until their offer arrives: one lost message must not leave you both waiting
    const say = () => U.send('call:accept', { id: c.id });
    say(); c.accIv = setInterval(() => { if (this.cur !== c || c.pc.remoteDescription) return clearInterval(c.accIv); say(); }, 2500);
    this.giveUp(c);
  },
  async onOffer(p) {
    if (!this.isCur(p) || this.cur.role !== 'callee' || !this.cur.pc) return;
    const pc = this.cur.pc;
    if (this.cur.offer === p.sdp.sdp) { if (pc.localDescription) U.send('call:answer', { id: this.cur.id, sdp: pc.localDescription }); return; }
    this.cur.offer = p.sdp.sdp;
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
      if (this.cur !== c) return;
      if (s === 'connected') { clearTimeout(c.failT); clearTimeout(c.conT); c.lost = false; c.restarts = 0; if (c.state !== 'live') { c.state = 'live'; c.liveAt = Date.now(); this.ui(); this.startTimer(); U.haptic('light'); } else this.clock(); }
      if (s === 'disconnected') { c.lost = true; this.clock(); clearTimeout(c.failT); c.failT = setTimeout(() => { if (pc.connectionState !== 'connected') this.tryRestart(); }, 4000); }
      if (s === 'failed') { c.lost = true; this.clock(); this.tryRestart(); }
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
    if (c.state === 'calling') { U.send('call:cancel', { id: c.id }); if (c.pushed) U.push('missed', 'call-' + c.id); return this.finish('missed'); }
    U.send('call:end', { id: c.id });
    this.finish('ended');
  },
  stopRinging() { const c = this.cur; if (!c) return; clearInterval(c.ringIv); clearInterval(c.ringTone); clearTimeout(c.timeout); },
  async finish(status, remote) {
    const c = this.cur; if (!c) return;
    this.stopRinging(); clearInterval(c.timerIv); clearInterval(c.beat); clearInterval(c.accIv); clearTimeout(c.failT); clearTimeout(c.conT); clearTimeout(c.showT); clearTimeout(c.wakeT);
    if (P.UsNative && c.role === 'callee') P.UsNative.callStop({ id: c.id }).catch(() => {}); // the iPhone's screen stops ringing too
    try { c.pc && c.pc.close(); } catch (e) {}
    c.local && c.local.getTracks().forEach((tr) => tr.stop());
    if (c.wake) c.wake.release().catch(() => {});
    if (c.role === 'caller' && !remote) {
      const upd = { ended_at: new Date().toISOString() };
      if (status === 'missed') upd.status = 'missed';
      U.sb.from('calls').update(upd).eq('id', c.id).then(() => {});
    } else if (c.role === 'caller' && remote && ['live', 'connecting'].includes(c.state)) {
      U.sb.from('calls').update({ ended_at: new Date().toISOString() }).eq('id', c.id).then(() => {});
    } else if (c.role === 'callee' && !remote && c.state === 'live') {
      U.sb.from('calls').update({ ended_at: new Date().toISOString() }).eq('id', c.id).then(() => {});
    }
    this.cur = null;
    const el = $('#callscreen'); if (el) el.remove();
    if (status === 'declined' && c.role === 'caller') U.toast(t('declinedCall'));
    if (status === 'missed' && c.role === 'callee') U.toast(t('missedNow'), 4000);
    if (U.bars) U.bars();
    U.afterCall();
  },

  attachLocal() { const v = $('#localVideo'); if (v && this.cur && this.cur.local) { v.srcObject = this.cur.local; v.style.transform = this.cur.facing === 'user' ? '' : 'none'; v.play().catch(() => {}); } },
  attachRemote() {
    const c = this.cur; if (!c) return;
    const v = $('#remoteVideo'), a = $('#remoteAudio');
    if (c.kind === 'video' && v) { v.srcObject = c.remote; v.play().catch(() => {}); }
    else if (a) { a.srcObject = c.remote; a.play().catch(() => {}); }
  },
  // the line under the name: how long you've been talking, or "connecting" while the net is down
  time(c) {
    if (c.lost) return t('connecting');
    const s = Math.floor((Date.now() - c.liveAt) / 1000), hh = Math.floor(s / 3600), p = (n) => String(n).padStart(2, '0');
    return hh ? `${hh}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`;
  },
  clock() { const c = this.cur, el = $('#csStatus'); if (el && c && c.state === 'live') el.textContent = this.time(c); },
  startTimer() {
    const c = this.cur;
    c.timerIv = setInterval(() => this.clock(), 1000);
    // the length is saved as you talk, so it's right even if the app gets closed in the middle
    if (c.role === 'caller') c.beat = setInterval(() => U.sb.from('calls').update({ ended_at: new Date().toISOString() }).eq('id', c.id).then(() => {}, () => {}), 30000);
    this.awake();
  },
  // the screen doesn't lock during a call (the phone drops this when the app goes to the back, so ask again on return)
  async awake() { const c = this.cur; if (!c || c.state !== 'live' || !navigator.wakeLock) return; try { const w = await navigator.wakeLock.request('screen'); if (this.cur === c) c.wake = w; else w.release(); } catch (e) {} },

  // ---------- call screen ----------
  ui() {
    const c = this.cur; if (!c) return;
    let el = $('#callscreen');
    if (!el) { el = document.createElement('div'); el.id = 'callscreen'; document.body.appendChild(el); }
    el.className = c.kind === 'sleep' && c.state === 'live' ? 'sleep' : '';
    const status = { calling: t('calling'), incoming: c.kind === 'video' ? t('videoCall') : c.kind === 'sleep' ? t('sleepCall') : t('incoming'), connecting: t('connecting'), live: c.liveAt ? this.time(c) : '0:00' }[c.state];
    if (U.bars) U.bars(true);
    el.innerHTML = `
      ${c.kind === 'video' ? '<video id="remoteVideo" playsinline autoplay></video><video id="localVideo" playsinline autoplay muted></video>' : ''}
      <audio id="remoteAudio" autoplay playsinline></audio>
      <div class="cs-top cs-ui">${c.kind === 'video' && c.state === 'live' ? '' : U.avatarHtml(U.partner)}
        <div class="cs-name">${h(U.partnerName())}</div><div class="cs-status" id="csStatus">${status}</div>
        ${c.kind === 'sleep' && c.state === 'live' ? `<div class="muted" style="margin-top:10px">${t('sleepHint')}</div>` : ''}</div>
      <div class="cs-bottom cs-ui"><div class="cs-btns"></div></div>`;
    U.fillMedia(el);
    this.attachLocal(); this.attachRemote(); this.buttons();
    el.onclick = null;
    if (c.kind === 'sleep') el.onclick = () => { el.classList.add('show'); clearTimeout(c.showT); c.showT = setTimeout(() => el.classList.remove('show'), 4000); };
  },
  // only the buttons are drawn again when you mute or turn the camera off: the picture and the timer stay
  buttons() {
    const c = this.cur, box = $('#callscreen .cs-btns'); if (!c || !box) return;
    const btn = (id, ic, lbl, cls = '') => `<div><button class="cs-btn ${cls}" id="${id}" aria-label="${lbl}">${ic}</button><div class="cs-lbl">${lbl}</div></div>`;
    if (c.state === 'incoming') box.innerHTML = btn('csDecline', I('end', 32), t('decline'), 'red') + `<div style="width:60px"></div>` + btn('csAccept', I(c.kind === 'video' ? 'videoF' : 'phoneF', 30), t('accept'), 'green');
    else box.innerHTML = btn('csMute', I(c.muted ? 'micOff' : 'mic'), t('mute'), c.muted ? 'on' : '') + (c.kind === 'video' ? btn('csCam', I(c.camOff ? 'camOff' : 'video'), t('camera'), c.camOff ? 'on' : '') + btn('csFlip', I('flip'), t('flip')) : '') + btn('csEnd', I('end', 32), t('hangup'), 'red');
    const on = (id, fn) => { const b = $('#' + id, box); if (b) b.onclick = (e) => { e.stopPropagation(); fn(); }; };
    on('csAccept', () => this.accept());
    on('csDecline', () => this.decline());
    on('csEnd', () => this.hangup());
    on('csMute', () => { c.muted = !c.muted; c.local && c.local.getAudioTracks().forEach((tr) => (tr.enabled = !c.muted)); this.buttons(); });
    on('csCam', () => { c.camOff = !c.camOff; c.local && c.local.getVideoTracks().forEach((tr) => (tr.enabled = !c.camOff)); const lv = $('#localVideo'); if (lv) lv.style.opacity = c.camOff ? 0 : 1; this.buttons(); });
    on('csFlip', () => this.flip());
  },
  async flip() {
    const c = this.cur; if (!c || !c.pc || c.flipping) return;
    c.flipping = true; const to = c.facing === 'user' ? 'environment' : 'user';
    try {
      // an iPhone opens one camera at a time: close this one before opening the other
      c.local.getVideoTracks().forEach((tr) => tr.stop());
      let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: to, width: { ideal: 1280 }, height: { ideal: 720 } } }); c.facing = to; }
      catch (e) { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: c.facing } }); U.toast(t('error')); }
      if (this.cur !== c) return s.getTracks().forEach((tr) => tr.stop());
      const nt = s.getVideoTracks()[0]; nt.enabled = !c.camOff;
      const sender = c.pc.getSenders().find((x) => x.track && x.track.kind === 'video');
      if (sender) await sender.replaceTrack(nt);
      c.local.getVideoTracks().forEach((tr) => c.local.removeTrack(tr));
      c.local.addTrack(nt); this.attachLocal();
    } catch (e) { U.toast(t('error')); } finally { c.flipping = false; }
  },
  // 45 ثانية، 12 دقيقة، ساعة و5 دقايق
  len(s) { s = Math.max(0, Math.round(s)); if (s < 60) return nTxt(s, 'sec'); if (s < 3600) return nTxt(Math.round(s / 60), 'min'); const m = Math.floor((s % 3600) / 60), hh = nTxt(Math.floor(s / 3600), 'hour'); return m ? `${hh} ${LANG === 'ar' ? 'و' : ''}${nTxt(m, 'min')}` : hh; },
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
  const load = async () => {
  const { data, error } = await U.sb.from('calls').select('*').order('started_at', { ascending: false }).limit(60);
  if (!v.isConnected) return;
  if (error) { $('#tot').textContent = '—'; $('#log').innerHTML = `<div class="muted center">${t('offline')}</div>`; return; }
  const first = new Date(); first.setDate(1); first.setHours(0, 0, 0, 0);
  const { data: month } = await U.sb.from('calls').select('answered_at, ended_at').gte('started_at', first.toISOString()).not('answered_at', 'is', null);
  const secs = (month || []).reduce((a, c) => a + (c.ended_at ? Math.max(0, (new Date(c.ended_at) - new Date(c.answered_at)) / 1000) : 0), 0);
  if (!v.isConnected) return;
  $('#tot').textContent = Calls.len(secs);
  const icon = { audio: 'phone', video: 'video', sleep: 'moon' };
  const log = $('#log'); if (!log) return;
  log.innerHTML = (data || []).length ? data.map((c) => {
    const mine = c.caller === U.uid;
    const dur = c.answered_at && c.ended_at ? (new Date(c.ended_at) - new Date(c.answered_at)) / 1000 : null;
    const lost = c.status === 'missed' || (c.status === 'ringing' && Date.now() - new Date(c.started_at) > 60000); // never answered
    const st = lost ? `<span style="color:var(--bad)">${t('missed')}</span>` : c.status === 'declined' ? t('declinedCall') : c.status === 'ringing' ? t('calling') : dur !== null ? Calls.len(dur) : '';
    const missed = lost && !mine;
    return `<div class="list-item">${I(icon[c.kind] || 'phone', 20)}<div class="grow"><div style="${missed ? 'color:var(--red)' : ''}">${h(U.partnerName())}</div><div class="muted" style="font-size:14px">${mine ? (LANG === 'ar' ? 'صادرة' : 'Outgoing') : (LANG === 'ar' ? 'واردة' : 'Incoming')}${st ? ' · ' + st : ''}</div></div><div class="muted" style="font-size:14px">${U.fmtDate(c.started_at)}<br>${U.fmtTime(c.started_at)}</div></div>`;
  }).join('') : `<div class="muted center" style="padding:12px 0">${t('noCalls')}</div>`;
  };
  let wait = null; const again = () => { clearTimeout(wait); wait = setTimeout(load, 400); };
  U.on('db:calls', again); U.onLeave(() => { clearTimeout(wait); U.off('db:calls', again); }, v);
  return load();
};
