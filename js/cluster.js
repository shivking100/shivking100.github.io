// Animated "cluster" background: nodes linked by lines, gently pulled toward the pointer.
(() => {
  const canvas = document.getElementById('cluster');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = { x: -9999, y: -9999 };
  let w = 0, h = 0, nodes = [], raf = 0;

  const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.max(24, Math.min(90, Math.floor((w * h) / 22000)));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25,
      r: 1.4 + Math.random() * 1.6, p: Math.random() * Math.PI * 2,
    }));
  }

  function frame(t) {
    ctx.clearRect(0, 0, w, h);
    const a1 = color('--acc'), a2 = color('--acc2');
    if (!reduce) {
      for (const n of nodes) {
        n.x += n.vx; n.y += n.vy;
        const dx = mouse.x - n.x, dy = mouse.y - n.y, d = Math.hypot(dx, dy);
        if (d < 180 && d > 1) { n.x += (dx / d) * .35; n.y += (dy / d) * .35; }
        if (n.x < 0 || n.x > w) n.vx *= -1;
        if (n.y < 0 || n.y > h) n.vy *= -1;
      }
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = a2;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
        if (d < 140) {
          ctx.globalAlpha = (1 - d / 140) * .28;
          ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); ctx.stroke();
          if (!reduce && (i + j) % 6 === 0) {
            const f = ((t / 1800) + i * .17) % 1;
            ctx.globalAlpha = .9; ctx.fillStyle = a1;
            ctx.beginPath(); ctx.arc(nodes[i].x + (nodes[j].x - nodes[i].x) * f, nodes[i].y + (nodes[j].y - nodes[i].y) * f, 1.8, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }
    ctx.fillStyle = a1;
    for (const n of nodes) {
      ctx.globalAlpha = .75 * (reduce ? 1 : .6 + .4 * Math.sin(t / 900 + n.p));
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!reduce) raf = requestAnimationFrame(frame);
  }

  function start() { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }

  addEventListener('resize', () => { resize(); start(); });
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  document.addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
  document.addEventListener('visibilitychange', () => (document.hidden ? cancelAnimationFrame(raf) : start()));
  document.addEventListener('themechange', start);

  resize(); start();
})();
