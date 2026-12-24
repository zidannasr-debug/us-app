// Koko, part 3: messenger, feelings, together bonus, trips with postcards, games, photo album,
// weekly contest between you two, growing up, hidden feathers to collect, and dreams at night
const ParrotMore = (window.ParrotMore = {
  ctx: null, hereAt: 0, hereIv: null,
  CARDS: {
    eg: [['pyramids', '🏜️', 'الأهرامات', 'Pyramids'], ['nile', '⛵', 'النيل', 'The Nile'], ['koshary', '🍲', 'كشري', 'Koshary'], ['fanous', '🏮', 'فانوس رمضان', 'Ramadan lantern'], ['khan', '🕌', 'خان الخليلي', 'Khan el-Khalili'], ['aswan', '🌴', 'أسوان', 'Aswan'], ['alex', '🌊', 'إسكندرية', 'Alexandria'], ['sphinx', '🦁', 'أبو الهول', 'The Sphinx']],
    dz: [['maqam', '🗼', 'مقام الشهيد', 'Martyrs Memorial'], ['casbah', '🏘️', 'القصبة', 'The Casbah'], ['sahara', '🐪', 'الصحراء', 'The Sahara'], ['couscous', '🥘', 'الكسكسي', 'Couscous'], ['constantine', '🌉', 'جسور قسنطينة', 'Constantine bridges'], ['timgad', '🏛️', 'تيمقاد', 'Timgad'], ['oran', '🎶', 'وهران', 'Oran'], ['tassili', '⛰️', 'الطاسيلي', 'Tassili']],
  },
  ar() { return LANG === 'ar'; },
  card(id) { for (const k of ['eg', 'dz']) { const c = this.CARDS[k].find((x) => x[0] === id); if (c) return { k, id: c[0], e: c[1], name: this.ar() ? c[2] : c[3] }; } return null; },
  myCountry() { const tz = (U.me && U.me.tz) || ''; return /Algiers/.test(tz) ? 'dz' : 'eg'; },

  // ---------- app-wide: Koko the messenger ----------
  init() {
    U.on('koko:msg', (p) => this.receive(p));
    U.on('koko:got', () => { U.toast(t('pmDelivered'), 2600); });
    U.on('koko:found', (p) => { if (p && p.by !== U.uid && this.ctx) { const f = this.fea(p.f); U.toast(`🪶 ${U.partnerName()} ${t('pmFeaTook')} ${f ? f.name : ''}`, 2600); } });
    U.on('koko:here', (p) => { if (p && p.uid !== U.uid) { const was = this.together(); this.hereAt = Date.now(); if (!was && this.ctx) this.onTogether(); this.badge(); } });
    U.on('db:messages', (p) => this.feel(p));
    U.on('resume', () => this.checkPending());
    setTimeout(() => this.checkPending(), 4000);
  },
  async checkPending() {
    if (!U.uid) return;
    const { data } = await U.sb.from('settings').select('*').eq('key', 'kokoMsg:' + U.uid).maybeSingle();
    if (!data) return;
    let list = []; try { list = JSON.parse(data.value || '[]'); } catch (e) {}
    await U.sb.from('settings').delete().eq('key', 'kokoMsg:' + U.uid);
    for (const m of list) await this.receive(m, true);
  },
  async receive(m, fromStore) {
    if (!m || m.from === U.uid) return;
    const seen = (this._seen = this._seen || {}); if (seen[m.id]) return; seen[m.id] = 1;
    if (!fromStore) U.sb.from('settings').delete().eq('key', 'kokoMsg:' + U.uid).then(() => {}, () => {});
    if (window.__introP) await window.__introP;
    await new Promise((res) => this.showDelivery(m, res));
  },
  showDelivery(m, done) {
    const el = document.createElement('div'); el.className = 'pm-deliver';
    el.innerHTML = `<div class="pm-sky"></div><div class="pm-fly">${Parrot.svg('', Parrot.st && Parrot.st.wear)}<span class="pm-env">💌</span></div>
      <div class="pm-card hidden"><div class="muted">${h(t('pmFrom'))} ${h(U.partnerName())}</div><div class="pm-text">${h(m.text || '🎤')}</div><button class="btn" id="pmOk">${t('pmThanks')}</button></div>`;
    document.body.appendChild(el); U.haptic('beat');
    setTimeout(() => {
      el.querySelector('.pm-card').classList.remove('hidden'); el.querySelector('.pm-fly').classList.add('talking');
      Parrot.squawk();
      const w = m.path ? { path: m.path, text: m.text } : m.text ? { text: m.text } : null;
      if (w) Parrot.say(w).then(() => el.querySelector('.pm-fly') && el.querySelector('.pm-fly').classList.remove('talking'));
    }, 1500);
    el.querySelector('#pmOk').onclick = () => { U.send('koko:got', { id: m.id }); el.classList.add('out'); setTimeout(() => { el.remove(); done(); }, 400); };
  },
  composeMessage() {
    let voice = null;
    U.sheet(`<h3>📨 ${t('pmSend')}</h3><div class="muted" style="margin-bottom:10px">${t('pmHelp')}</div><div class="col"><textarea id="pmT" rows="3" maxlength="140" placeholder="${t('pmPh')}"></textarea>
      <button class="btn ghost" id="pmR">${I('mic', 20)} ${t('recVoice')}</button><button class="btn" id="pmS">${t('pmGo')}</button></div>`, (s, close) => {
      if (window.Notes) Notes.recorder(s.querySelector('#pmR'), (b, ext) => (voice = { b, ext }));
      s.querySelector('#pmS').onclick = async () => {
        const text = s.querySelector('#pmT').value.trim(); if (!text && !voice) return;
        s.querySelector('#pmS').disabled = true;
        let path = null; try { if (voice) path = await U.upload(voice.b, 'koko-msg', voice.ext); } catch (e) { U.toast(t('error')); s.querySelector('#pmS').disabled = false; return; }
        const m = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), from: U.uid, text, path, at: Date.now() };
        const key = 'kokoMsg:' + (U.partner ? U.partner.id : 'x');
        const { data } = await U.sb.from('settings').select('*').eq('key', key).maybeSingle();
        let list = []; try { list = data ? JSON.parse(data.value || '[]') : []; } catch (e) {}
        list.push(m); await U.setSetting(key, JSON.stringify(list.slice(-10)));
        U.send('koko:msg', m); close();
        const c = this.ctx; if (c) { c.fx('💌', 6); await c.goTo('sill', true); c.bird.classList.add('pm-away'); setTimeout(() => { c.bird.classList.remove('pm-away'); c.place && c.place('perch'); }, 2200); c.did('msg', { joy: 6, xp: 4, coins: 2 }); }
        U.toast(t('pmSent'), 2600);
      };
    });
  },

  // ---------- on the parrot screen ----------
  async onScreen(ctx) {
    this.ctx = ctx;
    const v = ctx.v;
    const row = document.createElement('div'); row.className = 'pet-acts pm-row';
    row.innerHTML = `<button class="pet-btn" id="pmMsg"><span>📨</span>${t('pmSendS')}</button><button class="pet-btn" id="pmTrip"><span>✈️</span>${t('pmTrip')}</button><button class="pet-btn" id="pmCam"><span>📸</span>${t('pmPhoto')}</button><button class="pet-btn" id="pmAlb"><span>🗂️</span>${t('pmAlbum')}</button>`;
    const anchor = v.querySelector('#aG') && v.querySelector('#aG').closest('.pet-acts');
    if (anchor) anchor.after(row); else v.appendChild(row);
    { const b = document.createElement('span'); b.className = 'pm-tog hidden'; b.id = 'pmTog'; b.textContent = t('pmTogether'); ctx.room.appendChild(b); }
    row.querySelector('#pmMsg').onclick = () => this.composeMessage();
    const chips = v.querySelector('.pr-chips');
    if (chips) { const wk = document.createElement('button'); wk.className = 'chip go'; wk.id = 'pmWk'; wk.onclick = () => this.weekSheet(); chips.prepend(wk); }
    const nm = v.querySelector('#prn'); if (nm) { const sg = document.createElement('div'); sg.className = 'pm-stage'; sg.id = 'pmStg'; nm.after(sg); }
    row.querySelector('#pmTrip').onclick = () => this.tripSheet();
    row.querySelector('#pmCam').onclick = () => this.snap();
    row.querySelector('#pmAlb').onclick = () => this.album();
    // tell the other phone we are here, every 15 s
    U.send('koko:here', { uid: U.uid }); this.hereIv = setInterval(() => U.send('koko:here', { uid: U.uid }), 15000);
    this.badgeIv = setInterval(() => this.badge(), 5000); this.badge();
    this.sync();
    await this.backFromTrip();
    this.moodOnOpen();
    this.stageCheck(); this.weekCheck(); setTimeout(() => this.spawnMaybe(), 2500);
    ctx.bird.addEventListener('click', () => this.dream());
  },
  leave() { this.ctx = null; clearInterval(this.hereIv); clearInterval(this.badgeIv); clearInterval(this.tripIv); },
  together() { return Date.now() - this.hereAt < 35000; },
  badge() { const b = document.getElementById('pmTog'); if (b) b.classList.toggle('hidden', !this.together()); },
  onTogether() { const c = this.ctx; if (!c) return; c.fx('🫶', 6); c.bubble(`🫶 ${U.partnerName()} ${t('pmHere')}`, 2600); c.pose('dance', 1800); },

  // ---------- feelings ----------
  async moodOnOpen() {
    const { data } = await U.sb.from('messages').select('kind,created_at').in('kind', ['upset', 'makeup']).order('created_at', { ascending: false }).limit(1);
    const m = data && data[0]; if (!m || !this.ctx) return;
    const age = Date.now() - new Date(m.created_at);
    if (m.kind === 'upset' && age < 12 * 3600e3) setTimeout(() => this.react('upset'), 1800);
    else if (m.kind === 'makeup' && age < 6 * 3600e3) setTimeout(() => this.react('makeup'), 1800);
  },
  feel(p) { if (!p || p.eventType !== 'INSERT' || !p.new) return; const k = p.new.kind; if (['upset', 'makeup', 'miss'].includes(k) && this.ctx) this.react(k); },
  react(k) {
    const c = this.ctx; if (!c || Parrot.asleep()) return;
    if (k === 'upset') { c.pose('tilt', 2600); c.bubble(t('pmSad'), 3200); c.fx('💧', 3); }
    if (k === 'makeup') { c.pose('dance', 3000); c.bubble(t('pmHappy'), 3000); c.fx('🥳', 8); Parrot.whistle(); }
    if (k === 'miss') { c.pose('bob', 1500); c.bubble(t('pmMiss'), 2600); c.fx('❤️', 5); }
  },

  // something to do on its own now and then: drop a feather somewhere, or dance
  async lifeTick() {
    const c = this.ctx; if (!c) return false;
    if (await this.spawnMaybe()) return true;
    if (Math.random() < 0.35 && Parrot.has('dance', c.st)) { c.pose('dance', 2400); c.fx('🎵', 4); return true; }
    return false;
  },

  // ---------- on the parrot screen ----------
  async onScreen(ctx) {
    this.ctx = ctx;
    const v = ctx.v;
    const row = document.createElement('div'); row.className = 'pet-acts pm-row';
    row.innerHTML = `<button class="pet-btn" id="pmMsg"><span>📨</span>${t('pmSendS')}</button><button class="pet-btn" id="pmTrip"><span>✈️</span>${t('pmTrip')}</button><button class="pet-btn" id="pmCam"><span>📸</span>${t('pmPhoto')}</button><button class="pet-btn" id="pmAlb"><span>🗂️</span>${t('pmAlbum')}</button>`;
    const anchor = v.querySelector('#aG') && v.querySelector('#aG').closest('.pet-acts');
    if (anchor) anchor.after(row); else v.appendChild(row);
    { const b = document.createElement('span'); b.className = 'pm-tog hidden'; b.id = 'pmTog'; b.textContent = t('pmTogether'); ctx.room.appendChild(b); }
    row.querySelector('#pmMsg').onclick = () => this.composeMessage();
    const chips = v.querySelector('.pr-chips');
    if (chips) { const wk = document.createElement('button'); wk.className = 'chip go'; wk.id = 'pmWk'; wk.onclick = () => this.weekSheet(); chips.prepend(wk); }
    const nm = v.querySelector('#prn'); if (nm) { const sg = document.createElement('div'); sg.className = 'pm-stage'; sg.id = 'pmStg'; nm.after(sg); }
    row.querySelector('#pmTrip').onclick = () => this.tripSheet();
    row.querySelector('#pmCam').onclick = () => this.snap();
    row.querySelector('#pmAlb').onclick = () => this.album();
    // tell the other phone we are here, every 15 s
    U.send('koko:here', { uid: U.uid }); this.hereIv = setInterval(() => U.send('koko:here', { uid: U.uid }), 15000);
    this.badgeIv = setInterval(() => this.badge(), 5000); this.badge();
    this.sync();
    await this.backFromTrip();
    this.moodOnOpen();
    this.stageCheck(); this.weekCheck(); setTimeout(() => this.spawnMaybe(), 2500);
    ctx.bird.addEventListener('click', () => this.dream());
  },
  leave() { this.ctx = null; clearInterval(this.hereIv); clearInterval(this.badgeIv); clearInterval(this.tripIv); },
  together() { return Date.now() - this.hereAt < 35000; },
  badge() { const b = document.getElementById('pmTog'); if (b) b.classList.toggle('hidden', !this.together()); },
  onTogether() { const c = this.ctx; if (!c) return; c.fx('🫶', 6); c.bubble(`🫶 ${U.partnerName()} ${t('pmHere')}`, 2600); c.pose('dance', 1800); },

  // ---------- feelings ----------
  async moodOnOpen() {
    const { data } = await U.sb.from('messages').select('kind,created_at').in('kind', ['upset', 'makeup']).order('created_at', { ascending: false }).limit(1);
    const m = data && data[0]; if (!m || !this.ctx) return;
    const age = Date.now() - new Date(m.created_at);
    if (m.kind === 'upset' && age < 12 * 3600e3) setTimeout(() => this.react('upset'), 1800);
    else if (m.kind === 'makeup' && age < 6 * 3600e3) setTimeout(() => this.react('makeup'), 1800);
  },
  feel(p) { if (!p || p.eventType !== 'INSERT' || !p.new) return; const k = p.new.kind; if (['upset', 'makeup', 'miss'].includes(k) && this.ctx) this.react(k); },
  react(k) {
    const c = this.ctx; if (!c || Parrot.asleep()) return;
    if (k === 'upset') { c.pose('tilt', 2600); c.bubble(t('pmSad'), 3200); c.fx('💧', 3); }
    if (k === 'makeup') { c.pose('dance', 3000); c.bubble(t('pmHappy'), 3000); c.fx('🥳', 8); Parrot.whistle(); }
    if (k === 'miss') { c.pose('bob', 1500); c.bubble(t('pmMiss'), 2600); c.fx('❤️', 5); }
  },

  // ---------- memories ----------
  async loadMems() { if (this.mems) return this.mems; const { data } = await U.sb.from('memories').select('title,note,day').order('day'); this.mems = data || []; return this.mems; },
  todayMems() { const md = new Date().toISOString().slice(5, 10); return (this.mems || []).filter((m) => String(m.day).slice(5, 10) === md && String(m.day).slice(0, 4) !== String(new Date().getFullYear())); },
  recallToday() { if (this.recalledToday || !this.ctx) return; const tm = this.todayMems(); if (!tm.length) return; this.recalledToday = true; this.showMem(tm[0], true); },
  async lifeTick() {
    const c = this.ctx; if (!c) return false;
    await this.loadMems(); if (!this.mems.length || Math.random() > 0.5) return false;
    this.showMem(this.mems[Math.floor(Math.random() * this.mems.length)]); return true;
  },
  showMem(m, today) {
    const c = this.ctx; if (!c || !m) return;
    c.pose('bob', 1200); c.bubble(today ? t('pmOnThisDay') : t('pmRemember'), 2600);
    const yrs = new Date().getFullYear() - +String(m.day).slice(0, 4);
    const card = document.createElement('button'); card.className = 'pm-mem';
    card.innerHTML = `<span class="pm-mem-d">${today && yrs > 0 ? (this.ar() ? `من ${yrs} ${yrs > 2 && yrs < 11 ? 'سنين' : 'سنة'}` : `${yrs} yr ago`) : U.fmtDate(m.day)}</span><b>${h(m.title)}</b><span class="pm-mem-n">${h(String(m.note || '').split('\n')[0])}</span>`;
    c.room.appendChild(card);
    card.onclick = () => U.sheet(`<div class="muted">${U.fmtDate(m.day)}</div><h3>${h(m.title)}</h3><div style="white-space:pre-wrap;line-height:1.7">${h(m.note || '')}</div>`);
    setTimeout(() => { card.classList.add('out'); setTimeout(() => card.remove(), 500); }, 8000);
  },

  // ---------- trips ----------
  sync() {
    const c = this.ctx; if (!c) return; this.syncExtras(); const tr = c.st.trip, away = tr && Date.now() < tr.until;
    c.bird.classList.toggle('pm-gone', !!away);
    let ban = c.room.querySelector('.pm-trip');
    if (away) {
      if (!ban) { ban = document.createElement('div'); ban.className = 'pm-trip'; c.room.appendChild(ban); }
      const tick = () => { const left = Math.max(0, tr.until - Date.now()), mm = Math.floor(left / 60000), ss = Math.floor(left / 1000) % 60; ban.innerHTML = `<span class="pm-plane">✈️</span><b>${t(tr.to === 'dz' ? 'pmInDz' : 'pmInEg')}</b><span>${t('pmBackIn')} ${mm}:${String(ss).padStart(2, '0')}</span>`; if (!left) { clearInterval(this.tripIv); this.backFromTrip(); } };
      clearInterval(this.tripIv); tick(); this.tripIv = setInterval(tick, 1000);
    } else if (ban) { ban.remove(); clearInterval(this.tripIv); }
  },
  tripSheet() {
    const c = this.ctx; if (!c) return;
    const st = c.st, to = this.myCountry() === 'eg' ? 'dz' : 'eg', n = Parrot.now(st);
    if (st.trip && Date.now() < st.trip.until) { U.toast(t('pmAlreadyAway')); return; }
    if (Parrot.asleep()) { U.toast(t('prSleeping')); return; }
    const ok = n.hunger >= 40 && n.joy >= 40;
    const got = (st.cards || []).filter((x) => this.card(x) && this.card(x).k === to).length;
    U.sheet(`<h3>✈️ ${t(to === 'dz' ? 'pmTripDz' : 'pmTripEg')}</h3><div class="muted" style="line-height:1.6;margin-bottom:12px">${t('pmTripHelp')}</div>
      <div class="pm-trip-sum"><span>${to === 'dz' ? '🇩🇿' : '🇪🇬'}</span><div><b>${got} / 8</b><div class="muted">${t('pmCardsFrom')}</div></div></div>
      ${ok ? '' : `<div class="pm-warn">${t('pmTripNeed')}</div>`}<button class="btn" id="pmGo" ${ok ? '' : 'disabled'}>${t('pmTripGo')}</button>`, (s, close) => {
      s.querySelector('#pmGo').onclick = async () => {
        close();
        c.fx('✈️', 4); await c.goTo('sill', true);
        await c.did('trip', { hunger: -15, joy: -5, xp: 8 }, null, { mutate: (x) => { x.trip = { to, until: Date.now() + 60 * 60000, by: U.uid }; } });
        this.sync();
      };
    });
  },
  async backFromTrip() {
    const c = this.ctx; if (!c) return; const tr = c.st.trip;
    if (!tr || Date.now() < tr.until) return;
    const pool = this.CARDS[tr.to], have = c.st.cards || [];
    const fresh = pool.filter((x) => !have.includes(x[0])), pick = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
    const isNew = !have.includes(pick[0]);
    await c.did('back', { joy: 15, xp: 10, coins: isNew ? 25 : 10 }, null, { mutate: (x) => { x.trip = null; x.cards = x.cards || []; if (!x.cards.includes(pick[0])) x.cards.push(pick[0]); } });
    this.sync(); c.place && c.place('perch'); c.fx('🎁', 6); c.pose('dance', 1800);
    this.showCard(pick[0], isNew);
  },
  postcard(id, big) { const cd = this.card(id); if (!cd) return ''; return `<div class="pm-pc ${cd.k} ${big ? 'big' : ''}"><span class="pm-pc-e">${cd.e}</span><b>${h(cd.name)}</b><span class="pm-pc-f">${cd.k === 'dz' ? '🇩🇿' : '🇪🇬'}</span></div>`; },
  showCard(id, isNew) { U.sheet(`<div style="text-align:center"><div class="muted" style="margin-bottom:10px">${t('pmBrought')}</div>${this.postcard(id, true)}<div style="margin-top:12px;font-weight:700">${isNew ? t('pmNewCard') : t('pmDupCard')}</div></div>`); },

  // ---------- photo album ----------
  async snap() {
    const c = this.ctx; if (!c) return;
    try {
      const rr = c.room.getBoundingClientRect(), br = c.bird.getBoundingClientRect(), k = 360 / rr.width;
      const bx = (br.left - rr.left) * k, by = (br.top - rr.top) * k, bw = br.width * k, sc = bw / 120;
      const flip = (c.bird.querySelector('.parrot').style.transform || '').includes('-1');
      let bsvg = Parrot.svg('', c.st.wear).replace(/<g class="zz">[\s\S]*?<\/g>/, '').replace('<path class="lid"', '<path class="lid" opacity="0"');
      bsvg = bsvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
      const inner = `<g transform="translate(${bx + (flip ? bw : 0)} ${by}) scale(${flip ? -sc : sc} ${sc})">${bsvg}</g>`;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 420" width="720" height="840">${document.getElementById('rbg').innerHTML}${inner}</svg>`;
      const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode();
      const cv = document.createElement('canvas'); cv.width = 780; cv.height = 1000; const x = cv.getContext('2d');
      x.fillStyle = '#fffdf8'; x.fillRect(0, 0, 780, 1000); x.drawImage(im, 30, 30, 720, 840);
      x.fillStyle = '#3a3a3a'; x.font = '600 34px -apple-system, "SF Arabic", sans-serif'; x.textAlign = 'center';
      x.fillText(`${c.st.name} · ${new Date().toLocaleDateString(this.ar() ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, 390, 935);
      c.fx('📸', 3); document.body.classList.add('pm-flash'); setTimeout(() => document.body.classList.remove('pm-flash'), 350);
      const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.88));
      const path = await U.upload(blob, 'koko', 'jpg');
      const { data } = await U.sb.from('settings').select('*').eq('key', 'kokoAlbum').maybeSingle();
      let list = []; try { list = data ? JSON.parse(data.value || '[]') : []; } catch (e) {}
      list.unshift({ p: path, by: U.uid, at: Date.now() }); await U.setSetting('kokoAlbum', JSON.stringify(list.slice(0, 80)));
      U.toast(t('pmSaved'), 2200);
    } catch (e) { U.toast(t('error')); }
  },
  async album(tab = 'photos') {
    const c = this.ctx;
    const { data } = await U.sb.from('settings').select('*').eq('key', 'kokoAlbum').maybeSingle();
    let list = []; try { list = data ? JSON.parse(data.value || '[]') : []; } catch (e) {}
    const cards = (c ? c.st.cards : Parrot.st && Parrot.st.cards) || [];
    const all = [...this.CARDS.eg, ...this.CARDS.dz];
    U.sheet(`<h3>🗂️ ${t('pmAlbum')}</h3><div class="seg-row"><button class="seg ${tab === 'photos' ? 'on' : ''}" data-tab="photos">📸 ${t('pmPhotos')} (${list.length})</button><button class="seg ${tab === 'cards' ? 'on' : ''}" data-tab="cards">✉️ ${t('pmCards')} (${cards.length}/16)</button><button class="seg ${tab === 'fea' ? 'on' : ''}" data-tab="fea">🪶 ${this.feaCount(c ? c.st : Parrot.st)}/${this.FEA.length}</button></div>
      <div class="pm-grid">${tab === 'fea' ? this.feaGrid(c ? c.st : Parrot.st) : tab === 'photos'
        ? list.map((x, i) => `<button class="pm-ph" data-i="${i}"><img data-media="${h(x.p)}" alt=""></button>`).join('') || `<div class="muted" style="grid-column:1/-1;padding:20px;text-align:center">${t('pmNoPhotos')}</div>`
        : all.map(([id]) => cards.includes(id) ? this.postcard(id) : `<div class="pm-pc locked"><span class="pm-pc-e">?</span></div>`).join('')}</div>`, (s, close) => {
      s.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { close(); setTimeout(() => this.album(b.dataset.tab), 250); }));
      s.querySelectorAll('[data-media]').forEach(async (img) => { const u = await U.mediaUrl(img.dataset.media); if (u) img.src = u; });
      s.querySelectorAll('.pm-ph').forEach((b) => (b.onclick = async () => {
        const x = list[+b.dataset.i], u = await U.mediaUrl(x.p);
        U.sheet(`<img src="${u}" style="width:100%;border-radius:12px" alt=""><div class="muted" style="margin:8px 0">${U.fmtDate(x.at)}</div><button class="btn" id="pmMem">${t('saveMemory')}</button>${x.by === U.uid ? `<button class="btn ghost" id="pmDel" style="margin-top:8px;color:var(--bad)">${t('delete')}</button>` : ''}`, (s2, close2) => {
          s2.querySelector('#pmMem').onclick = async () => { await U.sb.from('memories').insert({ title: `${(c && c.st.name) || 'كوكو'} 📸`, day: new Date(x.at).toISOString().slice(0, 10), photo: x.p }); U.toast(t('savedMemory')); close2(); };
          const d = s2.querySelector('#pmDel'); if (d) d.onclick = async () => { if (!confirm(t('confirmDelete'))) return; list.splice(+b.dataset.i, 1); await U.setSetting('kokoAlbum', JSON.stringify(list)); U.sb.storage.from('media').remove([x.p]); close2(); };
        });
      }));
    });
  },

  // ---------- two new games ----------
  startGame(game, done) { return game === 'rhythm' ? this.rhythm(done) : this.match(done); },
  shell(title) {
    const el = document.createElement('div'); el.className = 'pg-shell pm-game';
    el.innerHTML = `<div class="pg-top"><button class="overlay-close" id="pgx">${I('x', 18)}</button><b>${title}</b><span class="pg-score" id="pgs">0</span></div><div class="pm-gbody" id="pgb"></div>`;
    document.body.appendChild(el); el.querySelector('#pgx').onclick = () => el.remove();
    return { el, body: el.querySelector('#pgb'), score: (n) => (el.querySelector('#pgs').textContent = n) };
  },
  finish(g, game, score, coins, done) {
    const best = (Parrot.st.best || {})[game] || {}, mine = best[U.uid] || 0, theirs = best[U.partner ? U.partner.id : 'x'] || 0;
    g.body.innerHTML = `<div class="pg-card"><div class="pg-big">${score}</div><div>${score > mine ? '🏆 ' + t('pgNewBest') : `${t('pgBest')}: ${mine}`}</div><div class="muted">${h(U.partnerName())}: ${theirs}</div><div class="pg-coins">+${coins} 🪙</div><button class="btn" id="pgA">${t('pgAgain')}</button><button class="btn ghost" id="pgB">${t('done')}</button></div>`;
    done(score, coins, score > mine);
    g.body.querySelector('#pgA').onclick = () => { g.el.remove(); this.startGame(game, done); };
    g.body.querySelector('#pgB').onclick = () => g.el.remove();
  },
  // dance with Koko: tap when the ring closes on the nut, on the beat
  rhythm(done) {
    const g = this.shell(t('game_rhythm'));
    g.body.innerHTML = `<div class="pm-rh"><div class="pm-rh-bird" id="rb">${Parrot.svg('', Parrot.st && Parrot.st.wear)}</div><div class="pm-rh-fb" id="fb"></div><button class="pm-rh-pad" id="pad" aria-label="tap"><span class="pm-rh-core">🌰</span></button><div class="pm-rh-cb" id="cb"></div><div class="muted pm-rh-hint" id="hn">${t('pmRhHint')}</div></div>`;
    const pad = g.body.querySelector('#pad'), fb = g.body.querySelector('#fb'), cb = g.body.querySelector('#cb'), rb = g.body.querySelector('#rb'), hn = g.body.querySelector('#hn');
    const BEAT = 560, LEAD = 1150, N = 26, start = performance.now() + 1800, notes = [];
    let tt = 0;
    for (let i = 0; i < N; i++) { tt += i > 5 && Math.random() < 0.22 ? BEAT / 2 : BEAT; notes.push({ at: start + tt, el: null, done: false, beeped: false }); }
    let score = 0, combo = 0, best = 0, raf = 0;
    const say = (txt, cls) => { fb.textContent = txt; fb.className = 'pm-rh-fb show ' + cls; clearTimeout(fb._t); fb._t = setTimeout(() => (fb.className = 'pm-rh-fb'), 420); };
    const judge = (n, kind) => {
      n.done = true; if (n.el) { n.el.classList.add(kind); setTimeout(() => n.el && n.el.remove(), 260); }
      if (kind === 'miss') { combo = 0; say(t('pmRhMiss'), 'miss'); }
      else { combo++; best = Math.max(best, combo); score += (kind === 'perfect' ? 10 : 5) + Math.min(10, Math.floor(combo / 4) * 2); say(t(kind === 'perfect' ? 'pmRhPerfect' : 'pmRhGood'), kind); rb.classList.remove('hit'); void rb.offsetWidth; rb.classList.add('hit'); U.haptic('light'); }
      cb.textContent = combo > 2 ? `×${combo}` : ''; g.score(score);
    };
    const tap = (e) => {
      e.preventDefault(); if (hn) hn.remove();
      const now = performance.now(); let n = null, dt = 1e9;
      for (const x of notes) { if (x.done) continue; const d = Math.abs(now - x.at); if (d < dt) { dt = d; n = x; } }
      pad.classList.remove('press'); void pad.offsetWidth; pad.classList.add('press');
      if (!n || dt > 240) return;
      judge(n, dt <= 100 ? 'perfect' : 'good');
    };
    pad.addEventListener('pointerdown', tap);
    const loop = () => {
      if (!g.el.isConnected) return;
      const now = performance.now();
      for (const n of notes) {
        if (n.done) continue;
        const left = n.at - now;
        if (left < LEAD && !n.el) { n.el = document.createElement('span'); n.el.className = 'pm-rh-ring'; pad.appendChild(n.el); }
        if (n.el) n.el.style.transform = `translate(-50%,-50%) scale(${1 + Math.max(0, left / LEAD) * 1.7})`;
        if (left <= 0 && !n.beeped) { n.beeped = true; U.beep(left > -40 ? 140 : 120, 70); }
        if (left < -240) judge(n, 'miss');
      }
      if (notes.every((n) => n.done)) { setTimeout(() => g.el.isConnected && this.finish(g, 'rhythm', score + best * 2, Math.round((score + best * 2) / 12), done), 500); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  },
  match(done) {
    const g = this.shell(t('game_match'));
    const faces = ['🦜', '🌰', '🍇', '🥭', '🔔', '💌'], deck = [...faces, ...faces].sort(() => Math.random() - 0.5);
    let open = [], found = 0, moves = 0, lock = false;
    g.body.innerHTML = `<div class="pm-mt">${deck.map((f, i) => `<button class="pm-mc" data-i="${i}"><span class="b">✦</span><span class="f">${f}</span></button>`).join('')}</div><div class="pm-mv muted">${t('pmMoves')}: <b id="mv">0</b></div>`;
    g.body.querySelectorAll('.pm-mc').forEach((b) => (b.onclick = () => {
      if (lock || b.classList.contains('up')) return;
      b.classList.add('up'); open.push(b);
      if (open.length < 2) return;
      moves++; g.body.querySelector('#mv').textContent = moves; lock = true;
      const [a, c] = open;
      if (deck[a.dataset.i] === deck[c.dataset.i]) { a.classList.add('done'); c.classList.add('done'); found++; open = []; lock = false; U.haptic('light'); g.score(found);
        if (found === faces.length) { const score = Math.max(10, 100 - (moves - faces.length) * 6); setTimeout(() => this.finish(g, 'match', score, Math.round(score / 5), done), 600); } }
      else setTimeout(() => { a.classList.remove('up'); c.classList.remove('up'); open = []; lock = false; }, 800);
    }));
  },

  // ---------- every action counts for this week's contest between you two ----------
  PTS: { feed: 3, treat: 3, play: 3, clean: 3, talk: 1, pet: 1, game: 4, teach: 5, learned: 10, gift: 2, msg: 4, trip: 5, back: 3, found: 4, dance: 1, chat: 1 },
  weekId(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 1) % 7)); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; },
  weekLeft() { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 1) % 7) + 7); return Math.max(1, Math.ceil((x - Date.now()) / 864e5)); },
  rollWeek(s) {
    const id = this.weekId();
    if (!s.week) s.week = { id, pts: {} };
    if (s.week.id !== id) {
      const p = s.week.pts || {}, ids = Object.keys(p).sort((a, b) => (p[b] || 0) - (p[a] || 0));
      const win = ids.length && (p[ids[0]] || 0) > (p[ids[1]] || 0) ? ids[0] : null;
      s.week = { id, pts: {}, last: { id: s.week.id, pts: p, winner: win } };
    }
    return s.week;
  },
  onAct(s, type) { const w = this.rollWeek(s); w.pts[U.uid] = (w.pts[U.uid] || 0) + (this.PTS[type] || 1); },
  weekChip() {
    const c = this.ctx, b = document.getElementById('pmWk'); if (!c || !b) return;
    const w = c.st.week && c.st.week.id === this.weekId() ? c.st.week : { pts: {} }, me = w.pts[U.uid] || 0, pa = w.pts[U.partner ? U.partner.id : 'x'] || 0;
    const crown = c.st.week && c.st.week.last && c.st.week.last.winner === U.uid ? '👑 ' : '🏆 ';
    b.textContent = `${crown}${me} : ${pa}`;
  },
  weekSheet() {
    const c = this.ctx; if (!c) return;
    const st = c.st, w = st.week && st.week.id === this.weekId() ? st.week : { pts: {} }, pid = U.partner ? U.partner.id : 'x';
    const me = w.pts[U.uid] || 0, pa = w.pts[pid] || 0, max = Math.max(1, me, pa);
    const bar = (name, n, mine) => `<div class="pm-wk-row ${mine ? 'me' : ''}"><div class="pm-wk-n"><b>${h(name)}</b><span>${n}</span></div><div class="pm-wk-bar"><i style="width:${(n / max) * 100}%"></i></div></div>`;
    const lead = me === pa ? t('pmWkTie') : me > pa ? t('pmWkYou') : `${h(U.partnerName())} ${t('pmWkThem')}`;
    const last = st.week && st.week.last;
    const lastLine = last ? `<div class="pm-wk-last">${last.winner ? `👑 ${t('pmWkLast')}: <b>${h(last.winner === U.uid ? (U.me && U.me.name) || t('you') : U.partnerName())}</b>` : t('pmWkLastTie')}</div>` : '';
    const how = [['🌰', 'feed', 3], ['🧽', 'clean', 3], ['🎮', 'game', 4], ['📨', 'msg', 4], ['🎤', 'teach', 5], ['✈️', 'trip', 5], ['🪶', 'found', 4], ['🎓', 'learned', 10]];
    U.sheet(`<h3>🏆 ${t('pmWkTitle')}</h3><div class="muted" style="margin-bottom:12px">${t('pmWkHelp')} · ${t('pmWkLeft')} ${this.weekLeft()} ${t('pmDays')}</div>
      ${bar((U.me && U.me.name) || t('you'), me, true)}${bar(U.partnerName(), pa, false)}
      <div class="pm-wk-lead">${lead}</div>${lastLine}
      <div class="pm-wk-how">${how.map(([e, k, n]) => `<span>${e} ${t('prDid_' + k)} <b>+${n}</b></span>`).join('')}</div>`);
  },
  weekCheck() {
    const c = this.ctx; if (!c) return; const last = c.st.week && c.st.week.last; if (!last || !last.winner) return;
    const k = 'us_koko_wk_seen'; let seen = ''; try { seen = localStorage.getItem(k) || ''; } catch (e) {}
    if (seen === last.id) return; try { localStorage.setItem(k, last.id); } catch (e) {}
    const mine = last.winner === U.uid, name = mine ? (U.me && U.me.name) || t('you') : U.partnerName();
    setTimeout(() => { if (!this.ctx) return; c.pose('dance', 2500); c.fx('👑', 6); c.bubble(`👑 ${name} ${t('pmWkChamp')}`, 3500); }, 1500);
  },

  // ---------- growing up ----------
  STAGES: [[1, 'baby', 'فرخ صغير', 'Chick'], [3, 'young', 'صغنن بيكبر', 'Youngster'], [6, 'adult', 'بغبغان كبير', 'Grown-up'], [10, 'wise', 'حكيم البيت', 'Wise one']],
  stageIdx(s) { const L = Parrot.level(s); let i = 0; this.STAGES.forEach((x, j) => { if (L >= x[0]) i = j; }); return i; },
  stageCheck() {
    const c = this.ctx; if (!c) return; const i = this.stageIdx(c.st), k = 'us_koko_stage';
    let was = null; try { was = localStorage.getItem(k); } catch (e) {}
    try { localStorage.setItem(k, String(i)); } catch (e) {}
    if (was === null || +was >= i) return;
    const sg = this.STAGES[i], nx = this.STAGES[i + 1];
    setTimeout(() => {
      c.pose('dance', 2600); c.fx('🎉', 10); Parrot.whistle();
      U.sheet(`<div style="text-align:center"><div class="pm-grow ${sg[1]}">${Parrot.svg('', c.st.wear)}</div><h3>${h(c.st.name)} ${t('pmGrew')}</h3><div class="pm-stage-big">${this.ar() ? sg[2] : sg[3]}</div><div class="muted">${nx ? `${t('pmNextStage')} ${t('petLevel')} ${nx[0]}` : t('pmMaxStage')}</div></div>`);
    }, 800);
  },

  // ---------- feathers: one shows up somewhere in the room every few hours; whoever taps first keeps it ----------
  FEA: [['red', '#e5383b', 'حمرا', 'Red'], ['orange', '#ff8c42', 'برتقالي', 'Orange'], ['gold', '#ffc300', 'دهبي', 'Gold'], ['lime', '#9ad94a', 'لموني', 'Lime'], ['green', '#2a9d5c', 'خضرا', 'Green'], ['teal', '#22b8b0', 'تركواز', 'Teal'], ['sky', '#5ac8fa', 'سماوي', 'Sky'], ['blue', '#2f6fde', 'زرقا', 'Blue'], ['purple', '#8e5bd6', 'بنفسجي', 'Purple'], ['pink', '#ff5fa2', 'بمبي', 'Pink'], ['grey', '#9ea4aa', 'رمادي زي كوكو', 'Koko grey'], ['rainbow', 'url(#pmRb)', 'قوس قزح', 'Rainbow']],
  fea(id) { const f = this.FEA.find((x) => x[0] === id); return f ? { id, c: f[1], name: this.ar() ? f[2] : f[3] } : null; },
  feaSvg(id, cls = '') {
    const f = this.fea(id); if (!f) return '';
    return `<svg viewBox="0 0 40 80" class="pm-fea ${cls}"><defs><linearGradient id="pmRb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3b30"/><stop offset=".25" stop-color="#ffcc00"/><stop offset=".5" stop-color="#34c759"/><stop offset=".75" stop-color="#0a84ff"/><stop offset="1" stop-color="#af52de"/></linearGradient></defs><path d="M20 4 C34 16 36 40 24 62 L20 76 L16 62 C4 40 6 16 20 4 Z" fill="${f.c}"/><path d="M20 8 V76" stroke="rgba(255,255,255,.75)" stroke-width="1.6"/><path d="M20 22 l-8 -5 M20 32 l-10 -5 M20 42 l-9 -4 M20 22 l8 -5 M20 32 l10 -5 M20 42 l9 -4" stroke="rgba(0,0,0,.14)" stroke-width="1.2"/></svg>`;
  },
  feaCount(s) { return s && s.feathers ? Object.keys(s.feathers).filter((k) => s.feathers[k] > 0).length : 0; },
  feaGrid(s) { const have = (s && s.feathers) || {}; return this.FEA.map(([id]) => have[id] ? `<div class="pm-fcell">${this.feaSvg(id)}<b>${h(this.fea(id).name)}</b>${have[id] > 1 ? `<span>×${have[id]}</span>` : ''}</div>` : `<div class="pm-fcell locked"><span class="pm-pc-e">?</span></div>`).join(''); },
  async spawnMaybe() {
    const c = this.ctx; if (!c || Parrot.asleep()) return false;
    const tr = c.st.tre; if (tr && !tr.by && Date.now() < tr.until) return false;
    if (tr && Date.now() < (tr.next || 0)) return false;
    await Parrot.load(); const s = Parrot.st, t2 = s.tre;
    if (t2 && ((!t2.by && Date.now() < t2.until) || Date.now() < (t2.next || 0))) { c.st = s; this.syncExtras(); return false; }
    const rare = Math.random() < 0.06, pool = this.FEA.filter((f) => f[0] !== 'rainbow'), have = s.feathers || {};
    const fresh = pool.filter((f) => !have[f[0]]), pick = rare ? 'rainbow' : ((fresh.length && Math.random() < 0.7 ? fresh : pool)[Math.floor(Math.random() * (fresh.length && Math.random() < 0.7 ? fresh.length : pool.length))] || pool[0])[0];
    s.tre = { id: Date.now().toString(36), f: pick, x: 12 + Math.random() * 74, y: 58 + Math.random() * 28, until: Date.now() + 2 * 3600e3, next: Date.now() + (2 + Math.random() * 2) * 3600e3 };
    await Parrot.save(null); c.st = s; this.syncExtras();
    c.bubble(t('pmFeaSpot'), 2400); c.pose('tilt', 1500);
    return true;
  },
  async grab(id) {
    const c = this.ctx; if (!c) return;
    await Parrot.load(); const tr = Parrot.st.tre;
    if (!tr || tr.id !== id || tr.by) { c.st = Parrot.st; this.syncExtras(); U.toast(`${U.partnerName()} ${t('pmFeaLate')}`, 2400); return; }
    const f = this.fea(tr.f), isNew = !(Parrot.st.feathers || {})[tr.f], coins = tr.f === 'rainbow' ? 60 : isNew ? 15 : 6;
    await c.did('found', { joy: 4, xp: 6, coins }, null, { mutate: (x) => { x.tre.by = U.uid; x.feathers = x.feathers || {}; x.feathers[tr.f] = (x.feathers[tr.f] || 0) + 1; } });
    this.syncExtras(); U.send('koko:found', { by: U.uid, f: tr.f });
    c.fx('🪶', 5); c.pose('bob', 1200);
    U.sheet(`<div style="text-align:center"><div class="pm-fbig">${this.feaSvg(tr.f)}</div><h3>${t('pmFeaGot')} ${h(f.name)}</h3><div class="muted">${isNew ? t('pmFeaNew') : t('pmFeaDup')} · +${coins} 🪙</div><div style="margin-top:8px">${this.feaCount(Parrot.st)} / ${this.FEA.length}</div></div>`);
  },
  syncExtras() {
    const c = this.ctx; if (!c) return;
    // stage look and name
    const i = this.stageIdx(c.st), sg = this.STAGES[i];
    this.STAGES.forEach((x) => c.bird.classList.toggle('stg-' + x[1], x === sg));
    const lab = document.getElementById('pmStg'); if (lab) lab.textContent = this.ar() ? sg[2] : sg[3];
    this.weekChip();
    // the feather on the floor
    const tr = c.st.tre, show = tr && !tr.by && Date.now() < tr.until && !(c.st.trip && Date.now() < c.st.trip.until);
    let el = c.room.querySelector('.pm-fdrop');
    if (!show) { if (el) el.remove(); return; }
    if (el && el.dataset.id === tr.id) return; if (el) el.remove();
    el = document.createElement('button'); el.className = 'pm-fdrop'; el.dataset.id = tr.id; el.setAttribute('aria-label', t('pmFeathers'));
    el.style.left = tr.x + '%'; el.style.top = tr.y + '%'; el.innerHTML = this.feaSvg(tr.f) + '<i></i>';
    el.onclick = (e) => { e.stopPropagation(); el.disabled = true; this.grab(tr.id); };
    c.room.appendChild(el);
  },

  // ---------- dreams: tap it while it sleeps ----------
  dream() {
    const c = this.ctx; if (!c || !Parrot.asleep()) return;
    if (Date.now() - (this._dr || 0) < 3500) return; this._dr = Date.now();
    const me = (U.me && U.me.name) || '', pa = U.partnerName();
    const D = this.ar()
      ? [`بحلم إني طاير من مصر للجزائر في ساعة 🌙`, `حلمت إن ${pa} جابلي شوال لب 🌻`, `بحلم إن الأوضة كلها عنب 🍇`, `حلمت إني بقيت أطير أعلى من الطيارة ✈️`, `بحلم إنكم الاتنين قاعدين جنبي في نفس الأوضة 🫶`, `حلمت إني اتعلمت أقول أسامي كل الناس 🗣️`, `بحلم بالبحر في إسكندرية 🌊`, `حلمت إن ${me} بيغنيلي وأنا بنام 🎶`, `بحلم إني لقيت ريشة قوس قزح 🌈`, `حلمت إني كسبت لودو 🎲`, `بحلم بالكسكسي 🥘… لا استنى، بالكشري 🍲`, `zzz… ${pa}… ${me}… zzz`]
      : [`Dreaming I flew Egypt to Algeria in an hour 🌙`, `${pa} brought me a sack of seeds 🌻`, `The whole room is grapes 🍇`, `I flew higher than a plane ✈️`, `You two were sitting next to me 🫶`, `I found a rainbow feather 🌈`, `I won at Ludo 🎲`, `zzz… ${pa}… ${me}… zzz`];
    c.bubble('💭 ' + D[Math.floor(Math.random() * D.length)], 3800);
  },
});
