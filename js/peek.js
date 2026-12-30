// "Beyond code": a second layout (playlist, music taste, photography) that replaces the work
// layout when the header button is pressed. The swap runs inside a View Transition (a sheet of
// newspaper unrolling down the page, and rolling back up on close); without that API, or with
// reduced motion, it is instant.
// The content is static HTML in #beyond. This file toggles it, keeps the browser Back button
// in step, and drives the photo viewer. Other scripts use the events peek:open and peek:close.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const btn = $('#peek'), view = $('#beyond'), main = $('#main'), heading = $('#beyond-h');
  if (!btn || !view || !main) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let open = false, running = null, lastY = 0;
  let waiters = []; // resolved once a Back-button close has finished
  let closing = null; // a history.back() close that is still in flight
  let opening = null; // an open that is still waiting for the newspaper fonts
  const dateEl = $('#np-date');

  // The masthead and body fonts are only used by this layout, so they load on first intent.
  // Waiting is capped so a slow connection never blocks the swap.
  const warm = () => {
    if (!document.fonts) return Promise.resolve();
    const loads = ['700 1em UnifrakturCook', '1em "IM Fell English"'].map((f) => document.fonts.load(f, 'Aa').catch(() => []));
    return Promise.race([Promise.all(loads), new Promise((resolve) => setTimeout(resolve, 600))]);
  };
  ['pointerenter', 'focus', 'touchstart'].forEach((t) => btn.addEventListener(t, warm, { once: true, passive: true }));

  const swap = (want) => {
    open = want;
    if (want) {
      lastY = scrollY;
      if (dateEl) {
        const d = new Date();
        dateEl.textContent = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        dateEl.dateTime = d.toISOString().slice(0, 10);
      }
    }
    main.hidden = want;
    view.hidden = !want;
    root.classList.toggle('peek', want);
    btn.setAttribute('aria-pressed', String(want));
    $('.skip')?.setAttribute('href', want ? '#beyond' : '#main'); // the visible <main> is the skip target
    view.classList.remove('in');
    if (want) { void view.offsetWidth; view.classList.add('in'); } // restart the entrance animation
    scrollTo({ top: want ? 0 : lastY, behavior: 'instant' });
  };

  // Runs one swap at a time; a request made mid-transition waits for the running one.
  const go = (want, origin = btn) => {
    if (running) return running.then(() => go(want, origin));
    if (want === open) return Promise.resolve();
    const focusAfter = () => (want ? heading : btn)?.focus({ preventScroll: true });
    if (reduce || typeof document.startViewTransition !== 'function') {
      swap(want);
      focusAfter();
      return Promise.resolve();
    }
    root.classList.add('vt-run');
    const vt = document.startViewTransition(() => swap(want));
    vt.ready.then(() => {
      // Open: the newspaper unrolls from the top. Close: the work page is pulled up from the bottom.
      root.animate(
        { clipPath: want ? ['inset(0 0 100% 0)', 'inset(0 0 0 0)'] : ['inset(100% 0 0 0)', 'inset(0 0 0 0)'] },
        { duration: 950, easing: 'cubic-bezier(.55, 0, .15, 1)', pseudoElement: '::view-transition-new(root)' },
      );
      // The page underneath scorches and darkens while the paper covers it.
      root.animate(
        { filter: ['none', 'sepia(1) brightness(.45)'] },
        { duration: 950, easing: 'ease-in', fill: 'forwards', pseudoElement: '::view-transition-old(root)' },
      );
    }, () => { /* transition skipped (for example a hidden tab): the swap still ran */ });
    const settle = () => { root.classList.remove('vt-run'); running = null; focusAfter(); };
    running = vt.finished.then(settle, settle);
    return running;
  };

  const wantsPeek = () => location.hash === '#beyond';
  const openPeek = (origin) => {
    if (open) return Promise.resolve();
    if (opening) return opening;
    opening = warm().then(() => {
      opening = null;
      try { history.pushState({ peek: 1 }, '', '#beyond'); } catch (_) { /* history blocked: Back will not close it */ }
      return go(true, origin);
    });
    return opening;
  };
  // Closing through history.back() keeps the Back button honest; popstate then runs the swap.
  const closePeek = () => {
    if (closing) return closing; // a second request must not step back twice
    if (!open && !running) return Promise.resolve();
    if (history.state && history.state.peek) {
      closing = new Promise((resolve) => { waiters.push(resolve); history.back(); });
      return closing;
    }
    if (wantsPeek()) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (_) { /* history blocked */ }
    }
    return go(false);
  };

  addEventListener('popstate', () => {
    go(wantsPeek()).then(() => { closing = null; waiters.splice(0).forEach((resolve) => resolve()); });
  });
  if (wantsPeek()) swap(true); // opened from a shared #beyond link: no animation

  btn.addEventListener('click', () => (open ? closePeek() : openPeek(btn)));
  $('#peek-back')?.addEventListener('click', () => closePeek());
  document.addEventListener('peek:open', () => openPeek(btn));
  document.addEventListener('peek:close', (e) => { closePeek().then(() => e.detail?.after?.()); });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open || e.defaultPrevented || $('dialog[open]')) return;
    closePeek();
  });

  // Header links point at sections that are hidden while this layout is showing: go back first.
  $('.bar')?.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || !open) return;
    e.preventDefault();
    const id = a.getAttribute('href').slice(1);
    closePeek().then(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  });

  /* ---------- photo viewer ---------- */
  const lb = $('#lightbox'), shots = $$('.shot');
  if (!lb || !shots.length) return;
  const art = $('.lb-art', lb), cap = $('#lb-cap'), count = $('#lb-count');
  let cur = 0;
  const lbShow = (i) => {
    cur = (i + shots.length) % shots.length;
    const s = shots[cur], m = $('img, .shot-art', s);
    let node;
    if (m.tagName === 'IMG') { // a real photo: show the full-size file when data-full is set
      node = new Image();
      node.src = s.dataset.full || m.currentSrc || m.src;
      node.alt = m.alt;
    } else { // sample frame: show a larger copy of the drawing
      node = m.cloneNode(true);
      node.removeAttribute('class');
    }
    art.replaceChildren(node);
    cap.textContent = s.dataset.cap || '';
    count.textContent = `${cur + 1} / ${shots.length}`;
  };
  shots.forEach((s, i) => s.addEventListener('click', () => { lbShow(i); lb.showModal(); }));
  $('#lb-prev')?.addEventListener('click', () => lbShow(cur - 1));
  $('#lb-next')?.addEventListener('click', () => lbShow(cur + 1));
  $('#lb-x')?.addEventListener('click', () => lb.close());
  lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); }); // backdrop
  lb.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); lbShow(cur + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); lbShow(cur - 1); }
  });
})();
