// Puts the scenes on the page: the castle at the top and at Contact, the hall of staircases, and the
// things you can turn, pour and open. Everything here is decoration on top of plain HTML: with no WebGL
// the page keeps its line drawings (html.flat), and reduced motion gets one still frame each.
import { gl, surface, copy, upload, persp, look, M, T, S, RX, RY, RZ, at, mix, clamp, ease, TAU } from './engine.js?v=4';
import * as relics from './relics.js?v=4';
import * as stairs from './stairs.js?v=4';
import * as cell from './cell.js?v=4';
import * as keep from './keep.js?v=4';
import { render } from './real.js?v=4';
import { show, surfaces, loaded } from './matter.js?v=4';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toast = (detail) => document.dispatchEvent(new CustomEvent('site:toast', { detail }));

/* ---------- one loop for every stage ---------- */
const stages = [];
let raf = 0, last = 0, streak = 0, slow = 0, quality = 1, lost = false;
const tick = (now) => {
  raf = 0;
  if (lost) return;
  if (now - last < 12) { raf = requestAnimationFrame(tick); return; } // 60 frames a second is plenty
  const gap = now - last, dt = Math.min(.05, gap / 1000), t = now / 1000;
  last = now;
  let busy = false;
  for (const s of stages) if (s.on && s.w) { if (s.step(dt, t)) busy = true; s.draw(t); }
  if (!busy) { streak = 0; return; }
  if (++streak > 20) slow = gap > 23 ? slow + 1 : Math.max(0, slow - .5); // steadily late: draw fewer pixels
  if (slow > 24 && quality > .5) { quality = Math.max(.5, quality - .18); slow = 0; stages.forEach((s) => s.fit()); }
  raf = requestAnimationFrame(tick);
};
const wake = () => { if (!raf && !lost) { last = performance.now() - 16; raf = requestAnimationFrame(tick); } };

const dark = () => root.dataset.theme !== 'light';
// Stone and iron are photographs: wait for them, or go on without if they cannot be loaded
let bare = false;
const dressed = () => { if (loaded() || bare) return true; surfaces().catch((e) => { bare = true; console.warn('The scenes go without their photographed surfaces:', e.message); }).finally(wake); return false; };
// What the things in the pictures stand on and in front of, built once
let set = null;
const scenery = () => { if (!set) { const g = relics.room(); set = { ...g, vao: upload(g.geo) }; } return set; };
// Bright dust flying apart and falling; `age` runs 0..1
const burst = (c, x, y, age, r, n = 9) => {
  c.save(); c.translate(x, y); c.lineCap = 'round'; c.strokeStyle = c.fillStyle;
  for (let i = 0; i < n * 5; i++) {
    const a = i * 2.39996, v = .2 + .8 * ((i * .7549) % 1), d = r * v * (1 - (1 - age) ** 2.4), b = r * v * (1 - (1 - Math.max(0, age - .07)) ** 2.4), fall = r * .32 * age * age, s = r * .016 * (.5 + ((i * .37) % 1)) * (1 - age * .6);
    c.globalAlpha = (1 - age) ** 1.3 * (.35 + .65 * ((i * .73) % 1)); c.lineWidth = Math.max(.7, s);
    c.beginPath(); c.moveTo(Math.cos(a) * b, Math.sin(a) * b + fall); c.lineTo(Math.cos(a) * d + .1, Math.sin(a) * d + fall); c.stroke();
  }
  c.restore();
};

class Stage {
  constructor(host, cap = 1.5e6) {
    this.host = host; this.cap = cap; this.on = false; this.w = 0;
    stages.push(this);
    new ResizeObserver(() => this.fit()).observe(host);
    new IntersectionObserver(([e]) => { this.on = e.isIntersecting; if (this.on) { this.seen?.(); wake(); } }, { rootMargin: '60px' }).observe(host);
  }
  fit() {
    const W = this.host.clientWidth, H = this.host.clientHeight + (this.head || 0);
    if (!W || H <= (this.head || 0)) { this.w = 0; return; }
    const k = Math.min(Math.min(2, Math.max(1, devicePixelRatio)) * quality, Math.sqrt(this.cap / (W * H)));
    this.k = k; this.W = W; this.H = H; this.w = Math.round(W * k); this.h = Math.round(H * k);
    this.sized?.();
    if (this.on) wake();
  }
  canvas(name) {
    const c = document.createElement('canvas');
    c.className = name; c.setAttribute('aria-hidden', 'true');
    this.host.append(c);
    return c;
  }
}

