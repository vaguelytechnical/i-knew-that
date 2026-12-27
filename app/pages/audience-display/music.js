// Audience display: music: the bed music under everything, and the countdown music.
// ---------- music ----------
// Under everything: sounds/music/lobby.* in the lobby, one track from sounds/music/quiz/ (picked at random each quiz)
// during a quiz; music/leaderboard.* on the leaderboard and music/final.* on the final scores (each with party lights
// on the beat: see disco.js); music/answering.* or the countdown music takes over while the buzzers are open; effects/right and wrong
// play per answer; sounds/buzzers/* are the players' buzzer sounds. Every file is optional.
const BG_LEVEL = 0.35;   // background sits quietly under everything
const M = { files:false, loaded:false, loading:false, buf:{}, voice:{}, info:null, bed:null, quizPick:null, lastQuizPick:null, music:null, win:null, vol:-1, note:'', gen:0,
            countdown:{}, cdCache:new Map(), cdPrepared:null, lastTrack:null };

function ensureGraph() {
  if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
  if (!M.master) {
    M.master = ac.createGain(); M.master.gain.value = 0; M.master.connect(ac.destination);
    M.duck = ac.createGain(); M.duck.gain.value = 1;      // music only (quietened while a clip plays)
    M.talk = ac.createGain(); M.talk.gain.value = 1; M.duck.connect(M.talk); M.talk.connect(M.master);   // (and while the announcer talks)
    M.gBg = ac.createGain(); M.gBg.gain.value = BG_LEVEL; M.gBg.connect(M.duck);
    ac.addEventListener('statechange', () => { reportMusic(); render(); });
  }
}

function stopAllMusic() {
  if (M.bed) dropBed(M.bed, .05);
  try { M.music && M.music.src.stop(); } catch (e) {}
  M.bed = null; M.music = null; M.win = null;
  BA.music = stopLoop(BA.music, .05); BA.tick = stopLoop(BA.tick, .05);
}

// (Re)load every sound file. Background starts the moment it's decoded; the rest load after.
async function initMusic() {
  const gen = ++M.gen;                          // a newer reload cancels an older one
  M.loading = true; M.note = ''; reportMusic();
  let info;
  try { info = await (await fetch('/music.json', { cache: 'no-store' })).json(); }
  catch (e) { M.loading = false; M.note = 'Could not reach the game to load sounds'; reportMusic(); return render(); }
  stopAllMusic(); M.buf = {}; M.voice = {}; M.loaded = false;
  M.countdown = info.countdown || {}; M.cdCache = new Map(); M.cdPrepared = null;
  M.info = info;
  M.files = !!info.any;
  if (!M.files) { M.loading = false; reportMusic(); return render(); }
  ensureGraph();
  tryResume();
  const failed = [];
  const load = async (key, url) => {
    if (!url) return;
    try { M.buf[key] = await ac.decodeAudioData(await (await fetch(url, { cache: 'no-store' })).arrayBuffer()); }
    catch (e) { failed.push(decodeURIComponent(url.split('/').pop())); }
  };
  updateBed();
  await bedStarted(M.bed);
  if (gen !== M.gen) return;
  M.loaded = true; M.vol = -1; applyVolume(); reportMusic(); render();
  await Promise.all([load('answering', info.answering), load('right', info.right), load('wrong', info.wrong),
    load('tick', info.tick), load('explode', info.explode),
    ...(info.buzzers || []).map(b => load('buzz:' + b.id, b.url)),
    // (the announcer's lines stay compressed until he says them: unpacked, they'd take about 100 MB)
    ...Object.values(info.announcer || {}).flat().map(async u => { try { const r = await fetch(u, { cache: 'no-store' }); if (r.ok) M.voice[u] = await r.arrayBuffer(); } catch (e) {} })]);
  if (gen !== M.gen) return;
  M.loading = false;
  if (failed.length) M.note = M.note ? `${M.note}, ${failed.join(', ')}` : `Couldn't play: ${failed.join(', ')}`;
  if (S && S.phase === 'question') prepareCountdown();
  reportMusic(); render();
}

