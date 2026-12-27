// Audience display: sound effects, and the bomb's ticking.
// ---------- sound ----------
let ac = null;
function audio() { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); }
function beep(freq, dur = 0.12, type = 'square', vol = 0.08, delay = 0) {
  if (!ac || ac.state !== 'running') return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
// The host changed someone's score: a little trill, climbing for more points and falling for fewer
function scoreTrill(up) {
  audio();
  const notes = [523, 587, 659, 740, 831, 932, 1047], run = up ? notes : notes.slice().reverse();
  run.forEach((f, i) => { beep(f, .09, 'triangle', .13, i * .062); beep(f * 1.122, .06, 'triangle', .07, i * .062 + .031); });
  beep(up ? 1319 : 392, .3, 'triangle', .13, run.length * .062);
}
// a burst of noise (fuse hiss, explosion)
function noise(dur, vol, delay = 0, lowpass = 1200) {
  if (!ac || ac.state !== 'running') return;
  const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = lowpass; g.gain.value = vol;
  src.connect(f).connect(g).connect(ac.destination); src.start(ac.currentTime + delay);
}
function bigBoom() {
  const b = $('boom'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  const g = $('game'); g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake');
}
// Pass the Bomb's own sounds (all optional, in the sounds folder): music/bomb loops through the game instead of the
// quiz music (streamed from its file), effects/tick loops while a bomb is lit (speeding up as the fuse burns down),
// effects/explode is the bang. Any that are missing use the built-in sounds.
const PTB_LEVEL = 0.6, BA = { music: null, tick: null };
function loopSrc(buf, dest, vol) {
  const g = ac.createGain(); g.gain.value = 0; g.connect(dest);
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(g); src.start();
  ramp(g, vol, .4);
  return { src, g };
}
// A long track that loops, played straight from its file (decoding three minutes of music would take 65 MB)
function streamLoop(url, dest, vol) {
  const el = new Audio(); el.preload = 'auto'; el.loop = true; el.src = url;
  const g = ac.createGain(); g.gain.value = 0; g.connect(dest);
  const node = ac.createMediaElementSource(el); node.connect(g);
  el.play().catch(() => {});
  ramp(g, vol, .4);
  return { g, el, stop(secs) { ramp(g, 0, secs); setTimeout(() => { try { el.pause(); el.removeAttribute('src'); el.load(); node.disconnect(); g.disconnect(); } catch (e) {} }, secs * 1000 + 100); } };
}
function stopLoop(x, secs = .4) {
  if (!x) return null;
  if (x.stop) { x.stop(secs); return null; }
  ramp(x.g, 0, secs); try { x.src.stop(ac.currentTime + secs + .05); } catch (e) {}
  return null;
}
function bombAudio() {
  if (!M.loaded || !ac) return;
  const on = S.phase === 'bomb' && !S.paused;                                    // paused: the usual pause music instead
  const wantMusic = on && !!(M.info && M.info.bomb), wantTick = on && S.bomb.stage === 'live' && !!M.buf.tick;
  if (wantMusic && !BA.music) BA.music = streamLoop(M.info.bomb, M.duck, PTB_LEVEL);
  if (!wantMusic && BA.music) BA.music = stopLoop(BA.music, .8);
  if (wantTick && !BA.tick) BA.tick = loopSrc(M.buf.tick, M.master, 1);
  if (!wantTick && BA.tick) BA.tick = stopLoop(BA.tick, .15);
}
// Pass the Bomb: tick-tock, faster as the hidden fuse burns down; the bomb shakes harder too
let bombFuse = { end: 0, total: 1 }, nextTick = 0, tickTock = false;
const SFX = {
  join: () => { beep(660); beep(990, .15, 'square', .08, .1); },
  ping: () => beep(440, .06),
  answer: () => beep(520, .08, 'triangle', .12),
  go: () => { beep(880, .1); beep(880, .1, 'square', .08, .15); beep(1320, .25, 'square', .08, .3); },
  lock: () => beep(300, .08, 'sawtooth', .06),
  right: () => { beep(880, .1, 'triangle', .15); beep(1320, .22, 'triangle', .15, .1); },
  wrong: () => beep(150, .35, 'sawtooth', .09),
  final: () => [523,659,784,1047].forEach((f,i) => beep(f, .3, 'triangle', .15, i*.18)),
  scores: () => [659,784,988].forEach((f,i) => beep(f, .16, 'triangle', .12, i*.11)),
  tiebreak: () => { [196,196,196,262].forEach((f,i) => beep(f, i === 3 ? .5 : .16, 'sawtooth', .07, i*.2)); },
  intro: () => [392,523,659,784].forEach((f,i) => beep(f, .18, 'triangle', .13, i*.12)),
  pause: () => { beep(660, .14, 'triangle', .12); beep(440, .22, 'triangle', .12, .15); },
  resume: () => { beep(440, .14, 'triangle', .12); beep(660, .22, 'triangle', .12, .15); },
  tick: () => beep(1200, .03, 'square', .04),
  miniResults: () => [523,659,784,1047].forEach((f,i) => beep(f, .3, 'triangle', .15, i*.18)),
  miniEarly: () => { beep(220, .25, 'sawtooth', .09); beep(165, .3, 'sawtooth', .09, .2); },     // false start
  miniOut: () => beep(130, .35, 'sawtooth', .08),                                                    // out of Colour Memory
  bombLit: () => noise(.7, .22, 0, 5000),
  bombPass: () => { beep(500, .07, 'square', .07); beep(800, .07, 'square', .07, .06); beep(1200, .12, 'square', .07, .12); },
  boom: () => {
    BA.tick = stopLoop(BA.tick, .03);                                             // the ticking stops dead
    if (BA.music) { ramp(BA.music.g, .12, .08); setTimeout(() => { if (BA.music) ramp(BA.music.g, PTB_LEVEL, 1.5); }, 2600); }
    if (!(M.loaded && M.buf.explode && playSound('explode'))) { noise(1.8, .95, 0, 900); beep(70, .9, 'sine', .5); beep(45, 1.3, 'triangle', .45, .05); }
    bigBoom();
  },
};
// Hide the mouse pointer when it hasn't moved for 3 seconds
let cursorTimer = null;
function wakeCursor() { document.documentElement.classList.remove('nocursor'); clearTimeout(cursorTimer); cursorTimer = setTimeout(() => document.documentElement.classList.add('nocursor'), 3000); }

// Started by start.js, once every part of the page has loaded
function startSoundEffects() {
  (function bombLoop() {
    if (S && S.phase === 'bomb' && S.bomb.stage === 'live' && !S.paused && S.bomb.fuse) {
      const now = performance.now(), frac = Math.max(0, (bombFuse.end - now) / bombFuse.total);
      if (BA.tick) BA.tick.src.playbackRate.setTargetAtTime(1 + 0.75 * Math.pow(1 - frac, 2), ac.currentTime, .3);   // the tick speeds up
      else if (now >= nextTick) { tickTock = !tickTock; beep(tickTock ? 1700 : 1250, .025, 'square', .05); nextTick = now + 110 + 540 * Math.pow(frac, 1.3); }
      const lvl = frac < .15 ? 3 : frac < .4 ? 2 : 1, box = $('bombBox');
      if (box.dataset.lvl != lvl) { box.dataset.lvl = lvl; box.classList.remove('shake1', 'shake2', 'shake3'); box.classList.add('shake' + lvl); }
    }
    requestAnimationFrame(bombLoop);
  })();
  document.addEventListener('mousemove', wakeCursor); wakeCursor();
  document.addEventListener('click', () => { audio(); if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(()=>{}); });
}
