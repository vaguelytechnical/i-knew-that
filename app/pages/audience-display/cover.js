// Audience display: the cover screen between quizzes, while the host picks the next one: everyone's night so far, and what
// they've done in all the quizzes saved in Results.
function renderCover() {
  show('cover'); builtQ = null;
  const C = S.cover || {}, last = C.last, night = S.settings.nightTotal !== false, ps = S.players, both = list => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  const sub = C.join ? 'New here? Press your <b>red buzzer</b> to join!' : 'Hang on a moment, and hands off those buzzers!';
  if ($('coverSub')._h !== sub) { $('coverSub')._h = sub; $('coverSub').innerHTML = sub; }
  const was = last ? `Last quiz: <b>${esc(last.quiz)}</b>${last.winners.length ? `, won by <b>${esc(both(last.winners))}</b>` : ''}` : '';
  if ($('coverLast')._h !== was) { $('coverLast')._h = was; $('coverLast').innerHTML = was; }
  // One line each, best first: by points tonight, or by score with the night total switched off
  const points = p => night ? p.night.points : p.score, list = ps.slice().sort((a, b) => points(b) - points(a) || b.night.wins - a.night.wins || a.slot - b.slot);
  const all = p => (S.allTime || {})[p.slot] || null, any = list.some(all), two = list.length > 10, full = !two;
  const cols = [[night ? 'Points tonight' : 'Score', p => points(p).toLocaleString('en-GB'), 'big']];
  if (list.some(p => p.night.quizzes > 0)) cols.push([two ? 'Wins' : 'Wins tonight', p => p.night.wins]);
  if (full) {
    cols.push(['Right answers', p => p.night.right]);
    if (list.some(p => p.night.fastest)) cols.push(['Quickest', p => p.night.fastest ? `${(p.night.fastest / 1000).toFixed(1)}s` : '-']);
    if (any) cols.push(['All-time wins', p => all(p) ? all(p).wins : '-'], ['Best quiz', p => all(p) ? all(p).best.toLocaleString('en-GB') : '-']);
  }
  let place = 0;
  const top = list.length ? points(list[0]) : 0;
  const rows = list.map((p, i) => {
    if (!i || points(p) !== points(list[i - 1])) place = i + 1;
    return `<div class="crow ${points(p) === top && top > 0 ? 'lead' : ''}"><span class="cp">${place}</span><span class="cn">${esc(p.name)}</span>${cols.map(([, f, c]) => `<span class="cv ${c || ''}">${f(p)}</span>`).join('')}</div>`;
  });
  const head = `<div class="crow chead"><span class="cp"></span><span class="cn"></span>${cols.map(([h]) => `<span class="cv">${h}</span>`).join('')}</div>`;
  const half = two ? Math.ceil(rows.length / 2) : rows.length;
  const h = !rows.length ? '' : `<div class="ccol">${head}${rows.slice(0, half).join('')}</div>` + (two ? `<div class="ccol">${head}${rows.slice(half).join('')}</div>` : '');
  const box = $('coverStats');
  box.classList.toggle('two', two); box.style.setProperty('--rows', half + 1); box.style.setProperty('--cols', cols.length);
  if (box._h !== h) { box._h = h; box.innerHTML = h; }
}
