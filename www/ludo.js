// Ludo for two: red (top-left) against yellow (bottom-right), played live between both phones.
// Dark board, 3D dice, hopping tokens, captures that fly home, sounds and confetti.
const LUDO = (() => {
  // the 52 squares of the main track, clockwise from red's start; [row, col] on a 15x15 board
  const T = [];
  for (let c = 1; c <= 5; c++) T.push([6, c]);
  for (let r = 5; r >= 0; r--) T.push([r, 6]);
  T.push([0, 7], [0, 8]);
  for (let r = 1; r <= 5; r++) T.push([r, 8]);
  for (let c = 9; c <= 14; c++) T.push([6, c]);
  T.push([7, 14], [8, 14]);
  for (let c = 13; c >= 9; c--) T.push([8, c]);
  for (let r = 9; r <= 14; r++) T.push([r, 8]);
  T.push([14, 7], [14, 6]);
  for (let r = 13; r >= 9; r--) T.push([r, 6]);
  for (let c = 5; c >= 0; c--) T.push([8, c]);
  T.push([7, 0], [6, 0]);
  const COL = { red: ['#ff5a5f', '#c22a33'], green: ['#3ccf7a', '#1d8a4c'], yellow: ['#ffd23f', '#c79100'], blue: ['#4d9dff', '#1f5fc4'] };
  const SEATS = [
    { name: 'red', color: COL.red[0], dark: COL.red[1], start: 0, home: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], base: [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]] },
    { name: 'yellow', color: COL.yellow[0], dark: COL.yellow[1], start: 26, home: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], base: [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]] },
  ];
  const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
  return { T, SEATS, SAFE, COL };
})();

const Ludo = (window.Ludo = {
  st: null,
  load() { try { this.st = JSON.parse(localStorage.getItem('us_ludo') || 'null'); } catch (e) {} },
  save() { try { localStorage.setItem('us_ludo', JSON.stringify(this.st)); } catch (e) {} },
  players() { return [U.uid, U.partner ? U.partner.id : 'x'].sort(); }, // seat 0 = red, seat 1 = yellow
  fresh(starter) {
    const [a, b] = this.players();
    this.st = { v: GameSync.ver(this.st), turn: starter || a, dice: 0, rollV: 0, rolled: false, sixes: 0, tok: { [a]: [-1, -1, -1, -1], [b]: [-1, -1, -1, -1] }, winner: null, last: null, note: '' };
    this.save();
  },
  seatOf(uid) { return this.players().indexOf(uid); },
  // board square of a token: pos -1 base, 0..50 track, 51..55 home column, 56 finished
  cell(uid, i, pos) {
    const S = LUDO.SEATS[this.seatOf(uid)];
    if (pos < 0) return S.base[i];
    if (pos <= 50) return LUDO.T[(S.start + pos) % 52];
    if (pos <= 55) return S.home[pos - 51];
    return [7, 7];
  },
  abs(uid, pos) { return pos >= 0 && pos <= 50 ? (LUDO.SEATS[this.seatOf(uid)].start + pos) % 52 : -1; },
  canMove(uid, pos, d) { if (pos === 56) return false; if (pos < 0) return d === 6; return pos + d <= 56; },
  movable(uid) { const st = this.st; return st.tok[uid].map((p, i) => (this.canMove(uid, p, st.dice) ? i : -1)).filter((i) => i >= 0); },
  other(uid) { return this.players().find((x) => x !== uid); },
});

U.on('ludo:state', (p) => { if (U.tab !== 'ludo') { let cur = null; try { cur = JSON.parse(localStorage.getItem('us_ludo') || 'null'); } catch (e) {} if (!cur || p.v > cur.v) try { localStorage.setItem('us_ludo', JSON.stringify(p)); } catch (e) {} } });
U.on('ludo:hello', () => { if (U.tab !== 'ludo') { try { const s = localStorage.getItem('us_ludo'); if (s) U.send('ludo:state', JSON.parse(s)); } catch (e) {} } });