/* ---------- a thing on the page that can be turned by hand ---------- */
class Relic extends Stage {
  constructor(host, make, o = {}) {
    super(host, 1.1e6);
    this.make = make; this.o = o; this.head = o.head || 0; this.yaw = 0; this.pitch = 0; this.vy = 0; this.aim = [0, 0]; this.lean = [0, 0]; this.held = false; this.t = 1.4; this.pace = 1;
    this.s = { fill: 1, ...o.state }; this.to = { ...this.s }; this.rate = { tip: 5, pop: 7, fill: 3, open: 2.6, ...o.rate };
    this.cv = this.canvas('relic-cv');
    if (this.head) this.cv.style.cssText = `top:${-this.head}px;height:calc(100% + ${this.head}px)`;
    this.ctx = this.cv.getContext('2d');
    this.hands();
  }
  sized() { this.cv.width = this.w; this.cv.height = this.h; }
  seen() { if (!this.met) { this.met = true; this.o.meet?.(this); } }
  hands() {
    const h = this.host;
    let x = 0, y = 0, moved = 0;
    h.addEventListener('pointerdown', (e) => { if (e.button) return; this.held = true; moved = 0; x = e.clientX; y = e.clientY; h.setPointerCapture?.(e.pointerId); wake(); });
    h.addEventListener('pointermove', (e) => {
      const r = h.getBoundingClientRect();
      if (this.held) {
        const dx = e.clientX - x, dy = e.clientY - y;
        moved += Math.abs(dx) + Math.abs(dy); x = e.clientX; y = e.clientY;
        this.yaw += dx * .011; this.vy = dx * .5; this.pitch = clamp(this.pitch + dy * .006, -.6, .8);
      } else if (e.pointerType === 'mouse') this.aim = [(e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5];
      wake();
    });
    const drop = () => { this.held = false; };
    ['pointerup', 'pointercancel'].forEach((t) => h.addEventListener(t, drop));
    h.addEventListener('pointerleave', () => { this.aim = [0, 0]; });
    h.addEventListener('click', (e) => { if (moved > 8 && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); return; } this.o.click?.(this, e); wake(); });
  }
  step(dt, t) {
    this.t += reduce ? 0 : dt * this.pace;
    let busy = !reduce || this.held;
    if (!this.held) {
      this.yaw += this.vy * dt; this.vy *= Math.exp(-dt * 2.4);
      this.pitch *= Math.exp(-dt * 1.6);
      if (!reduce) this.yaw += (this.model?.spin || 0) * dt;
      if (Math.abs(this.vy) > .02 || Math.abs(this.pitch) > .01) busy = true;
    }
    this.lean = this.lean.map((v, i) => mix(this.aim[i], v, Math.exp(-dt * 6)));
    for (const k in this.to) {
      const d = this.to[k] - (this.s[k] || 0);
      if (typeof this.to[k] !== 'number' || !d) continue;
      if (reduce || Math.abs(d) < .002) this.s[k] = this.to[k]; else { this.s[k] = (this.s[k] || 0) + d * (1 - Math.exp(-dt * (this.rate[k] || 4))); busy = true; }
    }
    this.s.wave = clamp(this.vy * .12 + Math.sin(t * 2.3) * .06 + this.lean[0] * .5, -.9, .9);
    return busy;
  }
  draw() {
    if (!dressed()) return;
    const { w, h, k, o } = this, room = scenery();
    if (!this.model) {
      const d = this.make(), m = [...relics.setMats]; d.mats.forEach((x, i) => { m[i] = x; });
      this.model = { ...d, ...o.pose, vao: upload(d.geo), mats: m };
      if (o.shelf) { const q = relics.plank(); this.shelf = { ...q, vao: upload(q.geo) }; m[19] = q.mats[0]; }
    }
    const d = this.model, asp = w / h, fov = .46, box = h - this.head * k; // `box`: the host's own height
    const fit = Math.max(d.fit, (d.wide || 0) * box / w) * (o.zoom || 1) * h / box, up = fit * (1 - box / h), dist = fit / Math.tan(fov / 2), eye = [0, up, dist];
    const y = o.shelf ? -.86 - d.base : d.y || 0, P = M(T(d.x || 0, y), RX((d.pitch || 0) + this.pitch + this.lean[1] * .3)), W = M(P, RZ(d.roll || 0), RY((d.yaw || 0) + this.yaw + this.lean[0] * .7));
    const cam = { V: look(eye, [0, up, 0]), P: persp(fov, asp, .5, dist * 3), eye }, pic = o.room, parts = d.draw(this.t, this.s, W), list = parts.map((x) => ({ vao: d.vao, ...x })), from = (x, more) => list.push({ vao: room.vao, part: room[x], ghost: 1, ...more });
    const F = M(P, T(0, d.base ?? -1)), night = dark();
    if (this.shelf) { // the plank runs on into the next bottle's picture, and the back of the cupboard catches the shadow
      list.push({ vao: this.shelf.vao, part: this.shelf.all, W: M(T(0, -.88), RX(.16)), shift: [o.shelf * w / h * 2 * Math.tan(fov / 2) * (dist - 1), 0] });
      from('behind', { W: M(T(.3, .3, -1.05), S(2.6)), veil: 1 });
    } else if (pic) { from('table', { W: F }); from('wall', { W: F }); if (pic === 'books') from('books', { W: F, ghost: 0 }); }
    else if (d.lie) from('behind', { W: M(T(0, 0, d.lie), S(3)), veil: 1 });
    else from('under', { W: M(F, S(2.3)), veil: 1 });
    const far = o.shelf ? 9 : 1;
    show(w, h, cam, list, {
      mats: d.mats, lamp: [-4.2 * far, 5.4 * far, 5.6 * far], t: this.t, reach: pic ? 3.1 : 2.5, soft: pic ? .012 : .014,
      ...(pic ? { room: [.115, .1, .09], light: [2.5, 2.2, 1.84], spot: 4.4, vig: 1.1, gain: night ? .86 : 1 } : { gain: night ? .8 : 1 }),
      ...(d.glassy ? { pool: [...at(P, [.75, (d.base ?? -1) + .02, -.5]), .62], poolC: d.tint.map((x) => x * 4) } : {}),
    });
    copy(this.ctx, w, h);
    this.spot = (p, m = W) => { const [a, b, c] = at(m, p), f = h / 2 / Math.tan(fov / 2) / (dist - c); return [w / 2 + a * f, h / 2 - (b - up) * f]; };
    if (d.mouth) this.lip = this.spot([0, d.mouth, 0], parts[0].W);
    o.over?.(this, this.ctx);
  }
}

