// Audience display: the announcer, a voice for the big moments: people joining, the rules, the game modes and mini games,
// the leaderboard's messages, the final scores...
// ---------- the announcer ----------
// His lines are sound files in sounds/announcer, named after the moment and a number (lead-new-1, lead-new-2...): one is
// picked at random, avoiding the ones heard lately. A moment with no file stays silent. The music dips while he talks,
// and he stops at once when the game moves on or is paused. Settings > Announcer turns him off.
const ANN = { run: 0, tail: Promise.resolve(), src: null, recent: [], duckT: 0, was: '', hold: false,
              claiming: false, claimEnd: 0, claimQuiet: 0, joinT: 0, joinAt: 0, before: 0, busy: false, full: false, nudges: 0, phones: false, met: {}, steal: false };   // hold: keep the music down between lines (the podium)
const annFiles = kind => ((M.info && M.info.announcer && M.info.announcer[kind]) || []).filter(u => M.voice[u]);
// (with the curtains closed he only speaks while the buzzers are being handed out)
const annOn = () => !!(S && S.settings.announcer !== false && !S.paused && ((S.curtain && S.curtain.open) || S.claim || performance.now() < ANN.claimEnd) && M.loaded && M.talk && ac && ac.state === 'running');
const annReady = kind => annOn() && annFiles(kind).length > 0;

function annPick(kinds) {
  const all = [].concat(kinds).flatMap(annFiles);
  if (!all.length) return null;
  const age = u => { const i = ANN.recent.lastIndexOf(u); return i < 0 ? Infinity : ANN.recent.length - i; };
  const oldest = Math.max(...all.map(age)), fresh = all.filter(u => age(u) === oldest);
  const u = fresh[Math.floor(Math.random() * fresh.length)];
  ANN.recent.push(u); if (ANN.recent.length > 90) ANN.recent.shift();
  return u;
}
// Say a line for one of these moments, after anything he's already saying. Resolves when it's been said (or skipped).
function announce(kinds, wait = 0) {
  const run = ANN.run;
  ANN.tail = ANN.tail.then(async () => {
    if (wait) await sleep(wait);
    if (run !== ANN.run || !annOn()) return;
    const u = annPick(kinds);
    if (!u) return;
    let buf; try { buf = await ac.decodeAudioData(M.voice[u].slice(0)); } catch (e) { return; }
    if (run !== ANN.run || !annOn()) return;
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buf; src.connect(g).connect(M.master);
    ANN.src = { src, g };
    clearTimeout(ANN.duckT); ramp(M.talk, .28, .15);
    await new Promise(done => { src.onended = done; src.start(); setTimeout(done, src.buffer.duration * 1000 + 400); });
    if (run !== ANN.run) return;
    ANN.src = null;
    ANN.duckT = setTimeout(() => { if (!ANN.hold) ramp(M.talk, 1, .7); }, 350);      // (stays down if he carries straight on)
  });
  return ANN.tail;
}
function hush() {
  ANN.run++; ANN.tail = Promise.resolve(); ANN.hold = false; markRule(-1);
  if (ANN.src) { const { src, g } = ANN.src; ANN.src = null; ramp(g, 0, .12); setTimeout(() => { try { src.stop(); } catch (e) {} }, 160); }
  clearTimeout(ANN.duckT); if (M.talk && ac) ramp(M.talk, 1, .5);
}

