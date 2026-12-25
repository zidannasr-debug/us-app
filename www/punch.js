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
    this.loadVoices();
    const AVATARS = { m: 'models/naser.glb?v=2' };
    const av = AVATARS[(U.partner || {}).gender];
    if (av && this.startAvatar) this.startAvatar($('#pc'), av);
    else this.start($('#pc'));
  },

  start(canvas) {
    const W = () => canvas.clientWidth, H = () => canvas.clientHeight;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    cam.position.set(0, 2.6, 13.5);
    cam.lookAt(0, 2.0, 0);
    const resize = () => { r.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix(); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(1.6, 9, 4.5); sun.castShadow = true; sun.shadow.radius = 5; sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.18 }));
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
    // ---- realistic head: estimate the face's 3D shape from the photo (468-point face mesh) ----
    let meshFace = null; // { eyes: [[u,v],[u,v]], cheek: [u,v] } in texture pixels
    const buildMeshHead = async (im, pre) => {
      const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
      const c = cv.getContext('2d'); c.drawImage(im, 0, 0, S, S);
      let pts, tri;
      if (pre) { const k = S / pre.w; pts = pre.mesh.map((p) => [p[0] * k, p[1] * k, p[2] * k]); tri = pre.tri; }
      else {
      const { default: Human } = await import('./human/human.esm.js');
      const human = Punch._human || (Punch._human = new Human({ backend: 'webgl', modelBasePath: './human/models/', debug: false,
        face: { enabled: true, detector: { rotation: false, maxDetected: 1 }, mesh: { enabled: true }, iris: { enabled: false }, attention: { enabled: false }, description: { enabled: false }, emotion: { enabled: false }, antispoof: { enabled: false }, liveness: { enabled: false } },
        body: { enabled: false }, hand: { enabled: false }, object: { enabled: false }, gesture: { enabled: false }, segmentation: { enabled: false } }));
      await human.load();
      const res = await human.detect(cv);
      const fm = res.face && res.face[0];
      if (!fm || !fm.mesh || fm.mesh.length < 468) return false;
      pts = fm.mesh.slice(0, 468); tri = human.faceTriangulation;
      }
      // colours from the photo
      const avg = (x, y, w, h) => { const d = c.getImageData(Math.max(0, x), Math.max(0, y), Math.max(1, w), Math.max(1, h)).data; let r = 0, g = 0, b = 0; const n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } return new THREE.Color(r / n / 255, g / n / 255, b / n / 255); };
      const P = (i) => pts[i];
      const cheekL = P(50), cheekR = P(280), top = P(10);
      const skinC = avg(cheekL[0] - 8, cheekL[1] - 8, 16, 16).lerp(avg(cheekR[0] - 8, cheekR[1] - 8, 16, 16), 0.5).multiplyScalar(0.88);
      const hairC = avg(top[0] - 20, Math.max(0, top[1] - 60), 40, 30).multiplyScalar(0.7);
      tones = { skin: '#' + skinC.getHexString(), hair: '#' + hairC.getHexString() };
      // face surface
      let minX = 1e9, maxX = -1e9, cx = 0, cy = 0;
      pts.forEach((p) => { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); cx += p[0]; cy += p[1]; });
      cx /= pts.length; cy /= pts.length;
      const sc = 1.3 / (maxX - minX);
      const pos = new Float32Array(468 * 3), uv = new Float32Array(468 * 2);
      let edgeZ = 0;
      pts.forEach((p, i) => {
        pos[i * 3] = (p[0] - cx) * sc; pos[i * 3 + 1] = -(p[1] - cy) * sc; pos[i * 3 + 2] = -p[2] * sc;
        uv[i * 2] = p[0] / S; uv[i * 2 + 1] = 1 - p[1] / S;
        edgeZ = Math.min(edgeZ, pos[i * 3 + 2]);
      });
      // a skirt around the face outline that bends back into the skull, so the face isn't a mask floating in front
      const hairTop0 = pos[10 * 3 + 1];
      const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
      const P2 = new Float32Array((468 + OVAL.length) * 3); P2.set(pos);
      const U2 = new Float32Array((468 + OVAL.length) * 2); U2.set(uv);
      OVAL.forEach((o, k) => { const n = 468 + k; P2[n * 3] = pos[o * 3] * 1.12; P2[n * 3 + 1] = pos[o * 3 + 1] * 1.05 + 0.02; P2[n * 3 + 2] = pos[o * 3 + 2] - 0.26; const sk = pos[o * 3 + 1] > hairTop0 - 0.15 ? 10 : (pos[o * 3] < 0 ? 50 : 280); U2[n * 2] = uv[sk * 2]; U2[n * 2 + 1] = uv[sk * 2 + 1] - (sk === 10 ? 0.012 : 0); });
      const idx2 = Array.from(tri), skirtIdx = [];
      OVAL.forEach((a, k) => { const b = OVAL[(k + 1) % OVAL.length], a2 = 468 + k, b2 = 468 + ((k + 1) % OVAL.length); skirtIdx.push(a, b, b2, a, b2, a2); });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P2, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(U2, 2));
      g.setIndex(idx2); g.computeVertexNormals();
      // the mesh's triangle order can face either way; check the nose normal and flip if needed
      const nz = g.attributes.normal.getZ(1);
      if (nz < 0) { const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); }
      const faceM = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: ftex, roughness: 0.72, side: THREE.DoubleSide }));
      faceM.castShadow = true;
      const H = new THREE.Group();
      H.add(faceM);
      const skirtG = new THREE.BufferGeometry(); skirtG.setAttribute('position', new THREE.BufferAttribute(P2, 3)); skirtG.setIndex(skirtIdx); skirtG.computeVertexNormals();
      const skirt = new THREE.Mesh(skirtG, new THREE.MeshStandardMaterial({ color: skinC, roughness: 0.8, side: THREE.DoubleSide })); H.add(skirt);
      // skull and hair: two egg shapes behind the face, coloured per vertex (hair above the hairline and at the back, skin elsewhere)
      const hairTop = pos[10 * 3 + 1], chinY = pos[152 * 3 + 1], halfW = 0.65;
      // hair texture: a patch of the real hair just above the forehead, mirrored so it tiles without seams
      const faceWpx = maxX - minX;
      const hx0 = Math.max(0, top[0] - faceWpx * 0.2), hy0 = Math.max(0, top[1] - faceWpx * 0.52), hw = faceWpx * 0.4, hh = Math.max(8, Math.min(faceWpx * 0.24, top[1] - faceWpx * 0.24 - hy0));
      const ht = document.createElement('canvas'); ht.width = ht.height = 256;
      const hc = ht.getContext('2d');
      [[0, 0, 1, 1], [128, 0, -1, 1], [0, 128, 1, -1], [128, 128, -1, -1]].forEach(([x, y, sx, sy]) => { hc.save(); hc.translate(x + (sx < 0 ? 128 : 0), y + (sy < 0 ? 128 : 0)); hc.scale(sx, sy); hc.drawImage(cv, hx0, hy0, hw, hh, 0, 0, 128, 128); hc.restore(); });
      const hairTex = new THREE.CanvasTexture(ht); hairTex.wrapS = hairTex.wrapT = THREE.RepeatWrapping; hairTex.repeat.set(5, 3);
      const hairMat = new THREE.MeshStandardMaterial({ map: hairTex, roughness: 0.95 });
      const shell = (rx, ry, rz, cx, cy, cz) => {
        const sg = new THREE.SphereGeometry(1, 56, 40), sp = sg.attributes.position, flag = new Uint8Array(sp.count);
        for (let k = 0; k < sp.count; k++) {
          const x = sp.getX(k) * rx + cx, y = sp.getY(k) * ry + cy, z = sp.getZ(k) * rz + cz;
          sp.setXYZ(k, x, y, z);
          flag[k] = y > hairTop - 0.22 - Math.max(0, -z - 0.15) * 0.9 || (z < cz - rz * 0.35 && y > chinY + 0.35) ? 1 : 0;
        }
        sg.computeVertexNormals();
        const grp = new THREE.Group();
        const skinMesh = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: skinC, roughness: 0.8 })); skinMesh.castShadow = true; grp.add(skinMesh);
        // hair layer: only the hair triangles, pushed out a little so the curls have volume
        const hg = sg.clone(), hp = hg.attributes.position, src = sg.index.array, keep = [];
        for (let k = 0; k < src.length; k += 3) if (flag[src[k]] && flag[src[k + 1]] && flag[src[k + 2]]) keep.push(src[k], src[k + 1], src[k + 2]);
        for (let k = 0; k < hp.count; k++) { const x = hp.getX(k) - cx, y = hp.getY(k) - cy, z = hp.getZ(k) - cz; const up = Math.max(0, y / ry); hp.setXYZ(k, cx + x * 1.05, cy + y * (1.04 + up * 0.06), cz + z * 1.05); }
        hg.setIndex(keep); hg.computeVertexNormals();
        const hairMesh = new THREE.Mesh(hg, hairMat); hairMesh.castShadow = true; grp.add(hairMesh);
        grp.userData.parts = [skinMesh, hairMesh];
        return grp;
      };
      const midY = (hairTop + chinY) / 2 + 0.08;
      const skZ = edgeZ - 0.27;
      const front = shell(halfW * 1.1, (hairTop - chinY) * 0.56, 0.42, 0, midY, skZ - 0.08);
      const back = shell(halfW * 1.16, (hairTop - chinY) * 0.6, 0.72, 0, midY + 0.04, skZ - 0.32);
      H.add(front, back);
      const skull = front, cap = back;
      // ears and neck
      [-1, 1].forEach((sgn) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), new THREE.MeshStandardMaterial({ color: skinC, roughness: 0.75 })); e.scale.set(0.5, 1.15, 0.9); e.position.set(sgn * halfW * 1.1, pos[234 * 3 + 1] * 0.6, skZ - 0.05); H.add(e); });
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.6, 24), new THREE.MeshStandardMaterial({ color: skinC.clone().multiplyScalar(0.92), roughness: 0.8 }));
      neck.position.set(0, chinY - 0.05, skZ - 0.15); H.add(neck);
      H.scale.setScalar(1.05); H.position.y = 0.15;
      headG.add(H);
      head.visible = hair.visible = face.visible = false;
      hittable.push(faceM, ...skull.userData.parts, ...cap.userData.parts);
      // remember where the eyes and cheek are on the photo, for the dizzy eyes and bandages
      const mid = (a, b) => [(P(a)[0] + P(b)[0]) / 2, (P(a)[1] + P(b)[1]) / 2];
      meshFace = { eyes: [mid(33, 133), mid(362, 263)], cheeks: [P(50), P(280), P(101), P(330)], r: (maxX - minX) * 0.09 };
      photoCanvas = cv;
      return true;
    };
    let photoCanvas = null;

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
      if (photoCanvas) {
        c.drawImage(photoCanvas, 0, 0, S, S);
        if (blush > 0.02) { c.fillStyle = `rgba(255,40,60,${0.4 * blush})`; c.fillRect(0, 0, S, S); }
      } else if (soft) {
        // skin and hair colours taken from the photo, then the photo with soft edges on top
        c.fillStyle = tones.skin; c.fillRect(0, 0, S, S);
        const hg = c.createLinearGradient(0, 0, 0, S * 0.42); hg.addColorStop(0, tones.hair); hg.addColorStop(1, tones.hair + '00'); c.fillStyle = hg; c.fillRect(0, 0, S, S * 0.42);
        c.drawImage(soft, 0, 0, S, S);
      } else {
        c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, 7); c.clip(); c.fillStyle = '#f1c27d'; c.fillRect(0, 0, S, S); c.fillStyle = '#3b2a20'; c.font = 'bold 230px -apple-system, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((p.name || '?')[0], S / 2, S / 2 + 10); }
      if (blush > 0.02) { c.fillStyle = `rgba(255,40,60,${0.45 * blush})`; c.fillRect(0, 0, S, S); }
      c.restore();
      if (meshFace) bandages.forEach((b, i) => { const p = meshFace.cheeks[i % 4]; b.x = p[0]; b.y = p[1]; b.s = meshFace.r / 60; });
      bandages.forEach((b) => { c.save(); c.translate(b.x, b.y); c.rotate(b.r); if (b.s) c.scale(b.s, b.s); c.fillStyle = '#f6d3a8'; c.strokeStyle = '#d9a873'; c.lineWidth = 4; c.beginPath(); c.moveTo(-50, -22); c.arcTo(70, -22, 70, 22, 20); c.arcTo(70, 22, -70, 22, 20); c.arcTo(-70, 22, -70, -22, 20); c.arcTo(-70, -22, 70, -22, 20); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#e8b989'; c.fillRect(-22, -22, 44, 44); c.restore(); });
      if (dizzy > 0.05) { c.save(); c.globalAlpha = Math.min(1, dizzy); c.strokeStyle = '#fff'; c.lineWidth = 10; (meshFace ? meshFace.eyes : soft ? [[150, 250], [350, 250]] : [[175, 210], [337, 210]]).forEach(([x, y]) => { c.beginPath(); for (let a = 0; a < 12; a += 0.3) c.lineTo(x + Math.cos(a + perf / 200) * a * (meshFace ? meshFace.r / 14 : 4), y + Math.sin(a + perf / 200) * a * (meshFace ? meshFace.r / 14 : 4)); c.stroke(); }); c.restore(); }
      ftex.needsUpdate = true;
    };
    let perf = 0;
    drawFace();
    // fixed, ready-made models (baked in the app) come first; otherwise build one from the profile photo
    const FIXED = { m: 'naser' };
    const fixed = FIXED[p.gender];
    if (fixed) {
      fetch(`models/${fixed}.json`).then((r) => r.json()).then((pre) => {
        const im = new Image();
        im.onload = async () => { try { await buildMeshHead(im, pre); } catch (e) { console.warn('fixed head', e); } drawFace(); };
        im.src = `models/${fixed}.jpg`;
      }).catch(() => {});
    } else if (p.avatar) U.mediaUrl(p.avatar).then((url) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = async () => {
        let ok = false;
        try { ok = await buildMeshHead(im); } catch (e) { console.warn('face mesh', e); }
        if (!ok) { try { prepPhoto(im); } catch (e) {} }
        drawFace();
      }; im.src = url; }).catch(() => {});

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
      this.throwGlove(e.clientX, e.clientY);
      const hit = ray.intersectObjects(hittable, false)[0];
      if (!hit) return;
      const now = performance.now();
      combo = now - lastHit < 700 ? combo + 1 : 1; lastHit = now;
      const onHead = hit.object !== base && hit.object !== body && !arms.some((x) => x.g.children[0] === hit.object); // the drawn head or the one made from the photo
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
    U.onLeave(() => { cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener('pointerdown', onDown); this.dropTex(); r.dispose(); r.forceContextLoss(); });
    this.gloves();
    Punch._dbg = { cam, scene, r, headG, fig };
    this.ui();
  },

  // a flying word or emoji as a picture, drawn once and used again (a new one for every hit would fill the phone's memory)
  textTex(txt, size, bold) {
    const all = (this._tex = this._tex || {}), k = `${txt}|${size}|${bold ? 1 : 0}`; if (all[k]) return all[k];
    const c = document.createElement('canvas'); c.width = size; c.height = bold ? size / 2 : size;
    const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
    if (bold) {
      if (/[\u0600-\u06FF]/.test(txt)) x.direction = 'rtl';
      let fs = size * 0.3; x.font = `900 ${fs}px -apple-system, "SF Arabic", sans-serif`;
      const w = x.measureText(txt).width; if (w > size * 0.9) { fs *= (size * 0.9) / w; x.font = `900 ${fs}px -apple-system, "SF Arabic", sans-serif`; }
      x.lineWidth = fs * 0.13; x.strokeStyle = '#1c1c1e'; x.strokeText(txt, size / 2, size / 4);
      x.fillStyle = '#ffd60a'; x.fillText(txt, size / 2, size / 4);
    } else { x.font = `${size * 0.75}px sans-serif`; x.fillText(txt, size / 2, size / 2 + size * 0.05); }
    return (all[k] = new THREE.CanvasTexture(c));
  },
  dropTex() { Object.values(this._tex || {}).forEach((x) => x.dispose()); this._tex = null; }, // on leaving the page

  // the partner's own recorded 'ouch' sounds, decoded once per visit
  async loadVoices() {
    this.voices = [];
    if (!U.partner || typeof ouchList !== 'function') return;
    try {
      const ac = U.ac();
      for (const p of await ouchList(U.partner.id)) {
        const url = await U.mediaUrl(p); if (!url) continue;
        const buf = await (await fetch(url)).arrayBuffer();
        this.voices.push(await new Promise((ok, no) => ac.decodeAudioData(buf, ok, no)));
      }
    } catch (e) { console.warn('voices', e); }
  },
  playVoice() {
    const ac = U._ac, v = this.voices; if (!ac || !v || !v.length) return false;
    if (this._voiceUntil && ac.currentTime < this._voiceUntil) return true; // don't talk over himself
    const s = ac.createBufferSource(); s.buffer = v[Math.floor(Math.random() * v.length)];
    s.playbackRate.value = 0.95 + Math.random() * 0.12;
    const g = ac.createGain(); g.gain.value = 1; s.connect(g); g.connect(ac.destination); s.start();
    this._voiceUntil = ac.currentTime + s.buffer.duration * 0.8;
    return true;
  },

  // cartoon sounds made on the fly (no files)
  sound(onHead, combo) {
    try {
      const ac = U.ac();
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
      if (this.voices && this.voices.length) { if (Math.random() < (onHead ? 0.75 : 0.5)) this.playVoice(); }
      else if ('speechSynthesis' in window && Math.random() < (onHead ? 0.4 : 0.15)) {
        const female = U.partner && U.partner.gender === 'f';
        const said = LANG === 'ar' ? ['آه', 'آي', 'آخ', 'يا لهوي'][Math.floor(Math.random() * 4)] : ['ouch', 'ow', 'oof', 'hey'][Math.floor(Math.random() * 4)];
        U.speak(said, { rate: 1.3, pitch: female ? 1.8 : 1.2, volume: 0.9 });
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
      $('#fSend', s).onclick = async () => { close(); U.go('chat'); Chat.sendUpset(); };
      $('#fQuiet', s).onclick = () => { close(); U.go('home'); };
    });
  },
});

U.screens.punch = (v) => Punch.open(v);