// ---------- bed music: the music under everything ----------
// Lobby: music/lobby (a little louder: nothing else is playing). During a quiz: a track from music/quiz/, picked at
// random when the quiz starts (not the same as last time), looping. Every track streams from its file as it plays
// (decoded whole, a 15-minute track would take about 700 MB), and changing track fades one out as the next fades in.
const LOBBY_LEVEL = 1.6, PARTY_LEVEL = 1.5;                   // (the leaderboard and final music: nothing else is playing)
function bedWanted() {
  const I = M.info || {};
  if (IN.idle || IN.preroll || !S) return null;                // curtains closed, waiting (or fading out for the show): quiet
  if (IN.active || S.phase === 'lobby') {
    if (I.lobby) return { key: 'lobby', urls: [I.lobby], level: LOBBY_LEVEL };
  } else if (S.phase === 'final' && I.final) return { key: 'final', urls: [I.final], level: PARTY_LEVEL };
  else if (S.phase === 'scores' && I.leaderboard) return { key: 'leaderboard', urls: [I.leaderboard], level: PARTY_LEVEL };
  else if ((I.quiz || []).length) {
    if (!M.quizPick || !I.quiz.includes(M.quizPick)) {
      const pool = I.quiz.length > 1 ? I.quiz.filter(u => u !== M.lastQuizPick) : I.quiz;
      M.quizPick = M.lastQuizPick = pool[Math.floor(Math.random() * pool.length)];
    }
    return { key: 'quiz ' + M.quizPick, urls: [M.quizPick], level: 1 };
  }
  return null;
}
function updateBed(fade = 1.2) {
  if (!ac || !M.info || !M.gBg) return;
  if (S && S.phase === 'lobby' && !IN.active) M.quizPick = null;              // the next quiz picks its own track
  const want = bedWanted(), key = want ? want.key : null;
  if ((M.bed ? M.bed.key : null) === key) return M.bed;
  if (M.bed) dropBed(M.bed, fade);
  M.bed = want ? makeBed(want, fade) : null;
  return M.bed;
}
function makeBed(w, fade) {
  const order = w.shuffle ? w.urls.slice().sort(() => Math.random() - .5) : w.urls.slice();
  const el = new Audio(); el.preload = 'auto'; el.loop = order.length === 1;
  const g = ac.createGain(); g.gain.value = 0; g.connect(M.gBg);
  const bed = { key: w.key, el, g, level: w.level, node: ac.createMediaElementSource(el), dead: false };
  bed.node.connect(g);
  let i = 0;
  bed.play = () => { if (!bed.dead) { el.src = order[i]; el.play().catch(() => {}); } };
  el.addEventListener('ended', () => { if (bed.dead) return; i = (i + 1) % order.length; bed.play(); });
  el.addEventListener('error', () => {
    if (bed.dead || !el.getAttribute('src')) return;
    const name = decodeURIComponent(order[i].split('/').pop());
    if (!M.note.includes(name)) { M.note = (M.note ? M.note + ', ' : 'Couldn\'t play: ') + name; reportMusic(); render(); }
    if (order.length > 1) { i = (i + 1) % order.length; setTimeout(bed.play, 1000); }
  });
  bed.play();
  if (fade > 0) ramp(g, w.level, fade); else g.gain.value = w.level;
  return bed;
}
function dropBed(bed, secs) {
  bed.dead = true;
  if (ac) ramp(bed.g, 0, secs);
  setTimeout(() => { try { bed.el.pause(); bed.el.removeAttribute('src'); bed.el.load(); bed.node.disconnect(); bed.g.disconnect(); } catch (e) {} }, secs * 1000 + 100);
}
// Resolves once the track is playing (or has failed, or after 8 seconds)
function bedStarted(bed) {
  if (!bed) return Promise.resolve();
  if (!bed.el.paused && bed.el.readyState >= 3) return Promise.resolve();
  return new Promise(ok => { bed.el.addEventListener('playing', ok, { once: true }); bed.el.addEventListener('error', ok, { once: true }); setTimeout(ok, 8000); });
}

// Browsers can pause audio (no click yet, device change, screen off). Keep trying to get it going.
function tryResume() {
  if (ac && ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {});
  if (M.bed && !M.bed.dead && M.bed.el.paused && M.bed.el.getAttribute('src')) M.bed.el.play().catch(() => {});
}

function ramp(g, v, secs) { const now = ac.currentTime; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(v, now + secs); }

// ---------- countdown music ----------
// sounds/music/countdown/<N> seconds/*: while the buzzers are open, a random track from the folder that matches
// the answer time plays, started so that its ending lands exactly as the timer hits zero.
// No track for that time: music/answering loops instead. Classic: music stops when someone buzzes in.
function countdownFolder(secs) {
  const times = Object.keys(M.countdown).map(Number).sort((a, b) => a - b);
  if (!times.length) return null;
  if (times.includes(secs)) return secs;
  const longer = times.find(t => t >= secs);               // a longer track: start part-way in
  return longer !== undefined ? longer : times[times.length - 1];
}
function pickTrack(secs) {
  const f = countdownFolder(secs);
  if (f === null) return null;
  const all = M.countdown[f], fresh = all.filter(t => t.id !== M.lastTrack);
  const list = fresh.length ? fresh : all;
  const t = list[Math.floor(Math.random() * list.length)];
  M.lastTrack = t.id;
  return t;
}
function loadTrack(t) {
  if (!M.cdCache.has(t.id)) {
    M.cdCache.set(t.id, fetch(t.url, { cache: 'no-store' }).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).catch(() => null));
    if (M.cdCache.size > 4) M.cdCache.delete(M.cdCache.keys().next().value);   // keep memory use small
  }
  return M.cdCache.get(t.id);
}
// While the question is read out, choose and decode the next track so it can start instantly
function prepareCountdown() {
  if (!M.loaded || !S) return;
  const secs = S.settings.seconds, t = pickTrack(secs);
  M.cdPrepared = t ? { secs, buf: loadTrack(t) } : null;
}

