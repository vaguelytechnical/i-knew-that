// Phone controller: a buzzer and four colour buttons on a phone, and what the player sees there.
const $ = id => document.getElementById(id);
const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const COLOURS = ['blue', 'orange', 'green', 'yellow'];
const BOMB = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="45" cy="60" r="33" fill="#23232c"/><rect x="50" y="20" width="17" height="14" rx="3" transform="rotate(38 58 27)" fill="#3d3d48"/><path d="M63 22 Q70 8 83 11" stroke="#d2a86a" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="84" cy="10" r="7" fill="#ffb300"/><circle cx="84" cy="10" r="3.5" fill="#fff8d0"/><ellipse cx="33" cy="46" rx="9" ry="6" fill="#fff" opacity=".22"/></svg>';
const ord = n => n + ((n % 100 > 10 && n % 100 < 14) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const pts = n => `${Number(n || 0).toLocaleString('en-GB')}`;
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };

// A stable id so this phone stays the same player if it reconnects or the page reloads
// (A phone's Wi-Fi sign-in window may not remember it: then the game recognises the phone and sends its id back.)
let ID = store.get('buzzPadId'), FRESH = !ID; if (!ID) { ID = Math.random().toString(36).slice(2, 12); store.set('buzzPadId', ID); }

let ws, failures = 0, S = null, clockEnd = 0, clockTotal = 1, fuseEnd = 0, fuseTotal = 1;
// b: the last heartbeat this phone heard, so the game can ignore a press that got stuck in a Wi-Fi drop-out and came late
let beat, lastMsg = performance.now(), linkDown = false, retry = null;
const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(beat === undefined ? o : Object.assign({ b: beat }, o))); };
function connect() {
  clearTimeout(retry);
  const me = ws = new WebSocket(`ws://${location.host}`);
  me.onopen = () => { if (ws !== me) return; failures = 0; beat = undefined; lastMsg = performance.now(); send({ t:'hello', role:'pad', id: ID, fresh: FRESH }); };
  me.onclose = () => { if (ws !== me) return; if (++failures > 1) link(false); retry = setTimeout(connect, 1500); };
  me.onmessage = e => {
    if (ws !== me) return;
    lastMsg = performance.now(); link(true);
    const m = JSON.parse(e.data);
    if (m.t === 'beat') { beat = m.b; return; }
    if (m.t === 'padState') {
      if (S && S.version !== m.version) return location.reload();     // the game has been updated
      S = m;
      if (S.timer) { clockEnd = performance.now() + S.timer.remaining; clockTotal = S.timer.total || 1; }
      if (S.bomb && S.bomb.fuse) { fuseEnd = performance.now() + S.bomb.fuse.left; fuseTotal = S.bomb.fuse.total || 1; }
      render();
    }
    if (m.t === 'lit') document.body.classList.toggle('lit', m.on);
    if (m.t === 'padId' && m.id) { ID = m.id; FRESH = false; store.set('buzzPadId', ID); }
    if (m.t === 'padOff') { S = null; handset('none'); setCard('<div class="panel center"><div class="big">Phones are off</div><div class="sub">The host has switched phone controllers off.</div></div>'); }
  };
}

// The game sends a heartbeat every second. Nothing for a few seconds: the Wi-Fi has dropped out, so say so and stop the
// buttons (a tap now would only arrive late). Still nothing: start a new connection.
function link(ok) { if (linkDown === !ok) return; linkDown = !ok; $('off').classList.toggle('show', !ok); }
setInterval(() => {
  const quiet = performance.now() - lastMsg;
  if (quiet > 3500) link(false);
  if (quiet > 7000 && ws && ws.readyState <= 1) { const old = ws; ws = null; lastMsg = performance.now() - 3600; try { old.close(); } catch (e) {} connect(); }
}, 500);

// ---------- feel: vibration (phones that have it, once you've touched the page) ----------
const buzz = pattern => { try { if (navigator.vibrate && touched) navigator.vibrate(pattern); } catch (e) {} };
let touched = false;

