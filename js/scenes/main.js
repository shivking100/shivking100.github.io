// Puts the scenes on the page: the castle at the top and at Contact, the hall of staircases, and the
// things you can turn, pour and open. Everything here is decoration on top of plain HTML: with no WebGL
// the page keeps its line drawings (html.flat), and reduced motion gets one still frame each.
import { gl, surface, copy, upload, persp, look, M, T, S, RX, RY, RZ, at, mix, clamp, ease, TAU } from './engine.js?v=4';
import * as relics from './relics.js?v=5';
import * as stairs from './stairs.js?v=6';
import { portrait, SIZE } from './portrait.js?v=7';
import { owl, MATS as PLUMAGE } from './owl.js?v=1';
import * as cell from './cell.js?v=4';
import * as keep from './keep.js?v=4';
import { render } from './real.js?v=4';
import { show, surfaces, loaded } from './matter.js?v=5';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toast = (detail) => document.dispatchEvent(new CustomEvent('site:toast', { detail }));
const tried = (detail) => document.dispatchEvent(new CustomEvent('tried', { detail })); // ticks a line in the list of things to try (js/tries.js)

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
  for (const s of stages) if ((s.on || s.up) && s.w) { if (s.step(dt, t)) busy = true; s.draw(t); }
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
// Things that stand free can also be picked up: dragged off their place, dropped or thrown. They fall, bounce off
// the edges of the window and fly home. While it is away a thing is drawn on a canvas of its own above the page.
const GRAVITY = 2600;
const air = () => $('#air') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'air', ariaHidden: 'true' }));
class Relic extends Stage {
  constructor(host, make, o = {}) {
    super(host, 1.1e6);
    this.make = make; this.o = o; this.head = o.head || 0; this.yaw = 0; this.pitch = 0; this.vy = 0; this.aim = [0, 0]; this.lean = [0, 0]; this.held = false; this.t = 1.4; this.pace = 1;
    this.s = { fill: 1, ...o.state }; this.to = { ...this.s }; this.rate = { tip: 5, pop: 7, fill: 3, open: 2.6, ...o.rate };
    this.cv = this.canvas('relic-cv');
    if (this.head) this.cv.style.cssText = `top:${-this.head}px;height:calc(100% + ${this.head}px)`;
    this.ctx = this.cv.getContext('2d');
    this.loose = !reduce && !o.room; if (this.loose) host.classList.add('loose');
    this.hands();
  }
  sized() { this.cv.width = this.w; this.cv.height = this.h; if (this.up) this.up.size = 0; }
  // f: { x, y: pixels from home, vx, vy, a: angle, va, mode: 'held' | 'free' | 'home' }
  lift(x, y) {
    if (!this.up) {
      const cv = Object.assign(document.createElement('canvas'), { className: 'relic-up' });
      air().append(cv);
      this.up = { x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, rise: 0, size: 0, cv, ctx: cv.getContext('2d') };
    }
    this.up.mode = 'held'; this.up.hop = false; this.up.calm = 0; this.up.grip = [x - this.up.x, y - this.up.y]; this.up.to = [this.up.x, this.up.y];
    root.classList.add('holding');
  }
  let() {
    const u = this.up;
    root.classList.remove('holding');
    if (!u || u.mode !== 'held') return;
    const v = Math.hypot(u.vx, u.vy), m = v > 2400 ? 2400 / v : 1;
    u.vx *= m; u.vy *= m; u.mode = 'free'; u.age = 0; u.va += clamp(u.vx * .0045, -11, 11);
  }
  // On a touch screen a tap throws it up in the air
  toss() { if (!this.loose || this.up) return; this.lift(0, 0); const w = Math.random() < .5 ? -1 : 1; Object.assign(this.up, { vx: w * 40, vy: -760, hop: true }); this.let(); this.up.va = w * 9.5; }
  fall(dt) {
    const u = this.up, b = this.host.getBoundingClientRect(), n = Math.max(1, Math.ceil(dt / .009)), h = dt / n;
    for (let i = 0; i < n; i++) {
      if (u.mode === 'held') {
        for (const [p, v, k] of [['x', 'vx', 0], ['y', 'vy', 1]]) { u[v] += ((u.to[k] - u[p]) * 520 - u[v] * 38) * h; u[p] += u[v] * h; }
        u.va += ((clamp(u.vx * .0011, -1.1, 1.1) - u.a) * 70 - u.va * 7) * h; u.a += u.va * h; // it swings from the hand
      } else if (u.mode === 'free') {
        u.age += h; u.vy += GRAVITY * h; u.x += u.vx * h; u.y += u.vy * h; u.a += u.va * h;
        if (u.hop && u.vy > 0 && u.y >= 0) { u.mode = 'home'; u.age = .9; u.vy = 60; u.a -= Math.round(u.a / TAU) * TAU; u.va *= .2; continue; }
        const s = Math.abs(Math.sin(u.a)), c = Math.abs(Math.cos(u.a)), [gw, gh] = this.o.size || [.24, .42], rx = (gw * c + gh * s) * b.height, ry = (gh * c + gw * s) * b.height;
        const cx = b.left + b.width / 2 + u.x, cy = b.top + b.height / 2 + u.y, over = cy + ry - innerHeight;
        if (over > 0 && u.vy > 0) { u.y -= over; u.vy *= -.46; u.va = u.va * .5 + u.vx * .004; u.vx *= .7; if (u.vy > -140) { u.vy = 0; u.rest = (u.rest || 0) + h; } }
        if (cx - rx < 0 && u.vx < 0) { u.x -= cx - rx; u.vx *= -.55; u.va *= -.6; }
        if (cx + rx > root.clientWidth && u.vx > 0) { u.x -= cx + rx - root.clientWidth; u.vx *= -.55; u.va *= -.6; }
        if (over > -2 && Math.abs(u.vy) < 160) { u.va *= Math.exp(-h * 9); u.vx *= Math.exp(-h * 5); u.calm = (u.calm || 0) + h; }
        if (u.calm > .55 || u.age > 3.2) { u.mode = 'home'; u.calm = 0; u.age = 0; u.a -= Math.round(u.a / TAU) * TAU; u.vy = Math.min(u.vy, -260); }
      } else {
        u.age += h; const k = mix(8, 70, clamp(u.age / .9));
        for (const [p, v] of [['x', 'vx'], ['y', 'vy']]) { u[v] += (-u[p] * k - u[v] * 2 * Math.sqrt(k) * .86) * h; u[p] += u[v] * h; }
        u.va += (-u.a * 60 - u.va * 9) * h; u.a += u.va * h;
      }
    }
    const high = u.mode === 'home' ? clamp(Math.hypot(u.x, u.y) / 90) : 1;
    u.rise += (high - u.rise) * (1 - Math.exp(-dt * 12));
    if (u.mode === 'home' && Math.abs(u.x) + Math.abs(u.y) < .6 && Math.hypot(u.vx, u.vy) < 14 && Math.abs(u.a) < .012) { u.cv.remove(); this.up = null; }
  }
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
        if (this.loose && !this.busy) {
          if (this.up?.mode === 'held') this.up.to = [x - this.up.grip[0], y - this.up.grip[1]]; else if (moved > 8) { this.lift(x, y); tried('throw'); }
          this.yaw += dx * .004; this.vy = dx * .12;
          wake(); return;
        }
        this.yaw += dx * .011; this.vy = dx * .5; this.pitch = clamp(this.pitch + dy * .006, -.6, .8);
        if (this.o.room && moved > 12) tried('turn');
      } else if (e.pointerType === 'mouse') this.aim = [(e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5];
      wake();
    });
    if (this.loose) addEventListener('pointerdown', (e) => { // caught in the air
      if (e.button || !this.up || this.up.mode === 'held') return;
      const r = h.getBoundingClientRect();
      if (Math.hypot(e.clientX - r.left - r.width / 2 - this.up.x, e.clientY - r.top - r.height / 2 - this.up.y) > r.height * .4) return;
      e.preventDefault(); e.stopPropagation();
      this.held = true; moved = 99; x = e.clientX; y = e.clientY; h.setPointerCapture?.(e.pointerId); this.lift(x, y); wake();
    }, true);
    const drop = () => { this.held = false; this.let(); wake(); };
    ['pointerup', 'pointercancel'].forEach((t) => h.addEventListener(t, drop));
    h.addEventListener('pointerleave', () => { this.aim = [0, 0]; });
    h.addEventListener('click', (e) => { if (moved > 8 && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); return; } this.o.click?.(this, e); if (this.o.room) tried('turn'); if (e.pointerType === 'touch' && !this.busy && this.loose) { this.toss(); tried('throw'); } wake(); });
  }
  step(dt, t) {
    if (this.up) this.fall(dt);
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
    const cam = { V: look(eye, [0, up, 0]), P: persp(fov, asp, .5, dist * 3), eye }, pic = o.room, parts = d.draw(this.t, this.s, W), list = this.up ? [] : parts.map((x) => ({ vao: d.vao, ...x })), from = (x, more) => list.push({ vao: room.vao, part: room[x], ghost: 1, ...more });
    const F = M(P, T(0, d.base ?? -1)), night = dark();
    if (this.shelf) { // the plank runs on into the next bottle's picture, and the back of the cupboard catches the shadow
      list.push({ vao: this.shelf.vao, part: this.shelf.all, W: M(T(0, -.88), RX(.16)), shift: [o.shelf * w / h * 2 * Math.tan(fov / 2) * (dist - 1), 0] });
      from('behind', { W: M(T(.3, .3, -1.05), S(2.6)), veil: 1 });
    } else if (pic) { from('table', { W: F }); from('wall', { W: F }); if (pic === 'books') from('books', { W: F, ghost: 0 }); }
    else if (d.lie) from('behind', { W: M(T(0, 0, d.lie), S(3)), veil: 1 });
    else from('under', { W: M(F, S(2.3)), veil: 1 });
    if (this.up) { this.aloft(d, W, { dist, up, f: h / 2 / Math.tan(fov / 2), night }); if (!this.shelf) { this.ctx.clearRect(0, 0, w, h); return; } }
    const far = o.shelf ? 9 : 1;
    show(w, h, cam, list, {
      mats: d.mats, lamp: [-4.2 * far, 5.4 * far, 5.6 * far], t: this.t, reach: pic ? 3.1 : 2.5, soft: pic ? .012 : .014,
      ...(pic ? { room: [.115, .1, .09], light: [2.5, 2.2, 1.84], spot: 4.4, vig: 1.1, gain: night ? .86 : 1 } : { gain: night ? .8 : 1 }),
      ...(d.glassy && !this.up ? { pool: [...at(P, [.75, (d.base ?? -1) + .02, -.5]), .62], poolC: d.tint.map((x) => x * 4) } : {}),
    });
    copy(this.ctx, w, h);
    if (this.up) return;
    this.spot = (p, m = W) => { const [a, b, c] = at(m, p), f = h / 2 / Math.tan(fov / 2) / (dist - c); return [w / 2 + a * f, h / 2 - (b - up) * f]; };
    if (d.mouth) this.lip = this.spot([0, d.mouth, 0], parts[0].W);
    o.over?.(this, this.ctx);
  }
  // The same thing in the same light, drawn round its own middle, with its shadow falling on the page below it
  aloft(d, W, { dist, up, f, night }) {
    const u = this.up, { k, W: bw } = this, bh = this.h / k - this.head, side = Math.ceil(Math.max(bw * 1.1, bh * 1.9, 220)), n = Math.round(side * k), b = this.host.getBoundingClientRect();
    if (u.size !== n) { u.size = u.cv.width = u.cv.height = n; u.cv.style.width = u.cv.style.height = `${side}px`; }
    const c = 2 * f * up / (dist * n), far = dist * 3, near = .5, cam = { eye: [0, up, dist], V: look([0, up, dist], [0, up, 0]), P: [2 * f / n, 0, 0, 0, 0, 2 * f / n, 0, 0, 0, -c, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0] };
    const list = d.draw(this.t, this.s, M(RZ(-u.a), W)).map((x) => ({ vao: d.vao, ...x }));
    show(n, n, cam, list, { mats: d.mats, lamp: [-4.2, 5.4, 5.6], t: this.t, reach: 2.5, soft: .014, gain: night ? .84 : 1 });
    const x = u.ctx, r = u.rise;
    x.clearRect(0, 0, n, n); x.save();
    x.shadowColor = `rgb(20 10 4 / ${(.5 - .14 * r).toFixed(2)})`; x.shadowBlur = (4 + 16 * r) * k; x.shadowOffsetX = (3 + 15 * r) * k; x.shadowOffsetY = (4 + 24 * r) * k;
    x.drawImage(surface, 0, surface.height - n, n, n, 0, 0, n, n); x.restore();
    u.cv.style.transform = `translate(${(b.left + bw / 2 + u.x - side / 2).toFixed(1)}px,${(b.top + bh / 2 + u.y - side / 2).toFixed(1)}px)`;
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
    this.key.out = 16; this.key.p = null; tried('key');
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
// What the headmaster says about each job; the facts are the ones in the lists below the hall
const TALES = [
  'It began at KIIT, in the IoT Lab, with two years of Android apps. One of them, MeeSeek, carried messages over Bluetooth.',
  'The first post at HighRadius: a model that foretold when invoices would clear, and implementation time cut by about a quarter.',
  'Checks once made by hand became Java, Python and Spring Boot jobs, and FreedaGPT went out to its first users in a limited beta.',
  'Two companies had become one. Sivnarayan was a founding engineer on the integration, and taught the others the new architecture.',
  'This is the present post: services on Kubernetes, and AI tools that help newcomers find their way through unfamiliar code.'];
class Hall extends Stage {
  constructor(host) {
    super(host, 2.3e6);
    this.cv = this.canvas('stair-cv'); this.ctx = this.cv.getContext('2d');
    this.jobs = $$('.job'); this.nodes = $$('.node');
    this.s = { at: 4, walk: 0, turn: .5, joined: [1, 1, 1, 1], open: [0, 0, 0, 0, 0] }; this.goal = 4; this.gate = reduce ? 1 : 0; this.eye = [0, 0]; this.aim = [0, 0]; this.focus = 4; this.puff = -9;
    this.read(true);
    new MutationObserver(() => { this.read(); wake(); }).observe($('.jobs'), { subtree: true, attributes: true, attributeFilter: ['data-status', 'aria-expanded'] });
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); this.open = true; wake(); } }, { threshold: .3 }).observe(host);
    host.addEventListener('pointermove', (e) => { const r = host.getBoundingClientRect(); this.aim = [(e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5]; this.over = this.talking || this.ask.contains(e.target) ? -1 : this.near(e.clientX - r.left); });
    host.addEventListener('pointerleave', () => { this.aim = [0, 0]; this.over = -1; this.lit = 0; });
    // The pointer is a wand: a light goes where it goes, and every shadow in the hall moves with it. A tap lights the spot for a while
    this.wand = { x: 0, y: 0, a: 0 }; this.lit = 0;
    ['pointerdown', 'pointermove'].forEach((n) => host.addEventListener(n, (e) => { this.ptr = [e.clientX, e.clientY]; this.lit = e.pointerType === 'mouse' ? Infinity : performance.now() + 5000; wake(); }, { passive: true }));
    host.addEventListener('click', (e) => { if (this.talking) { this.hush(); return; } const i = this.near(e.clientX - host.getBoundingClientRect().left); this.nodes[i]?.click(); });
    this.sit();
  }
  // Dumbledore's portrait (portrait.js). He dozes until the pointer comes near, follows it with his eyes, and when
  // he is clicked the view moves in and he tells about the job that is open. So that nobody has to guess this, he wakes
  // once when the hall opens, nods to the reader, and a note beside his frame says what he is there for.
  sit() {
    this.sage = { wake: reduce ? 1 : 0, yaw: 0, pitch: 0, ex: 0, ey: 0, blink: 0, nod: 0, talk: 0 };
    this.stay = 0; this.lean = 0; this.talking = false; this.said = -1; this.since = -9; this.until = -9; this.wink = 2; this.pic = null;
    this.host.removeAttribute('aria-hidden'); // the picture is hidden on its own; the button and the note are for everyone
    this.ask = Object.assign(document.createElement('button'), { type: 'button', className: 'dd-ask' });
    this.call = Object.assign(document.createElement('span'), { className: 'dd-call', textContent: matchMedia('(hover: none)').matches ? 'Tap me to ask' : 'Ask me about this post' });
    this.ask.append(this.call); this.ask.setAttribute('aria-label', `${this.call.textContent}: Dumbledore’s portrait`); this.ask.setAttribute('aria-expanded', 'false');
    this.warm = 0; this.hot = false; this.host.classList.toggle('calls', reduce);
    [['pointerenter', true], ['pointerleave', false]].forEach(([n, v]) => this.ask.addEventListener(n, () => { this.hot = v; wake(); }));
    this.note = Object.assign(document.createElement('div'), { className: 'dd-note' }); this.note.setAttribute('role', 'status');
    this.host.append(this.ask, this.note);
    addEventListener('pointermove', (e) => { if (this.on) this.ptr = [e.clientX, e.clientY]; }, { passive: true });
    this.ask.addEventListener('click', (e) => { e.stopPropagation(); if (this.talking) this.hush(); else this.speak(); });
    this.ask.addEventListener('focus', () => { this.stay = 4; wake(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.talking && !$('dialog[open]')) this.hush(); });
    document.addEventListener('run:replay', () => this.hush());
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); (window.requestIdleCallback || setTimeout)(() => this.paint()); } }, { rootMargin: '1400px' }).observe(this.host);
  }
  paint() { if (!this.man && !lost) { this.man = portrait(innerWidth < 760 ? .6 : 1); wake(); } }
  speak() {
    this.host.classList.remove('calls'); this.hailed = true;
    const i = clamp(Math.round(this.goal), 0, 4), now = performance.now() / 1000, words = TALES[i].split(' '), h = document.createElement('b'), p = document.createElement('p'), more = document.createElement('small');
    h.textContent = $('.node-t', this.jobs[i]).textContent;
    words.forEach((w, n) => { const s = document.createElement('span'); s.textContent = w; s.style.setProperty('--n', n); p.append(s, ' '); });
    more.textContent = 'Pick another post below, and I will tell you about it.'; more.style.setProperty('--n', words.length + 4);
    this.note.replaceChildren(h, p, more);
    this.talking = true; this.said = i; this.stay = 6; this.since = now + .4; this.until = now + .9 + words.length * .09;
    this.host.classList.add('asked'); this.ask.setAttribute('aria-expanded', 'true');
    wake();
  }
  hush() {
    if (!this.talking) return;
    this.talking = false; this.stay = 3; this.until = -9;
    this.host.classList.remove('asked'); this.ask.setAttribute('aria-expanded', 'false');
    wake();
  }
  hail(t) { this.hailed = true; this.stay = 7; this.since = t + .9; this.until = t + 2.2; this.host.classList.add('calls'); }
  watch(dt, t) {
    const g = this.sage, b = this.pic, rate = (r) => 1 - Math.exp(-dt * r);
    this.lean = reduce ? +this.talking : clamp(this.lean + (this.talking ? dt : -dt) / 1.15);
    this.warm = reduce ? +this.hot : this.warm + (this.hot - this.warm) * rate(8); // his picture lights up under the pointer
    if (reduce) return;
    let u = 0, v = 0;
    if (this.ptr && b) { const r = this.host.getBoundingClientRect(); u = (this.ptr[0] - r.left - b.x - b.w / 2) / b.h; v = (this.ptr[1] - r.top - b.y - b.h * .4) / b.h; if (Math.hypot(u, v) < 1.05) this.stay = Math.max(this.stay, 3); }
    this.stay -= dt;
    const up = this.stay > 0 || this.talking;
    g.wake = clamp(g.wake + (up ? dt / .8 : -dt / 2.4));
    const yaw = up ? clamp(Math.atan(u / .9), -1, 1) : 0, pitch = up ? clamp(Math.atan(v / .9), -.55, .6) : 0;
    g.yaw += (yaw * .55 - g.yaw) * rate(4); g.pitch += (pitch * .5 - g.pitch) * rate(4);
    g.ex += (clamp(yaw - g.yaw, -.42, .42) - g.ex) * rate(16); g.ey += (clamp(pitch - g.pitch, -.22, .3) - g.ey) * rate(16);
    if (t > this.wink + .17) this.wink = t + 1.8 + Math.random() * 3.4;
    g.blink = t > this.wink ? Math.sin(Math.PI * clamp((t - this.wink) / .17)) : 0;
    const age = t - this.since;
    g.nod = age > 0 && age < 3 ? Math.sin(age * 6.5) * Math.exp(-age * 1.9) * .7 : 0;
    g.talk += ((t > this.since && t < this.until ? 1 : 0) - g.talk) * rate(9);
  }
  near(px) { return clamp(Math.round((px - this.W / 2) / this.pitch + (this.slim ? this.focus : 2)), 0, 4); }
  sized() {
    this.cv.width = this.w; this.cv.height = this.h;
    const a = this.nodes[0].getBoundingClientRect(), b = this.nodes[1].getBoundingClientRect();
    const stacked = Math.abs(a.top - b.top) > 4;
    this.slim = this.s.slim = stacked && this.W < 620; // phones follow the wizard from landing to landing
    this.pitch = this.slim ? Math.min(this.W * .74, 320) : stacked ? this.W / 5.3 : b.left - a.left;
    // Where the portrait goes when the view moves in, and the note beside it (under it on phones)
    const W = this.W, H = this.H, h = H * (this.slim ? .6 : .9), w = h * SIZE[0] / SIZE[1], nw = this.slim ? W - 32 : Math.min(25 * parseFloat(getComputedStyle(root).fontSize), W * .36), x = this.slim ? W / 2 : (W + nw + 40) / 2;
    this.close = { h, x, y: this.slim ? H * .33 : H * .5 };
    this.note.style.cssText = this.slim ? `left:16px;width:${nw}px;top:${H * .645}px` : `left:${x - w / 2 - 40 - nw}px;width:${nw}px;top:${H * .5}px`;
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
    else if (this.talking && this.goal !== this.said) this.speak();
  }
  step(dt, t) {
    this.watch(dt, t);
    const { s } = this, settle = (r) => 1 - Math.exp(-dt * r);
    if (this.open && this.gate < 1) this.gate = Math.min(1, this.gate + dt / 1.9);
    if (!this.hailed && !reduce && this.gate === 1 && this.man) this.hail(t);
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
    const wd = this.wand, on = !reduce && this.ptr && performance.now() < this.lit;
    if (on) { const r = this.host.getBoundingClientRect(), x = this.ptr[0] - r.left, y = this.ptr[1] - r.top, q = wd.a < .02 ? 1 : settle(11); wd.x += (x - wd.x) * q; wd.y += (y - wd.y) * q; }
    wd.a += ((on ? 1 : 0) - wd.a) * settle(on ? 5 : 2.2);
    return !reduce;
  }
  draw(t) {
    if (!dressed()) return;
    if (!this.scene) { this.scene = stairs.scene(upload); this.hang(); }
    const { w, h, k, s, pitch } = this, slim = this.slim, u = pitch / 5;
    const a = stairs.spot(slim), goal = this.close, far = 30 - a.z, e = ease(this.lean), big = goal.h * k / (SIZE[1] * a.k * pitch * k * 6 / far);
    const cam = this.scene.camera(w, h, { pitch: pitch * k, focus: slim ? this.focus : null, base: (slim ? 2.35 : 3.5) * u * k, dx: this.eye[0] * 2.6, dy: -this.eye[1] * 1.6, lean: { at: [a.x, a.y, a.z], to: [goal.x * k, h - goal.y * k], big, e } });
    const who = this.scene.path(this.focus), list = this.scene.list(t, s), g = this.gate, l = this.wand.a, aim = slim ? [stairs.X(this.focus), stairs.Y(this.focus) + 1, -1] : [0, 3.4, -1];
    const look = { mats: [...stairs.MATS, ...stairs.DOOR_MATS], lamp: [aim[0] - 34, aim[1] + 46, aim[2] + 48], aim, reach: slim ? 5.5 : 14.5, map: slim ? 1024 : 2048, soft: slim ? .007 : .0034, t, gain: dark() ? .72 : .95, light: [2.5, 2.14, 1.7].map((x) => x * (1 - .62 * l)), room: [.078, .07, .068], spot: slim ? 14 : 27, spotAt: [who[0] - 1, who[1] + 1.6, 0], pool: [a.x, a.y + .4, a.z + .4, 4.6 * a.k], poolC: [.9, .72, .5], vig: .5 };
    if (l > .01) { const z = 3.4, q = (30 - z) / cam.f; look.wand = { at: [cam.eye[0] + (this.wand.x * k - cam.cx) * q, cam.eye[1] + (h - this.wand.y * k - cam.cy) * q, z], r: 12.5, c: [4.3, 3.72, 2.95].map((x) => x * l) }; }
    show(w, h, cam, list, look);
    copy(this.ctx, w, h);
    this.portray(t, cam, a, far);
    if (g < 1) { // the great doors stand in front of everything, the portrait too
      const { vao, all, w: a1, h: b, z } = this.door, e1 = ease(g) * 1.95, x = cam.eye[0] + (w / 2 - cam.cx) * (30 - z) / cam.f, y = cam.eye[1] - cam.cy * (30 - z) / cam.f - .1;
      show(w, h, cam, [{ vao, part: all, W: M(T(x - a1, y, z), RY(-e1)), ghost: 1 }, { vao, part: all, W: M(T(x + a1, y, z), RY(e1), S(-1, 1, 1)), ghost: 1 }], look);
      this.ctx.drawImage(surface, 0, surface.height - h, w, h, 0, 0, w, h);
    }
    const age = (t - this.puff) / .8;
    if (age < 1 && !reduce) { const p = this.scene.path(s.at), q = 30 - p[2]; this.ctx.fillStyle = '#efe0c2'; burst(this.ctx, cam.cx + cam.f * (p[0] - cam.eye[0]) / q, h - cam.cy - cam.f * (p[1] + .8 - cam.eye[1]) / q, clamp(age), pitch * .34 * k, 12); }
  }
  // The picture itself is drawn on its own, with its own light, and laid over the hall
  portray(t, cam, a, far) {
    const { ctx: c, w, h, k } = this, q = cam.f / far * a.k, pw = Math.ceil((SIZE[0] + .1) * q), ph = Math.ceil((SIZE[1] + .1) * q), x = cam.cx + cam.f * (a.x - cam.eye[0]) / far - pw / 2, y = h - cam.cy - cam.f * (a.y - cam.eye[1]) / far - ph / 2;
    const b = this.pic = { x: x / k, y: y / k, w: pw / k, h: ph / k };
    this.ask.style.cssText = `width:${b.w.toFixed(1)}px;height:${b.h.toFixed(1)}px;transform:translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px)`;
    if (!this.man || x > w || x + pw < 0) return;
    const fine = clamp(Math.round(150 / q), 1, 4); // small: drawn larger and averaged down, so that the beard stays hair
    const u = clamp((this.wand.x - b.x - b.w / 2) / b.h, -1.6, 1.6), v = clamp((this.wand.y - b.y - b.h * .45) / b.h, -1.2, 1.2), near = this.wand.a * clamp(1.5 - Math.hypot(u, v) * .8), nap = 1 - ease(this.sage.wake), lamp = [-5.2 + nap * 1.6, 5.6 - nap * 3.4, 8.5].map((x, i) => mix(x, [u * 7.5, -v * 7, 7][i], near));
    this.man.draw(pw * fine, ph * fine, q * fine, reduce ? 3 : t, this.sage, { ex: this.eye[0] * 3.2, ey: -this.eye[1] * 2, gain: (dark() ? .74 : .84) * (1 + .3 * this.warm), lamp });
    c.save();
    c.shadowColor = 'rgb(0 0 0 / .7)'; c.shadowBlur = .3 * q; c.shadowOffsetX = .1 * q; c.shadowOffsetY = .16 * q;
    c.imageSmoothingQuality = 'high'; c.drawImage(surface, 0, surface.height - ph * fine, pw * fine, ph * fine, x, y, pw, ph);
    c.restore();
    c.fillStyle = '#d3b27a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `500 ${(.155 * q).toFixed(1)}px Newsreader, serif`;
    c.fillText('Albus Dumbledore', x + pw / 2, y + ph / 2 + 2.31 * q);
  }
}

