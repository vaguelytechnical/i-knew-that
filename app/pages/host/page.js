// Host panel: which stage of the game the page shows, and drawing it.
// ---------- page ----------
function stage() {
  if (S.phase === 'lobby' || S.phase === 'cover') return 'setup';
  if (S.phase === 'minigame') return 'mini';
  if (S.phase === 'loading' || S.phase === 'intro') return 'intro';
  if (S.phase === 'final') return 'final';
  return 'play'; // question, answering, reveal, scores, tiebreak
}
var lastPhase = '',
  undoKey = '',
  undoAt = 0;
function render() {
  if (!S) return;
  arrange();
  if (S.phase !== lastPhase) {
    // phones: start each part of the game on its first tab
    if (S.phase === 'final') tabPick.setup = 'players';
    if (lastPhase === 'final') tabPick.setup = 'questions';
    if (S.phase === 'intro') tabPick.intro = 'rules';
    if (S.phase === 'minigame' && view === 'quiz') view = 'mini';
    if (lastPhase === 'minigame' && view === 'mini') view = 'quiz'; // "Back to quiz" goes back to the quiz set-up
    if (S.phase !== 'answering' && lastPhase !== 'answering') $('guide').classList.remove('open');
    if (S.phase !== 'question') pressing([]);
    lastPhase = S.phase;
  }
  renderNav();
  $('curtainBtn').style.display = S.curtain && S.curtain.open ? 'none' : 'inline-block';
  soundWarning();
  renderUpdate();
  renderHello();
  // the curtains are closed on the audience display: the buzzers do nothing until the show starts, and nothing can be
  // started. Players and presets, Results and Settings still work.
  var closed = !(S.curtain && S.curtain.open),
    shut = closed && !S.claim;
  document.body.classList.toggle('shut', closed);
  html($('pHint'), shut ? '<b style="color:#c62828">The buzzers are off</b> while the curtains are closed. Press <b>Start the show</b> to raise them, then players can join.' : S.phase === 'cover' && !S.cover.join ? '<b style="color:#c62828">The buzzers are off</b> on the screen between quizzes. Press <b>Let people join</b> (at the bottom) for new players.' : S.phase === 'final' ? '' : 'Press a <b style="color:#c62828">red buzzer</b> to join. A row turns <b style="background:#ffeb3b">yellow</b> when its player presses.');
  var st = stage();
  var quiz = view === 'quiz' && st !== 'mini',
    minis = view === 'mini' || view === 'quiz' && st === 'mini';
  show('setup', quiz && between());
  show('intro', quiz && S.phase === 'intro');
  show('loadingBox', quiz && S.phase === 'loading');
  show('play', quiz && st === 'play');
  show('minigame', minis);
  show('playersV', view === 'players');
  show('builder', view === 'builder');
  show('results', view === 'results');
  show('settings', view === 'settings');
  renderTabs(!quiz ? null : between() ? 'setup' : S.phase === 'intro' ? 'intro' : null);
  renderClaim();
  renderUndo();
  if (!between()) togglePresetMenu(false);
  if (quiz && between()) renderSetup();
  if (quiz && S.phase === 'intro') renderIntro();
  if (quiz && st === 'play') renderPlay();
  if (minis) renderMiniHost();
  if (view === 'players') renderPlayersView();
  if (view === 'builder') Builder.refresh();
  if (view === 'results') drawResults();
  if (view === 'settings') renderSettings();
  renderAction();
  renderClock();
  fitBar();
}
// "Gran was removed. Undo": wherever you are, for 20 seconds (it stays in Players until someone else is removed)
function renderUndo() {
  var u = S.undo,
    key = u ? u.join('|') : '';
  if (key !== undoKey) {
    undoKey = key;
    undoAt = Date.now();
    clearTimeout(renderUndo.t);
    if (u) renderUndo.t = setTimeout(render, 20500);
  }
  show('undoBar', !!u && (view === 'players' || Date.now() - undoAt < 20000));
  if (u) $('undoText').textContent = u.length === 1 ? u[0] + " was removed." : u.length + " players were removed.";
}
var cd = function cd() {
  return S.countdownTimes || [];
};
function timingText(st) {
  if (st.mode === 'bomb') return st.bombs + " bombs, each with a secret 20 to 40 second fuse.";
  var music = cd().includes(st.seconds) ? ' Countdown music plays.' : '';
  return st.mode === 'classic' ? st.seconds + " seconds to buzz in, then " + st.answerSeconds + " seconds to answer." + music : st.seconds + " seconds to answer." + music;
}
var goodCustoms = function goodCustoms() {
  return (S.customQuizzes || []).filter(function (q) {
    return !q.error;
  });
};
function questionsText(st) {
  if (st.source === 'custom') {
    var q = goodCustoms().find(function (x) {
      return x.file === st.custom;
    });
    if (!q) return 'No custom quiz chosen yet.';
    var n = st.customCount && st.customCount < q.count ? st.customCount : q.count;
    return "Custom quiz \"" + q.title + "\": " + (n === q.count ? "all " + n : n + " of " + q.count) + " questions.";
  }
  var lv = (S.levels.find(function (l) {
    return l.id === st.level;
  }) || {}).label;
  return st.count + " " + lv + " questions from the internet. Category: " + S.categoryName + ".";
}
