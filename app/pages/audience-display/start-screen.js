// Audience display: the quiz start screen, and the rules full screen.
// ---------- quiz start screen ----------
function renderIntro() {
  show('intro'); builtQ = null;
  const st = S.settings;
  $('introTags').innerHTML = `<span class="tag ${modeClass()}">${esc(modeName())}</span>` + levelTag();
  $('introTitle').textContent = isCustom() ? (S.quizTitle || 'Custom quiz') : `${S.levelLabel} quiz`;
  const time = st.mode === 'classic' ? `<b>${st.seconds} seconds</b> to buzz in, <b>${st.answerSeconds} seconds</b> to answer` : `<b>${st.seconds} seconds</b> to answer`;
  $('introRules').innerHTML = `${esc(S.rules || '')}<br>${time}.`;
  $('intro').classList.toggle('tworows', fillSeats($('introSeats')) === 2);
  const freeBuzzers = (S.handsets || 0) > S.players.filter(p => !p.virtual).length, room = S.players.length < maxPlayers();
  $('introJoin').innerHTML = freeBuzzers ? 'Just arrived? Press your <b>red buzzer</b> now to join!' : 'Just arrived? Join on your phone now!';
  $('introJoin').style.visibility = room && (freeBuzzers || S.padQr) ? 'visible' : 'hidden';
  const pills = [[`${S.qTotal} questions`, '']];
  if (!isCustom()) pills.push([catName(), '']);
  if (S.teams) S.teams.forEach(t => pills.push([`${t.name}: ${t.slots.map(sl => (S.players.find(p => p.slot === sl) || {}).name).join(', ') || 'nobody yet'}`, `team tc-${t.colour}`]));
  $('introInfo').innerHTML = pills.map(([t, c]) => `<span class="pill ${c}">${esc(t)}</span>`).join('');
  const pc = playingCredit();
  $('introCredit').innerHTML = pc ? creditHtml(pc.credit, pc.creditUrl) : '';
}

// ---------- the rules, full screen (the host shows them from the start screen) ----------
function renderRules() {
  show('rules'); builtQ = null;
  const st = S.settings, P = S.points || 500, ff = S.ff || { max: 1000, min: 100 }, bp = S.bombPoints || { right: 100, penalty: 300 };
  $('rulesTags').innerHTML = `<span class="tag ${modeClass()}">${esc(modeName())}</span>` + levelTag();
  const red = '<span class="rd"></span>', cols = ['blue', 'orange', 'green', 'yellow'].map(c => `<span class="rc" style="background:var(--${c})"></span>`).join('');
  const num = n => `<span class="num">${n}</span>`;
  // [picture, words, the announcer's line for it]
  const lines = {
    classic: [[red, `When the timer starts, press your <b>red buzzer</b> to answer. You have <b>${st.seconds} seconds</b>.`, 'rule-buzz'],
              [cols, `The first to buzz picks an answer with the <b>colour buttons</b>, within <b>${st.answerSeconds} seconds</b>.`, 'rule-first'],
              [num('+' + P), `Right answer: <b>${P} points</b>. Wrong, or too slow: everyone else can <b>buzz in to steal</b>.`, 'rule-steal']],
    everyone: [[cols, `Everyone answers with the <b>colour buttons</b>. You have <b>${st.seconds} seconds</b>.`, 'rule-everyone'],
               [num('+' + P), `Every right answer scores <b>${P} points</b>. You can't change your answer, so think first!`, 'rule-points']],
    fastest: [[cols, `Everyone answers with the <b>colour buttons</b>. You have <b>${st.seconds} seconds</b>.`, 'rule-fastest'],
              [num(ff.max), `Be quick! A right answer scores <b>${ff.max}</b> straight away, down to <b>${ff.min}</b> at the end.`, 'rule-quick']],
    bomb: [[num('!'), 'Only the player holding the <b>bomb</b> answers, with the <b>colour buttons</b>.', 'rule-bomb'],
           [num('+' + bp.right), `Right: <b>${bp.right} points</b>, and the bomb passes to the next player. Wrong: you keep it.`, 'rule-pass'],
           [num('-' + bp.penalty), `The fuse is secret. When it goes <b>BOOM</b>, whoever is holding it loses <b>${bp.penalty} points</b>.`, 'rule-fuse']],
  }[st.mode] || [[num('?'), esc(S.rules || '')]];
  if (S.teams) lines.push([num(S.teams.length), 'You\u2019re playing in <b>teams</b>: everyone\u2019s points count for their team.', 'rule-teams']);
  if (st.tiebreak && st.mode !== 'bomb') lines.push([num('1st'), 'Level in first place at the end? A <b>tie-breaker</b> question decides it.', 'rule-tiebreak']);
  $('rulesBody').innerHTML = lines.map(([icon, text, say], i) => `<div class="rline ${i === ruleNow ? 'now' : ''}" data-say="${say || ''}"><span class="ri">${icon}</span><span>${text}</span></div>`).join('');
}
