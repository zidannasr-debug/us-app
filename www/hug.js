// Make-up hug: the partner's 3D avatar opens its arms, walks up to the screen and hugs you, with hearts.
const Hug = (window.Hug = {
  AVATARS: { m: 'models/naser.glb?v=2' },
  canShow() { return !!(U.partner && this.AVATARS[U.partner.gender] && window.THREE && THREE.GLTFLoader); },

  show(msg) {
    if (!this.canShow() || $('#hug')) return false;
    const el = document.createElement('div'); el.id = 'hug';
    el.innerHTML = `<canvas></canvas><button class="overlay-close" id="hx">${I('x', 18)}</button>
      <div class="hug-cap"><div class="hug-name">${h(U.partnerName())}</div><div>${t('hugFrom')}</div></div>
      <div class="hug-btns hidden" id="hbt"><button class="btn hug-no" id="hno">${tMe('hugRefuse')}</button><button class="btn hug-ok" id="hok">${t('hugBack')}</button></div>`;
    document.body.appendChild(el);
    const canvas = el.querySelector('canvas');
    let raf, done = false;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const close = () => { if (done) return; done = true; cancelAnimationFrame(raf); r.dispose(); r.forceContextLoss(); el.classList.add('out'); setTimeout(() => el.remove(), 400); };
    $('#hx', el).onclick = close;
    // accept: a ❤️ on the make-up message; refuse: he looks sad and steps back, and the partner gets 'still upset' with a new make-up button
    $('#hok', el).onclick = () => {
      U.haptic('beat'); U.burst('❤️'); close();
      if (msg && msg.id) U.sb.from('messages').update({ reactions: { ...(msg.reactions || {}), [U.uid]: '❤️' } }).eq('id', msg.id).then(() => {});
    };
    $('#hno', el).onclick = () => {
      if (refusedAt) return; refusedAt = performance.now(); U.haptic('light');
      $('#hbt', el).classList.add('hidden'); el.classList.remove('warm'); el.classList.add('cold');
      $('.hug-cap', el).innerHTML = `<div class="hug-name">💔</div><div>${tMe('hugRefused')}</div>`;
      if (msg && msg.id) U.sb.from('messages').update({ reactions: { ...(msg.reactions || {}), [U.uid]: '💔' } }).eq('id', msg.id).then(() => {});
      U.sb.from('messages').insert({ kind: 'upset', body: tMe('stillUpset'), reply_to: msg && msg.id ? msg.id : null }).then(() => U.push('upset'));
      setTimeout(close, 2600);
    };
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.9;
    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture; pm.dispose();
    scene.add(new THREE.HemisphereLight(0xffeef4, 0x3a2f35, 0.35));
    const key = new THREE.DirectionalLight(0xfff1e0, 1.3); key.position.set(1.5, 3, 2.5); scene.add(key);
    const rim = new THREE.DirectionalLight(0xff7aa8, 1.0); rim.position.set(-2, 2, -2); scene.add(rim);
    const cam = new THREE.PerspectiveCamera(36, 1, 0.02, 50);
    const size = () => { const w = innerWidth, hh = innerHeight; r.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix(); };
    size();

    // hearts floating up
    const hearts = [], hTex = Punch.textTex('❤️', 128);
    const heart = () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, transparent: true, depthTest: false }));
      const k = 0.06 + Math.random() * 0.08; s.scale.set(k, k, 1);
      s.position.set((Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 0.6, cam.position.z - 1.2 - Math.random() * 1.5);
      s.userData = { v: 0.25 + Math.random() * 0.35, w: Math.random() * 6, life: 0 }; scene.add(s); hearts.push(s);
    };

    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const wp = (b) => { const v = new THREE.Vector3(); b.getWorldPosition(v); return v; };
    const aim = (bone, child, dir) => {
      bone.updateWorldMatrix(true, true);
      const cur = wp(child).sub(wp(bone)).normalize();
      const qw = new THREE.Quaternion().setFromUnitVectors(cur, dir.clone().normalize());
      const P = new THREE.Quaternion(); bone.parent.getWorldQuaternion(P);
      bone.quaternion.premultiply(P.clone().invert().multiply(qw).multiply(P)); bone.updateWorldMatrix(true, true);
    };
    const rotX = (bone, base, a) => { // rotate a bone about the world X axis on top of its base pose
      const P = new THREE.Quaternion(); bone.parent.updateWorldMatrix(true, false); bone.parent.getWorldQuaternion(P);
      const R = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a);
      bone.quaternion.copy(P.clone().invert().multiply(R).multiply(P).multiply(base));
    };

    let B = {}, headBase = null, avatar, morphs = [], posed = {}, poses = {}, legBase = {}, headY = 1.6;
    const setMorph = (n, v) => morphs.forEach((m) => { const i = m.morphTargetDictionary[n]; if (i !== undefined) m.morphTargetInfluences[i] = v; });
    const ik = (side, target) => {
      const n = side > 0 ? 'Left' : 'Right', up = B[n + 'Arm'], fo = B[n + 'ForeArm'], ha = B[n + 'Hand'];
      const S = wp(up), a = S.distanceTo(wp(fo)), b = wp(fo).distanceTo(wp(ha));
      const dv = target.clone().sub(S); const d = Math.min(dv.length(), a + b - 0.002); const dir = dv.normalize();
      const pole = V(side * 0.3, -0.35, -0.1);
      const pp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const cosA = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
      const elbow = S.clone().add(dir.clone().multiplyScalar(a * cosA)).add(pp.multiplyScalar(a * sinA));
      aim(up, fo, elbow.clone().sub(S)); aim(fo, ha, S.clone().add(dir.clone().multiplyScalar(d)).sub(elbow));
    };

    new THREE.GLTFLoader().load(this.AVATARS[U.partner.gender], (g) => {
      if (done) return;
      avatar = g.scene; scene.add(avatar);
      avatar.traverse((o) => {
        if (o.isBone) B[o.name] = o;
        if (o.isMesh) { o.frustumCulled = false; if (o.morphTargetDictionary) morphs.push(o); if (/Head|Body/.test(o.name) && o.material) { o.material = o.material.clone(); o.material.color.setRGB(0.86, 0.74, 0.64); } }
      });
      avatar.updateMatrixWorld(true);
      const dn = (x) => V(x, -1, 0.08);
      aim(B.LeftArm, B.LeftForeArm, dn(0.22)); aim(B.RightArm, B.RightForeArm, dn(-0.22));
      aim(B.LeftForeArm, B.LeftHand, V(0.12, -1, 0.25)); aim(B.RightForeArm, B.RightHand, V(-0.12, -1, 0.25));
      const arms = ['LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'];
      arms.forEach((n) => (posed[n] = B[n].quaternion.clone()));
      const reset = () => { arms.forEach((n) => B[n].quaternion.copy(posed[n])); avatar.updateMatrixWorld(true); };
      const snap = () => { const q = {}; arms.forEach((n) => (q[n] = B[n].quaternion.clone())); return q; };
      const C = wp(B.Spine2 || B.Spine1);
      reset(); ik(1, C.clone().add(V(0.5, 0.12, 0.3))); ik(-1, C.clone().add(V(-0.5, 0.12, 0.3))); poses.open = snap();
      reset(); ik(1, C.clone().add(V(0.12, 0.05, 0.5))); ik(-1, C.clone().add(V(-0.12, 0.05, 0.5))); poses.hug = snap();
      reset();
      ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'].forEach((n) => B[n] && (legBase[n] = B[n].quaternion.clone()));
      headBase = B.Head.quaternion.clone();
      headY = wp(B.Head).y + 0.06;
      cam.position.set(0, headY, 2.6); cam.lookAt(0, headY - 0.12, 0);
      avatar.position.z = -2.4;
      t0 = performance.now();
      raf = requestAnimationFrame(loop);
    }, undefined, () => close());

    let t0 = 0, last = 0, chimed = false, nextHeart = 0, refusedAt = 0;
    const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      const T = Hug._fixT != null ? Hug._fixT : (ts - t0) / 1000, dt = Math.min(0.033, (ts - (last || ts)) / 1000); last = ts;
      // 0-1.1s open arms, 1.1-3.3s walk in, 3.1-4s close the hug
      const open = ease(T / 1.1), walk = ease((T - 1.1) / 2.2), hug = ease((T - 3.1) / 0.9);
      const sad = refusedAt ? ease((ts - refusedAt) / 900) : 0;
      Object.keys(posed).forEach((n) => { const q = B[n].quaternion.copy(posed[n]); q.slerp(poses.open[n], open); q.slerp(poses.hug[n], hug); q.slerp(posed[n], sad); });
      const stepping = T > 1.1 && T < 3.3;
      const ph = Math.sin((T - 1.1) * 7.5) * 0.38 * (stepping ? Math.sin(Math.PI * walk) * 1.4 : 0);
      if (B.LeftUpLeg) { rotX(B.LeftUpLeg, legBase.LeftUpLeg, -ph); rotX(B.RightUpLeg, legBase.RightUpLeg, ph); rotX(B.LeftLeg, legBase.LeftLeg, Math.max(0, ph) * 1.2); rotX(B.RightLeg, legBase.RightLeg, Math.max(0, -ph) * 1.2); }
      avatar.position.z = -2.4 + walk * 3.85 - sad * 0.7;
      avatar.position.y = stepping ? -Math.abs(Math.sin((T - 1.1) * 7.5)) * 0.025 : 0;
      setMorph('mouthSmileLeft', 0.75 * open * (1 - sad)); setMorph('mouthSmileRight', 0.75 * open * (1 - sad)); setMorph('cheekSquintLeft', 0.4 * open * (1 - sad)); setMorph('cheekSquintRight', 0.4 * open * (1 - sad));
      ['mouthFrownLeft', 'mouthFrownRight'].forEach((k) => setMorph(k, 0.8 * sad)); setMorph('browInnerUp', 0.9 * sad); setMorph('mouthPucker', 0.3 * sad); ['eyeLookDownLeft', 'eyeLookDownRight'].forEach((k) => setMorph(k, 0.5 * sad));
      if (B.Head) { B.Head.quaternion.copy(headBase); if (sad) B.Head.rotateX(0.25 * sad); }
      const bl = (ts / 1000) % 3.4 < 0.12 ? 1 : 0; setMorph('eyeBlinkLeft', bl); setMorph('eyeBlinkRight', bl); setMorph('eyeSquintLeft', 0.35 * open); setMorph('eyeSquintRight', 0.35 * open);
      if (hug > 0.4 && !chimed) { chimed = true; U.haptic('beat'); U.beep(523, 220); setTimeout(() => U.beep(659, 220), 160); setTimeout(() => U.beep(784, 380), 320); el.classList.add('warm'); setTimeout(() => !refusedAt && $('#hbt', el) && $('#hbt', el).classList.remove('hidden'), 900); }
      if (T > 0.5 && !refusedAt && ts > nextHeart) { heart(); nextHeart = ts + (hug > 0 ? 90 : 320); }
      for (let i = hearts.length - 1; i >= 0; i--) { const s = hearts[i], u = s.userData; u.life += dt; s.position.y += u.v * dt; s.position.x += Math.sin(u.life * 2 + u.w) * 0.003; s.material.opacity = Math.max(0, 1 - u.life / 3.2); if (u.life > 3.2) { scene.remove(s); s.material.dispose(); hearts.splice(i, 1); } }
      r.render(scene, cam);
    };
    Hug._dbg = { scene, cam, r, get t() { return (performance.now() - t0) / 1000; } };
    return true;
  },
});
