// Ludo for two: red (top-left) against yellow (bottom-right), played live between both phones.
const LUDO = (() => {
  // the 52 squares of the main track, clockwise from red's start; [row, col] on a 15x15 board
  const seg = (pts) => pts;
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
  const SEATS = [
    { name: 'red', color: '#ff3b30', start: 0, home: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], base: [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]] },
    { name: 'yellow', color: '#ffcc00', start: 26, home: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], base: [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]] },
  ];
  const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
  return { T, SEATS, SAFE, seg };
})();

const Ludo = (window.Ludo = {
  st: null,
  load() { try { this.st = JSON.parse(localStorage.getItem('us_ludo') || 'null'); } catch (e) {} },
  save() { try { localStorage.setItem('us_ludo', JSON.stringify(this.st)); } catch (e) {} },
  players() { const a = [U.uid, U.partner ? U.partner.id : 'x'].sort(); return a; }, // seat 0 = red, seat 1 = yellow
  fresh() {
    const [a, b] = this.players();
    this.st = { v: Date.now(), turn: a, dice: 0, rolled: false, sixes: 0, tok: { [a]: [-1, -1, -1, -1], [b]: [-1, -1, -1, -1] }, winner: null, last: null, note: '' };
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
U.on('ludo:hello', () => { if (U.tab !== 'ludo') { const s = localStorage.getItem('us_ludo'); if (s) U.send('ludo:state', JSON.parse(s)); } });

U.screens.ludo = (v) => {
  Ludo.load();
  if (!Ludo.st || !Ludo.st.tok || !Ludo.st.tok[U.uid]) Ludo.fresh();
  const DOTS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [0, 2], [2, 0], [2, 2]], 5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]], 6: [[0, 0], [0, 2], [1, 0], [1, 2], [2, 0], [2, 2]] };
  const dieSvg = (n) => `<svg viewBox="0 0 60 60" width="64" height="64"><rect x="3" y="3" width="54" height="54" rx="12" fill="#fff" stroke="rgba(0,0,0,.15)"/>${(DOTS[n] || []).map(([r, c]) => `<circle cx="${16 + c * 14}" cy="${16 + r * 14}" r="5" fill="#1c1c1e"/>`).join('')}</svg>`;
  let anim = null, rolling = false;

  const board = () => {
    const C = 24, S = C * 15, cells = [];
    const cellAt = (r, c, fill, extra = '') => `<rect x="${c * C}" y="${r * C}" width="${C}" height="${C}" fill="${fill}" stroke="rgba(0,0,0,.12)" stroke-width=".6" ${extra}/>`;
    LUDO.T.forEach(([r, c], i) => {
      const startOf = [0, 13, 26, 39].indexOf(i);
      const fill = startOf >= 0 ? ['#ff3b30', '#34c759', '#ffcc00', '#007aff'][startOf] + '99' : '#fff';
      cells.push(cellAt(r, c, fill));
      if ([8, 21, 34, 47].includes(i)) cells.push(`<text x="${c * C + C / 2}" y="${r * C + C / 2 + 5}" font-size="14" text-anchor="middle" fill="#8e8e93">★</text>`);
    });
    const homeCols = [[[7, 1], [7, 5], '#ff3b30'], [[1, 7], [5, 7], '#34c759'], [[7, 9], [7, 13], '#ffcc00'], [[9, 7], [13, 7], '#007aff']];
    homeCols.forEach(([[r1, c1], [r2, c2], col]) => { for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) cells.push(cellAt(r, c, col + 'bb')); });
    const bases = [[0, 0, '#ff3b30'], [0, 9, '#34c759'], [9, 9, '#ffcc00'], [9, 0, '#007aff']];
    const used = { '#ff3b30': 1, '#ffcc00': 1 };
    const baseSvg = bases.map(([r, c, col]) => `<rect x="${c * C}" y="${r * C}" width="${6 * C}" height="${6 * C}" rx="10" fill="${col}" opacity="${used[col] ? 1 : 0.25}"/><rect x="${c * C + C}" y="${r * C + C}" width="${4 * C}" height="${4 * C}" rx="8" fill="#fff" opacity=".92"/>`).join('');
    const center = `<polygon points="${6 * C},${6 * C} ${9 * C},${6 * C} ${7.5 * C},${7.5 * C}" fill="#34c759"/><polygon points="${9 * C},${6 * C} ${9 * C},${9 * C} ${7.5 * C},${7.5 * C}" fill="#ffcc00"/><polygon points="${9 * C},${9 * C} ${6 * C},${9 * C} ${7.5 * C},${7.5 * C}" fill="#007aff"/><polygon points="${6 * C},${9 * C} ${6 * C},${6 * C} ${7.5 * C},${7.5 * C}" fill="#ff3b30"/>`;
    return { C, S, svg: `<rect width="${S}" height="${S}" rx="14" fill="#f2f2f7"/>${baseSvg}${cells.join('')}${center}` };
  };
  const B = board();

  const draw = async () => {
    const st = Ludo.st, me = U.uid, them = Ludo.other(me);
    const myTurn = st.turn === me && !st.winner;
    const mySeat = LUDO.SEATS[Ludo.seatOf(me)], theirSeat = LUDO.SEATS[Ludo.seatOf(them)];
    const mov = myTurn && st.rolled ? Ludo.movable(me) : [];
    let msg;
    if (st.winner) msg = st.winner === me ? t('youWin') + ' 🏆' : t('youLose');
    else if (myTurn) msg = st.rolled ? (mov.length ? t('pickToken') : t('noMove')) : t('yourRoll');
    else msg = t('theirRoll');
    v.innerHTML = `${U.title(t('ludo'), 'games')}<div id="sc"></div>
      <div class="ludo-info"><span class="ludo-dot" style="background:${mySeat.color}"></span>${t('you')}<span class="muted" style="margin:0 6px">·</span><span class="ludo-dot" style="background:${theirSeat.color}"></span>${h(U.partnerName())}</div>
      <div class="ludo-board"><svg viewBox="0 0 ${B.S} ${B.S}" id="lb">${B.svg}<g id="toks"></g></svg></div>
      <div class="ludo-bar"><button class="ludo-die ${myTurn && !st.rolled ? 'go' : ''}" id="dice" ${myTurn && !st.rolled && !rolling ? '' : 'disabled'}>${st.dice ? dieSvg(st.dice) : '🎲'}</button>
        <div class="grow"><b>${msg}</b>${noteText(st) ? `<div class="muted" style="font-size:14px">${h(noteText(st))}</div>` : ''}</div></div>
      <div class="row"><button class="btn ghost" id="ng">${t('newGame')}</button><button class="btn ghost" id="iv">${t('invite')}</button></div>`;
    tokens(mov);
    $('#dice').onclick = roll;
    $('#ng').onclick = () => { if (!confirm(t('newGame') + '؟')) return; Ludo.fresh(); U.send('ludo:state', Ludo.st); draw(); };
    $('#iv').onclick = () => Games.invite('ludo');
    Games.scores('ludo').then((s) => { const e = $('#sc'); if (e) e.innerHTML = Games.scoreHtml(s); });
  };

  // tokens, with stacked ones fanned out a little; movable ones pulse and can be tapped
  const tokens = (mov, override) => {
    const g = $('#toks'); if (!g) return;
    const st = Ludo.st, C = B.C, spots = {};
    const list = [];
    Ludo.players().forEach((uid) => st.tok[uid].forEach((pos, i) => {
      let rc = Ludo.cell(uid, i, pos);
      if (override && override.uid === uid && override.i === i) rc = override.rc;
      const k = rc.join(','); spots[k] = (spots[k] || 0) + 1;
      list.push({ uid, i, pos, rc, n: spots[k] - 1 });
    }));
    g.innerHTML = list.map(({ uid, i, rc, n }) => {
      const S = LUDO.SEATS[Ludo.seatOf(uid)];
      const off = n ? [[4, -4], [-4, 4], [4, 4]][(n - 1) % 3] : [0, 0];
      const x = rc[1] * C + C / 2 + off[0], y = rc[0] * C + C / 2 + off[1];
      const can = uid === U.uid && mov.includes(i);
      return `<g class="ludo-tok ${can ? 'can' : ''}" data-i="${can ? i : ''}" transform="translate(${x} ${y})"><circle r="${C * 0.46}" fill="${S.color}" stroke="#fff" stroke-width="3"/><circle r="${C * 0.18}" fill="rgba(255,255,255,.55)"/>${can ? `<circle r="${C * 0.62}" fill="none" stroke="${S.color}" stroke-width="2" class="ring"/>` : ''}</g>`;
    }).join('');
    $$('.ludo-tok.can', g).forEach((el) => (el.onclick = () => move(+el.dataset.i)));
  };

  // what just happened, said from this phone's side
  const noteText = (st) => {
    const mine = st.last ? st.last.uid === U.uid : st.turn === U.uid;
    return { captured: mine ? t('captured') : t('gotCaptured'), home: mine ? t('tokenHome') : t('theirHome'), six: mine ? t('sixAgain') : '', nomove: t('noMove'), three: t('threeSixes') }[st.note] || '';
  };
  const push = (note) => { const st = Ludo.st; st.v = Date.now(); if (note !== undefined) st.note = note; Ludo.save(); U.send('ludo:state', st); };
  const nextTurn = () => { const st = Ludo.st; st.turn = Ludo.other(st.turn); st.rolled = false; st.sixes = 0; };

  const roll = () => {
    const st = Ludo.st; if (st.turn !== U.uid || st.rolled || st.winner || rolling) return;
    rolling = true; U.haptic('light');
    let k = 0; const el = $('#dice');
    const spin = setInterval(() => { if (el) el.innerHTML = dieSvg(1 + Math.floor(Math.random() * 6)); if (++k > 8) { clearInterval(spin); done(); } }, 70);
    const done = () => {
      rolling = false;
      const d = 1 + Math.floor(Math.random() * 6);
      st.dice = d; st.rolled = true; st.sixes = d === 6 ? st.sixes + 1 : 0;
      let note = '';
      if (st.sixes === 3) { note = 'three'; nextTurn(); st.dice = d; }
      else if (!Ludo.movable(U.uid).length) { note = 'nomove'; push(note); draw(); return setTimeout(() => { if (Ludo.st.turn === U.uid && Ludo.st.rolled) { nextTurn(); push(''); draw(); } }, 1300); }
      push(note); draw();
    };
  };

  const move = (i) => {
    const st = Ludo.st, me = U.uid, them = Ludo.other(me);
    if (st.turn !== me || !st.rolled || anim) return;
    const from = st.tok[me][i], d = st.dice;
    if (!Ludo.canMove(me, from, d)) return;
    const to = from < 0 ? 0 : from + d;
    st.tok[me][i] = to;
    let note = '', again = d === 6;
    const a = Ludo.abs(me, to);
    if (a >= 0 && !LUDO.SAFE.includes(a)) {
      st.tok[them].forEach((p, j) => { if (Ludo.abs(them, p) === a) { st.tok[them][j] = -1; note = 'captured'; again = true; } });
    }
    if (to === 56) { again = true; note = note || 'home'; U.burst('⭐'); }
    if (st.tok[me].every((p) => p === 56)) { st.winner = me; Games.record('ludo', me); U.burst('🏆'); }
    st.last = { uid: me, i, from, to, v: Date.now() };
    if (!st.winner) { if (again && st.sixes < 3) { st.rolled = false; } else nextTurn(); }
    if (d !== 6 && again) st.sixes = 0;
    push(note || (d === 6 && !st.winner ? 'six' : ''));
    animate(st.last, () => draw());
  };

  // walk the token square by square
  const animate = (m, then) => {
    if (!m) return then();
    const path = [];
    if (m.from < 0) path.push(Ludo.cell(m.uid, m.i, 0));
    else for (let p = m.from + 1; p <= m.to; p++) path.push(Ludo.cell(m.uid, m.i, p));
    let k = 0;
    anim = setInterval(() => {
      if (k >= path.length) { clearInterval(anim); anim = null; U.beep(700, 60); return then(); }
      tokens([], { uid: m.uid, i: m.i, rc: path[k++] }); U.beep(520 + k * 25, 40);
    }, 140);
  };

  const onState = (p) => {
    if (Ludo.st && p.v <= Ludo.st.v) return;
    const prev = Ludo.st; Ludo.st = p; Ludo.save();
    if (U.tab !== 'ludo') return;
    const m = p.last;
    if (m && m.uid !== U.uid && (!prev || !prev.last || prev.last.v !== m.v)) {
      // show their token walking from where it was
      const shown = JSON.parse(JSON.stringify(p)); shown.tok[m.uid][m.i] = m.from;
      Ludo.st = shown; animate(m, () => { Ludo.st = p; if (p.note === 'captured') { U.haptic('heavy'); U.burst('😤'); } draw(); });
    } else draw();
  };
  const onHello = () => U.send('ludo:state', Ludo.st);
  U.on('ludo:state', onState); U.on('ludo:hello', onHello);
  U.send('ludo:hello');
  U.onLeave(() => { U.off('ludo:state', onState); U.off('ludo:hello', onHello); if (anim) clearInterval(anim); anim = null; });
  draw();
};
