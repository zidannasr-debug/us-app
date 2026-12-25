// UNO for two, played live between both phones. Dark table, flying cards, colour picker, UNO call and catch.
const UNO_COL = { r: '#ff5a5f', y: '#ffd23f', g: '#3ccf7a', b: '#4d9dff' };
const UNO_SYM = { s: '⊘', r: '⇄', d2: '+2', w: '', w4: '+4' };

const Uno = (window.Uno = {
  st: null,
  load() { try { this.st = JSON.parse(localStorage.getItem('us_uno') || 'null'); } catch (e) {} },
  save() { try { localStorage.setItem('us_uno', JSON.stringify(this.st)); } catch (e) {} },
  players() { return [U.uid, U.partner ? U.partner.id : 'x'].sort(); },
  other(uid) { return this.players().find((x) => x !== uid); },
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  newDeck() {
    const d = []; let id = 0;
    for (const c of 'rygb') {
      d.push({ id: id++, c, v: '0' });
      for (let k = 0; k < 2; k++) { for (let n = 1; n <= 9; n++) d.push({ id: id++, c, v: String(n) }); ['s', 'r', 'd2'].forEach((v) => d.push({ id: id++, c, v })); }
    }
    for (let k = 0; k < 4; k++) { d.push({ id: id++, c: 'w', v: 'w' }); d.push({ id: id++, c: 'w', v: 'w4' }); }
    return this.shuffle(d);
  },
  fresh(starter) {
    const [a, b] = this.players(), deck = this.newDeck(), hands = { [a]: [], [b]: [] };
    for (let k = 0; k < 7; k++) { hands[a].push(deck.pop()); hands[b].push(deck.pop()); }
    let top; do { top = deck.pop(); if (!/^\d$/.test(top.v)) { deck.unshift(top); top = null; } } while (!top); // start on a number
    this.st = { v: GameSync.ver(this.st), deck, discard: [top], hands, color: top.c, turn: starter || a, drawn: null, uno: {}, uncalled: null, winner: null, last: null };
    this.save();
  },
  top() { const d = this.st.discard; return d[d.length - 1]; },
  canPlay(card) { const t = this.top(); return card.c === 'w' || card.c === this.st.color || card.v === t.v; },
  take(n, uid) {
    const st = this.st;
    for (let k = 0; k < n; k++) {
      if (!st.deck.length) { const top = st.discard.pop(); st.deck = this.shuffle(st.discard.map((c) => ({ id: c.id, c: c.v === 'w' || c.v === 'w4' ? 'w' : c.c, v: c.v }))); st.discard = [top]; }
      if (!st.deck.length) break;
      st.hands[uid].push(st.deck.pop());
    }
  },
});

U.on('uno:state', (p) => { if (U.tab !== 'uno') { let cur = null; try { cur = JSON.parse(localStorage.getItem('us_uno') || 'null'); } catch (e) {} if (!cur || p.v > cur.v) try { localStorage.setItem('us_uno', JSON.stringify(p)); } catch (e) {} } });
U.on('uno:hello', () => { if (U.tab !== 'uno') { try { const s = localStorage.getItem('us_uno'); if (s) U.send('uno:state', JSON.parse(s)); } catch (e) {} } });

const LF = () => (typeof LudoFx !== 'undefined' ? LudoFx : null);
const UnoFx = {
  swish() { const f = LF(); if (f) f.noise(0.12, 3500, 0.35); },
  draw() { const f = LF(); if (f) f.noise(0.09, 1800, 0.3); },
  shout() { const x = LF(); if (x) [784, 988, 1175].forEach((f, i) => setTimeout(() => x.tone(f, f * 1.02, 0.16, 0.08, 'square'), i * 80)); },
  bad() { const f = LF(); if (f) f.tone(400, 140, 0.35, 0.08, 'sawtooth'); },
  win() { const f = LF(); if (f) f.win(); },
};

