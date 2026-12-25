// فضفضة (vent: the other one only listens, no replies) and خواطر (thoughts: anyone can comment)
const Notes = (window.Notes = {
  // record a voice note inside a sheet: done(blob, ext) when it stops. Closing the sheet turns the microphone off,
  // and stop() finishes a recording that is still running, so pressing "send" while recording keeps it
  recorder(btn, done, close) {
    let rec = null, chunks = [], stream = null, gone = false, asking = false, ended = null;
    if (close && close.on) close.on(() => { gone = true; if (rec) { rec.onstop = null; rec.stop(); rec = null; stream.getTracks().forEach((x) => x.stop()); } });
    btn.onclick = async () => {
      if (rec) { rec.stop(); return; }
      if (asking) return; asking = true;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { U.toast(U.micErr(e), 3500); return; } finally { asking = false; }
      if (gone) return stream.getTracks().forEach((x) => x.stop());
      const mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
      rec = new MediaRecorder(stream, { mimeType: mime }); chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach((x) => x.stop()); const b = new Blob(chunks, { type: mime }); rec = null; btn.classList.remove('on'); btn.innerHTML = `${I('mic', 20)} ${t('recDone')}`; done(b, mime.includes('mp4') ? 'm4a' : 'webm'); if (ended) ended(); };
      rec.start(); btn.classList.add('on'); btn.innerHTML = `${I('stop', 20)} ${t('recStop')}`;
    };
    return { stop: () => (rec ? new Promise((r) => { ended = r; rec.stop(); }) : Promise.resolve()) };
  },
  who(id) { return id === U.uid ? t('you') : U.partnerName(); },
  audio(path) { return `<audio controls preload="none" data-media="${h(path)}"></audio>`; },
  async fillMedia(root) { for (const a of root.querySelectorAll('[data-media]')) { const u = await U.mediaUrl(a.dataset.media); if (u) a.src = u; } },
});

// ---------------- فضفضة ----------------
U.screens.vent = async (v) => {
  v.innerHTML = `${U.title(t('vent'), 'more', `<button class="link" id="nw">${I('plus', 28)}</button>`)}
    <div class="vent-rule">${I('lock', 18)}<span>${t('ventRule')}</span></div><div id="vl"><div class="muted">${t('loading')}</div></div>`;
  $('#nw').onclick = () => {
    let voice = null;
    U.sheet(`<h3>${t('ventNew')}</h3><div class="col"><textarea id="vb" rows="7" placeholder="${t('ventPh')}"></textarea>
      <button class="btn ghost" id="vr">${I('mic', 20)} ${t('recVoice')}</button><div class="muted" style="font-size:13px">${t('ventHint')}</div>
      <button class="btn" id="vs">${t('send')}</button></div>`, (s, close) => {
      const mic = Notes.recorder($('#vr', s), (b, ext) => (voice = { b, ext }), close);
      $('#vs', s).onclick = async () => {
        await mic.stop();
        const body = $('#vb', s).value.trim(); if (!body && !voice) return;
        $('#vs', s).disabled = true;
        let path = null; try { if (voice) path = voice.path = voice.path || (await U.upload(voice.b, 'vent', voice.ext)); } catch (e) { U.toast(t('saveFailed'), 3500); $('#vs', s).disabled = false; return; }
        const { error } = await U.sb.from('vents').insert({ body: body || null, voice: path });
        if (error) { U.toast(t('saveFailed'), 3500); $('#vs', s).disabled = false; return; }
        close(); U.push('vent'); U.again('vent');
      };
    });
  };
  let wait = null; const re = () => { clearTimeout(wait); wait = setTimeout(() => U.tab === 'vent' && U.go('vent'), 400); };
  U.on('db:vents', re); U.onLeave(() => { clearTimeout(wait); U.off('db:vents', re); }, v);
  const { data, error: bad } = await U.sb.from('vents').select('*').order('created_at', { ascending: false });
  const vl = $('#vl', v); if (!v.isConnected) return;
  if (bad) { vl.innerHTML = `<div class="empty-note">${t('offline')}</div>`; return; }
  const list = data || [];
  vl.innerHTML = list.length ? list.map((m) => {
    const mine = m.author === U.uid;
    const foot = mine
      ? `<span class="muted">${m.heard_at ? t('heardDone') : t('notHeard')}</span><button class="link vdel" data-del="${m.id}">${I('trash', 18)}</button>`
      : m.heard_at ? `<span class="muted">${t('youHeard')}</span>` : `<button class="btn small vheard" data-heard="${m.id}">${t('heard')}</button>`;
    return `<div class="vent ${mine ? 'me' : ''}"><div class="vhead"><b>${h(Notes.who(m.author))}</b><span class="muted">${U.ago(m.created_at)}</span></div>
      ${m.body ? `<div class="vbody">${h(m.body)}</div>` : ''}${m.voice ? Notes.audio(m.voice) : ''}<div class="vfoot">${foot}</div></div>`;
  }).join('') : `<div class="empty-note">${t('ventEmpty')}</div>`;
  Notes.fillMedia(vl);
  vl.querySelectorAll('[data-heard]').forEach((b) => (b.onclick = async () => { b.disabled = true; const { error } = await U.sb.from('vents').update({ heard_at: new Date().toISOString() }).eq('id', +b.dataset.heard); if (error) { b.disabled = false; return U.toast(t('offline')); } U.haptic('light'); U.push('heard'); U.again('vent'); }));
  vl.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!(await U.askDel())) return;
    const { error } = await U.sb.from('vents').delete().eq('id', +b.dataset.del); if (error) return U.toast(t('offline'));
    const m = list.find((x) => x.id === +b.dataset.del); if (m && m.voice) U.sb.storage.from('media').remove([m.voice]);
    U.again('vent');
  }));
};

