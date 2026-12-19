// Tech-themed motion: deploy progress bar, pipeline packets and stage status, pod boot,
// text scramble, streamed RAG answer, count-up stats, magnetic buttons, heading glitch.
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
  const paintBar = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
  };
  addEventListener('scroll', paintBar, { passive: true });
  addEventListener('resize', paintBar);
  paintBar();

  // 2. Pipeline: moving packets and per-stage status (pending -> running -> passed)
  const pipe = $('.pipe');
  if (pipe && !reduce) {
    for (let i = 0; i < 2; i++) {
      const p = document.createElement('i');
      p.className = 'packet';
      p.style.animationDelay = `${i * -2.6}s`;
      pipe.appendChild(p);
    }
  }
  $$('.stage').forEach((stage) => {
    const k = $('.k', stage);
    const st = document.createElement('span');
    st.className = 'st pending';
    st.textContent = '○ pending';
    k.appendChild(st);
    let done = false;
    new MutationObserver(async () => {
      if (!stage.classList.contains('on') || done) return;
      done = true;
      if (reduce) { st.className = 'st passed'; st.textContent = '✓ passed'; return; }
      st.className = 'st running'; st.textContent = '◌ running';
      await sleep(900);
      st.className = 'st passed'; st.textContent = '✓ passed';
    }).observe(stage, { attributes: true, attributeFilter: ['class'] });
  });

  // 3. Pods boot: Pending -> ContainerCreating -> Running, staggered
  $$('.pod').forEach((pod, i) => {
    const s = $('header span:last-child', pod);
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

  // 5. Streamed RAG answer under the FreedaGPT flow (illustrative demo text)
  const stream = $('#stream');
  if (stream) {
    const q = 'Q  How do I handle a short-paid invoice?';
    const a = 'A  Match the remittance to the open invoice, flag the shortfall as a deduction, and route it for review.';
    const write = async (el, text, delay) => {
      for (let i = 1; i <= text.length; i++) { el.textContent = text.slice(0, i); await sleep(delay); }
    };
    const qEl = $('.q', stream), aEl = $('.ans', stream), meta = $('.meta', stream);
    if (reduce) { qEl.textContent = q; aEl.textContent = a; meta.textContent = '↳ answer grounded in retrieved sources'; }
    else {
      onceVisible(stream, async () => {
        for (;;) {
          qEl.textContent = ''; aEl.textContent = ''; meta.textContent = '';
          await write(qEl, q, 22);
          meta.textContent = '↳ searching vector store…';
          await sleep(900);
          meta.textContent = '↳ retrieved top matches · generating';
          await write(aEl, a, 18);
          await sleep(4500);
        }
      });
    }
  }

  // 6. Count-up numbers in the hero stats
  $$('.stats b').forEach((b) => {
    const m = b.textContent.match(/^(\D*)(\d+)(.*)$/);
    if (!m || reduce) return;
    const [, pre, num, post] = m, target = +num;
    b.textContent = `${pre}0${post}`;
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

  // 8. Heading glitch reveal
  $$('section h2').forEach((h) => {
    h.classList.add('hd');
    // Observe the unclipped label above the heading; a fully clipped target never intersects.
    const trigger = h.previousElementSibling || h.closest('section') || h;
    onceVisible(trigger, () => h.classList.add('in'), 0.6);
  });

  // 10. Pointer spotlight on cards, pipeline stages and pods
  if (!reduce && matchMedia('(hover: hover)').matches) {
    $$('.card, .stage, .pod').forEach((c) => c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', `${e.clientX - r.left}px`);
      c.style.setProperty('--my', `${e.clientY - r.top}px`);
    }));
  }

  // 11. Hero pods panel boots Pending -> ContainerCreating -> Running
  if (!reduce) {
    $$('.kpanel .ks').forEach(async (s, i) => {
      s.textContent = 'Pending';
      s.classList.add('boot');
      await sleep(900 + i * 260);
      s.textContent = 'ContainerCreating';
      await sleep(800);
      s.textContent = 'Running';
      s.classList.remove('boot');
    });
  }

  // 9. Smooth theme cross-fade: add class before the toggle handler runs
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#theme')) return;
    document.documentElement.classList.add('theming');
    setTimeout(() => document.documentElement.classList.remove('theming'), 500);
  }, true);
})();