// Steam: one soft puff, drawn many times as it rises and thins
const puff = (() => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; const f = g.createRadialGradient(32, 32, 0, 32, 32, 32); [[0, .5], [.4, .24], [.75, .06], [1, 0]].forEach(([s, a]) => f.addColorStop(s, `rgb(226 214 196 / ${a})`)); g.fillStyle = f; g.fillRect(0, 0, 64, 64); return c; })();
const steam = (st, c) => {
  const [x, y] = st.spot([0, .5, 0]), u = st.h / 11;
  for (let i = 0; i < 26; i++) {
    const a = (st.t * .13 + i * .6180) % 1, r = u * (.55 + a * 1.9), sway = Math.sin(a * 5.2 + st.t * .7 + i * 1.7) * u * (.2 + a * .8);
    c.globalAlpha = Math.sin(Math.min(1, a * 1.15) * Math.PI) * .3;
    c.drawImage(puff, x + Math.sin(i * 2.4) * u * 1.3 * (1 - a * .4) + sway - r, y - a * u * 6.2 - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
};
const sparks = (st, c) => {
  if (reduce) return;
  const [x, y] = st.spot([0, 1.72, 0]);
  c.fillStyle = dark() ? '#f3e2c0' : '#7c2a16';
  burst(c, x, y, (st.t * .5) % 1, st.h * .34, 5);
};

/* ---------- the castle ---------- */
class Keep extends Stage {
  constructor(section, view, o = {}) {
    super($('.night-in', section), 2.7e6);
    this.section = section; this.view = view; this.o = o; this.sky = $('.nt-sky', section); this.land = $('.nt-land', section);
    this.sctx = this.sky.getContext('2d'); this.lctx = this.land.getContext('2d');
    this.fly = { p: null, v: [0, 0], dir: 1, aim: null }; this.key = { u: 0, p: null, out: 0 }; this.look2 = [0, 0]; this.aim2 = [0, 0]; this.frame = 0; this.pops = []; this.born = 0;
    if (o.play) this.play();
    document.fonts?.ready.then(() => this.fit());
  }
  sized() {
    // The sky is soft, so it gets fewer pixels than the castle
    this.sk = Math.min(1, Math.sqrt(1.5e6 / (this.w * this.h)));
    this.sw = Math.round(this.w * this.sk); this.sh = Math.round(this.h * this.sk);
    [this.sky.width, this.sky.height, this.land.width, this.land.height] = [this.sw, this.sh, this.w, this.h];
    this.frame = 0; this.v = this.view(this);
  }
  tone() { this.look = { light: dark() ? .92 : 1.18 }; this.frame = 0; }
  play() {
    const h = this.host, steer = (e) => { const r = h.getBoundingClientRect(); this.fly.aim = [e.clientX - r.left, e.clientY - r.top]; this.fly.until = performance.now() + 6000; this.aim2 = [this.fly.aim[0] / r.width - .5, this.fly.aim[1] / r.height - .5]; };
    h.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') steer(e); });
    h.addEventListener('pointerdown', steer);
    h.addEventListener('pointerleave', () => { this.fly.aim = null; this.aim2 = [0, 0]; });
  }
  step(dt, t) {
    if (root.classList.contains('shut')) this.born = 0; else if (!this.born) this.born = t + (root.classList.contains('opening') ? 1.9 : 0); // the camera moves in once the map is open
    const { W, H, fly: f, key: q, v } = this, top = this.host.getBoundingClientRect().top;
    this.push = this.o.play ? clamp(scrollY / (innerHeight * .95)) : 0;
    this.rise = this.o.play ? 0 : clamp(top / innerHeight, -1, 1);
    this.look2 = this.look2.map((a, i) => mix(this.aim2[i], a, Math.exp(-dt * 2.5)));
    // The rider: springs towards the pointer, or loops round the moon
    const idle = [v.moon[0] * W + Math.sin(t * .42) * W * v.roam[0], v.moon[1] * H + Math.sin(t * .84 + .6) * H * v.roam[1]];
    if (!f.p || reduce) { f.p = reduce ? [v.moon[0] * W, v.moon[1] * H] : [-W * .1, H * .5]; }
    const goal = f.aim && performance.now() < f.until ? [f.aim[0], f.aim[1]] : idle;
    if (!reduce) for (let i = 0; i < 2; i++) { f.v[i] += ((goal[i] - f.p[i]) * 9 - f.v[i] * 4.6) * dt; f.p[i] += f.v[i] * dt; }
    if (Math.abs(f.v[0]) > 26) f.dir = Math.sign(f.v[0]);
    f.turn = mix(f.dir, f.turn ?? 1, Math.exp(-dt * 6));
    // The key: wanders, shies away, and can be caught
    if (this.o.play && !reduce) {
      q.u += dt;
      const [kx, ky, ax, ay] = v.key, home = [W * (kx + ax * Math.sin(q.u * .31 + 1)), H * (ky + ay * Math.sin(q.u * .57))];
      if (!q.p) q.p = home;
      const dx = q.p[0] - f.p[0], dy = q.p[1] - f.p[1], d = Math.hypot(dx, dy) || 1, shy = f.aim ? clamp((150 - d) / 150) : 0;
      q.p = [clamp(q.p[0] + ((home[0] - q.p[0]) * .8 + dx / d * shy * 210) * dt, W * .06, W * .94), clamp(q.p[1] + ((home[1] - q.p[1]) * .8 + dy / d * shy * 170) * dt, H * (ky - ay - .08), H * (ky + ay + .08))];
      if (q.out > 0) q.out -= dt;
      else if (f.aim && d < Math.max(34, W * .03)) this.caught();
    }
    this.pops = this.pops.filter((p) => t - p.t < .9);
    return !reduce;
  }
  caught() {
    this.pops.push({ t: performance.now() / 1000, p: [...this.key.p] });
    this.key.out = 16; this.key.p = null;
    const locked = !$('#me')?.classList.contains('free');
    if (locked) $('#cell')?.click();
    toast(locked ? 'You caught the winged key!\nThe cell further down is open.' : 'You caught the winged key again!');
  }
  // Where the photo lies: its spire on v.x, v.tip, always covering the frame
  place() {
    const { W, H, v } = this, [tx, ty] = keep.TIP, [w, h] = keep.SIZE, s = Math.max(H * v.fill / 480, 1.06 * Math.max(v.x / (tx + 130), (W - v.x) / (w - tx), (H - v.tip) / (h - ty)));
    return { s, x: v.x - tx * s, y: v.tip - ty * s };
  }
  paste(list, half, p, unit, from, gain) { // one flying thing, drawn in its own small square
    const { k, lctx: c } = this, m = Math.round(half * 2 * unit * k), n = m * 2; // drawn at twice the size: its edges stay smooth
    keep.flier(n, list, half, from, gain);
    c.drawImage(surface, 2, surface.height - n + 2, n - 4, n - 4, p[0] * k - m / 2 + 1, p[1] * k - m / 2 + 1, m - 2, m - 2);
  }
  draw(t) {
    if (!this.ready) { this.ready = false; this.loading ||= keep.load().then(() => { this.ready = true; wake(); }).catch((e) => { console.warn('The opening keeps its still picture:', e.message); this.section.classList.add('still'); }); return; }
    if (!this.look) this.tone();
    if (root.classList.contains('opening') && this.frame > 1 && t < this.born - .3) return; // the map is unfolding: leave it the time
    const { w, h, k, v, fly: f, key: q } = this, tt = reduce ? 40 : t, at0 = this.place(), dolly = reduce ? 0 : 1 - ease((t - (this.born || t)) / 3.6);
    const go = 1 + this.push * .16 + dolly * .07 + (this.rise || 0) * .05, cx = v.x, cy = v.tip + 300 * at0.s, sway = reduce ? [0, 0] : [Math.sin(t * .21) * .12, Math.sin(t * .17) * .1];
    const o = { s: at0.s * go * k, x: (cx + (at0.x - cx) * go) * k, y: (cy + (at0.y - cy) * go) * k, look: [(this.look2[0] + sway[0]) * 30, (this.look2[1] + sway[1] + (this.rise || 0) * 1.4) * 15], zoom: this.push * .3 + dolly * .16 + (this.rise || 0) * .1, t: tt, light: this.look.light };
    if (this.frame++ % 2 === 0) { const a = this.sk; keep.sky(this.sw, this.sh, { ...o, s: o.s * a, x: o.x * a, y: o.y * a }); copy(this.sctx, this.sw, this.sh); }
    keep.land(w, h, o); copy(this.lctx, w, h);
    const size = clamp(this.W / 1300, .56, 1), lit = (p) => [clamp((W2(.36) - p[0]) / 300, -1, 1), clamp((p[1] - this.H * .2) / 300, 0, 1)], W2 = (x) => x * this.W;
    keep.rooks(this.lctx, (o.x + 742 * o.s), (o.y + 262 * o.s), o.s, tt);
    if (q.p && q.out <= 0 && !reduce) this.paste(keep.key(t, Math.sin(t * 1.7) * .7, Math.sin(t * 2.3) * .2), 1.9, q.p, 21 * size, lit(q.p), 2.2);
    this.paste(keep.rider(tt, { dir: f.turn ?? 1, vx: f.v[0] / 420, vy: -f.v[1] / 420 }), 2.5, f.p, 46 * size, lit(f.p), .4);
    this.lctx.fillStyle = '#efe3c8';
    this.pops.forEach((p) => burst(this.lctx, p.p[0] * k, p.p[1] * k, clamp((t - p.t) / .9), 90 * k, 14));
    if (!this.shown) { this.shown = true; this.section.classList.add('lit'); }
  }
}
const views = {
  // The tallest spire rises in the gap between the two names
  top: (n) => {
    const em = $('h1 em', n.section), tx = em.firstChild, i = tx.data.indexOf(' '), r = document.createRange(), o = n.host.getBoundingClientRect();
    r.setStart(tx, i); r.setEnd(tx, i + 1);
    const g = r.getBoundingClientRect(), b = em.getBoundingClientRect(), slim = n.W < 760;
    return { x: g.left + g.width / 2 - o.left, tip: b.top - o.top + b.height * .47, fill: slim ? .5 : .62, moon: slim ? [.36, .5] : [.2, .44], roam: slim ? [.26, .05] : [.14, .06], key: slim ? [.62, .6, .26, .03] : [.44, .53, .07, .07] };
  },
  // Closer, from below: the letter lies to the left of it
  contact: (n) => { const slim = n.W < 760; return { x: n.W * (slim ? .66 : .765), tip: n.H * (slim ? .1 : .13), fill: slim ? .62 : .94, moon: slim ? [.24, .16] : [.5, .17], roam: slim ? [.2, .03] : [.12, .05] }; },
};

/* ---------- the hall of staircases ---------- */
class Hall extends Stage {
  constructor(host) {
    super(host, 1.9e6);
    this.cv = this.canvas('stair-cv'); this.ctx = this.cv.getContext('2d');
    this.jobs = $$('.job'); this.nodes = $$('.node');
    this.s = { at: 4, walk: 0, turn: .5, joined: [1, 1, 1, 1], open: [0, 0, 0, 0, 0] }; this.goal = 4; this.gate = reduce ? 1 : 0; this.eye = [0, 0]; this.aim = [0, 0]; this.focus = 4; this.puff = -9;
    this.read(true);
    new MutationObserver(() => { this.read(); wake(); }).observe($('.jobs'), { subtree: true, attributes: true, attributeFilter: ['data-status', 'aria-expanded'] });
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); this.open = true; wake(); } }, { threshold: .3 }).observe(host);
    host.addEventListener('pointermove', (e) => { const r = host.getBoundingClientRect(); this.aim = [(e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5]; this.over = this.near(e.clientX - r.left); });
    host.addEventListener('pointerleave', () => { this.aim = [0, 0]; this.over = -1; });
    host.addEventListener('click', (e) => { const i = this.near(e.clientX - host.getBoundingClientRect().left); this.nodes[i]?.click(); });
  }
  near(px) { return clamp(Math.round((px - this.W / 2) / this.pitch + (this.slim ? this.focus : 2)), 0, 4); }
  sized() {
    this.cv.width = this.w; this.cv.height = this.h;
    const a = this.nodes[0].getBoundingClientRect(), b = this.nodes[1].getBoundingClientRect();
    const stacked = Math.abs(a.top - b.top) > 4;
    this.slim = this.s.slim = stacked && this.W < 620; // phones follow the wizard from landing to landing
    this.pitch = this.slim ? Math.min(this.W * .74, 320) : stacked ? this.W / 5.3 : b.left - a.left;
    if (this.scene) this.hang();
  }
  // Doors big enough to close off the whole view, standing between the reader and the hall
  hang() {
    const z = 12, u = (30 - z) / (this.pitch * 6), w = this.W * u / 2 + .1, h = this.H * u + .3;
    if (this.door) this.door.old = true;
    const g = stairs.leaf(w, h, stairs.MATS.length);
    this.door = { vao: upload(g.geo), all: g.all, w, h, z };
  }
  read(jump) {
    const st = this.jobs.map((j) => j.dataset.status), run = st.indexOf('running'), open = this.nodes.findIndex((n) => n.getAttribute('aria-expanded') === 'true');
    this.want = st.slice(1).map((x) => (x === 'queued' ? 0 : 1));
    if (st.every((x) => x === 'queued')) { if (this.s.at > .1) this.puff = performance.now() / 1000; this.goal = 0; this.s.at = 0; this.busy = true; return; }
    this.goal = st.includes('queued') ? Math.max(0, run) : open < 0 ? this.goal : open;
    if (jump) this.s.at = this.goal;
  }
  step(dt) {
    const { s } = this, settle = (r) => 1 - Math.exp(-dt * r);
    if (this.open && this.gate < 1) this.gate = Math.min(1, this.gate + dt / 1.9);
    this.want.forEach((v, i) => { s.joined[i] = reduce ? v : clamp(s.joined[i] + Math.sign(v - s.joined[i]) * dt * 1.5); });
    const d = this.goal - s.at, dir = Math.sign(d), here = Math.floor(s.at + (dir < 0 ? -1e-6 : 0)), shut = s.joined[clamp(here, 0, 3)] < .97 && Math.abs(s.at - Math.round(s.at)) < .26;
    let go = Math.abs(d) > .002 && !shut ? Math.min(Math.abs(d), dt * clamp(.55 + Math.abs(d) * .35, .55, 1.7)) : 0;
    if (reduce) { s.at = this.goal; go = 0; }
    if (this.gate < .6) go = 0;
    s.at += dir * go;
    s.walk = mix(go ? 1 : 0, s.walk, Math.exp(-dt * 12));
    s.turn = mix(go ? (dir > 0 ? 0 : Math.PI) : -.95, s.turn, Math.exp(-dt * 7));
    s.open = s.open.map((v, i) => { const t = i === this.goal && !go && Math.abs(d) < .01 ? 1 : i === this.over ? .22 : 0; return reduce ? t : v + (t - v) * settle(4); });
    this.focus = reduce ? s.at : mix(s.at, this.focus, Math.exp(-dt * 5));
    this.eye = this.eye.map((v, i) => mix(this.aim[i], v, Math.exp(-dt * 3)));
    return !reduce;
  }
  draw(t) {
    if (!dressed()) return;
    if (!this.scene) { this.scene = stairs.scene(upload); this.hang(); }
    const { w, h, k, s, pitch } = this, slim = this.slim, u = pitch / 5;
    const cam = this.scene.camera(w, h, { pitch: pitch * k, focus: slim ? this.focus : null, base: (slim ? 2.35 : 1.7) * u * k, dx: this.eye[0] * 2.6, dy: -this.eye[1] * 1.6 });
    const who = this.scene.path(this.focus), list = this.scene.list(t, s), g = this.gate, aim = slim ? [stairs.X(this.focus), stairs.Y(this.focus) + 1, -1] : [0, 3.4, -1];
    if (g < 1) {
      const { vao, all, w: a, h: b, z } = this.door, e = ease(g) * 1.95, x = cam.eye[0] + (w / 2 - cam.cx) * (30 - z) / cam.f, y = cam.eye[1] - cam.cy * (30 - z) / cam.f - .1;
      list.push({ vao, part: all, W: M(T(x - a, y, z), RY(-e)), ghost: 1 }, { vao, part: all, W: M(T(x + a, y, z), RY(e), S(-1, 1, 1)), ghost: 1 });
    }
    show(w, h, cam, list, { mats: [...stairs.MATS, ...stairs.DOOR_MATS], lamp: [aim[0] - 34, aim[1] + 46, aim[2] + 48], aim, reach: slim ? 5.5 : 14.5, map: slim ? 1024 : 2048, soft: slim ? .007 : .0034, t, gain: dark() ? .72 : .95, light: [2.5, 2.14, 1.7], room: [.078, .07, .068], spot: slim ? 14 : 27, spotAt: [who[0] - 1, who[1] + 1.6, 0], vig: .5 });
    copy(this.ctx, w, h);
    const age = (t - this.puff) / .8;
    if (age < 1 && !reduce) { const p = this.scene.path(s.at), q = 30 - p[2]; this.ctx.fillStyle = '#efe0c2'; burst(this.ctx, cam.cx + cam.f * (p[0] - cam.eye[0]) / q, h - cam.cy - cam.f * (p[1] + .8 - cam.eye[1]) / q, clamp(age), pitch * .34 * k, 12); }
  }
}

