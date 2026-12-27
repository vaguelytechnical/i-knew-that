// Host panel: the mini games area.
// ---------- mini games: their own area of the panel ----------
var MINI_INFO = {
  tensec: {
    short: 'Eyes closed, everyone counts 10 seconds in their head and presses. Closest to 10.00 wins.',
    how: ['The audience display shows "Get ready", then beeps <b>3, 2, 1</b> and a long beep for <b>GO</b>.', 'At GO everyone closes their eyes and counts <b>10 seconds</b> in their head. The music stops and the screen shows no clock, so it\'s silent.', 'Players press any button on their buzzer when they think 10 seconds are up. When the last player presses, the music comes back and the podium shows everyone\'s places and times.', 'Closest to 10.00 seconds wins, over or under. Anyone who hasn\'t pressed 30 seconds after GO is marked "No press".']
  },
  reaction: {
    short: 'Wait for GO, then press red as fast as you can. Too soon and you\'re out of the round.',
    how: ['The audience display says "Get ready", then "Wait for it..." for a random few seconds.', 'On <b>GO</b> the screen flashes, there\'s a beep and every handset lights up. Players press <b>red</b> as fast as they can.', 'Press before GO and it\'s a <b>false start</b>: out of that round. The fastest time wins (to a thousandth of a second).', 'The round ends when everyone has pressed, or 3 seconds after GO. Phones are a touch slower than buzzers, because of the Wi-Fi.']
  },
  mash: {
    short: '10 seconds to press red as many times as you can, with a live bar race on screen.',
    how: ['The audience display counts in: <b>3, 2, 1, GO</b>.', 'Then everyone presses <b>red</b> as many times as they can for <b>10 seconds</b>, with Hot Pursuit (the bomb music) playing.', 'Each player\'s bar races across the screen as they press. A whistle ends it, and the most presses wins.', 'Only the red buzzer counts. On a phone, tap the red button.']
  },
  memory: {
    short: 'Watch a sequence of colours, then repeat it on your buttons. One more colour each round.',
    how: ['The audience display lights up a sequence of colours, each with its own note. It starts with <b>3 colours</b>.', 'Then it\'s everyone\'s turn at once: press the same colours on your buzzer, <b>in order</b>. The handset light is on while it\'s your turn.', 'A wrong colour, or running out of time, and you\'re <b>out</b>. Everyone who gets it right goes through, and the next round has one more colour.', 'The last player in wins. Playing on your own? Keep going until you get one wrong. You see the sequence here too, so you can check.']
  }
};
var ordinal = function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0] || 'th');
};
var COL_HEX = ['#1e6fd9', '#f57c00', '#2e9e3e', '#f4c400'];
function renderMiniHost() {
  var m = S.phase === 'minigame' ? S.mini : null,
    games = S.miniGames || {},
    canSwitch = m ? m.stage === 'ready' || m.stage === 'results' : between();
  show('mgPlay', !!m);
  $('mgPickHead').textContent = m ? 'Play a different mini game' : 'Mini games';
  show('mgPickNote', !m);
  show('mgPick', !m || canSwitch);
  html($('mgPickNote'), between() ? 'Just for fun between quizzes: no quiz points. Players join by pressing red, like in a quiz.' : '<b>A quiz is being played.</b> Mini games are for between quizzes: finish or end this one first.');
  html($('mgList'), Object.keys(games).map(function (id) {
    return "<button class=\"choice" + (m && m.game === id ? ' sel' : '') + "\" data-game=\"" + id + "\" " + (m && m.game === id || !canSwitch ? 'disabled' : '') + ">" + esc(games[id]) + "<small>" + esc((MINI_INFO[id] || {}).short || '') + "</small></button>";
  }).join(''));
  var info = MINI_INFO[m ? m.game : ''];
  html($('mgHow'), info ? info.how.map(function (t) {
    return "<p>" + t + "</p>";
  }).join('') + '<p class="note">No quiz points: the quiz scores stay as they are. <b>Back to quiz</b> (bottom bar) goes back to the quiz set-up.</p>' : '<p>Pick a game. The audience display shows its rules, big, and players who haven\'t joined yet can press red to join.</p><p>When everyone is ready, press the big button to start. Play as many rounds as you like, then go back to the quiz.</p><p class="note">No quiz points: the quiz scores stay as they are.</p>');
  if (!m) return;
  $('mgTitle').textContent = m.name + (m.round ? m.game === 'memory' ? ": game " + m.round : ": round " + m.round : '');
  // the Colour Memory sequence, for the host to check (the screen shows it too)
  html($('mgSeq'), m.game === 'memory' && m.memory && m.stage !== 'ready' ? m.memory.seq.map(function (c) {
    return "<i style=\"background:" + COL_HEX[c] + "\" title=\"" + COLOURS[c] + "\"></i>";
  }).join('') : '');
  var nameRow = function nameRow(p, status, cls) {
    return "<tr class=\"" + (cls || '') + "\"><td class=\"n\">" + esc(p.name) + "</td><td class=\"" + (status[1] || '') + "\">" + status[0] + "</td></tr>";
  };
  var rows;
  if (m.stage === 'results') {
    rows = m.results.map(function (r) {
      return "<tr class=\"" + (r.place === 1 ? 'win' : '') + "\"><td>" + (r.place ? ordinal(r.place) : '-') + "</td><td class=\"n\">" + esc(r.name) + "</td><td class=\"t\">" + esc(r.main) + "</td><td class=\"o\">" + esc(r.note || '') + "</td></tr>";
    }).join('');
  } else if (m.game === 'reaction') {
    rows = S.players.map(function (p) {
      var t = m.times && m.times[p.slot],
        early = (m.early || []).includes(p.slot);
      return nameRow(p, early ? ['Too soon!', 'early'] : t !== undefined ? [(t / 1000).toFixed(3) + 's', 'ok'] : [m.stage === 'ready' ? 'Ready' : m.stage === 'go' ? 'Press red!' : 'Waiting for GO', 'wait']);
    }).join('');
  } else if (m.game === 'mash') {
    rows = S.players.slice().sort(function (a, b) {
      return ((m.counts || {})[b.slot] || 0) - ((m.counts || {})[a.slot] || 0);
    }).map(function (p) {
      return nameRow(p, [m.stage === 'ready' ? 'Ready' : ((m.counts || {})[p.slot] || 0) + " presses", 'ok']);
    }).join('');
  } else if (m.game === 'memory' && m.memory && m.stage !== 'ready') {
    var mm = m.memory;
    rows = S.players.map(function (p) {
      var out = mm.out.includes(p.slot),
        ok = mm.done.includes(p.slot);
      return nameRow(p, out ? ['Out', 'wait'] : ok ? ["Got it \u2713", 'ok'] : m.stage === 'input' ? [(mm.prog[p.slot] || 0) + " of " + mm.len, 'wait'] : ['In', 'ok'], out ? 'out' : '');
    }).join('');
  } else {
    rows = S.players.map(function (p) {
      var done = m.pressed.includes(p.slot);
      return nameRow(p, [m.stage === 'ready' ? 'Ready' : done ? 'Pressed' : m.stage === 'countdown' ? 'Get ready' : 'Counting...', done ? 'ok' : 'wait']);
    }).join('');
  }
  html($('mgTable'), rows || '<tr><td>Nobody has joined yet. Each player presses their red buzzer.</td></tr>');
}

