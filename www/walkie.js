// Walkie-talkie: hold to talk, let go to send. It plays by itself on the other phone.
const Walkie = (window.Walkie = {
  log: [],
  ac() { return U.ac(); },
  chirp(up = true) { // the radio "click" at the start and end of talking
    try { const ac = this.ac(), o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime; o.type = 'square'; o.frequency.setValueAtTime(up ? 1400 : 1900, t0); o.frequency.setValueAtTime(up ? 1900 : 1400, t0 + 0.06); g.gain.setValueAtTime(0.05, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14); o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.14); } catch (e) {}
  },
  async loadLog() { try { this.log = await U.getJson('walkie', []); } catch (e) {} return this.log; },
  // only the last 15 stay: the sound files of the older ones are deleted (unless they went to the chat too)
  trim() { const old = this.log.slice(15).filter((x) => x.by === U.uid && !x.chat).map((x) => x.path); this.log = this.log.slice(0, 15); if (old.length) U.sb.storage.from('media').remove(old); },
  // play a clip that just came in, wherever you are in the app
  async play(item, banner = true) {
    const url = await U.mediaUrl(item.path); if (!url) return;
    let el = null;
    if (banner) {
      const old = $('#wkb'); if (old) old.remove();
      el = document.createElement('div'); el.id = 'wkb';
      el.innerHTML = `<span class="wk-ic">📻</span><b>${h(item.by === U.uid ? t('you') : U.partnerName())}</b><span class="wave"><i></i><i></i><i></i><i></i><i></i></span>`;
      el.onclick = () => U.go('walkie');
      document.body.appendChild(el);
    }
    this.chirp(true); U.haptic('light');
    const a = new Audio(url); a.playsInline = true;
    this.playing = item.at; this.emit();
    await new Promise((res) => { a.onended = a.onerror = res; setTimeout(() => a.play().catch(res), 140); });
    this.chirp(false); this.playing = null; this.emit();
    if (el) { el.classList.add('out'); setTimeout(() => el.remove(), 300); }
  },
  emit() { U.emitLocal('walkie:ui'); },
  init() {
    // one after the other, and never over a call
    let line = Promise.resolve();
    U.on('walkie:clip', (p) => { if (!this.log.some((x) => x.at === p.at)) this.log.unshift(p); this.log = this.log.slice(0, 15); if (!(window.Calls && Calls.cur)) line = line.then(() => this.play(p, U.tab !== 'walkie')).catch(() => {}); this.emit(); });
    this.loadLog();
  },
});

U.screens.walkie = async (v) => {
  v.innerHTML = `${U.title(t('walkie'), 'more')}
    <div class="wk-status" id="wks"></div>
    <div class="wk-wrap"><button class="wk-btn" id="wkb2"><span class="wk-glow"></span>${I('mic', 54)}<b id="wkl">${t('walkieHold')}</b></button></div>
    <div class="foot center" id="wkt"></div>
    <h2 id="wkh">${t('walkieRecent')}</h2><div class="group" id="wkl2"></div>`;
  const status = () => { const s = $('#wks'); if (s) s.innerHTML = `<span class="dot ${U.online ? 'on' : ''}"></span>${U.online ? t('walkieLive') : t('walkieAway')}`; };
  const list = () => {
    const el = $('#wkl2'); if (!el) return;
    el.classList.toggle('hidden', !Walkie.log.length); $('#wkh').classList.toggle('hidden', !Walkie.log.length);
    el.innerHTML = Walkie.log.map((x, i) => `<button class="cell plain wk-item ${Walkie.playing === x.at ? 'now' : ''}" data-i="${i}"><span class="wk-ic sm">${Walkie.playing === x.at ? '🔊' : '▶︎'}</span><span class="grow"><bdi>${x.by === U.uid ? t('you') : h(U.partnerName())}</bdi> <span class="muted">· ${nTxt(x.dur, 'sec')}</span></span><span class="muted">${U.ago(x.at)}</span></button>`).join('');
    $$('.wk-item', el).forEach((b) => (b.onclick = () => Walkie.play(Walkie.log[+b.dataset.i], false)));
  };
  status(); list(); await Walkie.loadLog(); if (!v.isConnected) return; status(); list();
  // hold to talk
  const btn = $('#wkb2'); let rec = null, stream = null, chunks = [], t0 = 0, tick = null, maxT = null, held = false, opening = false;
  const start = async (e) => {
    e.preventDefault(); held = true; if (rec || opening) return;
    opening = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      // let go before the microphone opened (or while the phone was asking for permission): don't record
      if (!held || !v.isConnected) { stream.getTracks().forEach((tr) => tr.stop()); if (v.isConnected) U.toast(t('walkieShort')); return; }
      const mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
      rec = new MediaRecorder(stream, { mimeType: mime }); chunks = [];
      rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
      rec.onstop = () => send(mime);
      rec.start(); t0 = Date.now(); Walkie.chirp(true); U.haptic('light');
      btn.classList.add('on'); $('#wkl').textContent = '0:00';
      tick = setInterval(() => { const l = $('#wkl'); if (l) l.textContent = '0:' + String(Math.min(59, Math.floor((Date.now() - t0) / 1000))).padStart(2, '0'); }, 250);
      maxT = setTimeout(stop, 60000);
    } catch (err) { U.toast(U.micErr(err), 3500); } finally { opening = false; }
  };
  const stop = () => {
    held = false; if (!rec) return; clearInterval(tick); clearTimeout(maxT);
    const r = rec; rec = null; r.stop(); stream.getTracks().forEach((tr) => tr.stop());
    btn.classList.remove('on'); $('#wkl') && ($('#wkl').textContent = t('walkieHold')); Walkie.chirp(false);
  };
  const send = async (mime) => {
    const dur = Math.round((Date.now() - t0) / 100) / 10;
    if (dur < 0.6 || !chunks.length) return U.toast(t('walkieShort'));
    if ($('#wkt')) $('#wkt').textContent = t('walkieSending');
    try {
      const path = await U.upload(new Blob(chunks, { type: mime }), 'walkie', mime.includes('mp4') ? 'm4a' : 'webm');
      const item = { by: U.uid, path, at: Date.now(), dur: Math.max(1, Math.round(dur)), chat: !U.online || undefined };
      U.send('walkie:clip', item);
      Walkie.log.unshift(item); Walkie.trim();
      await U.setSetting('walkie', JSON.stringify(Walkie.log));
      // not in the app right now: it lands in the chat as a voice note so it isn't missed
      if (item.chat) { await U.sb.from('messages').insert({ kind: 'voice', body: path }); U.push('message'); }
      if (v.isConnected) $('#wkt').textContent = item.chat ? t('walkieToChat') : t('walkieSent');
      list();
    } catch (e) { if (v.isConnected) $('#wkt').textContent = ''; U.toast(t('error')); }
  };
  btn.addEventListener('pointerdown', start); btn.addEventListener('pointerup', stop); btn.addEventListener('pointerleave', stop); btn.addEventListener('pointercancel', stop);
  btn.oncontextmenu = (e) => e.preventDefault();
  const onUi = () => { list(); const b = $('#wkb2'); if (b) b.classList.toggle('rx', !!Walkie.playing); };
  U.on('walkie:ui', onUi); U.on('presence', status);
  U.onLeave(() => { stop(); U.off('walkie:ui', onUi); U.off('presence', status); }, v);
};