// ---------- sound: short effects only, never music. The PC's own files when it has them, simple tones otherwise ----------
let muted = store.get('buzzPadMuted') === '1', ac = null, bufs = {}, loading = {};
document.body.classList.toggle('muted', muted);
function audio() {
  try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {}
  if (ac && S && S.sfx) for (const [k, url] of Object.entries(S.sfx)) if (url && !bufs[k] && !loading[k]) {
    loading[k] = true;
    fetch(url).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(d => { bufs[k] = d; }).catch(() => {});
  }
  return ac && ac.state === 'running' ? ac : null;
}
function tone(freq, dur = .12, type = 'square', vol = .07, delay = 0, slide) {
  const c = audio(); if (!c || muted) return;
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, vol, lowpass = 900) {
  const c = audio(); if (!c || muted) return;
  const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = lowpass; g.gain.value = vol; s.connect(f).connect(g).connect(c.destination); s.start();
}
function file(key, vol) {
  const c = audio(); if (!c || muted || !bufs[key]) return false;
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = bufs[key]; g.gain.value = vol; s.connect(g).connect(c.destination); s.start(); return true;
}
const SFX = {
  right: () => file('right', .8) || (tone(660, .12, 'square', .07), tone(990, .22, 'square', .07, .12)),
  wrong: () => file('wrong', .8) || tone(180, .45, 'sawtooth', .08, 0, 110),
  explode: () => file('explode', 1) || (noise(1.4, .9, 700), tone(90, .9, 'sine', .35, 0, 35)),
  tick: loud => { tickHigh = !tickHigh; tone(tickHigh ? 1700 : 1250, .022, 'square', loud ? .045 : .022); },
  join: () => { tone(660, .1); tone(990, .16, 'square', .07, .1); },
  turn: () => { tone(880, .08); tone(1175, .08, 'square', .07, .09); tone(1568, .16, 'square', .07, .18); },
  bomb: () => { tone(1200, .1, 'square', .08); tone(900, .1, 'square', .08, .14); tone(1200, .1, 'square', .08, .28); },
  pass: () => tone(500, .18, 'triangle', .08, 0, 1100),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? .4 : .14, 'square', .07, i * .13)),
  go: () => tone(1320, .35, 'square', .07),
  count: () => tone(880, .1, 'square', .06),
};
let tickHigh = false;
const sfx = (name, ...a) => { if (!muted) try { SFX[name](...a); } catch (e) {} };

// ---------- text that has to stay inside its box: it shrinks (never below 40%) until it fits ----------
function fitText(el, min = 0.4) {
  const key = () => `${el.textContent}|${el.clientWidth}|${el.clientHeight}`;
  if (!el.clientWidth || el._fit === key()) return;
  el.style.fontSize = '';
  const range = document.createRange();
  const fits = () => {
    const cs = getComputedStyle(el), box = el.getBoundingClientRect(), scale = box.width / (el.offsetWidth || 1);
    range.selectNodeContents(el);
    const textW = range.getBoundingClientRect().width / (scale || 1), room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return textW <= room + .5 && el.scrollWidth <= el.clientWidth && el.scrollHeight - el.clientHeight <= parseFloat(cs.fontSize) * .3;
  };
  if (!fits()) {
    const base = parseFloat(getComputedStyle(el).fontSize);
    let lo = min, hi = 1;
    for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; el.style.fontSize = `${base * m}px`; if (fits()) lo = m; else hi = m; }
    el.style.fontSize = `${base * lo * .97}px`;
  }
  el._fit = key();
}
let fitQueued = false;
function fitAll() { if (fitQueued) return; fitQueued = true; requestAnimationFrame(() => { fitQueued = false; document.querySelectorAll('#who, .col .at, .row .nm, .snd span, .qname, .qtext:not(.clamp)').forEach(el => fitText(el)); }); }
addEventListener('resize', fitAll);
if (document.fonts) document.fonts.addEventListener('loadingdone', () => { document.querySelectorAll('*').forEach(el => { if (el._fit) el._fit = null; }); fitAll(); });

