// Audience display: the link to the game, and the host's keyboard shortcuts.
// ---------- connection ----------
function connect() {
  ws = new WebSocket(`ws://${location.host}`);
  ws.onopen = () => { $('conn').textContent = ''; ws.send(JSON.stringify({ t:'hello', role:'screen' })); lastReport = ''; reportMusic(); reportSize(true); };
  ws.onclose = () => { $('conn').textContent = 'Lost the game server. Reconnecting…'; setTimeout(connect, 1500); };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'state') { if (S && S.version !== m.s.version) return location.reload(); S = m.s; if (S.timer) { timerEnd = performance.now() + S.timer.remaining; timerTotal = S.timer.total; } render(); }
    if (m.t === 'musicRestart') { tryResume(); initMusic(); }
    if (m.t === 'fx') { playFx(m); if (m.kind === 'ping' || m.kind === 'join' || m.kind === 'buzz') pingSeat(m.slot); }
  };
}
const send = o => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } return false; };

// ---------- keyboard: host shortcuts (no keyboard players; when testing with pretend buzzers, keys press those) ----------
const PADS = [['1','q','w','e','r'], ['2','a','s','d','f'], ['3','z','x','c','v'], ['4','g','h','j','k']];
const BTN = ['red','blue','orange','green','yellow'];

// Started by start.js, once every part of the page has loaded
function startConnection() {
  document.addEventListener('keydown', e => {
    audio();
    if (e.repeat) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); return send({ t:'action', a:'next' }); }
    if (e.key === 'Escape') return send({ t:'action', a:'stop' });
    if (e.key.toLowerCase() === 'p') return send({ t:'action', a:'pause' });
    const k = e.key.toLowerCase();
    PADS.forEach((keys, pad) => { const i = keys.indexOf(k); if (i >= 0) send({ t:'key', pad: pad + 1, button: BTN[i] }); });
  });
}
