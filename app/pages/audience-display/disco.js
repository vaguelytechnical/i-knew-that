// Audience display: moving spotlights in the lobby, and party lights for the leaderboard and the final scores.
// ---------- disco lights ----------
// The lobby gets warm white spotlights roaming slowly behind everything. The leaderboard gets disco lights; the final
// scores get disco lights and moving spotlights. The disco lights flash
// on the beat of the music that's playing (sounds/music/leaderboard and final), using its tempo and first beat from
// sounds/music/beats.txt. With no music playing they keep the same tempo anyway. The spotlights just roam (screen.css).
// They sit behind everything on the screen, so names and scores stay easy to read. With "reduce motion" switched on
// (the PC's accessibility settings), the lights stay on without flashing or moving.
const DISCO = { mode: null, raf: 0, t0: 0, beat: null, lamps: null, rays: null };
const DISCO_COLOURS = ['#ff2a6d', '#05d9e8', '#ffd60a', '#2ecc40', '#b967ff', '#ff8a00'];
const DISCO_TEMPO = { leaderboard: { bpm: 138, first: 0 }, final: { bpm: 117, first: 0 } };   // if beats.txt doesn't say
function updateDisco() {
  const mode = !S || S.paused ? null : S.phase === 'final' ? 'final' : S.phase === 'scores' ? 'leaderboard' : ['lobby', 'cover'].includes(S.phase) ? 'lobby' : null;
  if (mode === DISCO.mode) return;
  DISCO.mode = mode;
  $('disco').className = mode ? 'on ' + mode : '';
  if (!mode || mode === 'lobby') { cancelAnimationFrame(DISCO.raf); DISCO.raf = 0; return; }   // the lobby's spotlights move by themselves (screen.css)
  DISCO.lamps = DISCO.lamps || [...document.querySelectorAll('#disco .lamp')];
  DISCO.rays = DISCO.rays || [...document.querySelectorAll('#disco .ray')];
  DISCO.t0 = performance.now(); DISCO.beat = null;
  if (!DISCO.raf) DISCO.raf = requestAnimationFrame(discoFrame);
}
// How many beats into the music we are (counting from its first beat), from the track's own clock
function discoBeats() {
  const T = (M.info && M.info.tempo && M.info.tempo[DISCO.mode]) || DISCO_TEMPO[DISCO.mode], bed = M.bed;
  let t = (performance.now() - DISCO.t0) / 1000 + T.first;
  if (bed && bed.key === DISCO.mode && !bed.dead && !bed.el.paused && bed.el.readyState >= 2) {
    t = bed.el.currentTime - ((ac && (ac.outputLatency || ac.baseLatency)) || 0);   // what you hear lags the track a little
  }
  return (t - T.first) * T.bpm / 60;
}
function discoFrame() {
  if (!DISCO.mode) { DISCO.raf = 0; return; }
  DISCO.raf = requestAnimationFrame(discoFrame);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const beats = discoBeats(), k = Math.floor(beats), flash = still ? 0 : Math.exp(-(beats - k) * 4.5);   // bright on the beat, fading before the next
  if (k !== DISCO.beat) {                                       // each beat: new colours (the pattern moves on every bar of 4)
    DISCO.beat = k;
    const shift = Math.floor(k / 4) * 2 + (k & 1);
    DISCO.lamps.forEach((el, i) => el.style.setProperty('--c', DISCO_COLOURS[(i + shift) % DISCO_COLOURS.length]));
    DISCO.rays.forEach((el, i) => el.style.setProperty('--c', DISCO_COLOURS[(i * 2 + shift + 3) % DISCO_COLOURS.length]));
  }
  // half the lamps on each beat, taking turns, and all of them on the last beat of each bar
  DISCO.lamps.forEach((el, i) => { const lit = still || (k & 3) === 3 || ((i + k) & 1) === 0; el.style.opacity = (lit ? .3 + .7 * flash : .08).toFixed(3); });
  DISCO.rays.forEach((el, i) => {
    el.style.transform = `rotate(${(still ? 0 : Math.sin(beats * Math.PI / 4 + i * 1.7) * 32).toFixed(1)}deg)`;   // one sweep each way every 8 beats
    el.style.opacity = (.3 + .5 * flash).toFixed(3);
  });
}