U.screens.uno = async (v) => {
  Uno.load();
  const good = (s) => !!(s && s.hands && Uno.players().every((id) => s.hands[id]) && s.discard && s.discard.length);
  if (!good(Uno.st)) { const s = await GameSync.get('uno'); if (!v.isConnected) return; if (good(s)) Uno.st = s; else { Uno.fresh(); GameSync.put('uno', Uno.st); U.send('uno:state', Uno.st); } }
  v.className = 'screen ludo-dark noscroll uno-screen';
  document.body.classList.add('ludo-on');
  let busy = false, prev = JSON.parse(JSON.stringify(Uno.st));

  const cardHtml = (c, extra = '') => {
    if (!c) return '';
    const wild = c.c === 'w', sym = UNO_SYM[c.v] !== undefined ? UNO_SYM[c.v] : c.v;
    const big = wild && c.v === 'w' ? '<span class="wheel"><i></i><i></i><i></i><i></i></span>' : `<span class="big">${sym}</span>`;
    return `<div class="ucard ${wild ? 'wild' : 'c-' + c.c} ${extra}" data-id="${c.id}" style="--cc:${wild ? '#1c1f2b' : UNO_COL[c.c]}"><span class="corner tl">${sym || '✦'}</span><span class="oval">${big}</span><span class="corner br">${sym || '✦'}</span></div>`;
  };
  const backHtml = (extra = '') => `<div class="ucard back ${extra}"><span class="oval"><span class="logo">Us</span></span></div>`;

  v.innerHTML = `
    <div class="ludo-top"><button class="backbtn" id="uBack">${I('back', 26)}${t('games')}</button>
      <div class="ludo-acts"><button id="uInv" aria-label="${t('invite')}">${I('bell', 22)}</button><button id="uNew" aria-label="${t('newGame')}">${I('undo', 22)}</button></div></div>
    <div class="uno-opp"><div class="lp" id="oppPill"></div><div class="opp-hand" id="opp"></div></div>
    <div class="uno-table">
      <div class="pile deck" id="deck"></div>
      <div class="pile discard" id="disc"></div>
      <div class="uno-pop" id="upop"></div>
    </div>
    <div class="uno-status"><b id="umsg"></b><div class="uno-btns"><button class="ubtn catch hidden" id="uCatch"></button><button class="ubtn pass hidden" id="uPass">${t('unoPass')}</button><button class="ubtn shout hidden" id="uUno">${t('unoCall')}</button><button class="ubtn pass hidden" id="uAgain">${t('newGame')}</button></div></div>
    <div class="my-hand" id="mine"></div>
    <div class="ludo-score" id="usc" style="margin-top:6px"></div>`;
  $('#uBack').onclick = () => U.go('games');
  $('#uInv').onclick = () => Games.invite('uno');
  const again = () => { Uno.fresh(Uno.other(Uno.st.turn)); push(); prev = JSON.parse(JSON.stringify(Uno.st)); render(); };
  $('#uNew').onclick = async () => { if (Uno.st.winner || (await U.ask(t('newGame') + '؟', t('yes'), false))) again(); };
  $('#uAgain').onclick = again;

  // ---------- drawing ----------
  const render = (anim) => {
    const st = Uno.st, me = U.uid, them = Uno.other(me), myTurn = st.turn === me && !st.winner;
    const before = anim ? snapshot() : null;
    const hand = st.hands[me], oh = st.hands[them] || [];
    // opponent
    $('#oppPill').className = 'lp' + (st.turn === them && !st.winner ? ' on' : ''); $('#oppPill').style.setProperty('--c', '#ff7ae0');
    $('#oppPill').innerHTML = `<span class="lp-dot"></span><span class="grow">${h(U.partnerName())}</span><span class="cnt">${oh.length}</span>${oh.length === 1 ? '<span class="uno-badge">UNO</span>' : ''}`;
    $('#opp').innerHTML = oh.map((_, i) => backHtml('sm')).join('');
    $('#opp').style.setProperty('--n', oh.length);
    // piles
    $('#deck').innerHTML = backHtml('d3') + backHtml('d2') + backHtml(`d1 ${myTurn && !st.drawn ? 'can' : ''}`);
    const d = st.discard, under = d.slice(-3, -1);
    $('#disc').innerHTML = under.map((c, i) => cardHtml(c, 'under u' + i)).join('') + cardHtml(d[d.length - 1], 'topc');
    $('#disc').style.setProperty('--glow', UNO_COL[st.color] || '#fff');
    // my hand
    const playable = myTurn ? hand.filter((c) => (st.drawn == null || c.id === st.drawn) && Uno.canPlay(c)).map((c) => c.id) : [];
    $('#mine').innerHTML = hand.map((c) => cardHtml(c, playable.includes(c.id) ? 'can' : myTurn ? 'dim' : '')).join('');
    $('#mine').style.setProperty('--n', hand.length);
    $$('#mine .ucard.can').forEach((el) => (el.onclick = () => play(+el.dataset.id)));
    $('#deck').onclick = () => draw();
    // status + buttons
    let msg;
    if (st.winner) msg = st.winner === me ? t('youWin') + ' 🏆' : t('youLose');
    else if (myTurn) msg = st.drawn != null ? t('unoDrewPlay') : playable.length ? t('unoYourTurn') : t('unoMustDraw');
    else msg = t('theirRoll');
    $('#umsg').textContent = msg;
    $('#uPass').classList.toggle('hidden', !(myTurn && st.drawn != null)); $('#uAgain').classList.toggle('hidden', !st.winner);
    $('#uUno').classList.toggle('hidden', !(myTurn && hand.length === 2 && playable.length && !st.uno[me]));
    $('#uCatch').classList.toggle('hidden', !(st.uncalled === them && !st.winner));
    $('#uCatch').textContent = t('unoCatch');
    Games.scores('uno').then((s) => { const e = $('#usc'); if (e) e.innerHTML = `${t('you')} <b>${s.me}</b> <span>·</span> ${h(U.partnerName())} <b>${s.them}</b>`; });
    if (anim) animateFrom(before, anim);
  };

  // ---------- animations (FLIP: measure, re-draw, fly from the old place) ----------
  const rectOf = (el) => (el ? el.getBoundingClientRect() : null);
  const snapshot = () => {
    const mine = {}; $$('#mine .ucard').forEach((el) => (mine[el.dataset.id] = rectOf(el)));
    return { mine, deck: rectOf($('#deck .d1')), opp: rectOf($('#opp')) || rectOf($('#oppPill')), disc: rectOf($('#disc .topc')), oppCount: $$('#opp .ucard').length };
  };
  const fly = (html, from, to, opts = {}) => new Promise((res) => {
    if (!from || !to) return res();
    const el = document.createElement('div'); el.className = 'uno-flyer'; el.innerHTML = html; document.body.appendChild(el);
    const c = el.firstElementChild; c.style.width = to.width + 'px'; c.style.height = to.height + 'px';
    const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2), s = from.width / to.width;
    el.style.left = to.left + 'px'; el.style.top = to.top + 'px';
    const a = el.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(${opts.r0 || 0}deg) ${opts.flip ? 'rotateY(180deg)' : ''}` },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 40}px) scale(${(s + 1) / 2 * 1.08}) rotate(${(opts.r1 || 0) / 2}deg) ${opts.flip ? 'rotateY(90deg)' : ''}`, offset: 0.5 },
      { transform: `translate(0, 0) scale(1) rotate(${opts.r1 || 0}deg)` },
    ], { duration: opts.ms || 420, easing: 'cubic-bezier(.25,.8,.3,1)', delay: opts.delay || 0, fill: 'backwards' });
    a.onfinish = () => { el.remove(); res(); };
  });
  const animateFrom = async (b, how) => {
    busy = true;
    const jobs = [];
    const topEl = $('#disc .topc'), topId = topEl && topEl.dataset.id;
    // a card went onto the pile: from my hand, or from theirs
    if (how.played && topEl) {
      const src = b.mine[topId] || b.opp;
      topEl.style.visibility = 'hidden';
      jobs.push(fly(topEl.outerHTML.replace('visibility: hidden;', ''), src, rectOf(topEl), { r0: b.mine[topId] ? 0 : 180, r1: -6 + Math.random() * 12, flip: !b.mine[topId], ms: 480 }).then(() => { topEl.style.visibility = ''; UnoFx.swish(); }));
    }
    // my new cards come from the deck one by one
    let k = 0;
    $$('#mine .ucard').forEach((el) => {
      const id = el.dataset.id;
      if (b.mine[id]) { // slide to the new place
        const o = b.mine[id], n = rectOf(el), dx = o.left - n.left;
        if (Math.abs(dx) > 1) el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
      } else {
        el.style.visibility = 'hidden';
        jobs.push(fly(el.outerHTML.replace('visibility: hidden;', ''), b.deck, rectOf(el), { flip: true, delay: 140 * k++, ms: 420 }).then(() => { el.style.visibility = ''; UnoFx.draw(); }));
      }
    });
    // their new cards fly from the deck to their side
    const nOpp = $$('#opp .ucard').length, extra = nOpp - b.oppCount;
    for (let i = 0; i < extra; i++) { const target = $$('#opp .ucard')[nOpp - 1 - i]; jobs.push(fly(backHtml(), b.deck, rectOf(target), { delay: 140 * i, ms: 400 }).then(() => UnoFx.draw())); }
    await Promise.all(jobs);
    busy = false;
  };
  const pop = (txt, color) => { const el = $('#upop'); if (!el || !txt) return; el.textContent = txt; el.style.color = color || '#fff'; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); };
  const effects = (st) => {
    const l = st.last; if (!l) return;
    const mine = l.uid === U.uid;
    if (l.type === 'play') {
      const c = l.card, col = UNO_COL[st.color];
      if (c.v === 'd2') pop(plus(2), col); else if (c.v === 'w4') pop(plus(4, ' 🌈'), col); else if (c.v === 's') pop('⊘', col); else if (c.v === 'r') pop('⇄', col); else if (c.v === 'w') pop('🌈', col);
      if (c.v === 'd2' || c.v === 'w4') { U.haptic(mine ? 'light' : 'heavy'); if (!mine) UnoFx.bad(); }
    }
    if (l.type === 'uno') { pop('UNO!', '#ff5a5f'); UnoFx.shout(); }
    if (l.type === 'catch') { pop(mine ? t('unoCaughtThem') : t('unoCaught'), '#ffd23f'); UnoFx.bad(); U.haptic('heavy'); }
    if (st.winner) { unoConfetti(); UnoFx.win(); pop(st.winner === U.uid ? '🏆' : '😅'); }
  };

  // ---------- moves ----------
  const push = () => { const st = Uno.st; st.v = GameSync.ver(st); Uno.save(); U.send('uno:state', st); GameSync.put('uno', st); };
  const after = (how) => { push(); effects(Uno.st); render(how); prev = JSON.parse(JSON.stringify(Uno.st)); };
  const play = (id, chosen) => {
    const st = Uno.st, me = U.uid, them = Uno.other(me);
    if (st.turn !== me || st.winner || busy) return;
    const hand = st.hands[me], card = hand.find((c) => c.id === id);
    if (!card || !Uno.canPlay(card) || (st.drawn != null && st.drawn !== id)) return;
    if (card.c === 'w' && !chosen) return pickColor((c) => play(id, c));
    hand.splice(hand.indexOf(card), 1);
    st.discard.push(card); st.color = card.c === 'w' ? chosen : card.c; st.drawn = null;
    if (st.uncalled) st.uncalled = null; // the chance to catch is over
    if (hand.length === 1 && !st.uno[me]) st.uncalled = me;
    if (hand.length !== 1) st.uno[me] = false;
    let again = false;
    if (card.v === 's' || card.v === 'r') again = true;
    if (card.v === 'd2') { Uno.take(2, them); again = true; st.uno[them] = false; }
    if (card.v === 'w4') { Uno.take(4, them); again = true; st.uno[them] = false; }
    if (!hand.length) { st.winner = me; Games.record('uno', me); }
    else if (!again) st.turn = them;
    st.last = { uid: me, type: 'play', card, v: Date.now() };
    after({ played: true });
  };
  const draw = () => {
    const st = Uno.st, me = U.uid;
    if (st.turn !== me || st.winner || busy || st.drawn != null) return;
    Uno.take(1, me);
    const c = st.hands[me][st.hands[me].length - 1];
    st.uno[me] = false;
    if (c && Uno.canPlay(c)) st.drawn = c.id; else st.turn = Uno.other(me);
    st.last = { uid: me, type: 'draw', v: Date.now() };
    after({ drew: true });
  };
  const pass = () => { const st = Uno.st; if (st.turn !== U.uid || st.drawn == null || busy) return; st.drawn = null; st.turn = Uno.other(U.uid); st.last = { uid: U.uid, type: 'pass', v: Date.now() }; after({}); };
  const callUno = () => { const st = Uno.st; st.uno[U.uid] = true; st.last = { uid: U.uid, type: 'uno', v: Date.now() }; after({}); };
  const catchThem = () => { const st = Uno.st, them = Uno.other(U.uid); if (st.uncalled !== them) return; Uno.take(2, them); st.uncalled = null; st.last = { uid: U.uid, type: 'catch', v: Date.now() }; after({}); };
  $('#uPass').onclick = pass; $('#uUno').onclick = callUno; $('#uCatch').onclick = catchThem;

  const pickColor = (done) => {
    const el = document.createElement('div'); el.className = 'uno-pick';
    el.innerHTML = `<div class="box"><b>${t('unoPick')}</b><div class="wheel4">${Object.entries(UNO_COL).map(([k, c]) => `<button data-c="${k}" style="background:${c}"></button>`).join('')}</div></div>`;
    document.body.appendChild(el);
    $$('[data-c]', el).forEach((b) => (b.onclick = () => { el.remove(); done(b.dataset.c); }));
    el.onclick = (e) => { if (e.target === el) el.remove(); };
  };

  // ---------- the partner's moves ----------
  const onState = (p) => {
    if (Uno.st && p.v <= Uno.st.v) return;
    Uno.st = p; Uno.save();
    if (U.tab !== 'uno') return;
    const played = p.discard[p.discard.length - 1].id !== prev.discard[prev.discard.length - 1].id;
    effects(p); render({ played }); prev = JSON.parse(JSON.stringify(p));
  };
  const onHello = () => U.send('uno:state', Uno.st);
  U.on('uno:state', onState); U.on('uno:hello', onHello);
  render();
  const stop = GameSync.watch('uno', (s) => good(s) && onState(s), v);
  U.onLeave(() => { stop(); document.body.classList.remove('ludo-on'); if (U.bars) U.bars(); $$('.uno-pick').forEach((x) => x.remove()); U.off('uno:state', onState); U.off('uno:hello', onHello); });
  if (U.bars) U.bars(true);
};

function unoConfetti() {
  const cv = document.createElement('canvas'); cv.className = 'ludo-confetti'; document.body.appendChild(cv);
  const dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr);
  const cols = Object.values(UNO_COL).concat(['#fff', '#ff7ae0']);
  const P = [...Array(160)].map(() => ({ x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 14 - 4, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, c: cols[Math.floor(Math.random() * cols.length)], w: 6 + Math.random() * 6 }));
  const t0 = performance.now();
  const f = (now) => { x.clearRect(0, 0, innerWidth, innerHeight); P.forEach((p) => { p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); x.restore(); }); if (now - t0 < 3200) requestAnimationFrame(f); else cv.remove(); };
  requestAnimationFrame(f);
}
