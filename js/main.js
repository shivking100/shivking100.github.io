(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = reduce ? 'auto' : 'smooth';
  const root = document.documentElement;

  // Theme toggle (persisted as "dark" | "light"). Where View Transitions exist, the new
  // theme is revealed as a circle growing out of the toggle button.
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (_) { /* storage blocked */ }
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  const tbtn = $('#theme');
  const applyTheme = (next) => {
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (_) { /* storage blocked */ }
    document.dispatchEvent(new Event('themechange'));
  };
  tbtn.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    if (reduce || typeof document.startViewTransition !== 'function') { applyTheme(next); return; }
    const r = tbtn.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('vt-run');
    const vt = document.startViewTransition(() => applyTheme(next));
    vt.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 600, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    }, () => { /* transition skipped (e.g. hidden tab): the theme is already applied */ });
    const done = () => root.classList.remove('vt-run');
    vt.finished.then(done, done);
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

  // Scroll reveals: CSS scroll-driven animations where supported, IntersectionObserver otherwise
  if (!reduce && CSS.supports('animation-timeline: view()')) root.classList.add('sd');
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: .12 });
    $$('.reveal').forEach((el) => io.observe(el));
  }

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
    // Other scripts (palette, terminal, skill filter) open a job with: run:open { id }
    document.addEventListener('run:open', (e) => {
      const n = nodes.find((x) => x.id === e.detail?.id);
      if (!n) return;
      show(n);
      n.scrollIntoView({ behavior: smooth, block: 'center' });
      n.focus({ preventScroll: true });
      n.classList.remove('flash');
      void n.offsetWidth; // restart the highlight animation
      n.classList.add('flash');
      setTimeout(() => n.classList.remove('flash'), 1400);
    });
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

  // Toast (also used by other scripts via the site:toast event) + keyboard shortcuts
  const toast = $('#toast');
  let tt;
  const say = (msg) => {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => toast.classList.remove('show'), 4200);
  };
  document.addEventListener('site:toast', (e) => { if (e.detail) say(String(e.detail)); });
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
