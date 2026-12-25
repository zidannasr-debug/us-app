// Drawing together: one shared live canvas, plus a "draw & guess" game.
const DRAW_WORDS = {
  ar: ['قلب', 'قمر', 'نجمة', 'بيت', 'شجرة', 'قطة', 'كلب', 'شمس', 'عربية', 'طيارة', 'مركب', 'وردة', 'ساعة', 'نضارة', 'كوباية', 'تفاحة', 'موزة', 'بطيخة', 'هرم', 'جمل', 'سمكة', 'فراشة', 'خاتم', 'تليفون', 'كتاب', 'شمسية', 'كورة', 'نخلة', 'بحر', 'جبل', 'سحابة', 'مطر', 'قوس قزح', 'فيل', 'زرافة', 'أسد', 'بطة', 'عصفورة', 'بيتزا', 'آيس كريم', 'شنطة', 'جزمة', 'فانوس', 'قهوة', 'سرير', 'كرسي', 'باب', 'مفتاح', 'لمبة', 'تورتة', 'هدية', 'بالونة', 'راجل تلج', 'صاروخ', 'عجلة', 'قطر', 'نحلة', 'ثعبان', 'سلحفة', 'جزرة'],
  en: ['heart', 'moon', 'star', 'house', 'tree', 'cat', 'dog', 'sun', 'car', 'plane', 'boat', 'flower', 'watch', 'glasses', 'cup', 'apple', 'banana', 'watermelon', 'pyramid', 'camel', 'fish', 'butterfly', 'ring', 'phone', 'book', 'umbrella', 'ball', 'palm tree', 'sea', 'mountain', 'cloud', 'rain', 'rainbow', 'elephant', 'giraffe', 'lion', 'duck', 'bird', 'pizza', 'ice cream', 'bag', 'shoe', 'lantern', 'coffee', 'bed', 'chair', 'door', 'key', 'light bulb', 'cake', 'gift', 'balloon', 'snowman', 'rocket', 'bicycle', 'train', 'bee', 'snake', 'turtle', 'carrot'],
};
const DRAW_COLORS = ['#1c1c1e', '#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#007aff', '#af52de', '#ff2d55', '#8e5a3c'];
const DRAW_SIZES = [3, 7, 14];
const ROUND_SECS = 90;

