// Motion: scroll progress bar, workflow-run replay (also on demand), pod boot, page entrance,
// count-up stats, headlines, line drawings, progress ring. Also the dateline and pod events.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Run `fn` once when `el` first scrolls into view.
  function onceVisible(el, fn, threshold = 0.3) {
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
    }, { threshold });
    io.observe(el);
  }

  // 1. Deploy progress bar fixed to the top of the viewport
  const bar = document.createElement('div');
  bar.id = 'deploy-bar';
  bar.setAttribute('aria-hidden', 'true');
  document.body.prepend(bar);
  if (!document.documentElement.classList.contains('sd')) {
    const paintBar = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    };
    addEventListener('scroll', paintBar, { passive: true });
    addEventListener('resize', paintBar);
    paintBar();
  }

  // 2. Workflow run: replay the jobs queued -> running -> passed when the run first scrolls
  //    into view, and again on demand (Re-run button, palette, terminal via run:replay).
  const run = $('#run');
  if (run) {
    const jobs = $$('.job', run);
    const finals = jobs.map((j) => j.dataset.status);
    const rerun = $('#rerun');
    let busy = false;
    const replay = async () => {
      if (busy) return;
      busy = true;
      rerun?.setAttribute('aria-disabled', 'true');
      jobs.forEach((j) => { j.dataset.status = 'queued'; });
      await sleep(reduce ? 0 : 250);
      for (let i = 0; i < jobs.length; i++) {
        jobs[i].dataset.status = 'running';
        if (finals[i] === 'running') break;
        await sleep(reduce ? 120 : 620); // matches the inked line in css/style.css
        jobs[i].dataset.status = finals[i];
      }
      rerun?.removeAttribute('aria-disabled');
      busy = false;
    };
    if (!reduce && run.getBoundingClientRect().top > innerHeight) {
      jobs.forEach((j) => { j.dataset.status = 'queued'; });
      onceVisible(run, replay, 0.3);
    }
    rerun?.addEventListener('click', replay);
    document.addEventListener('run:replay', replay);
  }

  // 3. Spellbook pages wake: Asleep -> Waking -> Ready, staggered
  $$('.pod').forEach((pod, i) => {
    const s = $('.pod-st', pod);
    if (!s || reduce) return;
    s.textContent = 'Asleep';
    s.classList.add('boot');
    onceVisible(pod, async () => {
      await sleep(i * 160);
      s.textContent = 'Waking';
      await sleep(900);
      s.textContent = 'Ready';
      s.classList.remove('boot');
    }, 0.4);
  });

  // 4. Entrance plays once: drop html.intro when it is over so returning from Beyond does not repeat it
  const root = document.documentElement;
  if (reduce) root.classList.remove('intro');
  else if (!root.classList.contains('shut')) setTimeout(() => root.classList.remove('intro'), 3400); // js/map.js does it when the map opens

  // Dateline, and the small wordmark that appears once the nameplate has scrolled away
  const folio = $('#folio-date'), page = $('.page');
  if (folio) folio.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  // The header is see-through while the night sky, not the paper, is behind it (`over`), and leaves its
  // small name out while the big one is on show (`plate`)
  if (page) {
    const head = () => {
      const { top, bottom } = page.getBoundingClientRect();
      root.classList.toggle('over', top > 40 || bottom < 34);
      root.classList.toggle('plate', top > innerHeight * .24);
    };
    addEventListener('scroll', head, { passive: true });
    addEventListener('resize', head);
    head();
  }

  // The terminal and palette ask for an owl (js/map.js flies it); confirm for the terminal
  document.addEventListener('cluster:spawn', () => {
    document.dispatchEvent(new CustomEvent('cluster:spawned', { detail: 'an owl has left the tower' }));
  });

  // 6. Count-up numbers in the hero stats
  $$('.stats b').forEach((b) => {
    const m = b.textContent.match(/^(\D*)(\d+)(.*)$/);
    if (!m || reduce) return;
    const [, pre, num, post] = m, target = +num;
    // Zero it only after every deferred script has run: js/console.js indexes this text.
    document.addEventListener('DOMContentLoaded', () => { b.textContent = `${pre}0${post}`; }, { once: true });
    onceVisible(b, () => {
      const t0 = performance.now();
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / 1200);
        b.textContent = `${pre}${Math.round(target * (1 - Math.pow(1 - p, 3)))}${post}`;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, 0.6);
  });

  // 5. Line drawings sketch themselves the first time they are seen
  $$('.draw').forEach((d) => onceVisible(d, () => d.classList.add('in'), 0.35));

  // 8. Headlines are pressed in
  $$('section h2').forEach((h) => {
    h.classList.add('hd');
    // Observe the unclipped label above the heading; a fully clipped target never intersects.
    const trigger = h.previousElementSibling || h.closest('section') || h;
    onceVisible(trigger, () => h.classList.add('in'), 0.6);
  });

  // 14. Pause endless loops in sections that are off screen
  const seen = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('off', !e.isIntersecting)));
  $$('#main section').forEach((s) => seen.observe(s));

  // 12. Scroll progress ring that doubles as a back-to-top button
  const hero = $('#top');
  if (hero) {
    const top = document.createElement('button');
    top.id = 'totop';
    top.type = 'button';
    top.setAttribute('aria-label', 'Back to top');
    top.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle class="r" cx="24" cy="24" r="21" pathLength="1"/><path d="m18 26 6-6 6 6"/></svg>';
    document.body.append(top);
    new IntersectionObserver(([e]) => top.classList.toggle('on', !e.isIntersecting)).observe(hero);
    top.addEventListener('click', () => {
      scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      const h = $('h1', hero); // the button is about to hide, so hand focus to the page heading
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    });
    if (!document.documentElement.classList.contains('sd')) {
      const ring = $('.r', top);
      const paintRing = () => {
        const max = document.documentElement.scrollHeight - innerHeight;
        ring.style.strokeDashoffset = String(1 - (max > 0 ? Math.min(1, scrollY / max) : 0));
      };
      addEventListener('scroll', paintRing, { passive: true });
      addEventListener('resize', paintRing);
      paintRing();
    }
  }

  // 9. Smooth theme cross-fade where the View Transitions reveal (main.js) is not used
  if (typeof document.startViewTransition !== 'function' || reduce) document.addEventListener('click', (e) => {
    if (!e.target.closest('#theme')) return;
    document.documentElement.classList.add('theming');
    setTimeout(() => document.documentElement.classList.remove('theming'), 500);
  }, true);
})();