/* ---------- the potion cupboard ---------- */
const TINTS = ['#a8281f', '#c07a24', '#74304a', '#8b8674', '#a84a1c', '#c3a25c'];
const KINDS = ['round', 'cone', 'prism', 'gourd', 'jar', 'squat'];
const wet = (pod, on) => $$('.tags li', pod).forEach((li) => li.classList.toggle('wet', on));
const pour = async (st) => {
  const pod = st.host.closest('.pod');
  if (st.busy || !pod) return;
  if (reduce) { wet(pod, true); return; }
  st.busy = true;
  const tags = $$('.tags li', pod);
  tags.forEach((li) => li.classList.remove('wet'));
  st.vy = 0; st.yaw = Math.round(st.yaw / TAU) * TAU; st.to.pop = 1; wake();
  await sleep(320);
  st.to.tip = 1; wake();
  await sleep(430);
  st.rate.fill = 1.5; st.to.fill = .15;
  const p = pod.getBoundingClientRect(), c = st.cv.getBoundingClientRect(), tip = st.lip || [st.w * .3, st.h * .6];
  const x0 = c.left - p.left + tip[0] / st.k, y0 = c.top - p.top + tip[1] / st.k;
  tags.forEach((li, i) => {
    const q = li.getBoundingClientRect(), x1 = q.left - p.left + q.width * .5, y1 = q.top - p.top + q.height * .55, d = document.createElement('i');
    d.className = 'drop'; d.setAttribute('aria-hidden', 'true');
    pod.append(d);
    const N = 14, frames = Array.from({ length: N + 1 }, (_, j) => { const v = j / N; return { transform: `translate(${(x0 + (x1 - x0) * v).toFixed(1)}px,${(y0 + (y1 - y0) * v * v).toFixed(1)}px) scale(${j < 2 ? .5 + j * .25 : 1})`, opacity: 1 }; });
    d.animate(frames, { duration: 620 + (y1 - y0) * .5, delay: i * 105, fill: 'backwards' }).finished.then(() => li.classList.add('wet'), () => li.classList.add('wet')).finally(() => d.remove());
  });
  await sleep(700 + tags.length * 105);
  st.to.tip = 0; wake();
  await sleep(620);
  st.to.pop = 0; st.rate.fill = .9; st.to.fill = 1; wake();
  await sleep(900);
  st.rate.fill = 3; st.busy = false;
};
class Cupboard {
  constructor(box, bottles) {
    this.bottles = bottles;
    if (reduce) { $$('.pod', box).forEach((p) => wet(p, true)); return; }
    this.box = box;
    this.wrap = Object.assign(document.createElement('div'), { className: 'doors' });
    this.wrap.setAttribute('aria-hidden', 'true');
    this.leaves = [0, 1].map(() => this.wrap.appendChild(document.createElement('canvas')));
    box.append(this.wrap);
    const ro = new ResizeObserver(() => this.print());
    ro.observe(box);
    document.addEventListener('themechange', () => this.print());
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); this.swing(ro); } }, { rootMargin: '0px 0px -34% 0px' }).observe(box);
  }
  print() { // both leaves are still pictures; CSS swings them
    const W = this.box.clientWidth / 2, H = this.box.clientHeight, k = Math.min(devicePixelRatio, 1.5, Math.sqrt(1.4e6 / (W * H))), w = Math.round(W * k), h = Math.round(H * k);
    if (!w || !h || lost || !this.wrap.isConnected) return;
    if (!loaded() && !bare) { surfaces().catch(() => { bare = true; }).finally(() => this.print()); return; }
    const u = 6 / Math.min(W, H), g = stairs.leaf(W * u, H * u), vao = upload(g.geo), D = 40, f = k / u * D;
    const cam = { eye: [0, 0, D], far: 80, V: look([0, 0, D], [0, 0, 0]), P: [2 * f / w, 0, 0, 0, 0, 2 * f / h, 0, 0, 0, 0, -81 / 79, -1, 0, 0, -160 / 79, 0] };
    show(w, h, cam, [{ vao, part: g.all, W: T(-W * u / 2, -H * u / 2, 0) }], { mats: stairs.DOOR_MATS, lamp: [-26, 40, 52], reach: Math.max(W, H) * u * .6, map: 2048, soft: .004, gain: dark() ? .8 : 1 });
    this.leaves.forEach((c, i) => { c.width = w; c.height = h; const x = c.getContext('2d'); if (i) { x.translate(w, 0); x.scale(-1, 1); } x.drawImage(surface, 0, surface.height - h, w, h, 0, 0, w, h); });
    gl.deleteVertexArray(vao);
  }
  async swing(ro) {
    this.wrap.classList.add('open');
    this.bottles.forEach(async (b, i) => { await sleep(750 + i * 230); pour(b); });
    await sleep(2300);
    ro.disconnect(); this.wrap.remove();
  }
}