const Draw = (window.Draw = {
  strokes: [], round: null, epoch: 0, gone: [], // epoch: when the board was last wiped. gone: lines taken back with "undo"
  load() { try { const s = JSON.parse(localStorage.getItem('us_draw') || 'null'); if (s) { this.strokes = s.strokes || []; this.round = s.round || null; this.epoch = s.epoch || 0; this.gone = s.gone || []; } } catch (e) {} },
  save() { clearTimeout(this._st); this._st = setTimeout(() => { try { localStorage.setItem('us_draw', JSON.stringify({ strokes: this.strokes.slice(-400), round: this.round, epoch: this.epoch, gone: this.gone.slice(-200) })); } catch (e) {} }, 400); },
  wipe() { this.epoch = Math.max(Date.now(), this.epoch + 1); this.strokes = []; this.gone = []; this.save(); this.redraw && this.redraw(); U.send('draw:clear', { epoch: this.epoch }); },
  // the round's clock travels as "seconds passed", so it's right even if the two phones' clocks differ
  out(r) { return r && Object.assign({}, r, { el: Date.now() - r.at }); },
  take(r) { if (!r || (this.round && r.v < this.round.v)) return; if (r.el != null) r.at = Date.now() - r.el; this.round = r; },
  // send my whole picture, in parts so a big one isn't refused
  sendAll() {
    const base = { epoch: this.epoch, gone: this.gone, n: this.strokes.length, round: this.out(this.round) }; let part = [], size = 0;
    const go = (last) => { U.send('draw:all', Object.assign({ strokes: part, last }, base)); part = []; size = 0; };
    this.strokes.forEach((s) => { part.push(s); size += s.pts.length * 16 + 60; if (size > 9e4) go(false); }); go(true);
  },
  // put their picture together with mine: lines drawn while one of you was away stay, wiped ones don't come back
  merge(p) {
    const e = p.epoch || 0, theirs = p.strokes || [];
    const back = () => { if (p.last === false || Date.now() - (this._back || 0) < 3000) return; this._back = Date.now(); this.sendAll(); };
    if (e < this.epoch) return back(); // their picture is from before the board was wiped here
    if (e > this.epoch) { this.epoch = e; this.strokes = []; this.gone = []; }
    this.gone = [...new Set(this.gone.concat(p.gone || []))];
    const by = new Map(this.strokes.map((s) => [s.id, s]));
    theirs.forEach((s) => { const m = by.get(s.id); if (!m) by.set(s.id, s); else if (!m.mine && s.pts.length > m.pts.length) m.pts = s.pts; });
    this.strokes = [...by.values()].filter((s) => !this.gone.includes(s.id)).sort((a, b) => (a.id.slice(4) < b.id.slice(4) ? -1 : 1));
    if (this.strokes.length !== (p.n == null ? theirs.length : p.n)) back(); // they miss something: let them have it too
  },
  norm(s) { return String(s || '').trim().toLowerCase().replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىي]/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' '); },
  wordOf(r) { return r ? (DRAW_WORDS[LANG] || DRAW_WORDS.ar)[r.w] : ''; },
  isRight(r, guess) { const g = this.norm(guess); return !!r && [DRAW_WORDS.ar[r.w], DRAW_WORDS.en[r.w]].some((w) => this.norm(w) === g); },

  // keep the picture in step even when the screen is closed
  init() {
    this.load();
    U.on('draw:pt', (p) => this.addPts(p));
    U.on('draw:undo', (p) => { this.strokes = this.strokes.filter((s) => s.id !== p.id); this.gone.push(p.id); this.save(); this.redraw && this.redraw(); });
    U.on('draw:clear', (p) => { if ((p.epoch || 0) < this.epoch) return; this.epoch = p.epoch || 0; this.strokes = []; this.gone = []; this.save(); this.redraw && this.redraw(); });
    U.on('draw:hello', () => this.sendAll());
    U.on('draw:all', (p) => { const v = this.round && this.round.v; this.merge(p); this.take(p.round); this.save(); this.redraw && this.redraw(); if (this.panel && (this.round && this.round.v) !== v) this.panel(); });
    U.on('draw:round', (p) => { this.take(p); this.save(); this.panel && this.panel(); });
  },
  addPts(p) {
    let s = this.strokes.find((x) => x.id === p.id);
    if (!s) { s = { id: p.id, c: p.c, w: p.w, pts: [] }; this.strokes.push(s); }
    const from = s.pts.length;
    s.pts.push(...p.pts);
    this.save();
    if (this.seg) this.seg(s, Math.max(0, from - 1));
  },
});

