// Theme music: the original film recording of "Hedwig's Theme", in YouTube's own player.
// Nothing loads from YouTube until the button is pressed. The player must stay visible (at least
// 200 by 200 pixels) under YouTube's terms, so stopping the music removes it instead of hiding it.
(() => {
  const btn = document.getElementById('music');
  if (!btn) return;
  const VIDEO = 'wtHra9tFISY'; // John Williams - Topic, from the 2001 soundtrack
  let box = null;

  const paint = (on) => {
    const text = on ? 'Stop music' : 'Play music';
    btn.classList.toggle('on', on);
    btn.querySelector('.peek-l').textContent = text;
    btn.title = text;
  };
  const stop = () => {
    const inside = box.contains(document.activeElement);
    box.remove();
    box = null;
    paint(false);
    if (inside) btn.focus({ preventScroll: true });
  };
  const start = () => {
    box = document.createElement('div');
    box.id = 'player';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Music player');
    const head = document.createElement('p'), close = document.createElement('button'), frame = document.createElement('iframe');
    head.textContent = 'Hedwig’s Theme';
    close.type = 'button';
    close.textContent = 'Stop';
    close.addEventListener('click', stop);
    frame.title = 'Hedwig’s Theme by John Williams, on YouTube';
    frame.allow = 'autoplay; encrypted-media';
    frame.referrerPolicy = 'strict-origin-when-cross-origin'; // YouTube refuses to play without a referrer
    frame.src = `https://www.youtube-nocookie.com/embed/${VIDEO}?autoplay=1&loop=1&playlist=${VIDEO}&playsinline=1&rel=0`;
    box.append(head, close, frame);
    document.body.append(box);
    paint(true);
  };
  btn.addEventListener('click', () => (box ? stop() : start()));
})();