/* ---------- the owl ---------- */
// js/map.js decides when and where it flies, by moving the host. This draws the bird to suit: it faces the way it
// goes, leans into the turn and beats harder when it climbs. Between flights nothing is drawn.
class Bird extends Stage {
  constructor(host) {
    super(host, 6e5);
    this.cv = this.canvas('owl-cv'); this.ctx = this.cv.getContext('2d');
    this.s = { beat: 0, glide: 0, way: 1, climb: 0, bank: 0, mail: true }; this.was = null; this.v = [0, 0];
    document.addEventListener('owl:fly', () => { this.was = null; this.on = true; wake(); });
    (window.requestIdleCallback || setTimeout)(() => this.build());
  }
  sized() { this.cv.width = this.w; this.cv.height = this.h; }
  build() { if (this.model || lost) return; const d = owl(); this.model = { ...d, vao: upload(d.geo) }; this.host.classList.add('real'); }
  step(dt) {
    const { s, v } = this, a = this.host.getAnimations()[0];
    if (!a || a.playState !== 'running') { this.flying = false; return false; }
    const t = Number(a.currentTime) || 0, m = new DOMMatrix(getComputedStyle(this.host).transform), now = [m.e, m.f], k = 1 - Math.exp(-dt * 5);
    if (this.was && dt > 0) for (let i = 0; i < 2; i++) v[i] += ((now[i] - this.was[i]) / dt - v[i]) * k;
    else { v[0] = 0; v[1] = 0; s.fresh = true; }
    this.was = now; this.flying = true;
    const way = clamp(v[0] / 90, -1, 1), up = clamp(-v[1] / 220, -1, 1);
    if (s.fresh && Math.abs(v[0]) > 20) { s.way = Math.sign(v[0]); s.fresh = false; }
    s.way += (way - s.way) * (1 - Math.exp(-dt * 3.2)); s.climb += (up * .3 - s.climb) * k; s.bank += (way * .1 - s.bank) * k;
    const calm = up < .25 && Math.sin(t / 1000 * 1.9 + 1) > .45 ? 1 : 0; // it rests on its wings now and then
    s.glide += (calm - s.glide) * (1 - Math.exp(-dt * 3.5)); s.beat += dt * (13 + 5 * Math.max(0, up)) * (1 - .8 * s.glide) * a.playbackRate;
    s.mail = !this.host.classList.contains('empty');
    return true;
  }
  draw() {
    if (!this.flying || !this.model || !dressed()) return;
    const { w, h, k } = this, fit = 1.2, fov = .42, dist = fit / Math.tan(fov / 2), c = this.ctx, night = dark();
    show(w, h, { eye: [0, 0, dist], V: look([0, 0, dist], [0, 0, 0]), P: persp(fov, w / h, .5, dist * 3) }, this.model.list(this.s).map((x) => ({ vao: this.model.vao, ...x })), { mats: PLUMAGE, lamp: [-4.2, 6.4, 6.6], reach: 1.9, map: 1024, soft: .012, light: [2.7, 2.4, 2], room: [.34, .31, .28], gain: night ? .78 : .95 });
    c.clearRect(0, 0, w, h); c.save();
    c.shadowColor = 'rgb(15 8 3 / .34)'; c.shadowBlur = 9 * k; c.shadowOffsetX = 7 * k; c.shadowOffsetY = 12 * k;
    c.drawImage(surface, 0, surface.height - h, w, h, 0, 0, w, h); c.restore();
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
  const post = $('.owl'); // only there when motion is welcome
  if (post) new Bird(post);
  const me = $('#me');
  if (me) { const jail = new Cell(me), early = () => setTimeout(() => jail.fetch(), 1200); if (document.readyState === 'complete') early(); else addEventListener('load', early, { once: true }); } // its stone is there before the reader is

  const hot = (n = 3200) => (st) => { st.pace = 2.6; st.s.hot = 1; clearTimeout(st.cool); st.cool = setTimeout(() => { st.pace = 1; st.s.hot = 0; }, n); };
  const swig = async (st) => { if (st.busy) return; st.busy = true; st.to.pop = 1; await sleep(250); st.to.tip = 1; st.to.fill = .3; wake(); await sleep(1100); st.to.tip = 0; wake(); await sleep(500); st.to.pop = 0; st.rate.fill = .8; st.to.fill = 1; wake(); await sleep(800); st.rate.fill = 3; st.busy = false; };
  const things = {
    hourglass: () => [relics.hourglass, { size: [.32, .45], state: { run: 1.5 }, click: (st) => { st.s.run = st.to.run = 9; st.turning = true; } }],
    broom: () => [relics.broom, { size: [.55, .3], pose: { roll: .5, yaw: -.3, fit: 1.5, wide: 2.16, x: -.14, y: -.1 }, click: hot(1600) }],
    flask: () => [relics.potion('cone', '#a3301f'), { head: 70, size: [.34, .45], click: swig }],
    wand: () => [relics.wand, { size: [1.4, .24], pose: { roll: -1.4, fit: .62, wide: 1.92 }, over: sparks, click: () => $('#wand')?.click() }],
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

  // The hourglass hops once by itself when its row comes into view, which shows that these things are loose
  if (hg && !reduce) new IntersectionObserver(([e], io) => { if (e.isIntersecting && !root.classList.contains('map-in')) { io.disconnect(); setTimeout(() => { if (!hg.held) { hg.toss(); wake(); } }, 900); } }, { threshold: 1 }).observe(hg.host);

  const box = $('.pods');
  if (box) {
    const bottles = $$('.flask').map((el, i) => { el.closest('.pod').style.setProperty('--liq', TINTS[i]); return new Relic(el, relics.potion(KINDS[i], TINTS[i]), { shelf: i + 1, size: [.33, .42], zoom: 1.06, head: 110, click: pour, state: { tip: 0, pop: 0 } }); });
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
