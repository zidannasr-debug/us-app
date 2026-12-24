// فضفضة (vent: the other one only listens, no replies) and خواطر (thoughts: anyone can comment)
const Notes = (window.Notes = {
  // record a short voice note inside a sheet; returns { start, stop } and calls done(blob, ext)
  recorder(btn, done) {
    let rec = null, chunks = [], stream = null;
    btn.onclick = async () => {
      if (rec) { rec.stop(); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { U.toast(t('micDenied') || t('error')); return; }
      const mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
      rec = new MediaRecorder(stream, { mimeType: mime }); chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach((x) => x.stop()); const b = new Blob(chunks, { type: mime }); rec = null; btn.classList.remove('on'); btn.innerHTML = `${I('mic', 20)} ${t('recDone')}`; done(b, mime.includes('mp4') ? 'm4a' : 'webm'); };
      rec.start(); btn.classList.add('on'); btn.innerHTML = `${I('stop', 20)} ${t('recStop')}`;
    };
  },
  who(id) { return id === U.uid ? (LANG === 'ar' ? 'انت' : 'You') : U.partnerName(); },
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
      Notes.recorder($('#vr', s), (b, ext) => (voice = { b, ext }));
      $('#vs', s).onclick = async () => {
        const body = $('#vb', s).value.trim(); if (!body && !voice) return;
        $('#vs', s).disabled = true;
        let path = null; try { if (voice) path = await U.upload(voice.b, 'vent', voice.ext); } catch (e) { U.toast(t('error')); $('#vs', s).disabled = false; return; }
        const { error } = await U.sb.from('vents').insert({ body: body || null, voice: path });
        if (error) { U.toast(t('error')); $('#vs', s).disabled = false; return; }
        close(); U.go('vent');
      };
    });
  };
  const { data } = await U.sb.from('vents').select('*').order('created_at', { ascending: false });
  const vl = $('#vl'); if (!vl) return;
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
  vl.querySelectorAll('[data-heard]').forEach((b) => (b.onclick = async () => { b.disabled = true; await U.sb.from('vents').update({ heard_at: new Date().toISOString() }).eq('id', +b.dataset.heard); U.haptic('light'); U.go('vent'); }));
  vl.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirm(t('confirmDelete'))) return;
    const m = list.find((x) => x.id === +b.dataset.del); if (m && m.voice) await U.sb.storage.from('media').remove([m.voice]);
    await U.sb.from('vents').delete().eq('id', +b.dataset.del); U.go('vent');
  }));
  const re = () => U.tab === 'vent' && U.go('vent');
  U.on('db:vents', re); U.onLeave(() => U.off('db:vents', re));
};

// ---------------- خواطر ----------------
U.screens.thoughts = async (v) => {
  v.innerHTML = `${U.title(t('thoughts'), 'more', `<button class="link" id="nw">${I('plus', 28)}</button>`)}<div id="tl"><div class="muted">${t('loading')}</div></div>`;
  $('#nw').onclick = () => U.sheet(`<h3>${t('thoughtNew')}</h3><div class="col"><textarea id="tb" rows="7" placeholder="${t('thoughtPh')}"></textarea><button class="btn" id="ts">${t('send')}</button></div>`, (s, close) => {
    $('#ts', s).onclick = async () => { const body = $('#tb', s).value.trim(); if (!body) return; $('#ts', s).disabled = true; await U.sb.from('thoughts').insert({ body }); close(); U.go('thoughts'); };
  });
  const [{ data: th }, { data: cm }] = await Promise.all([U.sb.from('thoughts').select('*').order('created_at', { ascending: false }), U.sb.from('thought_comments').select('*').order('created_at', { ascending: true })]);
  const tl = $('#tl'); if (!tl) return;
  const comments = cm || [], list = th || [];
  const count = (id) => comments.filter((c) => c.thought_id === id).length;
  tl.innerHTML = list.length ? list.map((x) => `<button class="thought" data-id="${x.id}"><div class="vhead"><b>${h(Notes.who(x.author))}</b><span class="muted">${U.ago(x.created_at)}</span></div>
    <div class="vbody">${h(x.body)}</div><div class="tfoot muted">${I('reply', 16)} ${count(x.id) ? `${count(x.id)} ${t('commentsN')}` : t('addComment')}</div></button>`).join('') : `<div class="empty-note">${t('thoughtEmpty')}</div>`;
  const open = (id) => {
    const x = list.find((y) => y.id === id); if (!x) return;
    const cs = comments.filter((c) => c.thought_id === id);
    U.sheet(`<div class="vhead"><b>${h(Notes.who(x.author))}</b><span class="muted">${U.ago(x.created_at)}</span></div><div class="vbody big">${h(x.body)}</div>
      <div class="tcomments">${cs.map((c) => `<div class="tc ${c.author === U.uid ? 'me' : ''}"><b>${h(Notes.who(c.author))}</b> ${h(c.body)}${c.author === U.uid ? `<button class="link" data-cdel="${c.id}">${I('trash', 14)}</button>` : ''}</div>`).join('') || `<div class="muted">${t('noComments')}</div>`}</div>
      <div class="tcin"><input id="ci" placeholder="${t('commentPh')}"><button class="btn small" id="cs">${t('send')}</button></div>
      ${x.author === U.uid ? `<button class="btn ghost" id="td" style="margin-top:12px;color:var(--bad)">${t('delete')}</button>` : ''}`, (s, close) => {
      const send = async () => { const body = $('#ci', s).value.trim(); if (!body) return; $('#cs', s).disabled = true; await U.sb.from('thought_comments').insert({ thought_id: id, body }); close(); await U.go('thoughts'); setTimeout(() => Notes._open && Notes._open(id), 450); };
      $('#cs', s).onclick = send; $('#ci', s).onkeydown = (e) => { if (e.key === 'Enter') send(); };
      s.querySelectorAll('[data-cdel]').forEach((b) => (b.onclick = async () => { await U.sb.from('thought_comments').delete().eq('id', +b.dataset.cdel); close(); await U.go('thoughts'); setTimeout(() => Notes._open && Notes._open(id), 450); }));
      const d = $('#td', s); if (d) d.onclick = async () => { if (!confirm(t('confirmDelete'))) return; await U.sb.from('thoughts').delete().eq('id', id); close(); U.go('thoughts'); };
    });
  };
  tl.querySelectorAll('.thought').forEach((b) => (b.onclick = () => open(+b.dataset.id)));
  Notes._open = open;
  const re = () => U.tab === 'thoughts' && !document.querySelector('.sheet') && U.go('thoughts');
  U.on('db:thoughts', re); U.on('db:thought_comments', re);
  U.onLeave(() => { U.off('db:thoughts', re); U.off('db:thought_comments', re); });
};
