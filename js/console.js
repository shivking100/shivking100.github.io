// Interactive layer: hero terminal, command palette (⌘K / Ctrl+K or "/"), an "ask this page"
// retrieval demo in the FreedaGPT tile, and a skill filter. Everything runs in the browser:
// output is written with textContent, and links only come from the LINKS allowlist.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = reduce ? 'auto' : 'smooth';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const norm = (s) => clean(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
  const toast = (msg) => emit('site:toast', msg);
  const isTyping = (t) => t instanceof Element && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName));
  const tiles = () => $$('.bento .tile');
  const descOf = (tile) => $$('p', tile).find((p) => !p.className); // the plain description paragraph

  const LINKS = Object.freeze({
    linkedin: 'https://www.linkedin.com/in/sivnarayan-pal-806a7a211/',
    github: 'https://github.com/shivking100',
    resume: 'resume.pdf',
  });
  const SECTIONS = {
    '~': 'top', '/': 'top', top: 'top', home: 'top', about: 'about', experience: 'pipeline', pipeline: 'pipeline',
    jobs: 'pipeline', projects: 'projects', skills: 'pods', pods: 'pods', contact: 'contact',
  };

  /* ---------- shared actions ---------- */
  const goTo = (id, focus = false) => {
    const el = document.getElementById(id);
    if (!el) return false;
    el.scrollIntoView({ behavior: smooth, block: 'start' });
    const h = focus && (el.querySelector('h2') || el.querySelector('h1'));
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    return true;
  };
  const flash = (el) => {
    el.scrollIntoView({ behavior: smooth, block: 'center' });
    el.classList.remove('flash');
    void el.offsetWidth; // restart the highlight animation
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1400);
  };
  const openJob = (id) => emit('run:open', { id });
  const replay = () => { goTo('pipeline'); emit('run:replay'); };
  const download = () => {
    const a = document.createElement('a');
    a.href = LINKS.resume; a.download = 'Sivnarayan_Pal_Resume.pdf'; a.click();
  };
  const openTab = (url) => window.open(url, '_blank', 'noopener');
  const theme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const setTheme = (want) => { if (want !== theme()) $('#theme')?.click(); };
  const copyLink = () => {
    const url = location.origin + location.pathname;
    if (!navigator.clipboard?.writeText) { toast(url); return; }
    navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => toast(`Copy this link: ${url}`));
  };
  const showSource = (el) => {
    if (!el) return;
    if (el.classList.contains('node')) openJob(el.id);
    else if (el.matches('section')) goTo(el.id);
    else flash(el);
  };

  /* ---------- page index: keyword retrieval over this page's own text ---------- */
  const STOP = new Set(('a an the is are was were be been being do did does doing you your yours i me my mine we us our ' +
    'what which who whom whose how when where why about tell show give with in on at of for to and or have has had any ' +
    'can could would should will please there this that these those it its as from by into than then so if not no yes ' +
    'ever also just more most some much many very really know let like').split(' '));
  const stem = (w) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y`
    : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
  const tokens = (s) => norm(s).split(/[^a-z0-9+#]+/).filter((w) => w && !STOP.has(w)).map(stem);
  const SYN = new Map(Object.entries({
    k8s: 'kubernetes', kube: 'kubernetes', kubernetes: 'argo', devops: 'kubernetes argo github actions jfrog',
    cicd: 'github actions argo jfrog', ci: 'github actions', cd: 'argo delivery', deploy: 'release kubernetes argo',
    deployment: 'release kubernetes argo', ai: 'genai rag vertex ml', genai: 'rag ai', llm: 'rag genai vertex freedagpt',
    gpt: 'freedagpt', chatbot: 'freedagpt rag', rag: 'retrieval vector grounded', ml: 'machine learning model predicts',
    current: 'present now', currently: 'present now', now: 'present', today: 'present now', role: 'engineer',
    job: 'engineer', position: 'engineer', title: 'engineer', experience: 'yrs engineer', year: 'yrs', internship: 'intern',
    education: 'b tech kiit university cgpa', degree: 'education b tech kiit university', college: 'education kiit university',
    university: 'education kiit', study: 'education kiit university', studied: 'education kiit university',
    gpa: 'education cgpa', grade: 'education cgpa',
    cert: 'certifications ibm hackerrank', certification: 'ibm hackerrank learnquest',
    certificate: 'certifications ibm hackerrank', mobile: 'android', app: 'android', ios: 'android',
    contact: 'linkedin opportunities', hire: 'opportunities linkedin', hiring: 'opportunities linkedin', reach: 'linkedin',
    email: 'linkedin', available: 'opportunities open', based: 'hyderabad', location: 'hyderabad based',
    located: 'hyderabad', live: 'hyderabad', city: 'hyderabad', backend: 'spring boot java api',
    frontend: 'react javascript html css ui', cloud: 'gcp vertex', google: 'gcp vertex', test: 'junit regression',
    testing: 'junit regression', mentor: 'train trained pairing documentation', mentoring: 'train trained pairing',
    teach: 'train trained', lead: 'founding train', leadership: 'founding train',
    acquisition: 'acquired integration integrate merge', merger: 'acquired merge integration',
    impact: '25 faster cut beta', achievement: '25 faster cut beta', automation: 'automated automate replaced', cv: 'resume',
  }).map(([k, v]) => [stem(norm(k)), tokens(v)]));

  const passages = [];
  const addPassage = (src, text, el, extra = '') => {
    const t = clean(text);
    if (t) passages.push({ src, text: t, el, words: new Set(tokens(`${t} ${extra}`)), head: new Set(tokens(src)) });
  };
  const textOf = (el) => clean([...(el?.childNodes || [])].map((n) => n.textContent).join(' '));
  addPassage('Intro', $('.lead')?.textContent, $('#top'), 'summary based location');
  addPassage('Intro · stats', $$('.stats > div').map(textOf).join(' · '), $('#top'), 'experience impact');
  $$('#about p:not(.sh)').forEach((p) => (p.textContent.match(/[^.!?]+[.!?]+/g) || [p.textContent])
    .forEach((sentence) => addPassage('About', sentence, $('#about'))));
  $$('.job').forEach((job) => {
    const title = clean($('.log-head h3', job)?.textContent);
    const steps = $$('.steps li', job).map((li) => clean(li.textContent)).join(' ');
    addPassage(`Experience · ${title}`, `${title} (${clean($('.log-head p', job)?.textContent)}). ${steps}`,
      $('.node', job), `${$('.uses', job)?.textContent || ''} ${$('.node-k', job)?.textContent || ''}`);
  });
  tiles().forEach((t) => {
    const title = clean($('h3', t)?.textContent);
    addPassage(`Projects · ${title}`, `${title}: ${clean(descOf(t)?.textContent)}`, t,
      [$('.tile-out', t), $('.tile-k', t), ...$$('.chips li', t)].map((e) => e?.textContent || '').join(' '));
  });
  $$('.pod').forEach((pod) => {
    const title = clean($('h3', pod)?.textContent);
    addPassage(`Skills · ${title}`, `${title}: ${$$('.tags li', pod).map((li) => clean(li.textContent)).join(', ')}`,
      pod, 'skill stack');
  });
  $$('.cred').forEach((c) => {
    const kind = clean($('.cred-k', c)?.textContent);
    if ($('.cred-list', c)) {
      $$('.cred-list li', c).forEach((li) => addPassage('Certifications',
        `${clean($('b', li)?.textContent)} (${clean($('span', li)?.textContent)})`, c, kind));
    } else addPassage('Education', `${clean($('h3', c)?.textContent)}, ${clean($('.cred-m', c)?.textContent)}`, c, kind);
  });
  addPassage('Contact', `${clean($('#contact p:not(.sh)')?.textContent)} Message me on LinkedIn, or see my code on GitHub.`,
    $('#contact'), 'contact');

  const df = new Map();
  passages.forEach((p) => new Set([...p.words, ...p.head]).forEach((t) => df.set(t, (df.get(t) || 0) + 1)));
  const idf = (t) => Math.log(1 + passages.length / (1 + (df.get(t) || 0)));

  // Each query word may match itself or a synonym; a hit in the passage title counts 1.5x.
  // Scores are normalised to 0..1 against the best score the query could possibly reach.
  const search = (q) => {
    const qt = [...new Set(tokens(q))];
    const alts = qt.map((t) => [t, ...(SYN.get(t) || [])]);
    const best = alts.reduce((sum, a) => {
      const known = a.filter((t) => df.has(t));
      return sum + 1.5 * (known.length ? Math.max(...known.map(idf)) : Math.log(1 + passages.length));
    }, 0);
    const ranked = qt.length ? passages.map((p, i) => {
      const s = alts.reduce((sum, a) => sum + Math.max(0, ...a.map((t) => (p.head.has(t) ? 1.5 : p.words.has(t) ? 1 : 0) * idf(t))), 0);
      return { p, i, s: s / best };
    }).filter((r) => r.s > 0).sort((a, b) => b.s - a.s || a.i - b.i) : [];
    return { qt, ranked, hits: ranked.slice(0, 3) };
  };
  const answer = (q) => {
    const { qt, ranked, hits } = search(q);
    if (!qt.length) return { ok: false, hits, text: 'Ask something specific, like "Kubernetes experience?" or "What is FreedaGPT?"' };
    const top = ranked[0];
    if (!top || top.s < 0.2) {
      return { ok: false, hits, text: "That isn't covered on this page, so I won't guess. Try FreedaGPT, Kubernetes, education or my current role." };
    }
    const section = top.p.src.split(' · ')[0];
    const tied = ranked.filter((r) => top.s - r.s < 1e-9 && r.p.src.split(' · ')[0] === section).slice(0, 6);
    return { ok: true, hits, text: tied.map((r) => r.p.text).join(' · ') };
  };

  /* ---------- FreedaGPT tile: ask-this-page demo ---------- */
  const askForm = $('#ask'), askQ = $('#ask-q'), stream = $('#stream'), askStatus = $('#ask-status');
  const stages = $$('.rag .n');
  let askRun = 0, idleTimer = 0;
  const light = (k) => stages.forEach((n, i) => n.classList.toggle('hot', i === k));
  const idle = () => {
    clearInterval(idleTimer);
    let k = 0;
    light(k);
    if (!reduce && stages.length) idleTimer = setInterval(() => { k = (k + 1) % stages.length; light(k); }, 1100);
  };
  async function runAsk(question) {
    if (!stream) return;
    const id = ++askRun;
    const live = () => id === askRun; // a newer question cancels this one
    clearInterval(idleTimer);
    const [qEl, meta, hitsEl, ansEl] = ['.q', '.meta', '.hits', '.ans'].map((s) => $(s, stream));
    hitsEl.replaceChildren(); ansEl.textContent = ''; meta.textContent = '';
    if (askStatus) askStatus.textContent = '';
    light(0);
    const qText = `Q  ${question}`;
    if (reduce) qEl.textContent = qText;
    else {
      for (let i = 1; i <= qText.length; i++) { qEl.textContent = qText.slice(0, i); await sleep(16); if (!live()) return; }
    }
    light(1);
    meta.textContent = `↳ scoring ${passages.length} passages from this page…`;
    if (!reduce) { await sleep(500); if (!live()) return; }
    const res = answer(question);
    res.hits.forEach((h, i) => {
      const li = document.createElement('li'), b = document.createElement('button');
      const name = document.createElement('span'), score = document.createElement('b');
      b.type = 'button';
      name.textContent = `[${i + 1}] ${h.p.src}`;
      score.textContent = h.s.toFixed(2);
      b.append(name, score);
      b.addEventListener('click', () => showSource(h.p.el));
      li.append(b); hitsEl.append(li);
    });
    meta.textContent = res.ok ? `↳ top ${res.hits.length} of ${passages.length} · composing a grounded answer` : '↳ no passage scored high enough';
    light(2);
    if (!reduce) { await sleep(400); if (!live()) return; }
    light(3);
    const words = `A  ${res.text}`.split(' ');
    if (reduce) ansEl.textContent = words.join(' ');
    else {
      for (let i = 1; i <= words.length; i++) {
        ansEl.textContent = words.slice(0, i).join(' ');
        stream.scrollTop = stream.scrollHeight;
        await sleep(34);
        if (!live()) return;
      }
    }
    stream.scrollTop = stream.scrollHeight;
    if (askStatus) askStatus.textContent = res.ok ? `${res.text} Source: ${res.hits[0].p.src}.` : res.text;
    setTimeout(() => { if (live()) idle(); }, 3000);
  }
  if (stream) {
    idle();
    const seen = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      if (!askRun) runAsk('What is FreedaGPT?');
    }, { threshold: 0.6 });
    seen.observe(stream);
    askForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = clean(askQ.value).slice(0, 120);
      if (q) runAsk(q); else askQ.focus();
    });
    $$('.ask-sugg button').forEach((b) => b.addEventListener('click', () => { askQ.value = b.textContent; runAsk(b.textContent); }));
  }
  const askAbout = (q) => {
    if (!stream || !askQ) return;
    stream.closest('.tile')?.scrollIntoView({ behavior: smooth, block: 'center' });
    askQ.value = q;
    setTimeout(() => runAsk(q), reduce ? 0 : 450);
  };

  /* ---------- skills: tap a skill to see where it was used ---------- */
  const SKILL_ALIAS = {
    'react.js': ['react'], 'android (java/kotlin)': ['android'], 'vector search': ['vector'],
    'google apps script': ['apps script'], 'b2b accounts receivable domain': ['receivable', 'receivables'],
  };
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const usedIn = [
    ...$$('.job').map((job) => ({
      label: `${clean($('.node-t', job)?.textContent)} (${clean($('.node-k', job)?.textContent)})`, el: $('.node', job), job: true,
      hay: norm(`${$('.uses', job)?.textContent || ''} ${$$('.steps li', job).map((li) => li.textContent).join(' ')}`),
    })),
    ...tiles().map((t) => ({
      label: clean($('h3', t)?.textContent), el: t, job: false,
      hay: norm([$('h3', t), $('.tile-out', t), $('.tile-k', t), descOf(t), ...$$('.chips li', t)]
        .map((e) => e?.textContent || '').join(' ')),
    })),
  ];
  const whereUsed = (skill) => {
    const key = norm(skill);
    const res = [key, ...(SKILL_ALIAS[key] || [])].map((t) => new RegExp(`(^|[^a-z0-9+#])${escRe(t)}(?=$|[^a-z0-9+#])`));
    return usedIn.filter((u) => res.some((re) => re.test(u.hay)));
  };
  const skillBtns = [], usesOf = new Map();
  const panel = document.createElement('div'), srSkill = document.createElement('p');
  panel.className = 'skill-hits'; panel.hidden = true;
  srSkill.className = 'sr'; srSkill.setAttribute('role', 'status');
  let picked = null;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const clearSkill = (announce = true) => {
    picked?.setAttribute('aria-pressed', 'false');
    picked = null;
    $$('.hit').forEach((el) => el.classList.remove('hit'));
    panel.hidden = true;
    panel.replaceChildren();
    if (announce) srSkill.textContent = 'Skill filter cleared';
  };
  const selectSkill = (b) => {
    if (picked === b) { clearSkill(); return; }
    clearSkill(false);
    picked = b;
    b.setAttribute('aria-pressed', 'true');
    const found = usesOf.get(b) || [];
    found.forEach((u) => u.el.classList.add('hit'));
    const jobs = found.filter((u) => u.job).length, projs = found.length - jobs;
    const head = document.createElement('p'), name = document.createElement('b');
    name.textContent = b.textContent;
    head.append(name, ` · ${plural(jobs, 'job')}, ${plural(projs, 'project')}`);
    const ul = document.createElement('ul');
    ul.setAttribute('role', 'list');
    found.forEach((u) => {
      const li = document.createElement('li'), go = document.createElement('button');
      go.type = 'button';
      go.textContent = `${u.label} →`;
      go.addEventListener('click', () => (u.job ? openJob(u.el.id) : flash(u.el)));
      li.append(go); ul.append(li);
    });
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'sk-clear'; x.textContent = 'clear';
    x.setAttribute('aria-label', `Clear ${b.textContent} filter`);
    x.addEventListener('click', () => { clearSkill(); b.focus(); });
    panel.replaceChildren(head, ul, x);
    panel.hidden = false;
    srSkill.textContent = `${b.textContent}: ${plural(jobs, 'job')} and ${plural(projs, 'project')}, listed below the skills.`;
  };
  $$('.tags li').forEach((li) => {
    const skill = clean(li.textContent), found = whereUsed(skill);
    if (!found.length) return; // only skills this page can back up become filters
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tag-btn'; b.textContent = skill;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => selectSkill(b));
    li.replaceChildren(b); li.classList.add('is-btn');
    usesOf.set(b, found); skillBtns.push(b);
  });
  const podsGrid = $('.pods');
  if (podsGrid && skillBtns.length) {
    const hint = document.createElement('p'), dot = document.createElement('i');
    hint.className = 'skill-hint'; dot.setAttribute('aria-hidden', 'true');
    hint.append(dot, 'used in a job or project here · tap one to see where');
    podsGrid.before(hint);
    podsGrid.after(panel, srSkill);
  }
  const pickSkill = (b) => {
    if (picked !== b) selectSkill(b);
    panel.scrollIntoView({ behavior: smooth, block: 'center' });
    b.focus({ preventScroll: true });
  };

  /* ---------- hero terminal ---------- */
  const out = $('#shell-out'), shellForm = $('#shell-form'), cmdIn = $('#shell-cmd');
  const MAX_LINES = 200, MAX_HIST = 50;
  const hist = [];
  let hPos = 0;
  const pad = (s, n) => String(s).padEnd(n);
  const trim = () => {
    while (out.childElementCount > MAX_LINES) out.firstElementChild.remove();
    out.scrollTop = out.scrollHeight;
  };
  const print = (text, cls = '') => {
    if (!out) return;
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.textContent = text;
    out.append(p);
    trim();
  };
  const printLink = (label, href) => {
    if (!out) return;
    const p = document.createElement('p'), a = document.createElement('a');
    a.href = href; a.textContent = label;
    if (href.startsWith('https:')) { a.target = '_blank'; a.rel = 'noopener'; }
    p.append(a); out.append(p); trim();
  };
  const podRows = () => $$('.pod').map((pod) => ({
    name: clean($('h3', pod)?.textContent),
    ready: (clean($('.pod-meta', pod)?.textContent).match(/\d+/) || ['-'])[0],
    status: clean($('.pod-st', pod)?.textContent) || 'Ready',
    tags: $$('.tags li', pod).map((li) => clean(li.textContent)),
  }));
  const jobRows = () => $$('.job').map((job) => ({
    stage: clean($('.node-k', job)?.textContent),
    role: clean($('.node-t', job)?.textContent),
    took: clean($('.node-m', job)?.textContent).split(' · ').pop(),
    status: job.dataset.status,
  }));
  const linkedinLabel = 'linkedin.com/in/sivnarayan-pal-806a7a211';

  const CMDS = {
    help: () => {
      [['explore', 'whoami · years · spellbook [page] · projects · scroll <project>'],
        ['ask', 'ask <question>   answers from this page only'],
        ['go', 'cd <section> · ls · accio resume|linkedin|github · contact'],
        ['do', 'rewind · owl · lumos · nox · alohomora · wipe the map · history · clear'],
        ['fun', 'sudo hire sivnarayan']].forEach(([k, v]) => print(`${pad(k, 9)}${v}`, 'o-dim'));
    },
    wipe: () => { print('The writing fades…', 'o-ok'); setTimeout(() => emit('map:close'), 350); },
    whoami: () => print('Sivnarayan Pal · Software Engineer II @ HighRadius · Hyderabad', 'o-ok'),
    'get pods': () => {
      print(`${pad('PAGE', 20)}${pad('SPELLS', 8)}STATUS`, 'o-dim');
      const rows = podRows();
      rows.forEach((r) => print(`${pad(r.name, 20)}${pad(r.ready, 8)}${r.status}`, r.status === 'Ready' ? '' : 'o-warn'));
      if (rows.some((r) => r.status !== 'Ready')) print('↳ pages wake when the spellbook scrolls into view', 'o-dim');
    },
    'get jobs': () => {
      const rows = jobRows();
      rows.forEach((r) => {
        const icon = r.status === 'success' ? '✔' : r.status === 'running' ? '●' : '○';
        print(`${icon} ${pad(r.stage, 12)}${r.role} · ${r.took}${r.status === 'running' ? ' · under way' : ''}`,
          r.status === 'success' ? 'o-ok' : 'o-warn');
      });
      if (rows.some((r) => r.status === 'queued')) print('↳ unwritten until the chronicle scrolls into view · type rewind to start it now', 'o-dim');
    },
    skills: (a) => {
      const q = norm(a.filter((w) => !/^pods?$/i.test(w)).join(' '));
      const rows = podRows().filter((r) => !q || norm(r.name).includes(q));
      if (!rows.length) { print(`no page matches "${a.join(' ')}" · try: spellbook`, 'o-err'); return; }
      rows.forEach((r) => { print(r.name, 'o-ok'); print(`  ${r.tags.join(', ')}`); });
    },
    projects: () => tiles().forEach((t) => {
      print(clean($('h3', t)?.textContent), 'o-ok');
      print(`  ${clean($('.tile-out', t)?.textContent)}`, 'o-dim');
    }),
    logs: (a) => {
      const q = norm(a.join(' ')).replace(/[^a-z0-9]/g, '');
      if (!q) { print('usage: scroll <project>   e.g. scroll freedagpt', 'o-dim'); return; }
      const t = tiles().find((x) => norm($('h3', x)?.textContent).replace(/[^a-z0-9]/g, '').includes(q));
      if (!t) { print(`no scroll matches "${a.join(' ')}" · try: projects`, 'o-err'); return; }
      print(clean($('h3', t)?.textContent), 'o-ok');
      print(clean(descOf(t)?.textContent));
      print(`stack: ${$$('.chips li', t).map((li) => clean(li.textContent)).join(', ')}`, 'o-dim');
    },
    ask: (a) => {
      const q = clean(a.join(' ')).slice(0, 120);
      if (!q) { print('usage: ask <question>   e.g. ask kubernetes experience', 'o-dim'); return; }
      const res = answer(q);
      print(res.text, res.ok ? '' : 'o-warn');
      if (res.ok) print(`source: ${res.hits[0].p.src} · score ${res.hits[0].s.toFixed(2)}`, 'o-dim');
    },
    open: (a) => {
      const k = norm(a[0]).replace(/\.pdf$/, '');
      if (k === 'resume' || k === 'cv') { openTab(LINKS.resume); print('opening resume.pdf…', 'o-ok'); return; }
      if (k === 'linkedin' || k === 'github') { openTab(LINKS[k]); print(`opening ${k}…`, 'o-ok'); return; }
      print('usage: open resume | linkedin | github', 'o-dim');
    },
    contact: () => {
      print('Open to new opportunities. Quickest: a LinkedIn message.', 'o-ok');
      printLink(linkedinLabel, LINKS.linkedin);
      printLink('github.com/shivking100', LINKS.github);
      printLink('resume.pdf', LINKS.resume);
    },
    cd: (a) => {
      const k = norm(a[0] || '~').replace(/(.)\/$/, '$1');
      const id = SECTIONS[k];
      if (!id) { print(`cd: no such section: ${a[0]} · try: ls`, 'o-err'); return; }
      goTo(id);
      print(`→ #${id}`, 'o-dim');
    },
    ls: () => print('about/  experience/  projects/  skills/  contact/  resume.pdf'),
    theme: (a) => {
      const k = norm(a[0]);
      const want = k === 'light' || k === 'dark' ? k : theme() === 'light' ? 'dark' : 'light';
      setTheme(want);
      print(`theme: ${want}`, 'o-ok');
    },
    rerun: () => { replay(); print('⧗ turning the hourglass back to 2021…', 'o-ok'); },
    deploy: () => emit('cluster:spawn'),
    sudo: async (a) => {
      if (norm(a[0]) !== 'hire') { print('That spell is restricted. This incident will be reported.', 'o-err'); return; }
      print('[sudo] password for recruiter: ********', 'o-dim');
      await sleep(reduce ? 0 : 500);
      print('✔ charm accepted · sending an owl…', 'o-ok');
      emit('cluster:spawn');
      print('✔ interview charm cast. Next step: message me on LinkedIn', 'o-ok');
      printLink(linkedinLabel, LINKS.linkedin);
    },
    alohomora: () => {
      const door = $('#cell');
      if (!door) return;
      if (!$('#me')?.classList.contains('free')) door.click();
      door.scrollIntoView({ behavior: smooth, block: 'center' });
      print('✔ the cell is open', 'o-ok');
    },
    history: () => hist.forEach((h, i) => print(`${String(i + 1).padStart(3)}  ${h}`, 'o-dim')),
    clear: () => out?.replaceChildren(),
    date: () => print(new Date().toString()),
    echo: (a) => print(a.join(' ')),
    pwd: () => print('/castle/tower/visitor'),
    get: () => print('usage: get pods | get jobs', 'o-dim'),
    kubectl: () => print('usage: kubectl get pods | get jobs | logs <project>', 'o-dim'),
    rm: () => print('rm: refusing: these pages are protected by a very old charm', 'o-err'),
    exit: () => print('the staircase has moved · try: contact', 'o-dim'),
  };
  const ALIAS = {
    '?': 'help', man: 'help', about: 'whoami', pods: 'get pods', jobs: 'get jobs', experience: 'get jobs',
    describe: 'skills', cat: 'logs', resume: 'open resume', cv: 'open resume', linkedin: 'open linkedin',
    github: 'open github', hire: 'sudo hire sivnarayan', replay: 'rerun', schedule: 'deploy',
    years: 'get jobs', chronicle: 'get jobs', spellbook: 'skills', scroll: 'logs', rewind: 'rerun', owl: 'deploy', accio: 'open', close: 'wipe',
    lumos: 'theme light', nox: 'theme dark',
  };
  const NAMES = [...Object.keys(CMDS), ...Object.keys(ALIAS)].filter((n) => !n.includes(' '));
  const COMPLETIONS = [...new Set([...NAMES, 'wipe the map', 'get pods', 'get jobs', 'open resume', 'open linkedin', 'open github',
    'scroll freedagpt', 'accio resume', 'accio linkedin', 'accio github', 'sudo hire sivnarayan', 'theme light', 'theme dark', 'cd projects', 'cd experience', 'cd skills',
    'cd contact', 'kubectl get pods', 'kubectl get jobs'])];
  const QUESTION = /\?|^(what|how|who|where|when|why|which|tell|do|does|did|can|is|are|have|has)\b/i;
  const lev = (a, b) => { // edit distance, for "did you mean"
    const row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const keep = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = keep;
      }
    }
    return row[b.length];
  };
  function exec(raw) {
    const line = clean(String(raw).replace(/^\$\s*/, '')).slice(0, 80);
    if (!line) return;
    print(line, 'o-cmd');
    if (hist[hist.length - 1] !== line) { hist.push(line); if (hist.length > MAX_HIST) hist.shift(); }
    hPos = hist.length;
    let words = line.split(' ');
    if (words[0].toLowerCase() === 'kubectl' && words.length > 1) words = words.slice(1);
    const first = words[0].toLowerCase();
    if (!CMDS[first] && ALIAS[first]) words = [...ALIAS[first].split(' '), ...words.slice(1)];
    const two = words.slice(0, 2).join(' ').toLowerCase();
    const key = CMDS[two] ? two : CMDS[words[0].toLowerCase()] ? words[0].toLowerCase() : '';
    if (key) { CMDS[key](words.slice(key.split(' ').length)); return; }
    if (QUESTION.test(line)) { print('(not a spell, so answering it as a question)', 'o-dim'); CMDS.ask(words); return; }
    const near = NAMES.map((n) => [n, lev(first, n)]).filter(([, d]) => d <= 2).sort((x, y) => x[1] - y[1])[0];
    print(`no such spell: ${words[0]}${near ? ` · did you mean ${near[0]}?` : ' · try help'}`, 'o-err');
  }
  if (out && shellForm && cmdIn) {
    shellForm.addEventListener('submit', (e) => { e.preventDefault(); exec(cmdIn.value); cmdIn.value = ''; });
    cmdIn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!hist.length) return;
        e.preventDefault();
        hPos = Math.max(0, Math.min(hist.length, hPos + (e.key === 'ArrowUp' ? -1 : 1)));
        cmdIn.value = hist[hPos] || '';
        cmdIn.setSelectionRange(cmdIn.value.length, cmdIn.value.length);
      } else if (e.key === 'Tab' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
        // Complete only when exactly one command fits; otherwise Tab moves focus as usual.
        const v = cmdIn.value.trimStart().toLowerCase();
        const fits = v ? COMPLETIONS.filter((c) => c.startsWith(v) && c !== v) : [];
        if (fits.length === 1) { e.preventDefault(); cmdIn.value = `${fits[0]} `; }
      }
    });
    $$('.shell-chips button').forEach((b) => b.addEventListener('click', () => exec(b.dataset.cmd || b.textContent)));
    if (matchMedia('(pointer: fine)').matches) {
      out.addEventListener('click', (e) => {
        if (!e.target.closest('a, button') && !String(getSelection())) cmdIn.focus({ preventScroll: true });
      });
    }
    document.addEventListener('cluster:spawned', (e) => print(e.detail, 'o-dim'));
    // Type a first command once the hero's typing line is done, unless the visitor got there first.
    const autoType = async (command) => {
      if (reduce) { exec(command); return; }
      for (let i = 1; i <= command.length; i++) {
        if (document.activeElement === cmdIn || hist.length) {
          if (cmdIn.value === command.slice(0, i - 1)) cmdIn.value = '';
          return;
        }
        cmdIn.value = command.slice(0, i);
        await sleep(85);
      }
      cmdIn.value = '';
      exec(command);
    };
    setTimeout(() => autoType('whoami'), reduce ? 0 : 2700);
  }

  /* ---------- command palette ---------- */
  const dlg = $('#palette'), pq = $('#pal-q'), list = $('#pal-list');
  if (dlg && pq && list && typeof dlg.showModal === 'function') {
    const mac = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform || '');
    if (!mac) $$('.k-mod').forEach((k) => { k.textContent = 'Ctrl K'; });
    const items = [
      ...[['about', 'About'], ['pipeline', 'Experience'], ['projects', 'Projects'], ['pods', 'Skills'], ['contact', 'Contact'], ['top', 'Top of page']]
        .map(([id, label]) => ({ label: `Go to ${label}`, kind: 'section', run: () => goTo(id, true) })),
      { label: 'Download résumé (PDF)', kind: 'R', run: download },
      { label: 'Ask a question about my work', kind: 'demo', run: () => {
        askQ?.closest('.tile')?.scrollIntoView({ behavior: smooth, block: 'center' });
        askQ?.focus({ preventScroll: true });
      } },
      { label: 'Open the terminal', kind: 'demo', run: () => { $('#shell')?.scrollIntoView({ behavior: smooth, block: 'center' }); cmdIn?.focus({ preventScroll: true }); } },
      { label: 'Turn back time: replay my career', kind: 'action', run: replay },
      { label: 'Send an owl across the page', kind: 'action', run: () => emit('cluster:spawn') },
      { label: 'Lumos / Nox: light or dark theme', kind: 'action', run: () => setTheme(theme() === 'light' ? 'dark' : 'light') },
      { label: 'Things to try on this page', kind: 'action', run: () => emit('tries:open') },
      { label: 'Close the map', kind: 'action', run: () => emit('map:close') },
      { label: 'Copy link to this page', kind: 'action', run: copyLink },
      { label: 'Beyond code: my playlist', kind: 'peek', run: () => emit('peek:open') },
      { label: 'Open LinkedIn', kind: 'link', run: () => openTab(LINKS.linkedin) },
      { label: 'Open GitHub', kind: 'link', run: () => openTab(LINKS.github) },
      ...$$('.job').map((job) => ({
        label: `${clean($('.node-t', job)?.textContent)} · ${clean($('.node-m', job)?.textContent)}`,
        kind: 'job', hidden: true, run: () => openJob($('.node', job)?.id),
      })),
      ...tiles().map((t) => ({ label: clean($('h3', t)?.textContent), kind: 'project', hidden: true, run: () => flash(t) })),
      ...skillBtns.map((b) => ({ label: b.textContent, kind: 'skill', hidden: true, run: () => pickSkill(b) })),
    ];
    const rank = (q) => items.map((it, idx) => {
      const hay = norm(`${it.label} ${it.kind}`), at = hay.indexOf(q);
      const s = at === 0 ? 3 : at > 0 && /[^a-z0-9]/.test(hay[at - 1]) ? 2 : at > 0 ? 1 : 0;
      return { it, idx, s };
    }).filter((r) => r.s).sort((a, b) => b.s - a.s || a.idx - b.idx).map((r) => r.it);
    let view = [], active = 0;
    const setActive = (i, scroll = true) => {
      if (!view.length) return;
      active = (i + view.length) % view.length;
      [...list.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === active)));
      const cur = list.children[active];
      pq.setAttribute('aria-activedescendant', cur.id);
      if (scroll) cur.scrollIntoView({ block: 'nearest' });
    };
    const runItem = (i) => {
      const it = view[i];
      if (!it) return;
      dlg.close();
      if (document.documentElement.classList.contains('peek') && it.kind !== 'peek') emit('peek:close', { after: () => it.run() });
      else it.run();
    };
    const render = () => {
      const raw = clean(pq.value).slice(0, 80), q = norm(raw);
      view = q ? rank(q).slice(0, 30) : items.filter((it) => !it.hidden);
      if (raw) view.push({ label: `Ask the page: “${raw}”`, kind: 'ask', run: () => askAbout(raw) });
      list.replaceChildren(...view.map((it, i) => {
        const li = document.createElement('li'), name = document.createElement('span'), kind = document.createElement('span');
        li.id = `pal-${i}`;
        li.setAttribute('role', 'option');
        name.textContent = it.label;
        kind.className = 'pl-k'; kind.textContent = it.kind;
        li.append(name, kind);
        li.addEventListener('pointermove', () => { if (active !== i) setActive(i, false); });
        li.addEventListener('click', () => runItem(i));
        return li;
      }));
      setActive(0);
    };
    const openPalette = () => {
      if (dlg.open) return;
      pq.value = '';
      render();
      dlg.showModal();
      pq.focus();
    };
    pq.addEventListener('input', render);
    pq.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive(active + (e.key === 'ArrowDown' ? 1 : -1)); }
      else if (e.key === 'Enter') { e.preventDefault(); runItem(active); }
    });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // backdrop
    $('#cmdk')?.addEventListener('click', openPalette);
    addEventListener('keydown', (e) => {
      const k = (e.key || '').toLowerCase();
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && k === 'k') {
        e.preventDefault();
        if (dlg.open) dlg.close(); else openPalette();
      } else if (k === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !dlg.open && !isTyping(e.target)) {
        e.preventDefault();
        openPalette();
      }
    });
  }
})();
