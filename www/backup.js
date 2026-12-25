// A copy of everything you two wrote and sent, kept on this phone and refreshed once a week by itself.
// The iPhone app keeps the files inside the app (nobody finds them in the phone's Files); "save it outside" gives one file.
// It holds a page that opens anywhere, the raw data (to put everything back one day), and the photos, voices and videos
const Backup = (window.Backup = {
  TABLES: { profiles: 'id', messages: 'id', memories: 'id', letters: 'id', vents: 'id', thoughts: 'id', thought_comments: 'id', dreams: 'id', daily_answers: 'id', quiz: 'id', calls: 'started_at', moon_looks: 'id', scores: 'id', settings: 'key' },
  busy: null, WEEK: 7 * 86400e3,
  info() { try { return JSON.parse(localStorage.getItem('us_backup') || 'null'); } catch (e) { return null; } },

  // the server gives 1000 rows at a time
  async rows(table, key) {
    const out = [];
    for (let i = 0; ; i += 1000) { const { data, error } = await U.sb.from(table).select('*').order(key, { ascending: true }).range(i, i + 999); if (error) throw error; out.push(...(data || [])); if (!data || data.length < 1000) return out; }
  },
  async collect() { const D = { app: 'Us', at: new Date().toISOString(), tables: {} }; for (const [k, key] of Object.entries(this.TABLES)) D.tables[k] = await this.rows(k, key); return D; },
  flat(path) { return 'media/' + path.replace(/[^\w.-]+/g, '_'); }, // chat/<id>/123.jpg → media/chat_<id>_123.jpg
  // old chat photos the server had to drop to make room keep their name ("old:…"): the copy still has them
  path(m) { return m.deleted ? (/^old:/.test(m.body || '') ? m.body.slice(4) : null) : m.body; },
  files(D) {
    const T = D.tables, f = [], add = (p) => { if (!p) return; f.push(p); if (Viewer.isVideo(p)) f.push(Viewer.info(p).cover); };
    T.messages.forEach((m) => ['image', 'voice', 'video'].includes(m.kind) && add(this.path(m)));
    T.memories.forEach((m) => add(m.photo)); T.vents.forEach((m) => add(m.voice)); T.profiles.forEach((p) => add(p.avatar));
    try { JSON.parse((T.settings.find((s) => s.key === 'kokoAlbum') || {}).value || '[]').forEach((x) => add(x.p)); } catch (e) {}
    return [...new Set(f)];
  },

  // ---------- making it (on the iPhone) ----------
  // step(text, 0..1). quiet: the weekly one, which leaves the photos for later when the phone isn't on Wi-Fi
  run(step = () => {}, quiet) { return (this.busy = this.busy || this._run(step, quiet).finally(() => (this.busy = null))); },
  async _run(step, quiet) {
    const N = P.UsNative; step(t('bkText'), 0.03);
    const D = await this.collect(), want = this.files(D), st = await N.backupList(), have = new Set(st.files || []); let missed = 0, done = 0;
    if (!quiet || st.wifi) {
      const todo = want.filter((p) => !have.has(this.flat(p)));
      const one = async () => { for (let p; (p = todo.shift()); ) { try { const url = await U.netUrl(p); if (!url) throw 0; await N.backupFetch({ name: this.flat(p), url }); have.add(this.flat(p)); } catch (e) { missed++; } step(t('bkMedia'), 0.08 + 0.87 * (++done / (done + todo.length))); } };
      await Promise.all([one(), one(), one()]);
    } else missed = want.filter((p) => !have.has(this.flat(p))).length;
    // what one of you deleted leaves the copy too
    const keep = new Set(want.map((p) => this.flat(p))), gone = [...have].filter((n) => /^media\//.test(n) && !keep.has(n)); if (gone.length) await N.backupDelete({ names: gone });
    await N.backupWrite({ name: 'data.json', text: JSON.stringify(D) });
    await N.backupWrite({ name: 'index.html', text: this.page(D, (p) => have.has(this.flat(p)) && this.flat(p)) });
    const i = { at: Date.now(), m: D.tables.messages.filter((m) => !m.deleted).length, k: D.tables.memories.length, f: want.length - missed, missed }; try { localStorage.setItem('us_backup', JSON.stringify(i)); } catch (e) {}
    step(t('bkDone'), 1); return i;
  },
  // once a week, a while after the app opens
  auto() {
    if (!P.UsNative || !P.UsNative.backupList) return;
    setTimeout(() => { const i = this.info(); if (document.hidden || (window.Calls && Calls.cur) || navigator.onLine === false || (i && !i.missed && Date.now() - i.at < this.WEEK) || (i && Date.now() - i.at < 86400e3)) return; this.run(undefined, true).catch(() => {}); }, 25000);
  },

  // ---------- the page inside it: opens in any browser, with no internet ----------
  page(D, file) {
    const T = D.tables, nm = Object.fromEntries(T.profiles.map((p) => [p.id, p.name || '?'])), who = (id) => `<bdi>${h(nm[id] || '?')}</bdi>`, me = T.profiles[0] && T.profiles[0].id;
    const day = (x) => U.fmtDate(x), tm = (x) => U.fmtTime(x), txt = (s) => h(s || '').replace(/\n/g, '<br>');
    const pic = (p) => { const f = file(p); if (!f) return `<i>${Viewer.isVideo(p) ? t('video') : t('photo')}</i>`; if (Viewer.isVideo(p)) { const c = file(Viewer.info(p).cover); return `<video controls preload="none" ${c ? `poster="${c}"` : ''} src="${f}"></video>`; } return `<a href="${f}"><img loading="lazy" src="${f}" alt=""></a>`; };
    const snd = (p) => { const f = file(p); return f ? `<audio controls preload="none" src="${f}"></audio>` : `<i>${t('voice')}</i>`; };
    let last = '';
    const chat = T.messages.map((m) => {
      const d = day(m.created_at), p = this.path(m), body = m.deleted && !p ? `<i>${t('deleted')}</i>` : m.kind === 'image' || m.kind === 'video' ? pic(p) : m.kind === 'voice' ? snd(p) : ({ miss: '❤️ ', upset: '😤 ', makeup: '🤗 ' }[m.kind] || '') + txt(m.body);
      const head = d !== last ? `<h3>${d}</h3>` : ''; last = d;
      return `${head}<div class="m ${m.sender === me ? 'a' : 'b'}"><small>${who(m.sender)} · ${tm(m.created_at)}</small>${body}${Object.values(m.reactions || {}).map(h).join('')}</div>`;
    }).join('');
    const box = (title, list) => (list.length ? `<section><h2>${title}</h2>${list.join('')}</section>` : '');
    const card = (top, title, body) => `<div class="c"><small>${top}</small>${title ? `<b>${txt(title)}</b>` : ''}${body || ''}</div>`;
    const com = (id) => T.thought_comments.filter((c) => c.thought_id === id).map((c) => `<p class="r"><b>${who(c.author)}</b> ${txt(c.body)}</p>`).join('');
    const days = {}; T.daily_answers.forEach((a) => (days[a.day] = days[a.day] || []).push(a));
    return `<!doctype html><html lang="${LANG}" dir="${LANG === 'ar' ? 'rtl' : 'ltr'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Us · ${t('bkTitle')}</title>
<style>body{margin:0 auto;max-width:760px;padding:24px 16px 80px;background:#000;color:#fff;font:16px/1.6 -apple-system,"SF Arabic","Segoe UI",Tahoma,sans-serif}h1{font-size:34px;margin:0}h2{margin:44px 0 10px;font-size:26px}h3{text-align:center;color:#8e8e93;font-size:13px;margin:24px 0 8px}small{display:block;color:#8e8e93;font-size:12px}i{color:#8e8e93}img,video{max-width:100%;max-height:420px;border-radius:14px;display:block;margin:4px 0}audio{width:100%}a{color:inherit}
.m{width:fit-content;max-width:80%;margin:4px 0;padding:7px 13px;border-radius:18px;background:#262629;overflow-wrap:anywhere}.m.a{background:#0a84ff;margin-inline-start:auto}.m.a small{color:#d6e9ff}.c{background:#1c1c1e;border-radius:16px;padding:14px 16px;margin:10px 0;overflow-wrap:anywhere}.c b{display:block;font-size:17px}.r{margin:6px 0 0;padding-inline-start:12px;border-inline-start:2px solid #48484a}.r b{display:inline;font-size:15px}nav a{display:inline-block;margin:10px 0 0;margin-inline-end:14px;color:#0a84ff;text-decoration:none}</style>
<h1>Us ✦</h1><div>${T.profiles.map((p) => who(p.id)).join(' ✦ ')}</div><small>${t('bkLast')}: ${day(D.at)} ${tm(D.at)}</small><nav><a href="#chat">${t('chat')}</a><a href="#rest">${t('memories')}</a></nav>
<section id="chat"><h2>${t('chat')}</h2>${chat || '—'}</section><div id="rest"></div>
${box(t('memories'), T.memories.slice().sort((a, b) => (a.day < b.day ? 1 : -1)).map((m) => card(day(m.day), m.title, txt(m.note) + (m.photo ? pic(m.photo) : ''))))}
${box(t('letters'), T.letters.map((l) => card(`${who(l.author)} · ${day(l.created_at)}`, l.title, txt(l.body))))}
${box(t('thoughts'), T.thoughts.map((x) => card(`${who(x.author)} · ${day(x.created_at)}`, '', txt(x.body) + com(x.id))))}
${box(t('vent'), T.vents.map((x) => card(`${who(x.author)} · ${day(x.created_at)}`, '', txt(x.body) + (x.voice ? snd(x.voice) : ''))))}
${box(t('dreams'), T.dreams.map((x) => card(x.done_at ? '✓ ' + day(x.done_at) : who(x.author), '', txt(x.text))))}
${box(t('daily'), Object.keys(days).sort().reverse().map((d) => card(day(d), Daily.question(d), days[d].map((a) => `<p class="r"><b>${who(a.author)}</b> ${txt(a.answer)}</p>`).join(''))))}
${box(t('calls'), T.calls.filter((c) => c.answered_at && c.ended_at).map((c) => card(`${who(c.caller)} · ${day(c.started_at)} ${tm(c.started_at)}`, '', Calls.len((new Date(c.ended_at) - new Date(c.answered_at)) / 1000))))}
</html>`;
  },

  // ---------- settings page ----------
  label() { const i = this.info(); return i ? U.ago(i.at) : ''; },
  sheet() {
    const N = P.UsNative && P.UsNative.backupList ? P.UsNative : null;
    const line = () => { const i = this.info(); return !N ? '' : i ? `<b>${t('bkLast')}: ${U.fmtDate(i.at)} ${U.fmtTime(i.at)}</b><br>${t('bkCount').replace('{m}', i.m.toLocaleString('en-US')).replace('{k}', i.k).replace('{f}', i.f.toLocaleString('en-US'))}` : `<b>${t('bkNever')}</b>`; };
    U.sheet(`<h3>${t('backup')}</h3><div class="muted" style="line-height:1.6;margin-bottom:12px">${N ? t('bkHelp') : t('bkWeb')}</div>
      ${N ? '<div class="card" id="bi" style="line-height:1.7"></div>' : ''}<div class="bk-bar hidden" id="bb"><i></i></div>
      <button class="btn" id="bn" style="margin-top:14px">${N ? t('bkNow') : t('bkOut')}</button>${N ? `<button class="btn ghost" id="bo" style="margin-top:10px">${t('bkOut')}</button><div class="foot">${t('bkOutHint')}</div>` : ''}`, (s) => {
      const bn = $('#bn', s), bo = $('#bo', s), bar = $('#bb', s);
      const draw = () => { if (N) { $('#bi', s).innerHTML = line(); bo.classList.toggle('hidden', !this.info()); bo.nextElementSibling.classList.toggle('hidden', !this.info()); } };
      const step = (txt, p) => { if (!s.isConnected) return; bar.classList.remove('hidden'); bar.firstElementChild.style.width = Math.round(p * 100) + '%'; bn.textContent = p < 1 ? txt : t('bkNow'); };
      draw();
      bn.onclick = async () => {
        bn.disabled = true; if (bo) bo.disabled = true;
        try { if (N) { await this.run(step); U.toast(t('bkDone')); } else await this.download(); } catch (e) { U.toast(t('offline'), 3500); }
        if (!s.isConnected) return; bn.disabled = false; if (bo) bo.disabled = false; bar.classList.add('hidden'); bn.textContent = N ? t('bkNow') : t('bkOut'); draw();
      };
      if (bo) bo.onclick = async () => { bo.disabled = true; try { await N.backupShare({ name: `Us ${U.day()}` }); } catch (e) { if (!/cancel/i.test(String((e && e.message) || e))) U.toast(t('error')); } bo.disabled = false; };
    });
  },
  // in a browser: the words only
  async download() {
    const D = await this.collect(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([this.page(D, () => null)], { type: 'text/html' })); a.download = `Us ${U.day()}.html`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
});
