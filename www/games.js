// Games: XO, rock-paper-scissors, question of the day, how well do you know me
const Games = (window.Games = {
  last: {},
  async scores(game) {
    const { data, error } = await U.sb.from('scores').select('winner').eq('game', game);
    if (error) return this.last[game] || { me: 0, them: 0, draw: 0 };
    const s = { me: 0, them: 0, draw: 0 };
    (data || []).forEach((r) => (r.winner === U.uid ? s.me++ : r.winner ? s.them++ : s.draw++));
    return (this.last[game] = s);
  },
  // the score card shows the last known numbers at once, then the fresh ones
  card(el, game) { if (!el) return; el.innerHTML = this.scoreHtml(this.last[game] || { me: 0, them: 0, draw: 0 }); this.scores(game).then((s) => { if (el.isConnected) el.innerHTML = this.scoreHtml(s); }); },
  scoreHtml(s) { return `<div class="card score"><div><div class="muted">${t('you')}</div><b style="color:var(--blue)">${s.me}</b></div><div><div class="muted">${t('draw')}</div><b>${s.draw}</b></div><div><div class="muted">${h(U.partnerName())}</div><b style="color:var(--pink)">${s.them}</b></div></div>`; },
  record(game, winner) { return U.sb.from('scores').insert({ game, winner }).then((r) => r); }, // .then() makes the query actually run
  invite(game) { U.send('game:invite', { game }); if (!U.online) U.push('game'); U.toast(t('inviteSent')); },
});

// a turn-by-turn game lives on both phones and in the database, so a move isn't lost when the other phone is closed:
// you can play your turn now and they play theirs in an hour
const GameSync = (window.GameSync = {
  // the number that says which state is newer. It always grows, even if one phone's clock is ahead of the other's
  ver(old) { return Math.max(Date.now(), ((old && old.v) || 0) + 1); },
  put(game, st) { return U.setSetting('game:' + game, JSON.stringify(st)).then(() => {}, () => {}); },
  async get(game) { try { return await U.getJson('game:' + game, null); } catch (e) { return null; } },
  // newest state on opening the game and every time the app or the connection comes back
  watch(game, onState, v) {
    const pull = async () => { U.send(game + ':hello'); const s = await this.get(game); if (s && v.isConnected) onState(s); };
    const live = (p) => { if (p.new && p.new.key === 'game:' + game) try { onState(JSON.parse(p.new.value)); } catch (e) {} };
    U.on('resume', pull); U.on('connected', pull); U.on('db:settings', live); pull();
    return () => { U.off('resume', pull); U.off('connected', pull); U.off('db:settings', live); };
  },
});

// an invite shows as a banner with "let's go" / "later"
U.on('game:invite', (p) => {
  const names = { xo: t('xo'), rps: t('rps'), draw: t('drawTogether'), ludo: t('ludo'), uno: t('uno') };
  if (!names[p.game]) return;
  if (U.tab === p.game) return U.toast(t('inviteHere'), 3000);
  const old = $('#invite'); if (old) old.remove();
  const el = document.createElement('div'); el.id = 'invite';
  el.innerHTML = `<div class="inv-ic">🎮</div><div class="grow"><b>${h(U.partnerName())}</b><div>${t('inviteMsg')} <b>${h(names[p.game] || '')}</b></div></div>
    <button class="btn small" id="invGo">${t('letsGo')}</button><button class="inv-x" id="invNo">${I('x', 16)}</button>`;
  document.body.appendChild(el);
  U.haptic('light'); U.beep(660, 120); setTimeout(() => U.beep(880, 160), 140);
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  $('#invGo', el).onclick = () => { close(); U.go(p.game); };
  $('#invNo', el).onclick = close;
  setTimeout(close, 15000);
});

