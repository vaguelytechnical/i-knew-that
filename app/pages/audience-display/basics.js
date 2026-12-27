// Audience display: the shared state and helpers, render() (which shows the right screen), and text that has to fit its box.
const COLOURS = ['blue','orange','green','yellow'];
const $ = id => document.getElementById(id);
let S = null, ws, timerEnd = 0, timerTotal = 0;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// ---------- helpers ----------
function show(id) { for (const s of ['lobby','intro','rules','scores','tiebreak','game','final','cover','mini']) $(s).classList.toggle('on', s === id); }
function pingSeat(slot) { document.querySelectorAll(`.podium[data-slot="${slot}"]`).forEach(el => { el.classList.add('ping'); setTimeout(() => el.classList.remove('ping'), 180); }); }
const modeName = () => (S.modes || {})[S.settings.mode] || 'Buzz If You Know';
const modeClass = () => ({ fastest: 'ff', classic: 'classic', bomb: 'classic' })[S.settings.mode] || '';
const BOMB_TAG = '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="bombT" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#707082"/><stop offset=".45" stop-color="#26262f"/><stop offset="1" stop-color="#0a0a0f"/></radialGradient></defs><circle cx="45" cy="60" r="33" fill="#23232c"/><rect x="50" y="20" width="17" height="14" rx="3" transform="rotate(38 58 27)" fill="#3d3d48"/><path d="M63 22 Q70 8 83 11" stroke="#d2a86a" stroke-width="3.5" fill="none" stroke-linecap="round"/><g class="spark"><circle cx="84" cy="10" r="7" fill="#ffb300"/><circle cx="84" cy="10" r="3.5" fill="#fff8d0"/></g><ellipse cx="33" cy="46" rx="9" ry="6" fill="#fff" opacity=".22"/></svg>';
const catName = () => { const c = (S.categories || []).find(c => c.id === S.settings.category); return c ? c.name : 'Any category'; };
const classicNow = () => S.settings.mode === 'classic' || !!S.tiebreak;   // tie-breakers are buzz-in
const isCustom = () => S.settings.source === 'custom' && !!S.settings.custom;
// Tell the host panel how big this screen really is (Settings shows it: the game is made for 1920 x 1080)
let sizeSent = '';
function reportSize(force) {
  if (!ws || ws.readyState !== 1) return;
  const s = { w: innerWidth, h: innerHeight, dpr: +devicePixelRatio.toFixed(2) }, k = JSON.stringify(s);
  if (k !== sizeSent || force) { sizeSent = k; ws.send(JSON.stringify({ t:'size', ...s })); }
}
// The lobby's content (and its status lines) stay above the small print, however many lines it takes
function hintRoom() { const h = document.querySelector('#lobby .hint'); if (h) $('lobby').style.setProperty('--hint-h', h.offsetHeight + 'px'); }
// Who a quiz came from, with the page it came from ("Example Quizzes", "Example.com (example.com/picture-quizzes)")
const shortUrl = u => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
function creditHtml(credit, url) {
  if (!credit) return '';
  const u = shortUrl(url);
  return `Questions from <b>${esc(credit)}</b>` + (u && u.toLowerCase() !== credit.toLowerCase() ? ` (${esc(u)})` : '');
}
const playingCredit = () => (S.load && S.load.credit) ? S.load : null;    // the quiz being played
const qCount = () => isCustom() ? (S.settings.customCount || (S.customChosen || {}).count || '') : S.settings.count;
const levelTag = (id = '') => isCustom()
  ? `<span class="tag custom" ${id ? `id="${id}"` : ''}>${esc(id ? 'Custom quiz' : (S.quizTitle || 'Custom quiz'))}</span>`
  : `<span class="tag ${S.settings.level}" ${id ? `id="${id}"` : ''}>${esc(S.levelLabel || '')}</span>`;
const prettyCat = c => String(c || '').replace(/^(Entertainment|Science): /, '');

