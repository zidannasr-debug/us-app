// Parrot extras: coins, shop, outfits, room items, wishes, daily gift and tasks, mini-games.
Object.assign(Parrot, {
  SHOP: [
    // treats (used up), wearables (one per slot), room items
    { id: 'grape', kind: 'treat', e: '🍇', price: 10, hunger: 10, joy: 15 },
    { id: 'sunflower', kind: 'treat', e: '🌻', price: 6, hunger: 22, joy: 4 },
    { id: 'mango', kind: 'treat', e: '🥭', price: 15, hunger: 15, joy: 22 },
    { id: 'cake', kind: 'treat', e: '🎂', price: 40, hunger: 20, joy: 45 },
    { id: 'hat', kind: 'wear', slot: 'head', e: '🎉', price: 60 },
    { id: 'crown', kind: 'wear', slot: 'head', e: '👑', price: 220 },
    { id: 'glasses', kind: 'wear', slot: 'face', e: '😎', price: 80 },
    { id: 'bow', kind: 'wear', slot: 'neck', e: '🎀', price: 50 },
    { id: 'scarf', kind: 'wear', slot: 'neck', e: '🧣', price: 70 },
    { id: 'plant', kind: 'room', e: '🪴', price: 60 },
    { id: 'mirror', kind: 'room', e: '🪞', price: 100 },
    { id: 'rope', kind: 'room', e: '🪢', price: 80 },
    { id: 'lights', kind: 'room', e: '✨', price: 120 },
    { id: 'disco', kind: 'room', e: '🪩', price: 160 },
    { id: 'wall_blue', kind: 'wall', e: '🟦', price: 50, c: ['#e8f3ff', '#c8e1ff'] },
    { id: 'wall_pink', kind: 'wall', e: '🩷', price: 50, c: ['#fff0f6', '#ffd3e6'] },
    { id: 'wall_mint', kind: 'wall', e: '🟩', price: 50, c: ['#eefcf4', '#c9f2dc'] },
  ],
  item(id) { return this.SHOP.find((x) => x.id === id); },
  ensure(s = this.st) {
    s.coins = s.coins == null ? 40 : s.coins; s.inv = s.inv || {}; s.owned = s.owned || []; s.wear = s.wear || {}; s.room = s.room || [];
    s.best = s.best || {}; s.daily = s.daily || {}; s.streak = s.streak || { d: '', n: 0 }; return s;
  },
  today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; },
  // daily tasks for me: done by doing things; each finished task pays once
  TASKS: [['feed', 2], ['play', 1], ['game', 1], ['teach', 1]],
  myDay(s = this.st) { const d = this.today(); let m = s.daily[U.uid]; if (!m || m.d !== d) m = s.daily[U.uid] = { d, feed: 0, play: 0, game: 0, teach: 0, paid: [], gift: false }; return m; },
  // keep the streak of days you looked after it
  tickStreak(s) { const d = this.today(); if (s.streak.d === d) return; const y = new Date(Date.now() - 86400000); const yd = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`; s.streak = { d, n: s.streak.d === yd ? s.streak.n + 1 : 1 }; },
  // count a task and pay what's due; returns coins earned from tasks
  task(s, k) {
    const m = this.myDay(s); if (m[k] == null) return 0; m[k]++;
    let paid = 0; this.TASKS.forEach(([tk, n]) => { if (m[tk] >= n && !m.paid.includes(tk)) { m.paid.push(tk); paid += 20; } });
    return paid;
  },
  // wishes: what it wants right now
  WISH_TYPES: ['treat', 'play', 'game', 'talk', 'pet', 'dance', 'clean'],
  newWish(s) {
    const n = this.now(s), opts = this.WISH_TYPES.filter((t) => (t !== 'dance' || this.has('dance', s)) && (t !== 'clean' || n.clean < 80));
    const type = opts[Math.floor(Math.random() * opts.length)];
    const w = { type, until: Date.now() + 3 * 3600000, reward: 15 + Math.floor(Math.random() * 16) };
    if (type === 'treat') w.item = ['grape', 'sunflower', 'mango'][Math.floor(Math.random() * 3)];
    if (type === 'game') w.game = ['flappy', 'catch', 'simon'][Math.floor(Math.random() * 3)];
    return w;
  },
  wishText(w) {
    if (!w) return '';
    if (w.type === 'treat') { const it = this.item(w.item); return `${t('wishTreat')} ${it ? it.e : ''}`; }
    if (w.type === 'game') return `${t('wishGame')} «${t('game_' + w.game)}»`;
    return t({ play: 'wishPlay', talk: 'wishTalk', pet: 'wishPet', dance: 'wishDance', clean: 'wishClean' }[w.type] || 'wishPlay');
  },
  // does this action grant the wish? then pay and plan the next wish
  grant(s, type, extra = {}) {
    const w = s.wish; if (!w || w.done || Date.now() > w.until) return 0;
    const ok = w.type === type && (!w.item || w.item === extra.item) && (!w.game || w.game === extra.game);
    if (!ok) return 0;
    s.wish = { done: true, next: Date.now() + (20 + Math.random() * 25) * 60000 }; s.joy = Math.min(100, s.joy + 15); s.xp += 10;
    return w.reward;
  },
  // accessories drawn on the parrot
  wearSvg(wear = {}) {
    const p = [];
    if (wear.head === 'hat') p.push('<g class="acc"><path d="M55 22 L81 17 L66 -9 Z" fill="#ff5fa2"/><path d="M60 14 l12 -2 M63 6 l7 -1" stroke="#ffd23f" stroke-width="3" stroke-linecap="round"/><circle cx="66" cy="-9" r="4.5" fill="#ffd23f"/></g>');
    if (wear.head === 'crown') p.push('<g class="acc"><path d="M53 21 L56 4 L63 13 L69 0 L75 13 L82 4 L85 21 Z" fill="#ffd23f" stroke="#c79100" stroke-width="1.5" stroke-linejoin="round"/><circle cx="69" cy="15" r="2.5" fill="#ff3b30"/><circle cx="60" cy="16" r="1.8" fill="#4d9dff"/><circle cx="78" cy="16" r="1.8" fill="#3ccf7a"/></g>');
    if (wear.face === 'glasses') p.push('<g class="acc"><rect x="73.5" y="30" width="15" height="9" rx="3.5" fill="#111" opacity=".92"/><path d="M73.5 33 L60 31" stroke="#111" stroke-width="2"/><path d="M76 32 l4 0" stroke="#fff" stroke-width="1.2" opacity=".6"/></g>');
    if (wear.neck === 'bow') p.push('<g class="acc"><path d="M66 60 L56 54 L56 66 Z M66 60 L76 54 L76 66 Z" fill="#ff3b30"/><circle cx="66" cy="60" r="3" fill="#c22a33"/></g>');
    if (wear.neck === 'scarf') p.push('<g class="acc"><path d="M50 54 q18 10 36 0 l0 7 q-18 10 -36 0z" fill="#ff5a5f"/><path d="M56 59 v6 M64 61 v7 M72 61 v7 M80 58 v6" stroke="#fff" stroke-width="2" opacity=".7"/><path d="M76 62 l6 18 l-7 1 l-4 -16z" fill="#ff5a5f"/></g>');
    return p.join('');
  },
  roomSvg(s) {
    const r = s.room || [], out = [];
    if (r.includes('lights')) out.push(`<g class="lights"><path d="M0 14 Q90 40 180 14 T360 14" stroke="#555" stroke-width="1.5" fill="none"/>${[20, 60, 100, 140, 180, 220, 260, 300, 340].map((x, i) => `<circle cx="${x}" cy="${14 + Math.sin((x / 360) * Math.PI * 2) * 13 + 10}" r="4.5" fill="${['#ff5a5f', '#ffd23f', '#3ccf7a', '#4d9dff', '#ff7ae0'][i % 5]}" class="bulb" style="animation-delay:${i * 0.2}s"/>`).join('')}</g>`);
    if (r.includes('disco')) out.push('<g class="disco"><path d="M120 0 V26" stroke="#aaa" stroke-width="1.5"/><circle cx="120" cy="38" r="12" fill="#cfd6e2"/><path d="M108 38 H132 M120 26 V50 M111 30 L129 46 M129 30 L111 46" stroke="#fff" stroke-width="1" opacity=".8"/></g>');
    if (r.includes('rope')) out.push('<g><path d="M268 0 C262 40 276 80 268 130" stroke="#d9a066" stroke-width="5" fill="none"/>' + [30, 60, 90, 120].map((y) => `<circle cx="${268 + Math.sin(y / 20) * 4}" cy="${y}" r="5" fill="${['#ff5a5f', '#4d9dff', '#ffd23f', '#3ccf7a'][y / 30 - 1]}"/>`).join('') + '</g>');
    if (r.includes('mirror')) out.push('<g><ellipse cx="300" cy="80" rx="24" ry="32" fill="#9fd3ff" stroke="#d4a373" stroke-width="5"/><path d="M288 64 l10 -8 M286 76 l16 -12" stroke="#fff" stroke-width="2.5" opacity=".7"/></g>');
    if (r.includes('plant')) out.push('<g><path d="M16 372 l6 -26 h28 l6 26z" fill="#c8693c"/><path d="M36 346 C30 320 14 316 10 300 C26 304 36 318 36 346 M36 346 C40 316 54 306 66 300 C62 318 46 326 36 346 M36 346 C34 322 38 304 36 288" stroke="#2f9e5b" stroke-width="7" fill="none" stroke-linecap="round"/></g>');
    return out.join('');
  },
  wallColors(s) { const w = s.wall && this.item(s.wall); return w ? w.c : null; },
});

// ---------- mini-games (canvas, full screen) ----------
const ParrotGames = (window.ParrotGames = {
  sprite: null,
  async img() {
    if (this.sprite) return this.sprite;
    const svg = Parrot.svg('', Parrot.st && Parrot.st.wear).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="140" ').replace(/<g class="zz">[\s\S]*?<\/g>/, '').replace('<path class="lid"', '<path class="lid" opacity="0"');
    const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode().catch(() => {});
    return (this.sprite = im);
  },
  shell(title, onClose) {
    const el = document.createElement('div'); el.className = 'pg-shell';
    el.innerHTML = `<div class="pg-top"><button class="overlay-close" id="pgx">${I('x', 18)}</button><b>${title}</b><span class="pg-score" id="pgs">0</span></div><canvas id="pgc"></canvas><div class="pg-msg" id="pgm"></div>`;
    document.body.appendChild(el);
    const cv = el.querySelector('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr);
    let closed = false; const close = () => { if (closed) return; closed = true; el.remove(); onClose && onClose(); };
    el.querySelector('#pgx').onclick = close;
    return { el, cv, x, W, H, close, isClosed: () => closed, score: (n) => (el.querySelector('#pgs').textContent = n), msg: (h2) => (el.querySelector('#pgm').innerHTML = h2) };
  },
  over(g, score, game, done) {
    const best = (Parrot.st.best[game] || {}), mine = best[U.uid] || 0, theirs = best[U.partner ? U.partner.id : 'x'] || 0;
    const coins = game === 'simon' ? score * 3 : game === 'catch' ? Math.ceil(score / 2) : score * 2;
    g.msg(`<div class="pg-card"><div class="pg-big">${score}</div><div>${score > mine ? '🏆 ' + t('pgNewBest') : `${t('pgBest')}: ${mine}`}</div><div class="muted">${h(U.partnerName())}: ${theirs}${score > theirs && theirs ? ' · ' + t('pgBeat') + ' 😎' : ''}</div><div class="pg-coins">+${coins} 🪙</div><button class="btn" id="pgA">${t('pgAgain')}</button><button class="btn ghost" id="pgB">${t('done')}</button></div>`);
    done(score, coins, score > mine);
    g.el.querySelector('#pgA').onclick = () => { g.close(); this.start(game, done); };
    g.el.querySelector('#pgB').onclick = () => g.close();
  },
  start(game, done) { return this[game](done); },

  // Flappy Koko: tap to flap through the branches
  async flappy(done) {
    const im = await this.img(), g = this.shell(t('game_flappy')), { x, W, H } = g;
    let y = H / 2, vy = 0, pipes = [], score = 0, started = false, dead = false, last = performance.now(), spawn = 0;
    const gap = Math.max(150, H * 0.26), bx = W * 0.3, size = 54;
    const flap = () => { if (dead) return; if (!started) { started = true; g.msg(''); } vy = -330; Parrot.squawk && (Math.random() < 0.15) && Parrot.squawk(); };
    g.cv.addEventListener('pointerdown', flap);
    g.msg(`<div class="pg-hint">${t('pgTapFly')}</div>`);
    const loop = (now) => {
      if (g.isClosed()) return;
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (started && !dead) {
        vy += 980 * dt; y += vy * dt; spawn -= dt;
        if (spawn <= 0) { spawn = 1.45; const top = 90 + Math.random() * (H - gap - 220); pipes.push({ x: W + 40, top, scored: false }); }
        pipes.forEach((p) => (p.x -= (150 + score * 4) * dt)); pipes = pipes.filter((p) => p.x > -80);
        pipes.forEach((p) => { if (!p.scored && p.x + 34 < bx) { p.scored = true; score++; g.score(score); U.beep(880, 50); }
          if (bx + size * 0.35 > p.x && bx - size * 0.35 < p.x + 34 && (y - size * 0.3 < p.top || y + size * 0.3 > p.top + gap)) dead = true; });
        if (y > H - 60 || y < 0) dead = true;
        if (dead) { U.haptic('heavy'); setTimeout(() => this.over(g, score, 'flappy', done), 500); }
      }
      // draw: sky, hills, branches, bird
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#7ec8ff'); gr.addColorStop(1, '#d9f1ff'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      x.fillStyle = '#9be38a'; x.beginPath(); x.ellipse(W * 0.2, H, W * 0.5, 110, 0, 0, Math.PI * 2); x.ellipse(W * 0.8, H, W * 0.6, 80, 0, 0, Math.PI * 2); x.fill();
      pipes.forEach((p) => {
        x.fillStyle = '#8a5329'; x.fillRect(p.x, 0, 34, p.top); x.fillRect(p.x, p.top + gap, 34, H - p.top - gap);
        x.fillStyle = '#3ccf7a'; [p.top, p.top + gap].forEach((yy, i) => { x.beginPath(); x.ellipse(p.x + 17, yy + (i ? 4 : -4), 30, 12, 0, 0, Math.PI * 2); x.fill(); });
      });
      x.fillStyle = '#c99a6b'; x.fillRect(0, H - 60, W, 60);
      x.save(); x.translate(bx, y); x.rotate(Math.max(-0.5, Math.min(1, vy / 600))); x.drawImage(im, -size / 2, -size * 0.6, size, size * 1.17); x.restore();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  // Seed catch: slide the parrot, catch seeds and fruit, dodge chilli
  async catch(done) {
    const im = await this.img(), g = this.shell(t('game_catch')), { x, W, H } = g;
    let px = W / 2, items = [], score = 0, lives = 3, last = performance.now(), spawn = 0, over = false, tm = 0;
    const KINDS = [['🌰', 1, 0.55], ['🍇', 3, 0.2], ['🥭', 5, 0.08], ['🌶️', -1, 0.17]];
    g.cv.addEventListener('pointermove', (e) => (px = e.clientX)); g.cv.addEventListener('pointerdown', (e) => (px = e.clientX));
    const loop = (now) => {
      if (g.isClosed()) return;
      const dt = Math.min(0.033, (now - last) / 1000); last = now; tm += dt;
      if (!over) {
        spawn -= dt;
        if (spawn <= 0) { spawn = Math.max(0.28, 0.8 - tm * 0.012); let r = Math.random(), k = KINDS[0]; for (const kk of KINDS) { if (r < kk[2]) { k = kk; break; } r -= kk[2]; } items.push({ x: 20 + Math.random() * (W - 40), y: -30, k, v: 160 + tm * 6 + Math.random() * 80 }); }
        items.forEach((it) => (it.y += it.v * dt));
        items = items.filter((it) => {
          if (it.y > H - 130 && it.y < H - 60 && Math.abs(it.x - px) < 44) {
            if (it.k[1] < 0) { lives--; U.haptic('heavy'); U.beep(200, 160); } else { score += it.k[1]; U.beep(700 + it.k[1] * 60, 50); }
            g.score(`${score} · ${'❤️'.repeat(Math.max(0, lives))}`); return false;
          }
          return it.y < H + 40;
        });
        if (lives <= 0) { over = true; setTimeout(() => this.over(g, score, 'catch', done), 400); }
      }
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#fff4e6'); gr.addColorStop(1, '#f9dcc0'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      x.fillStyle = '#c99a6b'; x.fillRect(0, H - 50, W, 50);
      x.font = '34px sans-serif'; x.textAlign = 'center'; items.forEach((it) => x.fillText(it.k[0], it.x, it.y));
      x.drawImage(im, px - 40, H - 150, 80, 94);
      requestAnimationFrame(loop);
    };
    g.score(`0 · ❤️❤️❤️`);
    requestAnimationFrame(loop);
  },

  // Whistle memory: it whistles a tune of colours, you repeat it
  async simon(done) {
    const im = await this.img(), g = this.shell(t('game_simon'));
    g.cv.style.display = 'none';
    const NOTES = [[523, '#ff5a5f'], [659, '#ffd23f'], [784, '#3ccf7a'], [988, '#4d9dff']];
    const box = document.createElement('div'); box.className = 'pg-simon';
    box.innerHTML = `<img src="${im.src}" class="pg-bird" alt=""><div class="pg-pads">${NOTES.map((n, i) => `<button data-i="${i}" style="--c:${n[1]}"></button>`).join('')}</div>`;
    g.el.appendChild(box);
    const pads = [...box.querySelectorAll('button')], bird = box.querySelector('.pg-bird');
    const play = (i, ms = 360) => new Promise((r) => {
      pads[i].classList.add('on'); bird.classList.add('sing');
      try { const ac = Parrot.ac(), o = ac.createOscillator(), gg = ac.createGain(), t0 = ac.currentTime; o.frequency.value = NOTES[i][0]; o.type = 'triangle'; gg.gain.setValueAtTime(0.0001, t0); gg.gain.linearRampToValueAtTime(0.09, t0 + 0.03); gg.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000); o.connect(gg); gg.connect(ac.destination); o.start(t0); o.stop(t0 + ms / 1000); } catch (e) {}
      setTimeout(() => { pads[i].classList.remove('on'); bird.classList.remove('sing'); setTimeout(r, 110); }, ms);
    });
    let seq = [], pos = 0, listening = false, round = 0;
    const next = async () => {
      listening = false; round = seq.length; g.score(round); seq.push(Math.floor(Math.random() * 4));
      g.msg(`<div class="pg-hint">${t('pgListen')}</div>`); await new Promise((r) => setTimeout(r, 700));
      for (const i of seq) { if (g.isClosed()) return; await play(i, Math.max(220, 380 - seq.length * 12)); }
      g.msg(`<div class="pg-hint">${t('pgYourTurn')}</div>`); pos = 0; listening = true;
    };
    pads.forEach((b) => (b.onclick = async () => {
      if (!listening) return; const i = +b.dataset.i; play(i, 220);
      if (i !== seq[pos]) { listening = false; U.haptic('heavy'); U.beep(160, 300); box.remove(); g.cv.style.display = ''; return this.over(g, round, 'simon', done); }
      pos++; if (pos === seq.length) { listening = false; U.haptic('light'); setTimeout(next, 500); }
    }));
    next();
  },
});
