// Background music: an original music-box waltz in D minor, synthesised with Web Audio (no audio file).
// Silent until the button is pressed; fades out while the tab is hidden.
(() => {
  const btn = document.getElementById('music');
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!btn) return;
  if (!Ctx) { btn.hidden = true; return; }

  const BEAT = 0.56, BAR = BEAT * 3, AHEAD = 0.9;
  // One entry per bar: chord (bass note first), then melody as note:beats.
  const SONG = [
    ['D3 A3 D4 F4', 'A5:1.5 F5:.5 D5:1'], ['Bb2 F3 Bb3 D4', 'F5:1 D5:1 Bb4:1'],
    ['G2 D3 Bb3 D4', 'Bb5:1.5 A5:.5 G5:1'], ['A2 E3 A3 C#4', 'C#5:1 E5:1 A5:1'],
    ['D3 A3 D4 F4', 'F5:2 E5:.5 D5:.5'], ['F2 C3 A3 C4', 'C5:1 F5:1 A5:1'],
    ['Eb3 Bb3 Eb4 G4', 'G5:1.5 F5:.5 Eb5:1'], ['A2 E3 A3 C#4', 'E5:2 C#5:1'],
    ['Bb2 F3 Bb3 D4', 'D6:1 Bb5:1 F5:1'], ['F2 C3 A3 C4', 'C6:1.5 A5:.5 F5:1'],
    ['G2 D3 Bb3 D4', 'Bb5:.5 A5:.5 G5:1 D5:1'], ['D3 A3 D4 F4', 'A5:3'],
    ['Eb3 Bb3 Eb4 G4', 'G5:1 Bb5:1 Eb5:1'], ['Bb2 F3 Bb3 D4', 'F5:1.5 D5:.5 Bb4:1'],
    ['A2 E3 A3 C#4', 'A4:.5 C#5:.5 E5:.5 G5:.5 E5:.5 C#5:.5'], ['D3 A3 D4 F4', 'D5:3'],
  ];
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = (n) => {
    const [, l, acc, oct] = n.match(/^([A-G])([#b]?)(\d)$/);
    return STEP[l] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + (+oct + 1) * 12;
  };
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const bars = SONG.map(([chord, tune]) => ({
    chord: chord.split(' ').map(midi),
    tune: tune.split(' ').map((s) => { const [n, d] = s.split(':'); return [midi(n), +d]; }),
  }));

  let ctx = null, out = null, timer = 0, bar = 0, next = 0, pause = 0;

  // A struck metal tooth: a few sine partials, the high ones dying first.
  const TINE = [[1, 1, 2.1], [2, .2, 1], [4.07, .11, .38], [6.3, .04, .13]];
  const tone = (t, m, vel, parts, type = 'sine') => parts.forEach(([ratio, amp, decay]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = hz(m) * ratio;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel * amp, t + .006);
    g.gain.exponentialRampToValueAtTime(.0001, t + decay);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + decay + .02);
  });

  const playBar = (i, t) => {
    const { chord, tune } = bars[i % bars.length];
    const second = i % (bars.length * 2) >= bars.length; // every other pass adds a lower voice
    tone(t, chord[0], .2, [[1, 1, 1.7], [2, .25, .8]], 'triangle');
    [1, 2].forEach((b) => chord.slice(1).forEach((m, k) => tone(t + b * BEAT + k * .018, m, .05, [[1, 1, .7]], 'triangle')));
    let at = t;
    tune.forEach(([m, d]) => {
      const human = Math.random() * .012;
      tone(at + human, m, .24, TINE);
      if (second) {
        const low = chord.flatMap((c) => [c, c + 12]).filter((c) => c <= m - 3).sort((a, b) => b - a)[0];
        if (low) tone(at + human + .02, low, .09, TINE);
      }
      at += d * BEAT;
    });
  };

  const tick = () => {
    if (!ctx || ctx.state !== 'running') return;
    while (next < ctx.currentTime + AHEAD) { playBar(bar++, next); next += BAR; }
  };

  // Room sound: decaying noise as the impulse response.
  const room = () => {
    const len = Math.floor(ctx.sampleRate * 2.4), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
    }
    const node = ctx.createConvolver();
    node.buffer = buf;
    return node;
  };

  const fade = (to, secs) => {
    const g = out.level.gain, now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + secs);
  };
  const paint = (on) => {
    const text = on ? 'Stop music' : 'Play music';
    btn.classList.toggle('on', on);
    btn.querySelector('.peek-l').textContent = text;
    btn.title = text;
  };

  const start = async () => {
    ctx = new Ctx();
    const mine = ctx, wet = ctx.createGain(), limit = ctx.createDynamicsCompressor();
    out = ctx.createGain();
    out.level = ctx.createGain();
    out.level.gain.value = 0;
    wet.gain.value = .3;
    out.connect(out.level);
    out.connect(room()).connect(wet).connect(out.level);
    out.level.connect(limit).connect(ctx.destination);
    paint(true);
    try {
      await ctx.resume();
    } catch (err) {
      if (ctx === mine) stop();
      document.dispatchEvent(new CustomEvent('site:toast', { detail: `Music could not start: ${err.message}` }));
      return;
    }
    if (ctx !== mine) return; // stopped again while it was starting
    bar = 0;
    next = ctx.currentTime + .12;
    fade(.8, .4);
    tick();
    timer = setInterval(tick, 200);
  };
  const stop = () => {
    const old = ctx;
    clearInterval(timer);
    clearTimeout(pause);
    if (old.state === 'running') fade(0, .6);
    ctx = null;
    setTimeout(() => old.close(), 700);
    paint(false);
  };

  btn.addEventListener('click', () => (ctx ? stop() : start()));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    const mine = ctx;
    clearTimeout(pause);
    if (document.hidden) {
      fade(0, .4);
      pause = setTimeout(() => mine.suspend(), 450);
    } else mine.resume().then(() => { if (ctx === mine) fade(.8, .6); }, () => { if (ctx === mine) stop(); });
  });
})();