// Reveal each player's result one at a time, left to right, with a right or wrong sound each
const REVEAL_GAP = 600;
let revealed = new Set(), revealTimers = [];
function revealPlayers() {
  cancelReveal(); revealed = new Set();
  if (classicNow()) {                                // Classic: results already played as they happened
    S.players.forEach(p => revealed.add(p.slot));
    if (!S.players.some(p => p.tried)) revealTimers.push(setTimeout(() => resultSound(false), 300));
    return;
  }
  const answered = S.players.filter(p => p.choice !== null);
  S.players.filter(p => p.choice === null).forEach(p => revealed.add(p.slot)); // no answer: shown straight away, no sound
  if (!answered.length) { revealTimers.push(setTimeout(() => resultSound(false), 300)); return; }
  answered.forEach((p, i) => revealTimers.push(setTimeout(() => {
    revealed.add(p.slot);
    resultSound(p.correct);
    render();
  }, 400 + i * REVEAL_GAP)));
}
function cancelReveal() { revealTimers.forEach(clearTimeout); revealTimers = []; if (!S || S.phase !== 'reveal') revealed = new Set(); }
function resultSound(right) { if (!playSound(right ? 'right' : 'wrong')) (right ? SFX.right : SFX.wrong)(); }

// A player's own buzzer sound (sounds/buzzers/*), or a beep pitched by seat number
function playBuzzer(sound, slot) {
  if (sound && playSound('buzz:' + sound)) return;
  beep(260 + slot * 70, .28, 'square', .09); beep(260 + slot * 70, .2, 'square', .06, .12);
}

// Buzzers pressed just for fun (the lobby, the start screen, a mini game before it starts) make a sound at most once
// every BUZZ_GAP ms for each player (or once their sound has finished, if it's longer), and only BUZZ_AT_ONCE sounds play
// at a time, so a room full of people pressing their buzzers doesn't get far too loud. Every press still lights up its
// seat. Buzzing in during a question, and the host trying out a player's sound, always make their sound.
const BUZZ_GAP = 2000, BUZZ_AT_ONCE = 3;
const buzzNext = {};                                           // slot -> when that player's next sound may play
let buzzEnds = [];                                             // when each sound playing now finishes
const funPress = () => !!S && (S.phase === 'lobby' || S.phase === 'intro' || (S.phase === 'minigame' && !!S.mini && S.mini.stage === 'ready'));
function buzzSoundOk(m) {
  const now = performance.now(), buf = m.sound && M.buf['buzz:' + m.sound];
  const ms = 1000 * (m.kind === 'ping' ? .1 : buf ? buf.duration : .35);
  buzzEnds = buzzEnds.filter(t => t > now);
  if (now < (buzzNext[m.slot] || 0) || buzzEnds.length >= BUZZ_AT_ONCE) return false;
  buzzNext[m.slot] = now + Math.max(BUZZ_GAP, ms);
  buzzEnds.push(now + ms);
  return true;
}

function playFx(m) {
  if (m.kind === 'join') annJoin();
  if (m.kind === 'claimed') annClaimed(m);
  if (m.kind === 'reveal') return; // each player's result gets its own sound (see revealPlayers)
  if ((m.kind === 'buzz' || m.kind === 'ping' || m.kind === 'join') && !m.preview && funPress() && !buzzSoundOk(m)) return;
  if (m.kind === 'final' && annReady('winner') && S.players.some(p => p.score > 0)) return;   // the fanfare waits for the winner (podium.js)
  if (m.kind === 'clip') return playClip(m.q);
  if (m.kind === 'buzz') return playBuzzer(m.sound, m.slot);
  if (m.kind === 'join') return m.sound ? playBuzzer(m.sound, m.slot) : SFX.join();
  if (m.kind === 'claimed') { claimedFlash(m); return m.sound ? playBuzzer(m.sound, m.slot) : SFX.join(); }
  if (m.kind === 'result') return resultSound(m.right);
  if (m.kind === 'adjust') { annScore(m.up); return scoreTrill(m.up); }
  if (m.kind === 'early') { SFX.miniEarly(); earlyFlash(m); return annEarly(m); }
  if (m.kind === 'steal') { beep(660, .12, 'square', .08); beep(880, .12, 'square', .08, .14); beep(660, .12, 'square', .08, .28); return; }
  if (m.kind === 'go' && M.loaded && (M.buf.answering || countdownFolder(S.settings.seconds) !== null)) return; // the music is the cue
  (SFX[m.kind] || (()=>{}))();
}

