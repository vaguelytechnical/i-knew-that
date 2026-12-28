// Audience display: the final podium (revealed third, second, first with the announcer), and confetti for the winner
// (raining all the time on the final scores).
// ---------- final ----------
function onPodium(list) { return Math.min(3, list.length && list[0].score > 0 ? list.filter(p => p.score > 0).length : list.length); }
function renderFinal() {
  show('final'); builtQ = null;
  const sorted = standings().sort((a, b) => b.score - a.score);
  const ranks = []; sorted.forEach((p, i) => ranks.push(i && p.score === sorted[i - 1].score ? ranks[i - 1] : i + 1));
  const ord = n => n + (['th','st','nd','rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)] || 'th');
  // "First win!" / "3rd win" for a winner, from the results history (players, not teams)
  const winsOf = p => { const n = !S.teams && ranks[sorted.indexOf(p)] === 1 && p.score > 0 && S.finalWins ? S.finalWins[String(p.name).trim().toLowerCase()] : 0;
    return n ? `<div class="wins">${n === 1 ? 'First win!' : `${ord(n)} win`}</div>` : ''; };
  // if anybody scored, the podium is only for people with points: everyone else is in the row underneath
  const up = onPodium(sorted);
  const step = i => i < up ? `<div class="step p${i + 1} ${POD.on && !POD.shown.has(i) ? 'wait' : ''} ${ranks[i] === 1 && sorted[i].score > 0 ? 'first' : ''} ${sorted[i].colour ? 'tc-' + sorted[i].colour : ''}"><div class="dome ${i === 0 ? 'lit' : ''}"></div><div class="block"><div class="place">${ord(ranks[i])}</div><div class="nm">${esc(sorted[i].name)}</div>${sorted[i].sub ? `<div class="mem">${esc(sorted[i].sub)}</div>` : ''}${winsOf(sorted[i])}<div class="sc">${sorted[i].score} pts</div></div></div>` : '';
  $('final').classList.toggle('many', sorted.length > 8);
  $('final').classList.toggle('nobeam', POD.on && !POD.shown.has(0));   // the spotlight waits for the winner
  $('stand').innerHTML = step(1) + step(0) + step(2);
  $('rest').innerHTML = sorted.slice(up).map((p, j) => `<span class="pill">${ord(ranks[j + up])}  ${esc(p.name)}  ${p.score} pts</span>`).join('');
}

// ---------- the reveal ----------
// With the announcer on: "In third place...", "In second place...", "And tonight's winner is...", and each step of the
// podium comes up as he says it. Without him (or if nobody scored, or this page was only just opened) it's all there
// at once. The phones and buzzer lights wait for the winner too, so they don't give it away: the game is told "podium".
const POD = { run: 0, on: false, shown: new Set() };
function podiumStop() { if (POD.on || POD.shown.size) { POD.on = false; POD.shown = new Set(); } POD.run++; }
async function podiumStart(prev) {
  const run = ++POD.run, live = () => run === POD.run && S.phase === 'final';
  const list = standings().sort((a, b) => b.score - a.score), top = list.length ? list[0].score : 0;
  const ranks = []; list.forEach((p, i) => ranks.push(i && p.score === list[i - 1].score ? ranks[i - 1] : i + 1));
  POD.shown = new Set();
  const first = prev !== null && prev !== 'minigame';          // (not coming back to them from a mini game)
  POD.on = first && top > 0 && annReady('winner') && !document.hidden;
  if (!POD.on) {
    send({ t: 'podium' });
    if (list.length) celebrate();
    if (first) announce(top > 0 ? 'congratulations' : 'nobody-scored', 1500);
    return;
  }
  const reveal = who => { who.forEach(i => POD.shown.add(i)); document.querySelectorAll('#stand .step').forEach(el => { if (who.some(i => el.classList.contains('p' + (i + 1)))) el.classList.remove('wait'); }); };
  const count = r => ranks.filter(x => x === r).length, seen = r => [0, 1, 2].slice(0, onPodium(list)).filter(i => ranks[i] === r);
  ANN.hold = true;
  await announce('final', 600);
  for (const [r, word] of [[3, 'third'], [2, 'second']]) {
    if (!live()) return;
    const who = seen(r);
    if (!who.length) continue;
    await announce(count(r) > 1 && annReady(word + '-shared') ? word + '-shared' : word, 350);
    if (!live()) return;
    reveal(who);
    await sleep(1300);
  }
  if (!live()) return;
  await announce(S.teams && annReady('winner-team') ? 'winner-team' : 'winner', 200);
  if (!live()) return;
  drumRoll(1.3);
  await sleep(1450);
  if (!live()) return;
  reveal(seen(1)); $('final').classList.remove('nobeam');
  send({ t: 'podium' });
  ANN.hold = false; clearTimeout(ANN.duckT); if (M.talk) ramp(M.talk, 1, .1);   // the music comes back with a bang
  if (SFX.final) SFX.final();
  celebrate(250);
  const joint = count(1) > 1, second = joint ? top : list[1] ? list[1].score : null;
  const wins = !S.teams && !joint && S.finalWins ? S.finalWins[String(list[0].name).trim().toLowerCase()] : 0;
  announce(joint ? 'joint-winners' : 'congratulations', 900);
  // one more thing worth saying about it, or a round of applause
  announce(joint ? 'applause' : second !== null && top - second <= Math.min(500, top * .2) ? 'so-close' : second !== null && top - second >= 1000 && second <= top * .6 ? 'by-a-mile'
    : wins >= 2 ? 'won-again' : wins === 1 && Math.random() < .6 ? 'first-win' : 'applause', 900);
  announce('goodbye', 2500);
}
// A drum roll that builds up (as loud as the volume setting)
function drumRoll(secs) {
  const v = Math.pow((S.volume || 0) / 10, 1.6);
  if (v > 0) for (let t = 0; t < secs; t += .042) noise(.07, v * (.05 + .16 * t / secs) * (.8 + Math.random() * .4), t, 3200);
}

// ---------- confetti for the winner ----------
const confetti = (() => {
  const cv = $('confetti'), ctx = cv.getContext('2d');
  const COLS = ['#ff2a2a', '#1f8bff', '#ff8a00', '#2ecc40', '#ffd60a', '#ffffff', '#b9a8ff'];
  let parts = [], raf = 0, rainUntil = 0, heavyUntil = 0, sources = [];
  const size = () => { const r = window.devicePixelRatio || 1; cv.width = innerWidth * r; cv.height = innerHeight * r; ctx.setTransform(r, 0, 0, r, 0, 0); };
  addEventListener('resize', size); size();
  const piece = (x, y, vx, vy) => {
    const u = innerHeight / 1000;
    parts.push({ x, y, vx: vx * u, vy: vy * u, w: (11 + Math.random() * 13) * u, h: (7 + Math.random() * 8) * u, r: Math.random() * 6.3,
                 vr: (Math.random() - .5) * .35, c: COLS[Math.random() * COLS.length | 0], wob: Math.random() * 6.3, u });
  };
  function burst(x, y, n = 140) { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 1.9, sp = 10 + Math.random() * 22; piece(x, y, Math.cos(a) * sp, Math.sin(a) * sp); } }
  function frame(now) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (now < rainUntil) for (const sx of sources) if (Math.random() < (now < heavyUntil ? .9 : .4)) piece(sx + (Math.random() - .5) * innerWidth * .22, -20, (Math.random() - .5) * 4, 2 + Math.random() * 4);
    for (const p of parts) {
      p.vy += .45 * p.u; p.vx *= .985; p.vy = Math.min(p.vy, 7 * p.u + 3); p.wob += .12;
      p.x += p.vx + Math.sin(p.wob) * .8 * p.u; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, Math.abs(Math.cos(p.wob)) * .8 + .2);
      ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
    }
    parts = parts.filter(p => p.y < innerHeight + 40);
    raf = parts.length || now < rainUntil ? requestAnimationFrame(frame) : 0;
  }
  return {
    // fire from each winner's podium, then rain down over them for a while (forever: until stop(), lighter after
    // the first 9 seconds; with no winners it rains across the whole screen)
    start(points, forever) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || (!points.length && !forever)) return;
      sources = points.length ? points.map(p => p.x) : [.2, .5, .8].map(f => innerWidth * f);
      points.forEach(p => burst(p.x, p.y));
      if (points.length) { burst(innerWidth * .04, innerHeight, 60); burst(innerWidth * .96, innerHeight, 60); }
      heavyUntil = performance.now() + 9000;
      rainUntil = forever ? Infinity : heavyUntil;
      if (!raf) raf = requestAnimationFrame(frame);
    },
    stop() { parts = []; rainUntil = 0; heavyUntil = 0; if (raf) cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, innerWidth, innerHeight); },
  };
})();
let celebrateT = 0;
function celebrate(wait = 1300) {
  clearTimeout(celebrateT);
  celebrateT = setTimeout(() => {                          // once the spotlight has found the winner
    if (S.phase !== 'final') return;
    const top = Math.max(0, ...S.players.map(p => p.score));   // nobody scored: no winner to fire from, but it still rains
    const pts = !top ? [] : [...document.querySelectorAll('#stand .step.first .dome')].map(d => { const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    confetti.start(pts, true);
  }, wait);
}