/* ---------- the cell ---------- */
// The door is a weight on a hinge: it is pushed, drags, strikes the stone and bounces. #cell (js/map.js)
// decides whether it should be open; this class follows the figure's `free` class. The photo stays as it
// is: bars, shadows and tone are laid over it.
const PAD = [.42, .14, .2, .22], WIDE = 1.34, PLAY = .03, LINKS = 11;
class Cell extends Stage {
  constructor(me) {
    const frame = $('.me-f', me), photo = $('img', frame), box = Object.assign(document.createElement('div'), { className: 'me-in' });
    super(frame, 1.5e6);
    photo.before(box); box.append(photo);
    this.me = me; this.photo = photo; this.shade = box.appendChild(document.createElement('canvas')); this.cv = this.canvas('cell-cv');
    this.shade.setAttribute('aria-hidden', 'true');
    this.sctx = this.shade.getContext('2d'); this.ctx = this.cv.getContext('2d');
    this.free = me.classList.contains('free');
    this.a = reduce ? (this.free ? WIDE : 0) : 1.2; this.vel = this.push = this.force = 0; // angle, speed, push wanted, push reached
    this.v = { key: 0, turn: 0, bolt: reduce && !this.free ? 0 : 1, tie: 0 }; this.moves = {}; this.run = 0; this.latched = reduce && !this.free; this.dust = []; this.eye = [0, 0]; this.aim = null; this.walk = -9;
    new MutationObserver(() => { const f = me.classList.contains('free'); if (f !== this.free) { this.free = f; this.act(); } }).observe(me, { attributes: true, attributeFilter: ['class'] });
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); if (!this.free) this.act(); } }, { threshold: .5 }).observe(frame);
    this.hands();
  }
  sized() {
    const u = this.W / 2, hy = this.hy = this.H / this.W, k = this.k;
    this.cw = Math.round((2 + PAD[0] + PAD[1]) * u * k); this.ch = Math.round((2 * hy + PAD[2] + PAD[3]) * u * k);
    this.cv.width = this.cw; this.cv.height = this.ch;
    this.cv.style.cssText = `left:${-PAD[0] * u}px;top:${-PAD[2] * u}px;width:${this.cw / k}px;height:${this.ch / k}px`;
    this.shade.width = Math.round(this.W / 2); this.shade.height = Math.round(this.H / 2); // it is blurred anyway
  }
  hands() {
    const h = this.host;
    let x = 0, moved = 0, held = false;
    h.addEventListener('pointerdown', (e) => { if (e.button) return; held = true; moved = 0; x = e.clientX; h.setPointerCapture?.(e.pointerId); });
    h.addEventListener('pointermove', (e) => {
      const r = h.getBoundingClientRect();
      if (e.pointerType === 'mouse' || held) this.aim = [clamp((e.clientX - r.left) / r.width) * 2 - 1, 1 - clamp((e.clientY - r.top) / r.height) * 2];
      if (held) {
        const dx = e.clientX - x;
        x = e.clientX; moved += Math.abs(dx);
        if (!this.latched && this.free && moved > 6) { this.push = 0; this.vel = clamp(this.vel - dx / this.W * 7, -4, 4); }
      }
      wake();
    });
    ['pointerup', 'pointercancel'].forEach((t) => h.addEventListener(t, () => { held = false; }));
    h.addEventListener('pointerleave', () => { this.aim = null; });
    h.addEventListener('click', () => { if (moved < 6) this.rattle(); });
  }
  rattle() { if (this.latched && !reduce) { this.vel = 1.1; wake(); } }
  // Move one of this.v to a value in `s` seconds; resolves when it is there
  to(name, b, s, curve = ease) {
    if (reduce) { this.v[name] = b; return Promise.resolve(); }
    return new Promise((done) => { this.moves[name] = { a: this.v[name], b, t: 0, s, curve, done }; wake(); });
  }
  async act() {
    const run = ++this.run, stale = () => run !== this.run;
    if (reduce) { this.latched = !this.free; this.a = this.free ? WIDE : 0; this.v.bolt = this.v.tie = this.free ? 1 : 0; this.links = null; wake(); return; }
    if (this.free) {
      if (this.latched) {
        if (this.v.key < 2) { await this.to('key', 1, .62); if (stale()) return; await this.to('key', 2, .24); }
        if (stale()) return;
        this.vel = .5; await this.to('turn', .55, .16); if (stale()) return; await sleep(70); await this.to('turn', 1, .22); if (stale()) return;
        this.vel = .8; this.links && this.untie(); await this.to('bolt', 1, .12); if (stale()) return;
        await sleep(160); if (stale()) return;
        this.latched = false; this.vel = 1.5;
      }
      this.push = 1;
      return;
    }
    this.push = -1;
    await new Promise((done) => { this.home = done; });
    if (stale()) return;
    this.latched = true;
    await sleep(120); if (stale()) return;
    this.vel = .7; await this.to('bolt', 0, .1, (t) => t); if (stale()) return;
    this.tie();
    if (this.v.key) { await this.to('turn', 0, .34); if (stale()) return; await sleep(120); await this.to('key', 1, .24); if (stale()) return; await this.to('key', 0, .6); }
  }
  tie() { this.tied = { t: 0, from: this.links ? [...this.links[LINKS].p] : null }; }
  untie() { this.tied = null; }
  strike(speed) { // iron on stone
    const hard = clamp(speed / 1.8), px = 1 + hard * 7;
    if (this.shown && speed > .25) this.host.animate([{ translate: '0 0' }, { translate: `${px}px ${px * .15}px` }, { translate: `${-px * .55}px 0` }, { translate: `${px * .25}px 0` }, { translate: '0 0' }], { duration: 180 + hard * 170, easing: 'ease-out' });
    if (speed > .5) for (let i = 0, n = Math.round(10 + hard * 34); i < n; i++) this.dust.push({ x: (Math.random() * 2 - 1) * .8, y: this.hy - .16 - Math.random() * .12, vx: (Math.random() - .5) * .25, vy: -Math.random() * .3, r: .004 + Math.random() ** 3 * .014, t: 0, s: .9 + Math.random() * 1.1 });
  }
  swing(dt) {
    this.force = mix(this.push, this.force, Math.exp(-dt * 2.6));
    if (this.latched) { // only the play in the lock
      this.vel += (-this.a * 420 - this.vel * 5) * dt; this.a += this.vel * dt;
      if (this.a > PLAY) { this.a = PLAY; this.vel *= -.45; } else if (this.a < 0) { this.a = 0; this.vel = -this.vel * .42; if (this.vel < .02) this.vel = 0; }
      return;
    }
    const creak = 1 + .4 * Math.sin(this.a * 41) * Math.sin(this.a * 17 + 1), rust = this.a < .07 && this.push > 0 ? 7 : this.push ? .85 : 1.5;
    this.vel += (this.force * 2.1 * creak - this.vel * rust) * dt; this.a += this.vel * dt;
    if (this.a > WIDE) { this.a = WIDE; const v = Math.abs(this.vel); this.vel = v > .12 ? -v * .3 : 0; if (v > .5) this.strike(v * .4); }
    if (this.a < 0) {
      const v = Math.abs(this.vel); this.a = 0;
      if (v > .1) { this.strike(v); this.vel = v * .33; } else { this.vel = 0; if (this.push < 0) { this.push = this.force = 0; this.home?.(); this.home = null; } }
    }
  }
  gate() { return M(T(...this.model.pin), RY(-this.a)); }
  drape(dt, D) { // the chain: points held a link apart
    const d = this.model, A = at(D, d.eye);
    if (!this.links) {
      this.links = Array.from({ length: LINKS + 1 }, (_, i) => { const u = i / LINKS, p = this.latched ? [mix(A[0], d.ring[0], u), mix(A[1], d.ring[1], u) - Math.sin(u * Math.PI) * .2, mix(A[2], d.ring[2], u) + .02] : [A[0], A[1] - i * d.L * .8, A[2]]; return { p, q: [...p] }; });
      if (this.latched) this.tied = { t: 1, from: d.ring };
    }
    const L = this.links, len = d.L * .8, s = Math.sin(this.a), c = Math.cos(this.a), free = dt > 0;
    if (this.tied && this.tied.t < 1) this.tied.t = Math.min(1, this.tied.t + dt / .5);
    if (free) L.forEach((l) => { for (let i = 0; i < 3; i++) { const v = (l.p[i] - l.q[i]) * .988; l.q[i] = l.p[i]; l.p[i] += v - (i === 1 ? 5.2 * dt * dt : 0); } });
    for (let n = 0; n < 10; n++) {
      L[0].p = [...A];
      if (this.tied) { const e = ease(this.tied.t), f = this.tied.from || d.ring; L[LINKS].p = f.map((x, i) => mix(x, d.ring[i], e) + (i === 2 ? Math.sin(e * Math.PI) * .12 : 0)); }
      for (let i = 0; i < LINKS; i++) {
        const a = L[i].p, b = L[i + 1].p, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1e-6, wa = i ? .5 : 0, wb = this.tied && i === LINKS - 1 ? 0 : i ? .5 : 1, g = (l - len) / l;
        a[0] += dx * g * wa; a[1] += dy * g * wa; a[2] += dz * g * wa; b[0] -= dx * g * wb; b[1] -= dy * g * wb; b[2] -= dz * g * wb;
      }
      L.forEach((l, i) => { // rest against the front of the door, or the wall
        const x = l.p[0] - d.pin[0], u = x * c + l.p[2] * s, z = -x * s + l.p[2] * c, min = i ? .1 : 0;
        if (u > -.1 && u < d.w + .02 && z < min && z > -.12) { const k = min - z; l.p[0] -= s * k; l.p[2] += c * k; }
        if (l.p[0] > cell.HALF && l.p[2] < .045) l.p[2] = .045;
      });
    }
  }
  step(dt, t) {
    if (!this.model) return true;
    for (const [n, m] of Object.entries(this.moves)) { m.t += dt; const u = clamp(m.t / m.s); this.v[n] = mix(m.a, m.b, m.curve(u)); if (u === 1) { delete this.moves[n]; m.done(); } }
    if (!reduce) for (let i = 0; i < 4; i++) { this.swing(dt / 4); if (i % 2) this.drape(dt / 2, this.gate()); }
    const e = this.aim || (reduce ? [0, 0] : [Math.sin(t * .23) * .35, Math.sin(t * .31) * .2]);
    this.eye = this.eye.map((x, i) => mix(e[i] * [.95, .5][i], x, Math.exp(-dt * 4)));
    // The lamp in the passage: carried by the reader's pointer, never quite still
    const l = [1.75 + this.eye[0] * .9, 1.45 + this.eye[1] * .7], sway = reduce ? 0 : 1;
    this.lamp = [l[0] + sway * (Math.sin(t * .9) * .16 + Math.sin(t * 2.1) * .03), l[1] + sway * Math.sin(t * 1.3 + 1) * .07, 3.2];
    this.dust = this.dust.filter((p) => { p.t += dt; p.vy -= .9 * dt; p.vx *= 1 - dt; p.x += p.vx * dt; p.y += Math.max(p.vy, -.55) * dt; return p.t < p.s; });
    if (this.latched && !reduce) { if (this.walk < -20) this.walk = -9; this.walk += dt; if (this.walk > 4.2) this.walk = -12; } else if (this.walk < 0) this.walk = -7;
    else this.walk += dt * 2;
    return !reduce;
  }
  // Someone in a hood goes by between the lamp and the cell. x: -1..1 across, in units of the frame's half width
  passer(c, x, u, h, t) {
    const X = (v) => (x + v + 1) * u, Y = (v) => (this.hy - v) * u, w = (i) => Math.sin(t * 2.6 + i * 1.7) * .035;
    c.beginPath(); c.moveTo(X(-.05), Y(.86));
    c.bezierCurveTo(X(-.22), Y(.84), X(-.27), Y(.62), X(-.25), Y(.46)); c.bezierCurveTo(X(-.42), Y(.36), X(-.5), Y(.1), X(-.5), Y(-.3));
    c.lineTo(X(-.52 + w(0)), h + 4);
    c.lineTo(X(.62 + w(1)), h + 4);
    c.bezierCurveTo(X(.78 + w(2)), Y(-.7), X(.52 + w(3)), Y(-.2), X(.44), Y(.12)); c.bezierCurveTo(X(.4), Y(.32), X(.3), Y(.42), X(.2), Y(.48));
    c.bezierCurveTo(X(.24), Y(.66), X(.16), Y(.86), X(-.05), Y(.86)); c.fill();
  }
  shadows(D, t) {
    const { sctx: c, model: d, eye: e, lamp: l, hy } = this, w = this.shade.width, h = this.shade.height, u = w / 2, cam = 8.5 / (8.5 + cell.DEEP), zp = -cell.DEEP, o = clamp(this.a / 1.1);
    const cast = (p) => { const k = (l[2] - zp) / (l[2] - p[2]); return [(e[0] + (l[0] + (p[0] - l[0]) * k - e[0]) * cam + 1) * u, (hy - e[1] - (l[1] + (p[1] - l[1]) * k - e[1]) * cam) * u, k * cam * u]; };
    c.clearRect(0, 0, w, h);
    c.fillStyle = `rgb(12 9 6 / ${mix(.08, 0, ease(o))})`; c.fillRect(0, 0, w, h);
    c.fillStyle = `rgb(10 7 5 / ${mix(.66, .42, ease(o))})`;
    c.beginPath(); c.rect(-9, -9, w + 18, h + 18); d.hole.forEach((p, i) => { const [x, y] = cast([p[0], p[1], 0]); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); c.fill('evenodd');
    // one path per thickness would darken where bars cross, so they go through a mask first
    const m = this.mask ||= document.createElement('canvas'), g = m.getContext('2d');
    if (m.width !== w || m.height !== h) { m.width = w; m.height = h; }
    g.clearRect(0, 0, w, h); g.strokeStyle = '#0a0705'; g.lineCap = 'butt';
    d.shade.forEach(([p, q, r]) => { const a = cast(at(D, p)), b = cast(at(D, q)); g.lineWidth = Math.max(.8, r * (a[2] + b[2])); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); });
    if (this.links) { g.lineWidth = .03 * u * 1.3; g.setLineDash([.05 * u, .02 * u]); g.beginPath(); this.links.forEach((n, i) => { const [x, y] = cast(n.p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); g.setLineDash([]); }
    c.globalAlpha = .62; c.drawImage(m, 0, 0); c.globalAlpha = 1;
    const pool = c.createRadialGradient(w * .56, h * .44, w * .12, w * .5, h * .5, h * .74); // the lamp does not reach the corners
    pool.addColorStop(0, 'rgb(9 8 9 / 0)'); pool.addColorStop(1, `rgb(9 8 9 / ${mix(.86, .5, ease(o)).toFixed(2)})`); c.fillStyle = pool; c.fillRect(0, 0, w, h);
    if (this.walk > 0 && this.walk < 4.2) { c.fillStyle = 'rgb(6 5 5 / .8)'; this.passer(c, 2 - this.walk, u, h, t); }
  }
  fetch() { this.loading ||= this.load().catch((e) => console.warn('The cell keeps its drawn bars:', e.message)); }
  async load() { this.tex = await surfaces(); wake(); }
  draw(t) {
    if (!this.tex) { this.fetch(); return; }
    if (!this.model) { const d = cell.doorway(this.hy); this.model = { ...d, vao: upload(d.geo) }; this.drape(0, this.gate()); if (!this.lamp) this.step(0, t); }
    const { model: d, v, cw, ch, k } = this, D = this.gate(), cam = cell.camera(this.hy, PAD, this.eye), u = this.W / 2 * k;
    const list = [{ part: d.wall }, { part: d.door, W: D }, { part: d.bolt, W: M(D, T(d.w - .025 - v.bolt * .1, d.lock[1], .045)) }];
    if (v.key > .001) {
      const far = 1 - Math.min(1, v.key), near = 1 - clamp(v.key - 1);
      list.push({ part: d.key, W: M(D, T(d.lock[0] + far * .5, d.lock[1] - far * 1.15 + Math.sin(far * Math.PI) * .12, d.lock[2] - .06 + near * .2 + far * 1.1), RX(far * -.9), RZ(-v.turn * Math.PI * .5 + far * 1.4)) });
    }
    if (this.links) for (let i = 0; i < LINKS; i++) list.push({ part: d.chain, W: cell.hang(this.links[i].p, this.links[i + 1].p, i) });
    render(cw, ch, cam, list.map((x) => ({ vao: d.vao, ...x })), { mats: cell.MATS, tex: this.tex, lamp: this.lamp, light: [5.2, 4.6, 3.9], room: [.1, .098, .1], rim: [-.85, .3, .45], rimLight: [.2, .19, .18], shadow: .95, aim: [.12, .06, 0], gain: 1 });
    const c = this.ctx;
    copy(c, cw, ch);
    const ox = PAD[0] * u, oy = PAD[2] * u;
    if (this.walk > 0 && this.walk < 4.2) { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgb(8 6 5 / .15)'; c.translate(ox, oy); for (let i = 0; i < 4; i++) this.passer(c, 2.3 + i * .035 - this.walk, u, this.H * k, t); c.restore(); }
    c.fillStyle = '#d9cbb0';
    this.dust.forEach((p) => { c.globalAlpha = (1 - p.t / p.s) * .8; c.beginPath(); c.arc(ox + (p.x + 1) * u, oy + (this.hy - p.y) * u, p.r * u, 0, TAU); c.fill(); });
    c.globalAlpha = 1;
    this.shadows(D, t);
    const o = ease(clamp(this.a / 1.15)), f = [1 - o, .16 * (1 - o), 1.03, mix(1.16, 1, o)].map((x) => x.toFixed(2)).join();
    if (f !== this.filter) { const [a, b, x, y] = (this.filter = f).split(','); this.photo.style.filter = `grayscale(${a}) sepia(${b}) contrast(${x}) brightness(${y})`; }
    this.photo.style.translate = `${(this.eye[0] * .047 * this.W / 2).toFixed(1)}px ${(-this.eye[1] * .047 * this.W / 2).toFixed(1)}px`;
    if (!this.shown) { this.shown = true; this.me.classList.add('forged'); }
  }
}

/* ---------- set the stage ---------- */
const start = () => {
  surface.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; root.classList.add('flat'); });
  new Keep($('#top'), views.top, { play: true });
  const contact = $('#contact');
  if (contact) new Keep(contact, views.contact);
  const hall = $('.stair');
  if (hall) new Hall(hall);
  const me = $('#me');
  if (me) { const jail = new Cell(me), early = () => setTimeout(() => jail.fetch(), 1200); if (document.readyState === 'complete') early(); else addEventListener('load', early, { once: true }); } // its stone is there before the reader is

  const hot = (n = 3200) => (st) => { st.pace = 2.6; st.s.hot = 1; clearTimeout(st.cool); st.cool = setTimeout(() => { st.pace = 1; st.s.hot = 0; }, n); };
  const swig = async (st) => { if (st.busy) return; st.busy = true; st.to.pop = 1; await sleep(250); st.to.tip = 1; st.to.fill = .3; wake(); await sleep(1100); st.to.tip = 0; wake(); await sleep(500); st.to.pop = 0; st.rate.fill = .8; st.to.fill = 1; wake(); await sleep(800); st.rate.fill = 3; st.busy = false; };
  const things = {
    hourglass: () => [relics.hourglass, { state: { run: 1.5 }, click: (st) => { st.s.run = st.to.run = 9; st.turning = true; } }],
    broom: () => [relics.broom, { pose: { roll: .5, yaw: -.3, fit: 1.5, wide: 2.16, x: -.14, y: -.1 }, click: hot(1600) }],
    flask: () => [relics.potion('cone', '#a3301f'), { head: 70, click: swig }],
    wand: () => [relics.wand, { pose: { roll: -1.4, fit: .62, wide: 1.92 }, over: sparks, click: () => $('#wand')?.click() }],
    orb: () => [relics.orb, { room: 'wall', click: hot() }],
    quill: () => [relics.quill, { room: 'books', click: hot() }],
    cauldron: () => [relics.cauldron(), { room: 'wall', click: hot(), over: steam }],
    armillary: () => [relics.armillary, { room: 'books', click: hot() }],
    vial: () => [relics.potion('round', '#74304a'), { room: 'books', click: swig, state: { pop: 0, tip: 0 } }],
    book: () => [relics.book(), { room: 'books', zoom: 1.12, state: { open: 0 }, meet: (st) => setTimeout(() => { st.to.open = 1; wake(); }, reduce ? 0 : 900), click: (st) => { st.to.open = st.to.open ? 0 : 1; } }],
    hat: () => [relics.hat, {}],
    stone: () => [relics.stone, {}],
  };
  const made = {};
  $$('.relic').forEach((el) => { const [make, o] = things[el.dataset.relic](); made[el.dataset.relic] = new Relic(el, make, o); });
  const hg = made.hourglass;
  if (hg) { const step = hg.step.bind(hg); hg.step = (dt, t) => { if (!reduce) hg.s.run = hg.to.run = (hg.s.run + dt) % 10.4; return step(dt, t); }; }

  const box = $('.pods');
  if (box) {
    const bottles = $$('.flask').map((el, i) => { el.closest('.pod').style.setProperty('--liq', TINTS[i]); return new Relic(el, relics.potion(KINDS[i], TINTS[i]), { shelf: i + 1, zoom: 1.06, head: 110, click: pour, state: { tip: 0, pop: 0 } }); });
    new Cupboard(box, bottles);
  }
  // Tabbing back up to a link that the paper has slid over: show it again
  $('#top').addEventListener('focusin', () => { if (scrollY > innerHeight * .3) scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
  // The crystal ball stirs while a question is being answered
  $('#ask')?.addEventListener('submit', () => made.orb && hot(4200)(made.orb));

  document.addEventListener('themechange', () => { stages.forEach((s) => { if (s.model || s.scene || s.look) s.tone?.(); }); if (!lost) { last = performance.now(); stages.forEach((s) => { if (s.on && s.w) s.draw(last / 1000); }); wake(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
};

if (gl) start(); else root.classList.add('flat');