// ---------- drawing ----------
function setCard(h) { const c = $('card'); if (c._h !== h) { c._h = h; c.innerHTML = h; } }
function handset(mode) { document.body.classList.remove('hs-full', 'hs-none'); document.body.classList.add('hs-' + mode); sizeBuzzer(); }
// The red buzzer: the biggest circle that fits its space, on any size of screen, either way up
function sizeBuzzer() {
  const box = document.querySelector('.red'), dome = box.firstElementChild, d = Math.floor(Math.min(box.clientWidth, box.clientHeight) - 18);
  if (d < 20 || dome._d === d) return;
  dome._d = d; dome.style.width = dome.style.height = `${d}px`; dome.firstElementChild.style.fontSize = `${Math.round(d * .27)}px`;
}
addEventListener('resize', () => { sizeBuzzer(); setTimeout(sizeBuzzer, 300); });
const statusLine = (text, hot) => `<div class="status ${hot ? 'hot' : ''}">${esc(text)}</div>`;
function quizTags() {
  const z = S.quiz;
  return `<div class="tags"><span class="tag ${z.modeId === 'classic' || z.modeId === 'bomb' ? 't-red' : z.modeId === 'fastest' ? 't-yellow' : ''}">${esc(z.mode)}</span>`
    + (z.custom ? '<span class="tag t-pink">Custom quiz</span>' : `<span class="tag t-dim">${esc(z.level || '')}</span>`)
    + (z.count ? `<span class="tag t-dim">${z.count} questions</span>` : '') + '</div>';
}
function quizInfo(label) {
  const z = S.quiz;
  return `<div class="sub">${esc(label)}</div><div class="qname">${esc(z.name)}</div>${quizTags()}<div class="rules">${esc(z.rules || '')}</div>`;
}
function board(title) {
  const t = S.teams ? `<div class="teams">${S.teams.map(x => `<span class="team tc-${x.colour} ${x.mine ? 'mine' : ''}">${esc(x.name)} ${pts(x.score)}</span>`).join('')}</div>` : '';
  return `${title ? `<div class="center"><div class="big">${esc(title)}</div></div>` : ''}${t}<div class="board">${(S.board || []).map(r =>
    `<div class="row ${r.me ? 'me' : ''}"><span class="pl">${r.place}</span><span class="nm">${esc(r.name)}</span><span class="sc">${pts(r.score)}</span></div>`).join('')}</div>`;
}
function question(clamp) {
  const q = S.q; if (!q) return '';
  const head = q.practice ? 'Practice question (no points)' : q.tiebreak ? 'Tie-breaker' : S.bomb ? `Bomb ${S.bomb.n} of ${S.bomb.of}` : `Question ${q.n} of ${q.total}`;
  return `<div class="qnum">${esc(head)}</div><div class="qtext ${clamp ? 'clamp' : ''}"><span>${esc(q.text)}</span></div>`;
}

function render() {
  const s = S, b = document.body;
  b.className = b.className.replace(/\bph-\S+/g, '').trim(); b.classList.add('ph-' + s.phase);
  b.classList.toggle('can-edit', !!s.canEdit);
  $('who').textContent = s.joined ? s.name : 'I Knew That!';
  $('score').innerHTML = s.joined ? `<b>${pts(s.score)}</b> pts${s.place && s.playerCount > 1 ? `<small>${ord(s.place)} of ${s.playerCount}</small>` : ''}` : '';
  b.classList.toggle('in-team', !!s.team);
  if (s.team) $('teamTag').className = `tc-${s.team.colour}`;
  paintButtons();
  moments();
  fitAll();
  if (!s.enabled) { handset('none'); return setCard('<div class="panel center"><div class="big">Phones are off</div><div class="sub">Ask the host to turn phone controllers on.</div></div>'); }
  if (!s.joined) return renderJoin();
  closeSheetIfNotAllowed();
  if (s.paused) { handset('none'); return setCard(`<div class="panel center"><div class="huge">Paused</div><div class="sub">Back in a moment!</div></div>${board()}`); }
  const ph = s.phase;
  if (ph === 'lobby' || ph === 'loading') {
    handset('full');
    return setCard(`<div class="panel center"><div class="big">${ph === 'loading' ? 'Picking the questions...' : "You're in!"}</div><div class="sub">Press any button to test it on the big screen.</div><div class="divider"></div>${quizInfo('Up next')}</div>`);
  }
  if (ph === 'intro') { handset('full'); return setCard(`<div class="panel center">${quizInfo('Starting now')}</div>${statusLine('Get ready...', true)}`); }
  if (ph === 'scores') { handset('none'); return setCard(board(S.scoresAfter ? `Scores after ${S.scoresAfter} of ${s.q ? s.q.total : ''}` : 'Scores so far')); }
  if (ph === 'final') {
    handset('none');
    const won = s.place === 1 && s.score > 0;
    return setCard(`<div class="result ${won ? 'good' : 'none'}"><div class="huge">${won ? 'You won!' : s.place ? `You came ${ord(s.place)}` : 'Game over'}</div><div class="ans">${pts(s.score)} points</div></div>${board('Final scores')}`);
  }
  if (ph === 'tiebreak') {
    handset('none'); const t = s.tiebreak;
    return setCard(`<div class="panel center"><div class="huge">Tie-breaker!</div><div class="sub" style="margin-top:8px">${esc(t ? t.names.join(', ') : '')} are level on ${t ? pts(t.score) : ''} points.</div></div>${statusLine(s.status, t && t.in)}`);
  }
  if (ph === 'cover') return renderCover();
  if (ph === 'minigame') return renderMini();
  if (ph === 'bomb') return renderBomb();
  // question, answering, reveal
  handset('full');
  if (ph === 'reveal') return setCard(`${question(true)}${resultCard()}`);
  const C = s.classic, me = s.me || {};
  if (ph === 'answering' && C && C.stage === 'wait') {                        // the countdown before the buzzers unlock
    const G = s.guard;
    return setCard(`${question(false)}<div class="clock wait" id="clock"><i></i></div>${statusLine(C.out && !(G && G.mine) ? s.status : G ? (G.mine ? (G.out ? "Too early 3 times! You're out for this question." : 'Too early! It starts again. Hands off!') : `${G.name} was too early!${G.out ? '' : ' It starts again...'}`) : s.status, false)}`);
  }
  const hot = ph === 'answering' && (C ? (C.stage === 'buzz' ? !C.out : C.mine) : !me.locked);
  setCard(`${question(false)}${ph === 'answering' ? '<div class="clock" id="clock"><i></i></div>' : ''}${statusLine(s.status, hot)}`);
}