// ================= HUB =================
U.screens.games = (v) => {
  const g = [['uno', 'cards', 'red', t('uno')], ['ludo', 'dice', 'indigo', t('ludo')], ['draw', 'brush', 'pink', t('drawTogether')], ['xo', 'grid', 'orange', t('xo')], ['rps', 'scissors', 'red', t('rps')], ['daily', 'bubbleQ', 'teal', t('daily')], ['quiz', 'brain', 'purple', t('quiz')]];
  v.innerHTML = `${U.title(t('games'), 'more')}<div class="group">${g.map(([k, ic, col, l]) => `<button class="cell" data-k="${k}"><span class="sq" style="background:var(--${col})">${I(ic)}</span><span class="grow">${l}</span>${window.News ? News.mark(k) : ''}${I('chevron', 18, 'chev')}</button>`).join('')}</div>`;
  $$('.cell', v).forEach((b) => (b.onclick = () => { if (!U.partner) U.toast(t('noPartner'), 3000); U.go(b.dataset.k); }));
};

// ================= XO =================
const XO = {
  st: null,
  load() { try { this.st = JSON.parse(localStorage.getItem('us_xo')); } catch (e) {} return !!(this.st && this.st.b); },
  save() { localStorage.setItem('us_xo', JSON.stringify(this.st)); },
  fresh(starter) { this.st = { b: Array(9).fill(''), x: starter, turn: starter, v: GameSync.ver(this.st), over: false }; this.save(); },
  win(b) {
    const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    for (const l of L) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]) return { s: b[l[0]], l };
    return b.every((c) => c) ? { s: 'draw', l: [] } : null;
  },
};
U.screens.xo = async (v) => {
  if (!XO.load()) { const s = await GameSync.get('xo'); if (!v.isConnected) return; if (s && s.b) XO.st = s; else { XO.fresh([U.uid, U.partner ? U.partner.id : U.uid].sort()[0]); XO.st.v = 1; } }
  const draw = () => {
    const st = XO.st, w = XO.win(st.b), mySym = st.x === U.uid ? 'X' : 'O';
    const msg = w ? (w.s === 'draw' ? t('draw') : w.s === mySym ? t('youWin') : t('youLose')) : st.turn === U.uid ? t('yourTurn') : t('theirTurn');
    v.innerHTML = `${U.title(t('xo'), 'games')}<div id="sc"></div><div class="center" style="font-size:18px;margin-top:12px"><b>${msg}</b> <span class="muted">(${t('you')}: ${mySym})</span></div>
      <div class="xo">${st.b.map((c, i) => `<button data-i="${i}" class="${w && w.l.includes(i) ? 'win' : ''}" style="color:${c === 'X' ? 'var(--blue)' : 'var(--pink)'}">${c}</button>`).join('')}</div>
      <div class="row pair"><button class="btn ghost" id="ng">${t('newGame')}</button><button class="btn ghost" id="iv">${t('invite')}</button></div>`;
    Games.card($('#sc', v), 'xo');
    $$('.xo button', v).forEach((b) => (b.onclick = () => {
      const i = +b.dataset.i;
      if (XO.win(st.b) || st.b[i] || st.turn !== U.uid) return;
      st.b[i] = mySym; st.turn = U.partner ? U.partner.id : U.uid; st.v = GameSync.ver(st); XO.save();
      const w2 = XO.win(st.b);
      if (w2 && !st.over) { st.over = true; XO.save(); Games.record('xo', w2.s === 'draw' ? null : U.uid).then(() => v.isConnected && Games.card($('#sc', v), 'xo')); if (w2.s !== 'draw') U.burst('🎉'); }
      U.send('xo:state', st); GameSync.put('xo', st);
      draw();
    }));
    $('#ng').onclick = () => { XO.fresh(st.x === U.uid && U.partner ? U.partner.id : U.uid); U.send('xo:state', XO.st); GameSync.put('xo', XO.st); draw(); };
    $('#iv').onclick = () => Games.invite('xo');
  };
  const onState = (p) => { if (!XO.st || p.v > XO.st.v) { XO.st = p; XO.save(); if (U.tab === 'xo') draw(); } };
  const onHello = () => U.send('xo:state', XO.st);
  U.on('xo:state', onState); U.on('xo:hello', onHello);
  draw();
  const stop = GameSync.watch('xo', onState, v);
  U.onLeave(() => { stop(); U.off('xo:state', onState); U.off('xo:hello', onHello); }, v);
};
U.on('xo:state', (p) => { if (U.tab !== 'xo') { let cur = null; try { cur = JSON.parse(localStorage.getItem('us_xo')); } catch (e) {} if (!cur || p.v > cur.v) localStorage.setItem('us_xo', JSON.stringify(p)); } });
U.on('xo:hello', () => { if (U.tab !== 'xo') { const s = localStorage.getItem('us_xo'); if (s) U.send('xo:state', JSON.parse(s)); } });

