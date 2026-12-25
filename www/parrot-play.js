// Parrot extras: coins, shop, outfits, room items, wishes, daily gift and tasks, mini-games.
Object.assign(Parrot, {
  SHOP: [
    // treats (used up), wearables (one per slot), room items
    { id: 'grape', kind: 'treat', e: '🍇', price: 10, hunger: 10, joy: 15 },
    { id: 'sunflower', kind: 'treat', e: '🌻', price: 6, hunger: 22, joy: 4 },
    { id: 'mango', kind: 'treat', e: '🥭', price: 15, hunger: 15, joy: 22 },
    { id: 'cake', kind: 'treat', e: '🎂', price: 40, hunger: 20, joy: 45 },
    { id: 'apple', kind: 'treat', e: '🍎', price: 8, hunger: 14, joy: 8 },
    { id: 'peanuts', kind: 'treat', e: '🥜', price: 12, hunger: 28, joy: 6 },
    { id: 'melon', kind: 'treat', e: '🍉', price: 18, hunger: 16, joy: 26 },
    { id: 'cookie', kind: 'treat', e: '🍪', price: 25, hunger: 12, joy: 32 },
    { id: 'icecream', kind: 'treat', e: '🍦', price: 35, hunger: 8, joy: 50 },
    { id: 'hat', kind: 'wear', slot: 'head', e: '🎉', price: 60 },
    { id: 'crown', kind: 'wear', slot: 'head', e: '👑', price: 220 },
    { id: 'glasses', kind: 'wear', slot: 'face', e: '😎', price: 80 },
    { id: 'bow', kind: 'wear', slot: 'neck', e: '🎀', price: 50 },
    { id: 'scarf', kind: 'wear', slot: 'neck', e: '🧣', price: 70 },
    { id: 'flower', kind: 'wear', slot: 'head', e: '🌸', price: 45 },
    { id: 'cap', kind: 'wear', slot: 'head', e: '🧢', price: 90 },
    { id: 'cowboy', kind: 'wear', slot: 'head', e: '🤠', price: 150 },
    { id: 'halo', kind: 'wear', slot: 'head', e: '😇', price: 300 },
    { id: 'heartglasses', kind: 'wear', slot: 'face', e: '😍', price: 120 },
    { id: 'mustache', kind: 'wear', slot: 'face', e: '🥸', price: 70 },
    { id: 'tie', kind: 'wear', slot: 'neck', e: '👔', price: 80 },
    { id: 'medal', kind: 'wear', slot: 'neck', e: '🏅', price: 140 },
    { id: 'chain', kind: 'wear', slot: 'neck', e: '📿', price: 200 },
    { id: 'plant', kind: 'room', e: '🪴', price: 60 },
    { id: 'mirror', kind: 'room', e: '🪞', price: 100 },
    { id: 'rope', kind: 'room', e: '🪢', price: 80 },
    { id: 'lights', kind: 'room', e: '✨', price: 120 },
    { id: 'disco', kind: 'room', e: '🪩', price: 160 },
    { id: 'rug', kind: 'room', e: '🧶', price: 70 },
    { id: 'balloons', kind: 'room', e: '🎈', price: 90 },
    { id: 'frame', kind: 'room', e: '🖼️', price: 110 },
    { id: 'flags', kind: 'room', e: '🇪🇬', price: 120 },
    { id: 'fishbowl', kind: 'room', e: '🐠', price: 140 },
    { id: 'moonlamp', kind: 'room', e: '🌙', price: 180 },
    { id: 'wall_blue', kind: 'wall', e: '🟦', price: 50, c: ['#e8f3ff', '#c8e1ff'] },
    { id: 'wall_pink', kind: 'wall', e: '🩷', price: 50, c: ['#fff0f6', '#ffd3e6'] },
    { id: 'wall_mint', kind: 'wall', e: '🟩', price: 50, c: ['#eefcf4', '#c9f2dc'] },
    // won only in the adventure, one per world
    { id: 'explorer', kind: 'wear', slot: 'head', e: '🧭', price: 0, adv: true },
    { id: 'shemagh', kind: 'wear', slot: 'neck', e: '🏜️', price: 0, adv: true },
    { id: 'goggles', kind: 'wear', slot: 'face', e: '🤿', price: 0, adv: true },
    { id: 'icecrown', kind: 'wear', slot: 'head', e: '❄️', price: 0, adv: true },
    { id: 'spacehelm', kind: 'wear', slot: 'head', e: '🚀', price: 0, adv: true },
    { id: 'wall_lav', kind: 'wall', e: '🟪', price: 60, c: ['#f6f1ff', '#ddd0ff'] },
    { id: 'wall_sun', kind: 'wall', e: '🟧', price: 60, c: ['#fff7e8', '#ffd9a8'] },
    { id: 'wall_night', kind: 'wall', e: '🌌', price: 120, c: ['#1d2346', '#3a4688'] },
  ],
  item(id) { return this.SHOP.find((x) => x.id === id); },
  ensure(s = this.st) {
    s.coins = s.coins == null ? 40 : s.coins; s.inv = s.inv || {}; s.owned = s.owned || []; s.wear = s.wear || {}; s.room = s.room || [];
    s.best = s.best || {}; s.daily = s.daily || {}; s.streak = s.streak || { d: '', n: 0 }; return s;
  },
  today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; },
  // daily tasks for me: done by doing things; each finished task pays once
  TASKS: [['feed', 2], ['play', 1], ['game', 1], ['teach', 1]],
  myDay(s = this.st) { const d = this.today(); let m = s.daily[U.uid]; if (!m || m.d !== d) m = s.daily[U.uid] = { d, feed: 0, play: 0, game: 0, teach: 0, paid: [], gift: false }; return m; },
  // keep the streak of days you looked after it
  tickStreak(s) { const d = this.today(); if (s.streak.d === d) return; const y = new Date(Date.now() - 86400000); const yd = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`; s.streak = { d, n: s.streak.d === yd ? s.streak.n + 1 : 1 }; },
  // count a task and pay what's due; returns coins earned from tasks
  task(s, k) {
    const m = this.myDay(s); if (m[k] == null) return 0; m[k]++;
    let paid = 0; this.TASKS.forEach(([tk, n]) => { if (m[tk] >= n && !m.paid.includes(tk)) { m.paid.push(tk); paid += 20; } });
    return paid;
  },
  // wishes: what it wants right now
  WISH_TYPES: ['treat', 'play', 'game', 'talk', 'pet', 'dance', 'clean'],
  newWish(s) {
    const n = this.now(s), opts = this.WISH_TYPES.filter((t) => (t !== 'dance' || this.has('dance', s)) && (t !== 'clean' || n.clean < 80));
    const type = opts[Math.floor(Math.random() * opts.length)];
    const w = { type, until: Date.now() + 3 * 3600000, reward: 15 + Math.floor(Math.random() * 16) };
    if (type === 'treat') w.item = ['grape', 'sunflower', 'mango'][Math.floor(Math.random() * 3)];
    if (type === 'game') w.game = ['flappy', 'catch', 'simon'][Math.floor(Math.random() * 3)];
    return w;
  },
  wishText(w) {
    if (!w) return '';
    if (w.type === 'treat') { const it = this.item(w.item); return `${t('wishTreat')} ${it ? it.e : ''}`; }
    if (w.type === 'game') return `${t('wishGame')} «${t('game_' + w.game)}»`;
    return t({ play: 'wishPlay', talk: 'wishTalk', pet: 'wishPet', dance: 'wishDance', clean: 'wishClean' }[w.type] || 'wishPlay');
  },
  // does this action grant the wish? then pay and plan the next wish
  grant(s, type, extra = {}) {
    const w = s.wish; if (!w || w.done || Date.now() > w.until) return 0;
    const ok = w.type === type && (!w.item || w.item === extra.item) && (!w.game || w.game === extra.game);
    if (!ok) return 0;
    s.wish = { done: true, next: Date.now() + (20 + Math.random() * 25) * 60000 }; s.joy = Math.min(100, s.joy + 15); s.xp += 10;
    return w.reward;
  },
  // accessories drawn on the parrot
  wearSvg(wear = {}) {
    const p = [];
    if (wear.head === 'hat') p.push('<g class="acc"><path d="M55 22 L81 17 L66 -9 Z" fill="#ff5fa2"/><path d="M60 14 l12 -2 M63 6 l7 -1" stroke="#ffd23f" stroke-width="3" stroke-linecap="round"/><circle cx="66" cy="-9" r="4.5" fill="#ffd23f"/></g>');
    if (wear.head === 'crown') p.push('<g class="acc"><path d="M53 21 L56 4 L63 13 L69 0 L75 13 L82 4 L85 21 Z" fill="#ffd23f" stroke="#c79100" stroke-width="1.5" stroke-linejoin="round"/><circle cx="69" cy="15" r="2.5" fill="#ff3b30"/><circle cx="60" cy="16" r="1.8" fill="#4d9dff"/><circle cx="78" cy="16" r="1.8" fill="#3ccf7a"/></g>');
    if (wear.face === 'glasses') p.push('<g class="acc"><rect x="73.5" y="30" width="15" height="9" rx="3.5" fill="#111" opacity=".92"/><path d="M73.5 33 L60 31" stroke="#111" stroke-width="2"/><path d="M76 32 l4 0" stroke="#fff" stroke-width="1.2" opacity=".6"/></g>');
    if (wear.neck === 'bow') p.push('<g class="acc"><path d="M66 60 L56 54 L56 66 Z M66 60 L76 54 L76 66 Z" fill="#ff3b30"/><circle cx="66" cy="60" r="3" fill="#c22a33"/></g>');
    if (wear.neck === 'scarf') p.push('<g class="acc"><path d="M50 54 q18 10 36 0 l0 7 q-18 10 -36 0z" fill="#ff5a5f"/><path d="M56 59 v6 M64 61 v7 M72 61 v7 M80 58 v6" stroke="#fff" stroke-width="2" opacity=".7"/><path d="M76 62 l6 18 l-7 1 l-4 -16z" fill="#ff5a5f"/></g>');
    if (wear.head === 'explorer') p.push('<g class="acc"><ellipse cx="70" cy="20" rx="27" ry="5" fill="#c9a66b"/><path d="M53 20 C53 4 87 4 87 20 Z" fill="#e0c48c"/><path d="M53 16 H87" stroke="#7a5a2f" stroke-width="3.5"/></g>');
    if (wear.head === 'icecrown') p.push('<g class="acc"><path d="M53 21 L55 6 L61 14 L66 0 L71 12 L77 -1 L80 13 L86 5 L87 21 Z" fill="#c8f0ff" stroke="#5ac8fa" stroke-width="1.5" stroke-linejoin="round"/><circle cx="70" cy="16" r="2.4" fill="#5ac8fa"/></g>');
    if (wear.head === 'spacehelm') p.push('<g class="acc"><circle cx="72" cy="36" r="29" fill="rgba(190,230,255,.28)" stroke="#e6edf5" stroke-width="4"/><path d="M52 22 C58 12 70 9 80 11" stroke="#fff" stroke-width="3" fill="none" opacity=".8"/><rect x="58" y="60" width="28" height="7" rx="3" fill="#c9d1db"/></g>');
    if (wear.face === 'goggles') p.push('<g class="acc"><rect x="71" y="28" width="19" height="13" rx="5" fill="rgba(90,200,250,.55)" stroke="#1f6fbf" stroke-width="2.5"/><path d="M71 33 L56 30" stroke="#1f6fbf" stroke-width="3"/><path d="M75 31 l4 -1" stroke="#fff" stroke-width="1.5"/></g>');
    if (wear.neck === 'shemagh') p.push('<g class="acc"><path d="M49 53 q19 12 38 0 l0 8 q-19 12 -38 0z" fill="#f4f1ea"/><path d="M52 57 l4 4 M60 60 l4 4 M68 61 l4 4 M76 59 l4 4" stroke="#d21f2c" stroke-width="2"/><path d="M78 61 l7 17 l-7 2 l-4 -15z" fill="#f4f1ea" stroke="#d21f2c" stroke-width="1"/></g>');
    if (wear.head === 'flower') p.push('<g class="acc">' + [0, 72, 144, 216, 288].map((a) => `<circle cx="${60 + Math.cos((a * Math.PI) / 180) * 5}" cy="${17 + Math.sin((a * Math.PI) / 180) * 5}" r="4.2" fill="#ff8fc0"/>`).join('') + '<circle cx="60" cy="17" r="3" fill="#ffd23f"/></g>');
    if (wear.head === 'cap') p.push('<g class="acc"><path d="M50 27 C50 8 88 4 90 24 Z" fill="#e0202e"/><path d="M86 22 C95 21 103 23 106 27 C99 28 92 28 87 27 Z" fill="#b5141f"/><circle cx="69" cy="8" r="2.4" fill="#b5141f"/><path d="M58 24 C62 14 72 10 80 12" stroke="#fff" stroke-width="2" fill="none" opacity=".5"/></g>');
    if (wear.head === 'cowboy') p.push('<g class="acc"><ellipse cx="70" cy="20" rx="30" ry="5.5" fill="#8b5a2b"/><path d="M55 20 C55 2 85 2 85 20 Z" fill="#a0692f"/><path d="M55 16 H85" stroke="#5a3515" stroke-width="3"/><path d="M66 4 q4 4 8 0" stroke="#5a3515" stroke-width="1.5" fill="none"/></g>');
    if (wear.head === 'halo') p.push('<g class="acc halo"><ellipse cx="70" cy="6" rx="15" ry="4" fill="none" stroke="#ffe066" stroke-width="3.2"/><ellipse cx="70" cy="6" rx="15" ry="4" fill="none" stroke="#fff6bf" stroke-width="1"/></g>');
    if (wear.face === 'heartglasses') p.push('<g class="acc"><path d="M81 41 C72 35 73 28 77.5 28.5 C79.5 28.7 81 30.5 81 31.5 C81 30.5 82.5 28.7 84.5 28.5 C89 28 90 35 81 41 Z" fill="#ff2d6a" stroke="#b0103f" stroke-width="1"/><path d="M73.5 32 L60 30" stroke="#b0103f" stroke-width="2"/><path d="M77 31 l2 -1" stroke="#fff" stroke-width="1.2" opacity=".7"/></g>');
    if (wear.face === 'mustache') p.push('<g class="acc"><path d="M87 43 C84 49 77 49 75 45 C79 47 83 45 86 41 Z M89 43 C92 49 99 50 101 45 C97 47 93 45 90 41 Z" fill="#2a1d14"/></g>');
    if (wear.neck === 'tie') p.push('<g class="acc"><path d="M62 56 H71 L69 62 H64 Z" fill="#1f4fd1"/><path d="M64 62 L60 84 L66.5 91 L73 84 L69 62 Z" fill="#2f6fde"/><path d="M62 68 L71 66 M61 75 L72 73 M61 82 L72 80" stroke="#ffd23f" stroke-width="1.8"/></g>');
    if (wear.neck === 'medal') p.push('<g class="acc"><path d="M57 54 L66 70 L75 54" stroke="#2f6fde" stroke-width="4" fill="none"/><path d="M60 54 L66 66 L72 54" stroke="#e0202e" stroke-width="2" fill="none"/><circle cx="66" cy="75" r="7" fill="#ffc300" stroke="#c79100" stroke-width="1.5"/><path d="M66 71 l1.3 2.8 3 .3 -2.3 2 .7 3 -2.7 -1.6 -2.7 1.6 .7 -3 -2.3 -2 3 -.3z" fill="#fff3b0"/></g>');
    if (wear.neck === 'chain') p.push('<g class="acc"><path d="M50 54 Q68 74 86 54" stroke="#e6b422" stroke-width="3" fill="none" stroke-dasharray="3 2"/><path d="M68 64 C64 60 62 66 68 71 C74 66 72 60 68 64 Z" fill="#ffc300" stroke="#c79100" stroke-width="1"/></g>');
    return p.join('');
  },
  roomSvg(s) {
    const r = s.room || [], out = [];
    if (r.includes('lights')) out.push(`<g class="lights"><path d="M0 14 Q90 40 180 14 T360 14" stroke="#555" stroke-width="1.5" fill="none"/>${[20, 60, 100, 140, 180, 220, 260, 300, 340].map((x, i) => `<circle cx="${x}" cy="${14 + Math.sin((x / 360) * Math.PI * 2) * 13 + 10}" r="4.5" fill="${['#ff5a5f', '#ffd23f', '#3ccf7a', '#4d9dff', '#ff7ae0'][i % 5]}" class="bulb" style="animation-delay:${i * 0.2}s"/>`).join('')}</g>`);
    if (r.includes('disco')) out.push('<g class="disco"><path d="M120 0 V26" stroke="#aaa" stroke-width="1.5"/><circle cx="120" cy="38" r="12" fill="#cfd6e2"/><path d="M108 38 H132 M120 26 V50 M111 30 L129 46 M129 30 L111 46" stroke="#fff" stroke-width="1" opacity=".8"/></g>');
    if (r.includes('rope')) out.push('<g><path d="M268 0 C262 40 276 80 268 130" stroke="#d9a066" stroke-width="5" fill="none"/>' + [30, 60, 90, 120].map((y) => `<circle cx="${268 + Math.sin(y / 20) * 4}" cy="${y}" r="5" fill="${['#ff5a5f', '#4d9dff', '#ffd23f', '#3ccf7a'][y / 30 - 1]}"/>`).join('') + '</g>');
    if (r.includes('mirror')) out.push('<g><ellipse cx="300" cy="80" rx="24" ry="32" fill="#9fd3ff" stroke="#d4a373" stroke-width="5"/><path d="M288 64 l10 -8 M286 76 l16 -12" stroke="#fff" stroke-width="2.5" opacity=".7"/></g>');
    if (r.includes('plant')) out.push('<g><path d="M16 372 l6 -26 h28 l6 26z" fill="#c8693c"/><path d="M36 346 C30 320 14 316 10 300 C26 304 36 318 36 346 M36 346 C40 316 54 306 66 300 C62 318 46 326 36 346 M36 346 C34 322 38 304 36 288" stroke="#2f9e5b" stroke-width="7" fill="none" stroke-linecap="round"/></g>');
    if (r.includes('balloons')) out.push('<g class="balloons">' + [[338, 62, '#ff3b5c'], [352, 84, '#ffd23f'], [330, 96, '#4d9dff']].map(([x, y, c]) => `<path d="M${x} ${y + 15} C${x - 4} ${y + 50} ${x + 6} ${y + 80} ${x - 2} ${y + 110}" stroke="#bbb" stroke-width="1" fill="none"/><ellipse cx="${x}" cy="${y}" rx="11" ry="14" fill="${c}"/><path d="M${x - 2} ${y + 14} l2 4 2 -4z" fill="${c}"/><ellipse cx="${x - 4}" cy="${y - 5}" rx="3" ry="4.5" fill="#fff" opacity=".45"/>`).join('') + '</g>');
    if (r.includes('frame')) out.push('<g><rect x="172" y="238" width="50" height="46" rx="4" fill="#c8915a"/><rect x="178" y="244" width="38" height="34" rx="2" fill="#ffe3ec"/><path d="M197 272 C184 264 184 254 190 252.5 C193.5 251.8 196.3 254 197 256 C197.7 254 200.5 251.8 204 252.5 C210 254 210 264 197 272 Z" fill="#ff3b5c"/><text x="197" y="262.5" font-size="7" font-weight="900" fill="#fff" text-anchor="middle" direction="ltr" font-family="Arial">Us</text></g>');
    if (r.includes('flags')) out.push('<g><path d="M246 290 L262 236 M290 290 L274 236" stroke="#8a8f96" stroke-width="2.5" stroke-linecap="round"/><g transform="rotate(16 262 236)"><rect x="232" y="236" width="30" height="20" fill="#fff"/><rect x="232" y="236" width="30" height="6.7" fill="#ce1126"/><rect x="232" y="249.3" width="30" height="6.7" fill="#111"/><circle cx="247" cy="246" r="2.3" fill="#c09300"/></g><g transform="rotate(-16 274 236)"><rect x="274" y="236" width="30" height="20" fill="#fff"/><rect x="274" y="236" width="15" height="20" fill="#006233"/><circle cx="289" cy="246" r="5.2" fill="#d21034"/><circle cx="290.8" cy="246" r="4.3" fill="#fff"/><path d="M293 243.7 l.6 1.6 1.7 0 -1.4 1 .5 1.6 -1.4 -1 -1.4 1 .5 -1.6 -1.4 -1 1.7 0z" fill="#d21034"/></g></g>');
    if (r.includes('moonlamp')) out.push('<g class="moonlamp"><path d="M246 0 V36" stroke="#aaa" stroke-width="1.2"/><circle cx="246" cy="52" r="22" fill="#fff4c2" opacity=".25"/><path d="M252 36 A16 16 0 1 0 252 68 A20 20 0 0 1 252 36 Z" fill="#ffe680"/><circle cx="242" cy="46" r="1.6" fill="#e8c94a"/><circle cx="240" cy="57" r="2.2" fill="#e8c94a"/></g>');
    return out.join('');
  },
  // things that sit on the floor or the window sill, drawn over them
  roomFrontSvg(s) {
    const r = s.room || [], out = [];
    if (r.includes('rug')) out.push('<g><ellipse cx="165" cy="404" rx="88" ry="13" fill="#c2577a"/><ellipse cx="165" cy="404" rx="74" ry="9" fill="none" stroke="#ffd1dc" stroke-width="2.5" stroke-dasharray="6 5"/><ellipse cx="165" cy="404" rx="40" ry="4.5" fill="#e07aa0"/></g>');
    if (r.includes('fishbowl')) out.push('<g><circle cx="44" cy="96" r="17" fill="#cfefff" opacity=".85" stroke="#9fd3ff" stroke-width="2"/><path d="M28 98 C34 94 54 94 60 98 C58 108 52 113 44 113 C36 113 30 108 28 98 Z" fill="#7cc8f2" opacity=".8"/><g class="fish"><path d="M38 103 C42 98 49 99 51 103 C49 107 42 108 38 103 Z" fill="#ff8c1a"/><path d="M51 103 l5 -4 0 8z" fill="#ff8c1a"/><circle cx="41.5" cy="102.5" r="1" fill="#111"/></g><path d="M34 86 q4 -3 8 -2" stroke="#fff" stroke-width="2" fill="none" opacity=".8"/><rect x="31" y="78" width="26" height="4" rx="2" fill="#9fd3ff"/></g>');
    return out.join('');
  },
  wallColors(s) { const w = s.wall && this.item(s.wall); return w ? w.c : null; },
});

// ---------- mini-games (canvas, full screen) ----------
const ParrotGames = (window.ParrotGames = {
  sprite: null,
  async img() {
    if (this.sprite) return this.sprite;
    const svg = Parrot.svg('', Parrot.st && Parrot.st.wear).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="140" ').replace(/<g class="zz">[\s\S]*?<\/g>/, '').replace('<path class="lid"', '<path class="lid" opacity="0"');
    const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode().catch(() => {});
    return (this.sprite = im);
  },
  shell(title, onClose) {
    const el = document.createElement('div'); el.className = 'pg-shell';
    el.innerHTML = `<div class="pg-top"><button class="overlay-close" id="pgx">${I('x', 18)}</button><b>${title}</b><span class="pg-score" id="pgs">0</span></div><canvas id="pgc"></canvas><div class="pg-msg" id="pgm"></div>`;
    document.body.appendChild(el);
    const cv = el.querySelector('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr);
    let closed = false, g = null; const close = () => { if (closed) return; closed = true; el.remove(); onClose && onClose(); };
    // leaving a game early with ✕ still counts what you scored (and the wish, if it was this game)
    el.querySelector('#pgx').onclick = () => { if (g && !g._over && g.onQuit) g.onQuit(); close(); };
    return g = { el, cv, x, W, H, close, isClosed: () => closed, score: (n) => (el.querySelector('#pgs').textContent = n), msg: (h2) => (el.querySelector('#pgm').innerHTML = h2) };
  },
  over(g, score, game, done) {
    g._over = true;
    const best = (Parrot.st.best[game] || {}), mine = best[U.uid] || 0, theirs = best[U.partner ? U.partner.id : 'x'] || 0;
    const coins = game === 'simon' ? score * 3 : game === 'catch' ? Math.ceil(score / 2) : score * 2;
    g.msg(`<div class="pg-card"><div class="pg-big">${score}</div><div>${score > mine ? '🏆 ' + t('pgNewBest') : `${t('pgBest')}: ${mine}`}</div><div class="muted">${h(U.partnerName())}: ${theirs}${score > theirs && theirs ? ' · ' + t('pgBeat') + ' 😎' : ''}</div><div class="pg-coins">+${coins} 🪙</div><button class="btn" id="pgA">${t('pgAgain')}</button><button class="btn ghost" id="pgB">${t('done')}</button></div>`);
    done(score, coins, score > mine);
    g.el.querySelector('#pgA').onclick = () => { g.close(); this.start(game, done); };
    g.el.querySelector('#pgB').onclick = () => g.close();
  },
  start(game, done) { return this[game](done); },

  // Flappy Koko: tap to flap through the branches
  async flappy(done) {
    const im = await this.img(), g = this.shell(t('game_flappy')), { x, W, H } = g;
    let y = H / 2, vy = 0, pipes = [], score = 0, started = false, dead = false, last = performance.now(), spawn = 0;
    g.onQuit = () => { if (!dead && score > 0) { dead = true; g._over = true; done(score, score * 2, false); } };
    const gap = Math.max(150, H * 0.26), bx = W * 0.3, size = 54;
    const flap = () => { if (dead) return; if (!started) { started = true; g.msg(''); } vy = -330; Parrot.squawk && (Math.random() < 0.15) && Parrot.squawk(); };
    g.cv.addEventListener('pointerdown', flap);
    g.msg(`<div class="pg-hint">${t('pgTapFly')}</div>`);
    const loop = (now) => {
      if (g.isClosed()) return;
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (started && !dead) {
        vy += 980 * dt; y += vy * dt; spawn -= dt;
        if (spawn <= 0) { spawn = 1.45; const top = 90 + Math.random() * (H - gap - 220); pipes.push({ x: W + 40, top, scored: false }); }
        pipes.forEach((p) => (p.x -= (150 + score * 4) * dt)); pipes = pipes.filter((p) => p.x > -80);
        pipes.forEach((p) => { if (!p.scored && p.x + 34 < bx) { p.scored = true; score++; g.score(score); U.beep(880, 50); }
          if (bx + size * 0.35 > p.x && bx - size * 0.35 < p.x + 34 && (y - size * 0.3 < p.top || y + size * 0.3 > p.top + gap)) dead = true; });
        if (y > H - 60 || y < 0) dead = true;
        if (dead) { U.haptic('heavy'); setTimeout(() => this.over(g, score, 'flappy', done), 500); }
      }
      // draw: sky, hills, branches, bird
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#7ec8ff'); gr.addColorStop(1, '#d9f1ff'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      x.fillStyle = '#9be38a'; x.beginPath(); x.ellipse(W * 0.2, H, W * 0.5, 110, 0, 0, Math.PI * 2); x.ellipse(W * 0.8, H, W * 0.6, 80, 0, 0, Math.PI * 2); x.fill();
      pipes.forEach((p) => {
        x.fillStyle = '#8a5329'; x.fillRect(p.x, 0, 34, p.top); x.fillRect(p.x, p.top + gap, 34, H - p.top - gap);
        x.fillStyle = '#3ccf7a'; [p.top, p.top + gap].forEach((yy, i) => { x.beginPath(); x.ellipse(p.x + 17, yy + (i ? 4 : -4), 30, 12, 0, 0, Math.PI * 2); x.fill(); });
      });
      x.fillStyle = '#c99a6b'; x.fillRect(0, H - 60, W, 60);
      x.save(); x.translate(bx, y); x.rotate(Math.max(-0.5, Math.min(1, vy / 600))); x.drawImage(im, -size / 2, -size * 0.6, size, size * 1.17); x.restore();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  // Seed catch: slide the parrot, catch seeds and fruit, dodge chilli
  async catch(done) {
    const im = await this.img(), g = this.shell(t('game_catch')), { x, W, H } = g;
    let px = W / 2, items = [], score = 0, lives = 3, last = performance.now(), spawn = 0, over = false, tm = 0;
    g.onQuit = () => { if (!over && score > 0) { over = true; g._over = true; done(score, Math.ceil(score / 2), false); } };
    const KINDS = [['🌰', 1, 0.55], ['🍇', 3, 0.2], ['🥭', 5, 0.08], ['🌶️', -1, 0.17]];
    g.cv.addEventListener('pointermove', (e) => (px = e.clientX)); g.cv.addEventListener('pointerdown', (e) => (px = e.clientX));
    const loop = (now) => {
      if (g.isClosed()) return;
      const dt = Math.min(0.033, (now - last) / 1000); last = now; tm += dt;
      if (!over) {
        spawn -= dt;
        if (spawn <= 0) { spawn = Math.max(0.28, 0.8 - tm * 0.012); let r = Math.random(), k = KINDS[0]; for (const kk of KINDS) { if (r < kk[2]) { k = kk; break; } r -= kk[2]; } items.push({ x: 20 + Math.random() * (W - 40), y: -30, k, v: 160 + tm * 6 + Math.random() * 80 }); }
        items.forEach((it) => (it.y += it.v * dt));
        items = items.filter((it) => {
          if (it.y > H - 130 && it.y < H - 60 && Math.abs(it.x - px) < 44) {
            if (it.k[1] < 0) { lives--; U.haptic('heavy'); U.beep(200, 160); } else { score += it.k[1]; U.beep(700 + it.k[1] * 60, 50); }
            g.score(`${score} · ${'❤️'.repeat(Math.max(0, lives))}`); return false;
          }
          return it.y < H + 40;
        });
        if (lives <= 0) { over = true; setTimeout(() => this.over(g, score, 'catch', done), 400); }
      }
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#fff4e6'); gr.addColorStop(1, '#f9dcc0'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      x.fillStyle = '#c99a6b'; x.fillRect(0, H - 50, W, 50);
      x.font = '34px sans-serif'; x.textAlign = 'center'; items.forEach((it) => x.fillText(it.k[0], it.x, it.y));
      x.drawImage(im, px - 40, H - 150, 80, 94);
      requestAnimationFrame(loop);
    };
    g.score(`0 · ❤️❤️❤️`);
    requestAnimationFrame(loop);
  },

  // Whistle memory: it whistles a tune of colours, you repeat it
  async simon(done) {
    const im = await this.img(), g = this.shell(t('game_simon'));
    g.cv.style.display = 'none';
    const NOTES = [[523, '#ff5a5f'], [659, '#ffd23f'], [784, '#3ccf7a'], [988, '#4d9dff']];
    const box = document.createElement('div'); box.className = 'pg-simon';
    box.innerHTML = `<img src="${im.src}" class="pg-bird" alt=""><div class="pg-pads">${NOTES.map((n, i) => `<button data-i="${i}" style="--c:${n[1]}"></button>`).join('')}</div>`;
    g.el.appendChild(box);
    const pads = [...box.querySelectorAll('button')], bird = box.querySelector('.pg-bird');
    const play = (i, ms = 360) => new Promise((r) => {
      pads[i].classList.add('on'); bird.classList.add('sing');
      try { const ac = Parrot.ac(), o = ac.createOscillator(), gg = ac.createGain(), t0 = ac.currentTime; o.frequency.value = NOTES[i][0]; o.type = 'triangle'; gg.gain.setValueAtTime(0.0001, t0); gg.gain.linearRampToValueAtTime(0.09, t0 + 0.03); gg.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000); o.connect(gg); gg.connect(ac.destination); o.start(t0); o.stop(t0 + ms / 1000); } catch (e) {}
      setTimeout(() => { pads[i].classList.remove('on'); bird.classList.remove('sing'); setTimeout(r, 110); }, ms);
    });
    let seq = [], pos = 0, listening = false, round = 0;
    g.onQuit = () => { if (round > 0) { g._over = true; done(round, round * 3, false); } };
    const next = async () => {
      listening = false; round = seq.length; g.score(round); seq.push(Math.floor(Math.random() * 4));
      g.msg(`<div class="pg-hint">${t('pgListen')}</div>`); await new Promise((r) => setTimeout(r, 700));
      for (const i of seq) { if (g.isClosed()) return; await play(i, Math.max(220, 380 - seq.length * 12)); }
      g.msg(`<div class="pg-hint">${t('pgYourTurn')}</div>`); pos = 0; listening = true;
    };
    pads.forEach((b) => (b.onclick = async () => {
      if (!listening) return; const i = +b.dataset.i; play(i, 220);
      if (i !== seq[pos]) { listening = false; U.haptic('heavy'); U.beep(160, 300); box.remove(); g.cv.style.display = ''; return this.over(g, round, 'simon', done); }
      pos++; if (pos === seq.length) { listening = false; U.haptic('light'); setTimeout(next, 500); }
    }));
    next();
  },
});
