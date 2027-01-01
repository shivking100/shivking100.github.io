// Things to try: the list behind the ribbon on the left edge. It names everything on the page that answers to the
// reader, ticks off what has been found, and leads to each one. The notes beside the things themselves are `.try` in
// index.html; Dumbledore's note is in js/scenes/main.js and the owl's tag in js/map.js.
(() => {
  const root = document.documentElement, $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, mouse = matchMedia('(hover: hover)').matches;
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

  // how: with a mouse and keyboard; tap: by touch, where that differs. at: where it is. ring: what gets
  // the ring, if that is only a part of it. on: a click there counts as found.
  // drawn: needs WebGL; moves: needs motion. Whatever this visitor cannot do is left out.
  const GROUPS = [
    ['On the front page', [
      { id: 'key', name: 'Catch the winged key', how: 'Steer the broom with your pointer, high above the castle.', tap: 'Tap the sky to steer the broom.', at: '.nt-hint', drawn: true, moves: true },
      { id: 'throw', name: 'Throw something', how: 'Pick up the hourglass, the broom or any bottle, and let go.', tap: 'Tap the hourglass, the broom or any bottle. It jumps.', at: '.stats .relic', drawn: true, moves: true },
      { id: 'cell', name: 'Free the prisoner', how: 'Open the cell on the Wanted poster.', at: '#cell', on: '#cell' },
      { id: 'plan', name: 'Walk through the floor plan', how: 'Choose a room and go straight there.', at: '.plan', on: '.room' },
      { id: 'shell', name: 'Cast a spell by typing', how: 'Type help and press Enter, or pick one of the spells below it.', at: '.shell', on: '.shell-chips button' },
      { id: 'wand', name: 'Draw with the wand', how: 'Take it, then draw a shape anywhere. A circle turns day to night.', at: '#wand', on: '#wand' },
    ]],
    ['Further down', [
      { id: 'sage', name: 'Ask Dumbledore', how: 'Click his portrait and he tells you about the open post.', tap: 'Tap his portrait and he tells you about the open post.', at: '.stair', ring: '.dd-ask', on: '.dd-ask', drawn: true },
      { id: 'door', name: 'Open a door in the hall', how: 'Every door is one of my jobs.', at: '.stair', ring: '.run .try', on: '.node', drawn: true },
      { id: 'time', name: 'Turn back time', how: 'Watch all five posts happen again.', at: '#rerun', on: '#rerun' },
      { id: 'ask', name: 'Question the crystal ball', how: 'Ask about my work. It answers from this page.', at: '#ask', on: '#ask button, .ask-sugg button' },
      { id: 'turn', name: 'Turn the project pictures', how: 'Drag one sideways, or click it to stir it up.', tap: 'Swipe one sideways, or tap it to stir it up.', at: '.tile .relic[data-relic="cauldron"]', drawn: true },
      { id: 'pour', name: 'Pour a potion', how: 'Click any bottle on the shelf.', tap: 'Tap any bottle on the shelf.', at: '.flask', on: '.flask', drawn: true },
      { id: 'skill', name: 'Pick a skill', how: 'Choose one with a dot to see which jobs and projects used it.', at: '.tag-btn', on: '.tag-btn' },
    ]],
    ['At any time', [
      reduce ? { id: 'owl', name: 'Call the owl', how: 'It hands you a short note about my work.', run: () => { emit('cluster:spawn'); found('owl'); } }
        : { id: 'owl', name: 'Catch the owl', how: 'It crosses the page now and then with a note. Choose this line to call it.', run: () => emit('cluster:spawn') },
      { id: 'light', name: 'Turn day to night', how: 'Use the button in the header, or type lumos or nox anywhere.', tap: 'Use the button in the header.', at: '#theme' },
      { id: 'music', name: 'Play the theme music', how: 'It plays from Spotify, sound only.', at: '#music', on: '#music' },
      { id: 'peek', name: 'Look beyond the code', how: 'The music I listen to.', at: '#peek', on: '#peek' },
      { id: 'find', name: 'Search for anything', how: 'Press Ctrl K, or ⌘K on a Mac.', tap: 'Use the button in the header.', at: '#cmdk', on: '#cmdk' },
      { id: 'resume', name: 'Take my résumé', how: 'Press R and the PDF downloads.', tap: 'The PDF is on the front page.', at: '#top a[href="resume.pdf"]', on: 'a[href="resume.pdf"]' },
      { id: 'fold', name: 'Close the map', how: 'Use the button in the header, or type wipe the map.', tap: 'Use the button in the header.', at: '#wipe', on: '#wipe, #refold' },
    ]],
  ];
  const ALL = GROUPS.flatMap(([, items]) => items), met = new Set();
  const can = (i) => !(i.drawn && root.classList.contains('flat')) && !(i.moves && reduce);

  /* ---------- the ribbon and the list ---------- */
  const count = el('b'), ribbon = el('button', { id: 'tries', type: 'button' }, el('span', { textContent: 'Things to try' }), ' ', count);
  ribbon.setAttribute('aria-haspopup', 'dialog');
  const shut = el('button', { type: 'button', className: 'tries-x', textContent: 'Close' });
  const head = el('h2', { id: 'tries-h', textContent: 'Things to try' });
  const rows = new Map();
  const list = el('dialog', { className: 'tries' }, el('div', { className: 'tries-top' }, head, shut),
    el('p', { className: 'tries-say', textContent: 'Much of this page can be thrown, turned, poured or asked. Choose a line to go there.' }),
    el('div', { className: 'tries-all' }, ...GROUPS.map(([title, items]) => el('div', {}, el('h3', { textContent: title }), el('ul', {}, ...items.map((i) => {
      const b = el('button', { type: 'button' }, el('b', { textContent: i.name }), el('span', { textContent: (!mouse && i.tap) || i.how })), li = el('li', {}, b);
      b.addEventListener('click', () => go(i));
      rows.set(i.id, li);
      return li;
    }))))));
  list.setAttribute('aria-labelledby', 'tries-h');
  list.setAttribute('closedby', 'any');
  document.body.append(ribbon, list);

  const paint = () => {
    const open = ALL.filter(can), n = open.filter((i) => met.has(i.id)).length;
    count.textContent = `${n}/${open.length}`;
    ALL.forEach((i) => { rows.get(i.id).hidden = !can(i); });
    return n === open.length;
  };
  function found(id) {
    const i = ALL.find((x) => x.id === id);
    if (!i || met.has(id)) return;
    met.add(id);
    root.dataset.found = [...met].join(' '); // the notes that have done their work go away (css/scenes.css)
    const li = rows.get(id);
    li.classList.add('met');
    li.firstChild.append(el('i', { className: 'sr', textContent: ' (found)' }));
    const all = paint();
    if (!reduce) ribbon.animate([{ translate: '0' }, { translate: '9px' }, { translate: '0' }], { duration: 520, easing: 'ease-out' });
    if (all) setTimeout(() => emit('site:toast', 'You have found everything on this map.'), 4600);
  }

  /* ---------- lead the reader there, and draw a ring of ink around it ---------- */
  let ring = null, trip = 0;
  const circle = (target) => {
    const b = target.getBoundingClientRect(), W = root.clientWidth, still = target.closest('.bar') || getComputedStyle(target).position === 'fixed';
    if (!b.width || !b.height) return;
    const px = 12 + b.width * .05, py = 10 + b.height * .05, x = Math.max(6, b.left - px), y = b.top - py, w = Math.min(W - 6, b.right + px) - x, h = b.height + 2 * py;
    const at = (...p) => p.map((v, i) => (v * (i % 2 ? h : w) / 100).toFixed(1)).join(' ');
    const d = `M${at(20, 9)}C${at(46, -4, 93, 1, 97, 45)}C${at(101, 86, 62, 101, 38, 97)}C${at(5, 93, -2, 63, 4, 37)}C${at(10, 14, 38, 2, 68, 7)}`;
    ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('class', 'tries-ring'); ring.setAttribute('aria-hidden', 'true');
    ring.style.cssText = `position:${still ? 'fixed' : 'absolute'};left:${x}px;top:${y + (still ? 0 : scrollY)}px;width:${w}px;height:${h}px`;
    ['edge', 'ink'].forEach((name) => {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d); p.setAttribute('class', name); p.setAttribute('pathLength', '1');
      ring.append(p);
      if (!reduce) p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 850, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'backwards' });
    });
    document.body.append(ring);
    const mine = ring;
    setTimeout(() => mine.remove(), 4200);
  };
  const settle = (target, then) => { // wait until the scrolling has come to rest, and the thing has its full size
    const mine = ++trip, began = performance.now();
    let was = NaN, same = 0;
    const look = () => {
      if (mine !== trip) return;
      const b = target.getBoundingClientRect(), now = b.top + b.width;
      same = Math.abs(now - was) < .5 ? same + 1 : 0; was = now;
      if (same > 8 || performance.now() - began > 4000) then(); else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  };
  function go(i) {
    list.close();
    ring?.remove();
    const lead = () => {
      if (i.run) { i.run(); return; }
      const target = $(i.at);
      if (!target) return;
      if (!target.closest('.bar') && getComputedStyle(target).position !== 'fixed') target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      const part = (i.ring && $(i.ring)) || target;
      if (part.matches('button, a')) part.focus({ preventScroll: true });
      settle(part, () => circle(part));
    };
    if (root.classList.contains('peek') && !(i.at && $(i.at)?.closest('.bar'))) emit('peek:close', { after: lead }); else lead();
  }

  const open = () => { if (list.open) return; paint(); list.showModal(); root.classList.add('known'); }; // small screens: from now on the ribbon only keeps count
  ribbon.addEventListener('click', open);
  $('#tries-too')?.addEventListener('click', open);
  document.addEventListener('tries:open', open);
  shut.addEventListener('click', () => list.close());
  list.addEventListener('click', (e) => { if (e.target === list) list.close(); }); // backdrop

  /* ---------- what has been found ---------- */
  document.addEventListener('click', (e) => { if (e.target.closest && !e.target.closest('.tries')) ALL.forEach((i) => { if (i.on && e.target.closest(i.on)) found(i.id); }); }, true);
  document.addEventListener('tried', (e) => found(e.detail));
  document.addEventListener('themechange', () => found('light'));
  document.addEventListener('map:close', () => found('fold'));
  document.addEventListener('pointerdown', (e) => { if (e.target.closest?.('.owl')) found('owl'); }, true);
  addEventListener('keydown', (e) => {
    const typing = /input|textarea|select/i.test(e.target.tagName);
    if (e.key === 'Enter' && e.target.id === 'shell-cmd' && e.target.value.trim()) found('shell');
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') found('find');
    else if (e.key.toLowerCase() === 'r' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) found('resume');
  }, true);
  paint();
  addEventListener('DOMContentLoaded', paint); // by then the scenes have said whether they can be drawn
})();