// ================= ROCK PAPER SCISSORS =================
U.screens.rps = async (v) => {
  const P = { r: ['✊', t('rock')], p: ['✋', t('paper')], s: ['✌️', t('scissors')] };
  let mine = null, theirReady = false, theirs = null, done = false;
  const beats = { r: 's', p: 'r', s: 'p' };
  const draw = () => {
    let msg = mine ? (theirReady ? '' : t('waitChoice')) : t('choose');
    let res = '';
    if (mine && theirs) {
      const r = mine === theirs ? 'draw' : beats[mine] === theirs ? 'win' : 'lose';
      msg = r === 'draw' ? t('draw') : r === 'win' ? t('youWin') : t('youLose');
      res = `<div class="center" style="font-size:64px;margin:10px 0">${P[mine][0]} <span class="muted" style="font-size:24px">vs</span> ${P[theirs][0]}</div>`;
      if (!done) { done = true; if (r === 'win') { Games.record('rps', U.uid); U.burst('🎉'); } if (r === 'draw' && U.uid < (U.partner ? U.partner.id : '')) Games.record('rps', null); }
    }
    v.innerHTML = `${U.title(t('rps'), 'games')}<div id="sc"></div><div class="center" style="font-size:18px;margin-top:14px"><b>${msg}</b></div>${res}
      ${!theirs ? `<div class="rps">${Object.entries(P).map(([k, [e]]) => `<button data-k="${k}" class="${mine === k ? 'sel' : ''}">${e}</button>`).join('')}</div>` : ''}
      <div class="row pair" style="margin-top:12px"><button class="btn ghost" id="ng">${t('newGame')}</button><button class="btn ghost" id="iv">${t('invite')}</button></div>`;
    Games.card($('#sc', v), 'rps');
    $$('.rps button', v).forEach((b) => (b.onclick = () => { if (mine) return; mine = b.dataset.k; U.send('rps:ready'); if (theirReady) U.send('rps:reveal', { k: mine }); draw(); }));
    $('#ng').onclick = () => { reset(); U.send('rps:new'); draw(); };
    $('#iv').onclick = () => Games.invite('rps');
  };
  const reset = () => { mine = null; theirReady = false; theirs = null; done = false; };
  const onReady = () => { theirReady = true; if (mine) U.send('rps:reveal', { k: mine }); draw(); };
  const onReveal = (p) => { theirReady = true; theirs = p.k; if (mine && !p.back) U.send('rps:reveal', { k: mine, back: true }); draw(); };
  const onNew = () => { reset(); draw(); };
  const onHello = () => { if (mine && !theirs) U.send('rps:ready'); }; // they opened the game after I chose
  U.on('rps:ready', onReady); U.on('rps:reveal', onReveal); U.on('rps:new', onNew); U.on('rps:hello', onHello);
  U.onLeave(() => { U.off('rps:ready', onReady); U.off('rps:reveal', onReveal); U.off('rps:new', onNew); U.off('rps:hello', onHello); }, v);
  draw(); U.send('rps:hello');
};

