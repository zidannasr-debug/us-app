// Koko's adventure: five fantasy worlds, five episodes each. Something surprising happens in the room,
// a story card tells what's going on, and you clear it with a challenge (Koko's games, a quick tapping
// rush or a riddle). One shared progress for both of you; each world ends with a duo level where both
// phones have to play their part. Clearing a world wins an outfit you can't buy.
const ParrotAdv = (window.ParrotAdv = {
  ctx: null,
  ar() { return LANG === 'ar'; },

  // [game, goal]: games are the Koko games plus 'tap' (tap as fast as you can) and 'riddle'
  WORLDS: [
    { id: 'forest', e: '🌳', bg: ['#1f6f43', '#9ad97c'], item: 'explorer', ar: 'الغابة السحرية', en: 'Magic forest', eps: [
      { g: 'catch', goal: 8, ar: ['كوكو صحي لقى ورقة شجر مكتوب عليها: «الكنز في آخر الغابة» 🍃', 'بس الطريق مليان لب واقع، والقرود جاية تاكله! لقّطه بسرعة.'], en: ['Koko woke up to a leaf that says: "The treasure is at the end of the forest" 🍃', 'The path is full of fallen seeds and the monkeys are coming! Catch them fast.'] },
      { g: 'flappy', goal: 3, ar: ['قرد شقي خطف ريشة من ديل كوكو وطلع بيها فوق الشجر 🐒', 'طير ورا القرد بين الفروع ومتخبطش!'], en: ['A cheeky monkey stole a feather from Koko\'s tail 🐒', 'Fly after it between the branches!'] },
      { g: 'simon', goal: 4, ar: ['طاير غريب لونه أزرق بيصفّر لحن غريب 🎶', 'بيقول: «لو كررت اللحن صح، أوريك الطريق».'], en: ['A strange blue bird whistles a tune 🎶', '"Repeat it right and I\'ll show you the way."'] },
      { g: 'riddle', q: 0, ar: ['بومة عجوزة واقفة على باب الغابة 🦉', 'مش هتعديك غير لما تحل فزورتها!'], en: ['An old owl guards the forest gate 🦉', 'She won\'t let you pass until you solve her riddle!'] },
      { g: 'tap', goal: 110, duo: true, ar: ['شجرة عملاقة وقعت وقفلت الطريق 🌲', 'كوكو لوحده مش هيقدر… محتاجين انتو الاتنين تزقوها مع بعض! كل واحد يلعب دوره.'], en: ['A giant tree fell across the path 🌲', 'Koko can\'t move it alone… you both have to push! Each of you plays a part.'] },
    ] },
    { id: 'desert', e: '🏜️', bg: ['#b5651d', '#ffd59a'], item: 'shemagh', ar: 'صحرا الرمال الدهب', en: 'Golden desert', eps: [
      { g: 'rhythm', goal: 150, ar: ['الشمس نار والمية خلصت ☀️', 'جمل حكيم بيقول: «لو رقصت رقصة المطر صح، السما هتمطر».'], en: ['The sun is burning and the water ran out ☀️', 'A wise camel says: "Dance the rain dance right and it will rain."'] },
      { g: 'tap', goal: 55, ar: ['يا نهار! كوكو رجليه غرزت في رمل متحرك 😱', 'اسحبه بسرعة قبل ما يغرز أكتر!'], en: ['Oh no! Koko is stuck in quicksand 😱', 'Pull him out fast!'] },
      { g: 'match', goal: 60, ar: ['سراب! كوكو شايف حاجات مش موجودة 🌫️', 'لاقي الصور اللي شبه بعض عشان يعرف الحقيقي من الوهم.'], en: ['A mirage! Koko sees things that aren\'t there 🌫️', 'Match the pairs to tell real from fake.'] },
      { g: 'riddle', q: 1, ar: ['أبو الهول الصغير قاعد في نص الطريق 🗿', 'وبيسأل كل اللي معدي فزورة…'], en: ['A little sphinx sits in the middle of the road 🗿', 'and asks everyone a riddle…'] },
      { g: 'catch', goal: 20, duo: true, ar: ['عاصفة رملية جاية من بعيد 🌪️', 'الأكل بيطير في كل حتة! لقّطوه انتو الاتنين قبل ما يضيع.'], en: ['A sandstorm is coming 🌪️', 'Food is flying everywhere! Catch it together before it\'s gone.'] },
    ] },
    { id: 'sea', e: '🌊', bg: ['#0b4f8a', '#7cd4ff'], item: 'goggles', ar: 'بحر اللولي', en: 'Pearl sea', eps: [
      { g: 'flappy', goal: 4, ar: ['كوكو وصل البحر والموج عالي أوي 🌊', 'طير فوق الموج من غير ما ريشه يتبل!'], en: ['Koko reached the sea and the waves are huge 🌊', 'Fly over them without getting wet!'] },
      { g: 'catch', goal: 12, ar: ['سمكة كبيرة طلعت تقول: «أنا برمي لب للطيور الطيبين» 🐟', 'يلا لقّط!'], en: ['A big fish says: "I throw seeds to good birds" 🐟', 'Catch!'] },
      { g: 'simon', goal: 5, ar: ['دلفين بيغني أغنية البحر 🐬', 'كرر وراه عشان يوصلك للجزيرة.'], en: ['A dolphin sings the sea song 🐬', 'Repeat it so he takes you to the island.'] },
      { g: 'riddle', q: 2, ar: ['صدفة كبيرة مقفولة وجواها لولية 🐚', 'عشان تتفتح لازم تقولها الإجابة الصح.'], en: ['A big closed shell with a pearl inside 🐚', 'It opens only for the right answer.'] },
      { g: 'rhythm', goal: 300, duo: true, ar: ['حفلة على مركب القراصنة الطيبين 🏴‍☠️', 'القبطان عايز يشوفكم انتو الاتنين بترقصوا! مجموعكم لازم يعدي الهدف.'], en: ['A party on the friendly pirates\' ship 🏴‍☠️', 'The captain wants to see you both dance! Your total must beat the goal.'] },
    ] },
    { id: 'ice', e: '❄️', bg: ['#2b5d8c', '#e3f6ff'], item: 'icecrown', ar: 'مملكة التلج', en: 'Ice kingdom', eps: [
      { g: 'tap', goal: 65, ar: ['برد! كوكو بيترعش 🥶', 'طبّل بسرعة عشان تدفّيه!'], en: ['Brrr! Koko is shivering 🥶', 'Tap fast to warm him up!'] },
      { g: 'match', goal: 70, ar: ['بطريق بيحب الألعاب قال: «العب معايا الأول» 🐧', 'لاقي الكروت اللي شبه بعض.'], en: ['A penguin says: "Play with me first" 🐧', 'Find the matching cards.'] },
      { g: 'flappy', goal: 5, ar: ['جبال تلج طويلة قدام كوكو 🏔️', 'طير بينهم بالراحة.'], en: ['Tall ice mountains ahead 🏔️', 'Fly carefully between them.'] },
      { g: 'riddle', q: 3, ar: ['ملكة التلج قالت: «اللي يحل فزورتي يعدي» 👸', 'ركز كويس…'], en: ['The Ice Queen says: "Solve my riddle to pass" 👸', 'Think carefully…'] },
      { g: 'simon', goal: 10, duo: true, ar: ['باب القصر التلج مقفول بقفل موسيقي 🎼', 'كل واحد فيكم يكرر اللحن، ومجموعكم يفتح الباب!'], en: ['The ice palace door has a music lock 🎼', 'Each of you repeats the tune; your total opens the door!'] },
    ] },
    { id: 'space', e: '🚀', bg: ['#14123a', '#6b5bd6'], item: 'spacehelm', ar: 'رحلة الفضاء', en: 'Space trip', eps: [
      { g: 'catch', goal: 15, ar: ['كوكو ركب صاروخ صغير ولقى نجوم بتنزل 🌠', 'لقّط النجوم عشان الصاروخ يطير!'], en: ['Koko got a tiny rocket and stars are falling 🌠', 'Catch them to fuel the rocket!'] },
      { g: 'rhythm', goal: 170, ar: ['كائن فضائي لطيف بيرقص على كوكب بمبي 👽', 'رقص معاه عشان يبقى صاحبك.'], en: ['A friendly alien dances on a pink planet 👽', 'Dance with him to become friends.'] },
      { g: 'simon', goal: 6, ar: ['النجوم بتنور بترتيب معين ✨', 'كرر الترتيب عشان ترسم خريطة الرجوع.'], en: ['The stars light up in an order ✨', 'Repeat it to draw the map home.'] },
      { g: 'riddle', q: 4, ar: ['القمر نفسه بيكلم كوكو 🌙', 'بيقول: «جاوب صح وأنوّرلك الطريق للبيت».'], en: ['The moon itself talks to Koko 🌙', '"Answer right and I\'ll light your way home."'] },
      { g: 'tap', goal: 160, duo: true, last: true, ar: ['الصاروخ محتاج طاقة كبيرة عشان يرجع البيت 💖', 'الطاقة الوحيدة اللي تكفي… هي حبكم انتو الاتنين! كل واحد يطبّل بكل قوته.'], en: ['The rocket needs lots of energy to get home 💖', 'The only energy enough is your love! Both of you, tap with all you\'ve got.'] },
    ] },
  ],
  RIDDLES: [
    { ar: ['حاجة كل ما تاخد منها تكبر؟', ['الحفرة', 'البالونة', 'البحر'], 0], en: ['What gets bigger the more you take from it?', ['A hole', 'A balloon', 'The sea'], 0] },
    { ar: ['إيه اللي له سنان ومبيعضش؟', ['القطة', 'المشط', 'كوكو'], 1], en: ['What has teeth but never bites?', ['A cat', 'A comb', 'Koko'], 1] },
    { ar: ['حاجة بتمشي من غير رجلين وبتعيط من غير عينين؟', ['الساعة', 'النهر', 'السحابة'], 2], en: ['It travels without legs and cries without eyes?', ['A clock', 'A river', 'A cloud'], 2] },
    { ar: ['إيه الحاجة اللي لو قلت اسمها تختفي؟', ['السكوت', 'الضلمة', 'السر'], 0], en: ['What disappears as soon as you say its name?', ['Silence', 'Darkness', 'A secret'], 0] },
    { ar: ['حاجة بتسمع من غير ودان وبترد من غير لسان؟', ['التليفون', 'الصدى', 'البغبغان'], 1], en: ['It hears without ears and answers without a tongue?', ['A phone', 'An echo', 'A parrot'], 1] },
  ],

  // ---------- progress (shared, saved with Koko) ----------
  eps() { const out = []; this.WORLDS.forEach((w, wi) => w.eps.forEach((e, ei) => out.push(Object.assign({ w, wi, ei, n: out.length, id: `${w.id}${ei + 1}` }, e)))); return out; },
  A(s = Parrot.st) { s.adv = s.adv || {}; s.adv.stars = s.adv.stars || {}; s.adv.duo = s.adv.duo || {}; return s.adv; },
  unlocked(ep, s) { return ep.n === 0 || (this.A(s).stars[this.eps()[ep.n - 1].id] || 0) > 0; },
  // the other one played their part of a level for two and it is my turn now
  waitsForMe(s, ep) { const d = ep && ep.duo && this.A(s).duo[ep.id]; return !!(d && d[U.uid] == null && Object.keys(d).length); },
  current(s) { return this.eps().find((e) => !(this.A(s).stars[e.id] > 0)) || null; },
  totalStars(s) { return Object.values(this.A(s).stars).reduce((a, b) => a + b, 0); },
  starsFor(ep, score) {
    if (ep.g === 'riddle') return score;
    const g = ep.goal; return score >= g * 1.6 ? 3 : score >= g * 1.25 ? 2 : score >= g ? 1 : 0;
  },
  text(ep) { return this.ar() ? ep.ar : ep.en; },
  wname(w) { return this.ar() ? w.ar : w.en; },
  pname(uid) { return uid === U.uid ? (U.me && U.me.name) || t('you') : U.partnerName(); },

  // ---------- on Koko's screen ----------
  onScreen(ctx) {
    this.ctx = ctx;
    const side = ctx.v.querySelector('#sideL');
    if (side) {
      const b = document.createElement('button'); b.className = 'pr-sb'; b.id = 'advB';
      b.innerHTML = `<span>🗺️</span><small>${t('advS')}</small>`; b.onclick = () => this.map();
      side.prepend(b);
    }
    this.syncEvent();
    if (!this._on) {
      this._on = true;
      U.on('koko:adv', (p) => { if (!p || p.by === U.uid) return; const ep = this.eps().find((e) => e.id === p.ep); if (!ep) return; U.toast(`🗺️ ${U.partnerName()} ${p.done ? t('advPartnerDone') : t('advPartnerPart')} «${this.text(ep)[0].replace(/[^\p{L}\p{N}\s«»!؟?.,،]/gu, '').slice(0, 26)}…»`, 3200); this.syncEvent(); });
    }
  },
  leave() { this.ctx = null; },

  // something odd happens in the room now and then: tap it to start the next episode
  syncEvent() {
    const c = this.ctx; if (!c) return;
    const A = this.A(c.st), ep = this.current(c.st);
    let el = c.room.querySelector('.adv-ev');
    const waitingOnMe = this.waitsForMe(c.st, ep);
    const show = ep && !Parrot.asleep() && !(c.away && c.away(true)) && (waitingOnMe || Date.now() > (A.next || 0));
    if (!show) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('button'); el.className = 'adv-ev';
    el.innerHTML = `<span>${waitingOnMe ? '🤝' : '⚡'}</span><b>${waitingOnMe ? t('advYourTurn') : t('advSomething')}</b>`;
    el.style.top = (64 + Math.random() * 6) + '%'; // under his perch, his swing and his ladder
    el.onclick = (e) => { e.stopPropagation(); el.remove(); this.storyCard(this.current(Parrot.st)); };
    c.room.appendChild(el);
    const W = c.room.clientWidth, max = Math.max(8, W - el.offsetWidth - 8), min = Math.min(max, W * 0.33); // beside his perch, not over him, and inside the room
    el.style.left = Math.round(min + Math.random() * (max - min)) + 'px';
  },

  // ---------- full-screen layer ----------
  layer(cls) {
    const el = document.createElement('div'); el.className = 'adv-layer ' + (cls || '');
    document.body.appendChild(el); return el;
  },

  // the map: worlds as islands, episodes as stops on a path
  map() {
    const s = Parrot.st, A = this.A(s), cur = this.current(s), all = this.eps();
    const el = this.layer('adv-map');
    el.innerHTML = `<div class="adv-top"><button class="overlay-close" id="advX" aria-label="close">${I('x', 18)}</button><b>🗺️ ${t('advTitle')}</b><span class="adv-stars">⭐ ${frac(this.totalStars(s), all.length * 3)}</span></div>
      <div class="adv-scroll">${this.WORLDS.map((w, wi) => {
        const eps = all.filter((e) => e.wi === wi), done = eps.every((e) => A.stars[e.id] > 0), open = this.unlocked(eps[0], s);
        return `<section class="adv-world ${open ? '' : 'locked'}" style="--a:${w.bg[0]};--b:${w.bg[1]}">
          <div class="adv-wh"><span class="adv-we">${w.e}</span><div><b>${h(this.wname(w))}</b><small>${done ? '✅ ' + t('advWorldDone') : open ? `${eps.filter((e) => A.stars[e.id] > 0).length}/5` : '🔒'}</small></div><span class="adv-prize" title="${h(t('it_' + w.item))}">${Parrot.item(w.item).e}</span></div>
          <div class="adv-path">${eps.map((e, i) => {
            const st = A.stars[e.id] || 0, un = this.unlocked(e, s), isCur = cur && cur.id === e.id;
            const duoInfo = e.duo && A.duo[e.id] ? Object.keys(A.duo[e.id]).length : 0;
            return `<button class="adv-node ${un ? '' : 'lock'} ${isCur ? 'cur' : ''} ${e.duo ? 'duo' : ''}" data-ep="${e.id}" style="--x:${[18, 62, 30, 72, 46][i]}%">
              <span class="adv-num">${un ? (e.duo ? '🤝' : e.g === 'riddle' ? '❓' : i + 1) : '🔒'}</span>
              <span class="adv-st">${[1, 2, 3].map((k) => `<i class="${k <= st ? 'on' : ''}">★</i>`).join('')}</span>
              ${e.duo && un && !st ? `<em>${duoInfo}/2</em>` : ''}</button>`;
          }).join('')}</div></section>`;
      }).join('')}</div>`;
    el.querySelector('#advX').onclick = () => el.remove();
    el.querySelectorAll('[data-ep]').forEach((b) => (b.onclick = () => {
      const ep = all.find((e) => e.id === b.dataset.ep);
      if (!this.unlocked(ep, Parrot.st)) { U.toast(t('advLocked')); U.haptic('light'); return; }
      el.remove(); this.storyCard(ep);
    }));
    const c = el.querySelector('.adv-node.cur'); if (c) setTimeout(() => c.scrollIntoView({ block: 'center' }), 50);
  },

  // the story card for an episode
  storyCard(ep) {
    if (!ep) return this.map();
    const w = ep.w, A = this.A(), lines = this.text(ep), mine = ep.duo && A.duo[ep.id] ? A.duo[ep.id][U.uid] : null;
    const el = this.layer('adv-story');
    el.style.setProperty('--a', w.bg[0]); el.style.setProperty('--b', w.bg[1]);
    el.innerHTML = `<div class="adv-card">
        <div class="adv-scene"><span class="adv-wbig">${w.e}</span><div class="adv-koko">${Parrot.svg('', Parrot.st && Parrot.st.wear)}</div></div>
        <div class="adv-ttl">${h(this.wname(w))} · ${ep.duo ? '🤝 ' + t('advDuo') : `${t('advEp')} ${ep.ei + 1}`}</div>
        <div class="adv-lines">${lines.map((l, i) => `<p style="animation-delay:${0.2 + i * 0.6}s">${h(l)}</p>`).join('')}</div>
        <div class="adv-goal">${this.goalText(ep)}</div>
        ${ep.duo ? this.duoBox(ep) : ''}
        <button class="btn" id="advGo">${mine != null ? t('advAgain') : t('advGo')}</button>
        <button class="btn ghost" id="advLater">${t('advLater')}</button>
      </div>`;
    el.querySelector('#advLater').onclick = () => { el.remove(); this.snooze(); };
    el.querySelector('#advGo').onclick = () => { el.remove(); this.run(ep); };
  },
  goalText(ep) {
    const G = { catch: '🌰', flappy: '🪶', simon: '🎵', rhythm: '💃', match: '🃏', tap: '👆', riddle: '❓' }[ep.g];
    if (ep.g === 'riddle') return `${G} ${t('advRiddleGoal')}`;
    return `${G} ${ep.g === 'tap' ? t('advTap') : t('game_' + ep.g)} · ${t('advGoal')}: <b>${ep.goal}</b>${ep.duo ? ' ' + t('advTogether') : ''}`;
  },
  duoBox(ep) {
    const d = this.A().duo[ep.id] || {}, ids = [U.uid, U.partner ? U.partner.id : 'x'];
    return `<div class="adv-duo">${ids.map((id) => `<div><small>${h(this.pname(id))}</small><b>${d[id] != null ? d[id] : '…'}</b></div>`).join('<span>+</span>')}<span>=</span><div><small>${t('advTotal')}</small><b>${ids.reduce((a, id) => a + (d[id] || 0), 0)}</b></div></div>`;
  },
  async snooze() { if (!(await Parrot.edit((s) => { this.A(s).next = Date.now() + 45 * 60000; }))) return; if (this.ctx) this.ctx.st = Parrot.st; this.syncEvent(); },

  // ---------- playing an episode ----------
  run(ep) {
    const end = (score) => {
      document.querySelectorAll('.pg-shell').forEach((x) => x.remove());
      this.finish(ep, score);
    };
    if (ep.g === 'riddle') return this.riddle(ep, end);
    if (ep.g === 'tap') return this.tapRush(ep, end);
    ParrotGames.sprite = null;
    if (ep.g === 'rhythm' || ep.g === 'match') return ParrotMore.startGame(ep.g, (sc) => end(sc));
    return ParrotGames.start(ep.g, (sc) => end(sc));
  },

  // tap as fast as you can for 10 seconds
  tapRush(ep, done) {
    const el = this.layer('adv-tap'); el.style.setProperty('--a', ep.w.bg[0]); el.style.setProperty('--b', ep.w.bg[1]);
    const goal = ep.duo ? Math.ceil(ep.goal / 2) : ep.goal;
    el.innerHTML = `<div class="adv-top"><button class="overlay-close" id="tx" aria-label="close">${I('x', 18)}</button><b>👆 ${t('advTap')}</b><span id="tt">10.0</span></div>
      <div class="adv-tapbody"><div class="adv-koko big" id="tk">${Parrot.svg('', Parrot.st && Parrot.st.wear)}</div>
      <div class="adv-bar"><i id="tb"></i><span class="adv-mark" style="left:${Math.min(100, (goal / (goal * 1.7)) * 100)}%"></span></div>
      <div class="adv-count" id="tc">0</div><button class="adv-tapbtn" id="tp">${t('advTapNow')}</button></div>`;
    let n = 0, t0 = 0, over = false, raf = 0;
    const btn = el.querySelector('#tp'), bar = el.querySelector('#tb'), cnt = el.querySelector('#tc'), tt = el.querySelector('#tt'), kk = el.querySelector('#tk');
    const stop = () => { if (over) return; over = true; cancelAnimationFrame(raf); setTimeout(() => { el.remove(); done(n); }, 700); };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (over) return; if (!t0) { t0 = performance.now(); tick(); }
      n++; cnt.textContent = n; bar.style.width = Math.min(100, (n / (goal * 1.7)) * 100) + '%';
      kk.classList.remove('hit'); void kk.offsetWidth; kk.classList.add('hit'); if (n % 5 === 0) U.beep(400 + Math.min(800, n * 6), 40); if (n % 3 === 0) U.haptic('light');
    });
    const tick = () => { const left = Math.max(0, 10 - (performance.now() - t0) / 1000); tt.textContent = left.toFixed(1); if (left <= 0) return stop(); raf = requestAnimationFrame(tick); };
    el.querySelector('#tx').onclick = () => { over = true; cancelAnimationFrame(raf); el.remove(); if (n > 0) done(n); };
  },

  // a riddle: 3 stars first try, 2 on the second, 1 after
  riddle(ep, done) {
    const R = this.RIDDLES[ep.q][this.ar() ? 'ar' : 'en'], el = this.layer('adv-story'); el.style.setProperty('--a', ep.w.bg[0]); el.style.setProperty('--b', ep.w.bg[1]);
    let tries = 0;
    el.innerHTML = `<div class="adv-card"><div class="adv-scene"><span class="adv-wbig">❓</span></div><div class="adv-q">${h(R[0])}</div>
      <div class="adv-opts">${R[1].map((o, i) => `<button class="btn ghost" data-o="${i}">${h(o)}</button>`).join('')}</div><div class="adv-fb" aria-live="polite"></div></div>`;
    el.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => {
      tries++;
      if (+b.dataset.o === R[2]) { b.classList.add('right'); U.beep(880, 80); setTimeout(() => { el.remove(); done(Math.max(1, 4 - tries)); }, 700); }
      else { b.classList.add('wrong'); b.disabled = true; U.haptic('heavy'); el.querySelector('.adv-fb').textContent = t('advWrong'); }
    }));
  },

  // ---------- results ----------
  async finish(ep, score) {
    let stars = 0, total = score, waiting = false, better = false, worldDone = false, coins = 0;
    // worked out on the newest Koko, so two parts finished in the same second still add up
    const res = await Parrot.act('adv', {}, { mutate: (x, d) => {
      const A = this.A(x), was = A.stars[ep.id] || 0; total = score; waiting = false;
      if (ep.duo) {
        const p = (A.duo[ep.id] = A.duo[ep.id] || {}); p[U.uid] = Math.max(p[U.uid] || 0, score);
        total = Object.values(p).reduce((a, b) => a + b, 0); waiting = Object.keys(p).length < 2;
      }
      stars = waiting ? 0 : this.starsFor(ep, total);
      better = stars > was; worldDone = better && !was && ep.ei === 4;
      coins = better ? (stars - was) * 15 + (was ? 0 : 10) + (worldDone ? 60 : 0) : 0;
      Object.assign(d, { joy: stars ? 12 : 4, xp: better ? 10 + stars * 6 : 3, coins });
      if (better) A.stars[ep.id] = stars;
      A.next = Date.now() + (2 + Math.random() * 2) * 3600e3;
      if (worldDone && !x.owned.includes(ep.w.item)) x.owned.push(ep.w.item);
    } });
    if (res.off) return this.map(); // no internet: nothing was saved, play it again later
    if (this.ctx) { this.ctx.st = res.s; try { this.ctx.panels(); this.ctx.refreshBird(); } catch (e) {} }
    if (ep.duo) U.send('koko:adv', { by: U.uid, ep: ep.id, done: !waiting });
    this.syncEvent();
    this.resultCard(ep, { score, total, stars, waiting, coins, worldDone, better });
  },
  resultCard(ep, r) {
    const el = this.layer('adv-story'); el.style.setProperty('--a', ep.w.bg[0]); el.style.setProperty('--b', ep.w.bg[1]);
    const ok = r.stars > 0, next = this.current(Parrot.st);
    const head = r.waiting ? `🤝 ${t('advWaitPartner')}` : ok ? (r.worldDone && ep.last ? `🏆 ${t('advTheEnd')}` : r.worldDone ? `🎉 ${t('advWorldWon')}` : `🎉 ${t('advCleared')}`) : `😅 ${t('advAlmost')}`;
    el.innerHTML = `<div class="adv-card">
      <div class="adv-scene"><span class="adv-wbig">${r.waiting ? '⏳' : ok ? (r.worldDone ? Parrot.item(ep.w.item).e : '🌟') : '💪'}</span><div class="adv-koko ${ok ? 'happy' : ''}">${Parrot.svg('', Parrot.st && Parrot.st.wear)}</div></div>
      <div class="adv-ttl">${head}</div>
      ${r.waiting ? `<p class="muted">${t('advWaitHint').replace('{p}', h(U.partnerName()))}</p>` : `<div class="adv-bigstars">${[1, 2, 3].map((k) => `<i class="${k <= r.stars ? 'on' : ''}" style="animation-delay:${k * 0.25}s">★</i>`).join('')}</div>`}
      ${ep.g === 'riddle' ? '' : `<div class="adv-goal">${ep.duo ? `${t('advYou')}: <b>${r.score}</b> · ${t('advTotal')}: <b>${r.total}</b>` : `${t('advScore')}: <b>${r.score}</b>`} / ${ep.goal}</div>`}
      ${ep.duo ? this.duoBox(ep) : ''}
      ${r.coins ? `<div class="pg-coins">${plus(r.coins, ' 🪙')}</div>` : ''}
      ${r.worldDone ? `<p class="adv-prizetxt">${t('advPrize')}: ${Parrot.item(ep.w.item).e} <b>${h(t('it_' + ep.w.item))}</b></p>` : ''}
      ${r.worldDone && ep.last ? `<p>${t('advFinale')}</p>` : ''}
      ${!ok && !r.waiting ? `<button class="btn" id="advRetry">${t('advRetry')}</button>` : ''}
      ${ok && next && !r.waiting ? `<button class="btn" id="advNext">${t('advNext')}</button>` : ''}
      <button class="btn ghost" id="advMap">🗺️ ${t('advMapBtn')}</button></div>`;
    if (ok && !r.waiting) { U.haptic('heavy'); [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => U.beep(f, 110), i * 120)); if (this.ctx) { this.ctx.fx('⭐', 8); this.ctx.pose('dance', 2400); } }
    const q = (id) => el.querySelector(id);
    if (q('#advRetry')) q('#advRetry').onclick = () => { el.remove(); this.run(ep); };
    if (q('#advNext')) q('#advNext').onclick = () => { el.remove(); this.storyCard(next); };
    q('#advMap').onclick = () => { el.remove(); this.map(); };
  },
});
