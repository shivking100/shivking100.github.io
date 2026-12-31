// Candle-lit background: floating candles at different depths, rising embers, and a soft light
// that follows the pointer. On the parchment (light) theme it is only drifting ink dust.
// Clicking empty space (or a cluster:spawn event) lights a candle there; the newest 12 are kept.
// An ember:burst event { x, y, n } throws sparks (js/fx.js uses it while the name is written).
(() => {
  const canvas = document.getElementById('cluster');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2, MAX_PODS = 12, MAX_SPARKS = 140, LABEL_MS = 2600, DRIFT = .16;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeOut = (p) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
  let w = 0, h = 0, raf = 0, last = 0, t0 = 0;
  let candles = [], embers = [], sparks = [], pods = [];
  let sy = scrollY; // eased scroll position
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, a: 0, ta: 0 }; // eased pointer and its light

  // Shapes are painted once and then stamped, so a frame is only a few dozen drawImage calls.
  const sprite = (sw, sh, draw) => {
    const c = document.createElement('canvas');
    c.width = sw * 2; c.height = sh * 2;
    const g = c.getContext('2d');
    g.scale(2, 2);
    draw(g);
    return c;
  };
  const glow = sprite(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgb(255 196 104 / .85)');
    r.addColorStop(.18, 'rgb(255 160 66 / .34)');
    r.addColorStop(.5, 'rgb(236 120 40 / .09)');
    r.addColorStop(1, 'rgb(220 100 30 / 0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const wax = sprite(16, 64, (g) => {
    const r = g.createLinearGradient(2, 0, 14, 0);
    r.addColorStop(0, '#8d7650'); r.addColorStop(.35, '#f3e4bd'); r.addColorStop(1, '#6f5836');
    g.fillStyle = r;
    g.beginPath(); g.roundRect(3, 6, 10, 57, 2); g.fill();
    g.beginPath(); g.roundRect(2, 6, 4, 17, 2); g.roundRect(9.5, 6, 4, 10, 2); g.fill(); // drips
    const lit = g.createLinearGradient(0, 4, 0, 40);
    lit.addColorStop(0, 'rgb(255 190 96 / .75)'); lit.addColorStop(1, 'rgb(40 20 10 / .45)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = lit; g.fillRect(0, 0, 16, 64);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#2a1a0e'; g.fillRect(7.5, 1, 1, 6); // wick
  });
  const flame = sprite(16, 30, (g) => {
    const r = g.createRadialGradient(8, 21, 1, 8, 17, 15);
    r.addColorStop(0, '#fffbe6'); r.addColorStop(.35, '#ffd772'); r.addColorStop(.75, '#ff9a34'); r.addColorStop(1, 'rgb(255 110 30 / 0)');
    g.fillStyle = r;
    g.beginPath(); g.moveTo(8, 0);
    g.bezierCurveTo(10, 8, 15, 14, 14, 21); g.bezierCurveTo(13.5, 27, 11, 29, 8, 29);
    g.bezierCurveTo(5, 29, 2.5, 27, 2, 21); g.bezierCurveTo(1, 14, 6, 8, 8, 0);
    g.fill();
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = clamp(Math.round((w * h) / 130000), 5, 12);
    // Bright candles hang in the side margins; only small faint ones pass behind the content.
    const wrap = document.querySelector('main .wrap') || document.querySelector('.wrap');
    const gutter = wrap ? wrap.getBoundingClientRect().left / w : 0;
    const roomy = gutter * w > 60;
    candles = Array.from({ length: n }, (_, i) => {
      const near = roomy && i % 3 !== 2;
      const side = rand(.2, .75) * gutter;
      return {
        x: near ? (i % 3 ? 1 - side : side) : (i + rand(.15, .85)) / n,
        y: (i + rand(.1, .9)) / n, z: near ? rand(.55, 1) : rand(.15, .4), near, p: rand(0, TAU), i,
      };
    }).sort((a, b) => a.z - b.z); // far ones first
    embers = Array.from({ length: clamp(Math.round((w * h) / 30000), 14, 44) }, () => ({
      x: Math.random() * w, y: Math.random() * h, z: rand(.3, 1), v: rand(.12, .42), p: rand(0, TAU), r: rand(.7, 1.7),
    }));
    pods.forEach((p) => { p.x = Math.min(p.x, w); });
  }

  function drawCandle(x, y, s, alpha, lit, t, p, light) {
    // Two out-of-step sines read as a flicker without looking random.
    const f = reduce ? 1 : 1 + .07 * Math.sin(t / 90 + p * 7) + .05 * Math.sin(t / 37 + p * 3);
    const lean = reduce ? 0 : .09 * Math.sin(t / 620 + p);
    if (!light) {
      const g = 190 * s * lit * f;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * .8;
      ctx.drawImage(glow, x - g / 2, y - 12 * s - g / 2, g, g);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = alpha;
    ctx.drawImage(wax, x - 8 * s, y - 3 * s, 16 * s, 64 * s);
    if (lit <= .01) return;
    ctx.save();
    ctx.translate(x, y + 1 * s);
    ctx.transform(1, 0, lean, 1, 0, 0);
    ctx.drawImage(flame, -7 * s, -26 * s * lit * f, 14 * s, 26 * s * lit * f);
    ctx.restore();
  }

  // Throw sparks from a point; they rise, sway and fade.
  function burst(x, y, n = 10, push = 1.6) {
    if (reduce) return;
    for (let i = 0; i < n; i++) {
      sparks.push({ x, y, vx: rand(-1, 1) * push, vy: rand(-1.5, .3) * push, life: 1, d: rand(.012, .028), r: rand(.8, 2) });
    }
    if (sparks.length > MAX_SPARKS) sparks.splice(0, sparks.length - MAX_SPARKS);
  }

  // Light a candle at (x, y). The name keeps the terminal's `deploy` and `scale` output working.
  function spawn(x = w * rand(.15, .85), y = h * rand(.2, .75)) {
    const pod = { x, y, s0: sy, p: rand(0, TAU), born: performance.now(), name: `pod/web-${Math.random().toString(36).slice(2, 6)}` };
    pods.push(pod);
    if (pods.length > MAX_PODS) pods.shift();
    burst(x, y - 14, 16);
    document.dispatchEvent(new CustomEvent('cluster:spawned', { detail: pod.name }));
    start();
    if (reduce) setTimeout(start, LABEL_MS); // one more still frame to clear the label
  }

  function dot(x, y, r, alpha, light) {
    ctx.globalAlpha = alpha;
    if (light) {
      ctx.fillStyle = '#6b2a18';
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    } else {
      ctx.drawImage(glow, x - r * 5, y - r * 5, r * 10, r * 10);
    }
  }

  function frame(t) {
    if (!reduce) raf = requestAnimationFrame(frame);
    if (root.classList.contains('peek')) return; // the second layout covers the canvas
    const k = Math.min(50, t - (last || t)) / 16.7; // frame-rate independent steps
    last = t; t0 = t0 || t;
    const light = root.dataset.theme === 'light';
    const gap = scrollY - sy;
    sy = reduce || Math.abs(gap) > h * 1.5 ? scrollY : sy + gap * Math.min(1, .12 * k);
    ptr.x += (ptr.tx - ptr.x) * Math.min(1, .07 * k);
    ptr.y += (ptr.ty - ptr.y) * Math.min(1, .07 * k);
    ptr.a += (ptr.ta - ptr.a) * Math.min(1, .05 * k);
    const ox = ptr.a * (ptr.x / w - .5) * -34, oy = ptr.a * (ptr.y / h - .5) * -22;
    ctx.clearRect(0, 0, w, h);

    if (!light) {
      if (ptr.a > .01) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .2 * ptr.a;
        ctx.drawImage(glow, ptr.x - 260, ptr.y - 260, 520, 520);
        ctx.globalCompositeOperation = 'source-over';
      }
      const span = h + 240;
      for (const c of candles) {
        const bob = reduce ? 0 : Math.sin(t / 2600 + c.p) * 9 * c.z;
        const y = ((((c.y * span - sy * DRIFT * c.z) % span) + span) % span) - 120 + bob + oy * c.z;
        const x = c.x * w + ox * c.z;
        const lit = reduce ? 1 : easeOut((t - t0 - 250 - c.i * 150) / 900);
        drawCandle(x, y, .4 + .7 * c.z, c.near ? .35 + .6 * c.z : w < 760 ? .1 : .2, lit, t, c.p, false);
      }
    }

    if (!light) ctx.globalCompositeOperation = 'lighter';
    for (const e of embers) {
      if (!reduce) {
        e.y -= e.v * k; e.x += Math.sin(t / 1700 + e.p) * .22 * k;
        if (e.y < -10) { e.y = h + 10; e.x = Math.random() * w; }
      }
      const tw = reduce ? 1 : .55 + .45 * Math.sin(t / 700 + e.p);
      dot(e.x + ox * e.z, e.y + oy * e.z, e.r, (light ? .22 : .6) * tw * e.z, light);
    }
    sparks = sparks.filter((s) => s.life > 0);
    for (const s of sparks) {
      s.x += s.vx * k; s.y += s.vy * k; s.vx *= .97; s.vy = s.vy * .97 - .018 * k; s.life -= s.d * k;
      dot(s.x, s.y, s.r, Math.max(0, s.life) * (light ? .6 : 1), light);
    }
    ctx.globalCompositeOperation = 'source-over';

    for (const pod of pods) {
      const age = t - pod.born, y = pod.y - (sy - pod.s0) * DRIFT * 2;
      drawCandle(pod.x, y, .85, .95, reduce ? 1 : easeOut(age / 700), t, pod.p, light);
      if (age < LABEL_MS) {
        ctx.globalAlpha = reduce ? 1 : Math.min(1, (LABEL_MS - age) / 600);
        ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillStyle = light ? '#7a2316' : '#e6c274';
        ctx.fillText(`${pod.name} · Running`, pod.x + 16, y - 12);
      }
    }
    ctx.globalAlpha = 1;
  }

  function start() { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(frame); }

  // "Empty space" = layout containers only, never text, controls or cards.
  const EMPTY = 'html, body, main, .wrap, section, .hero, .bento, .pods, .creds';
  document.addEventListener('click', (e) => {
    const el = e.target;
    if (e.button !== 0 || !(el instanceof Element) || !el.matches(EMPTY) || el.closest('.bar, .beyond') || String(getSelection())) return;
    spawn(e.clientX, e.clientY);
  });
  document.addEventListener('cluster:spawn', (e) => spawn(e.detail?.x, e.detail?.y));
  document.addEventListener('ember:burst', (e) => burst(e.detail.x, e.detail.y, e.detail.n, e.detail.push));

  addEventListener('resize', () => { resize(); start(); });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (!ptr.ta) { ptr.x = e.clientX; ptr.y = e.clientY; }
    ptr.tx = e.clientX; ptr.ty = e.clientY; ptr.ta = 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ptr.ta = 0; });
  document.addEventListener('visibilitychange', () => (document.hidden ? cancelAnimationFrame(raf) : start()));
  document.addEventListener('themechange', start);

  resize(); start();
})();