// ---------- sounds made on the fly ----------
const LudoFx = {
  ac() { return U.ac(); },
  noise(len, freq, gain) {
    try {
      const ac = this.ac(), b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
      const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
      const g = ac.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(ac.destination); s.start();
    } catch (e) {}
  },
  tone(f1, f2, len, gain = 0.08, type = 'sine') {
    try {
      const ac = this.ac(), o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(f2, t0 + len);
      g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + len);
    } catch (e) {}
  },
  rattle() { for (let i = 0; i < 6; i++) setTimeout(() => this.noise(0.04, 2500 + Math.random() * 2000, 0.25), i * 90 + Math.random() * 40); },
  land() { this.noise(0.08, 900, 0.5); },
  hop(k) { this.tone(520 + k * 30, 640 + k * 30, 0.07, 0.05, 'triangle'); },
  capture() { this.tone(900, 120, 0.45, 0.09, 'sawtooth'); setTimeout(() => this.noise(0.2, 600, 0.4), 60); },
  home() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.18, 0.07), i * 90)); },
  win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => setTimeout(() => this.tone(f, f * 1.01, 0.22, 0.08, 'triangle'), i * 120)); },
};

U.screens.ludo = async (v) => {
  Ludo.load();
  const good = (s) => !!(s && s.tok && Ludo.players().every((id) => s.tok[id])); // a game started before the other one joined has no seat for them
  if (!good(Ludo.st)) { const s = await GameSync.get('ludo'); if (!v.isConnected) return; if (good(s)) Ludo.st = s; else { Ludo.fresh(); Ludo.st.v = 1; } }
  v.className = 'screen ludo-dark';
  document.body.classList.add('ludo-on');
  const C = 24, S = C * 15;
  const xy = (rc) => ({ x: rc[1] * C + C / 2, y: rc[0] * C + C / 2 });
  let busy = false, rolling = false, cube = { x: 0, y: 0 }, lastRollV = Ludo.st.rollV || 0;

  // ---------- static board ----------
  const boardSvg = () => {
    const out = [];
    const sq = (r, c, fill, op = 1) => out.push(`<rect x="${c * C + 1}" y="${r * C + 1}" width="${C - 2}" height="${C - 2}" rx="4" fill="${fill}" opacity="${op}"/>`);
    const starts = { 0: 'red', 13: 'green', 26: 'yellow', 39: 'blue' };
    LUDO.T.forEach(([r, c], i) => {
      if (starts[i] !== undefined) sq(r, c, LUDO.COL[starts[i]][0], starts[i] === 'red' || starts[i] === 'yellow' ? 0.9 : 0.35);
      else sq(r, c, '#262b3d');
      if ([8, 21, 34, 47].includes(i)) out.push(`<text x="${c * C + C / 2}" y="${r * C + C / 2 + 4.5}" font-size="12" text-anchor="middle" fill="#6b7394">★</text>`);
    });
    const homes = [['red', [7, 1], [7, 5]], ['green', [1, 7], [5, 7]], ['yellow', [7, 9], [7, 13]], ['blue', [9, 7], [13, 7]]];
    homes.forEach(([n, a, b]) => { const used = n === 'red' || n === 'yellow'; for (let r = Math.min(a[0], b[0]); r <= Math.max(a[0], b[0]); r++) for (let c = Math.min(a[1], b[1]); c <= Math.max(a[1], b[1]); c++) sq(r, c, LUDO.COL[n][0], used ? 0.75 : 0.25); });
    const bases = [['red', 0, 0], ['green', 0, 9], ['yellow', 9, 9], ['blue', 9, 0]];
    const baseSvg = bases.map(([n, r, c]) => {
      const used = n === 'red' || n === 'yellow', [a] = LUDO.COL[n];
      const slots = [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]].map(([rr, cc]) => `<circle cx="${(c + cc) * C + C / 2}" cy="${(r + rr) * C + C / 2}" r="${C * 0.44}" fill="none" stroke="${a}" stroke-opacity=".45" stroke-width="2" stroke-dasharray="3 3"/>`);
      return `<g opacity="${used ? 1 : 0.3}"><rect x="${c * C + 3}" y="${r * C + 3}" width="${6 * C - 6}" height="${6 * C - 6}" rx="16" fill="url(#bg-${n})"/><rect x="${c * C + C - 2}" y="${r * C + C - 2}" width="${4 * C + 4}" height="${4 * C + 4}" rx="14" fill="#151927"/>${used ? slots.join('') : ''}</g>`;
    }).join('');
    const m = 6 * C, M = 9 * C, mid = 7.5 * C;
    const center = `<polygon points="${m},${m} ${M},${m} ${mid},${mid}" fill="${LUDO.COL.green[0]}" opacity=".3"/><polygon points="${M},${m} ${M},${M} ${mid},${mid}" fill="url(#bg-yellow)"/><polygon points="${M},${M} ${m},${M} ${mid},${mid}" fill="${LUDO.COL.blue[0]}" opacity=".3"/><polygon points="${m},${M} ${m},${m} ${mid},${mid}" fill="url(#bg-red)"/><circle cx="${mid}" cy="${mid}" r="10" fill="#151927"/><text x="${mid}" y="${mid + 4}" font-size="11" text-anchor="middle">🏠</text>`;
    const grads = Object.entries(LUDO.COL).map(([n, [a, d]]) => `<linearGradient id="bg-${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${d}"/></linearGradient><radialGradient id="tk-${n}" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".28" stop-color="${a}"/><stop offset="1" stop-color="${d}"/></radialGradient>`).join('');
    return `<defs>${grads}<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter><filter id="soft"><feGaussianBlur stdDeviation="1.4"/></filter></defs>
      <rect width="${S}" height="${S}" rx="18" fill="#10131d"/>${baseSvg}${out.join('')}${center}`;
  };

  // ---------- 3D dice ----------
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const face = (n) => `<div class="face f${n}">${[...Array(9)].map((_, i) => `<i class="${PIPS[n].includes(i) ? 'p' : ''}"></i>`).join('')}</div>`;
  const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
  const showDie = (n, spin, done) => {
    const el = $('#cube'); if (!el) return done && done();
    const [rx, ry] = FACE_ROT[n] || [0, 0];
    if (spin) { cube.x += 720 + 360 * Math.floor(Math.random() * 2); cube.y += 720 + 360 * Math.floor(Math.random() * 2); }
    el.style.transition = spin ? 'transform 1s cubic-bezier(.2,.75,.25,1.05)' : 'none';
    el.style.transform = `rotateX(${cube.x + rx}deg) rotateY(${cube.y + ry}deg)`;
    if (spin) {
      LudoFx.rattle(); const w = $('#dieWrap'); if (w) w.classList.add('tumble');
      setTimeout(() => { const w2 = $('#dieWrap'); if (w2) w2.classList.remove('tumble'); LudoFx.land(); U.haptic('light'); done && done(); }, 1000);
    } else done && done();
  };

  // ---------- layout ----------
  v.innerHTML = `
    <div class="ludo-top"><button class="backbtn" id="lBack">${I('back', 26)}${t('games')}</button>
      <div class="ludo-acts"><button id="lInv" aria-label="${t('invite')}">${I('bell', 22)}</button><button id="lNew" aria-label="${t('newGame')}">${I('undo', 22)}</button></div></div>
    <div class="ludo-players" id="lp"></div>
    <div class="ludo-board"><svg viewBox="0 0 ${S} ${S}" id="lb">${boardSvg()}<g id="glowL"></g><g id="fx0"></g><g id="toks"></g><g id="fx"></g></svg><div class="ludo-pop" id="pop"></div></div>
    <div class="ludo-bottom">
      <div class="die-wrap" id="dieWrap"><div class="cube" id="cube">${[1, 6, 3, 4, 2, 5].map(face).join('')}</div><div class="die-shadow"></div></div>
      <div class="ludo-msg"><b id="lmsg"></b><div id="lsub"></div></div><button class="ubtn pass hidden" id="lAgain">${t('newGame')}</button>
    </div>
    <div class="ludo-score" id="lsc"></div>`;
  $('#lBack').onclick = () => U.go('games');
  $('#lInv').onclick = () => Games.invite('ludo');
  const again = () => { const w = Ludo.st.winner; Ludo.fresh(w ? Ludo.other(w) : null); U.send('ludo:state', Ludo.st); GameSync.put('ludo', Ludo.st); lastRollV = 0; render(); }; // who lost starts
  $('#lNew').onclick = async () => { if (Ludo.st.winner || (await U.ask(t('newGame') + '؟', t('yes'), false))) again(); };
  $('#lAgain').onclick = () => again();
  $('#dieWrap').onclick = () => roll();
  if (Ludo.st.dice) showDie(Ludo.st.dice, false);

  // ---------- drawing state ----------
  const noteText = (st) => {
    const mine = st.last ? st.last.uid === U.uid : st.turn === U.uid;
    return { captured: mine ? t('captured') : t('gotCaptured'), home: mine ? t('tokenHome') : t('theirHome'), six: mine ? t('sixAgain') : '', nomove: t('noMove'), three: t('threeSixes') }[st.note] || '';
  };
  const players = () => {
    const st = Ludo.st;
    $('#lp').innerHTML = Ludo.players().map((uid) => {
      const seat = LUDO.SEATS[Ludo.seatOf(uid)], on = st.turn === uid && !st.winner;
      const done = st.tok[uid].filter((p) => p === 56).length;
      return `<div class="lp ${on ? 'on' : ''}" style="--c:${seat.color}"><span class="lp-dot"></span><span class="grow">${uid === U.uid ? t('you') : h(U.partnerName())}</span><span class="lp-home">${'●'.repeat(done)}<span style="opacity:.25">${'●'.repeat(4 - done)}</span></span></div>`;
    }).join('');
    const seat = LUDO.SEATS[Ludo.seatOf(st.turn)], [r, c] = seat.name === 'red' ? [0, 0] : [9, 9];
    $('#glowL').innerHTML = st.winner ? '' : `<rect class="turnglow" x="${c * C + 3}" y="${r * C + 3}" width="${6 * C - 6}" height="${6 * C - 6}" rx="16" fill="none" stroke="${seat.color}" stroke-width="5" filter="url(#glow)"/>`;
  };
  const tokens = (st, mov = []) => {
    const g = $('#toks'); if (!g) return;
    const spots = {}, list = [];
    Ludo.players().forEach((uid) => st.tok[uid].forEach((pos, i) => {
      const rc = Ludo.cell(uid, i, pos), k = rc.join(','); spots[k] = (spots[k] || 0) + 1;
      list.push({ uid, i, rc, n: spots[k] - 1, can: uid === U.uid && mov.includes(i) });
    }));
    list.sort((a, b) => a.can - b.can); // movable ones on top
    g.innerHTML = list.map(({ uid, i, rc, n, can }) => {
      const seat = LUDO.SEATS[Ludo.seatOf(uid)];
      const off = n ? [[5, -4], [-5, 4], [5, 4]][(n - 1) % 3] : [0, 0];
      const p = xy(rc);
      return `<g class="tok ${can ? 'can' : ''}" id="t-${uid}-${i}" data-i="${can ? i : ''}" transform="translate(${p.x + off[0]} ${p.y + off[1]})">
        <ellipse class="sh" cx="0" cy="${C * 0.34}" rx="${C * 0.36}" ry="${C * 0.12}" fill="#000" opacity=".45" filter="url(#soft)"/>
        <g class="body">${can ? `<circle class="ring" r="${C * 0.6}" fill="none" stroke="${seat.color}" stroke-width="2.5"/>` : ''}
          <circle r="${C * 0.42}" fill="url(#tk-${seat.name})" stroke="rgba(255,255,255,.85)" stroke-width="2"/>
          <circle r="${C * 0.17}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.5"/></g></g>`;
    }).join('');
    $$('.tok.can', g).forEach((el) => (el.onclick = () => move(+el.dataset.i)));
    // where each movable token would land
    $('#fx0').innerHTML = mov.map((i) => { const pos = st.tok[U.uid][i], to = pos < 0 ? 0 : pos + st.dice; const p = xy(Ludo.cell(U.uid, i, to)); return `<circle class="target" cx="${p.x}" cy="${p.y}" r="${C * 0.32}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.5" stroke-dasharray="2 3"/>`; }).join('');
  };
  const render = () => {
    const st = Ludo.st, me = U.uid, myTurn = st.turn === me && !st.winner;
    const mov = myTurn && st.rolled && !busy && !rolling ? Ludo.movable(me) : [];
    players(); tokens(st, mov);
    let msg;
    if (st.winner) msg = st.winner === me ? t('youWin') + ' 🏆' : t('youLose');
    else if (myTurn) msg = st.rolled ? (mov.length ? t('pickToken') : t('noMove')) : t('yourRoll');
    else msg = t('theirRoll');
    $('#lmsg').textContent = msg;
    $('#lsub').textContent = st.winner ? '' : noteText(st); $('#lAgain').classList.toggle('hidden', !st.winner);
    const w = $('#dieWrap'); w.classList.toggle('go', myTurn && !st.rolled && !rolling && !busy); w.style.setProperty('--c', LUDO.SEATS[Ludo.seatOf(st.turn)].color);
    Games.scores('ludo').then((s) => { const e = $('#lsc'); if (e) e.innerHTML = `${t('you')} <b>${s.me}</b> <span>·</span> ${h(U.partnerName())} <b>${s.them}</b>`; });
  };

  // ---------- floating text, sparks, confetti ----------
  const pop = (txt, color) => { const el = $('#pop'); if (!el || !txt) return; el.textContent = txt; el.style.color = color || '#fff'; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); };
  const sparks = (rc, color) => {
    const fx = $('#fx'); if (!fx) return; const p = xy(rc);
    const parts = [...Array(14)].map((_, k) => { const a = (k / 14) * Math.PI * 2; return `<circle cx="${p.x}" cy="${p.y}" r="2.6" fill="${color}"><animate attributeName="cx" to="${p.x + Math.cos(a) * 34}" dur=".55s" fill="freeze"/><animate attributeName="cy" to="${p.y + Math.sin(a) * 34}" dur=".55s" fill="freeze"/><animate attributeName="opacity" to="0" dur=".55s" fill="freeze"/></circle>`; }).join('');
    const ring = `<circle cx="${p.x}" cy="${p.y}" r="4" fill="none" stroke="${color}" stroke-width="3"><animate attributeName="r" to="30" dur=".5s" fill="freeze"/><animate attributeName="opacity" to="0" dur=".5s" fill="freeze"/></circle>`;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.innerHTML = ring + parts; fx.appendChild(g); setTimeout(() => g.remove(), 700);
  };
  const confetti = () => {
    const cv = document.createElement('canvas'); cv.className = 'ludo-confetti'; document.body.appendChild(cv);
    const dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr);
    const cols = ['#ff5a5f', '#ffd23f', '#3ccf7a', '#4d9dff', '#ff7ae0', '#fff'];
    const P = [...Array(160)].map(() => ({ x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 14 - 4, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, c: cols[Math.floor(Math.random() * cols.length)], w: 6 + Math.random() * 6 }));
    const t0 = performance.now();
    const f = (now) => { x.clearRect(0, 0, innerWidth, innerHeight); P.forEach((p) => { p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); x.restore(); }); if (now - t0 < 3200) requestAnimationFrame(f); else cv.remove(); };
    requestAnimationFrame(f);
  };

  // ---------- token animations ----------
  const tween = (ms, fn) => new Promise((res) => { const t0 = performance.now(); const f = (now) => { const p = Math.min(1, (now - t0) / ms); fn(p); if (p < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  const setTok = (el, x, y, lift = 0, sx = 1, sy = 1, rot = 0) => {
    el.setAttribute('transform', `translate(${x} ${y})`);
    const b = el.querySelector('.body'), sh = el.querySelector('.sh');
    if (b) b.setAttribute('transform', `translate(0 ${-lift}) rotate(${rot}) scale(${sx} ${sy})`);
    if (sh) { const k = Math.max(0.4, 1 - lift / 40); sh.setAttribute('transform', `scale(${k})`); sh.setAttribute('opacity', 0.45 * k); }
  };
  const hopAlong = async (uid, i, cells) => {
    const el = $(`#t-${uid}-${i}`); if (!el) return;
    el.parentNode.appendChild(el); // above the others
    for (let k = 0; k < cells.length - 1; k++) {
      const a = xy(cells[k]), b = xy(cells[k + 1]);
      await tween(155, (p) => {
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const sq = p > 0.86 ? 1 - (p - 0.86) * 1.2 : 1;
        setTok(el, a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e, Math.sin(Math.PI * p) * 11, 2 - sq, sq);
      });
      LudoFx.hop(k);
    }
    const end = xy(cells[cells.length - 1]);
    await tween(120, (p) => setTok(el, end.x, end.y, 0, 1 + Math.sin(Math.PI * p) * 0.12, 1 - Math.sin(Math.PI * p) * 0.12));
  };
  const flyHome = async (uid, i, fromRc) => {
    const el = $(`#t-${uid}-${i}`); if (!el) return;
    const a = xy(fromRc), b = xy(Ludo.cell(uid, i, -1));
    el.parentNode.appendChild(el);
    await tween(650, (p) => { const e = 1 - Math.pow(1 - p, 3); setTok(el, a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e, Math.sin(Math.PI * p) * 46, 1, 1, p * 720); });
  };
  // play a move: show the board as it was, walk the token, then send captured tokens flying home
  const playMove = async (st) => {
    const m = st.last; if (!m) return render();
    busy = true;
    const before = JSON.parse(JSON.stringify(st));
    before.tok[m.uid][m.i] = m.from;
    (m.cap || []).forEach((c) => (before.tok[c.uid][c.j] = c.from));
    tokens(before, []); $('#fx0').innerHTML = '';
    const cells = m.from < 0 ? [Ludo.cell(m.uid, m.i, -1), Ludo.cell(m.uid, m.i, 0)] : [...Array(m.to - m.from + 1)].map((_, k) => Ludo.cell(m.uid, m.i, m.from + k));
    await hopAlong(m.uid, m.i, cells);
    const col = LUDO.SEATS[Ludo.seatOf(m.uid)].color;
    if (m.cap && m.cap.length) {
      sparks(Ludo.cell(m.uid, m.i, m.to), col); LudoFx.capture(); U.haptic('heavy');
      pop(m.uid === U.uid ? '😈' : '😤', col);
      await Promise.all(m.cap.map((c) => flyHome(c.uid, c.j, Ludo.cell(c.uid, c.j, c.from))));
    } else if (m.to === 56) { sparks([7, 7], '#ffd23f'); LudoFx.home(); pop('⭐'); }
    else if (st.note === 'six' && m.uid === U.uid) pop(plus(1, ' 🎲'), '#ffd23f');
    busy = false;
    if (st.winner) { confetti(); LudoFx.win(); pop(st.winner === U.uid ? '🏆' : '😅'); }
    render();
  };

  // ---------- turns ----------
  const push = (note) => { const st = Ludo.st; st.v = GameSync.ver(st); if (note !== undefined) st.note = note; Ludo.save(); U.send('ludo:state', st); GameSync.put('ludo', st); };
  const nextTurn = () => { const st = Ludo.st; st.turn = Ludo.other(st.turn); st.rolled = false; st.sixes = 0; };
  const roll = () => {
    const st = Ludo.st; if (st.turn !== U.uid || st.rolled || st.winner || rolling || busy) return;
    rolling = true; $('#dieWrap').classList.remove('go');
    const d = 1 + Math.floor(Math.random() * 6);
    st.rollV = Date.now(); lastRollV = st.rollV; st.dice = d; st.rolled = true; st.sixes = d === 6 ? st.sixes + 1 : 0; st.last = null;
    let note = '';
    if (st.sixes === 3) { note = 'three'; nextTurn(); }
    else if (!Ludo.movable(U.uid).length) note = 'nomove';
    push(note); // the partner sees the dice tumble at the same moment
    showDie(d, true, () => {
      rolling = false;
      if (note === 'nomove') { render(); return setTimeout(() => { if (Ludo.st.turn === U.uid && Ludo.st.rolled) { nextTurn(); push(''); render(); } }, 1200); }
      if (d === 6 && note !== 'three') pop('6!', '#ffd23f');
      render();
      const mv = Ludo.st.turn === U.uid && Ludo.st.rolled ? Ludo.movable(U.uid) : [];
      if (mv.length === 1) setTimeout(() => move(mv[0]), 500); // only one choice: it moves by itself
    });
  };
  const move = (i) => {
    const st = Ludo.st, me = U.uid, them = Ludo.other(me);
    if (st.turn !== me || !st.rolled || busy || rolling) return;
    const from = st.tok[me][i], d = st.dice;
    if (!Ludo.canMove(me, from, d)) return;
    const to = from < 0 ? 0 : from + d;
    st.tok[me][i] = to;
    let note = '', again = d === 6;
    const cap = [], a = Ludo.abs(me, to);
    if (a >= 0 && !LUDO.SAFE.includes(a)) st.tok[them].forEach((p, j) => { if (Ludo.abs(them, p) === a) { cap.push({ uid: them, j, from: p }); st.tok[them][j] = -1; } });
    if (cap.length) { note = 'captured'; again = true; }
    if (to === 56) { again = true; note = note || 'home'; }
    if (st.tok[me].every((p) => p === 56)) { st.winner = me; Games.record('ludo', me); }
    st.last = { uid: me, i, from, to, cap, v: Date.now() };
    if (!st.winner) { if (again && st.sixes < 3) st.rolled = false; else nextTurn(); }
    if (d !== 6 && again) st.sixes = 0;
    push(note || (d === 6 && !st.winner ? 'six' : ''));
    playMove(st);
  };

  // ---------- the partner's rolls and moves ----------
  const onState = (p) => {
    if (Ludo.st && p.v <= Ludo.st.v) return;
    const prev = Ludo.st; Ludo.st = p; Ludo.save();
    if (U.tab !== 'ludo') return;
    const newRoll = p.rollV && p.rollV !== lastRollV;
    const newMove = p.last && p.last.uid !== U.uid && (!prev || !prev.last || prev.last.v !== p.last.v);
    if (newRoll) { lastRollV = p.rollV; rolling = true; render(); showDie(p.dice, true, () => { rolling = false; if (newMove) playMove(p); else render(); }); }
    else if (newMove) playMove(p);
    else if (!busy) render();
  };
  const onHello = () => U.send('ludo:state', Ludo.st);
  U.on('ludo:state', onState); U.on('ludo:hello', onHello);
  render();
  const stop = GameSync.watch('ludo', (s) => good(s) && onState(s), v);
  U.onLeave(() => { stop(); document.body.classList.remove('ludo-on'); if (U.bars) U.bars(); U.off('ludo:state', onState); U.off('ludo:hello', onHello); });
  if (U.bars) U.bars(true);
  // the app was closed right after a roll with no move: the turn passes now instead of getting stuck
  const s0 = Ludo.st; if (s0.turn === U.uid && s0.rolled && !s0.winner && !Ludo.movable(U.uid).length) setTimeout(() => { if (Ludo.st === s0 && s0.rolled) { nextTurn(); push(''); render(); } }, 900);
};