// Your result for this question, and the right answer
function resultCard() {
  const s = S, me = s.me || {}, q = s.q || {}, right = q.correct;
  const ans = right !== null && right !== undefined && q.answers ? `<div class="ans">The answer: <span class="chip" style="--c:var(--${COLOURS[right]})"></span>${esc(q.answers[right])}</div>` : '';
  if (s.classic && !me.tried) return `<div class="result none"><div class="big">${s.got && s.got.length ? `${esc(s.got[0])} got it!` : 'Nobody got it'}</div>${ans}</div>`;
  if (!me.tried) return `<div class="result none"><div class="big">No answer</div>${ans}</div>`;
  if (me.correct) return `<div class="result good"><div class="huge">Correct!</div><div class="ans">${me.gained ? `+${pts(me.gained)} points` : ''}</div></div>`;
  return `<div class="result bad"><div class="huge">${me.choice === null ? 'Too slow' : 'Wrong'}</div>${ans}</div>`;
}

// Between quizzes, while the host picks the next one: your night so far
function renderCover() {
  handset('none');
  const n = S.night, stat = (v, l) => `<div class="cs"><b>${v}</b><span>${l}</span></div>`;
  const stats = !n ? '' : `<div class="cstats">${n.on ? stat(pts(n.points), 'points tonight') : ''}${stat(n.wins, n.wins === 1 ? 'win tonight' : 'wins tonight')}${stat(n.right, 'right answers')}${n.fastest ? stat(`${(n.fastest / 1000).toFixed(1)}s`, 'quickest right answer') : ''}</div>`;
  setCard(`<div class="panel center"><div class="big">Hang on a moment!</div><div class="sub">The host is choosing the next quiz.</div></div>${stats}`);
}

function renderBomb() {
  const s = S, bm = s.bomb;
  handset('full');
  let card;
  if (bm.stage === 'boom' && bm.boom) card = `<div class="result bad"><div class="huge">BOOM!</div><div class="ans">${bm.boom.mine ? `It went off on you!${bm.boom.lost ? ` -${pts(bm.boom.lost)}` : ''}` : `It went off on ${esc(bm.boom.name)}`}</div></div>`;
  else if (bm.mine) card = `<div class="panel bombcard mine">${BOMB}<div><div class="big">You've got the bomb!</div><div>Answer right to pass it on.</div></div></div>`;
  else card = `<div class="panel bombcard">${BOMB}<div><div class="big">${esc(bm.holder)}</div><div class="sub">has the bomb...</div></div></div>`;
  const last = bm.last && bm.stage !== 'boom' ? `<div class="status">${bm.last.correct ? `Right! Over to ${bm.last.to ? esc(bm.last.to) : 'the next player'}!` : `Wrong! ${bm.last.mine ? 'You still have it!' : `${esc(bm.last.name)} still has it!`}`}</div>` : '';
  setCard(`${question(true)}${card}${last}`);
}

