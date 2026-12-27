// Host panel: player presets (the players folder) and handing out the buzzers.
// ---------- player presets (players folder) ----------
// Handing out the buzzers: each name in turn presses a free red buzzer
function renderClaim() {
  var c = S.phase === 'lobby' ? S.claim : null;
  show('claimBox', !!c && (view === 'quiz' || view === 'players'));
  if (!c) return;
  html($('claimBox'), "<b>Handing out the buzzers (" + (c.i + 1) + " of " + c.total + "):</b> ask <b>" + esc(c.name) + "</b> to press any free red buzzer." + (c.next ? " <span class=\"note\">Next: " + esc(c.next) + "</span>" : '') + ("<div class=\"row\"><button onclick=\"act('claimBack')\" " + (c.i ? '' : 'disabled') + " title=\"Undo the last one, if the wrong person pressed\">Back</button>") + ("<button onclick=\"act('claimSkip')\" title=\"" + esc(c.name) + " isn't here: leave them out\">Skip " + esc(c.name) + "</button>") + '<button onclick="act(\'claimStop\')" title="Stop handing out (the players so far stay)">Stop</button></div>');
}
function renderPresets() {
  var list = S.presets || [],
    have = S.handsets || 0;
  html($('presetList'), list.length ? list.map(function (p) {
    var sets = Math.ceil(p.players / 4),
      short = p.players > have;
    return "<div class=\"pr\"><div><b>" + esc(p.name) + "</b><span class=\"note" + (short ? ' need' : '') + "\">" + p.players + " player" + (p.players === 1 ? '' : 's') + ", " + ("needs " + sets + " buzzer set" + (sets === 1 ? '' : 's') + (short ? " (" + (have ? have / 4 + " plugged in" : 'none plugged in') + ")" : '') + "</span></div>") + ("<button data-preset=\"" + esc(p.name) + "\">Load</button></div>");
  }).join('') : '<div class="note">No presets yet. Set up the players, then save them below, or add a .txt file to the players folder.</div>');
}
// Pop-ups open under their button on a PC or tablet, and come up from the bottom on a phone
function placeMenu(menu, btn, width, alignRight) {
  if (mode() === 'phone') {
    menu.style.top = '';
    menu.style.left = '';
    return;
  }
  var r = btn.getBoundingClientRect();
  menu.style.top = r.bottom + 6 + 'px';
  menu.style.left = Math.max(8, Math.min(innerWidth - width - 10, alignRight ? r.right - width : r.left)) + 'px';
}
function togglePresetMenu(force) {
  var menu = $('presetMenu'),
    open = force !== undefined ? force : !menu.classList.contains('open');
  if (open && S) {
    $('presetMsg').style.display = 'none';
    renderPresets();
    placeMenu(menu, $('presetBtn'), 420);
  }
  menu.classList.toggle('open', !!open);
}
function savePreset() {
  var name = $('presetName').value.trim();
  if (!name) {
    $('presetName').focus();
    return;
  }
  act('savePlayers', {
    name: name
  });
}
var outside = function outside(e, sel) {
  return !(e.target && e.target.closest && e.target.closest(sel));
};

// Started by start.js, once every part of the panel has loaded
function startPresets() {
  document.addEventListener('click', function (e) {
    if (outside(e, '#presetMenu, #presetBtn')) togglePresetMenu(false);
  });
  $('presetList').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-preset]');
    if (b) act('loadPlayers', {
      name: b.getAttribute('data-preset')
    });
  });
}
