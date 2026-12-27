// Audience display: the questions: the question screen, someone buzzing in, picture, video and sound questions, and the timer.
// ---------- game ----------
let builtQ = null;
function renderGame() {
  show('game');
  const q = S.question; if (!q) return;
  const reveal = S.phase === 'reveal', bomb = S.phase === 'bomb' ? S.bomb : null;
  $('game').classList.toggle('bomb', !!bomb);
  $('qnum').textContent = bomb ? `Bomb ${bomb.n} of ${bomb.of}` : S.practice ? 'Practice question' : S.tiebreak ? `Tie-breaker${S.tiebreak.round > 1 ? ` ${S.tiebreak.round}` : ''}` : `Question ${S.qNumber} of ${S.qTotal}`;
  $('qcat').textContent = prettyCat(q.category);
  const pc = playingCredit(), qct = pc ? `from ${pc.credit}` : '';
  if ($('qCredit').textContent !== qct) $('qCredit').textContent = qct;
  $('qmode').textContent = S.practice ? 'No points' : S.tiebreak ? 'Sudden death' : modeName();
  $('qmode').className = `tag ${S.practice ? 'ff' : S.tiebreak ? 'classic' : modeClass()}`;
  $('qdiff').outerHTML = levelTag('qdiff');

  // answers: build once per question so the reveal wipe only plays once
  if (builtQ !== S.qNumber) {
    builtQ = S.qNumber;
    $('qtext').textContent = q.text;
    buildMedia(q.media);
    $('answers').innerHTML = COLOURS.slice(0, q.answers.length).map(c => `<div class="plate ${c}"><div class="btn"></div><div class="txt"></div><div class="who"></div></div>`).join('');
  }
  [...$('answers').children].forEach((el, i) => {
    const a = q.answers[i];
    if (a !== null && !el.classList.contains('shown')) {
      el.querySelector('.txt').textContent = a;
      el.style.setProperty('--d', S.settings.stepReveal ? '0s' : `${i * 0.12}s`); // all at once: quick ripple
      el.classList.add('shown');
    }
    const boomed = !!bomb && bomb.stage === 'boom', last = bomb && bomb.last;
    el.classList.toggle('win', (reveal || boomed) ? i === q.correct : !!last && last.correct && i === last.choice);
    el.classList.toggle('dim', (reveal || boomed) && i !== q.correct);
    el.classList.toggle('out', (!reveal && !!S.classic && S.classic.wrong.includes(i)) || (!!last && !last.correct && i === last.choice && !boomed));
    // how many picked this answer (each player's own pick shows on their name plate, in its colour)
    const n = reveal ? S.players.filter(p => p.choice === i).length : 0;
    el.querySelector('.who').innerHTML = n ? `<span><b>${n}</b> picked</span>` : '';
  });

  // team totals (playing in teams)
  $('teamBar').classList.toggle('on', !!S.teams);
  if (S.teams) {
    const top = Math.max(0, ...S.teams.map(t => t.score));
    $('teamBar').innerHTML = S.teams.filter(t => t.slots.length).map(t => `<span class="tpill tc-${t.colour} ${t.score === top && top > 0 ? 'lead' : ''}">${esc(t.name)} <b>${reveal ? t.score - S.players.filter(p => p.team === t.i && !revealed.has(p.slot)).reduce((n, p) => n + p.gained, 0) : t.score}</b></span>`).join('');
  }

  // seats: rebuild only when the line-up changes
  const box = $('seats'), key = S.players.map(p => p.slot).join(','), rail = S.players.length > 8;
  $('game').classList.toggle('rail', rail);                    // more than 8 players: down the left-hand side
  box.style.setProperty('--n', S.players.length);
  box.style.gridTemplateColumns = rail ? '' : `repeat(${Math.max(4, S.players.length)}, 1fr)`;
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.innerHTML = S.players.map(p => `<div class="podium" data-slot="${p.slot}"><div class="bombtag">${BOMB_TAG}</div><div class="badge"></div><div class="holdtag">Has the bomb!</div><div class="dome"></div><div class="base"><div class="nm"></div><div class="sc"></div></div></div>`).join('');
  }
  S.players.forEach((p, i) => {
    const el = box.children[i], dome = el.querySelector('.dome'), badge = el.querySelector('.badge');
    ['tc-pink', 'tc-teal', 'tc-purple', 'tc-lime'].forEach(c => el.classList.remove(c));
    if (teamCls(p)) el.classList.add(teamCls(p).trim());
    el.querySelector('.nm').textContent = p.name;
    el.classList.toggle('holder', !!bomb && bomb.stage === 'live' && bomb.holder === p.slot);
    if (bomb) {                                                   // Pass the Bomb: the holder stands up; results on the badge
      const hold = bomb.holder === p.slot, last = bomb.last && bomb.last.slot === p.slot ? bomb.last : null;
      const boomed = bomb.stage === 'boom' && bomb.boom && bomb.boom.slot === p.slot;
      el.querySelector('.sc').textContent = `${p.score} pts`;
      el.classList.toggle('lit', hold);
      el.classList.toggle('buzzing', hold && bomb.stage === 'live');
      el.classList.toggle('right', !!last && last.correct && !boomed);
      el.classList.toggle('wrong', (!!last && !last.correct) || boomed);
      el.classList.remove('none', 'sitout');
      dome.className = 'dome';
      const tag = `${S.qNumber}-${last ? last.correct : ''}-${boomed}`;
      if ((last || boomed) && badge.dataset.tag !== tag) {
        badge.dataset.tag = tag;
        badge.textContent = boomed ? (bomb.boom.lost ? `BOOM! -${bomb.boom.lost}` : 'BOOM!') : last.correct ? `+${bomb.right}` : 'Wrong';
        badge.classList.remove('show'); void badge.offsetWidth; badge.classList.add('show');
      } else if (!last && !boomed) { badge.dataset.tag = ''; badge.classList.remove('show'); }
      return;
    }
    const C = S.classic, classicLive = S.phase === 'answering' && !!C;
    const isClassic = classicNow();
    const done = (reveal && revealed.has(p.slot) && (!isClassic || p.tried)) || (classicLive && p.tried);
    el.querySelector('.sc').textContent = `${reveal && !revealed.has(p.slot) ? p.score - p.gained : p.score} pts`;
    el.classList.toggle('lit', classicLive ? (C.stage === 'wait' ? !!C.culprit && C.culprit.slot === p.slot : C.stage === 'buzz' ? !C.out.includes(p.slot) : C.buzzer === p.slot) : S.phase === 'answering' && p.locked);
    el.classList.toggle('sitout', (!!S.tiebreak && !S.tiebreak.slots.includes(p.slot)) || (classicLive && C.out.includes(p.slot) && !p.tried));   // not in the tie-breaker, or pressed too early too often
    el.classList.toggle('buzzing', classicLive && C.stage === 'answer' && C.buzzer === p.slot);
    el.classList.toggle('right', done && !!p.correct);
    el.classList.toggle('wrong', done && p.tried && !p.correct);
    el.classList.toggle('none', done && !p.tried);
    dome.className = 'dome' + ((reveal || classicLive) && p.choice !== null ? ` pick-${p.choice}` : '');
    [0, 1, 2, 3].forEach(k => el.classList.toggle(`pk-${k}`, done && p.choice === k));
    el.classList.toggle('pk', done && p.choice !== null && p.choice !== undefined);
    const tag = `${S.qNumber}-${p.choice}-${p.tried}-${reveal}`;
    if (done && badge.dataset.tag !== tag) {
      badge.dataset.tag = tag;
      badge.textContent = !p.tried ? 'No answer' : p.choice === null ? 'Too slow' : p.correct ? (reveal && p.gained ? `+${p.gained}` : 'Right!') : 'Wrong';
      badge.classList.remove('show'); void badge.offsetWidth; badge.classList.add('show');
    } else if (!done) { badge.dataset.tag = ''; badge.classList.remove('show'); }
  });

  const st = $('status');
  if (bomb) {
    const nm = slot => (S.players.find(p => p.slot === slot) || {}).name || 'Someone', last = bomb.last;
    st.classList.toggle('go', bomb.stage === 'live'); st.classList.remove('locked');
    st.textContent = bomb.stage === 'boom' ? `BOOM! ${nm(bomb.boom && bomb.boom.slot)}` : last ? (last.correct ? `Right! Over to ${nm(last.to)}!` : `Wrong! Still ${nm(last.slot)}'s!`) : `${nm(bomb.holder)} has the bomb!`;
    $('bombBox').classList.toggle('gone', bomb.stage === 'boom');
    return;
  }
  const waiting = S.phase === 'answering' && !!S.classic && S.classic.stage === 'wait';   // the countdown before the buzzers unlock
  st.classList.toggle('go', S.phase === 'answering' && !waiting);
  st.classList.toggle('locked', S.phase === 'question' || waiting);
  if (S.phase === 'question') st.textContent = 'Buzzers locked';
  else if (waiting) st.textContent = 'Hands off! Wait for it...';
  else if (S.phase === 'answering' && S.classic) {
    const C = S.classic, who = S.players.find(p => p.slot === C.buzzer);
    st.textContent = C.stage === 'answer' ? `${who ? who.name : 'Player'}, answer!` : S.tiebreak ? (C.round > 1 ? 'Still tied! Buzz in!' : 'Buzz in with red!') : C.round === 2 ? 'Steal! Buzz in!' : 'Buzz in with red!';
  }
  else if (S.phase === 'answering') st.textContent = 'Buzz in now!';
  else {
    const winners = S.players.filter(p => p.correct), n = winners.length;
    st.textContent = n === 0 ? 'Nobody got it!' : S.tiebreak ? `${winners[0].name} wins!` : classicNow() ? `${winners[0].name} got it!` : n === S.players.length && n > 1 ? 'Everyone got it!' : `${n} got it right`;
  }
  tick();
}