const MINI_RULES = {
  tensec: 'When you hear GO (your phone buzzes too), close your eyes and count 10 seconds in your head. Press any button when you think the time is up. Closest wins!',
  reaction: 'When the big screen says GO (your phone buzzes too), press red as fast as you can. Press too soon and you\'re out of that round!',
  mash: 'When it says GO, press red as many times as you can in 10 seconds!',
  memory: 'Watch the colours on the big screen, then press the same colours here, in order. One wrong and you\'re out. One more colour every round!',
};
function renderMini() {
  const s = S, m = s.mini;
  if (m.stage === 'results') {
    handset('none');
    const mine = (m.results || []).find(r => r.me);
    return setCard(`<div class="result ${mine && mine.place === 1 ? 'good' : 'none'}"><div class="huge">${mine && mine.place === 1 ? 'You won!' : mine && mine.place ? `${ord(mine.place)} place` : mine ? esc(mine.main) : 'Game over'}</div>${mine && mine.place ? `<div class="ans">${esc(mine.main)}</div>` : ''}</div>
      <div class="board">${(m.results || []).map(r => `<div class="row ${r.me ? 'me' : ''}"><span class="pl">${r.place || '-'}</span><span class="nm">${esc(r.name)}</span><span class="sc">${esc(r.main)}</span></div>`).join('')}</div>`);
  }
  handset('full');
  if (m.stage === 'ready') return setCard(`<div class="panel center"><div class="sub">Mini game</div><div class="big">${esc(m.name)}</div><div class="rules all">${MINI_RULES[m.game] || ''}</div></div>`);
  if (m.game === 'reaction') {
    const t = m.early ? 'Too soon!' : m.time !== null ? `${(m.time / 1000).toFixed(3)}s` : m.stage === 'go' ? 'GO!' : 'Wait for it...';
    return setCard(`<div class="panel center"><div class="big">${t}</div><div class="sub">${m.early ? 'Out of this round. Wait for GO next time.' : m.time !== null ? 'Wait for the others.' : 'Press red the moment the big screen says GO.'}</div></div>`);
  }
  if (m.game === 'mash') return setCard(`<div class="panel center"><div class="huge">${m.stage === 'go' ? (m.count || 0) : 'Get ready...'}</div><div class="sub">${m.stage === 'go' ? 'presses. Keep mashing red!' : 'Mash red on GO!'}</div></div>`);
  if (m.game === 'memory') {
    const mm = m.memory || {};
    const t = mm.out ? "You're out" : m.stage === 'show' ? 'Watch the big screen' : m.stage === 'input' ? (mm.done ? 'Done!' : `${mm.prog} of ${mm.len}`) : 'Well done!';
    return setCard(`<div class="panel center"><div class="big">${t}</div><div class="sub">${mm.out ? 'Watch the others.' : m.stage === 'input' ? (mm.done ? 'Wait for the others.' : 'Press the colours, in order.') : `${mm.left || 0} still in. ${mm.len || 0} colours.`}</div></div>`);
  }
  if (m.stage === 'countdown') return setCard(`<div class="panel center"><div class="big">Get ready...</div><div class="sub">Your phone buzzes on GO. Then close your eyes and count.</div></div>`);
  return setCard(`<div class="panel center"><div class="big">${m.pressed ? 'Pressed! Shh...' : 'Eyes closed!'}</div><div class="sub">${m.pressed ? 'Wait for the others.' : 'Press any button when you think 10 seconds are up.'}</div></div>`);
}

// Answer text on the colour buttons (as it appears on the big screen), your pick, and the right answer
function paintButtons() {
  const s = S, q = s.q, cols = document.querySelectorAll('.col'), C = s.classic, me = s.me || {};
  const live = q && ['question', 'answering', 'reveal', 'bomb'].includes(s.phase);
  const reveal = s.phase === 'reveal' || (s.bomb && s.bomb.stage === 'boom');
  const locked = s.phase === 'answering' && !C && me.locked;                       // you've answered: your pick stands out
  const notYours = s.phase === 'answering' && C && (C.stage === 'buzz' || !C.mine); // classic: only the buzzer answers
  const bombNotYours = s.phase === 'bomb' && s.bomb && s.bomb.stage === 'live' && !s.bomb.mine;
  cols.forEach((el, i) => {
    const text = live && q.answers[i] ? q.answers[i] : '';
    el.querySelector('.at').textContent = text;
    const mine = !!live && me.choice === i;
    el.classList.toggle('off', !!q && live && i >= q.answers.length);
    el.classList.toggle('win', !!live && reveal && q.correct === i);
    el.classList.toggle('bad', !!live && reveal && mine && q.correct !== i);
    el.classList.toggle('picked', !!live && !reveal && mine && (s.phase === 'answering'));
    el.classList.toggle('dim', !!live && ((reveal && q.correct !== i && !mine) || (locked && !mine) || notYours || bombNotYours));
    el.classList.toggle('out', !!C && C.wrong.includes(i) && !reveal);
    el.setAttribute('aria-label', `${COLOURS[i]}${text ? ': ' + text : ''}`);
  });
}

