// Realistic version of "upset with you": a rigged 3D avatar (GLB with face expressions)
// that reels back, grimaces and gets dizzy when hit.
Object.assign(Punch, {
  startAvatar(canvas, url) {
    const W = () => canvas.clientWidth, H = () => canvas.clientHeight;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.shadowMap.enabled = true;
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.88;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
    const frame = () => { const portrait = W() < H(); cam.position.set(0, portrait ? 1.3 : 1.4, portrait ? 4.6 : 3.2); cam.lookAt(0, portrait ? 1.22 : 1.32, 0); };
    const resize = () => { r.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix(); frame(); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);

    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture; pm.dispose();
    scene.add(new THREE.HemisphereLight(0xfff4ea, 0x3a2f35, 0.35));
    const key = new THREE.DirectionalLight(0xfff1e0, 1.5); key.position.set(2.6, 3, 1.6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; scene.add(key);
    const rim = new THREE.DirectionalLight(0xff9ab0, 0.6); rim.position.set(-2, 2, -2); scene.add(rim);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.ShadowMaterial({ opacity: 0.3 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

    const hint = $('#pHint'); if (hint) hint.textContent = t('loading');
    const state = { ready: false };
    let raf;
    U.onLeave(() => { cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener('pointerdown', onDown); r.dispose(); r.forceContextLoss(); });

    // ---- springs on bones, rotating in world axes on top of the rest pose ----
    const springs = [];
    const tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion(), tmpE = new THREE.Euler();
    const spring = (bone, k = 60, d = 7, limit = 0.7) => { const s = { bone, base: bone.quaternion.clone(), x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, k, d, limit, bx: 0, bz: 0 }; springs.push(s); return s; };
    const applySpring = (s) => {
      const parent = s.bone.parent; parent.updateWorldMatrix(true, false);
      parent.getWorldQuaternion(tmpQ);
      tmpE.set(s.x, s.y, s.z); tmpQ2.setFromEuler(tmpE);
      // local = P^-1 * R * P * base
      const P = tmpQ.clone(), Pi = tmpQ.clone().invert();
      s.bone.quaternion.copy(Pi.multiply(tmpQ2).multiply(P).multiply(s.base));
    };
    // point a bone (e.g. an arm out of T-pose) along a world direction
    const aim = (bone, child, dir) => {
      bone.updateWorldMatrix(true, true);
      const a = new THREE.Vector3(), b = new THREE.Vector3(); bone.getWorldPosition(a); child.getWorldPosition(b);
      const cur = b.sub(a).normalize(), want = dir.clone().normalize();
      const qw = new THREE.Quaternion().setFromUnitVectors(cur, want);
      const P = new THREE.Quaternion(); bone.parent.getWorldQuaternion(P);
      const local = P.clone().invert().multiply(qw).multiply(P);
      bone.quaternion.premultiply(local);
      bone.updateWorldMatrix(true, true);
    };

    // ---- expressions (ARKit blend shapes) ----
    const morphMeshes = [];
    const setMorph = (name, v) => morphMeshes.forEach((m) => { const i = m.morphTargetDictionary[name]; if (i !== undefined) m.morphTargetInfluences[i] = v; });
    const expr = {}; // name -> current weight, decays to 0
    const pose = (o) => Object.entries(o).forEach(([k, v]) => (expr[k] = Math.max(expr[k] || 0, v)));

    // ---- pain poses (hands to the face, holding the belly, knees giving way) ----
    const posed = {}; // bone name -> rest quaternion
    const poses = {}; // pose -> { q: {bone: quat}, drop }
    const react = {}; // pose -> { w, hold }
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const wp = (b) => { const v = new THREE.Vector3(); b.getWorldPosition(v); return v; };
    const ik = (side, target) => { // two-bone arm IK in the rest pose; side 1 = avatar's left (+x)
      const B = bones, n = side > 0 ? 'Left' : 'Right';
      const up = B[n + 'Arm'], fo = B[n + 'ForeArm'], ha = B[n + 'Hand'];
      const S = wp(up), E = wp(fo), H = wp(ha), a = S.distanceTo(E), b = E.distanceTo(H);
      const dv = target.clone().sub(S); const d = Math.min(dv.length(), a + b - 0.002); const dir = dv.normalize();
      const pole = V(side * 0.35, -0.3, -0.05);
      const pp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const cosA = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
      const elbow = S.clone().add(dir.clone().multiplyScalar(a * cosA)).add(pp.multiplyScalar(a * sinA));
      aim(up, fo, elbow.clone().sub(S));
      aim(fo, ha, S.clone().add(dir.clone().multiplyScalar(d)).sub(elbow));
    };
    const legBend = (amt) => ['Left', 'Right'].forEach((n) => {
      const ul = bones[n + 'UpLeg'], lg = bones[n + 'Leg'], ft = bones[n + 'Foot'], toe = bones[n + 'ToeBase'];
      if (!ul || !lg || !ft) return;
      const footDir = toe ? wp(toe).sub(wp(ft)) : null;
      aim(ul, lg, V(n === 'Left' ? 0.03 : -0.03, -1, amt)); aim(lg, ft, V(0, -1, -amt * 1.1));
      if (footDir) aim(ft, toe, footDir);
    });
    const buildPoses = () => {
      const names = ['LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].filter((n) => bones[n]);
      names.forEach((n) => (posed[n] = bones[n].quaternion.clone()));
      const reset = () => { names.forEach((n) => bones[n].quaternion.copy(posed[n])); avatar.updateMatrixWorld(true); };
      const snap = () => { const q = {}; names.forEach((n) => { if (!bones[n].quaternion.equals(posed[n])) q[n] = bones[n].quaternion.clone(); }); return q; };
      avatar.updateMatrixWorld(true);
      const H = wp(bones.Head), C = wp(bones.Spine1 || bones.Spine), legLen = wp(bones.LeftUpLeg).distanceTo(wp(bones.LeftFoot));
      const make = (name, fn, knee = 0) => { reset(); fn(); if (knee) legBend(knee); poses[name] = { q: snap(), drop: knee ? legLen * (1 - Math.cos(Math.atan(knee))) : 0 }; react[name] = { w: 0, hold: 0 }; };
      make('cheekL', () => { ik(1, H.clone().add(V(0.1, 0.0, 0.07))); ik(-1, C.clone().add(V(-0.13, -0.02, 0.2))); }, 0.12);
      make('cheekR', () => { ik(-1, H.clone().add(V(-0.1, 0.0, 0.07))); ik(1, C.clone().add(V(0.13, -0.02, 0.2))); }, 0.12);
      make('face', () => { ik(1, H.clone().add(V(0.1, 0.03, 0.14))); ik(-1, H.clone().add(V(-0.1, 0.03, 0.14))); }, 0.18);
      make('belly', () => { ik(1, C.clone().add(V(0.13, -0.24, 0.16))); ik(-1, C.clone().add(V(-0.12, -0.2, 0.17))); }, 0.42);
      make('dizzy', () => { ik(-1, H.clone().add(V(-0.07, 0.12, 0.02))); }, 0.22);
      reset();
      hipsRest = bones.Hips.position.clone();
    };
    let hipsRest = null, knock = 0, knockV = 0;
    const hurt = (name, hold) => { Object.keys(react).forEach((k) => { if (k !== name) react[k].hold = Math.min(react[k].hold, 0.05); }); react[name].hold = hold; };
    const tmpV = new THREE.Vector3();
    const applyPoses = (dt) => {
      let drop = 0, bend = 0;
      Object.entries(react).forEach(([k, r]) => {
        r.hold -= dt; const tgt = r.hold > 0 ? 1 : 0;
        r.w += (tgt - r.w) * Math.min(1, dt * (tgt ? 14 : 3.2));
        drop += poses[k].drop * r.w; if (k === 'belly') bend += r.w;
      });
      Object.keys(posed).forEach((n) => {
        const q = bones[n].quaternion.copy(posed[n]);
        Object.entries(react).forEach(([k, r]) => { const pq = poses[k].q[n]; if (pq && r.w > 0.001) q.slerp(pq, r.w); });
      });
      // knees give way: lower the hips (world units -> hips' parent space)
      const par = bones.Hips.parent; par.updateWorldMatrix(true, false);
      const sc = par.getWorldScale(tmpV).y || 1;
      knockV += (-40 * knock - 7 * knockV) * dt; knock += knockV * dt;
      bones.Hips.position.copy(hipsRest); bones.Hips.position.y -= drop / sc;
      avatar.position.z = knock;
      spineS.bx = -0.38 * bend; chestS.bx = -0.3 * bend; neckS.bx = 0.2 * bend; hipsS.bx = -0.12 * bend;
    };

    let bones = {}, spineS, chestS, neckS, headS, hipsS, avatar, headMats = [], proxies = [];
    new THREE.GLTFLoader().load(url, (g) => {
      avatar = g.scene; scene.add(avatar);
      avatar.traverse((o) => {
        if (o.isBone) bones[o.name] = o;
        if (o.isMesh) {
          o.castShadow = true; o.frustumCulled = false;
          if (o.morphTargetDictionary) morphMeshes.push(o);
          if (/Head|Body/.test(o.name) && o.material) { o.material = o.material.clone(); o.material.color.setRGB(0.86, 0.74, 0.64); headMats.push(o.material); }
        }
      });
      // arms down from T-pose, slightly out, forearms a little bent
      const L = bones, dn = (x) => new THREE.Vector3(x, -1, 0.08);
      if (L.LeftArm && L.LeftForeArm) aim(L.LeftArm, L.LeftForeArm, dn(0.22));
      if (L.RightArm && L.RightForeArm) aim(L.RightArm, L.RightForeArm, dn(-0.22));
      if (L.LeftForeArm && L.LeftHand) aim(L.LeftForeArm, L.LeftHand, new THREE.Vector3(0.12, -1, 0.25));
      if (L.RightForeArm && L.RightHand) aim(L.RightForeArm, L.RightHand, new THREE.Vector3(-0.12, -1, 0.25));
      hipsS = spring(L.Hips, 30, 6, 0.25); spineS = spring(L.Spine, 55, 7, 0.3); chestS = spring(L.Spine2 || L.Spine1, 60, 7, 0.32);
      neckS = spring(L.Neck, 70, 6, 0.6); headS = spring(L.Head, 80, 6, 0.8);
      // invisible hit volumes on the head and the chest
      const inv = new THREE.MeshBasicMaterial({ visible: false });
      const hp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), inv); hp.position.y = 0.09; hp.userData.part = 'head'; L.Head.add(hp);
      const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.42, 16), inv); cp.position.y = -0.02; cp.userData.part = 'body'; (L.Spine1 || L.Spine).add(cp);
      proxies = [hp, cp];
      buildPoses();
      state.ready = true;
      if (hint) hint.textContent = t('punchHint');
    }, (e) => { if (hint && e.total) hint.textContent = `${t('loading')} ${Math.round((e.loaded / e.total) * 100)}%`; }, () => { if (hint) hint.textContent = t('error'); });

    // stars over the head and flying words
    const stars = new THREE.Group(); scene.add(stars); stars.visible = false;
    const starTex = this.textTex('⭐', 128);
    for (let i = 0; i < 5; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthTest: false })); sp.scale.set(0.09, 0.09, 1); stars.add(sp); }
    const words = LANG === 'ar' ? ['آخ!', 'بوم!', 'طاخ!', 'آي!', 'بف!'] : ['POW!', 'BAM!', 'OUCH!', 'WHAM!', 'BOOF!'];
    const fx = [];
    const spawn = (pt, strong) => {
      for (let i = 0; i < (strong ? 2 : 1); i++) {
        const txt = i === 0 ? words[Math.floor(Math.random() * words.length)] : ['💥', '💫', '💢'][Math.floor(Math.random() * 3)];
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textTex(txt, 256, i === 0), transparent: true, depthTest: false }));
        sp.position.copy(pt); sp.position.z += 0.15;
        const s = i === 0 ? 0.32 : 0.16; sp.scale.set(s, s * (i === 0 ? 0.5 : 1), 1);
        sp.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.6 + Math.random() * 0.5, 0.3), life: 0, s };
        scene.add(sp); fx.push(sp);
      }
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.035, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }));
      ring.position.copy(pt); ring.position.z += 0.1; ring.userData = { ring: true, life: 0 }; scene.add(ring); fx.push(ring);
    };

    // ---- hitting ----
    const ray = new THREE.Raycaster(), m = new THREE.Vector2();
    let lastHit = 0, combo = 0, flash = 0, dizzy = 0;
    const onDown = (e) => {
      if (!state.ready) return;
      const rect = canvas.getBoundingClientRect();
      m.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(m, cam);
      const hit = ray.intersectObject(proxies[0], false)[0] || ray.intersectObject(proxies[1], false)[0];
      if (!hit) return;
      const now = performance.now();
      combo = now - lastHit < 700 ? combo + 1 : 1; lastHit = now;
      const onHead = hit.object.userData.part === 'head';
      const side = THREE.MathUtils.clamp(hit.point.x / 0.12, -1.5, 1.5);
      const p = 1 + Math.min(combo, 6) * 0.12;
      if (onHead) {
        headS.vx -= 7 * p; headS.vz -= side * 6 * p; headS.vy += side * 4 * p;
        neckS.vx -= 4 * p; neckS.vz -= side * 3 * p; chestS.vx -= 1.5 * p;
        pose({ eyeSquintLeft: 1, eyeSquintRight: 1, browDownLeft: 0.9, browDownRight: 0.9, noseSneerLeft: 0.7, noseSneerRight: 0.7, jawOpen: 0.25 + Math.random() * 0.3, mouthFrownLeft: 0.6, mouthFrownRight: 0.6 });
        if (Math.random() < 0.5) pose(side > 0 ? { jawLeft: 0.5, mouthLeft: 0.5 } : { jawRight: 0.5, mouthRight: 0.5 });
        hurt(Math.abs(side) < 0.35 ? 'face' : side > 0 ? 'cheekL' : 'cheekR', 0.9 + Math.min(combo, 4) * 0.15);
        knockV -= 0.5 * p;
      } else {
        hurt('belly', 1.1 + Math.min(combo, 4) * 0.15); knockV -= 0.7 * p;
        chestS.vx -= 2.6 * p; spineS.vx -= 1.4 * p; hipsS.vx -= 0.6 * p; chestS.vz -= side * 1.5 * p; headS.vx += 2.2 * p; neckS.vx += 1 * p;
        pose({ cheekPuff: 0.8, eyeWideLeft: 0.6, eyeWideRight: 0.6, mouthFunnel: 0.5, browInnerUp: 0.7, jawOpen: 0.2 });
      }
      flash = Math.min(1, flash + 0.5);
      if (combo >= 4) { dizzy = 3; stars.visible = true; setTimeout(() => { if (performance.now() - lastHit > 600) hurt('dizzy', 2.2); }, 700); }
      spawn(hit.point, onHead || combo >= 3);
      this.hits++; this.anger = Math.max(0, this.anger - 0.045);
      this.sound(onHead, combo);
      U.haptic(onHead ? 'heavy' : 'light');
      this.ui();
    };
    canvas.addEventListener('pointerdown', onDown);

    // ---- loop ----
    let last = performance.now(), nextBlink = 1500;
    const headPos = new THREE.Vector3();
    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.033, (ts - last) / 1000); last = ts;
      if (state.ready) {
        springs.forEach((s) => {
          s.vx += (-s.k * (s.x - s.bx) - s.d * s.vx) * dt; s.vz += (-s.k * (s.z - s.bz) - s.d * s.vz) * dt; s.vy += (-s.k * s.y - s.d * s.vy) * dt;
          s.x = THREE.MathUtils.clamp(s.x + s.vx * dt, -s.limit, s.limit); s.z = THREE.MathUtils.clamp(s.z + s.vz * dt, -s.limit, s.limit); s.y = THREE.MathUtils.clamp(s.y + s.vy * dt, -s.limit, s.limit);
        });
        // breathing and a little sway while dizzy
        const breathe = Math.sin(ts / 900) * 0.015;
        chestS.x += (breathe - chestS.x) * 0.02;
        if (dizzy > 0) { dizzy -= dt; headS.z += Math.sin(ts / 260) * 0.004; headS.y += Math.cos(ts / 260) * 0.004; }
        applyPoses(dt);
        springs.forEach(applySpring);
        // expressions decay; blink now and then; eyes roll while dizzy
        Object.keys(expr).forEach((k) => { expr[k] = Math.max(0, expr[k] - dt * 1.6); setMorph(k, expr[k]); });
        nextBlink -= dt * 1000;
        if (nextBlink < 0) { pose({ eyeBlinkLeft: 1, eyeBlinkRight: 1 }); nextBlink = 2500 + Math.random() * 3000; }
        if (dizzy > 0) {
          const a = ts / 180;
          setMorph('eyeLookUpLeft', Math.max(0, Math.sin(a)) * 0.8); setMorph('eyeLookUpRight', Math.max(0, Math.sin(a)) * 0.8);
          setMorph('eyeLookOutLeft', Math.max(0, Math.cos(a)) * 0.8); setMorph('eyeLookInRight', Math.max(0, Math.cos(a)) * 0.8);
          setMorph('eyeLookInLeft', Math.max(0, -Math.cos(a)) * 0.8); setMorph('eyeLookOutRight', Math.max(0, -Math.cos(a)) * 0.8);
        } else ['eyeLookUpLeft', 'eyeLookUpRight', 'eyeLookOutLeft', 'eyeLookInRight', 'eyeLookInLeft', 'eyeLookOutRight'].forEach((k) => setMorph(k, 0));
        // red flash on the skin after a hit
        if (flash > 0) { flash = Math.max(0, flash - dt * 2); headMats.forEach((mt) => mt.emissive && mt.emissive.setRGB(0.5 * flash, 0, 0)); }
        if (stars.visible) {
          bones.Head.getWorldPosition(headPos);
          stars.children.forEach((sp, i) => { const a = ts / 380 + (i / 5) * Math.PI * 2; sp.position.set(headPos.x + Math.cos(a) * 0.16, headPos.y + 0.24 + Math.sin(a * 2) * 0.015, headPos.z + Math.sin(a) * 0.16); });
          if (dizzy <= 0) stars.visible = false;
        }
      }
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i], u = f.userData; u.life += dt;
        if (u.ring) { const s = 1 + u.life * 14; f.scale.set(s, s, 1); f.material.opacity = Math.max(0, 0.9 - u.life * 3); }
        else { u.v.y -= 1.6 * dt; f.position.addScaledVector(u.v, dt); const s = u.s * (1 + u.life * 0.8); f.scale.set(s, (f.scale.y / f.scale.x) * s, 1); f.material.opacity = Math.max(0, 1 - u.life * 1.4); }
        if (u.life > 0.75) { scene.remove(f); f.material.dispose(); if (f.geometry) f.geometry.dispose(); fx.splice(i, 1); }
      }
      r.render(scene, cam);
    };
    raf = requestAnimationFrame(loop);
    Punch._dbg = { cam, scene, r, bones, state, react, hurt };
    this.ui();
  },
});