// ---------- someone buzzed in: their name fills the screen while their answer clock waits ----------
// Only in buzz-in rounds (Classic and the tie-breaker); in coloured-button rounds everyone answers at once.
let buzzInKey = null, buzzInT = 0;
// Handing out the buzzers (a player preset): each name in turn, big, until someone presses a free red buzzer
let claimKey = '', claimOkUntil = 0, claimOkT = null;
const fitSize = (text, h, w) => `${Math.min(innerHeight * h, innerWidth * w / Math.max(5, text.length))}px`;
function renderClaim() {
  const c = S.claim, box = $('claimShow');
  box.classList.toggle('on', !!c || performance.now() < claimOkUntil);
  if (!c) return;
  const key = `${c.i}|${c.name}`;
  if (key === claimKey) return;
  claimKey = key;
  const n = $('claimName'); n.textContent = c.name; n.style.setProperty('--cf', fitSize(c.name, .17, 1.5));
  n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
  $('claimProg').textContent = `${c.i + 1} of ${c.total}` + (c.next ? `  ·  next: ${c.next}` : '');
}
function claimedFlash(m) {
  const ok = $('claimOk');
  $('claimOkName').textContent = m.name; $('claimOkName').style.setProperty('--of', fitSize(m.name, .14, 1.4));
  $('claimOkSub').textContent = m.done ? "That's everyone. Let's play!" : 'That buzzer is yours!';
  ok.classList.remove('on'); void ok.offsetWidth; ok.classList.add('on');
  claimOkUntil = performance.now() + (m.done ? 2600 : 1300);
  $('claimShow').classList.add('on');
  clearTimeout(claimOkT);
  claimOkT = setTimeout(() => { ok.classList.remove('on'); if (S) renderClaim(); }, m.done ? 2600 : 1300);
}

