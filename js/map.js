// The map layer: the unfolding opening, the floor plan with a wandering name, ink footprints that
// follow the reader down the page and through the jobs, an owl, and the cell door on the portrait. Decorative except for the
// plan's links, which are plain HTML and work without this file.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement, NS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const node = (tag, attrs = {}) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  };

  /* ---------- opening ---------- */
  const fold = $('.fold'), SKIP = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  let foldTimer = 0;
  const endFold = () => {
    clearTimeout(foldTimer);
    root.classList.remove('map-in');
    $('svg', fold)?.remove();
    SKIP.forEach((t) => removeEventListener(t, skip));
  };
  const skip = () => { root.classList.remove('late'); endFold(); }; // any input shows the page at once
  const playFold = () => {
    const src = $$('.plan svg.draw').find((s) => s.getClientRects().length);
    if (!fold || !src) return endFold();
    const ink = node('svg', { viewBox: src.getAttribute('viewBox') });
    ink.append(...$$('.l, .a, .room text:not(.yr)', src).map((p) => p.cloneNode(true)));
    fold.append(ink);
    foldTimer = setTimeout(endFold, 2750);
    SKIP.forEach((t) => addEventListener(t, skip, { passive: true }));
  };
  if (root.classList.contains('map-in')) playFold();
  $('#refold')?.addEventListener('click', () => {
    if (reduce) return;
    endFold();
    void root.offsetWidth; // restart the sheet's CSS animations
    root.classList.add('map-in');
    playFold();
  });

  /* ---------- walker: drops alternating prints along a line of points ---------- */
  function walker(layer, { size = 1, stride = 20, gap = 6, keep = 18, life = 2600, onMove } = {}) {
    const mk = () => { const p = node('use', { href: '#i-print', class: 'print', opacity: 0 }); layer.append(p); return p; };
    const pool = Array.from({ length: keep }, mk), rest = [mk(), mk()];
    let segs = [], total = 0, s = 0, target = 0, next = 0, side = 1, raf = 0, last = 0, speed = () => 180;
    const at = (d) => {
      const g = segs.find((q) => d <= q.end) || segs[segs.length - 1];
      const t = g.len ? (d - g.start) / g.len : 0;
      return { x: g.a[0] + (g.b[0] - g.a[0]) * t, y: g.a[1] + (g.b[1] - g.a[1]) * t, ang: Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]), hide: g.hide, g };
    };
    const place = (el, p, dir, sd) => {
      const ang = p.ang + (dir < 0 ? Math.PI : 0);
      const x = p.x - Math.sin(ang) * gap * sd, y = p.y + Math.cos(ang) * gap * sd;
      el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(ang * 180 / Math.PI + 90).toFixed(1)}) scale(${size * sd} ${size})`);
    };
    const step = (dir) => {
      const p = at(s);
      if (p.hide) return;
      const el = pool[next++ % keep];
      side = -side;
      place(el, p, dir, side);
      el.getAnimations().forEach((a) => a.cancel());
      el.animate([{ opacity: 0 }, { opacity: .8, offset: .05 }, { opacity: .6, offset: .55 }, { opacity: 0 }], { duration: life });
    };
    const stand = (dir) => {
      const p = at(s);
      rest.forEach((el, i) => { place(el, p, dir, i ? 1 : -1); el.setAttribute('opacity', p.hide ? 0 : .8); });
    };
    const frame = (t) => {
      const dt = Math.min(50, t - (last || t)) / 1000;
      last = t;
      const left = target - s, dir = Math.sign(left) || 1;
      let move = Math.min(Math.abs(left), speed(Math.abs(left)) * dt);
      while (move > 0) {
        const mark = dir > 0 ? (Math.floor(s / stride + 1e-6) + 1) * stride : (Math.ceil(s / stride - 1e-6) - 1) * stride;
        const d = Math.min(move, Math.abs(mark - s));
        s += dir * d; move -= d;
        if (Math.abs(mark - s) < 1e-3) step(dir);
        if (at(s).hide) { const g = at(s).g; s = dir > 0 ? Math.min(target, g.end + .01) : Math.max(target, g.start - .01); break; }
        if (d === 0) break;
      }
      onMove?.(at(s));
      if (Math.abs(target - s) < .5) { raf = 0; last = 0; stand(dir); return; }
      raf = requestAnimationFrame(frame);
    };
    return {
      line(pts, hides = []) {
        let d = 0;
        segs = pts.slice(1).map((b, i) => {
          const a = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), g = { a, b, len, start: d, end: d + len, hide: !!hides[i] };
          d += len;
          return g;
        });
        total = d;
      },
      jump(d) { s = target = Math.max(0, Math.min(total, d)); stand(1); onMove?.(at(s)); },
      to(d, sp) {
        target = Math.max(0, Math.min(total, d));
        if (sp) speed = sp;
        if (Math.abs(target - s) < .5) return;
        rest.forEach((el) => el.setAttribute('opacity', 0));
        if (!raf) raf = requestAnimationFrame(frame);
      },
      stop() { cancelAnimationFrame(raf); raf = 0; last = 0; },
      get pos() { return s; }, get end() { return total; }, get segs() { return segs; }, get busy() { return !!raf; },
    };
  }

  /* ---------- floor plan: a name that wanders, or walks to the room you point at ---------- */
  $$('.plan svg.draw').forEach((svg) => {
    const rooms = $$('.room', svg), axis = svg.dataset.axis, line = +svg.dataset.line;
    const spot = (r) => r.dataset.at.split(',').map(Number);
    const layer = node('g', { 'aria-hidden': 'true' }), ribbon = node('g', { class: 'ribbon' });
    const box = svg.viewBox.baseVal;
    const tag = node('g', { class: 'tag' });
    tag.append(node('path', { d: 'M0 0H122L114 12L122 24H0L8 12Z' }));
    const label = node('text', { x: 61, y: 17 });
    label.textContent = 'Sivnarayan Pal';
    tag.append(label);
    ribbon.append(tag);
    svg.append(layer, ribbon);
    const w = walker(layer, {
      size: .8, stride: 17, gap: 5, keep: 16, life: 2400,
      onMove: (p) => ribbon.setAttribute('transform', `translate(${Math.max(0, Math.min(box.width - 122, p.x - 61)).toFixed(1)} ${Math.max(0, p.y - 46).toFixed(1)})`),
    });
    let cur = 0, timer = 0, seen = false, held = false;
    const go = (i) => {
      if (i === cur) return;
      // Start from wherever the walker is standing, so a change of mind never jumps.
      const here = w.busy && w.segs.length ? null : spot(rooms[cur]);
      const g = w.segs.find((q) => w.pos <= q.end), t = g && g.len ? (w.pos - g.start) / g.len : 0;
      const a = here || [g.a[0] + (g.b[0] - g.a[0]) * t, g.a[1] + (g.b[1] - g.a[1]) * t], b = spot(rooms[i]);
      rooms[cur].classList.remove('here');
      rooms[i].classList.add('here');
      cur = i;
      w.stop();
      w.line(axis === 'x' ? [a, [a[0], line], [b[0], line], b] : [a, [line, a[1]], [line, b[1]], b]);
      w.jump(0);
      if (reduce) w.jump(w.end);
      else w.to(w.end, () => 210);
    };
    const wander = () => {
      clearTimeout(timer);
      if (reduce) return;
      timer = setTimeout(() => { if (seen && !held && !w.busy) go((cur + 1) % rooms.length); wander(); }, 2200);
    };
    const first = spot(rooms[0]);
    w.line([[first[0], first[1] + (axis === 'x' ? 20 : 0)], first]);
    w.jump(w.end);
    rooms[0].classList.add('here');
    rooms.forEach((r, i) => {
      ['pointerenter', 'focus'].forEach((t) => r.addEventListener(t, () => { held = true; go(i); }));
      ['pointerleave', 'blur'].forEach((t) => r.addEventListener(t, () => { held = false; }));
      if (r.getAttribute('href') === '#beyond') r.addEventListener('click', (e) => { e.preventDefault(); document.dispatchEvent(new Event('peek:open')); });
    });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wander(); else clearTimeout(timer); }, { threshold: .25 }).observe(svg);
  });

  /* ---------- footprints down the page: across each gap between sections, then along the margin ---------- */
  const main = $('#main'), wrap = $('#main > .wrap');
  if (main && wrap && !reduce) {
    const layer = node('svg', { id: 'trail', 'aria-hidden': 'true' });
    main.prepend(layer);
    const w = walker(layer, { size: 1.05, stride: 27, gap: 7, keep: 26, life: 4200 });
    let pts = [], placed = false;
    const lay = () => {
      if (main.hidden) return;
      const m = main.getBoundingClientRect(), cs = getComputedStyle(wrap), b = wrap.getBoundingClientRect();
      const l = b.left - m.left + parseFloat(cs.paddingLeft), r = b.right - m.left - parseFloat(cs.paddingRight);
      const wide = l >= 64, x = wide ? [l - 34, r + 34] : [l + 10, r - 10];
      const gaps = $$('#main section').slice(0, -1).map((s) => s.getBoundingClientRect().bottom - m.top - parseFloat(getComputedStyle(s).paddingBottom) * .42);
      const hides = [];
      let side = 0;
      pts = [[x[0], wide ? 120 : gaps[0]]];
      gaps.forEach((y) => { pts.push([x[side], y], [x[1 - side], y]); hides.push(!wide, false); side = 1 - side; });
      if (wide) { pts.push([x[side], m.height - 180]); hides.push(false); }
      w.line(pts, hides);
      placed = false;
      follow();
    };
    // The walker keeps to the reader's height; a crossing counts as done once it is well in view.
    const follow = () => {
      if (main.hidden || !w.segs.length) return;
      const y = scrollY - main.offsetTop + innerHeight * .62;
      let d = 0;
      for (const g of w.segs) {
        if (g.a[1] > y) break;
        d = g.b[1] <= y ? g.end : g.start + (y - g.a[1]);
      }
      if (!placed || Math.abs(d - w.pos) > innerHeight * 2.4) { w.stop(); w.jump(Math.max(0, d - 260)); placed = true; }
      w.to(d, (left) => Math.max(150, Math.min(1100, left * 1.5)));
    };
    addEventListener('scroll', follow, { passive: true });
    new ResizeObserver(lay).observe(main);
  }

  /* ---------- footprints through the jobs: walk to the open job, and along with a re-run ---------- */
  const jobsBox = $('.jobs');
  if (jobsBox) {
    const jobs = $$('.job', jobsBox), nodes = $$('.node', jobsBox);
    const layer = node('svg', { class: 'job-trail', 'aria-hidden': 'true' });
    jobsBox.append(layer);
    const w = walker(layer, { size: .78, stride: 19, gap: 5, keep: 22, life: 2600 });
    let stops = [], cur = Math.max(0, nodes.findIndex((n) => n.getAttribute('aria-expanded') === 'true')), placed = false;
    const lay = () => {
      const b = jobsBox.getBoundingClientRect(), r = nodes.map((n) => n.getBoundingClientRect());
      if (!b.width) return false; // hidden while Beyond is open
      const row = Math.abs(r[0].top - r[1].top) < 4;
      const pts = r.map((q) => (row ? [q.left - b.left + 14, q.top - b.top - 16] : [13, q.top - b.top + 24]));
      stops = pts.map((p) => (row ? p[0] - pts[0][0] : p[1] - pts[0][1]));
      w.line([pts[0], pts[pts.length - 1]]);
      return true;
    };
    const go = (i, jump) => {
      cur = i;
      if (!lay()) return;
      if (jump || reduce || !placed) { w.stop(); w.jump(stops[i]); placed = true; } else w.to(stops[i], (left) => Math.max(200, left * 3));
    };
    new MutationObserver((ms) => {
      if (ms.some((m) => m.attributeName === 'data-status')) {
        const run = jobs.findIndex((j) => j.dataset.status === 'running');
        if (run >= 0) go(run);
        else if (jobs.every((j) => j.dataset.status === 'queued')) go(0, true);
        return;
      }
      const open = nodes.findIndex((n) => n.getAttribute('aria-expanded') === 'true');
      if (open >= 0) go(open);
    }).observe(jobsBox, { subtree: true, attributes: true, attributeFilter: ['aria-expanded', 'data-status'] });
    new ResizeObserver(() => go(cur, !w.busy)).observe(jobsBox);
  }

  /* ---------- the owl: crosses the page now and then, and drops a letter at Contact ---------- */
  const letter = $('.letter');
  // Catch the owl for a letter. Every line is already on the page, so nothing is lost by missing it.
  const POST = ['FreedaGPT went from concept to a limited production beta.', 'I cut consulting implementation time by about 25%.',
    'Support tickets now open with the analysis attached.', 'I release services on Kubernetes with Argo CD.', 'I am open to new opportunities. Send an owl back!'];
  let post = 0;
  const readPost = () => document.dispatchEvent(new CustomEvent('site:toast', { detail: `Owl post ${post % POST.length + 1} of ${POST.length}\n${POST[post++ % POST.length]}` }));
  if (reduce) document.addEventListener('cluster:spawn', readPost); // no flight: hand over the letter

  if (main && letter && !reduce) {
    const wing = '<g class="wing"><path d="M80 34C94 14 116 8 134 15C130 21 132 24 127 28C127 33 121 33 118 37C113 38 110 41 105 42C98 46 88 48 80 46Z"/><path class="ln" d="M90 34C102 25 115 21 127 28M90 38C100 33 109 32 118 37M90 42C96 40 100 40 105 42"/></g>';
    const sky = document.createElement('div');
    sky.id = 'sky';
    sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = `<svg class="owl" viewBox="0 0 140 100">${wing}<g transform="matrix(-1 0 0 1 140 0)">${wing}</g>
      <path d="M65 62 62 76 70 72 78 76 75 62Z"/><path d="M58 32C56 48 61 62 70 67C79 62 84 48 82 32Z"/>
      <path class="ln" d="M65 45l2 3 2-3M71 45l2 3 2-3M68 51l2 3 2-3M65 57l2 2 2-2M71 57l2 2 2-2"/>
      <path d="M58 22 56 9 64 14Q70 12 76 14L84 9 82 22C85 33 77 38 70 38C63 38 55 33 58 22Z"/>
      <circle cx="64.6" cy="24" r="4.6"/><circle cx="75.4" cy="24" r="4.6"/><circle class="eye" cx="65" cy="24.4" r="2.2"/><circle class="eye" cx="75" cy="24.4" r="2.2"/><path d="M70 26l-2 4 2 3.500 2-3.500Z"/>
      <g class="mail"><path d="M54 74H86V95H54Z"/><path class="ln" d="M54 74 70 86 86 74"/><circle class="seal" cx="70" cy="86" r="3.200"/></g></svg>`;
    main.append(sky);
    const owl = $('.owl', sky);
    let flying = false, delivered = false;
    // Fly a smooth curve through `pts`, bobbing with the wing beats.
    const fly = (pts, duration) => {
      const N = 40, at = (t, k) => { // Catmull-Rom through the points
        const u = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(u)), f = u - i;
        const p = (j) => pts[Math.max(0, Math.min(pts.length - 1, j))][k];
        const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
        return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3);
      };
      const frames = Array.from({ length: N + 1 }, (_, i) => {
        const t = i / N, tilt = Math.max(-14, Math.min(14, (at(Math.min(1, t + .02), 0) - at(Math.max(0, t - .02), 0)) * .12));
        return { visibility: 'visible', transform: `translate(${at(t, 0).toFixed(1)}px,${(at(t, 1) + Math.sin(i * 1.35) * 5).toFixed(1)}px) rotate(${tilt.toFixed(1)}deg)` };
      });
      return owl.animate(frames, { duration }).finished;
    };
    const cross = async () => {
      if (flying || document.hidden || main.hidden) return;
      flying = true;
      const W = sky.clientWidth, o = owl.clientWidth, y = scrollY - main.offsetTop + innerHeight * (.2 + Math.random() * .25);
      const pts = [[-o - 20, y + 60], [W * .3, y - 20], [W * .62, y + 40], [W + 20, y - 90]];
      try { await fly(Math.random() < .5 ? pts : pts.map(([x, v]) => [W - o - x, v]), 6200); } finally { flying = false; }
    };
    const deliver = async () => {
      if (delivered) return;
      delivered = true;
      if (flying) owl.getAnimations().forEach((a) => a.finish());
      flying = true;
      const s = sky.getBoundingClientRect(), l = letter.getBoundingClientRect(), o = owl.clientWidth, h = o * 100 / 140;
      const x = l.left - s.left + l.width / 2 - o / 2, y = Math.max(0, l.top - s.top - h - 34);
      try {
        await fly([[-o - 20, y - 130], [x * .5, y - 50], [x, y]], 2300);
        owl.classList.add('empty');
        letter.classList.remove('await');
        letter.animate([{ transform: 'translateY(-62px) rotate(4deg)' }, { transform: 'translateY(-20px) rotate(-12deg)', offset: .5 }, { transform: 'none' }], { duration: 950, easing: 'cubic-bezier(.4,0,.6,1)' });
        await fly([[x, y], [x + (s.width - x) * .45, y - 70], [s.width + 20, y - 210]], 2100);
      } finally { flying = false; letter.classList.remove('await'); }
    };
    owl.addEventListener('pointerdown', () => {
      const flight = owl.getAnimations()[0];
      if (!flight || flight.playbackRate > 1) return;
      flight.playbackRate = 2; // startled
      readPost();
    });
    letter.classList.add('await');
    new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); deliver(); } }, { threshold: .5, rootMargin: '-120px 0px 0px' }).observe(letter);
    document.addEventListener('cluster:spawn', cross); // asked for from the terminal or the palette
    setTimeout(cross, 11000);
    setInterval(cross, 42000);
  }

  /* ---------- the cell ---------- */
  const me = $('#me'), door = $('#cell');
  door?.addEventListener('click', () => {
    const free = me.classList.toggle('free');
    door.textContent = free ? 'Lock it again' : 'Open the cell';
    $('.w-h', me).setAttribute('aria-label', free ? 'Released' : 'Wanted');
  });
  if (me && !reduce && matchMedia('(hover: hover)').matches) {
    const f = $('.me-f', me);
    f.addEventListener('pointermove', (e) => { // the photo sits deeper than the bars, so it moves against them
      const r = f.getBoundingClientRect();
      f.style.setProperty('--px', `${((.5 - (e.clientX - r.left) / r.width) * 14).toFixed(1)}px`);
      f.style.setProperty('--py', `${((.5 - (e.clientY - r.top) / r.height) * 10).toFixed(1)}px`);
    });
    f.addEventListener('pointerleave', () => ['--px', '--py'].forEach((p) => f.style.removeProperty(p)));
  }
})();
