// Host panel: fitting the screen (phone, tablet or PC), the columns, and the tabs on a phone.
// ---------- screen size: phone, tablet or PC ----------
var mode = function mode() {
  return innerWidth < 760 ? 'phone' : innerWidth < 1180 ? 'tab' : 'pc';
};
// A few boxes move to another column to suit the screen: [box, column, put it before this box]
var SPOTS = {
  pc: [['sWho', 'sC'], ['firstQ', 'iC'], ['pPlayers', 'cC'], ['pWho', 'cB', 'pUp']],
  tab: [['sWho', 'sB'], ['firstQ', 'iB'], ['pPlayers', 'cB', 'pUp'], ['pWho', 'cB', 'pPlayers']],
  phone: [['sWho', 'sC'], ['firstQ', 'iC'], ['pPlayers', 'cA'], ['pWho', 'cA', 'pAlt']]
};
var laidOut = '';
function arrange() {
  var m = mode();
  if (m !== laidOut) {
    laidOut = m;
    SPOTS[m].forEach(function (s) {
      var box = $(s[0]),
        col = $(s[1]),
        before = s[2] ? $(s[2]) : null;
      if (box.parentNode !== col || before && box.nextElementSibling !== before) col.insertBefore(box, before);
    });
    ['sC', 'iC', 'cC'].forEach(function (id) {
      return show(id, $(id).children.length > 0);
    });
    toggleMore(false);
  }
}
// On a phone the bottom bar sits over the page, so the page needs room under it
function fitBar() {
  var h = $('action').offsetHeight,
    phone = mode() === 'phone';
  document.body.style.paddingBottom = phone ? h + 10 + 'px' : '';
  $('toast').style.bottom = (phone ? h + 10 : 100) + 'px';
  $('moreSheet').style.bottom = h + 6 + 'px';
}
function resized() {
  clearTimeout(resized.t);
  resized.t = setTimeout(function () {
    arrange();
    render();
    fitCustoms(true);
  }, 80);
}

// Phones show one pane at a time, with tabs at the top: [tab, column]
var TABS = {
  setup: [['questions', 'sA'], ['howto', 'sB'], ['players', 'sC']],
  intro: [['rules', 'iA'], ['players', 'iB'], ['first', 'iC']]
};
var tabPick = {
  setup: 'questions',
  intro: 'rules'
};
var tabStage = null;
function tabLabel(k) {
  if (k === 'players') return S.phase === 'final' && tabStage === 'setup' ? 'Scores' : "Players (" + S.players.length + ")";
  return {
    questions: 'Questions',
    howto: 'Game mode',
    rules: 'Start screen',
    first: 'Question 1'
  }[k];
}
function renderTabs(stageId) {
  tabStage = stageId;
  var list = stageId ? TABS[stageId] : null;
  show('tabs', !!list);
  if (!list) return;
  html($('tabs'), list.map(function (t) {
    return "<button data-tab=\"" + t[0] + "\" class=\"" + (tabPick[stageId] === t[0] ? 'sel' : '') + "\">" + esc(tabLabel(t[0])) + "</button>";
  }).join(''));
  list.forEach(function (t) {
    return $(t[1]).classList.toggle('on', tabPick[stageId] === t[0]);
  });
}
// The guide in the bottom bar: tap it to read all of it (phones cut it short)
function foldGuide() {
  if (mode() === 'phone') {
    $('guide').classList.toggle('open');
    fitBar();
  }
}
function foldLog() {
  $('pLog').classList.toggle('open');
}

// Started by start.js, once every part of the panel has loaded
function startLayout() {
  addEventListener('resize', resized);
  addEventListener('orientationchange', resized);
  $('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]');
    if (!b || !tabStage) return;
    tabPick[tabStage] = b.getAttribute('data-tab');
    render();
    window.scrollTo(0, 0);
  });
}