U.screens.draw = (v) => {
  v.className = 'screen noscroll draw-screen';
  let color = DRAW_COLORS[0], size = 1, eraser = false, mode = Draw.round && !Draw.round.done ? 'guess' : 'free';
  v.innerHTML = `${U.title(t('drawTogether'), 'games')}
    <div class="seg" id="dm"><button data-m="free">${t('freeDraw')}</button><button data-m="guess">${t('guessMode')}</button></div>
    <div id="gp"></div>
    <div class="draw-wrap"><canvas id="dc"></canvas><div class="draw-them hidden" id="dt"></div></div>
    <div class="draw-tools">
      <div class="draw-colors">${DRAW_COLORS.map((c) => `<button data-c="${c}" style="background:${c}"></button>`).join('')}</div>
      <div class="draw-row">
        ${DRAW_SIZES.map((s, i) => `<button class="tool" data-s="${i}"><i style="width:${s + 4}px;height:${s + 4}px"></i></button>`).join('')}
        <button class="tool" id="er" title="${t('eraser')}" aria-label="${t('eraser')}">${I('eraser', 22)}</button>
        <button class="tool" id="un" title="${t('undo')}" aria-label="${t('undo')}">${I('undo', 22)}</button>
        <button class="tool" id="cl" title="${t('clearAll')}" aria-label="${t('clearAll')}">${I('trash', 22)}</button>
        <button class="tool" id="sv" title="${t('saveMemory')}" aria-label="${t('saveMemory')}">${I('photo', 22)}</button>
        <button class="tool" id="iv" title="${t('invite')}" aria-label="${t('invite')}">${I('bell', 22)}</button>
      </div>
    </div>`;
  const cv = $('#dc'), ctx = cv.getContext('2d'), wrap = $('.draw-wrap', v);
  let W = 0, H = 0, dpr = Math.min(2, devicePixelRatio || 1);
  const fit = () => {
    const top = wrap.getBoundingClientRect().top, tools = $('.draw-tools', v).offsetHeight;
    const tabs = ($('#tabs') && $('#tabs').offsetHeight) || 0;
    W = wrap.clientWidth; H = Math.max(220, Math.min(W * 1.3, innerHeight - top - tools - tabs - 16));
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); redraw();
  };
  const line = (s, a, b) => {
    ctx.strokeStyle = s.c; ctx.lineWidth = s.w * (W / 360); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(a[0] * W, a[1] * H); ctx.lineTo(b[0] * W, b[1] * H); ctx.stroke();
  };
  const drawStroke = (s, from = 0) => {
    const p = s.pts; if (!p.length) return;
    if (p.length === 1) { ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(p[0][0] * W, p[0][1] * H, (s.w * (W / 360)) / 2, 0, 7); ctx.fill(); return; }
    for (let i = Math.max(1, from + 1); i < p.length; i++) line(s, p[i - 1], p[i]);
  };
  const redraw = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); Draw.strokes.forEach((s) => drawStroke(s)); };
  Draw.redraw = redraw;
  Draw.seg = (s, from) => { drawStroke(s, from); if (s.mine) return; const last = s.pts[s.pts.length - 1]; const d = $('#dt'); if (d && last) { d.classList.remove('hidden'); d.style.left = last[0] * W + 'px'; d.style.top = last[1] * H + 'px'; d.style.background = s.c === '#fff' ? '#bbb' : s.c; clearTimeout(Draw._dtT); Draw._dtT = setTimeout(() => d.classList.add('hidden'), 900); } };

  // ---- drawing with a finger ----
  let cur = null, buf = [], sendT = null;
  const flush = () => { if (cur && buf.length) { U.send('draw:pt', { id: cur.id, c: cur.c, w: cur.w, pts: buf }); buf = []; } sendT = null; };
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [+((e.clientX - r.left) / W).toFixed(4), +((e.clientY - r.top) / H).toFixed(4)]; };
  const canDraw = () => mode === 'free' || (Draw.round && !Draw.round.done && Draw.round.drawer === U.uid);
  cv.onpointerdown = (e) => {
    if (!canDraw()) { if (mode === 'guess') U.toast(Draw.round && !Draw.round.done ? t('youGuess') : t('startFirst')); return; }
    cv.setPointerCapture(e.pointerId);
    cur = { id: U.uid.slice(0, 4) + Date.now().toString(36), c: eraser ? '#fff' : color, w: eraser ? DRAW_SIZES[2] * 2 : DRAW_SIZES[size], pts: [pos(e)], mine: true };
    Draw.strokes.push(cur); drawStroke(cur); buf = [cur.pts[0]]; flush();
  };
  cv.onpointermove = (e) => {
    if (!cur) return;
    const p = pos(e), l = cur.pts[cur.pts.length - 1];
    if (Math.hypot((p[0] - l[0]) * W, (p[1] - l[1]) * H) < 1.5) return;
    cur.pts.push(p); line(cur, l, p); buf.push(p);
    if (!sendT) sendT = setTimeout(flush, 45);
  };
  cv.onpointerup = cv.onpointercancel = () => { if (!cur) return; flush(); delete cur.mine; Draw.save(); cur = null; };

  // ---- tools ----
  const tools = () => {
    $$('[data-c]', v).forEach((b) => b.classList.toggle('on', !eraser && b.dataset.c === color));
    $$('[data-s]', v).forEach((b) => b.classList.toggle('on', +b.dataset.s === size));
    $('#er').classList.toggle('on', eraser);
    $$('[data-m]', v).forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
  };
  $$('[data-c]', v).forEach((b) => (b.onclick = () => { color = b.dataset.c; eraser = false; tools(); }));
  $$('[data-s]', v).forEach((b) => (b.onclick = () => { size = +b.dataset.s; tools(); }));
  $('#er').onclick = () => { eraser = !eraser; tools(); };
  $('#un').onclick = () => {
    const mine = [...Draw.strokes].reverse().find((s) => s.id.startsWith(U.uid.slice(0, 4)));
    if (!mine) return; Draw.strokes = Draw.strokes.filter((s) => s !== mine); Draw.gone.push(mine.id); Draw.save(); redraw(); U.send('draw:undo', { id: mine.id });
  };
  $('#cl').onclick = async () => { if (!Draw.strokes.length || !(await U.ask(t('clearAll') + '؟', t('delete')))) return; Draw.wipe(); };
  $('#sv').onclick = async () => {
    const btn = $('#sv'); if (!Draw.strokes.length || btn.disabled) return; btn.disabled = true;
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    try {
      const photo = await U.upload(blob, 'memories', 'png');
      const { error } = await U.sb.from('memories').insert({ title: t('drawMemory'), day: U.day(), photo }); if (error) throw error;
      U.toast(t('savedMemory'));
    } catch (e) { U.toast(t('error')); } finally { btn.disabled = false; }
  };
  $('#iv').onclick = () => Games.invite('draw');
  $$('[data-m]', v).forEach((b) => (b.onclick = () => { mode = b.dataset.m; tools(); panel(); }));

  // ---- draw & guess ----
  let tick = null;
  const startRound = () => {
    const n = DRAW_WORDS.ar.length; let w = Math.floor(Math.random() * n);
    if (Draw.round && w === Draw.round.w) w = (w + 1) % n;
    Draw.round = { drawer: U.uid, w, v: GameSync.ver(Draw.round), at: Date.now(), done: false };
    Draw.wipe(); U.send('draw:round', Draw.out(Draw.round)); if (!U.online) U.push('game'); panel();
  };
  const endRound = (how, by) => { const r = Draw.round; if (!r || r.done) return; r.done = how; r.by = by || null; r.v = GameSync.ver(r); Draw.save(); U.send('draw:round', Draw.out(r)); panel(); };
  const panel = () => {
    const gp = $('#gp'); if (!gp) return;
    clearInterval(tick);
    wrap.classList.toggle('locked', !canDraw());
    if (mode !== 'guess') { gp.innerHTML = ''; return fit(); }
    const r = Draw.round, word = Draw.wordOf(r);
    if (!r || r.done) {
      const res = r && r.done ? (r.done === 'solved' ? (r.by === U.uid ? t('solvedMe') : t('solvedThem')) : t('timeUp')) + ` · ${t('theWordWas')} <b>${h(word)}</b>` : t('guessHelp');
      gp.innerHTML = `<div class="card guess"><div class="grow">${res}</div><button class="btn small" id="sr">${t('startRound')}</button></div>`;
      $('#sr').onclick = startRound;
      if (r && r.done === 'solved' && !r._cheered) { r._cheered = true; U.burst('🎉'); }
      return fit();
    }
    const left = () => Math.max(0, ROUND_SECS - Math.floor((Date.now() - r.at) / 1000));
    if (r.drawer === U.uid) {
      gp.innerHTML = `<div class="card guess"><div class="grow">${t('drawWord')} <b class="word">${h(word)}</b></div><span class="timer" id="tm">${left()}</span><button class="link" id="gu">${t('skip')}</button></div>`;
      $('#gu').onclick = () => endRound('skipped');
    } else {
      const len = [...word.replace(/\s/g, '')].length;
      gp.innerHTML = `<div class="card guess col"><div class="row"><div class="grow">${t('waitGuess')} · ${nTxt(len, 'letter')}</div><span class="timer" id="tm">${left()}</span></div>
        <div class="row"><input id="gi" placeholder="${t('guessHere')}" autocomplete="off"><button class="btn small" id="gs">${t('send')}</button></div></div>`;
      const go = () => {
        const g = $('#gi').value.trim(); if (!g) return;
        if (Draw.isRight(r, g)) { U.haptic('beat'); Games.record('draw', U.uid); endRound('solved', U.uid); }
        else { U.send('draw:try', { g }); $('#gi').value = ''; $('#gi').classList.add('shake'); setTimeout(() => $('#gi') && $('#gi').classList.remove('shake'), 450); U.toast(t('wrongGuess')); }
      };
      $('#gs').onclick = go; $('#gi').onkeydown = (e) => e.key === 'Enter' && go();
    }
    tick = setInterval(() => { const tm = $('#tm'); if (tm) tm.textContent = left(); if (left() <= 0 && r.drawer === U.uid) endRound('time'); }, 1000);
    fit();
  };
  Draw.panel = panel;
  const onTry = (p) => { if (mode === 'guess' && Draw.round && Draw.round.drawer === U.uid) U.toast(`${U.partnerName()}: ${p.g}`, 1800); };
  U.on('draw:try', onTry);
  addEventListener('resize', fit);
  // strokes made while this phone was asleep: ask for the whole picture again
  const again = () => U.send('draw:hello'); U.on('resume', again); U.on('connected', again);
  U.onLeave(() => { clearInterval(tick); removeEventListener('resize', fit); U.off('draw:try', onTry); U.off('resume', again); U.off('connected', again); Draw.redraw = Draw.seg = Draw.panel = null; });
  tools(); panel(); fit();
  U.send('draw:hello');
};