// Someone pressed red before the buzzers unlocked: the screen says who
let earlyT = 0;
function earlyFlash(m) {
  const el = $('early');
  $('earlyName').textContent = m.name; $('earlySub').textContent = m.out ? 'Too early 3 times: out for this question!' : 'pressed too early! Starting again...';
  el.style.setProperty('--bf', fitSize(m.name, .15, 1.5));
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(earlyT); earlyT = setTimeout(() => el.classList.remove('on'), 1500);
}

function buzzedIn() {
  const C = S.phase === 'answering' && !S.paused ? S.classic : null, el = $('buzzIn');
  if (!C || C.stage !== 'answer' || !C.buzzer) { el.classList.remove('on'); return; }   // answered (or paused): gone
  const key = `${S.qNumber}-${C.round}-${C.buzzer}-${S.tiebreak ? S.tiebreak.round : 0}`;
  if (key === buzzInKey) return;
  buzzInKey = key;
  const wait = S.timer ? S.timer.remaining - S.timer.total : 0;                 // still in the moment before their clock starts?
  if (wait < 200) return;
  const p = S.players.find(x => x.slot === C.buzzer), name = p ? p.name : 'Player';
  $('buzzName').textContent = name;
  el.style.setProperty('--bf', `${Math.min(innerHeight * .17, innerWidth * 1.5 / Math.max(5, name.length))}px`);
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(buzzInT); buzzInT = setTimeout(() => el.classList.remove('on'), Math.min(1500, wait));
}

