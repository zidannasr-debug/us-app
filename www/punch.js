// "Upset with you": a 3D figure of the partner to hit when upset, with hit effects and sounds,
// then a button that tells the partner and asks them to make up.
const Punch = (window.Punch = {
  open(v) {
    v.className = 'screen noscroll';
    v.innerHTML = `
      <div class="punch-wrap">
        <canvas id="pc"></canvas>
        <div class="punch-top">
          <button class="backbtn" style="margin:0" id="pBack">${I('back', 26)}${t('more')}</button>
          <div class="punch-meter"><span>${t('anger')}</span><div class="bar"><i id="pBar"></i></div></div>
        </div>
        <div class="punch-count" id="pCount"></div>
        <div class="punch-hint" id="pHint">${t('punchHint')}</div>
        <button class="btn punch-done hidden" id="pDone">${t('calmNow')}</button>
      </div>`;
    $('#pBack').onclick = () => U.go('more');
    $('#pDone').onclick = () => this.finish();
    this.hits = 0;
    this.anger = 1;
    this.start($('#pc'));
  },

  start(canvas) {
    const W = () => canvas.clientWidth, H = () => canvas.clientHeight;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.shadowMap.enabled = true;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    cam.position.set(0, 2.6, 13.5);
    cam.lookAt(0, 2.0, 0);
    const resize = () => { r.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix(); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(3, 8, 6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.25 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

    // ---- the figure, standing on a weighted base so it rocks back after each hit ----
    const p = U.partner || {};
    const female = p.gender === 'f';
    const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
    const fig = new THREE.Group(); scene.add(fig);
    const base = new THREE.Mesh(new THREE.SphereGeometry(1.05, 40, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0xff375f));
    base.rotation.x = Math.PI; base.position.y = 1.05; base.castShadow = true; fig.add(base);
    const bodyCol = female ? 0xbf5af2 : 0x0a84ff;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.72, 1.1, 12, 32), mat(bodyCol)); body.position.y = 1.85; body.castShadow = true; fig.add(body);
    const headG = new THREE.Group(); headG.position.y = 3.45; fig.add(headG);
    const skin = 0xf1c27d;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.9, 48, 32), mat(skin)); head.castShadow = true; headG.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.93, 48, 32, 0, Math.PI * 2, 0, female ? Math.PI * 0.62 : Math.PI * 0.42), mat(0x3b2a20, { roughness: 0.8 }));
    hair.rotation.x = -0.55; headG.add(hair);
    // the face: the partner's photo (or initial) on a disc, with cartoon marks drawn over it
    const fc = document.createElement('canvas'); fc.width = fc.height = 512;
    const ftex = new THREE.CanvasTexture(fc);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.66, 48), new THREE.MeshStandardMaterial({ map: ftex, roughness: 0.7 }));
    face.position.set(0, -0.08, 0.955); headG.add(face);
    // photo head: an egg-shaped head with the photo wrapped on the front and a nose, brow and chin pushed out
    const makePhotoHead = () => {
      const g = new THREE.SphereGeometry(0.9, 72, 56), pos = g.attributes.position, uv = g.attributes.uv;
      const bump = (x, y, cx, cy, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r));
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i); let z = pos.getZ(i);
        if (z > 0) {
          const k = z / 0.9;
          z += k * (0.17 * bump(x, y, 0, -0.12, 0.1) + 0.06 * bump(x, y, 0, 0.18, 0.28) + 0.05 * bump(x, y, 0, -0.62, 0.18) - 0.05 * bump(Math.abs(x), y, 0.3, 0.12, 0.12));
          pos.setZ(i, z);
        }
        // the photo faces forward; the back of the head takes the hair colour at the texture's top edge
        if (z > -0.15) uv.setXY(i, 0.5 + x / 0.9 * 0.5, 0.5 + y / 0.9 * 0.5);
        else uv.setXY(i, 0.5, 0.995);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: ftex, roughness: 0.75 }));
      m.scale.set(0.95, 1.28, 0.95); m.position.y = 0.3; m.castShadow = true;
      headG.add(m);
      head.visible = hair.visible = face.visible = false;
      hittable.push(m);
    };
    const arms = [-1, 1].map((s) => {
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.8, 8, 16), mat(bodyCol)); a.castShadow = true;
      const g = new THREE.Group(); g.position.set(0.85 * s, 2.45, 0); a.position.y = -0.5; g.add(a);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), mat(skin)); hand.position.y = -1.0; g.add(hand);
      g.rotation.z = 0.35 * s; fig.add(g); return { g, s };
    });
    const hittable = [base, body, head, face, ...arms.map((x) => x.g.children[0])];

    // face drawing
    let soft = null, tones = {}, bandages = [], blush = 0, dizzy = 0;
    const prepPhoto = (im) => {
      const S = 512; const cv = document.createElement('canvas'); cv.width = cv.height = S;
      const c = cv.getContext('2d');
      c.drawImage(im, 0, 0, S, S);
      const px = (x, y, w, h) => { const d = c.getImageData(x, y, w, h).data; let r = 0, g = 0, b = 0; const n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } const hx = (v) => Math.round(v / n).toString(16).padStart(2, '0'); return '#' + hx(r) + hx(g) + hx(b); };
      tones = { skin: px(S * 0.4, S * 0.5, S * 0.2, S * 0.12), hair: px(S * 0.35, S * 0.03, S * 0.3, S * 0.08) };
      const m = c.createRadialGradient(S / 2, S * 0.5, S * 0.33, S / 2, S * 0.5, S * 0.5);
      m.addColorStop(0, '#000'); m.addColorStop(1, '#0000');
      c.globalCompositeOperation = 'destination-in'; c.fillStyle = m; c.fillRect(0, 0, S, S);
      soft = cv; makePhotoHead();
    };
    const drawFace = () => {
      const c = fc.getContext('2d'); const S = 512;
      c.clearRect(0, 0, S, S);
      c.save();
      if (soft) {
        // skin and hair colours taken from the photo, then the photo with soft edges on top
        c.fillStyle = tones.skin; c.fillRect(0, 0, S, S);
        const hg = c.createLinearGradient(0, 0, 0, S * 0.42); hg.addColorStop(0, tones.hair); hg.addColorStop(1, tones.hair + '00'); c.fillStyle = hg; c.fillRect(0, 0, S, S * 0.42);
        c.drawImage(soft, 0, 0, S, S);
      } else {
        c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, 7); c.clip(); c.fillStyle = '#f1c27d'; c.fillRect(0, 0, S, S); c.fillStyle = '#3b2a20'; c.font = 'bold 230px -apple-system, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((p.name || '?')[0], S / 2, S / 2 + 10); }
      if (blush > 0.02) { c.fillStyle = `rgba(255,40,60,${0.45 * blush})`; c.fillRect(0, 0, S, S); }
      c.restore();
      bandages.forEach((b) => { c.save(); c.translate(b.x, b.y); c.rotate(b.r); c.fillStyle = '#f6d3a8'; c.strokeStyle = '#d9a873'; c.lineWidth = 4; c.beginPath(); c.moveTo(-50, -22); c.arcTo(70, -22, 70, 22, 20); c.arcTo(70, 22, -70, 22, 20); c.arcTo(-70, 22, -70, -22, 20); c.arcTo(-70, -22, 70, -22, 20); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#e8b989'; c.fillRect(-22, -22, 44, 44); c.restore(); });
      if (dizzy > 0.05) { c.save(); c.globalAlpha = Math.min(1, dizzy); c.strokeStyle = '#fff'; c.lineWidth = 10; (soft ? [[150, 250], [350, 250]] : [[175, 210], [337, 210]]).forEach(([x, y]) => { c.beginPath(); for (let a = 0; a < 12; a += 0.3) c.lineTo(x + Math.cos(a + perf / 200) * a * 4, y + Math.sin(a + perf / 200) * a * 4); c.stroke(); }); c.restore(); }
      ftex.needsUpdate = true;
    };
    let perf = 0;
    drawFace();
    if (p.avatar) U.mediaUrl(p.avatar).then((url) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try { prepPhoto(im); } catch (e) {} drawFace(); }; im.src = url; }).catch(() => {});

    // ---- motion: the figure is a spring that tips over and springs back ----
    const tilt = { x: 0, z: 0, vx: 0, vz: 0 }, squash = { v: 0, s: 1 }, headJolt = { x: 0, vx: 0 };
    // stars circling the head after a combo
    const stars = new THREE.Group(); headG.add(stars); stars.position.y = 0.95;
    const starTex = this.textTex('⭐', 128);
    for (let i = 0; i < 5; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true })); sp.scale.set(0.42, 0.42, 1); stars.add(sp); }
    stars.visible = false;
    // flying words and bursts
    const words = LANG === 'ar' ? ['آخ!', 'بوم!', 'طاخ!', 'آي!', 'بف!'] : ['POW!', 'BAM!', 'OUCH!', 'WHAM!', 'BOOF!'];
    const fx = [];
    const spawn = (pt, strong) => {
      const n = strong ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const txt = i === 0 ? words[Math.floor(Math.random() * words.length)] : ['💥', '💫', '⭐', '💢'][Math.floor(Math.random() * 4)];
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textTex(txt, 256, i === 0), transparent: true, depthTest: false }));
        sp.position.copy(pt); sp.position.z += 0.6;
        const s = i === 0 ? 1.3 : 0.6; sp.scale.set(s, s * (i === 0 ? 0.5 : 1), 1);
        sp.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 2, 1), life: 0, s };
        scene.add(sp); fx.push(sp);
      }
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.18, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }));
      ring.position.copy(pt); ring.position.z += 0.5; ring.userData = { ring: true, life: 0 }; scene.add(ring); fx.push(ring);
    };

    // ---- hitting ----
    const ray = new THREE.Raycaster(), m = new THREE.Vector2();
    let lastHit = 0, combo = 0;
    const onDown = (e) => {
      const rect = canvas.getBoundingClientRect();
      m.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(m, cam);
      const hit = ray.intersectObjects(hittable, false)[0];
      if (!hit) return;
      const now = performance.now();
      combo = now - lastHit < 700 ? combo + 1 : 1; lastHit = now;
      const onHead = hit.object === head || hit.object === face;
      const local = fig.worldToLocal(hit.point.clone());
      const power = (onHead ? 1.5 : 1) * (1 + Math.min(combo, 6) * 0.12);
      tilt.vx -= 2.8 * power * (0.6 + local.y / 4);
      tilt.vz -= local.x * 2.2 * power;
      squash.v -= onHead ? 0.25 : 0.12;
      if (onHead) headJolt.vx += (Math.random() - 0.5) * 9;
      blush = Math.min(1, blush + 0.35);
      dizzy = combo >= 4 ? 1.2 : dizzy;
      if (onHead && (this.hits + 1) % 8 === 0 && bandages.length < 4) bandages.push({ x: 140 + Math.random() * 230, y: 120 + Math.random() * 260, r: (Math.random() - 0.5) * 1.4 });
      stars.visible = combo >= 5 || stars.visible;
      spawn(hit.point, onHead || combo >= 3);
      this.hits++; this.anger = Math.max(0, this.anger - 0.045);
      this.sound(onHead, combo);
      U.haptic(onHead ? 'heavy' : 'light');
      this.ui();
      drawFace();
    };
    canvas.addEventListener('pointerdown', onDown);

    // ---- loop ----
    let raf, last = performance.now();
    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.033, (ts - last) / 1000); last = ts; perf = ts;
      const K = 38, D = 4.2;
      tilt.vx += (-K * tilt.x - D * tilt.vx) * dt; tilt.vz += (-K * tilt.z - D * tilt.vz) * dt;
      tilt.x += tilt.vx * dt; tilt.z += tilt.vz * dt;
      tilt.x = Math.max(-1.1, Math.min(0.6, tilt.x)); tilt.z = Math.max(-0.9, Math.min(0.9, tilt.z));
      fig.rotation.set(tilt.x, 0, tilt.z);
      squash.v += (-60 * (squash.s - 1) - 7 * squash.v) * dt; squash.s += squash.v * dt;
      headG.scale.set(1 + (1 - squash.s) * 0.8, squash.s, 1 + (1 - squash.s) * 0.8);
      headJolt.vx += (-50 * headJolt.x - 5 * headJolt.vx) * dt; headJolt.x += headJolt.vx * dt;
      headG.rotation.z = headJolt.x * 0.25; headG.rotation.y = Math.sin(ts / 900) * 0.08 + headJolt.x * 0.15;
      arms.forEach(({ g, s }) => { g.rotation.z = s * (0.35 + Math.abs(tilt.vx + tilt.vz) * 0.08) + Math.sin(ts / 120) * Math.min(0.5, Math.abs(tilt.vx) * 0.05); g.rotation.x = -tilt.vx * 0.05; });
      if (blush > 0) { blush = Math.max(0, blush - dt * 0.8); }
      if (dizzy > 0) { dizzy = Math.max(0, dizzy - dt * 0.35); drawFace(); } else if (blush > 0) drawFace();
      if (stars.visible) { stars.children.forEach((sp, i) => { const a = ts / 400 + (i / 5) * Math.PI * 2; sp.position.set(Math.cos(a) * 0.95, Math.sin(a * 2) * 0.08, Math.sin(a) * 0.95); }); if (ts - lastHit > 3500) stars.visible = false; }
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i], u = f.userData; u.life += dt;
        if (u.ring) { const s = 1 + u.life * 14; f.scale.set(s, s, 1); f.material.opacity = Math.max(0, 0.9 - u.life * 3); }
        else { u.v.y -= 6 * dt; f.position.addScaledVector(u.v, dt); const s = u.s * (1 + u.life * 0.8); f.scale.set(s, f.scale.y / f.scale.x * s, 1); f.material.opacity = Math.max(0, 1 - u.life * 1.4); }
        if (u.life > 0.75) { scene.remove(f); f.material.dispose(); if (f.geometry) f.geometry.dispose(); fx.splice(i, 1); }
      }
      r.render(scene, cam);
    };
    raf = requestAnimationFrame(loop);
    U.onLeave(() => { cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener('pointerdown', onDown); r.dispose(); });
    this.ui();
  },

  textTex(txt, size, bold) {
    const c = document.createElement('canvas'); c.width = size; c.height = bold ? size / 2 : size;
    const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
    if (bold) {
      x.font = `900 ${size * 0.3}px -apple-system, "SF Arabic", sans-serif`;
      x.lineWidth = size * 0.04; x.strokeStyle = '#1c1c1e'; x.strokeText(txt, size / 2, size / 4);
      x.fillStyle = '#ffd60a'; x.fillText(txt, size / 2, size / 4);
    } else { x.font = `${size * 0.75}px sans-serif`; x.fillText(txt, size / 2, size / 2 + size * 0.05); }
    const tex = new THREE.CanvasTexture(c); return tex;
  },

  // cartoon sounds made on the fly (no files)
  sound(onHead, combo) {
    try {
      const ac = U._ac || (U._ac = new (window.AudioContext || window.webkitAudioContext)());
      const t0 = ac.currentTime;
      // thump
      const len = 0.18, buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      const n = ac.createBufferSource(); n.buffer = buf;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = onHead ? 1400 : 900;
      const g = ac.createGain(); g.gain.value = 0.9; n.connect(lp); lp.connect(g); g.connect(ac.destination); n.start(t0);
      const o = ac.createOscillator(), og = ac.createGain();
      o.frequency.setValueAtTime(onHead ? 190 : 140, t0); o.frequency.exponentialRampToValueAtTime(45, t0 + 0.16);
      og.gain.setValueAtTime(0.7, t0); og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      o.connect(og); og.connect(ac.destination); o.start(t0); o.stop(t0 + 0.22);
      // cartoon squeak / boing
      if (onHead || combo >= 3) {
        const s = ac.createOscillator(), sg = ac.createGain(); s.type = 'triangle';
        const f0 = 500 + Math.random() * 300;
        s.frequency.setValueAtTime(f0, t0 + 0.04); s.frequency.exponentialRampToValueAtTime(f0 * (combo >= 4 ? 0.4 : 2.2), t0 + 0.3);
        sg.gain.setValueAtTime(0.0001, t0); sg.gain.exponentialRampToValueAtTime(0.25, t0 + 0.06); sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
        s.connect(sg); sg.connect(ac.destination); s.start(t0); s.stop(t0 + 0.36);
      }
      // a short "ouch" now and then
      if ('speechSynthesis' in window && Math.random() < (onHead ? 0.4 : 0.15)) {
        const female = U.partner && U.partner.gender === 'f';
        const said = LANG === 'ar' ? ['آه', 'آي', 'آخ', 'يا لهوي'][Math.floor(Math.random() * 4)] : ['ouch', 'ow', 'oof', 'hey'][Math.floor(Math.random() * 4)];
        const u = new SpeechSynthesisUtterance(said); u.lang = LANG === 'ar' ? 'ar-EG' : 'en-US'; u.rate = 1.3; u.pitch = female ? 1.8 : 1.2; u.volume = 0.9;
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      }
    } catch (e) {}
  },

  ui() {
    const bar = $('#pBar'); if (bar) bar.style.width = Math.round(this.anger * 100) + '%';
    const c = $('#pCount'); if (c) c.textContent = this.hits ? `${this.hits}` : '';
    const hint = $('#pHint'); if (hint && this.hits) hint.classList.add('hidden');
    const done = $('#pDone'); if (done && this.hits >= 10) done.classList.remove('hidden');
  },

  finish() {
    U.sheet(`<h3>${t('calmNow')}</h3><div class="col">
      <button class="btn" id="fSend">${t('sendUpset')}</button>
      <button class="btn ghost" id="fQuiet">${t('justCalm')}</button></div>`, (s, close) => {
      $('#fSend', s).onclick = async () => { close(); await Chat.sendUpset(); U.go('chat'); };
      $('#fQuiet', s).onclick = () => { close(); U.go('home'); };
    });
  },
});

U.screens.punch = (v) => Punch.open(v);