// ================= QUESTION OF THE DAY =================
// one question a day, the same on both phones (the day changes at the same moment for the two of you).
// Old answers are matched to their question by the date, so to add questions one day keep these 90 and start a new list from a date
const Daily = (window.Daily = {
  today() { return new Date().toISOString().slice(0, 10); },
  question(day) { const l = LANG === 'ar' && U.me && U.me.gender === 'f' ? DAILY_Q.ar_f : DAILY_Q[LANG]; return l[Math.floor(Date.parse(day) / 86400000) % l.length]; },
});
U.screens.daily = async (v) => {
  let today = Daily.today(), old = [], end = false, busy = false;
  v.innerHTML = `${U.title(t('daily'), 'games')}<div id="dt"></div><div id="dold"></div>`;
  const pair = (mine, theirs) => `<div class="da"><small>${t('yourAnswer')}</small><div>${h(mine.answer)}</div></div><div class="da"><small>${h(U.partnerName())}</small><div>${theirs ? h(theirs.answer) : `<span class="muted">${t('notAnswered')}</span>`}</div></div>`;
  const load = async () => {
    today = Daily.today();
    const { data, error } = await U.sb.from('daily_answers').select('*').eq('day', today);
    const box = $('#dt', v); if (!v.isConnected) return;
    if (error) { box.innerHTML = `<div class="card center muted">${t('offline')}</div>`; return; }
    const typed = $('#da', v) ? $('#da', v).value : ''; // the page can refresh while you are writing
    const mine = (data || []).find((a) => a.author === U.uid), theirs = (data || []).find((a) => a.author !== U.uid);
    box.innerHTML = `<div class="card dq"><h3>${h(Daily.question(today))}</h3>${mine ? pair(mine, theirs) : ''}</div>
      ${mine ? '' : `<div class="card col"><textarea id="da" rows="4" placeholder="${t('yourAnswer')}"></textarea><button class="btn" id="ds">${t('send')}</button><div class="muted center">${t('hiddenAnswer')}</div></div>`}`;
    const b = $('#ds', v); if (!b) return; $('#da', v).value = typed;
    b.onclick = async () => {
      const a = $('#da', v).value.trim(); if (!a) return; b.disabled = true;
      const { error: e2 } = await U.sb.from('daily_answers').insert({ day: today, answer: a }); if (e2 && !/duplicate|unique/i.test(e2.message)) { b.disabled = false; return U.toast(t('saveFailed'), 3500); }
      // the other phone can't read my answer before answering, but it may know that I answered
      U.setSetting('daily:' + U.uid, today).then(() => {}, () => {}); U.push('daily'); $('#da', v).value = ''; load();
    };
  };
  // ---- the days before: a question with your two answers ----
  const past = async () => {
    if (busy || end) return; busy = true;
    const last = old.length ? old[old.length - 1].day : today, { data, error } = await U.sb.from('daily_answers').select('*').lt('day', last).order('day', { ascending: false }).limit(60);
    busy = false; const box = $('#dold', v); if (error || !v.isConnected) return;
    const by = {}; (data || []).forEach((r) => ((by[r.day] = by[r.day] || {})[r.author === U.uid ? 'me' : 'them'] = r));
    let days = Object.keys(by).sort().reverse(); end = (data || []).length < 60;
    if (!end) days = days.slice(0, -1); // the oldest day may be cut in half: it comes with the next lot
    old = old.concat(days.filter((d) => by[d].me).map((d) => ({ day: d, ...by[d] })));
    if (!old.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<h2>${t('dailyPast')}</h2>${old.map((x) => `<div class="card dq old"><div class="timeline-date">${U.fmtDate(x.day)}</div><h3>${h(Daily.question(x.day))}</h3>${pair(x.me, x.them)}</div>`).join('')}${end ? '' : `<button class="btn ghost" id="dm" style="margin-top:12px">${t('dailyMore')}</button>`}`;
    const m = $('#dm', v); if (m) m.onclick = past;
  };
  U.on('db:daily_answers', load); U.onLeave(() => U.off('db:daily_answers', load), v);
  await load(); return past();
};

// ================= HOW WELL DO YOU KNOW ME =================
U.screens.quiz = async (v) => {
  const load = async () => {
    const { data, error } = await U.sb.from('quiz').select('*').order('created_at', { ascending: false });
    if (!v.isConnected) return;
    if (error) { v.innerHTML = `${U.title(t('quiz'), 'games')}<div class="card center muted">${t('offline')}</div>`; return; }
    const all = data || [], top = v.scrollTop;
    const forMe = all.filter((q) => q.author !== U.uid), mine = all.filter((q) => q.author === U.uid);
    const myRight = forMe.filter((q) => q.guess === q.correct).length, myDone = forMe.filter((q) => q.guess != null).length;
    const theirRight = mine.filter((q) => q.guess === q.correct).length, theirDone = mine.filter((q) => q.guess != null).length;
    v.innerHTML = `${U.title(t('quiz'), 'games', `<button class="link" id="qa">${I('plus', 28)}</button>`)}
      <div class="card score">
        <div><div class="muted">${t('you')}</div><b style="color:var(--blue)">${myRight}/${myDone}</b></div>
        <div><div class="muted">${h(U.partnerName())}</div><b style="color:var(--pink)">${theirRight}/${theirDone}</b></div></div>
      <div id="ql"></div>`;
    $('#qa', v).onclick = () => quizForm();
    const ql = $('#ql', v);
    ql.innerHTML = all.map((q) => {
      const own = q.author === U.uid, answered = q.guess != null;
      let body = '';
      if (!own && !answered) body = q.options.map((o, i) => `<button class="opt" data-q="${q.id}" data-i="${i}">${h(o)}</button>`).join('');
      else body = q.options.map((o, i) => `<div class="opt ${i === q.correct ? 'good' : i === q.guess ? 'badd' : ''}">${h(o)}</div>`).join('') + (own && !answered ? `<div class="muted" style="margin-top:8px">${t('waitingGuess')}</div>` : '');
      return `<div class="card"><div class="muted">${own ? t('fromMe') : h(U.partnerName())}</div><h3>${h(q.question)}</h3>${body}</div>`;
    }).join('') || `<div class="card center muted">${t('askQuiz')} 💭</div>`;
    v.scrollTop = top;
    let busy = false;
    $$('[data-q]', ql).forEach((b) => (b.onclick = async () => {
      if (busy) return; busy = true;
      const id = +b.dataset.q, i = +b.dataset.i, q = all.find((x) => x.id === id);
      const { error: e2 } = await U.sb.from('quiz').update({ guess: i, guessed_at: new Date().toISOString() }).eq('id', id);
      if (e2) { busy = false; return U.toast(t('offline')); }
      if (i === q.correct) { U.burst('🎉'); U.toast(t('correct')); } else U.toast(t('wrong'));
      load();
    }));
  };
  const quizForm = () => {
    let correct = 0;
    U.sheet(`<h3>${t('askQuiz')}</h3><div class="col"><input id="qq" placeholder="${t('question')}">
      ${[0, 1, 2, 3].map((i) => `<div class="row"><button class="chk" data-c="${i}">${i === 0 ? '✓' : ''}</button><input class="qo" placeholder="${t('option')} ${i + 1}"></div>`).join('')}
      <div class="muted">${t('correctIs')}</div><button class="btn" id="qs">${t('send')}</button></div>`, (s, close) => {
      $$('[data-c]', s).forEach((b) => (b.onclick = () => { correct = +b.dataset.c; $$('[data-c]', s).forEach((x) => { x.textContent = +x.dataset.c === correct ? '✓' : ''; x.classList.toggle('on', +x.dataset.c === correct); }); }));
      $('[data-c="0"]', s).classList.add('on');
      $('#qs', s).onclick = async () => {
        const question = $('#qq', s).value.trim(); const opts = $$('.qo', s).map((i) => i.value.trim());
        if (!question || opts.filter(Boolean).length < 2 || !opts[correct]) return U.toast(t('correctIs'));
        const keep = opts.map((o, i) => ({ o, i })).filter((x) => x.o);
        $('#qs', s).disabled = true;
        const { error } = await U.sb.from('quiz').insert({ question, options: keep.map((x) => x.o), correct: keep.findIndex((x) => x.i === correct) });
        if (error) { $('#qs', s).disabled = false; return U.toast(t('saveFailed'), 3500); }
        U.push('quiz'); close(); load();
      };
    });
  };
  U.on('db:quiz', load); U.onLeave(() => U.off('db:quiz', load), v);
  return load();
};
