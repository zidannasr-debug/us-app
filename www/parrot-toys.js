// Koko's toys: a ball, a hanging chew toy, a little mirror and a treat box.
// He goes and plays with them on his own now and then; tap a toy to send him to it.
const ParrotToys = (window.ParrotToys = {
  ctx: null, playing: false, lastDid: 0,
  ar() { return LANG === 'ar'; },
  // where he stands and which way he faces for each toy (room is 360 x 420)
  SPOT: { ball: [[150, 392], -1], blocks: [[322, 246], -1], mirror: [[78, 214], 1], box: [[150, 392], 1] },

  mount(ctx) {
    this.ctx = ctx; this.playing = false;
    Object.entries(this.SPOT).forEach(([k, [p]]) => (ctx.spots['toy_' + k] = p));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 360 420'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'pt-toys');
    svg.innerHTML = `
      <g class="pt-mirror" data-toy="mirror"><path d="M128 122 V132" stroke="#b8925f" stroke-width="2"/><circle cx="128" cy="146" r="14" fill="#c9a24a"/><circle cx="128" cy="146" r="11" fill="#cfe8f5"/><path class="pt-shine" d="M121 141 l6 -5 M124 149 l9 -8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><g class="pt-refl" opacity="0"><circle cx="129" cy="146" r="6" fill="#a7adb3"/><circle cx="127" cy="144.5" r="1.3" fill="#111"/><path d="M123 145 q-3 1 -3 4 l3 -1 z" fill="#1d1f22"/></g></g>
      <g class="pt-blocks" data-toy="blocks"><path d="M292 0 V164" stroke="#c8a46a" stroke-width="2"/><rect x="284" y="164" width="16" height="13" rx="3" fill="#ff6b6b"/><rect x="286" y="179" width="12" height="12" rx="6" fill="#ffd23f"/><rect x="283" y="193" width="18" height="11" rx="2" fill="#4d9dff"/><rect x="286" y="206" width="12" height="12" rx="3" fill="#34c759"/><path d="M292 218 l-5 9 M292 218 l5 9" stroke="#c8a46a" stroke-width="2" stroke-linecap="round"/></g>
      <g class="pt-box" data-toy="box"><rect x="188" y="374" width="30" height="20" rx="3" fill="#d9a066"/><path d="M188 382 H218 M203 374 V394" stroke="#b47a3c" stroke-width="2"/><g class="pt-lid"><rect x="185" y="368" width="36" height="8" rx="3" fill="#e8b57e"/><circle cx="203" cy="366" r="3" fill="#ff375f"/></g><text class="pt-nut" x="203" y="372" font-size="14" text-anchor="middle" direction="ltr" opacity="0">🌰</text></g>
      <g class="pt-ball" data-toy="ball"><g class="pt-roll"><circle cx="108" cy="386" r="10" fill="#ff375f"/><path d="M98 386 a10 10 0 0 1 20 0" fill="#ffd23f"/><circle cx="108" cy="386" r="10" fill="none" stroke="rgba(0,0,0,.15)"/><circle cx="104" cy="382" r="2" fill="#fff" opacity=".8"/></g></g>`;
    ctx.room.insertBefore(svg, ctx.bird);
    svg.querySelectorAll('[data-toy]').forEach((g) => g.addEventListener('click', (e) => { e.stopPropagation(); this.play(g.dataset.toy, true); }));
    this.svg = svg;
  },
  leave() { this.ctx = null; this.playing = false; },
  ok() { const c = this.ctx; return c && c.alive() && !Parrot.asleep() && !(c.st.trip && Date.now() < c.st.trip.until); },

  // called from his idle loop
  async auto() {
    if (!this.ok() || this.playing) return false;
    const toys = ['ball', 'blocks', 'mirror', 'box'];
    await this.play(toys[Math.floor(Math.random() * toys.length)]);
    return true;
  },

  async play(toy, byYou) {
    const c = this.ctx; if (!this.ok()) { if (byYou && Parrot.asleep()) U.toast(t('prSleeping')); return; }
    if (this.playing) return; this.playing = true;
    try {
      const [, dir] = this.SPOT[toy];
      await c.goTo('toy_' + toy);
      if (!this.ok()) return;
      c.face(dir);
      await this[toy]();
      if (byYou && Date.now() - this.lastDid > 60000) { this.lastDid = Date.now(); c.did('toy', { joy: 6, xp: 2, coins: 1 }); }
    } finally { this.playing = false; }
  },
  wait(ms) { return new Promise((r) => setTimeout(r, ms)); },
  say(list) { const c = this.ctx; if (c) c.bubble(list[Math.floor(Math.random() * list.length)], 2200); },

  async ball() {
    const c = this.ctx, g = this.svg.querySelector('.pt-roll');
    c.pose('tilt', 900); await this.wait(700);
    for (let i = 0; i < 2 && this.ok(); i++) {
      c.pose('bob', 700); U.haptic('light');
      await g.animate([{ transform: 'translateX(0) rotate(0deg)' }, { transform: 'translateX(-52px) rotate(-300deg)', offset: 0.5 }, { transform: 'translateX(0) rotate(0deg)' }], { duration: 1700, easing: 'ease-in-out' }).finished;
      if (i === 0) this.say(this.ar() ? ['كورة! ⚽', 'هيييه 🎉', 'خدي دي!'] : ['Ball! ⚽', 'Wheee 🎉']);
    }
  },
  async blocks() {
    const c = this.ctx, g = this.svg.querySelector('.pt-blocks');
    c.bird.classList.add('talking');
    const sw = g.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(7deg)' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(0deg)' }], { duration: 1400, iterations: 2 });
    for (let i = 0; i < 7; i++) {
      const ch = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      ch.setAttribute('x', 283 + Math.random() * 18); ch.setAttribute('y', 185 + Math.random() * 25); ch.setAttribute('width', 3); ch.setAttribute('height', 2); ch.setAttribute('fill', ['#ff6b6b', '#ffd23f', '#4d9dff', '#c8a46a'][i % 4]);
      this.svg.appendChild(ch);
      ch.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${(Math.random() - 0.5) * 40}px, ${170 + Math.random() * 10}px)`, opacity: 0.9 }], { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards', delay: i * 280 });
      setTimeout(() => ch.remove(), 9000);
    }
    await sw.finished; c.bird.classList.remove('talking');
    this.say(this.ar() ? ['قرمش قرمش 😋', 'دي حلوة أوي!', 'خشب لذيذ 🪵'] : ['Crunch crunch 😋', 'Yummy wood 🪵']);
  },
  async mirror() {
    const c = this.ctx, refl = this.svg.querySelector('.pt-refl');
    c.pose('tilt', 1000); refl.setAttribute('opacity', '1');
    await this.wait(900);
    this.say(this.ar() ? ['مين الحلو ده؟ 😍', 'هاي يا كوكو!', 'إنت مين؟ 👀', 'شبهي أوي!'] : ['Who\'s that cutie? 😍', 'Hi Koko!']);
    c.pose('bob', 1200); c.fx('❤️', 3);
    await this.wait(1500); c.bird.classList.add('talking'); Parrot.squawk(); await this.wait(700); c.bird.classList.remove('talking');
    await this.wait(600); refl.setAttribute('opacity', '0');
  },
  async box() {
    const c = this.ctx, lid = this.svg.querySelector('.pt-lid'), nut = this.svg.querySelector('.pt-nut'), box = this.svg.querySelector('.pt-box');
    c.pose('tilt', 900); await this.wait(600);
    await box.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(0deg)' }], { duration: 700 }).finished;
    c.pose('bob', 700);
    const up = lid.animate([{ transform: 'translate(0,0) rotate(0deg)' }, { transform: 'translate(10px,-14px) rotate(25deg)' }], { duration: 400, fill: 'forwards' });
    await up.finished;
    nut.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(-14px)' }], { duration: 500, fill: 'forwards' });
    this.say(this.ar() ? ['لقيتها! 🌰', 'مفاجأة! 🎁', 'ياااه لبة 😋'] : ['Found it! 🌰', 'Surprise! 🎁']);
    await this.wait(1300); c.bird.classList.add('talking'); await this.wait(900); c.bird.classList.remove('talking');
    nut.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
    lid.animate([{ transform: 'translate(10px,-14px) rotate(25deg)' }, { transform: 'translate(0,0) rotate(0deg)' }], { duration: 400, fill: 'forwards' });
  },
});
