// Host panel: the buzzer test.
// ---------- buzzer test ----------
// The server says which handsets are lit (T.lit) and the last button pressed (T.last). Presses light up here for a moment.
var T = null,
  testSeq = 0;
var pressed = {}; // handset id -> { button, t }
var BUTTON_NAMES = {
  red: 'red buzzer',
  blue: 'blue',
  orange: 'orange',
  green: 'green',
  yellow: 'yellow'
};
function pressLabel(id) {
  var m = /^hid(\d+)-(\d)$/.exec(id);
  if (m) return "Handset " + (+m[1] * 4 + +m[2] + 1);
  if (/^pad-/.test(id)) {
    var p = S && S.players.find(function (x) {
      return x.id === id;
    });
    return p ? p.name + "'s phone" : 'A phone controller';
  }
  return 'Something';
}
function renderTest() {
  var open = !!(T && T.on);
  $('bt').classList.toggle('open', open);
  $('btShade').classList.toggle('open', open);
  if (!open || !S) return;
  if (T.last && T.last.seq > testSeq) {
    testSeq = T.last.seq;
    pressed[T.last.id] = {
      button: T.last.button,
      t: Date.now()
    };
    setTimeout(renderTest, 900);
  }
  var ids = T.handsets || [],
    lit = {};
  (T.lit || []).forEach(function (id) {
    lit[id] = true;
  });
  $('btModes').querySelectorAll('button').forEach(function (b) {
    b.classList.toggle('sel', T.mode === b.getAttribute('data-m'));
    b.onclick = function () {
      return act('buzzTest', {
        mode: b.getAttribute('data-m')
      });
    };
  });
  html($('btStatus'), !S.hidAvailable ? '<div class="warn">The buzzer driver didn\'t install, so USB buzzers can\'t be used on this PC. Phone controllers still work.</div>' : !ids.length ? '<div class="warn"><b>No buzzers found.</b> Plug the USB dongle into the PC that runs the game: it\'s found within a few seconds. Wireless sets need pairing first: hold each handset\'s switch up until its blue light comes on.</div>' : "<b>" + ids.length / 4 + " dongle" + (ids.length > 4 ? 's' : '') + " found: " + ids.length + " handsets.</b> <span class=\"note\">" + (T.mode === 'cycle' ? 'Each handset lights in turn, in order.' : T.mode === 'flash' ? 'All the handsets are flashing.' : T.mode === 'all' ? 'All the handsets should be lit.' : T.mode === 'one' ? "Only " + pressLabel(T.one) + " should be lit." : 'All lights off.') + "</span>");
  var now = Date.now();
  var cards = '';
  ids.forEach(function (id, k) {
    if (ids.length > 4 && k % 4 === 0) cards += "<div class=\"dongle\">Dongle " + (k / 4 + 1) + "</div>";
    var pr = pressed[id] && now - pressed[id].t < 850 ? pressed[id].button : null,
      p = S.players.find(function (x) {
        return x.id === id;
      });
    cards += "<button class=\"hs" + (lit[id] ? ' lit' : '') + (T.mode === 'one' && T.one === id ? ' one' : '') + (pr === 'red' ? ' pr-red' : '') + "\" data-id=\"" + id + "\" aria-label=\"" + pressLabel(id) + ": light only this one\"><span class=\"hsi\">" + ("<span class=\"dome\"></span><span class=\"keys\">" + COLOURS.map(function (c) {
      return "<i class=\"" + c + (pr === c ? ' on' : '') + "\"></i>";
    }).join('') + "</span>") + ("<b>" + pressLabel(id) + "</b><small>" + (p ? esc(p.name) : '') + "</small></span></button>");
  });
  html($('btGrid'), cards);
  $('btGrid').querySelectorAll('.hs').forEach(function (b) {
    b.onclick = function () {
      return act('buzzTest', {
        mode: 'one',
        handset: b.getAttribute('data-id')
      });
    };
  });
  var L = T.last && now - (pressed[T.last.id] || {}).t < 6000 ? T.last : null;
  html($('btLast'), L ? "Last press: <b>" + esc(pressLabel(L.id)) + "</b>, <span class=\"pressed\" style=\"background:" + {
    red: '#ff5252',
    blue: '#64a8ff',
    orange: '#ffb74d',
    green: '#81c784',
    yellow: '#fff176'
  }[L.button] + "\">" + (BUTTON_NAMES[L.button] || L.button) + "</span>" : '<span class="note">Press a button on a handset...</span>');
  if (L) {
    clearTimeout(renderTest.t);
    renderTest.t = setTimeout(renderTest, 6100);
  }
}
