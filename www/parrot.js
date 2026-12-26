// Our parrot: an African grey that lives in its own little room, moves around, talks, and learns words you both teach it.
// Food, joy and a clean room fall with time; a hungry or sad parrot won't learn. Care gives XP, levels unlock new tricks.
const Parrot = (window.Parrot = {
  H: { hunger: 18, joy: 24, clean: 60 }, // hours from full to empty
  st: null,
  def() { return { name: LANG === 'ar' ? 'كوكو' : 'Koko', hunger: 85, joy: 85, clean: 100, at: Date.now(), xp: 0, words: [], last: null }; },
  // a bad connection must never turn Koko into a new one: then "stale" is on and nothing is saved over the real one.
  // each phone also keeps a copy of him
  stale: false,
  copy(s) { try { if (s) localStorage.setItem('us_koko', JSON.stringify(s)); else return JSON.parse(localStorage.getItem('us_koko') || 'null'); } catch (e) {} return null; },
  async load() {
    let s = null;
    try {
      const { data, error } = await U.sb.from('settings').select('value').eq('key', 'parrot').maybeSingle(); if (error) throw error;
      this.raw = (data && data.value) || ''; try { s = this.raw ? JSON.parse(this.raw) : null; } catch (e) {}
      this.stale = false; if (s) this.copy(s); else s = this.copy();
    } catch (e) { this.stale = true; s = this.st || this.copy(); }
    this.st = s || this.def();
    this.st.words = this.st.words || [];
    if (this.ensure) this.ensure(this.st);
    return this.st;
  },
  now(s = this.st) {
    const hrs = (Date.now() - s.at) / 3600000, f = (k) => Math.max(0, s[k] - (100 / this.H[k]) * hrs);
    return { hunger: f('hunger'), joy: f('joy'), clean: f('clean') };
  },
  level(s = this.st) { return Math.floor(Math.sqrt((s.xp || 0) / 20)) + 1; },
  nextAt(l) { return 20 * l * l; }, // xp needed for level l+1
  slots(s = this.st) { return 1 + this.level(s); },
  // one parrot, one clock: the same night, day and week on both phones (Cairo time), or midnight in Egypt would end a
  // streak or a contest that is still running in Algeria. A date whose UTC fields read as the time in Cairo
  cairo(at = Date.now()) {
    try {
      const p = {}; (this._fmt = this._fmt || new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })).formatToParts(at).forEach((x) => (p[x.type] = +x.value));
      return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute));
    } catch (e) { return new Date(+at + 7200e3); }
  },
  ymd(d) { return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`; },
  later(a, b) { const n = (x) => String(x || '0').split('-').reduce((s, y) => s * 100 + +y, 0); return n(a) > n(b); },
  asleep() { const m = Math.floor(Date.now() / 60000); if (this._am !== m) { this._am = m; const h = this.cairo().getUTCHours(); this._as = h >= 1 && h < 8; } return this._as; }, // he stays up while you talk at night: sleeps from 1 to 8
  mood(s = this.st) {
    const n = this.now(s);
    if (this.asleep() && n.hunger > 20) return 'sleep';
    if (n.hunger < 30) return 'hungry';
    if (n.clean < 25) return 'dirty';
    if (n.joy < 30) return 'sad';
    return 'happy';
  },
  canLearn(s = this.st) { const n = this.now(s); return n.hunger >= 30 && n.joy >= 30 && !this.asleep(); },
  UNLOCKS: [[2, 'dance'], [3, 'mimic'], [4, 'callName'], [5, 'whistle'], [6, 'fly'], [8, 'sing']],
  has(trick, s = this.st) { const u = this.UNLOCKS.find((x) => x[1] === trick); return !u || this.level(s) >= u[0]; },
  // Both of you may do something to Koko in the same second. A change is saved only over the exact version it was made on:
  // if the other phone got there first nothing is written ('again') and the change is made once more on top of theirs
  async write(s, force) {
    const was = s.rev || 0, value = JSON.stringify(Object.assign({ rev: 0 }, s, { rev: was + 1 })), at = `{"rev":${was},`, T = U.sb.from('settings');
    let r; try {
      r = await (!this.raw ? T.insert({ key: 'parrot', value }) : force || !this.raw.startsWith(at) ? T.upsert({ key: 'parrot', value }) : T.update({ value }).eq('key', 'parrot').like('value', at + '%')).select('key');
    } catch (e) { return 'off'; }
    if (r.error) return /23505|duplicate|unique/i.test(`${r.error.code} ${r.error.message}`) ? 'again' : r.status >= 400 && !force && this.raw ? this.write(s, true) : 'off';
    if (!r.data || !r.data.length) return 'again';
    this.raw = value; s.rev = was + 1; this.st = s; this.copy(s); return 'ok';
  },
  save(s, type, d = {}, force) {
    const n = this.now(s), f = (k) => Math.max(0, Math.min(100, n[k] + (d[k] || 0)));
    s.hunger = f('hunger'); s.joy = f('joy'); s.clean = f('clean'); s.at = Date.now(); s.xp = (s.xp || 0) + (d.xp || 0);
    if (type) s.last = { by: U.uid, type, at: Date.now(), word: d.word || null };
    return this.write(s, force);
  },
  // every change goes through here: fn changes the newest Koko and may return what to add (food, joy, xp…), or false to stop.
  // Gives back the saved Koko, or null when nothing was saved ('why' says if it was the net)
  async edit(fn, type, d = {}) {
    let was = null; this.why = 'off';
    for (let i = 0; i < 9; i++) {
      await this.load(); if (this.stale) return null;
      const s = this.st, out = fn ? fn(s) : null; if (out === false) { this.why = 'no'; return null; }
      const r = await this.save(s, type, out && typeof out === 'object' ? out : d, was === this.raw); if (r === 'ok') return s;
      if (r === 'off') { this.stale = true; return null; }
      was = this.raw; await new Promise((x) => setTimeout(x, 30 + Math.random() * 120 * (i + 1)));
    }
    return null;
  },
  COOL: { play: 5 * 60e3, talk: 2 * 60e3, pet: 60e3, dance: 3 * 60e3, toy: 60e3, clean: 10 * 60e3 },
  // extra.mutate(koko, d) changes him (and d, what the action gives); returning false means it's too late, someone was first
  async act(type, d0 = {}, extra = {}) {
    let earned = 0, before = 0;
    const ok = await this.edit((s) => {
      const d = Object.assign({}, d0); before = this.level(s); this.lastTired = 0;
      if (extra.mutate && extra.mutate(s, d) === false) return false;
      if (extra.x2) { d.xp = (d.xp || 0) * 2; d.coins = (d.coins || 0) * 2; }
      // the same quick action can't be repeated for coins: after one, it pays nothing for a while
      const cool = this.COOL[type];
      if (cool) {
        s.cd = s.cd || {}; const ck = type + ':' + U.uid, left = (s.cd[ck] || 0) + cool - Date.now();
        if (left > 0) { d.coins = d.xp = 0; d.joy = Math.round((d.joy || 0) / 4); this.lastTired = left; }
        else s.cd[ck] = Date.now();
      }
      earned = d.coins || 0;
      const tk = { feed: 'feed', treat: 'feed', play: 'play', game: 'game', teach: 'teach', learned: 'teach' }[type];
      if (tk) earned += this.task(s, tk);
      earned += this.grant(s, extra.wish || type, extra);
      if (type !== 'chat') this.tickStreak(s);
      if (!s.wish || (s.wish.done && Date.now() > s.wish.next) || (!s.wish.done && Date.now() > s.wish.until)) s.wish = this.newWish(s);
      s.coins = (s.coins || 0) + earned;
      if (window.ParrotMore && ParrotMore.onAct) ParrotMore.onAct(s, type);
      return d;
    }, type);
    if (ok) return { s: ok, up: this.level(ok) > before, earned };
    if (this.why === 'no') return { s: this.st, up: false, earned: 0, lost: true };
    if (type !== 'chat') U.toast(t('offline'));
    return { s: this.st, up: false, earned: 0, off: true };
  },
  async chatted() {
    const k = 'us_parrot_chat'; let last = 0; try { last = +localStorage.getItem(k) || 0; } catch (e) {}
    if (Date.now() - last < 3600000) return;
    try { localStorage.setItem(k, String(Date.now())); } catch (e) {}
    await this.act('chat', { joy: 8, xp: 4 });
  },

  // ---------- voice ----------
  ac() { return U.ac(); },
  squawk() { try { const ac = this.ac(), t0 = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(1300, t0); o.frequency.linearRampToValueAtTime(2300, t0 + 0.08); o.frequency.linearRampToValueAtTime(1100, t0 + 0.22); f.type = 'bandpass'; f.frequency.value = 2000; f.Q.value = 3; g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.08, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25); o.connect(f); f.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.26); } catch (e) {} },
  whistle() { try { const ac = this.ac(), t0 = ac.currentTime; [[1800, 0], [2400, 0.18], [2000, 0.36], [2800, 0.5], [2200, 0.7]].forEach(([fq, d]) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(fq, t0 + d); o.frequency.exponentialRampToValueAtTime(fq * 1.15, t0 + d + 0.14); g.gain.setValueAtTime(0.0001, t0 + d); g.gain.linearRampToValueAtTime(0.06, t0 + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.16); o.connect(g); g.connect(ac.destination); o.start(t0 + d); o.stop(t0 + d + 0.17); }); } catch (e) {} },
  // ---------- the real parrot's own voice, cut from their videos ----------
  REAL: ["k01", "k02", "k03", "k04", "k05", "k06", "k07", "k08", "k09", "k10", "k11", "k12", "k13", "k14", "k15", "k16", "k17", "k18", "k19", "k20", "k21", "k22", "k23", "k24", "k25", "k26", "k27", "k28", "k29"],
  real: { hide: [], names: {} },
  async loadReal() {
    try { this.real = Object.assign({ hide: [], names: {} }, await U.getJson('kokoReal', {})); this.realOk = true; } catch (e) { this.realOk = false; }
    return this.real;
  },
  async saveReal() { const { error } = this.realOk ? await U.setSetting('kokoReal', JSON.stringify(this.real)) : { error: 1 }; if (error) U.toast(t('offline')); return !error; },
  realList() { return this.REAL.filter((f) => !this.real.hide.includes(f)); },
  playReal(f) {
    if (this._ra) { try { this._ra.pause(); } catch (e) {} }
    const a = (this._ra = new Audio('koko/' + f + '.mp3')); a.playsInline = true;
    return new Promise((res) => { a.onended = a.onerror = res; a.play().catch(res); setTimeout(res, 6000); });
  },
  // say a word: in the recorded voice of whoever taught it, pitched up like a parrot, or with the phone's voice
  async say(w) {
    if (w.path) {
      const url = await U.mediaUrl(w.path); if (!url) return;
      const a = new Audio(url); a.playsInline = true; a.preservesPitch = false; a.webkitPreservesPitch = false; a.mozPreservesPitch = false; a.playbackRate = 1.3;
      return new Promise((res) => { a.onended = a.onerror = res; a.play().catch(res); });
    }
    return U.speak(w.text, { pitch: 1.9, rate: 1.05 });
  },

  // ---------- the parrot drawing (original) ----------
  svg(cls = '', wear) {
    wear = wear || (this.st && this.st.wear) || {};
    const accHead = this.wearSvg ? this.wearSvg({ head: wear.head, face: wear.face }) : '', accNeck = this.wearSvg ? this.wearSvg({ neck: wear.neck }) : '';
    return `<svg viewBox="0 0 120 140" class="parrot ${cls}">
      <g class="tail"><path d="M40 96 C30 112 26 124 24 136 L34 134 L38 122 L42 132 L50 128 C50 116 50 106 50 100 Z" fill="#d7263d"/><path d="M34 134 L38 122 L42 132" stroke="#a51a2c" stroke-width="1.5" fill="none"/></g>
      <g class="bodyp"><path d="M38 100 C26 80 34 52 58 48 C80 46 86 66 82 86 C78 104 62 114 50 112 Z" fill="#9ea4aa"/>
        <path d="M60 58 C74 60 78 78 72 94 C68 104 60 108 54 106 C64 94 66 74 60 58 Z" fill="#c3c8cd"/>
        <path d="M62 66 q5 2 8 0 M60 74 q6 2 10 0 M59 82 q6 2 10 0 M58 90 q5 2 9 0 M66 62 q4 2 7 0 M70 70 q3 2 6 0 M70 78 q3 2 5 0 M68 86 q3 2 5 0" stroke="#aeb3b8" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        <path d="M50 104 C56 108 62 104 64 98 C62 106 56 112 50 112 Z" fill="#dfe2e5"/>
        <g class="feet" stroke="#6b6f74" stroke-width="3" stroke-linecap="round"><path class="fl" d="M50 110 l-4 8 M50 110 l2 9"/><path class="fr" d="M60 108 l-2 10 M60 108 l4 9"/></g></g>
      <g class="wing"><path d="M44 62 C30 70 28 92 38 104 C46 112 56 104 58 92 C60 78 56 64 44 62 Z" fill="#7d848b"/><path d="M38 76 q8 4 16 2 M36 86 q9 4 18 1 M38 96 q8 3 14 0" stroke="#686e75" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>
      ${accNeck}
      <g class="head"><circle cx="70" cy="38" r="21" fill="#a7adb3"/>
        <path d="M58 26 q4 -2 8 0 M56 34 q4 -2 8 0 M60 44 q4 -2 8 0 M54 41 q3 -1.6 6 0 M64 20 q4 -2 8 0 M62 50 q4 -2 8 0" stroke="#959ba1" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        <ellipse cx="80" cy="37" rx="11" ry="9" fill="#f1f1f1"/>
        <g class="eye"><circle cx="81" cy="35" r="4.2" fill="#f3e6b0"/><circle cx="81.6" cy="35" r="2.4" fill="#111"/><circle cx="82.5" cy="34" r=".9" fill="#fff"/></g>
        <path class="lid" d="M76.8 35 a4.2 4.2 0 0 1 8.4 0 z" fill="#d9dcdf"/>
        <g class="beak"><path d="M88 31 C97 30 101 38 98 48 C96 44 92 41 88 41 Z" fill="#1d1f22"/><path class="jaw" d="M88 41 C92 42 95 45 95 48 C92 49 89 47 87 44 Z" fill="#33363a"/></g>
        ${accHead}
        <g class="zz"><text x="94" y="16">z</text><text x="102" y="8">z</text></g>
      </g>
    </svg>`;
  },
  icon() { return `<svg viewBox="0 0 24 24" width="24" height="24" class="ic"><path d="M9 21c-2-2-3-5-2-8 1-3 4-5 7-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="14" cy="7" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M17.5 6.2c1.6-.2 2.8 1 2.6 2.8-.6-.6-1.4-1-2.4-1" fill="currentColor"/><circle cx="15" cy="6.6" r=".9" fill="currentColor"/><path d="M8 20l-2 2M10 21l-1 2" stroke="#ff3b30" stroke-width="2" stroke-linecap="round"/></svg>`; },
  bar(v, color, label) { return `<div class="pet-bar"><span>${label}</span><div><i style="width:${Math.round(v)}%;background:${color}"></i></div></div>`; },
  async card(el) {
    if (!el) return;
    await this.load(); if (!el.isConnected) return; const n = this.now(), m = this.mood();
    el.innerHTML = `<div class="pet-mini"><div class="pm-pic">${this.svg('mini m-' + m)}</div><div class="grow"><b>${h(this.st.name)}</b> <span class="pet-lvl">⭐ ${this.level()}</span><div class="muted">${this.st.wish && !this.st.wish.done && Date.now() < this.st.wish.until ? '💭 ' + this.wishText(this.st.wish) : t('pr_' + m)}</div>${this.bar(n.hunger, '#ff9f0a', '🌰')}${this.bar(n.joy, '#ff375f', '💗')}</div><span class="pr-coin-sm">🪙 ${this.st.coins}</span>${I('chevron', 18, 'chev')}</div>`;
    el.onclick = () => U.go('parrot');
  },
});

U.screens.parrot = async (v) => {
  // one screen, no scrolling: the room stays in full view, everything you can do sits around it
  v.className = 'screen noscroll parrot-screen pr-fixed';
  v.innerHTML = `<div class="pr-top">
      <div class="pr-head"><div><div class="pr-name" id="prn"></div><div class="muted" id="prm"></div></div><div class="pr-lvl" id="prl"></div></div>
      <div class="pr-chips"><span class="chip" id="coins"></span><span class="chip" id="streak"></span><button class="chip go" id="gift">🎁 ${t('prDaily')}</button><button class="chip go" id="real">🎧 ${t('prRealS')}</button></div>
    </div>
    <div class="pr-stage">
      <div class="pr-room" id="room">
        <svg class="pr-bg" viewBox="0 0 360 420" preserveAspectRatio="none" id="rbg"></svg>
        <div class="pr-bird" id="bird">${Parrot.svg()}<div class="pr-bubble hidden" id="bub"></div><div class="pr-wish hidden" id="wish"></div></div>
        <button class="pr-photo" id="rph" aria-label="${t('prReal')}"><img src="koko/photo.jpg" alt=""></button>
        <div class="pr-fx" id="rfx"></div>
        <div class="pr-side" id="side">
          <button class="pr-sb pr-tog" id="sideT" aria-label="${t('menu')}" aria-expanded="false"><span>☰</span></button>
          <div class="pr-sidel" id="sideL">
          <button class="pr-sb" id="aS" aria-label="${t('prShop')}"><span>🛍️</span><small>${t('prShop')}</small></button>
          <button class="pr-sb" id="aG" aria-label="${t('prGames')}"><span>🎮</span><small>${t('prGames')}</small></button>
          <button class="pr-sb" id="oW" aria-label="${t('prWords')}"><span>🗣️</span><small>${t('prWordsS')}</small></button>
          <button class="pr-sb" id="oT" aria-label="${t('prTricks')}"><span>🎩</span><small>${t('prTricksS')}</small></button>
          </div>
        </div>
      </div>
    </div>
    <div class="pr-dock">
      <div class="pr-stats" id="pst"></div>
      <div class="pr-acts"><button class="pr-ab" id="aF"><span>🌰</span>${t('prFeed')}</button><button class="pr-ab" id="aP"><span>🔔</span>${t('prPlay')}</button><button class="pr-ab" id="aC"><span>🧽</span>${t('prClean')}</button><button class="pr-ab" id="aT"><span>🎤</span>${t('prTalk')}</button><span id="dock2" class="pr-more"></span></div>
    </div>
    <div class="pr-drawer hidden" id="drw"><div class="pr-drawer-in">
      <div class="pr-drawer-h"><b id="drwT"></b><button class="overlay-close" id="drwX" aria-label="close">${I('x', 18)}</button></div>
      <section id="secW"><div style="display:flex;align-items:center;margin-bottom:8px"><span class="muted" id="wslots"></span><button class="link" id="aW" style="margin-inline-start:auto">${I('plus', 26)}</button></div><div class="group" id="wl"></div></section>
      <section id="secT"><div class="pr-tricks" id="tr"></div></section>
    </div></div>`;
  const drawer = (which) => {
    $('#drw').classList.remove('hidden'); $('#secW').style.display = which === 'w' ? '' : 'none'; $('#secT').style.display = which === 't' ? '' : 'none';
    $('#drwT').textContent = which === 'w' ? t('prWords') : t('prTricks');
  };
  // the side menu stays folded into one button so the room is free; it folds back after a pick or a tap elsewhere
  const sideOpen = (on) => { $('#side').classList.toggle('open', on); $('#sideT').setAttribute('aria-expanded', on ? 'true' : 'false'); $('#sideT span').textContent = on ? '✕' : '☰'; };
  $('#sideT').onclick = (e) => { e.stopPropagation(); sideOpen(!$('#side').classList.contains('open')); };
  $('#sideL').addEventListener('click', () => sideOpen(false));
  $('#room').addEventListener('pointerdown', (e) => { if (!e.target.closest('#side')) sideOpen(false); });
  $('#oW').onclick = () => drawer('w'); $('#oT').onclick = () => drawer('t');
  $('#drwX').onclick = () => $('#drw').classList.add('hidden');
  $('#drw').onclick = (e) => { if (e.target.id === 'drw') $('#drw').classList.add('hidden'); };
  let st = await Parrot.load(), spot = 'perch', facing = 1, alive = true, busy = false;
  if (!v.isConnected) return;
  const room = $('#room'), bird = $('#bird');

  // ---------- the room ----------
  const SPOTS = { perch: [78, 214], swing: [196, 168], bowl: [290, 352], water: [236, 356], ladder: [322, 246], floor: [150, 392], sill: [86, 112] };
  const drawRoom = () => {
    const night = Parrot.asleep(), hr = Parrot.cairo().getUTCHours(), dark = night || hr >= 18 || hr < 6; // the sky gets dark before he goes to sleep
    const dirty = Parrot.now(st).clean < 40, wc = Parrot.wallColors(st) || ['#fff4e6', '#f9dcc0'];
    $('#rbg').innerHTML = `<defs><linearGradient id="kr-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#2b3150' : wc[0]}"/><stop offset="1" stop-color="${night ? '#1c2036' : wc[1]}"/></linearGradient>
        <linearGradient id="kr-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark ? '#0b1030' : '#7ec8ff'}"/><stop offset="1" stop-color="${dark ? '#27305a' : '#c9ecff'}"/></linearGradient>
        <linearGradient id="kr-wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a86a3d"/><stop offset="1" stop-color="#8a5329"/></linearGradient></defs>
      <rect width="360" height="420" fill="url(#kr-wall)"/>
      ${Parrot.roomSvg(st)}
      <rect y="372" width="360" height="48" fill="${night ? '#3a2c26' : '#c99a6b'}"/><path d="M0 372 H360" stroke="${night ? '#2a1f1a' : '#a87b50'}" stroke-width="3"/>
      <g><rect x="22" y="22" width="128" height="92" rx="8" fill="url(#kr-sky)" stroke="#fff" stroke-width="6"/><path d="M86 22 V114 M22 68 H150" stroke="#fff" stroke-width="4"/>
        ${dark ? '<circle cx="118" cy="46" r="11" fill="#fff6cc"/><circle cx="112" cy="42" r="10" fill="#0e1436"/><circle cx="44" cy="40" r="1.5" fill="#fff"/><circle cx="64" cy="54" r="1.2" fill="#fff"/><circle cx="132" cy="88" r="1.3" fill="#fff"/>' : '<circle cx="118" cy="46" r="12" fill="#ffd23f"/><ellipse cx="54" cy="92" rx="18" ry="7" fill="#fff" opacity=".9"/><ellipse cx="66" cy="88" rx="12" ry="7" fill="#fff" opacity=".9"/>'}
        <rect x="14" y="112" width="144" height="10" rx="4" fill="#e9d2b6"/></g>
      ${Parrot.roomFrontSvg ? Parrot.roomFrontSvg(st) : ''}
      <g><rect x="74" y="214" width="8" height="160" fill="url(#kr-wood)"/><rect x="38" y="210" width="80" height="9" rx="4.5" fill="url(#kr-wood)"/><ellipse cx="78" cy="374" rx="34" ry="6" fill="#7a4a24"/></g>
      <g class="swingg"><path d="M196 0 V150 M172 150 L196 112 L220 150" stroke="#b8925f" stroke-width="2.5" fill="none"/><path d="M164 106 a32 32 0 0 1 64 0" stroke="#e05a47" stroke-width="5" fill="none"/><rect x="166" y="166" width="60" height="7" rx="3.5" fill="url(#kr-wood)"/><path d="M168 166 V150 M224 166 V150" stroke="#b8925f" stroke-width="2.5"/>
        <g class="bell"><path d="M236 112 v14" stroke="#b8925f" stroke-width="2"/><path d="M228 140 q8 -18 16 0 z" fill="#ffd23f" stroke="#c79100" stroke-width="1.5"/><circle cx="236" cy="142" r="2.4" fill="#c79100"/></g></g>
      <g><path d="M308 200 V372 M336 200 V372" stroke="url(#kr-wood)" stroke-width="6"/>${[220, 248, 276, 304, 332, 360].map((y) => `<path d="M308 ${y} H336" stroke="#8a5329" stroke-width="5" stroke-linecap="round"/>`).join('')}</g>
      <g><ellipse cx="236" cy="372" rx="26" ry="7" fill="#4d9dff"/><path d="M210 362 h52 l-6 12 h-40 z" fill="#4d9dff"/><ellipse cx="236" cy="363" rx="24" ry="4" fill="#bfe3ff"/></g>
      <g><path d="M262 360 h56 l-7 14 h-42 z" fill="#ff9f0a"/><ellipse cx="290" cy="360" rx="28" ry="5" fill="#ffc46b"/>${Parrot.now(st).hunger > 30 ? '<circle cx="280" cy="357" r="3" fill="#a0642c"/><circle cx="290" cy="355" r="3" fill="#c88a4a"/><circle cx="299" cy="357" r="3" fill="#a0642c"/><circle cx="286" cy="358" r="2.5" fill="#e1b07a"/>' : ''}</g>
      ${dirty ? '<g fill="#8b8f95" opacity=".7"><ellipse cx="120" cy="392" rx="4" ry="2.5"/><ellipse cx="190" cy="400" rx="3" ry="2"/><ellipse cx="60" cy="398" rx="3.5" ry="2"/><ellipse cx="160" cy="384" rx="2.5" ry="1.8"/></g><text x="104" y="385" font-size="10" opacity=".6">〰</text>' : ''}
      ${night ? '<rect width="360" height="420" fill="#0b0f25" opacity=".35"/>' : ''}`;
  };
  // place the bird with its feet on a spot
  const W = 112, Hh = 131;
  const px = (s) => { const r = room.getBoundingClientRect(), k = r.width / 360, [x, y] = SPOTS[s]; return { x: x * k - (W * k) / 2, y: y * (r.height / 420) - Hh * k * 0.86, k }; };
  const place = (s) => { const p = px(s); bird.style.width = W * p.k + 'px'; bird.style.height = Hh * p.k + 'px'; bird.style.transform = `translate(${p.x}px, ${p.y}px)`; bird.dataset.spot = s; bird.querySelector('.parrot').style.transform = `scaleX(${facing})`; room.classList.toggle('swinging', s === 'swing'); requestAnimationFrame(fitBubbles); };
  const goTo = (s, fly) => new Promise((res) => {
    if (s === spot) return res();
    const a = px(spot), b = px(s);
    facing = b.x >= a.x ? 1 : -1; bird.querySelector('.parrot').style.transform = `scaleX(${facing})`;
    room.classList.remove('swinging');
    const far = Math.hypot(b.x - a.x, b.y - a.y), flying = fly || Parrot.has('fly', st) || far > 120;
    bird.classList.add(flying ? 'flying' : 'walking');
    const mid = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - (flying ? 60 : 8) };
    const an = bird.animate([{ transform: `translate(${a.x}px, ${a.y}px)` }, { transform: `translate(${mid.x}px, ${mid.y}px)` }, { transform: `translate(${b.x}px, ${b.y}px)` }], { duration: Math.max(700, far * (flying ? 3.2 : 9)), easing: 'ease-in-out' });
    const follow = () => { if (an.playState !== 'running') return; fitBubbles(); requestAnimationFrame(follow); }; follow(); // his bubble stays in the room on the way too
    an.onfinish = () => { spot = s; place(s); bird.classList.remove('flying', 'walking'); res(); };
  });
  // keep the thought and speech bubbles inside the room
  const fitBubbles = () => {
    const rr = room.getBoundingClientRect(), b = bird.getBoundingClientRect(), x = b.left + b.width / 2;
    [['#wish', 1, 4], ['#bub', 0.92, 0]].forEach(([q, up, gap]) => { // where each one hangs over him: see .pr-wish and .pr-bubble
      const el = $(q); if (!el || el.classList.contains('hidden')) return;
      const w = el.offsetWidth / 2, over = rr.left + 6 - (x - w), out = rr.right - 6 - (x + w), high = rr.top + 6 - (b.bottom - b.height * up - gap - el.offsetHeight);
      el.style.translate = `${over > 0 ? over : out < 0 ? out : 0}px ${Math.max(0, high)}px`;
    });
  };
  const bubble = (txt, ms = 2200) => { const b = $('#bub'); if (!b) return; b.textContent = txt; b.classList.remove('hidden'); fitBubbles(); clearTimeout(b._t); b._t = setTimeout(() => b.classList.add('hidden'), ms); };
  const fx = (emoji, n = 5) => { const f = $('#rfx'); if (!f) return; const r = bird.getBoundingClientRect(), rr = room.getBoundingClientRect(); for (let i = 0; i < n; i++) { const s = document.createElement('span'); s.textContent = emoji; s.style.left = r.left - rr.left + r.width * (0.2 + Math.random() * 0.6) + 'px'; s.style.top = r.top - rr.top + r.height * 0.3 + 'px'; s.style.animationDelay = i * 0.08 + 's'; f.appendChild(s); setTimeout(() => s.remove(), 1700); } };
  const pose = (cls, ms = 1200) => { bird.classList.add(cls); setTimeout(() => bird.classList.remove(cls), ms); };
  const talk = async (w) => { bird.classList.add('talking'); bubble(w.text, 2600); await Parrot.say(w); bird.classList.remove('talking'); };
  // its real voice from the videos; a named clip shows what it says
  const talkReal = async (f) => {
    const list = Parrot.realList(); if (!list.length) return false;
    f = f || list[Math.floor(Math.random() * list.length)];
    const nm = Parrot.real.names[f]; bird.classList.add('talking'); bubble(nm || '🎶', 2200);
    await Parrot.playReal(f); bird.classList.remove('talking'); return true;
  };

  // ---------- panels ----------
  const panels = () => {
    const n = Parrot.now(st), m = Parrot.mood(st), L = Parrot.level(st), xp = st.xp || 0, from = Parrot.nextAt(L - 1), to = Parrot.nextAt(L);
    $('#prn').textContent = st.name; $('#prm').textContent = t('pr_' + m);
    $('#prl').innerHTML = `<b>⭐ ${t('petLevel')} ${L}</b><div class="xp"><i style="width:${Math.min(100, ((xp - from) / (to - from)) * 100)}%"></i></div><small>${xp - from}/${to - from} XP</small>`;
    $('#pst').innerHTML = `<div class="pr-mini">${[[n.hunger, '#ff9f0a', '🌰', t('petHunger')], [n.joy, '#ff375f', '💗', t('petJoy')], [n.clean, '#30b0c7', '✨', t('prCleanBar')]].map(([val, c, e, l]) => `<div class="pr-mb" title="${l}" aria-label="${l} ${Math.round(val)}%"><span>${e}</span><div><i style="width:${Math.round(val)}%;background:${c}"></i></div></div>`).join('')}</div>` + (st.last ? `<div class="pr-last">${st.last.by === U.uid ? t('you') : h(U.partnerName())} · ${tDid(st.last.type, st.last.by)}${st.last.word ? ` «${h(st.last.word)}»` : ''} · ${U.ago(st.last.at)}</div>` : '');
    $('#wslots').textContent = `${st.words.length}/${Parrot.slots(st)}`;
    $('#coins').textContent = `🪙 ${st.coins}`; $('#streak').textContent = `🔥 ${nTxt((st.streak && st.streak.n) || 0, 'day')}`;
    const md = Parrot.myDay(st); $('#gift').classList.toggle('dot', !md.gift);
    const w = st.wish, wl = $('#wish');
    if (w && !w.done && Date.now() < w.until && m !== 'sleep') { wl.innerHTML = `💭 ${Parrot.wishText(w)} <b>${plus(w.reward, '🪙')}</b>`; if (!wishHidden()) showWish(); } else wl.classList.add('hidden');
    $('#wl').innerHTML = st.words.length ? st.words.map((w, i) => `<div class="cell plain pr-word"><button class="pr-say" data-s="${i}" ${w.prog >= 100 ? '' : 'disabled'}>${w.prog >= 100 ? '🦜' : '🥚'}</button><div class="grow"><div>${h(w.text)} ${w.path ? '🎙️' : ''}</div><div class="pr-prog"><i style="width:${w.prog}%"></i></div><div class="muted" style="font-size:12px">${w.prog >= 100 ? t('prLearned') : `${Math.round(w.prog)}% · ${t('prBy')} ${w.by === U.uid ? t('you') : h(U.partnerName())}`}</div></div>${w.prog < 100 ? `<button class="btn small" data-t="${i}">${t('prTeach')}</button>` : ''}<button class="muted" data-x="${i}">${I('x', 16)}</button></div>`).join('') : `<div class="cell plain muted">${t('prNoWords')}</div>`;
    $$('[data-s]', v).forEach((b) => (b.onclick = () => talk(st.words[+b.dataset.s])));
    $$('[data-t]', v).forEach((b) => (b.onclick = () => teach(+b.dataset.t)));
    $$('[data-x]', v).forEach((b) => (b.onclick = async () => { if (!(await U.askDel())) return; const id = (st.words[+b.dataset.x] || {}).id; let w = null; const s = await Parrot.edit((x) => { w = x.words.find((y) => y.id === id); if (!w) return false; x.words = x.words.filter((y) => y !== w); }); if (!s && Parrot.why === 'off') return U.toast(t('offline')); if (s && w.path) U.sb.storage.from('media').remove([w.path]); st = Parrot.st; if (alive) panels(); }));
    $('#tr').innerHTML = Parrot.UNLOCKS.map(([l, k]) => { const on = L >= l; return `<button class="pr-trick ${on ? 'on' : ''}" data-k="${k}" ${on ? '' : 'disabled'}><span>${{ dance: '💃', mimic: '🎙️', callName: '📣', whistle: '🎵', fly: '🕊️', sing: '🎶' }[k]}</span>${t('trick_' + k)}<small>${on ? t('prTryIt') : `🔒 ${t('petLevel')} ${l}`}</small></button>`; }).join('');
    $$('.pr-trick.on', v).forEach((b) => (b.onclick = () => trick(b.dataset.k)));
    room.classList.toggle('night', Parrot.asleep());
    [...bird.classList].filter((c) => c.startsWith('m-')).forEach((c) => bird.classList.remove(c)); bird.classList.add('m-' + m);
  };
  const levelUp = () => { fx('⭐', 10); Parrot.whistle(); const L = Parrot.level(st), u = Parrot.UNLOCKS.find((x) => x[0] === L); U.toast(`⭐ ${t('petLevel')} ${L}!${u ? ' · ' + t('trick_' + u[1]) + ' 🔓' : ''}`, 3500); };
  const coinPop = (n) => { if (!n) return; const c = document.createElement('div'); c.className = 'pr-coinpop'; c.textContent = plus(n, ' 🪙'); room.appendChild(c); setTimeout(() => c.remove(), 1500); U.beep(1046, 80); setTimeout(() => U.beep(1318, 120), 90); };
  // the wish bubble: shows for a few seconds now and then; tap it to do what Koko wants
  let wishT = 0, wishSnooze = 0;
  const wishHidden = () => Date.now() < wishSnooze;
  const showWish = () => { const wl = $('#wish'); if (!wl || !st.wish || st.wish.done || Date.now() > st.wish.until || Parrot.asleep()) return; wl.classList.remove('hidden'); requestAnimationFrame(fitBubbles); clearTimeout(wishT); wishT = setTimeout(() => wl.classList.add('hidden'), 9000); };
  $('#wish').onclick = (e) => {
    e.stopPropagation(); const w = st.wish; $('#wish').classList.add('hidden'); wishSnooze = Date.now() + 20 * 60000; if (!w) return;
    if (w.type === 'game') play(w.game);
    else if (w.type === 'treat' || w.type === 'feed') $('#aF').click();
    else if (w.type === 'play') $('#aP').click();
    else if (w.type === 'clean') $('#aC').click();
    else if (w.type === 'pet') U.toast(t('wishPetHow'));
    else if (w.type === 'talk') U.toast(t('wishTalkHow'));
  };
  // a second tap while he is busy is ignored, but things that must not get lost (a score, a gift, a postcard) wait for their turn
  const did = async (type, d, then, extra) => {
    const x = Object.assign({}, extra);
    for (let i = 0; busy && x.must && i < 80; i++) await new Promise((r) => setTimeout(r, 120));
    if (busy) return; busy = true;
    try {
      x.x2 = !!(window.ParrotMore && ParrotMore.together());
      const w0 = st.wish, r = await Parrot.act(type, d, x); st = r.s; if (!alive) return r;
      panels(); drawRoom();
      if (w0 && !w0.done && st.wish && st.wish.done && r.earned) { fx('🌟', 8); U.toast(t('prWishDone'), 2500); }
      coinPop(r.earned); if (then) await then(); if (r.up && alive) levelUp();
      return r;
    } finally { busy = false; }
  };
  // on a trip: there is no one in the room to feed or play with
  const away = (quiet) => { const on = !!(st.trip && Date.now() < st.trip.until); if (on && !quiet) U.toast(t('pmAlreadyAway')); return on; };

  // ---------- care ----------
  const eat = async (item) => {
    if (Parrot.now(st).hunger > 92 && !item) { Parrot.squawk(); return bubble(t('prFull')); }
    await goTo('bowl'); pose('eating', 2000); fx(item ? Parrot.item(item).e : '🌰', 4);
    if (item) { const it = Parrot.item(item); await did('treat', { hunger: it.hunger, joy: it.joy, xp: 8, coins: 1 }, () => new Promise((r) => setTimeout(r, 1500)), { wish: 'treat', item, mutate: (x) => (x.inv[item] = Math.max(0, (x.inv[item] || 0) - 1)) }); bubble('😋 ' + it.e); }
    else await did('feed', { hunger: 35, joy: 4, xp: 5, coins: 2 }, () => new Promise((r) => setTimeout(r, 1500)));
    Parrot.squawk(); goTo('perch');
  };
  $('#aF').onclick = () => {
    if (away()) return;
    const treats = Parrot.SHOP.filter((x) => x.kind === 'treat');
    U.sheet(`<h3>${t('prFeed')}</h3><div class="pr-food"><button data-f="">🌰<b>${t('prSeeds')}</b><small>${t('prFree')}</small></button>${treats.map((x) => `<button data-f="${x.id}" ${(st.inv[x.id] || 0) ? '' : 'class="none"'}>${x.e}<b>${t('it_' + x.id)}</b><small>× ${st.inv[x.id] || 0}</small></button>`).join('')}</div><button class="btn ghost" id="toShop" style="margin-top:10px">🛍️ ${t('prBuyMore')}</button>`, (s, close) => {
      $$('[data-f]', s).forEach((b) => (b.onclick = () => { const f = b.dataset.f; if (f && !(st.inv[f] > 0)) return U.toast(t('prNoneLeft')); close(); eat(f || null); }));
      $('#toShop', s).onclick = () => { close(); shop(); };
    });
  };
  $('#aP').onclick = async () => {
    if (away()) return; if (Parrot.asleep()) return U.toast(t('prSleeping'));
    await goTo('swing'); room.classList.add('ring'); setTimeout(() => room.classList.remove('ring'), 1600); fx('💗', 5); Parrot.squawk();
    await did('play', { joy: 18, hunger: -3, xp: 8, coins: 3 });
    if (Parrot.lastTired) bubble(t('prTired').replace('{m}', nTxt(Math.max(1, Math.ceil(Parrot.lastTired / 60000)), 'min')), 3200);
  };
  $('#aC').onclick = async () => {
    if (Parrot.now(st).clean > 95) return U.toast(t('prAlreadyClean'));
    const s = document.createElement('div'); s.className = 'pr-sponge'; s.textContent = '🧽'; room.appendChild(s); setTimeout(() => s.remove(), 1600);
    fx('✨', 8); await did('clean', { clean: 100, joy: 4, xp: 6, coins: 3 });
  };
  // talk to it: hold to record; from level 3 it repeats you back
  const talkBtn = $('#aT'); let rec = null, chunks = [], stream = null, held = false, opening = false;
  talkBtn.oncontextmenu = (e) => e.preventDefault();
  talkBtn.onpointerdown = async (e) => {
    e.preventDefault(); if (away()) return; if (Parrot.asleep()) return U.toast(t('prSleeping'));
    held = true; if (rec || opening) return; opening = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // the finger is already up (a quick tap, or the phone was asking for permission): don't leave the microphone on
      if (!held || !alive) { stream.getTracks().forEach((tr) => tr.stop()); if (alive) U.toast(t('wishTalkHow'), 3000); return; }
      const mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
      rec = new MediaRecorder(stream, { mimeType: mime }); chunks = [];
      rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        bird.classList.remove('listening');
        if (!chunks.length || !alive) return;
        await did('talk', { joy: 6, xp: 3, coins: 1 });
        if (Parrot.has('mimic', st)) {
          const url = URL.createObjectURL(new Blob(chunks, { type: mime }));
          const a = new Audio(url); a.preservesPitch = false; a.webkitPreservesPitch = false; a.playbackRate = 1.35;
          bird.classList.add('talking'); bubble('🎶'); await new Promise((r) => { a.onended = a.onerror = r; setTimeout(() => a.play().catch(r), 400); }); bird.classList.remove('talking');
        } else { Parrot.squawk(); bubble('?!'); pose('tilt'); }
      };
      rec.start(); bird.classList.add('listening'); talkBtn.classList.add('rec');
    } catch (err) { U.toast(U.micErr(err), 3500); } finally { opening = false; }
  };
  const stopTalk = () => { held = false; if (!rec) return; const r = rec; rec = null; talkBtn.classList.remove('rec'); r.stop(); };
  talkBtn.onpointerup = talkBtn.onpointerleave = talkBtn.onpointercancel = stopTalk;

  // ---------- teaching words ----------
  $('#aW').onclick = () => {
    if (st.words.length >= Parrot.slots(st)) return U.toast(t('prSlotsFull'), 3000);
    let blob = null, mime = '';
    U.sheet(`<h3>${t('prNewWord')}</h3><div class="muted" style="margin-bottom:10px">${t('prNewHelp')}</div><input id="ww" placeholder="${t('prWordPh')}" maxlength="40">
      <button class="btn ghost" id="wrec" style="margin-top:10px">${I('mic', 20)} ${t('prRecordIt')}</button><div class="muted center" id="wst" style="margin-top:6px"></div>
      <button class="btn" id="wsv" style="margin-top:10px">${t('save')}</button>`, (s, close) => {
      let r = null, ch = [], strm = null, gone = false, ended = null;
      close.on(() => { gone = true; if (r) r.stop(); });
      $('#wrec', s).onclick = async () => {
        if (r) { r.stop(); return; }
        try {
          strm = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (gone) return strm.getTracks().forEach((tr) => tr.stop());
          mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
          r = new MediaRecorder(strm, { mimeType: mime }); ch = [];
          r.ondataavailable = (ev) => ev.data.size && ch.push(ev.data);
          r.onstop = () => { strm.getTracks().forEach((tr) => tr.stop()); r = null; blob = ch.length ? new Blob(ch, { type: mime }) : null; $('#wrec', s).classList.remove('rec'); $('#wst', s).textContent = blob ? t('prRecorded') : ''; if (ended) ended(); };
          r.start(); $('#wrec', s).classList.add('rec'); $('#wst', s).textContent = t('prRecording'); const mine = r; setTimeout(() => r === mine && r && r.stop(), 4000);
        } catch (e) { U.toast(U.micErr(e), 3500); }
      };
      $('#wsv', s).onclick = async () => {
        const text = $('#ww', s).value.trim(); if (!text) return $('#ww', s).focus();
        $('#wsv', s).disabled = true;
        if (r) await new Promise((x) => { ended = x; r.stop(); }); // still recording: finish it first
        let path = null;
        try {
          if (blob) path = await U.upload(blob, 'parrot', mime.includes('mp4') ? 'm4a' : 'webm');
          const id = Date.now(), ok = await Parrot.edit((x) => { x.words.push({ id, text, path, by: U.uid, prog: 0, taughtAt: 0 }); }, 'newword', { word: text, xp: 2 }); if (!ok) throw 0;
          st = ok;
        } catch (e) { $('#wsv', s).disabled = false; return U.toast(t('saveFailed'), 3500); }
        close(); if (alive) panels();
      };
    });
  };
  const teach = async (i) => {
    if (busy || away()) return;
    if (!Parrot.canLearn(st)) { Parrot.squawk(); return U.toast(Parrot.asleep() ? t('prSleeping') : t('prCantLearn'), 3500); }
    const w = st.words[i]; if (!w) return;
    const wait = 30 * 60000 - (Date.now() - (w.taughtAt || 0));
    if (wait > 0) return U.toast(t('prTeachLater').replace('{m}', nTxt(Math.ceil(wait / 60000), 'min')), 3000);
    busy = true;
    await goTo('perch'); bird.classList.add('listening');
    if (w.path) { const url = await U.mediaUrl(w.path); await new Promise((r) => { const a = new Audio(url); a.onended = a.onerror = r; a.play().catch(r); }); }
    else await U.speak(w.text, { max: 3500 });
    bird.classList.remove('listening'); pose('tilt', 900);
    const n = Parrot.now(st), gain = Math.round(18 + (n.joy / 100) * 10 + Parrot.level(st) * 2);
    const will = Math.min(100, (w.prog || 0) + gain) >= 100;
    busy = false;
    await did(will ? 'learned' : 'teach', { joy: 5, xp: will ? 25 : 10, word: w.text, coins: will ? 20 : 5 }, null, { mutate: (x) => { const y = x.words.find((q) => q.id === w.id); if (y) { y.prog = Math.min(100, (y.prog || 0) + gain); y.taughtAt = Date.now(); } } });
    const ww = st.words.find((x) => x.id === w.id) || w;
    if (ww.prog >= 100) { fx('🎉', 10); setTimeout(() => talk(ww), 500); U.toast(`🦜 ${t('prJustLearned')} «${ww.text}»`, 3500); }
    else { Parrot.squawk(); bubble(`${Math.round(ww.prog)}%`); }
  };

  // ---------- tricks ----------
  const trick = async (k) => {
    if (away()) return; if (Parrot.asleep()) return U.toast(t('prSleeping'));
    if (k === 'dance') { did('dance', { joy: 6, xp: 3 }); await goTo('perch'); bird.classList.add('dance'); room.classList.add('party'); const beat = setInterval(() => (alive ? U.beep(220 + Math.random() * 220, 90) : clearInterval(beat)), 300); setTimeout(() => { bird.classList.remove('dance'); room.classList.remove('party'); clearInterval(beat); }, 4000); fx('🎵', 6); }
    if (k === 'mimic') U.toast(t('prMimicHint'), 3000);
    if (k === 'callName') { const nm = U.partnerName(); await talk({ text: `${nm}! ${nm}!` }); }
    if (k === 'whistle') { pose('talking', 1000); Parrot.whistle(); fx('🎵', 4); }
    if (k === 'fly') { for (const s of ['sill', 'ladder', 'swing', 'perch']) if (alive) await goTo(s, true); }
    if (k === 'sing') { const ws = st.words.filter((w) => w.prog >= 100); bird.classList.add('dance'); Parrot.whistle(); for (const w of ws.slice(0, 3)) if (alive) await talk(w); bird.classList.remove('dance'); if (!ws.length) bubble('🎶 la la la'); }
  };

  // ---------- games ----------
  $('#aG').onclick = () => {
    const G = [['flappy', '🪶'], ['catch', '🌰'], ['simon', '🎵'], ['rhythm', '💃'], ['match', '🃏']];
    U.sheet(`<h3>${t('prGames')}</h3><div class="pr-games">${G.map(([k, e]) => { const b = st.best[k] || {}; return `<button data-g="${k}"><span>${e}</span><b>${t('game_' + k)}</b><small>${t('pgBest')}: ${b[U.uid] || 0} · ${h(U.partnerName())}: ${b[U.partner ? U.partner.id : 'x'] || 0}</small></button>`; }).join('')}</div>`, (s, close) => {
      $$('[data-g]', s).forEach((b) => (b.onclick = () => { close(); play(b.dataset.g); }));
    });
  };
  const play = (game) => {
    ParrotGames.sprite = null;
    const run = window.ParrotMore && ['rhythm', 'match'].includes(game) ? (g, cb) => ParrotMore.startGame(g, cb) : (g, cb) => ParrotGames.start(g, cb);
    run(game, async (score, coins, best) => {
      await did('game', { joy: 12, xp: 6 + Math.min(20, score), coins, hunger: -4 }, null, { must: true, wish: 'game', game, mutate: (x) => { x.best[game] = x.best[game] || {}; if (score > (x.best[game][U.uid] || 0)) x.best[game][U.uid] = score; } });
      if (best && alive) fx('🏆', 6);
    });
  };
  // ---------- shop ----------
  const shop = (tab = 'treat') => {
    const tabs = [['treat', '🍇'], ['wear', '🎩'], ['room', '🪴']];
    const list = () => Parrot.SHOP.filter((x) => (tab === 'room' ? x.kind === 'room' || x.kind === 'wall' : x.kind === tab));
    const state = (x) => x.kind === 'treat' ? `× ${st.inv[x.id] || 0}` : x.kind === 'wear' ? (st.owned.includes(x.id) ? (st.wear[x.slot] === x.id ? t('shopWearing') : t('shopWear')) : '') : x.kind === 'wall' ? (st.owned.includes(x.id) ? (st.wall === x.id ? t('shopUsing') : t('shopUse')) : '') : st.room.includes(x.id) ? t('shopPlaced') : '';
    let buying = false;
    const render = (sh) => {
      $('.shop-tabs', sh).innerHTML = tabs.map(([k, e]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${e} ${t('shop_' + k)}</button>`).join('');
      $('.shop-coins', sh).textContent = `🪙 ${st.coins}`;
      $('.shop-grid', sh).innerHTML = list().map((x) => { const own = x.kind !== 'treat' && (st.owned.includes(x.id) || st.room.includes(x.id)); return `<button data-i="${x.id}" class="${own ? 'own' : ''}${x.adv && !own ? ' advlock' : ''}"><span>${x.e}</span><b>${t('it_' + x.id)}</b><small>${own ? state(x) : x.adv ? '🗺️ ' + t('advOnly') : `🪙 ${x.price}${x.kind === 'treat' ? ' · ' + state(x) : ''}`}</small></button>`; }).join('');
      $$('[data-tab]', sh).forEach((b) => (b.onclick = () => { tab = b.dataset.tab; render(sh); }));
      $$('[data-i]', sh).forEach((b) => (b.onclick = async () => {
        const x = Parrot.item(b.dataset.i), own = st.owned.includes(x.id) || st.room.includes(x.id);
        if (x.adv && !own) { U.toast(t('advOnlyHint')); return; }
        if (own && x.kind === 'room') return;
        if (buying) return; buying = true;
        try {
          let poor = false, paid = false;
          const S = await Parrot.edit((s) => {
            const has = s.owned.includes(x.id) || s.room.includes(x.id); poor = paid = false;
            if (x.kind === 'treat' || !has) {
              if (s.coins < x.price) { poor = true; return false; }
              s.coins -= x.price; paid = true;
              if (x.kind === 'treat') s.inv[x.id] = (s.inv[x.id] || 0) + 1;
              else if (x.kind === 'room') s.room.push(x.id);
              else { s.owned.push(x.id); if (x.kind === 'wear') s.wear[x.slot] = x.id; if (x.kind === 'wall') s.wall = x.id; }
            } else if (x.kind === 'wear') s.wear[x.slot] = own && s.wear[x.slot] === x.id ? null : x.id; // yours already: put it on or take it off
            else if (x.kind === 'wall') s.wall = own && s.wall === x.id ? null : x.id;
          }, 'shop', { word: x.e });
          st = Parrot.st;
          if (poor) { U.toast(t('shopPoor')); U.haptic('heavy'); } else if (!S) return U.toast(t('offline'));
          if (paid) { U.beep(880, 80); setTimeout(() => U.beep(1175, 120), 90); U.haptic('light'); }
          render(sh); if (alive) { refreshBird(); drawRoom(); panels(); }
        } finally { buying = false; }
      }));
    };
    U.sheet(`<div class="shop-head"><h3>${t('prShop')}</h3><span class="shop-coins"></span></div><div class="shop-tabs seg"></div><div class="shop-grid"></div><div class="muted center" style="font-size:13px;margin-top:8px">${t('shopHint')}</div>`, (sh) => render(sh));
  };
  $('#aS').onclick = () => shop();
  // the real parrot's sounds: listen, name what it says, hide what isn't it
  const realSheet = () => {
    const row = (f, i) => { const hid = Parrot.real.hide.includes(f); return `<div class="pr-rv ${hid ? 'off' : ''}" data-f="${f}"><button class="pr-say" data-play="${f}">▶</button><input class="grow" data-name="${f}" value="${h(Parrot.real.names[f] || '')}" placeholder="${t('prRealName')} ${i + 1}"><button class="pr-rvx" data-hide="${f}">${hid ? '↺' : '✕'}</button></div>`; };
    U.sheet(`<h3>🎧 ${t('prReal')}</h3><div class="pr-rph"><img src="koko/photo.jpg" alt=""><p class="muted">${t('prRealHint')}</p></div><div class="pr-rvs">${Parrot.REAL.map(row).join('')}</div>`, (sh) => {
      sh.querySelectorAll('[data-play]').forEach((b) => (b.onclick = () => { const f = b.dataset.play; b.textContent = '🔊'; talkReal(f).then(() => (b.textContent = '▶')); }));
      sh.querySelectorAll('[data-name]').forEach((inp) => (inp.onchange = () => { const v = inp.value.trim().slice(0, 40); if (v) Parrot.real.names[inp.dataset.name] = v; else delete Parrot.real.names[inp.dataset.name]; Parrot.saveReal().then((ok) => ok && U.toast('✓')); }));
      sh.querySelectorAll('[data-hide]').forEach((b) => (b.onclick = () => { const f = b.dataset.hide, H = Parrot.real.hide, i = H.indexOf(f); if (i >= 0) H.splice(i, 1); else H.push(f); Parrot.saveReal(); const r = b.closest('.pr-rv'); r.classList.toggle('off', i < 0); b.textContent = i < 0 ? '↺' : '✕'; }));
    });
  };
  $('#real').onclick = realSheet; $('#rph').onclick = realSheet;
  Parrot.loadReal();
  const refreshBird = () => { const svg = bird.querySelector('.parrot'); const tr = svg.style.transform; svg.outerHTML = Parrot.svg('', st.wear); bird.querySelector('.parrot').style.transform = tr; };
  // ---------- daily gift, tasks and streak ----------
  $('#gift').onclick = () => {
    const md = Parrot.myDay(st);
    U.sheet(`<h3>🎁 ${t('prDaily')}</h3>
      <div class="pr-giftbox ${md.gift ? 'opened' : ''}" id="gb">${md.gift ? '✅' : '🎁'}</div><div class="center muted" id="gbt">${md.gift ? t('giftDone') : t('giftTap')}</div>
      <div class="card" style="margin-top:12px"><b>${t('tasksToday')}</b>${Parrot.TASKS.map(([k, n]) => `<div class="pr-task ${md.paid.includes(k) ? 'done' : ''}"><span>${md.paid.includes(k) ? '✅' : '⬜'}</span><span class="grow">${t('task_' + k)}</span><span class="muted">${Math.min(md[k], n)}/${n} · ${plus(20, '🪙')}</span></div>`).join('')}</div>
      <div class="center" style="margin-top:10px">🔥 ${t('streakIs')} <b>${nTxt(st.streak.n, 'day')}</b></div>`, (s) => {
      let opening = false;
      $('#gb', s).onclick = async () => {
        if (opening || Parrot.myDay(st).gift) return; opening = true; // one box, one gift, however fast you tap
        const bonus = 10 + Math.floor(Math.random() * 41) + Math.min(50, st.streak.n * 5), treat = Math.random() < 0.4 ? ['grape', 'sunflower', 'mango'][Math.floor(Math.random() * 3)] : null;
        $('#gb', s).classList.add('opening'); U.haptic('beat');
        setTimeout(async () => {
          const r = await did('gift', { coins: bonus, joy: 3 }, null, { must: true, mutate: (x) => { if (Parrot.myDay(x).gift) return false; Parrot.myDay(x).gift = true; if (treat) x.inv[treat] = (x.inv[treat] || 0) + 1; } });
          if (!r || r.off || r.lost) { opening = false; $('#gb', s).classList.remove('opening'); return; }
          $('#gb', s).textContent = '🪙'; $('#gb', s).classList.add('opened'); $('#gbt', s).innerHTML = `<b>${plus(bonus, ' 🪙')}</b>${treat ? ' + ' + Parrot.item(treat).e : ''}`;
        }, 900);
      };
    });
  };

  // ---------- life: it wanders around and chats by itself ----------
  // built-in words that grow with its level
  const vocab = () => { const L = Parrot.level(st), me = (U.me && U.me.name) || '', pa = U.partnerName(), ar = LANG === 'ar', loves = U.me && U.me.gender === 'f' ? 'بتحب' : 'بيحب';
    return [].concat(L >= 2 ? (ar ? ['هاي!', 'أهلاً!'] : ['Hi!', 'Hello!']) : [], L >= 3 ? [me + '!', pa + '!'] : [], L >= 4 ? (ar ? ['بحبكم!', 'حلو!'] : ['Love you!', 'Nice!']) : [], L >= 5 ? (ar ? [`${st.name} شاطر!`, 'عايز سوداني!'] : [`Good ${st.name}!`, 'Want a nut!']) : [], L >= 7 ? (ar ? [`${me} ${loves} ${pa}!`] : [`${me} loves ${pa}!`]) : []); };
  bird.onclick = async (e) => {
    if (away(true)) return; if (Parrot.asleep()) { bubble('Zzz'); return; }
    const r = bird.getBoundingClientRect(), onHead = e.clientY < r.top + r.height * 0.42;
    if (onHead) { // head scratch: eyes close, feathers fluff
      bird.classList.add('scratch'); setTimeout(() => bird.classList.remove('scratch'), 1400); fx('💕', 3); U.haptic('light');
      if (Date.now() - (bird._pet || 0) > 12000) { bird._pet = Date.now(); did('pet', { joy: 4, xp: 2, coins: 1 }, null, { wish: 'pet' }); }
      return;
    }
    // belly tickle or a word
    const learned = st.words.filter((w) => w.prog >= 100), words = vocab();
    pose('tickle', 700);
    if (Parrot.realList().length && Math.random() < 0.4) talkReal();
    else if (learned.length && Math.random() < 0.55) talk(learned[Math.floor(Math.random() * learned.length)]);
    else if (words.length && Math.random() < 0.6) talk({ text: words[Math.floor(Math.random() * words.length)] });
    else { Parrot.squawk(); bubble(LANG === 'ar' ? 'هههه 🤭' : 'hehe 🤭', 1200); }
  };
  // its head follows your finger around the room
  let trackT = 0;
  room.addEventListener('pointermove', (e) => {
    const head = bird.querySelector('.head'); if (!head || bird.classList.contains('talking') || Parrot.asleep()) return;
    const r = bird.getBoundingClientRect(), cx = r.left + r.width * 0.6, cy = r.top + r.height * 0.28;
    let a = Math.atan2(e.clientY - cy, (e.clientX - cx) * facing) * 57.3; a = Math.max(-28, Math.min(28, a));
    bird.classList.add('tracking'); head.style.transform = `rotate(${a}deg)`; clearTimeout(trackT);
    trackT = setTimeout(() => { bird.classList.remove('tracking'); head.style.transform = ''; }, 1200);
  });
  const life = async () => {
    if (!alive) return;
    if (document.hidden || (window.Calls && Calls.cur)) { setTimeout(life, 5000); return; } // quiet during a call
    if (st.trip && Date.now() < st.trip.until) { setTimeout(life, 8000); return; }
    if (window.ParrotToys && ParrotToys.playing) { setTimeout(life, 4000); return; }
    if (window.ParrotToys && !busy && !Parrot.asleep() && !bird.classList.contains('talking') && Math.random() < 0.3 && (await ParrotToys.auto())) { setTimeout(life, 9000 + Math.random() * 7000); return; }
    if (window.ParrotMore && !busy && !Parrot.asleep() && Math.random() < 0.14 && (await ParrotMore.lifeTick())) { setTimeout(life, 9000 + Math.random() * 6000); return; }
    const m = Parrot.mood(st);
    if (!busy && !bird.classList.contains('talking')) {
      if (m === 'sleep') { if (spot !== 'perch') await goTo('perch'); }
      else {
        const n = Parrot.now(st), r = Math.random();
        const next = n.hunger < 40 ? 'bowl' : r < 0.25 ? 'swing' : r < 0.4 ? 'ladder' : r < 0.5 ? 'water' : r < 0.6 ? 'sill' : r < 0.7 ? 'floor' : 'perch';
        if (Math.random() < 0.6) await goTo(next);
        const learned = st.words.filter((w) => w.prog >= 100);
        const words = vocab();
        if (m !== 'sad' && Parrot.realList().length && Math.random() < 0.3) talkReal();
        else if (spot === 'floor' && Math.random() < 0.6) pose('eating', 1800);
        else if (m === 'happy' && learned.length && Math.random() < 0.3) talk(learned[Math.floor(Math.random() * learned.length)]);
        else if (m === 'happy' && words.length && Math.random() < 0.2) talk({ text: words[Math.floor(Math.random() * words.length)] });
        else if (st.wish && !st.wish.done && !wishHidden() && Math.random() < 0.3) { Parrot.squawk(); pose('bob', 900); showWish(); const wl = $('#wish'); if (wl) { wl.classList.remove('nudge'); void wl.offsetWidth; wl.classList.add('nudge'); } }
        else { const p = ['preen', 'tilt', 'stretch', 'bob', 'footscratch', 'fluff', 'oneleg'][Math.floor(Math.random() * 7)]; pose(p, p === 'oneleg' ? 4000 : 1600); }
      }
    }
    setTimeout(life, 6000 + Math.random() * 6000);
  };

  // ---------- live from the other phone ----------
  const onSet = (p) => {
    if (p.new && p.new.key === 'kokoReal') { try { Parrot.real = Object.assign({ hide: [], names: {} }, JSON.parse(p.new.value)); } catch (e) {} return; }
    if (!p.new || p.new.key !== 'parrot') return;
    try {
      const s = Parrot.ensure(JSON.parse(p.new.value)); s.words = s.words || []; if ((s.rev || 0) < (st.rev || 0)) return; // an older copy arriving late
      const fresh = s.last && (!st.last || s.last.at !== st.last.at) && s.last.by !== U.uid;
      Parrot.st = s; st = s; panels(); drawRoom(); if (window.ParrotMore) ParrotMore.sync(); if (window.ParrotAdv && ParrotAdv.ctx) { ParrotAdv.ctx.st = s; ParrotAdv.syncEvent(); }
      if (fresh && s.last.type === 'shop') refreshBird();
      if (fresh && s.last.type !== 'chat' && s.last.type !== 'gift') { U.toast(`${U.partnerName()} · ${tDid(s.last.type, s.last.by)}${s.last.word ? ` ${s.last.type === 'shop' ? s.last.word : `«${s.last.word}»`}` : ''}`, 3000); if (s.last.type === 'learned') { fx('🎉', 8); const w = s.words.find((x) => x.text === s.last.word); if (w) setTimeout(() => talk(w), 600); } else pose('bob'); }
    } catch (e) {}
  };
  // from level 4 it calls the other one's name when they come online
  const onPres = () => { if (U.online && Parrot.has('callName', st) && !Parrot.asleep()) { const nm = U.partnerName(); talk({ text: `${nm}!` }); } };
  U.on('db:settings', onSet); U.on('presence', onPres);
  const onResize = () => place(spot); addEventListener('resize', onResize);
  const iv = setInterval(() => { panels(); drawRoom(); }, 60000);
  U.onLeave(() => { alive = false; Parrot.ctx = null; try { Parrot._ra && Parrot._ra.pause(); window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {} $$('.pg-shell, .adv-layer').forEach((x) => x.remove()); if (window.ParrotMore) ParrotMore.leave(); if (window.ParrotToys) ParrotToys.leave(); if (window.ParrotAdv) ParrotAdv.leave(); clearInterval(iv); removeEventListener('resize', onResize); U.off('db:settings', onSet); U.off('presence', onPres); stopTalk(); });
  Parrot.ctx = { talk, bubble, pose, fx, goTo, did, panels, drawRoom, refreshBird, place, bird, room, v, spots: SPOTS, away, face: (d) => { facing = d; const p = bird.querySelector('.parrot'); if (p) p.style.transform = `scaleX(${d})`; }, get st() { return st; }, set st(x) { st = x; }, spot: () => spot, alive: () => alive };
  if (window.ParrotToys) ParrotToys.mount(Parrot.ctx);
  drawRoom(); panels(); requestAnimationFrame(() => { if (!alive) return; place(spot); setTimeout(life, 2500); if (window.ParrotMore) ParrotMore.onScreen(Parrot.ctx); if (window.ParrotAdv) ParrotAdv.onScreen(Parrot.ctx); });
};
