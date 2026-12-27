// Host panel: shared helpers, and the state every part uses.
// Host panel. Written to run on old tablets and phones too (Android 4.4 era): no Map, Set, Promise, fetch or ResizeObserver.
var COLOURS = ['blue', 'orange', 'green', 'yellow'],
  LET = 'ABCD';
var $ = function $(id) {
  return document.getElementById(id);
};
var arr = function arr(list) {
  return Array.prototype.slice.call(list || []);
};
var mashEnd = 0,
  memEnd = 0;
var S = null,
  ws = null,
  timerEnd = 0,
  timerTotal = 1,
  mainAction = null,
  bombEnd = 0,
  bombTotal = 1,
  miniGoAt = 0,
  lastMsg = 0,
  retry = 0;
var esc = function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;'
    }[c];
  });
};
var html = function html(el, h) {
  if (el._h !== h) {
    el._h = h;
    el.innerHTML = h;
  }
}; // only touch the page when something changed
var show = function show(el, on) {
  return (typeof el === 'string' ? $(el) : el).classList.toggle('hidden', !on);
};
var maxOf = function maxOf(list, start) {
  return list.reduce(function (m, v) {
    return v > m ? v : m;
  }, start);
};
var minOf = function minOf(list, start) {
  return list.reduce(function (m, v) {
    return v < m ? v : m;
  }, start);
};
var nameOf = function nameOf(slot) {
  return (S.players.find(function (p) {
    return p.slot === slot;
  }) || {}).name || 'Someone';
};
// The key pressed, in old browsers too (they only give a number)
function keyOf(e) {
  if (e.key) return e.key === 'Spacebar' ? ' ' : e.key === 'Esc' ? 'Escape' : e.key;
  return {
    13: 'Enter',
    27: 'Escape',
    32: ' ',
    80: 'p'
  }[e.keyCode] || '';
}
var LEVEL_HELP = {
  supereasy: 'Ages 5+',
  easy: 'Families',
  normal: 'Teens & adults',
  expert: 'Quiz fans'
};
var MODE_HELP = {
  classic: 'Buzz in with red, then answer. Wrong? Others can steal.',
  everyone: 'Everyone answers with a colour. 500 for each right answer.',
  fastest: 'Everyone answers. The quicker the right answer, the more points.',
  bomb: 'Only the bomb holder answers. Right passes it on. When it goes off, the holder loses 300.'
};
$('count').innerHTML = [5, 10, 15, 20, 25, 30, 40, 50].map(function (n) {
  return "<option value=\"" + n + "\">" + n + "</option>";
}).join('');
$('secs').innerHTML = [5, 8, 10, 12, 15, 20, 25, 30, 45, 60].map(function (n) {
  return "<option value=\"" + n + "\">" + n + "</option>";
}).join('');
$('ansSecs').innerHTML = [3, 4, 5, 6, 8, 10, 15].map(function (n) {
  return "<option value=\"" + n + "\">" + n + "</option>";
}).join('');
