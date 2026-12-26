// What is new since you last looked: red marks on the tabs and lists, the "new today" card on home,
// and a small banner when something arrives while you are on another page
const News = (window.News = {
  items: {}, seen: {}, S: {}, ready: false,

  // each page: the picture and colour it has in the lists, and the tab it hangs under
  PAGES: {
    calls: ['phoneF', 'green', 'calls'], memories: ['photoF', '#0a84ff', 'memories'], parrot: ['parrotF', 'gray', 'parrot'],
    vent: ['lock', 'purple', 'more'], thoughts: ['sparkles', 'yellow', 'more'], letters: ['envelope', 'pink', 'more'], dreams: ['list', 'orange', 'more'], moon: ['moonF', 'teal', 'more'],
    daily: ['bubbleQ', 'teal', 'games'], quiz: ['brain', 'purple', 'games'], xo: ['grid', 'orange', 'games'], ludo: ['dice', 'indigo', 'games'], uno: ['cards', 'red', 'games'],
  },
  // the table that brings each page its news
  FEED: { vents: 'vent', thoughts: 'thoughts', thought_comments: 'thoughts', letters: 'letters', dreams: 'dreams', memories: 'memories', quiz: 'quiz', moon_looks: 'moon', calls: 'calls', daily_answers: 'daily' },

  // ---------- where the news comes from: things the other one did, newest first ----------
  async theirs(table, cols, who = 'author') {
    const { data, error } = await U.sb.from(table).select(cols).neq(who, U.uid).order('created_at', { ascending: false }).limit(12);
    if (error) throw error; return data || [];
  },
  SRC: {
    vent: async (N) => (await N.theirs('vents', 'id, created_at')).map((r) => ({ at: r.created_at, k: 'nwVent', x: t('nwVentS') })),
    thoughts: async (N) => { const [a, b] = await Promise.all([N.theirs('thoughts', 'id, body, created_at'), N.theirs('thought_comments', 'id, body, created_at')]); return a.map((r) => ({ at: r.created_at, k: 'nwThought', x: r.body })).concat(b.map((r) => ({ at: r.created_at, k: 'nwComment', x: r.body }))); },
    letters: async (N) => (await N.theirs('letters', 'id, title, created_at')).map((r) => ({ at: r.created_at, k: 'nwLetter', x: r.title })),
    dreams: async (N) => (await N.theirs('dreams', 'id, text, created_at')).map((r) => ({ at: r.created_at, k: 'nwDream', x: r.text })),
    memories: async (N) => (await N.theirs('memories', 'id, title, created_at')).map((r) => ({ at: r.created_at, k: 'nwMemory', x: r.title })),
    moon: async (N) => (await N.theirs('moon_looks', 'id, created_at')).slice(0, 1).filter((r) => Date.now() - new Date(r.created_at) < 3 * 3600e3).map((r) => ({ at: r.created_at, k: 'nwMoon' })),
    quiz: async (N) => {
      const [a, b] = await Promise.all([N.theirs('quiz', 'id, question, guess, created_at'), U.sb.from('quiz').select('id, question, guess, guessed_at').eq('author', U.uid).not('guessed_at', 'is', null).order('guessed_at', { ascending: false }).limit(12)]);
      if (b.error) throw b.error;
      return a.filter((r) => r.guess == null).map((r) => ({ at: r.created_at, k: 'nwQuiz', x: r.question })).concat((b.data || []).map((r) => ({ at: r.guessed_at, k: 'nwQuizAns', x: r.question })));
    },
    calls: async () => {
      const { data, error } = await U.sb.from('calls').select('id, started_at').eq('status', 'missed').neq('caller', U.uid).order('started_at', { ascending: false }).limit(12);
      if (error) throw error; return (data || []).map((r) => ({ at: r.started_at, k: 'nwCall' }));
    },
    // the other one's answer stays hidden until you answer, so their phone leaves a note that they did (settings 'daily:<uid>')
    daily: async (N) => {
      const day = Daily.today(), base = Date.parse(day), { data, error } = await U.sb.from('daily_answers').select('author, answer').eq('day', day);
      if (error) throw error;
      const mine = (data || []).some((r) => r.author === U.uid), them = (data || []).find((r) => r.author !== U.uid); N.answered = mine ? day : null;
      if (mine) return them ? [{ at: base + 2, k: 'nwDailyP', x: them.answer }] : [];
      return them || (U.partner && N.S['daily:' + U.partner.id] === day) ? [{ at: base + 1, k: 'nwDailyP', x: t('nwDailyGo') }] : [];
    },
    // a game waits for your move after the other one played
    xo: async (N) => N.turn('xo', (s) => s.b && s.b.some(Boolean) && !XO.win(s.b)),
    ludo: async (N) => N.turn('ludo', (s) => s.tok && s.rollV > 0 && !s.winner),
    uno: async (N) => N.turn('uno', (s) => s.hands && s.last && !s.winner),
    parrot: async () => {
      const s = window.Parrot && Parrot.st, W = window.ParrotAdv; if (!s || !W) return [];
      const ep = W.current(s); return ep && W.waitsForMe(s, ep) ? [{ at: 1000 + ep.n, k: 'nwAdv' }] : [];
    },
  },
  turn(game, playing) {
    let s = null; try { s = JSON.parse(this.S['game:' + game] || 'null'); } catch (e) {}
    return s && s.turn === U.uid && playing(s) ? [{ at: s.v || 1, k: 'nwTurn', g: game }] : [];
  },

  // ---------- keeping it up to date ----------
  init() {
    try { this.seen = JSON.parse(localStorage.getItem('us_seen') || '{}'); this.items = JSON.parse(localStorage.getItem('us_news') || '{}'); } catch (e) {}
    const later = {};
    Object.entries(this.FEED).forEach(([table, page]) => U.on('db:' + table, (p) => {
      const r = p.new || {}, me = r.author || r.caller;
      if (me === U.uid && p.eventType === 'INSERT' && page !== 'daily') return; // what I add myself isn't news to me
      clearTimeout(later[page]); later[page] = setTimeout(() => this.load([page], true), 500);
    }));
    U.on('db:settings', (p) => {
      const r = p.new || {}, k = String(r.key || ''), g = /^game:(xo|ludo|uno)$/.exec(k);
      if (g) { this.S[k] = r.value; this.load([g[1]], true); }
      else if (U.partner && k === 'daily:' + U.partner.id) { this.S[k] = r.value; this.load(['daily'], true); }
      else if (k === 'parrot') setTimeout(() => this.load(['parrot'], true), 400);
      else if (k === 'seen:' + U.uid) this.merge(r.value);
    });
    U.on('resume', () => this.start()); U.on('profiles', () => { if (!this.ready) this.start(); });
    setTimeout(() => this.start(), 700);
  },
  merge(raw) { let o = {}; try { o = JSON.parse(raw || '{}'); } catch (e) {} for (const k in o) if (!(this.seen[k] >= o[k])) this.seen[k] = o[k]; },
  async start() {
    if (!U.uid || !U.partner) return;
    const keys = ['seen:' + U.uid, 'daily:' + U.partner.id, 'game:xo', 'game:ludo', 'game:uno'];
    const { data, error } = await U.sb.from('settings').select('key, value').in('key', keys); if (error) return;
    this.S = {}; (data || []).forEach((r) => (this.S[r.key] = r.value)); this.merge(this.S[keys[0]]);
    await this.load(Object.keys(this.SRC)); this.ready = true;
  },
  async load(pages, live) {
    if (!U.uid || !U.partner) return;
    const fresh = [];
    await Promise.all(pages.map(async (page) => {
      let list; try { list = await this.SRC[page](this); } catch (e) { return; } // no internet: keep what we knew
      list = list.map((x) => ({ ...x, at: typeof x.at === 'number' ? x.at : Date.parse(x.at) })).sort((a, b) => b.at - a.at);
      const had = Math.max(0, ...(this.items[page] || []).map((x) => x.at)); this.items[page] = list;
      if (live && list[0] && list[0].at > had && list[0].at > this.since(page)) fresh.push([page, list[0]]);
      if (U.tab === page && !document.hidden) this.saw(page);
    }));
    try { localStorage.setItem('us_news', JSON.stringify(this.items)); } catch (e) {}
    this.paint();
    fresh.filter(([p]) => this.count(p)).forEach(([p, it]) => this.banner(p, it));
  },

  // ---------- counting ----------
  // times come from the server, never from this phone's clock. A page you never opened counts from the day you joined
  since(page) { return this.seen[page] || (['xo', 'ludo', 'uno', 'parrot', 'daily'].includes(page) ? 0 : Date.parse((U.me && U.me.created_at) || 0) || 0); },
  fresh(page) { const s = this.since(page); return (this.items[page] || []).filter((x) => x.at > s); },
  count(page) { return this.fresh(page).length; },
  tab(name) { return Object.keys(this.PAGES).reduce((n, p) => { const at = this.PAGES[p][2]; return n + (at === name || (name === 'more' && at === 'games') ? this.count(p) : 0); }, 0); },
  num(n) { return n > 9 ? '9+' : String(n); },
  mark(name) { const n = this.PAGES[name] ? this.count(name) : this.tab(name); return n ? `<span class="nb" dir="ltr" aria-label="${n} ${t('nwNew')}">${this.num(n)}</span>` : ''; },
  // you opened the page: nothing on it is new any more
  saw(page) {
    const top = Math.max(0, ...(this.items[page] || []).map((x) => x.at)); if (!top || this.seen[page] >= top) return;
    const n = this.count(page); this.seen[page] = top;
    try { localStorage.setItem('us_seen', JSON.stringify(this.seen)); } catch (e) {}
    clearTimeout(this._sv); this._sv = setTimeout(() => U.setSetting('seen:' + U.uid, JSON.stringify(this.seen)).then(() => {}, () => {}), 1200);
    if (n) this.paint();
  },

  // ---------- showing it ----------
  paint() {
    if (!$('#tabs').classList.contains('hidden')) U.renderTabs();
    if (U.tab === 'home') this.card($('#newsCard'));
    if (U.tab === 'more' || U.tab === 'games') $$('#view .cell[data-k]').forEach((b) => { const old = $('.nb', b); if (old) old.remove(); const ch = $('.chev', b), m = this.mark(b.dataset.k); if (m && ch) ch.insertAdjacentHTML('beforebegin', m); });
  },
  text(it) { return h(t(it.k).replace('{x}', it.g ? t(it.g) : '')); },
  icon(page) { const [ic, col] = this.PAGES[page]; return `<span class="mic" style="--c:${col[0] === '#' ? col : 'var(--' + col + ')'}">${I(ic)}</span>`; },
  rows() {
    const out = [];
    Object.keys(this.PAGES).forEach((p) => { const f = this.fresh(p); if (f.length) out.push({ p, it: f[0], n: f.length, at: f[0].at }); });
    const real = (x) => (x.at > 1e12 ? x.at : 0); out.sort((a, b) => real(b) - real(a));
    // today's question waits at the end until you answer it
    if (this.answered !== undefined && this.answered !== Daily.today() && !out.some((x) => x.p === 'daily')) out.push({ p: 'daily', it: { k: 'nwDailyQ', x: Daily.question(Daily.today()) }, n: 0, at: 0 });
    return out;
  },
  card(el, all) {
    if (!el) return; const list = this.rows(), show = all ? list : list.slice(0, list.length === 5 ? 5 : 4), rest = list.length - show.length;
    el.classList.toggle('hidden', !list.length); if (!list.length) return (el.innerHTML = '');
    const html = `<div class="nw-h">${t('newToday')}</div>${show.map(({ p, it, n, at }) => `<button class="nw-row" data-go="${p}">${this.icon(p)}<span class="nw-t"><b>${this.text(it)}</b>${it.x ? `<small dir="auto">${h(String(it.x).replace(/\s+/g, ' ').slice(0, 90))}</small>` : ''}</span>${n > 1 ? `<span class="nb" dir="ltr">${this.num(n)}</span>` : at > 1e12 && !['daily', 'xo', 'ludo', 'uno'].includes(p) ? `<span class="nw-at">${U.ago(at)}</span>` : n ? '<span class="nb dot"></span>' : ''}</button>`).join('')}${rest > 0 ? `<button class="nw-more">${t('nwMore').replace('{n}', rest)}</button>` : ''}`;
    if (el._h === html) return; el._h = html; el.innerHTML = html;
    $$('.nw-row', el).forEach((b) => (b.onclick = () => U.go(b.dataset.go)));
    const m = $('.nw-more', el); if (m) m.onclick = () => this.card(el, true);
  },
  banner(page, it) {
    if (page === 'parrot' || page === 'calls') return; // Koko and the calls tell you by themselves
    if (U.tab === page || document.hidden || (window.Calls && Calls.cur) || $('#lock')) return;
    const old = $('#news'); if (old) old.remove();
    const el = document.createElement('button'); el.id = 'news'; el.innerHTML = `${this.icon(page)}<span class="nw-t"><b>${this.text(it)}</b>${it.x ? `<small dir="auto">${h(String(it.x).replace(/\s+/g, ' ').slice(0, 70))}</small>` : ''}</span>`;
    document.body.appendChild(el); U.haptic('light'); U.beep(784, 120, 0.05);
    const close = () => { if (!el.isConnected) return; el.classList.add('out'); setTimeout(() => el.remove(), 300); };
    el.onclick = () => { el.remove(); U.go(page); }; setTimeout(close, 5000);
  },
});