// ---------- full-screen moments, with a sound and a buzz ----------
let seen = null;
function flash(kind, title, sub, ms = 1600) {
  const f = $('flash');
  $('flashT').textContent = title; $('flashS').textContent = sub || '';
  f.style.setProperty('--fs', `${Math.min(72, Math.max(36, 600 / Math.max(5, title.length)))}px`);
  f.style.setProperty('--dur', `${ms}ms`);
  f.className = ''; void f.offsetWidth; f.className = `on ${kind}`;
  clearTimeout(f._t); f._t = setTimeout(() => { f.className = ''; }, ms);
}
function moments() {
  const s = S, first = !seen;
  seen = seen || {};
  // changed(key, value): true when something new has just happened (never for what was already going on when the page opened)
  const changed = (key, val) => { const was = seen[key]; seen[key] = val; return !first && val !== null && val !== was; };
  const C = s.classic, me = s.me || {}, bm = s.joined && s.bomb && s.phase === 'bomb' ? s.bomb : null;
  if (changed('joined', s.joined ? 'in' : null)) { sfx('join'); buzz(40); }
  // the buzzers unlock (a new question to answer, a buzz-in round, the steal)
  const open = s.joined && s.phase === 'answering' && (!C || C.stage === 'buzz') ? `${s.q && s.q.n}-${C ? C.round : 0}-${s.tiebreak ? 1 : 0}` : null;
  if (changed('open', open)) buzz(50);
  // too early (the countdown before the buzzers unlock)
  const g = s.joined && s.guard && s.guard.mine ? s.guard : null;
  if (changed('early', g ? `${s.q && s.q.n}-${C ? C.round : 0}-${g.n}` : null)) { flash('boom', 'Too early!', g.out ? "You're out for this question" : 'Hands off until it unlocks', 1200); sfx('wrong'); buzz(200); }
  // someone buzzed in (Classic, tie-breaker)
  const c = s.joined && s.phase === 'answering' && C && C.stage === 'answer' ? `${s.q && s.q.n}-${C.round}-${C.buzzer}` : null;
  if (changed('buzzin', c)) {
    if (C.mine) { flash('', 'Your turn!', 'You buzzed in. Answer now!', 1500); sfx('turn'); buzz([60, 40, 60]); }
    else { flash('', C.buzzer, 'buzzed in!', 1500); buzz(20); }
  }
  // your result
  const res = s.joined && s.phase === 'reveal' && me.tried ? `${s.q && s.q.n}-${me.correct}` : null;
  if (changed('result', res)) { if (me.correct) { sfx('right'); buzz([40, 60, 40]); } else { sfx('wrong'); buzz(220); } }
  // Pass the Bomb
  if (changed('holder', bm && bm.stage === 'live' && bm.mine ? `${bm.n}-${s.q && s.q.n}` : null)) { flash('bomb', "You've got the bomb!", 'Answer to pass it on', 1200); sfx('bomb'); buzz([80, 60, 80]); }
  const lastKey = bm && bm.last && bm.last.mine ? `${bm.n}-${s.q && s.q.n}-${bm.last.correct}` : null;
  if (changed('bomblast', lastKey)) { if (bm.last.correct) { sfx('right'); sfx('pass'); buzz([30, 30, 30]); } else { sfx('wrong'); buzz(150); } }
  if (changed('boom', bm && bm.stage === 'boom' ? bm.n : null)) {
    flash('boom', 'BOOM!', bm.boom ? (bm.boom.mine ? 'It went off on you!' : `on ${bm.boom.name}`) : '', 2000);
    sfx('explode'); buzz(bm.boom && bm.boom.mine ? [400, 100, 600] : [150]);
  }
  // tie-breaker, the end
  if (changed('tie', s.joined && s.phase === 'tiebreak' && s.tiebreak && s.tiebreak.in ? 'in' : null)) buzz([100, 60, 100]);
  const end = s.joined && s.phase === 'final' ? (s.place === 1 && s.score > 0 ? 'won' : 'over') : null;
  if (changed('end', end)) { if (end === 'won') { flash('good', 'You won!', `${pts(s.score)} points`, 2200); sfx('win'); buzz([100, 50, 100, 50, 200]); } else buzz(60); }
  // mini game: the 3, 2, 1 and GO are felt as well as heard, for players with their eyes closed
  const mg = s.joined && s.phase === 'minigame' ? s.mini : null;
  const round = mg && mg.stage === 'countdown' && mg.goIn !== null ? `${mg.game}${mg.round}` : null;
  if (changed('mini', round)) scheduleCountdown(mg.goIn, mg.game === 'reaction');
  if (changed('miniEarly', mg && mg.early ? `${mg.round}` : null)) { flash('boom', 'Too soon!', 'Wait for GO next time', 1400); sfx('wrong'); buzz(250); }
  const mem = mg && mg.memory;
  if (changed('memTurn', mem && mg.stage === 'input' && !mem.out ? `${mg.round}-${mem.len}` : null)) buzz([40, 40, 40]);
  if (changed('memOut', mem && mem.out ? `${mg.round}` : null)) { flash('boom', "You're out!", 'Watch the others', 1400); sfx('wrong'); buzz(250); }
}
let countTimers = [];
function scheduleCountdown(goIn, goOnly) {
  countTimers.forEach(clearTimeout); countTimers = [];
  if (!goOnly) for (const k of [3, 2, 1]) if (goIn - k * 1000 > 0) countTimers.push(setTimeout(() => buzz(70), goIn - k * 1000));
  if (goIn > 0) countTimers.push(setTimeout(() => buzz(350), goIn));
}

