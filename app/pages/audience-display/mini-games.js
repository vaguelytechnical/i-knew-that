// Audience display: the mini games.
// ---------- mini games: 10 Second Challenge ----------
// "Get ready", then a beep for 3, 2 and 1 and a long one for GO. Then silence (no music, no clock on screen)
// while everyone counts to ten in their head. When the last buzzer is pressed the music comes back with the podium.
let miniGo = { round: -1, at: 0 }, miniMusic = null, miniShown = null;
const secs = ms => (ms / 1000).toFixed(2);
const MEM_TONES = [330, 392, 494, 587];                     // blue, orange, green, yellow
let memShow = { key: null, at: 0 }, mashMusic = null;
function miniSound() {
  const m = S.phase === 'minigame' ? S.mini : null;
  if (m && m.stage === 'countdown' && m.goIn !== null && miniGo.round !== `${m.game}${m.round}`) {   // a new round: time the beeps to GO
    miniGo = { round: `${m.game}${m.round}`, at: performance.now() + m.goIn }; miniGoStart = performance.now();
    audio();
    const at = k => (miniGo.at - k * 1000 - performance.now()) / 1000;
    if (m.game === 'reaction') { beep(440, .12, 'triangle', .08); if (at(0) > 0) beep(1320, .6, 'square', .13, at(0)); }   // GO, after a random wait
    else {
      for (const k of [3, 2, 1]) if (at(k) > 0) beep(880, .16, 'square', .1, at(k));
      if (at(0) > 0) beep(1320, .55, 'square', .11, at(0));
      if (m.game === 'mash' && m.endIn !== null) { const end = (miniGo.at + 10000 - performance.now()) / 1000; beep(660, .3, 'square', .1, end); beep(990, .6, 'square', .1, end + .3); }
    }
  }
  if (m && m.game === 'memory' && m.stage === 'show' && m.memory && memShow.key !== `${m.round}-${m.memory.len}`) {   // the colours, in time with the pads
    const mm = m.memory;
    memShow = { key: `${m.round}-${mm.len}`, at: performance.now() + mm.showIn, on: mm.on, gap: mm.gap, seq: mm.seq.slice() };
    audio();
    mm.seq.forEach((c, k) => { const t = (mm.showIn + k * (mm.on + mm.gap)) / 1000; if (t >= 0) beep(MEM_TONES[c], mm.on / 1000 * .9, 'triangle', .16, t); });
  }
  // Button Mash: the bomb music (Hot Pursuit) while everyone mashes
  const mashing = !!(m && m.game === 'mash' && m.stage === 'go' && !S.paused && M.loaded && M.info && M.info.bomb);
  if (mashing && !mashMusic) mashMusic = streamLoop(M.info.bomb, M.duck, PTB_LEVEL);
  if (!mashing && mashMusic) mashMusic = stopLoop(mashMusic, .6);
  const quiet = !S.paused && ((m && !['ready', 'results'].includes(m.stage)) || S.phase === 'bomb');
  const want = quiet ? 'off' : 'on';
  if (M.loaded && want !== miniMusic) {
    if (want === 'off') ramp(M.gBg, 0, .8);
    else if (miniMusic === 'off') ramp(M.gBg, BG_LEVEL, 1.5);                    // the music comes back for the results
  }
  miniMusic = want;
}
const MINI_SUB = {
  tensec: { ready: 'When you hear <b>GO</b>, close your eyes and count <b>10 seconds</b> in your head.<br>Press your <b>buzzer</b> when you think the time is up. Closest wins!',
            run: 'Eyes closed, in silence. Press your <b>buzzer</b> when you think 10 seconds have passed.', results: 'Closest to <b>10.00 seconds</b> wins' },
  reaction: { ready: 'When the screen says <b>GO</b>, press your <b>red buzzer</b> as fast as you can.<br>Press too soon and you\u2019re out of that round!',
              run: 'Press your <b>red buzzer</b> the moment you see <b>GO</b>', results: 'The <b>fastest</b> press wins' },
  mash: { ready: 'When it says <b>GO</b>, press your <b>red buzzer</b> as many times as you can in <b>10 seconds</b>!', run: 'Mash that <b>red buzzer</b>!', results: 'The <b>most presses</b> wins' },
  memory: { ready: 'Watch the colours light up, then press the same colours on your buzzer, in order.<br>One wrong, or too slow, and you\u2019re out. One more colour every round!',
            show: 'Watch carefully...', input: 'Your turn! Press the colours, in order', next: '', results: 'The <b>longest sequence</b> wins' },
};
function renderMini() {
  const m = S.mini, box = $('mini');
  show('mini'); builtQ = null;
  box.classList.toggle('many', S.players.length > 8);
  ['tensec', 'reaction', 'mash', 'memory'].forEach(g => box.classList.toggle('g-' + g, m.game === g));
  box.classList.toggle('input', m.game === 'memory' && m.stage === 'input');
  $('miniSeats').style.setProperty('--cols', Math.ceil(S.players.length / 2));
  box.classList.toggle('results', m.stage === 'results');
  $('miniTitle').textContent = m.name;
  const sub = MINI_SUB[m.game] || MINI_SUB.tensec;
  if (m.stage === 'results') {
    $('miniSub').innerHTML = sub.results;
    if (miniShown !== `${m.game}${m.round}`) { miniShown = `${m.game}${m.round}`; renderMiniResults(m); }
    return;
  }
  miniShown = null;
  $('miniSub').innerHTML = m.stage === 'ready' ? sub.ready : m.game === 'memory' ? (m.stage === 'next' ? `Well done! Next round: <b>${m.memory.len + 1} colours</b>` : sub[m.stage] || '') : sub.run;
  if (m.game === 'mash') renderBars(m);
  const seats = $('miniSeats');
  const key = S.players.map(p => p.slot + p.name + (p.team ?? '')).join('|');
  if (seats._k !== key) {
    seats._k = key;
    seats.innerHTML = S.players.map(p => `<div class="podium${teamCls(p)}" data-slot="${p.slot}"><div class="dome"></div><div class="base"><div class="nm">${esc(p.name)}</div><div class="sc"></div></div></div>`).join('');
  }
  const mm = m.memory;
  for (const p of S.players) {
    const el = seats.querySelector(`[data-slot="${p.slot}"]`), done = m.pressed.includes(p.slot);
    let lit = !done, text = m.stage === 'ready' ? 'Ready' : done ? 'Pressed \u2713' : '', early = false, out = false;
    if (m.game === 'reaction' && m.stage !== 'ready') {
      early = (m.early || []).includes(p.slot);
      const t = m.times && m.times[p.slot];
      lit = m.stage === 'go' && t === undefined && !early;
      text = early ? 'Too soon!' : t !== undefined ? `${(t / 1000).toFixed(3)}s` : '';
    }
    if (m.game === 'memory' && mm && m.stage !== 'ready') {
      out = mm.out.includes(p.slot);
      const ok = mm.done.includes(p.slot);
      lit = m.stage === 'input' && !out && !ok;
      text = out ? 'Out' : ok ? '\u2713' : m.stage === 'input' ? `${mm.prog[p.slot] || 0} / ${mm.len}` : '';
    }
    el.classList.toggle('lit', lit); el.classList.toggle('done', !lit && !early && !out && m.stage !== 'ready');
    el.classList.toggle('early', early); el.classList.toggle('out', out);
    el.querySelector('.sc').textContent = text;
  }
  if (m.game === 'reaction' && m.stage === 'go' && miniFlashed !== m.round) { miniFlashed = m.round; box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); }
  if (m.game === 'memory' && mm) memInput = { end: performance.now() + mm.inputEnd, total: Math.max(1, mm.inputEnd - mm.inputIn) };
  miniTick();
}
let miniFlashed = null, memInput = { end: 0, total: 1 };
// Button Mash: everyone's presses as a bar race (the leader's bar glows)
function renderBars(m) {
  const box = $('miniBars'), counts = m.counts || {}, top = Math.max(0, ...S.players.map(p => counts[p.slot] || 0)), scale = Math.max(30, top * 1.1);
  box.classList.toggle('two', S.players.length > 10);
  const key = S.players.map(p => p.slot + p.name).join('|');
  if (box._k !== key) { box._k = key; box.innerHTML = S.players.map(p => `<div class="mb" data-slot="${p.slot}"><span class="nm">${esc(p.name)}</span><span class="tr"><i></i></span><b>0</b></div>`).join(''); }
  for (const p of S.players) {
    const row = box.querySelector(`[data-slot="${p.slot}"]`), n = counts[p.slot] || 0;
    row.querySelector('i').style.width = `${Math.min(100, n / scale * 100)}%`;
    row.querySelector('b').textContent = n;
    row.classList.toggle('lead', n > 0 && n === top);
  }
}
// The big middle text (and the Colour Memory pads), every frame
function miniTick() {
  if (!S || S.phase !== 'minigame') return;
  const m = S.mini, big = $('miniBig');
  let text = '', cls = '';
  const left = miniGo.at - performance.now();
  if (m.stage === 'ready') { text = m.game === 'memory' ? '' : 'Ready?'; cls = 'word'; }
  else if (m.game === 'reaction') {
    if (m.stage === 'countdown') { text = performance.now() - miniGoStart < 1500 ? 'Get ready...' : 'Wait for it...'; cls = 'wait'; }
    else if (m.stage === 'go') { text = 'GO!'; cls = 'go'; }
  } else if (m.game === 'mash') {
    if (m.stage === 'countdown') { if (left > 3000) { text = 'Get ready...'; cls = 'word'; } else if (left > 0) text = String(Math.ceil(left / 1000)); else { text = 'GO!'; cls = 'go'; } }
    else if (m.stage === 'go') { const t = Math.max(0, miniGo.at + 10000 - performance.now()); text = t > 9200 ? 'GO!' : String(Math.ceil(t / 1000)); cls = t > 9200 ? 'go clock' : 'clock'; }
  } else if (m.game === 'memory') {
    const pads = document.querySelectorAll('#miniPads .mpad'), sh = memShow;
    let lit = -1;
    if (m.stage === 'show' && sh.key && sh.seq) {
      const t = performance.now() - sh.at, k = Math.floor(t / (sh.on + sh.gap));
      if (t >= 0 && k < sh.seq.length && t - k * (sh.on + sh.gap) < sh.on) lit = sh.seq[k];
    }
    pads.forEach((el, i) => el.classList.toggle('on', i === lit));
    if (m.stage === 'input') $('memBar').firstChild.style.width = `${Math.max(0, Math.min(100, (memInput.end - performance.now()) / memInput.total * 100))}%`;
    text = m.stage === 'next' ? 'Well done!' : ''; cls = 'word';
  } else if (m.stage === 'countdown' || m.stage === 'counting') {
    if (left > 3000) { text = 'Get ready...'; cls = 'word'; }
    else if (left > 0) text = String(Math.ceil(left / 1000));
    else if (left > -1500) { text = 'GO!'; cls = 'go'; }
    else { text = 'Shh...'; cls = 'shh'; }
  }
  if (big.textContent !== text) { big.textContent = text; big.className = cls; void big.offsetWidth; if (text && !/clock/.test(cls)) big.classList.add('pop'); }
  else if (big.className.replace(' pop', '') !== cls) big.className = cls;
}
let miniGoStart = 0;
function renderMiniResults(m) {
  const ord = n => n + (['th','st','nd','rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)] || 'th');
  const rows = m.results, player = slot => S.players.find(p => p.slot === slot);
  const step = i => {
    const r = rows[i];
    if (!r || r.place === null) return '';
    return `<div class="step p${i + 1} ${r.place === 1 ? 'first' : ''}${teamCls(player(r.slot))}"><div class="dome ${r.place === 1 ? 'lit' : ''}"></div><div class="block">`
      + `<div class="place">${ord(r.place)}</div><div class="nm">${esc(r.name)}</div><div class="sc">${esc(r.main)}</div><div class="off">${esc(r.note || '')}</div></div></div>`;
  };
  $('miniStand').innerHTML = step(1) + step(0) + step(2);
  $('miniRest').innerHTML = rows.slice(3).concat(rows.slice(0, 3).filter(r => r.place === null))
    .map(r => `<span class="pill">${r.place === null ? '' : ord(r.place) + '  '}${esc(r.name)}  ${esc(r.main)}${r.note && r.place !== null ? ' (' + esc(r.note) + ')' : ''}</span>`).join('');
  restartMiniBeam();
  clearTimeout(celebrateT);
  celebrateT = setTimeout(() => {                                               // confetti from the winner, as at the end of a quiz
    if (S.phase !== 'minigame' || S.mini.stage !== 'results') return;
    const pts = [...document.querySelectorAll('#miniStand .step.first .dome')].map(d => { const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    if (pts.length) confetti.start(pts);
  }, 1300);
}
function restartMiniBeam() { const b = document.querySelector('#mini .beam'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }

// Started by start.js, once every part of the page has loaded
function startMiniGames() {
  (function miniLoop() { if (S && S.phase === 'minigame' && S.mini.stage !== 'results') miniTick(); requestAnimationFrame(miniLoop); })();
}