// ---------- picture, video and sound questions ----------
let clipEl = null, clipHeld = false;
const sendClip = state => send({ t:'clip', state });
function duck(on) { if (M.duck && ac) ramp(M.duck, on ? 0.12 : 1, on ? 0.4 : 1.2); }
function buildMedia(m) {
  stopClip();
  const box = $('mediaBox');
  $('game').classList.toggle('media', !!m);
  clipEl = null; clipHeld = false;
  if (!m) { box.innerHTML = ''; return; }
  // A picture from someone else's quiz carries their mark, as their terms ask
  const pc = playingCredit();
  if (m.type === 'picture') { box.innerHTML = `<img alt="" src="${esc(m.url)}">` + (pc ? `<div class="picmark">\u00a9 ${esc(pc.credit)}</div>` : ''); return; }
  box.innerHTML = m.type === 'video'
    ? `<video preload="auto" playsinline src="${esc(m.url)}#t=${m.start || 0}"></video><div class="clipcue" id="clipCue"></div>`
    : `<div class="listen"><div class="eq" id="eq">${'<i></i>'.repeat(9)}</div><div id="clipCue">Listen!</div></div><audio preload="auto" src="${esc(m.url)}"></audio>`;
  const el = clipEl = box.querySelector('video, audio');
  const eq = $('eq'), cue = $('clipCue');
  const done = () => { if (eq) eq.classList.remove('on'); duck(false); };
  el.addEventListener('playing', () => { if (eq) eq.classList.add('on'); if (cue) cue.textContent = m.type === 'audio' ? 'Listen!' : ''; duck(true); sendClip('playing'); });
  el.addEventListener('pause', done);
  el.addEventListener('ended', () => { done(); sendClip('ended'); });
  el.addEventListener('timeupdate', () => { if (m.end > (m.start || 0) && el.currentTime >= m.end && !el.paused) { el.pause(); sendClip('ended'); } });
  el.addEventListener('error', () => { done(); sendClip('error'); });
  if (cue && m.type === 'video') cue.textContent = 'Watch closely...';
}
async function playClip(qNumber) {
  const m = S && S.question && S.question.media;
  if (!clipEl || !m || (qNumber && qNumber !== S.qNumber)) return;
  audio();
  clipHeld = false;
  try { clipEl.currentTime = m.start || 0; } catch (e) {}
  clipEl.muted = false;
  clipEl.volume = Math.max(0, Math.min(1, S.volume / 10));
  try { await clipEl.play(); }
  catch (e) {
    if (e && e.name === 'NotAllowedError') {               // sound not allowed yet: show the video silently
      sendClip('blocked'); $('soundBanner').style.display = 'block';
      clipEl.muted = true; try { await clipEl.play(); } catch (e2) {}
    } else sendClip('error');
  }
}
function stopClip() { if (clipEl && !clipEl.paused) clipEl.pause(); clipHeld = false; duck(false); }
// Keep the clip in step with the quiz: stop it between questions, hold it while paused
function followClip() {
  if (!clipEl) return;
  if (!['question', 'answering', 'reveal'].includes(S.phase)) { stopClip(); return; }
  clipEl.volume = Math.max(0, Math.min(1, S.volume / 10));
  if (S.paused && !clipEl.paused) { clipEl.pause(); clipHeld = true; }
  else if (!S.paused && clipHeld) { clipHeld = false; clipEl.play().catch(() => {}); }
}

// ---------- timer ----------
const CIRC = 276.46;
let lastSec = null;
function tick() {
  if (!S || !['question','answering','reveal'].includes(S.phase)) return;
  const answering = S.phase === 'answering';
  let total = answering ? timerTotal : S.settings.seconds * 1000;
  let rem = answering ? Math.max(0, timerEnd - performance.now()) : S.phase === 'question' ? total : 0;
  rem = Math.min(rem, total);
  const frac = total ? rem / total : 0;
  $('dialBar').style.strokeDashoffset = CIRC * (1 - frac);
  const wait = answering && !!S.classic && S.classic.stage === 'wait';
  $('dialBar').classList.toggle('low', frac < 0.25 && !wait);
  $('dial').classList.toggle('wait', wait);
  $('dial').classList.toggle('idle', !answering);
  $('dial').classList.toggle('gone', S.phase === 'reveal');
  const sec = Math.ceil(rem / 1000);
  $('tnum').textContent = S.phase === 'reveal' ? '' : sec;
  if (answering && (wait || (!M.music && !answerMusic && sec <= 5)) && sec !== lastSec && sec > 0) wait ? beep(620, .09, 'triangle', .14) : SFX.tick();
  lastSec = sec;
  $('ff').innerHTML = S.settings.mode === 'fastest' && answering
    ? `<div class="v">${Math.round((S.ff.min + (S.ff.max - S.ff.min) * frac) / 10) * 10}</div><div class="l">points up for grabs</div>` : '';
}

// Started by start.js, once every part of the page has loaded
function startQuestions() {
  (function loop() { if (S && S.phase === 'answering' && !S.paused) tick(); requestAnimationFrame(loop); })();
}
