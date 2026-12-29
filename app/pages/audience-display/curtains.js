// Audience display: the curtains: the intro, and curtain up.
// ---------- the curtains ----------
// The game starts with the curtains closed: red curtains in the dark, with a few dim spotlights drifting slowly over
// them, in silence, for as long as it takes. "Start the show" on the host panel fades those out, the studio's name
// comes and goes in the dark, then the opening plays: the lobby music from the top, brighter spotlights roaming for
// CURTAIN_AT seconds (gathering on the logo at the end), and the curtain flies up on the beat. It follows the music's
// own clock, so the curtain goes up on the same beat every time. "Close the curtains" fades everything to black,
// 3 seconds of quiet, then the curtains are closed again, waiting. The curtains are always the red ones, whatever the
// theme (the logo is the theme's).
const CURTAIN_AT = 12, RISE = 3, IN = { active: false, idle: false, preroll: false, run: 0, key: null, idleT: 0, idleSpots: 0, sign: 0, surge: 0 };
const smooth = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
function checkCurtain() {
  const c = S.curtain;
  if (!c || c.key === IN.key) return;
  const first = IN.key === null; IN.key = c.key;
  if (first) { if (!c.open) closeCurtains(true); return; }     // just opened: show the curtains if they're closed
  if (c.open) raiseCurtain(); else closeCurtains(false);
}
const SPOTS = [ { ax:.34, ay:.17, wx:.41, wy:.57, px:0,   py:1.1, r:.15 },
                { ax:.31, ay:.2,  wx:.33, wy:.44, px:2.3, py:.2,  r:.13 },
                { ax:.37, ay:.15, wx:.52, wy:.36, px:4.2, py:2.7, r:.14 } ];