// What's happening now, so he speaks once for each moment. The leaderboard and the final scores call announce() themselves.
function annMoment() {
  const p = S.phase;
  if (!S.curtain || !S.curtain.open) return 'closed';
  if (S.paused) return 'paused';
  if (p === 'cover') return S.cover && S.cover.join ? 'cover join' : 'cover';
  if (p === 'intro') return S.rulesOn ? 'intro rules' : 'intro';
  if (p === 'answering' && S.classic) return `answering ${S.classic.stage} ${S.classic.round}`;
  if (p === 'question') return `question ${S.practice ? 'practice' : S.tiebreak ? 'tiebreak' : S.qNumber}`;
  if (p === 'bomb') return `bomb ${S.bomb.n} ${S.bomb.stage}`;
  if (p === 'minigame') return `mini ${S.mini.game} ${S.mini.stage}`;
  return p;
}
function updateAnnouncer(prev) {
  annClaim();
  annSteal();
  annAway();
  const now = annMoment(), was = ANN.was;
  if (now === was) return;
  ANN.was = now;
  if (!(/^bomb/.test(now) && /^bomb/.test(was))) hush();       // (the bomb going live doesn't cut him off)
  if (was === 'paused' && now !== 'closed' && prev !== null) return announce('resume', 250);
  if (prev === null || now === 'closed' || now === 'paused' || was === 'paused' || was === 'closed' || IN.idle || IN.active) return;
  if (S.phase === 'intro') {
    if (S.rulesOn) readRules();
    else if (was !== 'intro rules' && !['intro', 'question', 'answering', 'reveal'].includes(prev)) { announce('ready', 900); announce(`mode-${S.settings.mode}`, 350); }
  }
  else if (S.phase === 'question' && !S.practice && !S.tiebreak) {
    if (S.qNumber === 1) announce('fingers', 300);
    else if (S.qNumber === S.qTotal && S.qTotal > 2) announce('last-question', 300);
  }
  else if (S.phase === 'cover') announce(S.cover && S.cover.join ? 'cover-join' : was === 'cover join' ? 'cover-back' : 'cover', 700);
  else if (S.phase === 'answering' && S.classic && S.classic.stage === 'wait') { if (S.classic.round === 1 && (S.qNumber === 1 || Math.random() < .25)) announce('hands-off', 100); }
  else if (S.phase === 'tiebreak') announce('tiebreaker', 500);
  else if (S.phase === 'reveal' && S.tiebreak && S.tiebreak.winner) announce('tiebreaker-won', 1300);
  else if (S.phase === 'reveal' && !S.practice) annResult();
  else if (S.phase === 'bomb' && prev !== 'bomb') announce('bomb-start', 200);
  else if (S.phase === 'bomb' && S.bomb.stage === 'boom' && (S.bomb.n === 1 || Math.random() < .5)) announce('bomb-boom', 1500);
  else if (S.phase === 'bomb' && /boom$/.test(was) && S.bomb.n === S.bomb.of) announce('last-bomb', 200);
  else if (S.phase === 'minigame' && S.mini.stage === 'ready') annMini(prev !== 'minigame', /results$/.test(was));
  else if (S.phase === 'minigame' && S.mini.stage === 'results') { const k = miniVerdict(S.mini); if (k) announce(k, 1700); }
}

// ---------- the rules, full screen ----------
// He reads out the rules on the screen, one by one, and each lights up as he gets to it (see renderRules).
let ruleNow = -1;
function markRule(i) {
  ruleNow = i;
  $('rulesBody').classList.toggle('reading', i >= 0);
  document.querySelectorAll('#rulesBody .rline').forEach((el, k) => el.classList.toggle('now', k === i));
}
async function readRules() {
  const run = ANN.run, live = () => run === ANN.run;
  await announce('rules-start', 900);
  if (!live() || !annReady('rules-start')) return;
  const kinds = [...document.querySelectorAll('#rulesBody .rline')].map(el => el.dataset.say);
  for (let i = 0; i < kinds.length; i++) {
    if (!annReady(kinds[i])) continue;
    await sleep(250);
    if (!live()) return;
    markRule(i);
    await announce(kinds[i]);
    if (!live()) return;
  }
  markRule(-1);
  announce('rules-end', 350);
}

// ---------- people joining, in the lobby ----------
// Not for every press: a few people joining together get one line, then he waits a while before the next.
const inLobby = () => S && S.phase === 'lobby' && !S.claim && !IN.idle && !IN.active && annOn();
function annJoin() {
  if (!inLobby() || ANN.joinT) return;
  ANN.before = S.players.length;                                // (the new player isn't in the list just yet)
  ANN.joinT = setTimeout(() => {
    ANN.joinT = 0;
    if (!inLobby()) return;
    const n = S.players.length, now = performance.now();
    if (n >= maxPlayers()) { if (!ANN.full) { ANN.full = true; announce('join-full'); } return; }
    if (ANN.before === 0 && n === 1) announce('join-first');
    else if (ANN.src || now - ANN.joinAt < 11000) return;
    else if (n >= 8 && !ANN.busy) { ANN.busy = true; announce('join-busy'); }
    else announce('join');
    ANN.joinAt = now;
  }, 1300);
}
// Nobody yet? A nudge or two. Phones allowed? He mentions the code once.
function annNudge() {
  if (!inLobby() || ANN.src || !S.curtain.open) { ANN.lobbyAt = S && S.phase === 'lobby' && !IN.idle && !IN.active ? ANN.lobbyAt : 0; return; }
  const now = performance.now();
  if (!ANN.lobbyAt) { ANN.lobbyAt = now; return; }
  const since = now - Math.max(ANN.lobbyAt, ANN.joinAt);
  if (S.padQr && !ANN.phones && since > 20000 && S.players.length < maxPlayers()) { ANN.phones = true; ANN.lobbyAt = now; return announce('join-phones'); }
  if (!S.players.length && (S.handsets || 0) > 0 && ANN.nudges < 2 && since > 40000) { ANN.nudges++; ANN.lobbyAt = now; announce('join-nudge'); }
}

