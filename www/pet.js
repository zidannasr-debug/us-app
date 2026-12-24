// Our cat: a pet you both look after. Hunger and joy fall with time, it sleeps at night and gets sad if you two don't talk.
const Pet = (window.Pet = {
  HUNGER_H: 16, JOY_H: 24, // hours from full to empty
  st: null,
  def() { return { name: LANG === 'ar' ? 'مشمش' : 'Mishmish', hunger: 80, joy: 80, at: Date.now(), love: 0, last: null }; },
  async load() {
    const { data } = await U.sb.from('settings').select('value').eq('key', 'pet').maybeSingle();
    try { this.st = data && data.value ? JSON.parse(data.value) : null; } catch (e) { this.st = null; }
    if (!this.st) this.st = this.def();
    return this.st;
  },
  now(s = this.st) { // current values after time passed
    const hrs = (Date.now() - s.at) / 3600000;
    return { hunger: Math.max(0, s.hunger - (100 / this.HUNGER_H) * hrs), joy: Math.max(0, s.joy - (100 / this.JOY_H) * hrs) };
  },
  level(s = this.st) { return Math.floor(Math.sqrt((s.love || 0) / 4)) + 1; },
  mood(s = this.st) {
    const n = this.now(s), hr = new Date().getHours();
    if ((hr >= 23 || hr < 7) && n.hunger > 25) return 'sleep';
    if (n.hunger < 30) return 'hungry';
    if (n.joy < 30) return 'sad';
    return 'happy';
  },
  async act(type, d) {
    await this.load();
    const n = this.now(), s = this.st;
    s.hunger = Math.min(100, n.hunger + (d.hunger || 0)); s.joy = Math.min(100, n.joy + (d.joy || 0)); s.at = Date.now();
    s.love = (s.love || 0) + (d.love || 1); s.last = { by: U.uid, type, at: Date.now() };
    await U.setSetting('pet', JSON.stringify(s));
    return s;
  },
  // a talk today keeps it happy: every message adds a little joy (at most once an hour)
  async chatted() {
    const k = 'us_pet_chat'; let last = 0; try { last = +localStorage.getItem(k) || 0; } catch (e) {}
    if (Date.now() - last < 3600000) return;
    try { localStorage.setItem(k, String(Date.now())); } catch (e) {}
    await this.act('chat', { joy: 10, love: 1 });
  },

  // ---------- the cat drawing (original, no outside art) ----------
  svg(mood, cls = '') {
    const eyes = {
      happy: `<path d="M78 92 q8 -9 16 0" class="eye-arc"/><path d="M126 92 q8 -9 16 0" class="eye-arc"/>`,
      hungry: `<g class="eyes"><ellipse cx="86" cy="92" rx="8" ry="10" fill="#2b1d14"/><ellipse cx="134" cy="92" rx="8" ry="10" fill="#2b1d14"/><circle cx="89" cy="88" r="3" fill="#fff"/><circle cx="137" cy="88" r="3" fill="#fff"/><circle cx="84" cy="95" r="1.6" fill="#fff"/><circle cx="132" cy="95" r="1.6" fill="#fff"/></g>`,
      sad: `<g class="eyes"><ellipse cx="86" cy="94" rx="7" ry="8" fill="#2b1d14"/><ellipse cx="134" cy="94" rx="7" ry="8" fill="#2b1d14"/><circle cx="88" cy="91" r="2.2" fill="#fff"/><circle cx="136" cy="91" r="2.2" fill="#fff"/></g><path d="M74 80 l18 6 M146 80 l-18 6" stroke="#7a4a2a" stroke-width="3" stroke-linecap="round"/><path class="tear" d="M80 104 q-3 6 0 9 q3 -3 0 -9z" fill="#7fc8ff"/>`,
      sleep: `<path d="M78 94 q8 6 16 0" class="eye-arc"/><path d="M126 94 q8 6 16 0" class="eye-arc"/>`,
    }[mood];
    const mouth = { happy: '<path d="M102 112 q8 9 16 0" class="mouth"/><path d="M104 114 q6 10 12 0 z" fill="#ff8fa3"/>', hungry: '<ellipse cx="110" cy="116" rx="6" ry="7" fill="#7a2b2b"/>', sad: '<path d="M100 118 q10 -8 20 0" class="mouth"/>', sleep: '<path d="M104 113 q6 4 12 0" class="mouth"/>' }[mood];
    return `<svg viewBox="0 0 220 230" class="cat ${cls} m-${mood}">
      <ellipse cx="110" cy="214" rx="70" ry="10" fill="rgba(0,0,0,.18)"/>
      <path class="tail" d="M160 180 C205 175 210 120 185 105 C178 101 172 108 178 114 C192 130 186 160 158 165" fill="#f4a25b" stroke="#d9823b" stroke-width="3"/>
      <g class="bodyg"><ellipse cx="110" cy="172" rx="58" ry="44" fill="#f4a25b"/><ellipse cx="110" cy="182" rx="34" ry="28" fill="#ffe3c4"/>
        <ellipse cx="84" cy="208" rx="16" ry="9" fill="#ffe3c4" stroke="#e9b98d" stroke-width="2"/><ellipse cx="136" cy="208" rx="16" ry="9" fill="#ffe3c4" stroke="#e9b98d" stroke-width="2"/></g>
      <g class="headg">
        <path class="ear l" d="M58 76 L62 22 L102 52 Z" fill="#f4a25b" stroke="#d9823b" stroke-width="3" stroke-linejoin="round"/><path d="M66 64 L68 36 L90 54 Z" fill="#ffb3c1"/>
        <path class="ear r" d="M162 76 L158 22 L118 52 Z" fill="#f4a25b" stroke="#d9823b" stroke-width="3" stroke-linejoin="round"/><path d="M154 64 L152 36 L130 54 Z" fill="#ffb3c1"/>
        <ellipse cx="110" cy="96" rx="62" ry="52" fill="#f4a25b" stroke="#d9823b" stroke-width="3"/>
        <path d="M96 50 q14 -8 28 0 M100 60 q10 -6 20 0" stroke="#d9823b" stroke-width="4" stroke-linecap="round" fill="none"/>
        <ellipse cx="110" cy="114" rx="30" ry="20" fill="#ffe3c4"/>
        ${eyes}
        <ellipse cx="74" cy="110" rx="10" ry="6" fill="#ff8fa3" opacity=".55"/><ellipse cx="146" cy="110" rx="10" ry="6" fill="#ff8fa3" opacity=".55"/>
        <path d="M104 104 h12 l-6 7 z" fill="#ff6f91"/>${mouth}
        <path d="M60 106 l-26 -4 M60 113 l-26 4 M160 106 l26 -4 M160 113 l26 4" stroke="#7a4a2a" stroke-width="2" stroke-linecap="round" opacity=".6"/>
      </g>
      <path d="M80 140 q30 14 60 0" stroke="#ff5a7a" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="110" cy="150" r="7" fill="#ffd23f" stroke="#c79100" stroke-width="2"/>
      ${mood === 'sleep' ? '<g class="zzz"><text x="168" y="54">z</text><text x="182" y="38">z</text><text x="196" y="22">Z</text></g>' : ''}
    </svg>`;
  },
  bar(v, color, label) { return `<div class="pet-bar"><span>${label}</span><div><i style="width:${Math.round(v)}%;background:${color}"></i></div></div>`; },
  async card(el) {
    if (!el) return;
    await this.load(); const n = this.now(), m = this.mood();
    el.innerHTML = `<div class="pet-mini">${this.svg(m, 'mini')}<div class="grow"><b>${h(this.st.name)}</b><div class="muted">${t('pet_' + m)}</div>${this.bar(n.hunger, '#ff9f0a', '🐟')}${this.bar(n.joy, '#ff375f', '💗')}</div>${I('chevron', 18, 'chev')}</div>`;
    el.onclick = () => U.go('pet');
  },
});