// The host's own clock for the mini game (10 Second Challenge: counts up from GO, which the audience display never shows)
function renderMiniClock() {
  if (!S || S.phase !== 'minigame') return;
  var m = S.mini,
    box = $('mgClock'),
    now = Date.now();
  var n = '',
    sub = '',
    near = false;
  if (m.stage === 'results') {
    var w = m.results.filter(function (r) {
      return r.place === 1;
    });
    n = w.length ? w[0].main : '-';
    sub = w.length ? w.map(function (r) {
      return r.name;
    }).join(' and ') + " win" + (w.length > 1 ? '' : 's') + "." : 'Nobody won that one.';
  } else if (m.stage === 'ready') {
    n = 'Ready';
    sub = S.players.length ? S.players.length + " playing. Latecomers can press red to join now." : 'Each player presses their red buzzer to join.';
  } else if (m.game === 'reaction') {
    n = m.stage === 'go' ? 'GO!' : 'Wait...';
    sub = m.stage === 'go' ? m.pressed.length + " of " + S.players.length + " pressed." : 'GO comes after a random wait. Pressing now is a false start.';
  } else if (m.game === 'mash') {
    if (m.stage === 'countdown') {
      n = "GO in " + Math.max(1, Math.ceil((miniGoAt - now) / 1000));
      sub = 'Then 10 seconds of mashing.';
    } else {
      var counts = m.counts || {};
      n = Math.max(0, (mashEnd - now) / 1000).toFixed(1) + 's';
      sub = Object.keys(counts).reduce(function (t, k) {
        return t + counts[k];
      }, 0) + " presses so far.";
    }
  } else if (m.game === 'memory' && m.memory) {
    var mm = m.memory;
    n = mm.len + " colours";
    sub = m.stage === 'show' ? 'The audience display is showing the colours...' : m.stage === 'input' ? "Their turn: " + Math.max(0, Math.ceil((memEnd - now) / 1000)) + " seconds left. " + mm.left + " still in." : mm.left + " still in. Next round coming up...";
  } else {
    var e = now - miniGoAt;
    if (e < 0) {
      n = "GO in " + Math.ceil(-e / 1000);
      sub = 'The clock starts at GO.';
    } else {
      n = (e / 1000).toFixed(1) + 's';
      near = Math.abs(e - m.target) < 1000;
      sub = "Only you can see this. " + m.pressed.length + " of " + S.players.length + " pressed.";
    }
  }
  if ($('mgNum').textContent !== n) $('mgNum').textContent = n;
  if ($('mgSub').textContent !== sub) $('mgSub').textContent = sub;
  box.classList.toggle('near', near);
}

// Started by start.js, once every part of the panel has loaded
function startMiniGames() {
  $('mgList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-game]');
    if (b && !b.disabled) act('mini', {
      game: b.getAttribute('data-game')
    });
  });
  setInterval(renderMiniClock, 100);
}
