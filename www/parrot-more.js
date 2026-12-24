// Koko, part 3: messenger, feelings, memories, together bonus, trips with postcards, two new games, photo album
const ParrotMore = (window.ParrotMore = {
  ctx: null, mems: null, hereAt: 0, hereIv: null, recalledToday: false,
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
    row.querySelector('#pmTrip').onclick = () => this.tripSheet();
    row.querySelector('#pmCam').onclick = () => this.snap();
    row.querySelector('#pmAlb').onclick = () => this.album();
    // tell the other phone we are here, every 15 s
    U.send('koko:here', { uid: U.uid }); this.hereIv = setInterval(() => U.send('koko:here', { uid: U.uid }), 15000);
    this.badgeIv = setInterval(() => this.badge(), 5000); this.badge();
    this.sync();
    await this.backFromTrip();
    this.moodOnOpen();
    this.loadMems().then(() => setTimeout(() => this.recallToday(), 3500));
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
    const c = this.ctx; if (!c) return; const tr = c.st.trip, away = tr && Date.now() < tr.until;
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
    U.sheet(`<h3>🗂️ ${t('pmAlbum')}</h3><div class="seg-row"><button class="seg ${tab === 'photos' ? 'on' : ''}" data-tab="photos">📸 ${t('pmPhotos')} (${list.length})</button><button class="seg ${tab === 'cards' ? 'on' : ''}" data-tab="cards">✉️ ${t('pmCards')} (${cards.length}/16)</button></div>
      <div class="pm-grid">${tab === 'photos'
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
  startGame(game, done) { return game === 'quiz' ? this.quiz(done) : this.match(done); },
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
  async quiz(done) {
    const g = this.shell(t('game_quiz'));
    await this.loadMems();
    const qs = [];
    for (const m of this.mems) {
      for (const line of String(m.note || '').split('\n')) { const r = line.match(/^(نور|ناصر):\s*«(.{6,90}?)»/); if (r) qs.push({ q: `${t('pmWhoSaid')}\n«${r[2]}»`, opts: ['نور', 'ناصر'], a: r[1] }); }
      const y = +String(m.day).slice(0, 4); if (y) { const o = [...new Set([y, y - 1, y + 1, y + 2].filter((z) => z >= 2019 && z <= new Date().getFullYear()))].slice(0, 4); if (o.length > 1) qs.push({ q: `${t('pmWhen')}\n«${m.title}»`, opts: o.map(String), a: String(y) }); }
    }
    if (qs.length < 3) { g.body.innerHTML = `<div class="pg-card">${t('pmNeedMems')}</div>`; return; }
    qs.sort(() => Math.random() - 0.5); const round = qs.slice(0, 8);
    let i = 0, score = 0;
    const ask = () => {
      if (i >= round.length) return this.finish(g, 'quiz', score, score * 4, done);
      const q = round[i], opts = [...q.opts].sort(() => Math.random() - 0.5);
      g.body.innerHTML = `<div class="pm-q"><div class="pm-qn">${i + 1} / ${round.length}</div><div class="pm-qt">${h(q.q).replace('\n', '<br>')}</div><div class="pm-qo">${opts.map((o) => `<button class="btn ghost" data-o="${h(o)}">${h(o)}</button>`).join('')}</div></div>`;
      g.body.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => {
        const ok = b.dataset.o === q.a; if (ok) { score++; g.score(score); U.haptic('light'); } else U.haptic('heavy');
        b.classList.add(ok ? 'pm-ok' : 'pm-no'); if (!ok) { const r = [...g.body.querySelectorAll('[data-o]')].find((x) => x.dataset.o === q.a); if (r) r.classList.add('pm-ok'); }
        g.body.querySelectorAll('[data-o]').forEach((x) => (x.disabled = true));
        setTimeout(() => { i++; ask(); }, 900);
      }));
    };
    ask();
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
});
