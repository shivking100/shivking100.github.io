// The wand: pick it up, then draw a shape anywhere to cast a spell (or press the spell's button).
// Shapes are matched in the browser by comparing the stroke with a few templates; nothing is sent anywhere.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
  const show = (id) => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  // Most spells act on the work page, so leave Beyond first if it is open.
  const onMain = (fn) => (root.classList.contains('peek') ? emit('peek:close', { after: fn }) : fn());

  const ring = Array.from({ length: 33 }, (_, i) => [50 + 46 * Math.sin(i * Math.PI / 16), 50 - 46 * Math.cos(i * Math.PI / 16)]);
  const SPELLS = [
    { shape: ring, icon: 'M12 3a9 9 0 1 1-.1 0', name: () => (root.dataset.theme === 'light' ? 'Nox' : 'Lumos'), label: 'Lumos', does: 'light or dark', loop: true, cast: () => $('#theme')?.click() },
    { shape: [[5, 5], [95, 5], [5, 95], [95, 95]], icon: 'M4 5h16L4 19h16', label: 'Alohomora', does: 'opens the cell', cast: () => onMain(() => { show('me'); $('#cell')?.click(); }) },
    { shape: [[5, 5], [50, 95], [95, 5]], icon: 'M4 5l8 14 8-14', label: 'Owl post', does: 'calls the owl', cast: () => onMain(() => emit('cluster:spawn')) },
    { shape: [[88, 14], [62, 3], [30, 6], [16, 24], [30, 43], [66, 55], [84, 74], [68, 94], [36, 98], [10, 85]], icon: 'M18 7c-2-4-12-4-12 1 0 5 12 3 12 8 0 5-10 5-12 1', label: 'Turn back time', does: 'replays my career', cast: () => onMain(() => { show('run'); emit('run:replay'); }) },
    { shape: [[15, 3], [15, 97], [85, 97]], icon: 'M7 4v16h11', label: 'Accio résumé', does: 'downloads the PDF', cast: () => {
      const a = document.createElement('a');
      a.href = 'resume.pdf'; a.download = 'Sivnarayan_Pal_Resume.pdf'; a.click();
    } },
    { shape: [[5, 95], [27, 5], [50, 75], [73, 5], [95, 95]], icon: 'M4 20 8.500 4.500 12 16l3.500-11.500L20 20', label: 'Wipe the map', does: 'folds it shut', cast: () => setTimeout(() => { close(); emit('map:close'); }, reduce ? 0 : 1000) },
  ];

  /* ---------- matching ---------- */
  const N = 48;
  const resample = (pts) => {
    const d = [0];
    for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = d[d.length - 1];
    let k = 1;
    return Array.from({ length: N }, (_, i) => {
      const at = total * i / (N - 1);
      while (k < pts.length - 1 && d[k] < at) k++;
      const span = d[k] - d[k - 1] || 1, t = Math.min(1, (at - d[k - 1]) / span);
      return [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t];
    });
  };
  // Resample, centre and scale each side to 1, so a wide or tall drawing still matches.
  const normal = (pts) => {
    const p = resample(pts), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, m = Math.max(w, h);
    return p.map(([x, y]) => [(x - x0) / Math.max(w, m * .35) , (y - y0) / Math.max(h, m * .35)]);
  };
  const templates = SPELLS.flatMap((spell) => {
    const base = normal(spell.shape), both = [base, [...base].reverse()];
    if (!spell.loop) return both.map((pts) => ({ spell, pts }));
    return both.flatMap((b) => Array.from({ length: 16 }, (_, i) => ({ spell, pts: [...b.slice(i * 3), ...b.slice(0, i * 3)] })));
  });
  const match = (stroke) => {
    const s = normal(stroke);
    const best = templates.map(({ spell, pts }) => ({ spell, d: pts.reduce((sum, p, i) => sum + Math.hypot(p[0] - s[i][0], p[1] - s[i][1]), 0) / N }))
      .sort((a, b) => a.d - b.d)[0];
    return best.d < .2 ? best.spell : null;
  };

  /* ---------- controls ---------- */
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const icon = (d) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', d); s.append(p);
    return s;
  };
  const take = el('button', { id: 'wand', type: 'button' }, icon('M4 20 14.500 9.500M13 8l3 3M18 3v4M16 5h4M20.500 11v3M19 12.500h3M9.500 3.500v3M8 5h3'), el('span', { textContent: 'Take the wand' }));
  const canvas = el('canvas', { className: 'wand-ink' });
  canvas.setAttribute('aria-hidden', 'true');
  const word = el('p', { className: 'wand-word' });
  word.setAttribute('role', 'status');
  const list = el('div', { className: 'wand-list' }, ...SPELLS.map((s) => {
    const b = el('button', { type: 'button' }, icon(s.icon), el('span', {}, el('b', { textContent: s.label }), s.does));
    b.addEventListener('click', () => cast(s));
    return b;
  }));
  const away = el('button', { type: 'button', className: 'wand-away', textContent: 'Put it away' });
  const panel = el('div', { className: 'wand-panel' }, el('p', { textContent: 'Draw a shape anywhere on the page' }), away, list);
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Spells');
  const layer = el('div', { id: 'wand-layer', hidden: true }, canvas, word, panel);
  document.body.append(take, layer);

  const g = canvas.getContext('2d');
  if (!g) { take.remove(); layer.remove(); return; }
  let stroke = [], drops = [], fading = 0, raf = 0, drawing = false, wordTimer = 0;
  const size = () => {
    const r = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * r; canvas.height = innerHeight * r;
    g.setTransform(r, 0, 0, r, 0, 0);
    g.lineCap = g.lineJoin = 'round';
  };
  const say = (text, small) => {
    clearTimeout(wordTimer);
    word.textContent = text;
    word.classList.toggle('small', !!small);
    word.classList.remove('on');
    void word.offsetWidth; // restart the animation
    word.classList.add('on');
    wordTimer = setTimeout(() => { word.classList.remove('on'); word.textContent = ''; }, 2200);
  };
  function cast(spell) {
    say(spell.name ? spell.name() : spell.label);
    spell.cast();
  }

  /* ---------- ink ---------- */
  const paint = (t) => {
    raf = 0;
    g.clearRect(0, 0, innerWidth, innerHeight);
    const left = fading ? Math.max(0, 1 - (t - fading) / 700) : 1;
    drops.forEach((d) => { d.x += d.vx; d.y += d.vy; d.vx *= .9; d.vy *= .9; });
    const tone = getComputedStyle(root);
    g.globalAlpha = left;
    // Ink with a paper edge around it, so it reads on the pages and on the dark scenes alike.
    [['--bg', 6], ['--fg', 0]].forEach(([name, edge]) => {
      g.strokeStyle = g.fillStyle = tone.getPropertyValue(name);
      for (let i = 1; i < stroke.length; i++) { // a nib: quick strokes run thin
        const [x0, y0] = stroke[i - 1], [x1, y1] = stroke[i];
        g.lineWidth = Math.max(2.2, 8.5 - Math.hypot(x1 - x0, y1 - y0) * .22) + edge;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      }
      drops.forEach((d) => { g.beginPath(); g.arc(d.x, d.y, d.r + edge / 3, 0, 7); g.fill(); });
    });
    g.globalAlpha = 1;
    if (fading && !left) { stroke = []; drops = []; fading = 0; g.clearRect(0, 0, innerWidth, innerHeight); return; }
    if (drawing || fading) raf = requestAnimationFrame(paint);
  };
  const run = () => { if (!raf) raf = requestAnimationFrame(paint); };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawing = true; fading = 0; drops = [];
    stroke = [[e.clientX, e.clientY]];
    run();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing || !e.isPrimary || stroke.length > 1500) return;
    const last = stroke[stroke.length - 1];
    if (Math.hypot(e.clientX - last[0], e.clientY - last[1]) > 2) stroke.push([e.clientX, e.clientY]);
  });
  const lift = (e) => {
    if (!drawing || !e.isPrimary) return;
    drawing = false;
    fading = performance.now();
    run();
    const xs = stroke.map((p) => p[0]), ys = stroke.map((p) => p[1]);
    if (e.type === 'pointercancel' || stroke.length < 6 || Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 40) return;
    const spell = match(stroke);
    if (!spell) { say('Nothing happened. Try a shape from the list.', true); return; }
    if (!reduce) {
      drops = Array.from({ length: 22 }, () => {
        const p = stroke[Math.floor(Math.random() * stroke.length)], a = Math.random() * 7, v = 2 + Math.random() * 7;
        return { x: p[0], y: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1 + Math.random() * 3.5 };
      });
    }
    cast(spell);
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  /* ---------- pick up, put away ---------- */
  const close = () => {
    if (layer.hidden) return;
    layer.hidden = true; take.hidden = false; drawing = false; stroke = []; drops = []; fading = 0;
    root.classList.remove('wanding');
    take.focus({ preventScroll: true });
  };
  take.addEventListener('click', () => {
    layer.hidden = false; take.hidden = true;
    root.classList.add('wanding');
    size();
    list.firstElementChild.focus({ preventScroll: true });
  });
  away.addEventListener('click', close);
  addEventListener('resize', () => { if (!layer.hidden) size(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !layer.hidden && !$('dialog[open]')) close(); });
})();
