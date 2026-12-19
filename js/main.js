(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Theme toggle (persisted as "dark" | "light")
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (_) { /* storage blocked */ }
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  const tbtn = $('#theme');
  const paintBtn = () => { tbtn.textContent = root.dataset.theme === 'light' ? '☾' : '☀'; };
  paintBtn();
  tbtn.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (_) { /* storage blocked */ }
    paintBtn();
    document.dispatchEvent(new Event('themechange'));
  });

  // Typing line in the hero terminal
  const typed = $('#typed');
  const cmd = 'kubectl rollout status deploy/sivnarayan';
  if (reduce) typed.textContent = cmd;
  else {
    let i = 0;
    const tick = () => { typed.textContent = cmd.slice(0, ++i); if (i < cmd.length) setTimeout(tick, 45); };
    setTimeout(tick, 500);
  }

  // Scroll reveals
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .12 });
  $$('.reveal').forEach((el) => io.observe(el));

  // Pipeline: light up stages and grow the track as you scroll
  const pipe = $('.pipe'), fill = $('.pipe .fill'), stages = $$('.stage');
  function pipeScroll() {
    const r = pipe.getBoundingClientRect(), mid = innerHeight * .6;
    fill.style.height = Math.max(0, Math.min(r.height - 12, mid - r.top)) + 'px';
    stages.forEach((s) => s.classList.toggle('on', s.getBoundingClientRect().top < mid));
  }
  addEventListener('scroll', pipeScroll, { passive: true });
  addEventListener('resize', pipeScroll);
  pipeScroll();

  // Card tilt toward the pointer
  if (!reduce && matchMedia('(hover: hover)').matches) {
    $$('.card').forEach((c) => {
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        c.style.transform = `perspective(700px) rotateY(${x * 7}deg) rotateX(${-y * 7}deg)`;
      });
      c.addEventListener('pointerleave', () => { c.style.transform = ''; });
    });
  }

  // FreedaGPT RAG flow animation
  const flow = $$('.rag .n');
  if (flow.length) {
    let k = 0;
    const step = () => { flow.forEach((n, i) => n.classList.toggle('hot', i === k)); k = (k + 1) % flow.length; };
    step();
    if (!reduce) setInterval(step, 1100);
  }

  // Toast + shortcuts
  const toast = $('#toast');
  let tt;
  const say = (msg) => {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => toast.classList.remove('show'), 4200);
  };
  let buf = '';
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /input|textarea/i.test(e.target.tagName)) return;
    if (e.key === 'r' || e.key === 'R') {
      const a = document.createElement('a');
      a.href = 'resume.pdf'; a.download = 'Sivnarayan_Pal_Resume.pdf'; a.click();
      say('Downloading résumé…');
      buf = '';
      return;
    }
    buf = (buf + e.key.toLowerCase()).slice(-7);
    if (buf === 'kubectl') {
      say('$ kubectl get pods\nNAME            READY   STATUS\nportfolio-7d9f  1/1     Running\nfreedagpt-beta  1/1     Running');
      buf = '';
    }
  });

  $('#y').textContent = new Date().getFullYear();
})();