// A neon logo glows by itself in the dark (0 = off, 1 = lit), and lights up the curtain around it a little
function setSign(lit) { IN.sign = neonOn() ? lit : 0; $('introNeon').style.opacity = IN.sign.toFixed(3); $('introStrap').style.opacity = Math.pow(IN.sign, 1.25).toFixed(3); }
// Switched on: it blinks twice, then catches (t = seconds since)
const signCatch = t => t < 0 ? 0 : t < .09 ? .8 : t < .42 ? .05 : t < .52 ? .9 : t < .95 ? .1 : 1;
function curtainTo(move) { $('introCurtain').style.transform = $('introSign').style.transform = move; }
// ambient: how much of the curtain shows outside the spotlights; spots: their brightness; meet: 1 = all on the logo
function drawLight(T, ambient, spots, meet = 0) {
  const c = $('introLight'), x = c.getContext('2d'), W = c.width, H = c.height;
  x.globalCompositeOperation = 'source-over';
  const a = Math.round(255 * ambient); x.fillStyle = `rgb(${a},${a},${a})`; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'lighter';
  if (IN.sign > 0) {
    const glow = Math.pow(IN.sign, 1.7);                      // (a dim sign lights up next to nothing)
    x.save(); x.translate(.5 * W, .41 * H); x.scale(1, .62);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, .36 * W);
    g.addColorStop(0, `rgba(255,214,190,${.3 * glow})`); g.addColorStop(.45, `rgba(255,205,180,${.17 * glow})`); g.addColorStop(1, 'rgba(255,205,180,0)');
    x.fillStyle = g; x.fillRect(-.5 * W, -H, W, 2 * H); x.restore();
  }
  if (spots <= 0) return;
  SPOTS.forEach((p, i) => {
    let px = .5 + p.ax * Math.sin(T * p.wx + p.px), py = .45 + p.ay * Math.sin(T * p.wy + p.py);
    px += (.5 + (i - 1) * .03 - px) * meet; py += (.41 - py) * meet;
    const r = p.r * (1 + .3 * meet) * W;
    x.save(); x.translate(px * W, py * H); x.scale(1, 1.22);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(255,247,230,${.95 * spots})`); g.addColorStop(.5, `rgba(255,241,214,${.8 * spots})`);
    g.addColorStop(.78, `rgba(255,236,205,${.28 * spots})`); g.addColorStop(1, 'rgba(255,236,205,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill(); x.restore();
  });
}
// Light only the curtain: below its hem (as it rises) the lobby shows through untouched
function clearBelow(rise) {
  if (rise <= 0) return;
  const c = $('introLight'), x = c.getContext('2d'), hem = Math.max(0, Math.round(c.height * (1 - 1.03 * rise)));
  x.clearRect(0, hem, c.width, c.height - hem);
}
function curtainsShut() {
  const box = $('curtainUp');
  box.classList.add('on');
  curtainTo('none'); $('introValance').style.opacity = '1';
}
const IDLE = { ambient: .022, spots: .27, speed: .35, sign: .1 };   // waiting: slow, very dim, the neon sign almost lost in the dark
// The studio's name, in the dark before the music: "vaguely" fades in, "technical." lights up a letter at a time, and
// it fades away. STUDIO_CUT: how much of the picture (%) is still hidden after each letter. studio.opus is the sound that
// goes with it: a note for each letter, so its timings have to match STUDIO.
const STUDIO_CUT = [53, 47.3, 40.6, 34, 27.6, 20.8, 18.2, 11.8, 5, 2.2, 0], STUDIO = { name: .7, letters: 1, each: .09, out: 3.3, end: 4.2 };
const STUDIO_LEVEL = .42, studioFile = fetch('/screen/studio.opus').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
let studioBuf = null;
async function studioSound() {                                    // starts the sound, and returns a way to stop it
  const quiet = () => {};
  if (!ac || ac.state !== 'running') return quiet;
  try {
    if (!studioBuf) { const raw = await studioFile; if (!raw) return quiet; studioBuf = await ac.decodeAudioData(raw.slice(0)); }
    const src = ac.createBufferSource(), g = ac.createGain();
    g.gain.value = STUDIO_LEVEL; src.buffer = studioBuf; src.connect(g).connect(M.loaded ? M.master : ac.destination); src.start();
    return () => { try { ramp(g, 0, .25); src.stop(ac.currentTime + .3); } catch (e) {} };
  } catch (e) { return quiet; }
}
async function studioName(still) {
  const hush = await studioSound();
  const box = $('introStudio'), letters = !(S && S.settings.themeFx === false), t0 = performance.now();   // ("Moving extras" off: it just fades)
  await new Promise(done => (function frame() {
    const t = (performance.now() - t0) / 1000, n = letters ? Math.floor((t - STUDIO.letters) / STUDIO.each) + 1 : 10;
    if (!still() || t >= STUDIO.end) { if (!still()) hush(); box.style.opacity = '0'; return done(); }
    box.style.setProperty('--hide', STUDIO_CUT[Math.min(10, Math.max(0, n))] + '%');
    box.style.opacity = (smooth(t / STUDIO.name) * (1 - smooth((t - STUDIO.out) / .6))).toFixed(3);
    requestAnimationFrame(frame);
  })());
}
function soundHint(text) {
  const box = $('curtainUp'), need = M.files && (!ac || ac.state !== 'running');   // an ordinary browser: sound needs a click
  if (need) $('introHint').textContent = text;
  box.classList.toggle('ask', !!need);
  return need;
}

async function closeCurtains(fromLoad) {
  const run = ++IN.run, still = () => run === IN.run, box = $('curtainUp'), black = $('introBlack');
  IN.active = false; IN.preroll = false;
  if (!fromLoad && !(box.classList.contains('on') && IN.idle)) {
    // Fade the picture and the music out slowly, then 3 seconds of black and quiet
    if (!box.classList.contains('on')) {
      box.classList.add('on'); curtainTo('translateY(-103%)'); $('introValance').style.opacity = '0'; setSign(0); drawLight(0, 1, 0); clearBelow(1);
    }
    black.style.transition = 'opacity 3s linear'; black.style.opacity = '0'; void black.offsetWidth; black.style.opacity = '1';
    if (ac && M.duck) ramp(M.duck, 0, 3);
    await sleep(6000);
    if (!still()) return;
  }
  // Closed, in the dark, with dim spotlights drifting slowly. No music (it starts with the show).
  IN.idle = true;
  if (M.bed) { dropBed(M.bed, .05); M.bed = null; }
  setTimeout(() => { if (still() && ac && M.duck) ramp(M.duck, 1, .1); }, 300);
  curtainsShut();
  black.style.transition = 'none'; black.style.opacity = '1'; void black.offsetWidth;
  black.style.transition = 'opacity 2.5s ease'; black.style.opacity = '0';
  const t0 = performance.now();
  (function frame() {
    if (!still()) return;
    const t = (performance.now() - t0) / 1000;
    IN.idleT = 20 + t * IDLE.speed; IN.idleSpots = IDLE.spots * smooth(t / 3);
    IN.surge *= .975;                                           // a flicker lifts the sign out of the dark for a moment (neon.js)
    setSign(IDLE.sign * signCatch(t - 1.2) + IN.surge); drawLight(IN.idleT, IDLE.ambient, IN.idleSpots);
    soundHint('Click once to allow sound');
    requestAnimationFrame(frame);
  })();
}

async function raiseCurtain() {
  const run = ++IN.run, still = () => run === IN.run, box = $('curtainUp'), black = $('introBlack');
  const fromIdle = IN.idle && box.classList.contains('on');
  IN.idle = false; IN.active = true;
  IN.preroll = true;                    // no music until the opening itself starts it, from the top (anything playing fades out)
  if (M.loaded) updateBed();
  if (fromIdle) {
    // the dim spotlights fade out, then a moment of darkness
    const from = IN.idleSpots, lit = IN.sign, t0 = performance.now(), T0 = IN.idleT;
    await new Promise(done => (function frame() {
      if (!still()) return done();
      const k = (performance.now() - t0) / 1600;
      setSign(lit * (1 - smooth(k))); drawLight(T0 + k * 1.6 * IDLE.speed, IDLE.ambient * (1 - smooth(k)), from * (1 - smooth(k)));
      if (k >= 1) return done();
      requestAnimationFrame(frame);
    })());
    await sleep(500);
  } else {                                                        // (not showing the closed curtains: start from black)
    curtainsShut(); black.style.transition = 'none'; black.style.opacity = '1'; setSign(0); drawLight(0, 0, 0);
  }
  if (!still()) return;
  // Wait for the sound: the music files to load, and (in an ordinary browser) a click to allow sound
  const t0 = performance.now();
  while (still()) {
    const loading = M.files && !M.loaded && performance.now() - t0 < 10000;
    const needClick = soundHint('Click to start the show') && performance.now() - t0 > 600;
    if (!needClick && !loading) break;
    await sleep(150);
  }
  box.classList.remove('ask');
  if (!still()) return;
  await studioName(still);
  if (!still()) return;
  // The lobby music from the top, as the spotlights come on
  IN.preroll = false;
  let el = null;
  if (M.loaded && ac && ac.state === 'running') {
    if (M.bed && M.bed.key !== (bedWanted() || {}).key) { dropBed(M.bed, .3); M.bed = null; }
    const bed = M.bed || updateBed(0);
    if (bed) {
      el = bed.el; ramp(bed.g, bed.level, .05);
      try { el.currentTime = 0; } catch (e) {}
      el.play().catch(() => {});
      await bedStarted(bed);
    }
    if (M.duck) ramp(M.duck, 1, .05);
  }
  if (!still()) return;
  const start = performance.now();
  const clock = () => el && !el.paused && el.currentTime > 0 && el.duration > CURTAIN_AT + RISE ? el.currentTime : (performance.now() - start) / 1000;
  await new Promise(done => {
    (function frame() {
      if (!still()) return done();
      const T = clock();
      const p = Math.min(1, Math.max(0, (T - CURTAIN_AT) / RISE)), rise = 1 - Math.pow(1 - p, 2.2);   // off on the beat, slowing at the top
      curtainTo(`translateY(${(-103 * rise).toFixed(2)}%)`);
      $('introBlack').style.opacity = fromIdle ? '0' : (1 - smooth(T / 1.4)).toFixed(3);
      $('introValance').style.opacity = (1 - smooth((T - CURTAIN_AT - RISE * .55) / 1)).toFixed(3);   // (the red theme has its own)
      const up = smooth((T - CURTAIN_AT) / 1.7);                                   // stage lights come up as it rises
      setSign(signCatch(T - (CURTAIN_AT - 1.6)));                                    // the lights meet on the logo, and the sign comes on
      drawLight(T, .05 + .95 * up, smooth(T / 1.8) * (1 - smooth((T - CURTAIN_AT) / 1.3)), smooth((T - (CURTAIN_AT - 2.7)) / 2.4));
      clearBelow(rise);
      if (T >= CURTAIN_AT + RISE + .6) return done();
      requestAnimationFrame(frame);
    })();
  });
  if (!still()) return;
  box.classList.remove('on'); IN.active = false;
  if (S && S.phase === 'lobby') announce('welcome', 300);
  if (M.loaded) updateBed();                                                  // e.g. on to the quiz music if a quiz has started
}
