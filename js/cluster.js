// Animated "cluster" background: nodes linked by lines, gently pulled toward the pointer.
// Clicking empty space (or a cluster:spawn event) schedules a pod; the newest 12 are kept.
(() => {
  const canvas = document.getElementById('cluster');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = { x: -9999, y: -9999 };
  const MAX_PODS = 12, LABEL_MS = 2600;
  let w = 0, h = 0, nodes = [], pods = [], raf = 0;

  const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.max(24, Math.min(90, Math.floor((w * h) / 22000)));
    pods.forEach((p) => { p.x = Math.min(p.x, w); p.y = Math.min(p.y, h); });
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25,
      r: 1.4 + Math.random() * 1.6, p: Math.random() * Math.PI * 2, kx: 0, ky: 0,
    })).concat(pods);
  }

  // Schedule a pod at (x, y): it joins the mesh and nudges nearby nodes outward.
  function spawn(x = w * (.15 + Math.random() * .7), y = h * (.2 + Math.random() * .6)) {
    const pod = {
      x, y, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25, r: 3.4, p: 0, kx: 0, ky: 0,
      born: performance.now(), name: `pod/web-${Math.random().toString(36).slice(2, 6)}`,
    };
    for (const n of nodes) {
      const dx = n.x - x, dy = n.y - y, d = Math.hypot(dx, dy);
      if (d > 1 && d < 160) { const f = 2.4 * (1 - d / 160); n.kx += (dx / d) * f; n.ky += (dy / d) * f; }
    }
    nodes.push(pod); pods.push(pod);
    if (pods.length > MAX_PODS) {
      const old = pods.shift(), i = nodes.indexOf(old);
      if (i >= 0) nodes.splice(i, 1);
    }
    document.dispatchEvent(new CustomEvent('cluster:spawned', { detail: pod.name }));
    start();
    if (reduce) setTimeout(start, LABEL_MS); // one more still frame to clear the label
  }

  function frame(t) {
    ctx.clearRect(0, 0, w, h);
    const a1 = color('--acc'), a2 = color('--acc2');
    if (!reduce) {
      for (const n of nodes) {
        n.x += n.vx + n.kx; n.y += n.vy + n.ky;
        n.kx *= .9; n.ky *= .9;
        const dx = mouse.x - n.x, dy = mouse.y - n.y, d = Math.hypot(dx, dy);
        if (d < 180 && d > 1) { n.x += (dx / d) * .35; n.y += (dy / d) * .35; }
        if (n.x < 0) { n.x = 0; n.vx = Math.abs(n.vx); } else if (n.x > w) { n.x = w; n.vx = -Math.abs(n.vx); }
        if (n.y < 0) { n.y = 0; n.vy = Math.abs(n.vy); } else if (n.y > h) { n.y = h; n.vy = -Math.abs(n.vy); }
      }
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = a2;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
        if (d < 140) {
          ctx.globalAlpha = (1 - d / 140) * .2;
          ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); ctx.stroke();
          if (!reduce && (i + j) % 6 === 0) {
            const f = ((t / 1800) + i * .17) % 1;
            ctx.globalAlpha = .9; ctx.fillStyle = a1;
            ctx.beginPath(); ctx.arc(nodes[i].x + (nodes[j].x - nodes[i].x) * f, nodes[i].y + (nodes[j].y - nodes[i].y) * f, 1.8, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }
    ctx.fillStyle = a2; // grey mesh; the accent marks only moving traffic and scheduled pods
    for (const n of nodes) {
      ctx.globalAlpha = .5 * (reduce ? 1 : .6 + .4 * Math.sin(t / 900 + n.p));
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
    }
    // Scheduled pods: a ring, a ripple when they land, and a short-lived name label
    if (pods.length) {
      const label = color('--acc-t');
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.strokeStyle = a1;
      for (const pod of pods) {
        const age = t - pod.born;
        ctx.globalAlpha = .8; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(pod.x, pod.y, pod.r + 3.5, 0, Math.PI * 2); ctx.stroke();
        if (!reduce && age < 900) {
          const k = age / 900;
          ctx.globalAlpha = 1 - k; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(pod.x, pod.y, pod.r + 30 * k, 0, Math.PI * 2); ctx.stroke();
        }
        if (age < LABEL_MS) {
          ctx.globalAlpha = reduce ? 1 : Math.min(1, (LABEL_MS - age) / 600);
          ctx.fillStyle = label;
          ctx.fillText(`${pod.name} · Running`, pod.x + 10, pod.y - 10);
        }
      }
      ctx.lineWidth = 1;
    }
    ctx.globalAlpha = 1;
    if (!reduce) raf = requestAnimationFrame(frame);
  }

  function start() { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }

  // "Empty space" = layout containers only, never text, controls or cards.
  const EMPTY = 'html, body, main, .wrap, section, .hero, .bento, .pods, .creds';
  document.addEventListener('click', (e) => {
    const el = e.target;
    if (e.button !== 0 || !(el instanceof Element) || !el.matches(EMPTY) || el.closest('.bar') || String(getSelection())) return;
    spawn(e.clientX, e.clientY);
  });
  document.addEventListener('cluster:spawn', (e) => spawn(e.detail?.x, e.detail?.y));

  addEventListener('resize', () => { resize(); start(); });
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  document.addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
  document.addEventListener('visibilitychange', () => (document.hidden ? cancelAnimationFrame(raf) : start()));
  document.addEventListener('themechange', start);

  resize(); start();
})();
