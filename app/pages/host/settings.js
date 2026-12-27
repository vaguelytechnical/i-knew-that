// Host panel: the Settings area. Sections on the left (along the top on a phone), one showing at a time.
// Every On/Off switch is a [data-opt] with the name of its setting.
var unmuteTo = 7;
function toggleMute() {
  if (S.volume > 0) {
    unmuteTo = S.volume;
    act('volume', {
      value: 0
    });
  } else act('volume', {
    value: unmuteTo
  });
}
var SOUND_TEXT = {
  playing: ['#c8e6c9', 'Sound is playing.'],
  loading: ['#fff8c4', 'Loading sounds on the audience display...'],
  blocked: ['#ffcdd2', 'The audience display\'s browser is blocking sound. Click anywhere on the audience display once, or press "Start music". If it stays blocked, use "Open sound-enabled audience display window" below.'],
  error: ['#ffe0b2', 'Some sounds could not be played.'],
  none: ['#eeeeee', 'No sound files found. Put music and buzzer sounds in the sounds folder on the PC, then press "Start music".'],
  noscreen: ['#ffcdd2', 'The audience display isn\'t open. Use "Open sound-enabled audience display window" below.'],
  noscreenUnit: ['#ffcdd2', 'The audience display isn\'t open. Press "Restart audience display" below.']
};
// "Sound blocked" at the top of the panel, in every area
function soundWarning() {
  var m = S.music,
    bad = m.files && ['blocked', 'noscreen'].includes(m.status);
  $('soundWarn').style.display = bad ? 'inline-block' : 'none';
  $('soundWarn').textContent = m.status === 'noscreen' ? 'Audience display not open' : 'Sound blocked';
}
function renderSettings() {
  if (secPick === 'unit' && !S.appliance) secPick = 'quiz';
  document.querySelectorAll('#setNav button').forEach(function (b) {
    b.className = b.getAttribute('data-sec') === secPick ? 'on' : '';
  });
  show('secUnit', !!S.appliance);
  document.querySelectorAll('#setBody .sec').forEach(function (el) {
    return show(el, el.id === 'sec-' + secPick);
  });
  document.querySelectorAll('[data-opt]').forEach(function (el) {
    var k = el.getAttribute('data-opt'),
      v = S.settings[k],
      on = v === undefined ? !['virtualPads', 'guard'].includes(k) : !!v;
    el.querySelectorAll('button').forEach(function (b) {
      b.className = !!b.getAttribute('data-on') === on ? on ? 'on' : 'sel' : '';
    });
  });
  html($('guardSecs'), [3, 4, 5, 6, 7, 8, 9, 10].map(function (n) {
    return "<option value=\"" + n + "\">" + n + " seconds</option>";
  }).join(''));
  if (document.activeElement !== $('guardSecs')) $('guardSecs').value = S.settings.guardSeconds || 5;
  show('guardRow', !!S.settings.guard);
  var c = S.curtain || {
    open: true
  };
  $('closeCurtains').disabled = !c.open;
  $('curtainNote').textContent = c.open ? 'Fades the audience display to black, then the curtains close, with dim spotlights drifting over them, until you press "Start the show".' : 'The curtains are closed. Press "Start the show" to raise them: spotlights, then curtain up with the lobby music.';
  var m = S.music,
    sound = SOUND_TEXT[m.status === 'noscreen' && S.appliance ? 'noscreenUnit' : m.status] || SOUND_TEXT.loading;
  $('soundState').style.background = sound[0];
  $('soundState').textContent = sound[1] + (m.note ? " (" + m.note + ")" : '');
  $('startMusic').textContent = m.status === 'playing' ? 'Restart music' : 'Start music';
  $('vol').textContent = S.volume === 0 ? 'Muted.' : "Volume " + S.volume + "/10.";
  $('muteBtn').textContent = S.volume === 0 ? 'Unmute' : 'Mute';
  $('padUrl').textContent = (S.padUrl || '').replace(/^http:\/\//, '');
  $('padCount').textContent = S.pads ? " (" + S.pads + " phone" + (S.pads === 1 ? '' : 's') + " connected)." : '.';
  var themes = S.themes || ['default'],
    tKey = themes.join('|');
  if ($('themeSel').getAttribute('data-key') !== tKey) {
    $('themeSel').innerHTML = themes.map(function (t) {
      return "<option value=\"" + esc(t) + "\">" + esc(t === 'default' ? 'Default (red theatre)' : t === 'purple' ? 'Purple studio' : t.charAt(0).toUpperCase() + t.slice(1).replace(/[-_]+/g, ' ')) + "</option>";
    }).join('');
    $('themeSel').setAttribute('data-key', tKey);
  }
  if (document.activeElement !== $('themeSel')) $('themeSel').value = themes.includes(S.settings.theme) ? S.settings.theme : 'default';
  // this phone or tablet: keep its screen on
  var awake = awakeWanted(),
    can = lockable() || videoable();
  show('awakeBox', touchy || awake);
  $('awakeOn').classList.toggle('sel', awake);
  $('awakeOff').classList.toggle('sel', !awake);
  $('awakeNote').textContent = can ? 'Stops this screen dimming and locking during a quiz. If it still does, turn up the screen timeout in its settings.' : 'This browser can\'t keep the screen on by itself. Turn up the screen timeout in the phone or tablet\'s settings instead (Display > Screen timeout).';
  renderUnit();
  renderHostBox();
}

// Started by start.js, once every part of the panel has loaded
function startSettings() {
  $('settings').addEventListener('click', function (e) {
    var b = e.target.closest('[data-on]'),
      box = b && b.closest('[data-opt]');
    if (box) {
      var arg = {};
      arg[box.getAttribute('data-opt')] = !!b.getAttribute('data-on');
      act('option', arg);
    }
  });
}
