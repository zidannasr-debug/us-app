// Full-screen photos and videos: pinch or double-tap to zoom, pull down to close, keep a copy in the memories, share
const Viewer = (window.Viewer = {
  isVideo(path) { return /\.(mp4|mov|m4v|webm)$/i.test(path || ''); },
  // a video's file name carries its length and size, and its cover has the same name: 1790000000-ab12c_14_720x1280.mp4 / .jpg
  info(path) { const m = /_(\d+)_(\d+)x(\d+)\.\w+$/.exec(path || ''); return { d: m ? +m[1] : 0, w: m ? +m[2] : 9, h: m ? +m[3] : 16, cover: String(path || '').replace(/\.\w+$/, '.jpg') }; },
  len(d) { return `${Math.floor(d / 60)}:${String(Math.round(d % 60)).padStart(2, '0')}`; },
  // the cover with a play button, for the chat and the memories
  coverHtml(path, src) { const i = this.info(path); return `<div class="vd" style="--r:${(i.w / i.h).toFixed(3)}"><img class="ph" ${src ? `src="${src}"` : `data-media="${h(i.cover)}"`} alt="${t('video')}"><span class="vd-play">${I('play', 26)}</span>${i.d ? `<span class="vd-len">${this.len(i.d)}</span>` : ''}</div>`; },

  // o: { path, who, at, day (for the memory), menu (the message's own menu), mem: false when it already is a memory }
  async open(o) {
    if ($('#viewer')) return;
    const vid = this.isVideo(o.path), el = document.createElement('div'); el.id = 'viewer';
    el.innerHTML = `<div class="vw-stage">${vid ? `<video controls autoplay playsinline preload="auto"></video>` : '<img alt="">'}</div>
      <div class="vw-bar vw-top"><button class="vw-b" data-a="x" aria-label="${t('close')}">${I('x', 20)}</button><div class="vw-ttl"><b><bdi>${h(o.who || '')}</bdi></b>${o.at ? `<small>${U.fmtDate(o.at)}${o.day ? '' : ' · ' + U.fmtTime(o.at)}</small>` : ''}</div>${o.menu ? `<button class="vw-b" data-a="menu" aria-label="${t('more')}">${I('more', 22)}</button>` : '<span class="vw-b off"></span>'}</div>
      <div class="vw-bar vw-bot">${o.mem === false ? '' : `<button class="vw-t" data-a="mem">${I('photo', 20)}${t('toMemories')}</button>`}<button class="vw-t hidden" data-a="share">${I('share', 20)}${t('share')}</button></div>`;
    document.body.appendChild(el); if (U.bars) U.bars(true);
    const stage = $('.vw-stage', el), pic = stage.firstElementChild;
    const close = () => { if (el._gone) return; el._gone = true; if (vid) { pic.pause(); pic.removeAttribute('src'); pic.load(); } el.classList.add('out'); if (U.bars) U.bars(); setTimeout(() => el.remove(), 200); };
    el._close = close;
    if (vid) U.mediaUrl(this.info(o.path).cover).then((c) => { if (c && !el._gone) pic.poster = c; });
    const url = o.url || (await U.mediaUrl(o.path)); if (el._gone) return;
    if (!url) { close(); return U.toast(t('offline')); }
    pic.src = url; if (vid) pic.play().catch(() => {});
    $$('[data-a]', el).forEach((b) => (b.onclick = (e) => {
      e.stopPropagation(); const a = b.dataset.a;
      if (a === 'share') return this.share(url, o.path, b);
      close(); if (a === 'menu') o.menu(); if (a === 'mem') memoryForm(null, { from: o.path, day: o.at ? U.day(new Date(o.at)) : U.day() });
    }));
    // the iPhone's own share sheet: save to Photos, AirDrop, WhatsApp…
    const sh = $('[data-a="share"]', el);
    if (P.UsNative) sh.classList.remove('hidden');
    else if (!vid && navigator.canShare) try { const b = await (await fetch(url)).blob(), f = new File([b], 'us.jpg', { type: b.type || 'image/jpeg' }); if (navigator.canShare({ files: [f] })) { this._f = f; sh.classList.remove('hidden'); } } catch (e) {}
    if (!vid) return this.zoom(stage, pic, el, close);
    // over a video the buttons step aside after a moment; a touch brings them back
    let hide = null; const show = () => { el.classList.remove('bare'); clearTimeout(hide); hide = setTimeout(() => el.classList.add('bare'), 3200); };
    el.addEventListener('pointerdown', show); show();
  },
  async share(url, path, b) {
    b.disabled = true;
    try { if (P.UsNative) await P.UsNative.share({ url: await U.netUrl(path), name: path.split('/').pop() }); else await navigator.share({ files: [this._f] }); } catch (e) { if (!/abort|cancel/i.test(String((e && (e.name + e.message)) || ''))) U.toast(t('error')); }
    b.disabled = false;
  },

  // fingers on the photo. (x, y) is how far it moved from the middle, s how big it is
  zoom(stage, img, el, close) {
    let s = 1, x = 0, y = 0, from = null, moved = false, tapAt = 0, tapT = null; const F = new Map();
    const paint = (soft) => { img.style.transition = soft ? 'transform .24s cubic-bezier(.2,.8,.3,1)' : 'none'; img.style.transform = `translate(${x}px, ${y}px) scale(${s})`; };
    const mid = () => { const r = stage.getBoundingClientRect(), p = [...F.values()]; return { x: p.reduce((a, q) => a + q.x, 0) / p.length - r.left - r.width / 2, y: p.reduce((a, q) => a + q.y, 0) / p.length - r.top - r.height / 2 }; };
    const gap = () => { const [a, b] = [...F.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
    const keep = () => { // the edges of the photo don't leave the screen
      const W = stage.clientWidth, H = stage.clientHeight, k = Math.min(W / (img.naturalWidth || 1), H / (img.naturalHeight || 1)), mx = Math.max(0, (img.naturalWidth * k * s - W) / 2), my = Math.max(0, (img.naturalHeight * k * s - H) / 2);
      x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    };
    const start = () => { from = F.size ? { m: mid(), x, y, s, d: F.size > 1 ? gap() : 0 } : null; };
    stage.addEventListener('pointerdown', (e) => { if (F.size > 1) return; try { stage.setPointerCapture(e.pointerId); } catch (x2) {} F.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (F.size === 1) moved = false; else moved = true; start(); });
    stage.addEventListener('pointermove', (e) => {
      if (!F.has(e.pointerId) || !from) return; F.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = mid(), dx = m.x - from.m.x, dy = m.y - from.m.y;
      if (F.size > 1) { s = Math.max(0.7, Math.min(6, (from.s * gap()) / from.d)); const k = s / from.s; x = m.x - (from.m.x - from.x) * k; y = m.y - (from.m.y - from.y) * k; return paint(); }
      if (!moved && Math.hypot(dx, dy) < 6) return; moved = true;
      if (s > 1.01) { x = from.x + dx; y = from.y + dy; keep(); } else { x = dx * 0.4; y = dy; el.style.setProperty('--dim', String(Math.max(0.25, 1 - Math.abs(dy) / 420))); }
      paint();
    });
    const up = (e) => {
      if (!F.delete(e.pointerId)) return;
      if (F.size) return start(); // one finger is still down after a pinch: go on from here
      if (s <= 1.01) { if (moved && Math.abs(y) > 110 && e.type === 'pointerup' && from && !from.d) return close(); s = 1; x = y = 0; } else keep();
      el.style.removeProperty('--dim'); paint(true); el.classList.toggle('zoomed', s > 1.01);
      if (moved || e.type !== 'pointerup') return;
      const now = Date.now(), r = stage.getBoundingClientRect(), px = e.clientX - r.left - r.width / 2, py = e.clientY - r.top - r.height / 2;
      if (now - tapAt < 300) { clearTimeout(tapT); tapAt = 0; if (s > 1.01) { s = 1; x = y = 0; } else { s = 2.6; x = -px * 1.6; y = -py * 1.6; keep(); } paint(true); el.classList.toggle('zoomed', s > 1.01); }
      else { tapAt = now; tapT = setTimeout(() => el.classList.toggle('bare'), 300); } // one tap hides the buttons
    };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  },
});