// ---------- running clocks: the answer bar, the last seconds, the bomb's ticking ----------
let lastSec = null, nextTick = 0;
function loop(now) {
  const s = S, el = $('clock');
  if (el && s && s.timer) {
    const left = Math.min(clockTotal, Math.max(0, clockEnd - now));
    el.firstChild.style.transform = `scaleX(${left / clockTotal})`;
    el.classList.toggle('low', left / clockTotal < .25);
    // the last 3 seconds tick in your hand if you still have to answer
    const sec = Math.ceil(left / 1000), C = s.classic, needs = C ? (C.stage === 'answer' && C.mine) : !(s.me && s.me.locked);
    if (sec !== lastSec) { lastSec = sec; if (needs && sec > 0 && sec <= 3 && left < clockTotal - 200) buzz(15); }
  }
  // Pass the Bomb: a quiet tick on every phone, quicker as the fuse burns; the holder's phone ticks louder and beats
  if (s && s.phase === 'bomb' && s.bomb && s.bomb.stage === 'live' && s.bomb.fuse && !s.paused && s.joined && now >= nextTick) {
    const frac = Math.max(0, (fuseEnd - now) / fuseTotal), gap = 110 + 540 * Math.pow(frac, 1.3);
    sfx('tick', s.bomb.mine);
    if (s.bomb.mine && (gap > 260 || tickHigh)) buzz(22);
    nextTick = now + gap;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------- join, or change your name and sound ----------
let pick = undefined, preview = null;
function soundList(selected) {
  return `<div class="sounds">${[{ id: '', name: 'Beep (built-in)' }].concat(S.sounds).map(x => {
    const taken = !!x.taken, sel = (selected || '') === x.id;
    return `<button class="snd ${sel ? 'sel' : ''} ${taken ? 'taken' : ''}" data-snd="${esc(x.id)}" ${taken ? 'disabled' : ''}><i></i><span>${esc(x.name)}${taken ? ' (taken)' : ''}</span></button>`;
  }).join('')}</div>`;
}
function firstFree() { const f = (S.sounds || []).find(x => !x.taken); return f ? f.id : ''; }
function renderJoin() {
  handset('none'); closeSheet();
  const s = S;
  if (!s.canJoin) return setCard(`<div class="panel center"><div class="big">${s.playerCount >= s.maxPlayers ? 'The game is full' : 'Hang on...'}</div><div class="sub" style="margin-top:6px">${esc(s.status)}</div></div>${s.quiz ? `<div class="panel center">${quizInfo(s.phase === 'lobby' ? 'Up next' : 'Playing now')}</div>` : ''}`);
  if (pick === undefined || (pick && (s.sounds.find(x => x.id === pick) || {}).taken)) {           // your last sound if it's still free
    const last = store.get('buzzPadSound');
    pick = last !== null && (last === '' || s.sounds.some(x => x.id === last && !x.taken)) ? last : firstFree();
  }
  const c = $('card'), typed = $('nm');
  if (typed && document.activeElement === typed) {             // typing: leave the name box alone, just refresh the sounds
    const box = c.querySelector('.sounds'); if (box) box.outerHTML = soundList(pick);
    c._h = null; return;
  }
  const name = typed ? typed.value : (store.get('buzzPadName') || '');
  setCard(`<div class="panel form"><div class="big">Join the quiz</div>
    <label for="nm">Your name</label><input id="nm" maxlength="16" autocomplete="off" autocapitalize="words" enterkeyhint="done" placeholder="Type your name" value="${esc(name)}">
    <label>Your buzzer sound <span style="font-size:13px">(tap to hear it)</span></label>${soundList(pick)}
    <button class="go" id="joinBtn">Join!</button></div>${s.quiz ? `<div class="panel center">${quizInfo(s.phase === 'lobby' ? 'Up next' : 'Playing now')}</div>` : ''}`);
}
function closeSheet() { $('sheet').classList.remove('show'); }
function closeSheetIfNotAllowed() { if (!S.canEdit) closeSheet(); else if ($('sheet').classList.contains('show')) { const box = $('sheet').querySelector('.sounds'); if (box) box.outerHTML = soundList(pick); } }
function openSheet() {
  if (!S || !S.canEdit) return;
  pick = S.sound || '';
  $('sheet').innerHTML = `<h2>You</h2><div class="form"><label for="nm2">Your name</label><input id="nm2" maxlength="16" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${esc(S.name)}">
    <label>Your buzzer sound <span style="font-size:13px">(tap to hear it)</span></label>${soundList(pick)}
    <div class="formbtns"><button class="plain" id="cancelBtn">Cancel</button><button class="go" id="saveBtn">Save</button></div></div>`;
  $('sheet').classList.add('show');
  fitAll();
}
function play(id) {
  try {
    if (preview) { preview.pause(); preview = null; }
    if (!id) { const was = muted; muted = false; tone(660, .25, 'square', .08); muted = was; return; }   // the built-in beep
    const x = S.sounds.find(x => x.id === id); if (!x) return;
    preview = new Audio(x.url); preview.play().catch(() => {});
  } catch (e) {}
}
// Full screen on phones that allow it (hides the browser's bars), once per visit
// (not on iPads: tapping quickly in full screen there brings up a "you seem to be typing" warning over the buzzer)
const APPLE_TOUCH = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let wentFull = false;
function fullScreen() {
  if (wentFull || APPLE_TOUCH) return; wentFull = true;
  const d = document.documentElement;
  try { if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch (e) {}
}
document.addEventListener('pointerdown', () => { touched = true; audio(); }, true);
document.addEventListener('click', e => {
  const snd = e.target.closest('[data-snd]');
  if (snd && !snd.disabled) {
    pick = snd.dataset.snd; play(pick);
    document.querySelectorAll('[data-snd]').forEach(b => b.classList.toggle('sel', b.dataset.snd === pick));
    return;
  }
  if (e.target.closest('#joinBtn')) {
    const name = ($('nm').value || '').trim();
    store.set('buzzPadName', name); store.set('buzzPadSound', pick || '');
    send({ t: 'padJoin', name: name || undefined, sound: pick || null });
    fullScreen();
    return;
  }
  if (e.target.closest('#sndBtn')) { muted = !muted; store.set('buzzPadMuted', muted ? '1' : '0'); document.body.classList.toggle('muted', muted); if (!muted) tone(880, .08); return; }
  if (e.target.closest('#me')) return openSheet();
  if (e.target.closest('#cancelBtn')) return closeSheet();
  if (e.target.closest('#saveBtn')) {
    const name = ($('nm2').value || '').trim();
    if (name) store.set('buzzPadName', name);
    store.set('buzzPadSound', pick || '');
    send({ t: 'padSet', name: name || undefined, sound: pick || null });
    return closeSheet();
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'nm') $('joinBtn').click(); if (e.key === 'Enter' && e.target.id === 'nm2') $('saveBtn').click(); });

// ---------- the buttons: act on touch-down, not on click ----------
function press(btn) {
  btn.classList.add('down');
  buzz(btn.dataset.b === 'red' ? 40 : 25);
  if (!linkDown) send({ t:'pad', button: btn.dataset.b });
  if (S && S.joined) fullScreen();
}
const release = btn => btn.classList.remove('down');
// Every touch counts once, however fast they come. iPads sometimes leave out some of the events for quick taps in the same
// place (they're watching for a double tap), so this listens for all of them: the touch, the "pointer" event that goes
// with it, and the finger lifting off (in case neither of the first two arrived). Stopping the touch's usual action also
// stops the double tap being looked for at all. Mice and pens use the pointer event alone.
const lastPointer = {}, lastTouch = {}, fingers = {};           // button -> when; finger -> the button it's on
const buttonAt = t => { const el = t.target && t.target.closest ? t.target.closest('[data-b]') : null; return el; };
const paired = (seen, b) => { if (seen[b] && performance.now() - seen[b] < 60) { seen[b] = 0; return true; } return false; };
function onTouch(e) {
  for (const t of Array.from(e.changedTouches)) {
    const btn = buttonAt(t); if (!btn) continue;
    if (e.cancelable) e.preventDefault();
    const b = btn.dataset.b;
    if (e.type === 'touchstart') {
      touched = true; audio(); fingers[t.identifier] = btn;
      if (!paired(lastPointer, b)) { lastTouch[b] = performance.now(); press(btn); }
    } else {
      if (!fingers[t.identifier] && !paired(lastPointer, b)) press(btn);     // the start of this tap never arrived
      delete fingers[t.identifier];
      release(btn);
    }
  }
}
const pads = document.querySelector('.handset');
['touchstart', 'touchend', 'touchcancel'].forEach(ev => pads.addEventListener(ev, onTouch, { passive: false }));
document.querySelectorAll('[data-b]').forEach(btn => {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); touched = true;
    const b = btn.dataset.b;
    if (e.pointerType === 'touch') { if (paired(lastTouch, b)) return; lastPointer[b] = performance.now(); }
    press(btn);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => btn.addEventListener(ev, () => release(btn)));
});
document.addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });
// no page bounce or pinch, but lists (scores, sounds) and the join form can still scroll
document.addEventListener('touchmove', e => { if (!e.target.closest('#card, #sheet, .sounds')) e.preventDefault(); }, { passive: false });

connect();
