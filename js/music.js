// Theme music: the original film recording of "Hedwig's Theme", in Spotify's own audio player (no video).
// Nothing loads from Spotify until the button is pressed. Visitors who are not signed in to Spotify hear a
// 30-second preview. The player stays on screen while it is in use; stopping the music removes it.
(() => {
  const btn = document.getElementById('music');
  if (!btn) return;
  const TRACK = 'spotify:track:1n8NKQRg8LVHy7oUhUgbFF'; // John Williams, from the 2001 soundtrack
  const API = 'https://open.spotify.com/embed/iframe-api/v1';
  let box = null, loading = null;

  const paint = () => {
    const text = box ? 'Stop music' : 'Play music';
    btn.querySelector('.peek-l').textContent = text;
    btn.title = text;
    if (!box) btn.classList.remove('on');
  };
  const load = () => (loading ||= new Promise((done, fail) => {
    const s = document.createElement('script');
    window.onSpotifyIframeApiReady = done;
    s.src = API;
    s.onerror = () => { s.remove(); loading = null; fail(new Error('Spotify did not load')); };
    document.head.append(s);
  }));
  const stop = () => {
    const inside = box.contains(document.activeElement);
    box.remove();
    box = null;
    paint();
    if (inside) btn.focus({ preventScroll: true });
  };
  const start = () => {
    const mine = box = document.createElement('div'), slot = document.createElement('div'), close = document.createElement('button');
    box.id = 'player';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Music player');
    close.type = 'button';
    close.textContent = 'Stop';
    close.addEventListener('click', stop);
    slot.className = 'slot';
    slot.append(document.createElement('span'));
    slot.firstChild.textContent = 'Finding the record…';
    box.append(slot, close);
    document.body.append(box);
    paint();
    const lost = () => {
      if (box !== mine) return; // already stopped
      stop();
      document.dispatchEvent(new CustomEvent('site:toast', { detail: 'Spotify could not be reached, so there is no music right now.' }));
    };
    const late = setTimeout(lost, 12000);
    load().then((api) => {
      if (box !== mine) return;
      api.createController(slot.firstChild, { uri: TRACK, width: '100%', height: 80 }, (player) => {
        mine.querySelector('iframe').title = 'Hedwig’s Theme by John Williams, on Spotify';
        player.addListener('ready', () => { clearTimeout(late); if (box === mine) player.play(); });
        player.addListener('playback_update', ({ data }) => {
          if (box !== mine) return;
          // Spotify does not report a pause at the end; it covers the player with a sign-up card instead
          if (data.duration && data.position >= data.duration) stop();
          else btn.classList.toggle('on', !data.isPaused);
        });
      });
    }, () => { clearTimeout(late); lost(); });
  };
  btn.addEventListener('click', () => (box ? stop() : start()));
})();
