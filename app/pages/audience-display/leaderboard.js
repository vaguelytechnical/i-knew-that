// Audience display: the leaderboard, the tie-breaker title card and the pause screen.
// ---------- leaderboard: rows start in the old order, then slide to the new one while the scores count up ----------
let boardKey = null, boardTimers = [];
function renderScores() {
  show('scores'); builtQ = null;
  const B = S.board || { prev: {}, after: S.qNumber };
  $('sbSub').textContent = `After ${B.after} of ${S.qTotal} questions`;
  const key = `${B.after}-${S.players.map(p => p.slot + ':' + p.team).join(',')}-${!!S.teams}`;
  if (boardKey === key) return;                            // already showing this one
  boardKey = key;
  boardTimers.forEach(clearTimeout); boardTimers = [];
  const rows = standings(B.prev).map(r => ({ ...r, now: r.score }));
  const before = [...rows].sort((a, b) => b.prev - a.prev || a.slots[0] - b.slots[0]);
  const after = [...rows].sort((a, b) => b.now - a.now || before.indexOf(a) - before.indexOf(b));
  const places = (list, val) => { const m = new Map(); list.forEach((r, i) => m.set(r, i && val(r) === val(list[i - 1]) ? m.get(list[i - 1]) : i + 1)); return m; };
  const pBefore = places(before, r => r.prev), pAfter = places(after, r => r.now);
  const moved = new Set(rows.map(r => r.prev)).size > 1;       // everyone level before (e.g. the first leaderboard): no arrows
  // up to 8 rows in one column; more in two (places 1-10 on the left), smaller so they still fit under the title
  const n = rows.length, cols = n > 8 ? 2 : 1, per = Math.ceil(n / cols), top = Math.max(...rows.map(r => r.now));
  const step = Math.min(innerHeight * 0.092, innerHeight * 0.68 / per), colW = innerWidth * (cols === 2 ? 0.44 : 0.66), colGap = innerWidth * 0.025;
  const at = i => `translate(${Math.floor(i / per) * (colW + colGap)}px, ${(i % per) * step}px)`;
  const board = $('board');
  board.classList.toggle('two', cols === 2);
  board.style.width = `${cols * colW + (cols - 1) * colGap}px`;
  board.style.height = `${per * step}px`;
  board.style.setProperty('--colw', `${colW}px`); board.style.setProperty('--rowh', `${step * 0.87}px`); board.style.setProperty('--rowf', `${step * 0.435}px`);
  board.innerHTML = before.map(r => `<div class="brow still ${r.colour ? 'tc-' + r.colour : ''}" data-key="${r.key}" style="transform:${at(before.indexOf(r))}">
      <span class="bp">${pBefore.get(r)}</span>${r.colour ? '<div class="tblock"></div>' : '<div class="dome lit"></div>'}<span class="bn">${esc(r.name)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><span class="bg">${r.now > r.prev ? '+' + (r.now - r.prev) : ''}</span><span class="mv"></span><span class="bs">${r.prev}</span></div>`).join('');
  const els = new Map(before.map(r => [r, board.querySelector(`.brow[data-key="${r.key}"]`)]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // step 1 (after a moment): rows slide to their new places and the scores count up; step 2: arrows and the leader
  const step1 = instant => after.forEach((r, i) => {
    const el = els.get(r);
    el.classList.remove('still');
    el.style.transform = at(i);
    el.querySelector('.bp').textContent = pAfter.get(r);
    countUp(el.querySelector('.bs'), r.prev, r.now, instant || reduce ? 0 : 1100);
  });
  const step2 = () => after.forEach(r => {
    const el = els.get(r), mv = el.querySelector('.mv'), d = moved ? pBefore.get(r) - pAfter.get(r) : 0;
    mv.className = 'mv' + (d > 0 ? ' up' : d < 0 ? ' down' : '');
    mv.textContent = d ? Math.abs(d) : '';
    el.classList.toggle('lead', r.now === top && top > 0);
    el.classList.add('done');
  });
  const msgs = boardMessages(before, after, pBefore, pAfter, moved);
  const msgEl = $('sbMsg'), said = new Set(); msgEl.classList.remove('on'); msgEl.innerHTML = '';
  announce('scores', 100);                                   // "Time to check the leaderboard!"
  const say = i => {                                         // the messages take turns, 4.5 seconds each
    msgEl.classList.remove('on');
    boardTimers.push(setTimeout(() => {
      msgEl.innerHTML = msgs[i].text; msgEl.style.fontSize = '';
      if (!said.has(i)) { said.add(i); announce(msgs[i].say); }   // the announcer says each one the first time it's up
      const w = msgEl.scrollWidth, room = innerWidth * .92;  // a long one shrinks to fit on one line
      if (w > room) msgEl.style.fontSize = `${(4.4 * room / w).toFixed(2)}vh`;
      msgEl.classList.add('on');
      if (msgs.length > 1) boardTimers.push(setTimeout(() => say((i + 1) % msgs.length), 4500));
    }, msgEl.innerHTML ? 450 : 0));
  };
  boardFinish = () => { step1(true); step2(); if (msgs.length) say(0); };
  if (document.hidden) return finishBoard();                // nobody can see it: go straight to the new scores
  boardTimers.push(setTimeout(() => step1(false), reduce ? 0 : 900));
  boardTimers.push(setTimeout(() => { step2(); boardFinish = null; if (msgs.length) say(0); }, reduce ? 0 : 2100));
}

// The line at the top of the leaderboard: who's in the lead, who's climbing, who's slipped, who scored the most since
// the last leaderboard, and how close first and second are. A few of them, in that order, said a few different ways.
// Each is { text: what's on the screen, say: the announcer's lines for it (sounds/announcer) }.
function boardMessages(before, after, pBefore, pAfter, moved) {
  const nm = r => `<b>${esc(r.name)}</b>`;
  const both = list => list.length === 2 ? `${nm(list[0])} and ${nm(list[1])}` : list.slice(0, -1).map(nm).join(', ') + ' and ' + nm(list[list.length - 1]);
  const any = list => list[Math.floor(Math.random() * list.length)];
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)] || 'th');
  const msgs = [], add = (say, text) => msgs.push({ say, text }), top = after.length ? after[0].now : 0, leaders = after.filter(r => r.now === top);
  if (!after.length) return msgs;
  if (top <= 0) add('nobody', any(['Nobody has scored yet. Plenty of time!', 'Still all to play for!']));
  else if (leaders.length === 1) {
    const L = leaders[0], wasTop = pBefore.get(L) === 1 && before.filter(r => r.prev === before[0].prev).length === 1;
    add(!moved ? 'lead-first' : wasTop ? 'lead-still' : 'lead-new', !moved ? any([`${nm(L)}, you're in the lead. Well done!`, `${nm(L)} is out in front. Well done!`])
      : wasTop ? any([`${nm(L)}, you're still in the lead. Well done!`, `${nm(L)} stays on top. Can anyone catch them?`])
      : any([`${nm(L)} takes the lead! Well done!`, `${nm(L)}, you're in the lead now. Well done!`]));
  } else add(leaders.length === 2 ? 'tie' : leaders.length === 3 ? 'tie-three' : leaders.length === after.length ? 'tie-everyone' : 'tie', leaders.length <= 3 ? `${both(leaders)} are neck and neck at the top!` : `It's a ${leaders.length}-way tie for first place!`);
  if (moved) {
    const ups = after.filter(r => !(top > 0 && leaders.includes(r))).map(r => [r, pBefore.get(r) - pAfter.get(r)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    if (ups.length) { const [r, d] = ups[0]; add(d >= 2 ? 'up-lots' : 'up', d >= 2 ? any([`${nm(r)} shoots up ${d} places!`, `Look at ${nm(r)} go: up ${d} places!`]) : any([`${nm(r)} is creeping back up...`, `${nm(r)} is on the way up...`])); }
    const downs = after.map(r => [r, pAfter.get(r) - pBefore.get(r)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    if (downs.length) { const r = downs[0][0], at = ord(pAfter.get(r)); add('down', any([`Watch out, ${nm(r)}: you've slipped to ${at}!`, `${nm(r)} has dropped to ${at}. Time to fight back!`])); }
    const best = after.filter(r => r.now > r.prev).sort((a, b) => (b.now - b.prev) - (a.now - a.prev))[0];
    if (best && after.filter(r => r.now - r.prev === best.now - best.prev).length === 1) add('best', any([`${nm(best)} scored ${best.now - best.prev} points since the last scores. On fire!`, `Most points since the last scores: ${nm(best)}, with ${best.now - best.prev}!`]));
  }
  if (leaders.length === 1 && top > 0 && after.length > 1) {
    const gap = top - after[1].now;
    if (gap <= 500) add('close', any([`Only ${gap} points between ${nm(after[0])} and ${nm(after[1])}!`, `${nm(after[1])} is just ${gap} points behind ${nm(after[0])}!`]));
  }
  if (moved && msgs.length < 2) add('same', any(['No change! It\'s all still to play for!', 'As you were! It\'s all still to play for!']));
  return msgs.slice(0, 4);
}
// The browser pauses timers and animations while the audience display page is hidden or covered (another tab, or the host
// window on top of it on the same PC). A leaderboard that appeared then would sit at the old scores, which are 0 at
// the first one. So when the page comes back into view, any leaderboard still animating jumps to the end.
let boardFinish = null;
// Leaving the leaderboard: its messages (and the announcer reading them out) stop at once
function boardStop() { if (boardTimers.length) { boardTimers.forEach(clearTimeout); boardTimers = []; } boardFinish = null; }
function finishBoard() { boardTimers.forEach(clearTimeout); boardTimers = []; if (boardFinish) { const f = boardFinish; boardFinish = null; f(); } }
function countUp(el, from, to, ms) {
  el.dataset.to = to;                                      // the number it ends on, whatever happens to the animation
  if (!ms || from === to) { el.textContent = to; return; }
  const t0 = performance.now();
  (function f(t) { if (el.dataset.to != to) return; const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (to - from) * e); if (k < 1) requestAnimationFrame(f); })(t0);
  setTimeout(() => { if (el.dataset.to == to) el.textContent = to; }, ms + 150);   // in case animation frames are paused
}

// ---------- tie-breaker title card ----------
function renderTiebreak() {
  show('tiebreak'); builtQ = null;
  const T = S.tiebreak; if (!T) return;
  const names = T.names.length === 2 ? T.names.join(' and ') : T.names.slice(0, -1).join(', ') + ' and ' + T.names.slice(-1);
  $('tbText').innerHTML = `<b>${esc(names)}</b> are level on <b>${T.score}</b> points!`;
  const key = T.slots.join(',');
  $('tbSeats').style.setProperty('--n', T.slots.length); $('tbSeats').classList.toggle('many', T.slots.length > 4);
  if ($('tbSeats').dataset.key !== key) {
    $('tbSeats').dataset.key = key;
    $('tbSeats').innerHTML = T.slots.map(slot => `<div class="podium lit${teamCls(S.players.find(x => x.slot === slot))}" data-slot="${slot}"><div class="dome"></div><div class="base"><div class="nm"></div><div class="sc"></div></div></div>`).join('');
  }
  T.slots.forEach(slot => {
    const p = S.players.find(x => x.slot === slot), el = $('tbSeats').querySelector(`[data-slot="${slot}"]`);
    if (p && el) { el.querySelector('.nm').textContent = p.name; el.querySelector('.sc').textContent = `${p.score} pts`; }
  });
}

// Standings: players, or teams when playing in teams ({ key, name, sub, score, prev, colour, slots })
function standings(prev = {}) {
  if (S.teams) return S.teams.filter(t => t.slots.length).map(t => ({ key: 't' + t.i, name: t.name, colour: t.colour, slots: t.slots, score: t.score,
    prev: t.slots.reduce((n, sl) => n + (prev[sl] || 0), 0), sub: t.slots.map(sl => (S.players.find(p => p.slot === sl) || {}).name).filter(Boolean).join(', ') }));
  return S.players.map(p => ({ key: 'p' + p.slot, name: p.name, slots: [p.slot], score: p.score, prev: prev[p.slot] || 0, colour: null, sub: '' }));
}
const teamCls = p => (S.teams && p && p.team != null && S.teams[p.team] ? ` tc-${S.teams[p.team].colour}` : '');

// ---------- pause screen: scores so far ----------
function renderPause() {
  $('pause').classList.toggle('on', !!S.paused);
  if (!S.paused) return;
  const sorted = standings().sort((a, b) => b.score - a.score), top = sorted.length ? sorted[0].score : 0;
  const done = S.tiebreak || S.phase === 'tiebreak' ? S.qTotal : ['reveal', 'scores'].includes(S.phase) ? Math.min(S.qNumber, S.qTotal) : Math.max(0, S.qNumber - 1);
  $('pHead').textContent = done ? `Scores after ${done} of ${S.qTotal} questions` : S.players.length ? 'Players' : '';
  let place = 0;
  const cols = sorted.length > 12 ? 3 : sorted.length > 4 ? 2 : 1;
  $('pause').classList.toggle('many', sorted.length > 8);
  $('pScores').className = cols === 1 ? 'one' : '';
  $('pScores').style.gridTemplateColumns = cols === 3 ? 'repeat(3, 27vw)' : '';
  $('pScores').style.setProperty('--rows', Math.ceil(sorted.length / cols));
  $('pScores').innerHTML = sorted.map((p, i) => {
    if (i === 0 || p.score !== sorted[i - 1].score) place = i + 1;
    return `<div class="prow ${p.score === top && top > 0 ? 'lead' : ''} ${p.colour ? 'team tc-' + p.colour : ''}"><span class="pp">${place}</span><span class="pn">${esc(p.name)}${p.sub ? `<small>${esc(p.sub)}</small>` : ''}</span><span class="ps">${p.score}</span></div>`;
  }).join('');
}

// Started by start.js, once every part of the page has loaded
function startLeaderboard() {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) finishBoard(); });
}