// ---------- handing out the buzzers to a preset's players (works with the curtains closed) ----------
function annClaim() {
  const on = !!S.claim;
  if (on && !ANN.claiming && S.claim.i === 0) { ANN.claimQuiet = 0; announce('choose', 400); }
  if (!on && ANN.claiming && performance.now() >= ANN.claimEnd) hush();   // (stopped by the host)
  ANN.claiming = on;
}
function annClaimed(m) {                                         // someone has their buzzer
  if (m.done) { ANN.claimEnd = performance.now() + 9000; hush(); announce('choose-done', 1500); return; }
  ANN.claimQuiet++;
  if (ANN.src || (ANN.claimQuiet > 1 && Math.random() < .5)) return;
  ANN.claimQuiet = 0; announce('choose-next', 1200);
}

// ---------- Classic: up for a steal (about half the time) ----------
function annSteal() {
  const C = S.phase === 'answering' ? S.classic : null, up = !!C && C.stage === 'buzz' && C.round > 1;
  if (up && !ANN.steal) setTimeout(() => { if (S.phase === 'answering' && S.classic && S.classic.stage === 'buzz' && S.classic.wrong.length && Math.random() < .5) announce('steal'); }, 700);
  ANN.steal = up;
}

// ---------- buzz-in countdown: someone pressed too early ----------
function annEarly(m) { if (!ANN.src || m.out) { if (m.out) hush(); announce(m.out ? 'early-out' : 'early', 250); } }

// ---------- the host changes a score, and buzzers unplugged or back ----------
function annScore(up) { if (!ANN.src && S && !['answering', 'question'].includes(S.phase) && Math.random() < .5) announce(up ? 'score-up' : 'score-down', 700); }
let awayWas = null;
function annAway() {
  const n = (S.away || []).length, was = awayWas; awayWas = n;
  if (was === null || n === was || S.phase === 'answering') return;
  if (n > was) announce('unplugged', 400); else if (n === 0 && S.players.length) announce('plugged', 400);
}

// ---------- how a question went ----------
// Now and then, not after every one: always for something unusual (nobody, or everybody, got it), otherwise about one in three.
function annResult() {
  const tried = S.players.filter(p => p.tried), right = tried.filter(p => p.correct), n = S.players.length;
  if (n < 2) return;
  const settle = classicNow() ? 900 : 900 + tried.length * REVEAL_GAP;     // after everyone's results have come up
  if (!right.length) { if (Math.random() < .6) announce('nobody-right', settle); }
  else if (classicNow()) { if (Math.random() < .35) announce(S.classic && S.classic.round > 1 ? ['steal-right', 'right'] : 'right', settle); }
  else if (right.length === n) { if (Math.random() < .6) announce('everyone-right', settle); }
  else if (right.length === 1) { if (Math.random() < .6) announce('one-right', settle); }
  else if (Math.random() < .25) announce('some-right', settle);
}

// ---------- mini games ----------
// Before one starts: its name and, the first time, its rules. He says nothing while it's being played.
function annMini(opening, again) {
  const g = S.mini.game, met = ANN.met[g];
  if (again && met) return announce('again', 300);
  if (opening && Math.random() < .5) announce('mini-games', 500);
  announce(`mini-${g}`, 400);
  if (!met) { ANN.met[g] = true; announce(`rules-${g}`, 350); }
}
// What to say about the results
function miniVerdict(m) {
  const rows = m.results || [], won = rows.filter(r => r.place === 1)[0], ok = 'congratulations';
  if (m.game === 'memory') return !won ? 'memory-lose' : won.best >= 6 ? 'memory-win' : won.best <= 3 ? 'memory-lose' : ok;
  const early = m.game === 'reaction' && rows.some(r => /soon/i.test(r.main));
  if (!won) return early ? 'reaction-early' : 'mini-nobody';
  if (m.game === 'tensec') return won.off <= 250 ? 'tensec-close' : won.off >= 2000 || (rows.some(r => r.off >= 4000) && Math.random() < .5) ? 'tensec-far' : ok;
  if (m.game === 'reaction') return early && Math.random() < .6 ? 'reaction-early' : won.value <= 350 ? 'reaction-win' : ok;
  return won.count >= 40 ? 'mash-win' : ok;
}

// Started by start.js, once every part of the page has loaded
function startAnnouncer() {
  setInterval(annNudge, 2500);
}