U.screens.pet = async (v) => {
  v.innerHTML = `${U.title(t('ourPet'), 'more')}<div class="pet-wrap"><div class="pet-stage" id="ps"></div></div><div id="pi"></div>
    <div class="pet-acts"><button class="pet-btn" id="pf"><span>🐟</span>${t('petFeed')}</button><button class="pet-btn" id="pp"><span>🧶</span>${t('petPlay')}</button><button class="pet-btn" id="pn"><span>✏️</span>${t('petName')}</button></div>
    <div class="foot center" id="pl"></div><div class="muted center" style="margin-top:6px;font-size:13px">${t('petHint')}</div>`;
  let st = await Pet.load(), stroke = 0, lastStroke = 0, busy = false;
  const draw = (anim) => {
    const n = Pet.now(st), m = Pet.mood(st), ps = $('#ps'); if (!ps) return;
    ps.innerHTML = Pet.svg(m, anim || '') + '<div class="pet-fx" id="pfx"></div>';
    $('#pi').innerHTML = `<div class="center"><span class="pet-name">${h(st.name)}</span> <span class="pet-lvl">⭐ ${t('petLevel')} ${Pet.level(st)}</span></div><div class="muted center" style="margin:2px 0 10px">${t('pet_' + m)}</div>
      <div class="card">${Pet.bar(n.hunger, '#ff9f0a', '🐟 ' + t('petHunger'))}${Pet.bar(n.joy, '#ff375f', '💗 ' + t('petJoy'))}</div>`;
    const l = st.last;
    $('#pl').textContent = l ? `${l.by === U.uid ? t('you') : U.partnerName()} · ${t('petDid_' + l.type)} · ${U.ago(l.at)}` : '';
    bindStroke();
  };
  const fx = (emoji, n = 6) => { const f = $('#pfx'); if (!f) return; for (let i = 0; i < n; i++) { const s = document.createElement('span'); s.textContent = emoji; s.style.left = 30 + Math.random() * 40 + '%'; s.style.animationDelay = i * 0.09 + 's'; f.appendChild(s); setTimeout(() => s.remove(), 1600); } };
  const purr = () => { U.haptic('light'); try { const ac = U._ac || (U._ac = new (window.AudioContext || window.webkitAudioContext)()); const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = 38; lfo.frequency.value = 24; lg.gain.value = 0.05; lfo.connect(lg); lg.connect(g.gain); g.gain.value = 0.04; o.connect(g); g.connect(ac.destination); const t0 = ac.currentTime; o.start(t0); lfo.start(t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7); o.stop(t0 + 0.7); lfo.stop(t0 + 0.7); } catch (e) {} };
  const meow = () => { try { const ac = U._ac || (U._ac = new (window.AudioContext || window.webkitAudioContext)()); const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(520, t0); o.frequency.linearRampToValueAtTime(820, t0 + 0.15); o.frequency.linearRampToValueAtTime(460, t0 + 0.45); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.09, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5); o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.5); } catch (e) {} };
  // stroking the cat: move a finger over it
  const bindStroke = () => {
    const c = $('#ps .cat'); if (!c) return;
    let lx = null, ly = null;
    c.onpointerdown = (e) => { lx = e.clientX; ly = e.clientY; c.setPointerCapture(e.pointerId); };
    c.onpointermove = async (e) => {
      if (lx == null) return;
      stroke += Math.hypot(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY;
      if (stroke > 140) { stroke = 0; purr(); fx('💗', 2); c.classList.add('purr'); clearTimeout(c._pt); c._pt = setTimeout(() => c.classList.remove('purr'), 600);
        if (Date.now() - lastStroke > 10000 && Pet.mood(st) !== 'sleep') { lastStroke = Date.now(); st = await Pet.act('pet', { joy: 8 }); draw(); } }
    };
    c.onpointerup = c.onpointercancel = () => { lx = null; };
    c.onclick = () => { if (Pet.mood(st) === 'sleep') { U.toast(t('petSleeping')); return; } meow(); c.classList.remove('hop'); void c.getBoundingClientRect(); c.classList.add('hop'); };
  };
  $('#pf').onclick = async () => {
    if (busy) return; const n = Pet.now(st);
    if (n.hunger > 92) { meow(); return U.toast(t('petFull')); }
    busy = true; const f = $('#pfx'); if (f) { const fish = document.createElement('span'); fish.className = 'fly-fish'; fish.textContent = '🐟'; f.appendChild(fish); setTimeout(() => fish.remove(), 900); }
    setTimeout(async () => { st = await Pet.act('feed', { hunger: 35, joy: 5 }); draw('eat'); fx('✨', 5); U.haptic('light'); meow(); busy = false; }, 700);
  };
  $('#pp').onclick = async () => {
    if (busy) return; if (Pet.mood(st) === 'sleep') return U.toast(t('petSleeping'));
    busy = true; const f = $('#pfx'); if (f) { const b = document.createElement('span'); b.className = 'yarn'; b.textContent = '🧶'; f.appendChild(b); setTimeout(() => b.remove(), 1500); }
    $('#ps .cat') && $('#ps .cat').classList.add('play');
    setTimeout(async () => { st = await Pet.act('play', { joy: 18, hunger: -4 }); draw('hop'); fx('💗', 6); meow(); busy = false; }, 1200);
  };
  $('#pn').onclick = () => U.sheet(`<h3>${t('petName')}</h3><input id="pnm" value="${h(st.name)}" maxlength="20"><button class="btn" id="pns" style="margin-top:12px">${t('save')}</button>`, (s, close) => {
    $('#pns', s).onclick = async () => { const nm = $('#pnm', s).value.trim(); if (!nm) return; st = await Pet.load(); st.name = nm; await U.setSetting('pet', JSON.stringify(st)); close(); draw(); };
  });
  // live: the other one fed or played with it
  const onSet = async (p) => {
    if (!p.new || p.new.key !== 'pet') return;
    try { const s = JSON.parse(p.new.value); Pet.st = s; const fresh = !st.last || !s.last || s.last.at !== st.last.at; st = s; if (fresh && s.last && s.last.by !== U.uid && s.last.type !== 'chat') { U.toast(`${U.partnerName()} · ${t('petDid_' + s.last.type)} ${({ feed: '🐟', play: '🧶', pet: '💗' })[s.last.type] || ''}`); draw(s.last.type === 'feed' ? 'eat' : 'hop'); } else draw(); } catch (e) {}
  };
  U.on('db:settings', onSet);
  const iv = setInterval(() => draw(), 60000);
  U.onLeave(() => { U.off('db:settings', onSet); clearInterval(iv); });
  draw();
};
