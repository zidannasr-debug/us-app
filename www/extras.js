// Memories, star, moon, distance, letters, dreams, touch
const Extras = (window.Extras = {
  // ---------- distance ----------
  async distanceCard(el) {
    const a = U.me, b = U.partner;
    if (!a || !b || a.lat == null || b.lat == null) { el.innerHTML = `<div class="row">${I('plane', 20)}<span class="grow">${t('distance')}</span><span class="link">${t('chooseCity')}</span></div>`; el.onclick = () => U.go('profile'); return; }
    el.onclick = null;
    const d = km(a, b);
    const st = await U.getSettings();
    // half way between you; with a meeting date it moves closer as the day gets nearer (max 60 days)
    let prog = 0.5;
    if (st.meet_date) { const left = new Date(st.meet_date) - Date.now(); prog = left <= 0 ? 1 : Math.max(0.05, 1 - left / (60 * 86400000)); }
    const ca = CITIES.find((c) => c[1] === a.city), cb = CITIES.find((c) => c[1] === b.city);
    const nm = (c, p) => (c ? (LANG === 'ar' ? c[0] : c[1]) : p.city || '');
    // Egypt is to the east: draw Algeria on the left, Egypt on the right whatever the language
    const westA = a.lon < b.lon;
    const L = westA ? { n: nm(ca, a), who: a } : { n: nm(cb, b), who: b }, R = westA ? { n: nm(cb, b), who: b } : { n: nm(ca, a), who: a };
    // the plane sits exactly on the curve and points along it; the two cities stay far enough from the edges for long names
    const k = westA ? prog : 1 - prog, x = 50 + 200 * k, y = 70 - 180 * k * (1 - k), ang = (Math.atan2(-180 * (1 - 2 * k), 200) * 180) / Math.PI + (westA ? 0 : 180);
    el.innerHTML = `<div class="row"><span class="counter grow"><span class="lbl">${t('distance')}</span></span></div><div class="counter"><span class="big">${d.toLocaleString('en-US')}</span> <span class="muted">${t('km')}</span></div>
      <svg viewBox="0 0 300 100" style="width:100%;height:auto;margin-top:6px" dir="ltr">
        <path d="M50 70 Q150 -20 250 70" stroke="var(--muted2)" stroke-width="1.5" stroke-dasharray="3 5" fill="none"/>
        <path d="M50 70 Q150 -20 250 70" stroke="var(--blue)" stroke-width="2" fill="none" pathLength="1" stroke-dasharray="${westA ? prog : 0} 1" ${westA ? '' : `stroke-dashoffset="${-(1 - prog)}"`}/>
        <circle cx="50" cy="70" r="5" fill="var(--pink)"/><circle cx="250" cy="70" r="5" fill="var(--blue)"/>
        <text x="50" y="92" fill="var(--muted)" font-size="11" text-anchor="middle">${h(L.n)}</text>
        <text x="250" y="92" fill="var(--muted)" font-size="11" text-anchor="middle">${h(R.n)}</text>
        <g transform="translate(${x} ${y}) rotate(${ang.toFixed(1)}) translate(-11 -11)" color="var(--blue)"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M21.5 12 3 4.5 6.5 12 3 19.5z" fill="currentColor"/></svg></g>
      </svg>`;
  },

  // ---------- touch together ----------
  touch() {
    const el = document.createElement('div'); el.id = 'touchpad';
    el.innerHTML = `<button class="overlay-close" id="tx">${I('x', 18)}</button><div class="finger me hidden" id="fMe"></div><div class="finger them hidden" id="fThem"></div><div class="overlay-msg" id="tmsg">${t('touchHint')}</div>`;
    document.body.appendChild(el);
    U.send('touch:open'); if (!U.online) U.push('touch');
    let mine = null, theirs = null, metAt = 0;
    const W = () => innerWidth, H = () => innerHeight;
    const place = (f, p) => { if (!p) return f.classList.add('hidden'); f.classList.remove('hidden'); f.style.left = p.x * W() + 'px'; f.style.top = p.y * H() + 'px'; };
    const check = () => {
      const met = mine && theirs && Math.hypot((mine.x - theirs.x) * W(), (mine.y - theirs.y) * H()) < 70;
      el.classList.toggle('met', !!met);
      $('#tmsg', el).textContent = met ? t('touchMet') : mine && !theirs ? t('touchWait') : t('touchHint');
      if (met && Date.now() - metAt > 2500) { metAt = Date.now(); U.beep(523, 200); setTimeout(() => U.beep(784, 300), 180); U.haptic('beat'); }
    };
    const pos = (e) => { const p = e.touches ? e.touches[0] : e; return { x: p.clientX / W(), y: p.clientY / H() }; };
    let last = 0;
    const move = (e) => { if (e.target.closest && e.target.closest('#tx')) return; e.preventDefault(); mine = pos(e); place($('#fMe'), mine); check(); if (Date.now() - last > 60) { last = Date.now(); U.send('touch:pos', mine); } };
    const up = () => { if (!mine) return; mine = null; place($('#fMe'), null); U.send('touch:pos', { up: true }); check(); };
    el.addEventListener('touchstart', move, { passive: false }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
    el.addEventListener('mousedown', move); el.addEventListener('mousemove', (e) => e.buttons && move(e)); el.addEventListener('mouseup', up);
    const onPos = (p) => { theirs = p.up ? null : p; place($('#fThem'), theirs); check(); };
    // their finger doesn't stay on your screen if their app closed or the net dropped
    const onP = () => { if (!U.online) onPos({ up: true }); };
    U.on('touch:pos', onPos); U.on('presence', onP);
    $('#tx', el).onclick = () => { up(); U.off('touch:pos', onPos); U.off('presence', onP); el.remove(); };
  },

  // ---------- moon ----------
  moonPhase(d = new Date()) {
    const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
    const age = ((d / 86400000 - ref) % syn + syn) % syn;
    return { age, frac: age / syn, illum: (1 - Math.cos((2 * Math.PI * age) / syn)) / 2 };
  },
  moonSvg(frac) {
    // lit part drawn with two arcs
    const r = 60, waxing = frac < 0.5, k = Math.cos(2 * Math.PI * frac); // 1 new, -1 full
    const rx = Math.abs(k) * r;
    const outer = waxing ? 1 : 0, inner = (waxing ? k > 0 : k < 0) ? 0 : 1;
    return `<svg viewBox="-70 -70 140 140" class="moon-disc"><defs><radialGradient id="mg"><stop offset="0" stop-color="#fffbe6"/><stop offset="1" stop-color="#e9dcaa"/></radialGradient></defs>
      <circle r="${r}" fill="var(--bg3)"/>
      <path d="M0 ${-r} A${r} ${r} 0 0 ${outer} 0 ${r} A${rx} ${r} 0 0 ${inner} 0 ${-r}Z" fill="url(#mg)"/></svg>`;
  },
});

// ================= MEMORIES =================
U.screens.memories = async (v) => {
  v.innerHTML = `${U.title(t('memories'), null, `<button class="link" id="add">${I('plus', 28)}</button>`)}<div id="ml"><div class="muted">${t('loading')}</div></div>`;
  $('#add').onclick = () => memoryForm();
  const { data, error } = await U.sb.from('memories').select('*').order('day', { ascending: false }).order('created_at', { ascending: false });
  const ml = $('#ml', v); if (!v.isConnected) return;
  if (error) { ml.innerHTML = `<div class="card center muted">${t('offline')}</div>`; return; }
  const pic = (m) => (!m.photo ? '' : Viewer.isVideo(m.photo) ? Viewer.coverHtml(m.photo) : `<img data-media="${h(m.photo)}" alt="">`);
  ml.innerHTML = (data || []).length ? data.map((m) => `<div class="mem" data-id="${m.id}">${pic(m)}
      <div class="in"><div class="timeline-date">${U.fmtDate(m.day)}</div><h3>${h(m.title)}</h3>${m.note ? `<div class="muted" style="white-space:pre-wrap">${h(m.note)}</div>` : ''}</div></div>`).join('')
    : `<div class="card center muted">${t('noMemories')}</div>`;
  U.fillMedia(ml);
  // the photo opens big, the words open the memory to edit it
  $$('.mem', ml).forEach((el) => (el.onclick = (e) => { const m = data.find((x) => x.id === +el.dataset.id); if (m.photo && e.target.closest('img, .vd')) return Viewer.open({ path: m.photo, who: m.title, at: m.day, day: true, mem: false }); memoryForm(m); }));
  let wait = null; const re = () => { clearTimeout(wait); wait = setTimeout(() => U.tab === 'memories' && U.go('memories'), 500); }; // many changes at once redraw once
  U.on('db:memories', re); U.onLeave(() => { clearTimeout(wait); U.off('db:memories', re); }, v);
};
// pre: { from, day } a photo or video from the chat to keep
function memoryForm(m, pre) {
  let photo = m ? m.photo : null, file = null, from = pre && pre.from;
  U.sheet(`<h3>${m ? t('edit') : t('addMemory')}</h3><div class="col">
    <input id="mt" placeholder="${t('title')}" value="${h(m ? m.title : '')}">
    <textarea id="mn" rows="3" placeholder="${t('note')}">${h(m ? m.note || '' : '')}</textarea>
    <input id="md" type="date" value="${m ? m.day : (pre && pre.day) || U.day()}">
    ${from ? `<div class="mem-pre">${Viewer.isVideo(from) ? Viewer.coverHtml(from) : `<img data-media="${h(from)}" alt="">`}</div>` : `<button class="btn ghost" id="mp">📷 ${t('choosePhoto')}</button>`}<div id="mpv" class="muted"></div>
    <button class="btn" id="ms">${t('save')}</button>${m ? `<button class="btn ghost" id="mx" style="color:var(--bad)">${t('delete')}</button>` : ''}</div>`, (s, close) => {
    if (from) { U.fillMedia(s); $('#mt', s).focus(); }
    else $('#mp', s).onclick = async () => { file = await U.pickImage(); if (file) $('#mpv', s).textContent = '✓ ' + file.name; };
    $('#ms', s).onclick = async () => {
      const title = $('#mt', s).value.trim(); if (!title) return $('#mt', s).focus();
      const btn = $('#ms', s), was = m && m.photo; btn.disabled = true; btn.textContent = t('loading');
      try {
        if (file) { photo = await U.upload(await U.compress(file, 2000, 0.85), 'memories', 'jpg'); file = null; }
        if (from) { photo = await U.copyMedia(from, 'memories'); from = null; } // its own copy: deleting the message doesn't lose it
        const row = { title, note: $('#mn', s).value.trim() || null, day: $('#md', s).value || U.day(), photo };
        const r = m ? await U.sb.from('memories').update(row).eq('id', m.id) : await U.sb.from('memories').insert(row);
        if (r.error) throw r.error;
      } catch (e) { btn.disabled = false; btn.textContent = t('save'); return U.toast(t('saveFailed'), 3500); }
      if (was && was !== photo) U.dropMedia([was]);
      if (!m) U.push('memory'); close(); if (pre) U.toast(t('savedMemory')); U.again('memories');
    };
    const x = $('#mx', s); if (x) x.onclick = async () => { if (!(await U.askDel())) return; const { error } = await U.sb.from('memories').delete().eq('id', m.id); if (error) return U.toast(t('offline')); if (m.photo) U.dropMedia([m.photo]); close(); U.again('memories'); };
  });
}

// ================= STAR =================
U.screens.star = (v) => {
  const s = C.star;
  v.innerHTML = `${U.title(t('star'), 'more')}<div class="muted" style="margin:-6px 4px 12px">${h(s.name)}</div>
    <div id="aladin" dir="ltr"></div>
    <div class="muted center" style="margin-top:6px" dir="ltr">RA ${h(s.ra)} · DEC ${h(s.dec)}</div>
    <div class="card" style="margin-top:12px"><h3>${t('starWhere')}</h3><div id="sw" class="center"></div><div id="point" class="center"></div>
      <button class="btn" id="go" style="margin-top:12px">${I('compass', 20)} ${t('starTap')}</button></div>`;
  // real sky survey image (Aladin Lite, CDS Strasbourg)
  const box = $('#aladin', v), sky = () => A.init.then(() => {
    if (!box.isConnected) return;
    const al = A.aladin('#aladin', { survey: 'P/DSS2/color', fov: 0.4, target: `${s.raDeg} ${s.decDeg}`, showReticle: true, showZoomControl: true, showLayersControl: false, showGotoControl: false, showFullscreenControl: false, showFrame: false, showCooGridControl: false, showSimbadPointerControl: false, showProjectionControl: false, showSettingsControl: false, showShareControl: false, showStatusBar: false, showCooLocation: false, showFov: false });
    window._al = al;
  }).catch(noSky);
  const noSky = () => { if (box.isConnected && !box.children.length) box.innerHTML = `<div class="center" style="color:#fff;padding-top:130px"><div style="font-size:44px">✦</div><div style="opacity:.6;font-size:14px">${t('skyOff')}</div></div>`; };
  // the sky program loads once and is used again next time
  if (window.A && A.init) sky(); else { const sc = document.createElement('script'); sc.src = 'https://aladin.cds.unistra.fr/AladinLite/api/v3/latest/aladin.js'; sc.onload = sky; sc.onerror = () => { sc.remove(); noSky(); }; document.body.appendChild(sc); }
  const info = () => {
    const me = U.me; if (me.lat == null) { $('#sw').textContent = t('starSet'); return null; }
    const { alt, az } = altAz(s.raDeg, s.decDeg, me.lat, me.lon, new Date());
    $('#sw').innerHTML = `<div style="font-size:16px;font-weight:600">${alt > 0 ? t('starUp') : t('starBelow')}</div><div class="muted">${t('alt')} ${alt.toFixed(0)}° · ${t('az')} ${az.toFixed(0)}° ${compassName(az)}</div>`;
    return { alt, az };
  };
  info(); const iv = setInterval(info, 30000);
  let handler = null;
  $('#go').onclick = async () => {
    const pos = info(); if (!pos) return;
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { try { if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') return; } catch (e) { return; } }
    if (handler) return;
    $('#point').innerHTML = `<div class="arrow" id="arw"><svg viewBox="0 0 24 24" width="84" height="84" aria-hidden="true"><path d="M12 2 19.5 20.5 12 16.4 4.5 20.5Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg></div><div id="aim" class="muted">${t('starPoint')}</div>`;
    const me = U.me, was = { ok: false, a: 0 };
    handler = (e) => {
      const heading = e.webkitCompassHeading != null ? e.webkitCompassHeading : 360 - (e.alpha || 0);
      const p = altAz(s.raDeg, s.decDeg, me.lat, me.lon, new Date());
      const tilt = Math.max(-90, Math.min(90, (e.beta || 0) - 90)); // phone held up: beta≈90 → looking at horizon
      const dAz = ((p.az - heading + 540) % 360) - 180, dAlt = p.alt - tilt;
      let ang = Math.atan2(dAz, dAlt) * 180 / Math.PI; ang += 360 * Math.round((was.a - ang) / 360); was.a = ang; // turn the short way round
      const a = $('#arw'); if (a) a.style.transform = `rotate(${ang}deg)`;
      const ok = Math.abs(dAz) < 10 && Math.abs(dAlt) < 10;
      const aim = $('#aim'); if (aim) aim.textContent = ok ? t('starFound') : t('starPoint');
      if (ok && !was.ok) U.haptic('beat'); was.ok = ok;
      if (a) a.style.color = ok ? 'var(--yellow)' : 'var(--accent)';
    };
    addEventListener('deviceorientation', handler);
  };
  U.onLeave(() => { clearInterval(iv); if (handler) removeEventListener('deviceorientation', handler); });
};
function altAz(raDeg, decDeg, lat, lon, date) {
  const r = Math.PI / 180, jd = date / 86400000 + 2440587.5, d = jd - 2451545.0;
  const gmst = (280.46061837 + 360.98564736629 * d) % 360;
  const ha = ((gmst + lon - raDeg) % 360 + 360) % 360;
  const sinAlt = Math.sin(decDeg * r) * Math.sin(lat * r) + Math.cos(decDeg * r) * Math.cos(lat * r) * Math.cos(ha * r);
  const alt = Math.asin(sinAlt);
  const cosA = (Math.sin(decDeg * r) - Math.sin(alt) * Math.sin(lat * r)) / (Math.cos(alt) * Math.cos(lat * r));
  let az = Math.acos(Math.max(-1, Math.min(1, cosA))) / r;
  if (Math.sin(ha * r) > 0) az = 360 - az;
  return { alt: alt / r, az };
}
function compassName(az) {
  const ar = ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'], en = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return (LANG === 'ar' ? ar : en)[Math.round(az / 45) % 8];
}

// ================= MOON =================
U.screens.moon = async (v) => {
  const ph = Extras.moonPhase();
  const names = LANG === 'ar' ? ['محاق', 'هلال أول', 'تربيع أول', 'أحدب متزايد', 'بدر', 'أحدب متناقص', 'تربيع أخير', 'هلال أخير'] : ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  const name = names[Math.round(ph.frac * 8) % 8];
  v.innerHTML = `${U.title(t('moon'), 'more')}<div class="card center" id="mc">${Extras.moonSvg(ph.frac)}<h3>${name}</h3><div class="muted">${Math.round(ph.illum * 100)}%</div></div>
    <button class="btn" id="look" style="margin-top:14px">${t('lookMoon')}</button><div id="ml" class="card" style="margin-top:12px"></div>`;
  const list = async () => {
    const { data } = await U.sb.from('moon_looks').select('*').order('created_at', { ascending: false }).limit(10);
    const el = $('#ml', v); if (!v.isConnected) return;
    el.innerHTML = (data || []).map((l) => `<div class="list-item">${I('moon', 20)}<div class="grow">${l.author === U.uid ? t('you') : h(U.partnerName())}</div><div class="muted">${U.ago(l.created_at)}</div></div>`).join('') || `<div class="muted center">${t('moonEmpty')}</div>`;
  };
  list();
  $('#look').onclick = async () => {
    const btn = $('#look', v); if (btn.disabled) return; btn.disabled = true; setTimeout(() => (btn.disabled = false), 3000);
    const { error } = await U.sb.from('moon_looks').insert({}); if (error) return U.toast(t('offline'));
    const since = new Date(Date.now() - 10 * 60000).toISOString();
    const { data } = await U.sb.from('moon_looks').select('id').neq('author', U.uid).gte('created_at', since).limit(1);
    if (data && data.length) { U.push('moonboth'); together(); } else { U.push('moon'); U.toast(t('moonWait'), 3500); }
    list();
  };
  const together = () => { U.burst('🌕'); const c = $('#mc'); if (c) c.classList.add('glow'); U.toast(t('moonTogether'), 4000); };
  const onLook = async (p) => {
    if (!p.new || p.new.author === U.uid) return list();
    const since = new Date(Date.now() - 10 * 60000).toISOString();
    const { data } = await U.sb.from('moon_looks').select('id').eq('author', U.uid).gte('created_at', since).limit(1);
    if (data && data.length) together();
    list();
  };
  U.on('db:moon_looks', onLook); U.onLeave(() => U.off('db:moon_looks', onLook), v);
};

// ================= LETTERS =================
U.screens.letters = async (v) => {
  v.innerHTML = `${U.title(t('letters'), 'more', `<button class="link" id="nw">${I('plus', 28)}</button>`)}<div id="ll"></div>`;
  $('#nw').onclick = () => {
    const toF = U.partner && U.partner.gender === 'f';
    const ideas = LANG === 'ar'
      ? (toF ? ['افتحيه لما تزعلي', 'افتحيه لما أوحشك', 'افتحيه لما تحتاجي تضحكي', 'افتحيه قبل ما تنامي', 'افتحيه لما تقلقي'] : ['افتحه لما تزعل', 'افتحه لما أوحشك', 'افتحه لما تحتاج تضحك', 'افتحه قبل ما تنام', 'افتحه لما تقلق'])
      : ['Open when you are sad', 'Open when you miss me', 'Open when you need a laugh', 'Open before you sleep', 'Open when you are worried'];
    U.sheet(`<h3>${t('newLetter')}</h3><div class="col"><input id="lt" placeholder="${t('openWhen')}" list="lid"><datalist id="lid">${ideas.map((i) => `<option value="${h(i)}">`).join('')}</datalist>
      <textarea id="lb" rows="7" placeholder="${t('letterBody')}"></textarea><button class="btn" id="ls">${t('send')}</button></div>`, (s, close) => {
      $('#ls', s).onclick = async () => { const title = $('#lt', s).value.trim(), body = $('#lb', s).value.trim(); if (!title || !body) return;
        $('#ls', s).disabled = true;
        const { error } = await U.sb.from('letters').insert({ title, body }); if (error) { $('#ls', s).disabled = false; return U.toast(t('saveFailed'), 3500); }
        U.push('letter'); close(); U.again('letters'); };
    });
  };
  let wait = null; const re = () => { clearTimeout(wait); wait = setTimeout(() => U.tab === 'letters' && U.go('letters'), 500); };
  U.on('db:letters', re); U.onLeave(() => { clearTimeout(wait); U.off('db:letters', re); }, v);
  const { data, error } = await U.sb.from('letters').select('*').order('created_at', { ascending: false });
  const ll = $('#ll', v); if (!v.isConnected) return;
  if (error) { ll.innerHTML = `<div class="card center muted">${t('offline')}</div>`; return; }
  const forMe = (data || []).filter((l) => l.author !== U.uid), mine = (data || []).filter((l) => l.author === U.uid);
  const card = (l, own) => `<button class="letter" data-id="${l.id}"><span class="seal ${l.opened_at ? 'open' : ''}">${I('envelope', 28)}</span><div class="grow"><h3>${h(l.title)}</h3><div class="muted">${own ? (l.opened_at ? t('opened') + ' ✓' : (LANG === 'ar' ? 'لسه ما اتفتحش' : 'Not opened yet')) : l.opened_at ? t('opened') : t('open')}</div></div>${I('chevron', 18, 'chev')}</button>`;
  ll.innerHTML = `<h2>${t('forYou')}</h2>${forMe.map((l) => card(l, false)).join('') || `<div class="card muted">${t('noLettersYou')}</div>`}<h2>${t('fromMe')}</h2>${mine.map((l) => card(l, true)).join('') || `<div class="card muted">${t('noLettersMe')}</div>`}`;
  $$('.letter', ll).forEach((el) => (el.onclick = async () => {
    const l = data.find((x) => x.id === +el.dataset.id);
    // opened just now: the seal opens here without waiting for the server
    if (l.author !== U.uid && !l.opened_at) { l.opened_at = new Date().toISOString(); U.sb.from('letters').update({ opened_at: l.opened_at }).eq('id', l.id).then(() => {}, () => {}); $('.seal', el).classList.add('open'); $('.muted', el).textContent = t('opened'); }
    U.sheet(`<h3><bdi>${h(l.title)}</bdi></h3><div class="own" style="white-space:pre-wrap;line-height:1.7;font-size:17px">${h(l.body)}</div>${l.author === U.uid ? `<button class="btn ghost" id="ld" style="margin-top:14px;color:var(--bad)">${t('delete')}</button>` : ''}`, (s, close) => {
      const d = $('#ld', s); if (d) d.onclick = async () => { if (!(await U.askDel())) return; const { error: e2 } = await U.sb.from('letters').delete().eq('id', l.id); if (e2) return U.toast(t('offline')); close(); U.again('letters'); };
    });
  }));
};

// ================= DREAMS =================
U.screens.dreams = async (v) => {
  v.innerHTML = `${U.title(t('dreams'), 'more')}<div class="group"><div class="dream"><button class="chk" id="da" style="border:0;color:var(--accent)">${I('plusC', 24)}</button><input id="dn" placeholder="${t('addDream')}" style="padding:0;background:none"></div></div><div class="foot" id="dc"></div><div class="group" style="margin-top:8px" id="dl"></div>`;
  const load = async () => {
    const { data } = await U.sb.from('dreams').select('*').order('done_at', { nullsFirst: true }).order('created_at', { ascending: false });
    const dl = $('#dl', v); if (!v.isConnected) return;
    const done = (data || []).filter((d) => d.done_at).length;
    $('#dc').textContent = `${frac(done, (data || []).length)} ${t('dreamsDone')}`;
    dl.classList.toggle('hidden', !(data || []).length);
    dl.innerHTML = (data || []).map((d) => `<div class="dream ${d.done_at ? 'done' : ''}" data-id="${d.id}"><button class="chk">${d.done_at ? '✓' : ''}</button><div class="tx grow">${h(d.text)}</div><button class="muted" data-x="${d.id}">${I('x', 16)}</button></div>`).join('');
    $$('.chk', dl).forEach((b) => (b.onclick = async () => { const id = +b.parentNode.dataset.id; const d = data.find((x) => x.id === id);
      const { error } = await U.sb.from('dreams').update({ done_at: d.done_at ? null : new Date().toISOString() }).eq('id', id); if (error) return U.toast(t('offline')); if (!d.done_at) U.burst('🎉'); load(); }));
    $$('[data-x]', dl).forEach((b) => (b.onclick = async () => { if (!(await U.askDel())) return; const { error } = await U.sb.from('dreams').delete().eq('id', +b.dataset.x); if (error) return U.toast(t('offline')); load(); }));
  };
  let adding = false;
  const add = async () => { const inp = $('#dn', v), text = inp.value.trim(); if (!text || adding) return; adding = true; const { error } = await U.sb.from('dreams').insert({ text }); adding = false; if (error) return U.toast(t('saveFailed'), 3500); inp.value = ''; load(); };
  $('#da').onclick = add; $('#dn').onkeydown = (e) => e.key === 'Enter' && add();
  load();
  U.on('db:dreams', load); U.onLeave(() => U.off('db:dreams', load), v);
};

U.on('touch:open', () => { if (!$('#touchpad')) { U.toast('👆 ' + U.partnerName() + ' · ' + t('touch'), 5000); const el = $('#toast'); if (el) el.onclick = () => Extras.touch(); } });