let lastPhase = null, wasPaused = false;
function render() {
  if (!S) return;
  applyTheme(S.settings.theme);
  checkCurtain();
  renderClaim();
  updateFx();
  const prev = lastPhase;
  if (S.phase === 'reveal' && lastPhase !== 'reveal') revealPlayers();
  if (S.phase !== 'reveal') cancelReveal();
  if (S.phase === 'question' && lastPhase !== 'question') prepareCountdown();
  updateMusicWindow();
  updateAnswerMusic();
  if (lastPhase === 'answering' && S.phase !== 'answering') stopAnswering();
  if (S.paused && !wasPaused && M.loaded) ramp(M.gBg, BG_LEVEL, 1.2);     // countdown stops, background comes back
  wasPaused = !!S.paused;
  renderPause();
  buzzedIn();
  followClip();
  lastPhase = S.phase;
  applyVolume();
  fitAll(); setTimeout(fitAll, 700);
  $('loading').style.display = S.phase === 'loading' ? 'flex' : 'none';
  miniSound(); bombAudio(); if (M.loaded) updateBed();
  if (S.phase !== 'final' && !(S.phase === 'minigame' && S.mini.stage === 'results')) confetti.stop();
  updateDisco();
  updateAnnouncer(prev);
  if (S.phase !== 'final') podiumStop();
  if (S.phase !== 'scores') boardStop();
  if (S.phase === 'lobby' || S.phase === 'loading') return renderLobby();
  if (S.phase === 'intro') return S.rulesOn ? renderRules() : renderIntro();
  if (S.phase === 'cover') return renderCover();
  if (S.phase === 'scores') return renderScores();
  if (S.phase === 'tiebreak') return renderTiebreak();
  if (S.phase === 'final') { if (prev !== 'final') podiumStart(prev); renderFinal(); return; }
  if (S.phase === 'minigame') return renderMini();
  if (S.phase === 'bomb' && S.bomb.fuse) { bombFuse.end = performance.now() + S.bomb.fuse.left; bombFuse.total = S.bomb.fuse.total; }
  renderGame();
}

// ---------- text that has to stay inside its box (names, answers, the question, titles) ----------
// It shrinks, never below 40% of its normal size, until it fits. Each element is only measured again when
// its text or its box changes.
const FIT = ['.screen.on .podium .base .nm', '#board .bn', '#pScores .pn', '.screen.on .step .nm', '.screen.on .plate .txt',
             '#game.on #qpanel', '#lobby.on .lq-cat', '#cover.on .crow .cn', '.screen.on .ititle', '#buzzIn.on .bn'].join(', ');
function fitText(el, min = 0.4) {
  const key = () => `${el.textContent}|${el.clientWidth}|${el.clientHeight}`;
  if (!el.clientWidth || el._fit === key()) return;
  el.style.fontSize = '';
  // (the display font's letters poke a little above and below their line, so allow for that, but not a whole extra line)
  const range = document.createRange();
  const fits = () => {
    // (exact widths, not rounded ones: a name even a sliver too wide would end in dots. Seats can be mid-animation, hence the scale.)
    const cs = getComputedStyle(el), px = k => parseFloat(cs[k]) || 0, edges = px('paddingLeft') + px('paddingRight') + px('borderLeftWidth') + px('borderRightWidth');
    const whole = cs.boxSizing === 'border-box' ? px('width') : px('width') + edges, scale = el.getBoundingClientRect().width / (whole || 1);
    range.selectNodeContents(el);
    return range.getBoundingClientRect().width / (scale || 1) <= whole - edges + .06 && el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight - el.clientHeight <= px('fontSize') * .3;
  };
  if (!fits()) {
    const base = parseFloat(getComputedStyle(el).fontSize);
    let lo = min, hi = 1;
    for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; el.style.fontSize = `${base * m}px`; if (fits()) lo = m; else hi = m; }
    el.style.fontSize = `${base * lo * .97}px`;                 // a hair smaller, so rounding never clips the last letter
  }
  el._fit = key();
}
let fitQueued = false;
function fitAll() { if (fitQueued) return; fitQueued = true; requestAnimationFrame(() => { fitQueued = false; document.querySelectorAll(FIT).forEach(el => fitText(el)); }); }

// Started by start.js, once every part of the page has loaded
function startBasics() {
  addEventListener('resize', () => { clearTimeout(reportSize.t); reportSize.t = setTimeout(reportSize, 500); });
  addEventListener('resize', () => requestAnimationFrame(hintRoom));
  addEventListener('resize', fitAll);
  // measured before the quiz's own fonts arrived? Measure again once they have
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { document.querySelectorAll('*').forEach(el => { if (el._fit) el._fit = null; }); fitAll(); });
}