// ---------------- خواطر ----------------
U.screens.thoughts = async (v) => {
  v.innerHTML = `${U.title(t('thoughts'), 'more', `<button class="link" id="nw">${I('plus', 28)}</button>`)}<div id="tl"><div class="muted">${t('loading')}</div></div>`;
  $('#nw').onclick = () => U.sheet(`<h3>${t('thoughtNew')}</h3><div class="col"><textarea id="tb" rows="7" placeholder="${t('thoughtPh')}"></textarea><button class="btn" id="ts">${t('send')}</button></div>`, (s, close) => {
    $('#ts', s).onclick = async () => { const body = $('#tb', s).value.trim(); if (!body) return; $('#ts', s).disabled = true; const { error } = await U.sb.from('thoughts').insert({ body }); if (error) { $('#ts', s).disabled = false; return U.toast(t('saveFailed'), 3500); } close(); U.push('thought'); U.again('thoughts'); };
  });
  // while a thought is open only its comments refresh; the page behind it waits until it closes
  let wait = null; const re = () => { clearTimeout(wait); wait = setTimeout(() => { if (U.tab !== 'thoughts') return; if (document.querySelector('.sheet')) return Notes._live && Notes._live(); U.go('thoughts'); }, 400); };
  U.on('db:thoughts', re); U.on('db:thought_comments', re);
  U.onLeave(() => { clearTimeout(wait); U.off('db:thoughts', re); U.off('db:thought_comments', re); }, v);
  const [{ data: th, error: bad }, { data: cm }] = await Promise.all([U.sb.from('thoughts').select('*').order('created_at', { ascending: false }), U.sb.from('thought_comments').select('*').order('created_at', { ascending: true })]);
  const tl = $('#tl', v); if (!v.isConnected) return;
  if (bad) { tl.innerHTML = `<div class="empty-note">${t('offline')}</div>`; return; }
  let comments = cm || []; const list = th || [];
  const count = (id) => comments.filter((c) => c.thought_id === id).length;
  tl.innerHTML = list.length ? list.map((x) => `<button class="thought" data-id="${x.id}"><div class="vhead"><b>${h(Notes.who(x.author))}</b><span class="muted">${U.ago(x.created_at)}</span></div>
    <div class="vbody">${h(x.body)}</div><div class="tfoot muted">${I('reply', 16)} ${count(x.id) ? nTxt(count(x.id), 'comment') : t('addComment')}</div></button>`).join('') : `<div class="empty-note">${t('thoughtEmpty')}</div>`;
  const open = (id) => {
    const x = list.find((y) => y.id === id); if (!x) return;
    const cs = () => comments.filter((c) => c.thought_id === id).map((c) => `<div class="tc ${c.author === U.uid ? 'me' : ''}"><b><bdi>${h(Notes.who(c.author))}</bdi></b> <bdi>${h(c.body)}</bdi>${c.author === U.uid ? `<button class="link" data-cdel="${c.id}" aria-label="${t('delete')}">${I('trash', 14)}</button>` : ''}</div>`).join('') || `<div class="muted">${t('noComments')}</div>`;
    U.sheet(`<div class="vhead"><b>${h(Notes.who(x.author))}</b><span class="muted">${U.ago(x.created_at)}</span></div><div class="vbody big">${h(x.body)}</div>
      <div class="tcomments">${cs()}</div>
      <div class="tcin"><input id="ci" placeholder="${t('commentPh')}"><button class="btn small" id="cs">${t('send')}</button></div>
      ${x.author === U.uid ? `<button class="btn ghost" id="td" style="margin-top:12px;color:var(--bad)">${t('delete')}</button>` : ''}`, (s, close) => {
      const tc = s.querySelector('.tcomments');
      const draw = () => { tc.innerHTML = cs(); tc.querySelectorAll('[data-cdel]').forEach((b) => (b.onclick = async () => { const { error } = await U.sb.from('thought_comments').delete().eq('id', +b.dataset.cdel); if (error) return U.toast(t('offline')); live(); })); };
      const live = async () => { const { data } = await U.sb.from('thought_comments').select('*').order('created_at', { ascending: true }); if (data) { comments = data; draw(); } };
      Notes._live = live; close.on(() => { Notes._live = null; if (U.tab === 'thoughts') U.go('thoughts'); });
      const send = async () => { const inp = $('#ci', s), body = inp.value.trim(); if (!body || $('#cs', s).disabled) return; $('#cs', s).disabled = true; const { error } = await U.sb.from('thought_comments').insert({ thought_id: id, body }); $('#cs', s).disabled = false; if (error) return U.toast(t('saveFailed'), 3500); inp.value = ''; if (x.author !== U.uid) U.push('comment'); await live(); };
      $('#cs', s).onclick = send; $('#ci', s).onkeydown = (e) => { if (e.key === 'Enter') send(); };
      draw();
      const d = $('#td', s); if (d) d.onclick = async () => { if (!(await U.askDel())) return; const { error } = await U.sb.from('thoughts').delete().eq('id', id); if (error) return U.toast(t('offline')); close(); };
    });
  };
  tl.querySelectorAll('.thought').forEach((b) => (b.onclick = () => open(+b.dataset.id)));
};
