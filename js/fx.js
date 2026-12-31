// Motion: scroll progress bar, workflow-run replay (also on demand), pod boot, entrance sparks,
// count-up stats, magnetic buttons, written headlines, line drawings, card tilt, portrait, progress ring.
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

  // 3. Pods boot: Pending -> ContainerCreating -> Running, staggered
  $$('.pod').forEach((pod, i) => {
    const s = $('.pod-st', pod);
    if (!s || reduce) return;
    s.textContent = 'Pending';
    s.classList.add('boot');
    onceVisible(pod, async () => {
      await sleep(i * 160);
      s.textContent = 'ContainerCreating';
      await sleep(900);
      s.textContent = 'Running';
      s.classList.remove('boot');
    }, 0.4);
  });

  // 4. Entrance: throw embers off the edge of the name while CSS writes it, then drop html.intro
  //    so the entrance does not play again when the page returns from the Beyond layout.
  const root = document.documentElement, name = $('h1 em');
  if (reduce || !name) root.classList.remove('intro');
  else {
    const write = name.getAnimations().find((a) => a.animationName === 'write');
    let next = 0;
    const spark = (t) => {
      const p = write?.effect.getComputedTiming().progress;
      if (p == null || p >= 1) return;
      if (t > next && write.currentTime > 300) {
        next = t + 45;
        const r = name.getBoundingClientRect();
        document.dispatchEvent(new CustomEvent('ember:burst', {
          detail: { x: r.left + r.width * Math.min(1, p * 1.05), y: r.top + r.height * (.3 + Math.random() * .45), n: 2, push: 1.1 },
        }));
      }
      requestAnimationFrame(spark);
    };
    if (scrollY < innerHeight / 2) requestAnimationFrame(spark);
    setTimeout(() => root.classList.remove('intro'), 3800);
  }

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

  // 7. Magnetic buttons
  if (!reduce && matchMedia('(hover: hover)').matches) {
    $$('.btn').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .15}px,${(e.clientY - r.top - r.height / 2) * .25 - 2}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }

  // 5. Line drawings sketch themselves the first time they are seen
  $$('.draw').forEach((d) => onceVisible(d, () => d.classList.add('in'), 0.35));

  // 8. Headlines are written in
  $$('section h2').forEach((h) => {
    h.classList.add('hd');
    // Observe the unclipped label above the heading; a fully clipped target never intersects.
    const trigger = h.previousElementSibling || h.closest('section') || h;
    onceVisible(trigger, () => h.classList.add('in'), 0.6);
  });

  // 10. Pointer spotlight on pods and credential cards
  if (!reduce && matchMedia('(hover: hover)').matches) {
    $$('.pod, .cred').forEach((c) => c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', `${e.clientX - r.left}px`);
      c.style.setProperty('--my', `${e.clientY - r.top}px`);
    }));
  }

  // 13. Project cards tilt toward the pointer and catch the light
  if (!reduce && matchMedia('(hover: hover)').matches) {
    $$('.tile').forEach((c) => {
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        const deg = r.width > 800 ? 2.5 : 5; // wide cards need less angle for the same depth
        c.classList.add('lit');
        c.style.setProperty('--gx', `${x * 100}%`);
        c.style.setProperty('--gy', `${y * 100}%`);
        c.style.setProperty('--ry', `${(x - .5) * deg}deg`);
        c.style.setProperty('--rx', `${(.5 - y) * deg}deg`);
      });
      c.addEventListener('pointerleave', () => {
        c.classList.remove('lit');
        ['--rx', '--ry'].forEach((p) => c.style.removeProperty(p));
      });
    });
  }

  // 14. Pause endless loops in sections that are off screen
  const seen = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('off', !e.isIntersecting)));
  $$('#main section').forEach((s) => seen.observe(s));

  // 11. Portrait tilts toward the pointer
  const me = $('#me');
  if (me && !reduce) {
    if (matchMedia('(hover: hover)').matches) {
      me.addEventListener('pointermove', (e) => {
        const r = me.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        me.style.setProperty('--ry', `${((x / r.width) - .5) * 16}deg`);
        me.style.setProperty('--rx', `${(.5 - (y / r.height)) * 16}deg`);
      });
      me.addEventListener('pointerleave', () => ['--rx', '--ry'].forEach((p) => me.style.removeProperty(p)));
    }
  }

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
