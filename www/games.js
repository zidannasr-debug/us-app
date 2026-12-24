// Games: XO, rock-paper-scissors, question of the day, how well do you know me
const Games = (window.Games = {
  async scores(game) {
    const { data } = await U.sb.from('scores').select('winner').eq('game', game);
    const s = { me: 0, them: 0, draw: 0 };
    (data || []).forEach((r) => (r.winner === U.uid ? s.me++ : r.winner ? s.them++ : s.draw++));
    return s;
  },
  scoreHtml(s) { return `<div class="card score"><div><div class="muted">${t('you')}</div><b style="color:var(--blue)">${s.me}</b></div><div><div class="muted">${t('draw')}</div><b>${s.draw}</b></div><div><div class="muted">${h(U.partnerName())}</div><b style="color:var(--pink)">${s.them}</b></div></div>`; },
  record(game, winner) { return U.sb.from('scores').insert({ game, winner }).then((r) => r); }, // .then() makes the query actually run
  invite(game) { U.send('game:invite', { game }); if (!U.online) U.push('game'); U.toast(t('inviteSent')); },
});

// an invite shows as a banner with "let's go" / "later"
U.on('game:invite', (p) => {
  const names = { xo: t('xo'), rps: t('rps'), draw: t('drawTogether'), ludo: t('ludo'), uno: t('uno') };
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
  v.innerHTML = `${U.title(t('games'), 'more')}<div class="group">${g.map(([k, ic, col, l]) => `<button class="cell" data-k="${k}"><span class="sq" style="background:var(--${col})">${I(ic)}</span><span class="grow">${l}</span>${I('chevron', 18, 'chev')}</button>`).join('')}</div>
    <div class="foot">${LANG === 'ar' ? 'ألعاب تانية جاية قريب: شطرنج، وأكتر.' : 'More coming soon: chess and more.'}</div>`;
  $$('.cell', v).forEach((b) => (b.onclick = () => U.go(b.dataset.k)));
};

// ================= XO =================
const XO = {
  st: null,
  load() { try { this.st = JSON.parse(localStorage.getItem('us_xo')); } catch (e) {} if (!this.st) this.fresh(U.uid); },
  save() { localStorage.setItem('us_xo', JSON.stringify(this.st)); },
  fresh(starter) { this.st = { b: Array(9).fill(''), x: starter, turn: starter, v: Date.now(), over: false }; this.save(); },
  win(b) {
    const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    for (const l of L) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]) return { s: b[l[0]], l };
    return b.every((c) => c) ? { s: 'draw', l: [] } : null;
  },
};
U.screens.xo = async (v) => {
  XO.load();
  const draw = async () => {
    const st = XO.st, w = XO.win(st.b), mySym = st.x === U.uid ? 'X' : 'O';
    const msg = w ? (w.s === 'draw' ? t('draw') : w.s === mySym ? t('youWin') : t('youLose')) : st.turn === U.uid ? t('yourTurn') : t('theirTurn');
    v.innerHTML = `${U.title(t('xo'), 'games')}<div id="sc"></div><div class="center" style="font-size:18px;margin-top:12px"><b>${msg}</b> <span class="muted">(${t('you')}: ${mySym})</span></div>
      <div class="xo">${st.b.map((c, i) => `<button data-i="${i}" class="${w && w.l.includes(i) ? 'win' : ''}" style="color:${c === 'X' ? 'var(--blue)' : 'var(--pink)'}">${c}</button>`).join('')}</div>
      <div class="row"><button class="btn ghost" id="ng">${t('newGame')}</button><button class="btn ghost" id="iv">${t('invite')}</button></div>`;
    $('#sc').innerHTML = Games.scoreHtml(await Games.scores('xo'));
    $$('.xo button', v).forEach((b) => (b.onclick = () => {
      const i = +b.dataset.i;
      if (XO.win(st.b) || st.b[i] || st.turn !== U.uid) return;
      st.b[i] = mySym; st.turn = U.partner ? U.partner.id : U.uid; st.v = Date.now(); XO.save();
      U.send('xo:state', st);
      const w2 = XO.win(st.b); if (w2 && !st.over) { st.over = true; XO.save(); Games.record('xo', w2.s === 'draw' ? null : U.uid); if (w2.s !== 'draw') U.burst('🎉'); }
      draw();
    }));
    $('#ng').onclick = () => { XO.fresh(st.x === U.uid && U.partner ? U.partner.id : U.uid); U.send('xo:state', XO.st); draw(); };
    $('#iv').onclick = () => Games.invite('xo');
  };
  const onState = (p) => { if (!XO.st || p.v > XO.st.v) { XO.st = p; XO.save(); if (U.tab === 'xo') draw(); } };
  const onHello = () => U.send('xo:state', XO.st);
  U.on('xo:state', onState); U.on('xo:hello', onHello);
  U.send('xo:hello');
  U.onLeave(() => { U.off('xo:state', onState); U.off('xo:hello', onHello); });
  draw();
};
U.on('xo:state', (p) => { if (U.tab !== 'xo') { let cur = null; try { cur = JSON.parse(localStorage.getItem('us_xo')); } catch (e) {} if (!cur || p.v > cur.v) localStorage.setItem('us_xo', JSON.stringify(p)); } });
U.on('xo:hello', () => { if (U.tab !== 'xo') { const s = localStorage.getItem('us_xo'); if (s) U.send('xo:state', JSON.parse(s)); } });

