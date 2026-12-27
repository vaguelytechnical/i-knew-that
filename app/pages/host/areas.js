// Host panel: the areas along the top (Quiz, Players, Mini games, Builder, Results, Settings) and moving between them.
// The bottom bar runs the quiz whichever area is open.
var VIEWS = ['quiz', 'players', 'mini', 'builder', 'results', 'settings'];
var view = 'quiz',
  secPick = 'quiz';
function goTo(v) {
  if (view === v && v !== 'quiz') return;
  if (Builder.isOpen && v !== 'builder') return Builder.close(v); // (it saves first, then comes back here)
  view = v;
  toggleMore(false);
  togglePresetMenu(false);
  if (v === 'results') act('results', {
    do: 'list'
  });
  if (v === 'settings') unitAsk();
  if (v === 'builder') return Builder.openBuilder(S && S.settings.custom);
  render();
  window.scrollTo(0, 0);
}
function goSettings(sec) {
  secPick = sec;
  goTo('settings');
  render();
}
var between = function between() {
  return S.phase === 'lobby' || S.phase === 'final' || S.phase === 'cover';
}; // no quiz is being played
function renderNav() {
  VIEWS.forEach(function (v) {
    return document.body.classList.toggle('v-' + v, v === view);
  });
  document.querySelectorAll('#nav button').forEach(function (b) {
    var on = b.getAttribute('data-v') === view;
    b.className = on ? 'on' : '';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  $('navCount').textContent = S.players.length ? " (" + S.players.length + ")" : '';
}

// Started by start.js, once every part of the panel has loaded
function startAreas() {
  $('nav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-v]');
    if (b && S) goTo(b.getAttribute('data-v'));
  });
  $('setNav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-sec]');
    if (b) {
      secPick = b.getAttribute('data-sec');
      render();
      window.scrollTo(0, 0);
    }
  });
}
