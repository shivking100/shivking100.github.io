// Tech-themed motion: deploy progress bar, workflow-run replay (also on demand), pod boot,
// text scramble, count-up stats, magnetic buttons, headline slide, line drawings, portrait, progress ring.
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
        await sleep(reduce ? 120 : 380);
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

  // 4. Scramble-decrypt text (elements with data-scramble)
  const GLYPHS = '01<>/{}#$%&*+=?';
  function scramble(el) {
    const final = el.textContent;
    if (reduce) return;
    el.setAttribute('aria-label', final);
    // Pin each word's width so glyph swaps cannot re-wrap the heading.
    el.textContent = '';
    const words = final.split(' ').map((w, i) => {
      if (i) el.appendChild(document.createTextNode(' '));
      const sp = document.createElement('span');
      sp.textContent = w;
      el.appendChild(sp);
      return sp;
    });
    const widths = words.map((sp) => sp.getBoundingClientRect().width);
    words.forEach((sp, i) => {
      sp.style.cssText = `display:inline-block;white-space:nowrap;width:${widths[i]}px`;
    });
    let frame = 0;
    const total = 28;
    const id = setInterval(() => {
      frame++;
      const keep = Math.floor((frame / total) * final.length);
      let pos = 0;
      words.forEach((sp, wi) => {
        const w = final.split(' ')[wi];
        sp.textContent = w.split('').map((c, i) =>
          pos + i < keep ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]).join('');
        pos += w.length + 1;
      });
      if (frame >= total) { clearInterval(id); el.textContent = final; }
    }, 40);
  }
  $$('[data-scramble]').forEach((el) => setTimeout(() => scramble(el), 350));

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

  // 8. Headlines slide in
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

  // 11. Portrait: scan once when first seen; tilts toward the pointer
  const me = $('#me');
  if (me && !reduce) {
    onceVisible(me, () => me.classList.add('scan'), 0.6);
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