// Music plays while the buzzers are open (Classic: only while waiting for someone to buzz)
function musicWindow() {
  if (!S || S.phase !== 'answering' || !S.timer || S.paused) return null;
  if (S.classic) return S.classic.stage === 'buzz' ? `${S.qNumber}-${S.classic.round}` : null;
  return `${S.qNumber}`;
}
function updateMusicWindow() {
  if (!M.loaded) return;
  const win = musicWindow();
  if (win === M.win) return;
  if (M.win) endWindow();
  M.win = win;
  if (win) startWindow(win);
}
async function startWindow(key) {
  const endAt = ac.currentTime + Math.max(0, (timerEnd - performance.now()) / 1000);   // same clock as the dial
  let prep = M.cdPrepared && M.cdPrepared.secs === S.settings.seconds ? M.cdPrepared : null;
  M.cdPrepared = null;
  if (!prep) { const t = pickTrack(S.settings.seconds); if (t) prep = { buf: loadTrack(t) }; }
  if (prep) {
    const buf = await prep.buf;
    if (M.win !== key) return;                            // buzzers closed while it loaded
    if (buf) { playCountdown(buf, endAt); if (S.classic) prepareCountdown(); return; }  // (Classic: ready for a steal)
  }
  if (M.buf.answering) playLoop(M.buf.answering);
}
function playCountdown(buf, endAt) {
  const now = ac.currentTime;
  let startAt = endAt - buf.duration, offset = 0;
  if (startAt < now) { offset = now - startAt; startAt = now; }   // longer than the timer: join part-way through
  const g = ac.createGain(); g.gain.value = 0; g.connect(M.duck);
  const src = ac.createBufferSource(); src.buffer = buf; src.connect(g); src.start(startAt, offset);
  g.gain.setValueAtTime(0, startAt); g.gain.linearRampToValueAtTime(1, startAt + (offset > 0 ? 0.25 : 0.03));
  M.gBg.gain.cancelScheduledValues(now); M.gBg.gain.setValueAtTime(M.gBg.gain.value, now);
  M.gBg.gain.setValueAtTime(M.gBg.gain.value, Math.max(now, startAt - 0.4));        // shorter track: background until it starts
  M.gBg.gain.linearRampToValueAtTime(0, Math.max(now + 0.05, startAt));
  M.music = { src, g };
}
function playLoop(buf) {
  const g = ac.createGain(); g.gain.value = 0; g.connect(M.duck);
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(g); src.start();
  M.music = { src, g };
  ramp(g, 1, 0.3); ramp(M.gBg, 0, 0.4);
}
function endWindow() {
  if (M.music) { const { src, g } = M.music; ramp(g, 0, 0.35); try { src.stop(ac.currentTime + 0.45); } catch (e) {} M.music = null; }
  if (S && S.phase === 'answering') ramp(M.gBg, 0, 0.3);  // Classic: quiet while the buzzer answers
}

// Classic: while the player who buzzed in picks their answer, the bomb music (Hot Pursuit) plays, from the start each time
let answerMusic = null, answerKey = null;
function updateAnswerMusic() {
  if (!M.loaded || !ac) return;
  const C = S && S.phase === 'answering' && !S.paused ? S.classic : null;
  const key = C && C.stage === 'answer' && M.info && M.info.bomb ? `${S.qNumber}-${C.round}-${C.buzzer}` : null;
  if (key === answerKey) return;
  answerKey = key;
  if (answerMusic) answerMusic = stopLoop(answerMusic, .35);
  if (key) answerMusic = streamLoop(M.info.bomb, M.duck, PTB_LEVEL);
}

// Buzzers closed: background comes back
function stopAnswering() {
  if (!M.loaded) return;
  if (M.win) { endWindow(); M.win = null; }
  ramp(M.gBg, BG_LEVEL, 1.2);
}

function playSound(name) {
  if (!M.loaded || !M.buf[name] || ac.state !== 'running') return false;
  const src = ac.createBufferSource(); src.buffer = M.buf[name]; src.connect(M.master); src.start();
  return true;
}

function applyVolume() {
  if (!M.loaded || !S || S.volume === M.vol) return;
  M.vol = S.volume;
  M.master.gain.setTargetAtTime(Math.pow(S.volume / 10, 1.6), ac.currentTime, 0.1);
}

// none | loading | blocked | playing | error
function soundState() {
  if (!M.files) return M.note ? 'error' : 'none';
  if (!ac || ac.state !== 'running') return 'blocked';
  if (!M.loaded) return 'loading';
  return M.note ? 'error' : 'playing';
}
let lastReport = '';
function reportMusic() {
  const msg = { t:'music', ready: soundState() === 'playing' || (soundState() === 'error' && M.loaded && ac.state === 'running'), status: soundState(), note: M.note, loading: M.loading };
  const key = JSON.stringify(msg);
  if (key !== lastReport && send(msg)) lastReport = key;
  $('soundBanner').style.display = M.files && ac && ac.state !== 'running' ? 'block' : 'none';
}

// Started by start.js, once every part of the page has loaded
function startMusic() {
  setInterval(() => { if (M.files) { tryResume(); reportMusic(); } }, 1500);
}