// ================= ROCK PAPER SCISSORS =================
U.screens.rps = async (v) => {
  const P = { r: ['✊', t('rock')], p: ['✋', t('paper')], s: ['✌️', t('scissors')] };
  let mine = null, theirReady = false, theirs = null, done = false;
  const beats = { r: 's', p: 'r', s: 'p' };
  const draw = async () => {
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
      <div class="row" style="margin-top:12px"><button class="btn ghost" id="ng">${t('newGame')}</button><button class="btn ghost" id="iv">${t('invite')}</button></div>`;
    $('#sc').innerHTML = Games.scoreHtml(await Games.scores('rps'));
    $$('.rps button', v).forEach((b) => (b.onclick = () => { if (mine) return; mine = b.dataset.k; U.send('rps:ready'); if (theirReady) U.send('rps:reveal', { k: mine }); draw(); }));
    $('#ng').onclick = () => { reset(); U.send('rps:new'); draw(); };
    $('#iv').onclick = () => Games.invite('rps');
  };
  const reset = () => { mine = null; theirReady = false; theirs = null; done = false; };
  const onReady = () => { theirReady = true; if (mine) U.send('rps:reveal', { k: mine }); draw(); };
  const onReveal = (p) => { theirReady = true; theirs = p.k; if (mine && !p.back) U.send('rps:reveal', { k: mine, back: true }); draw(); };
  const onNew = () => { reset(); draw(); };
  U.on('rps:ready', onReady); U.on('rps:reveal', onReveal); U.on('rps:new', onNew);
  U.onLeave(() => { U.off('rps:ready', onReady); U.off('rps:reveal', onReveal); U.off('rps:new', onNew); });
  draw();
};

// ================= QUESTION OF THE DAY =================
U.screens.daily = async (v) => {
  const today = new Date().toISOString().slice(0, 10);
  const idx = Math.floor(Date.now() / 86400000) % DAILY_Q.ar.length;
  const q = DAILY_Q[LANG][idx];
  const load = async () => {
    const { data } = await U.sb.from('daily_answers').select('*').eq('day', today);
    const mine = (data || []).find((a) => a.author === U.uid), theirs = (data || []).find((a) => a.author !== U.uid);
    v.innerHTML = `${U.title(t('daily'), 'games')}<div class="card"><h3 style="font-size:19px;line-height:1.5">${h(q)}</h3></div>
      ${mine ? `<div class="card"><div class="muted">${t('yourAnswer')}</div><div style="white-space:pre-wrap">${h(mine.answer)}</div></div>
        <div class="card"><div class="muted">${h(U.partnerName())}</div><div style="white-space:pre-wrap">${theirs ? h(theirs.answer) : `<span class="muted">${t('notAnswered')}</span>`}</div></div>`
      : `<div class="card col"><textarea id="da" rows="4" placeholder="${t('yourAnswer')}"></textarea><button class="btn" id="ds">${t('send')}</button><div class="muted center">${t('hiddenAnswer')}</div></div>`}`;
    const b = $('#ds'); if (b) b.onclick = async () => { const a = $('#da').value.trim(); if (!a) return; await U.sb.from('daily_answers').insert({ day: today, answer: a }); load(); };
  };
  load();
  U.on('db:daily_answers', load); U.onLeave(() => U.off('db:daily_answers', load));
};

// ================= HOW WELL DO YOU KNOW ME =================
U.screens.quiz = async (v) => {
  const load = async () => {
    const { data } = await U.sb.from('quiz').select('*').order('created_at', { ascending: false });
    const all = data || [];
    const forMe = all.filter((q) => q.author !== U.uid), mine = all.filter((q) => q.author === U.uid);
    const myRight = forMe.filter((q) => q.guess === q.correct).length, myDone = forMe.filter((q) => q.guess != null).length;
    const theirRight = mine.filter((q) => q.guess === q.correct).length, theirDone = mine.filter((q) => q.guess != null).length;
    v.innerHTML = `${U.title(t('quiz'), 'games', `<button class="link" id="qa">${I('plus', 28)}</button>`)}
      <div class="card score">
        <div><div class="muted">${t('you')}</div><b style="color:var(--blue)">${myRight}/${myDone}</b></div>
        <div><div class="muted">${h(U.partnerName())}</div><b style="color:var(--pink)">${theirRight}/${theirDone}</b></div></div>
      <div id="ql"></div>`;
    $('#qa').onclick = () => quizForm();
    const ql = $('#ql');
    ql.innerHTML = all.map((q) => {
      const own = q.author === U.uid, answered = q.guess != null;
      let body = '';
      if (!own && !answered) body = q.options.map((o, i) => `<button class="opt" data-q="${q.id}" data-i="${i}">${h(o)}</button>`).join('');
      else body = q.options.map((o, i) => `<div class="opt ${i === q.correct ? 'good' : i === q.guess ? 'badd' : ''}">${h(o)}</div>`).join('') + (own && !answered ? `<div class="muted" style="margin-top:8px">${t('waitingGuess')}</div>` : '');
      return `<div class="card"><div class="muted">${own ? t('fromMe') : h(U.partnerName())}</div><h3>${h(q.question)}</h3>${body}</div>`;
    }).join('');
    $$('[data-q]', ql).forEach((b) => (b.onclick = async () => {
      const id = +b.dataset.q, i = +b.dataset.i, q = all.find((x) => x.id === id);
      await U.sb.from('quiz').update({ guess: i, guessed_at: new Date().toISOString() }).eq('id', id);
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
        await U.sb.from('quiz').insert({ question, options: keep.map((x) => x.o), correct: keep.findIndex((x) => x.i === correct) });
        U.push('game'); close(); load();
      };
    });
  };
  load();
  U.on('db:quiz', load); U.onLeave(() => U.off('db:quiz', load));
};
