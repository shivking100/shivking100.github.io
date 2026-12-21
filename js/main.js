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

  // Phone menu: close the popover once a section is chosen
  const nav = $('#nav');
  const canPopover = nav && typeof nav.hidePopover === 'function' && CSS.supports('selector(:popover-open)');
  if (canPopover) {
    nav.addEventListener('click', (e) => {
      if (e.target.closest('a') && nav.matches(':popover-open')) nav.hidePopover();
    });
  }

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

  // Experience: workflow jobs form an exclusive disclosure group.
  // Row layout (wide screens) always keeps one log open; the stacked layout can collapse all.
  const jobs = $('.jobs');
  if (jobs) {
    const nodes = $$('.node', jobs);
    const logOf = (n) => document.getElementById(n.getAttribute('aria-controls'));
    const isRow = () => getComputedStyle(jobs).gridTemplateColumns.trim().split(/\s+/).length > 1;
    const show = (node) => nodes.forEach((n) => {
      const on = n === node;
      n.setAttribute('aria-expanded', String(on));
      logOf(n).hidden = !on;
    });
    nodes.forEach((n) => n.addEventListener('click', () => {
      if (n.getAttribute('aria-expanded') !== 'true') { show(n); return; }
      if (isRow()) return;
      n.setAttribute('aria-expanded', 'false');
      logOf(n).hidden = true;
    }));
    jobs.addEventListener('keydown', (e) => {
      const i = nodes.indexOf(document.activeElement);
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (i < 0 || (!step && e.key !== 'Home' && e.key !== 'End')) return;
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? nodes.length - 1 : (i + step + nodes.length) % nodes.length;
      nodes[j].focus();
    });
    show(nodes[nodes.length - 1]); // current role open by default
  }

  // Live duration for the current role ("since 2026-01" -> "1y"), LinkedIn-style inclusive months
  $$('[data-since]').forEach((el) => {
    const [y, m] = el.dataset.since.split('-').map(Number);
    if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return;
    const now = new Date();
    const months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m) + 1;
    if (months < 1) return;
    const yy = Math.floor(months / 12), mm = months % 12;
    el.textContent = [yy ? `${yy}y` : '', mm ? `${mm}m` : ''].filter(Boolean).join(' ');
  });

  // Card tilt toward the pointer
  if (!reduce && matchMedia('(hover: hover)').matches) {
    $$('.card').forEach((c) => {
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        c.style.transform = `perspective(900px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg)`;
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
    if (e.metaKey || e.ctrlKey || e.altKey || /input|textarea|select/i.test(e.target.tagName)) return;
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
