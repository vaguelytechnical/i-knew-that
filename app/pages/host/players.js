// Host panel: who's pressing, teams and the players list.
// ---------- who's pressing (set up + start screen) ----------
var buzzing = {};
function buzz(slot) {
  clearTimeout(buzzing[slot]);
  buzzing[slot] = setTimeout(function () {
    delete buzzing[slot];
    markBuzz();
  }, 2000);
  markBuzz();
}
function markBuzz() {
  document.querySelectorAll('.plist.full .p[data-slot], .plist.intro .p[data-slot]').forEach(function (row) {
    var slot = row.getAttribute('data-slot'),
      on = buzzing[slot] !== undefined,
      p = S && S.players.find(function (x) {
        return String(x.slot) === slot;
      });
    row.classList.toggle('buzz', on);
    row.querySelector('.sc').textContent = on ? 'Pressing!' : p ? pts(p.score) : '';
  });
}

// ---------- teams ----------
var teamOf = function teamOf(p) {
  return S.teams && p.team != null && p.team >= 0 ? S.teams[p.team] : null;
};
// Team totals as coloured boxes (the leader is highlighted)
function teamChips(el) {
  if (!S.teams) return html(el, '');
  var top = maxOf(S.teams.map(function (t) {
    return t.score;
  }), 0);
  html(el, S.teams.map(function (t) {
    return "<span class=\"tchip t-" + t.colour + " " + (t.score === top && top > 0 ? 'lead' : '') + "\">" + esc(t.name) + "<b>" + t.score + " pts</b> <span class=\"note\">(" + t.slots.length + " " + (t.slots.length === 1 ? 'player' : 'players') + ")</span></span>";
  }).join(''));
}
function teamWarning() {
  if (!S.teams) return '';
  var empty = S.teams.filter(function (t) {
      return !t.slots.length;
    }),
    sizes = S.teams.map(function (t) {
      return t.slots.length;
    });
  if (empty.length && S.players.length) return empty.map(function (t) {
    return t.name;
  }).join(' and ') + " " + (empty.length > 1 ? 'have' : 'has') + " nobody in it yet.";
  if (maxOf(sizes, 0) !== minOf(sizes, Infinity)) return "Teams are uneven (" + sizes.join(' v ') + "). In Buzz If You Know and Fastest Finger, a bigger team can score more.";
  return '';
}

// ---------- players list: one line each (rows are kept, so typing a name isn't interrupted) ----------
function soundOptions(selected) {
  return '<option value="">Beep (built-in)</option>' + (S.buzzerSounds || []).map(function (b) {
    return "<option value=\"" + esc(b.id) + "\" " + (b.id === selected ? 'selected' : '') + ">" + esc(b.name) + "</option>";
  }).join('');
}
// status(p) gives { text, cls } in a game. rank: order by score and show places (final scores).
function renderPlayers(box, status, rank) {
  box.classList.toggle('teams', !!S.teams);
  box.classList.toggle('many', S.players.length > 12);
  if (!S.players.length) {
    html(box, '<div class="empty">Nobody has joined yet.</div>');
    return;
  }
  if (box.querySelector('.empty')) {
    box.innerHTML = '';
    box._h = null;
  }
  var rows = {};
  box.querySelectorAll('.p[data-id]').forEach(function (r) {
    rows[r.getAttribute('data-id')] = r;
  });
  Object.keys(rows).forEach(function (id) {
    if (!S.players.some(function (p) {
      return p.id === id;
    })) rows[id].remove();
  });
  var soundKey = (S.buzzerSounds || []).map(function (b) {
      return b.id;
    }).join('|'),
    teamKey = S.teams ? S.teams.map(function (t) {
      return t.name;
    }).join('|') : '';
  var list = S.players.slice();
  if (rank) list.sort(function (a, b) {
    return b.score - a.score || a.slot - b.slot;
  }); // (team colours show as the stripe)
  else if (S.teams) list.sort(function (a, b) {
    return a.team - b.team || a.slot - b.slot;
  });
  list.forEach(function (p, i) {
    var row = rows[p.id];
    if (!row) {
      row = document.createElement('div');
      row.className = 'p';
      row.setAttribute('data-id', p.id);
      row.setAttribute('data-slot', p.slot);
      row.innerHTML = "<span class=\"slot\">" + p.slot + "</span><span class=\"chip none\"></span>\n        <span class=\"nmw\"><input class=\"nm\" maxlength=\"16\" aria-label=\"Name of player " + p.slot + "\">" + (p.virtual ? '<span class="kind">Phone</span>' : '') + "</span>\n        <select class=\"tm\" aria-label=\"Team for player " + p.slot + "\"></select>\n        <select class=\"snd\" aria-label=\"Buzzer sound for player " + p.slot + "\" title=\"Buzzer sound (plays when you pick it)\"></select>\n        <span class=\"st\"></span><span class=\"sc\"></span>\n        <span class=\"adj\"><button data-d=\"-100\" title=\"Take away 100 points\">-100</button><input class=\"scin\" type=\"text\" inputmode=\"numeric\" maxlength=\"6\" aria-label=\"Score of player " + p.slot + "\" title=\"Type a score\"><button data-d=\"100\" title=\"Add 100 points\">+100</button></span>\n        <button class=\"rm red\" title=\"Remove this player\" aria-label=\"Remove player " + p.slot + "\">X</button>";
      var _inp = row.querySelector('.nm'),
        _sel = row.querySelector('.snd'),
        _tm = row.querySelector('.tm');
      _inp.addEventListener('change', function () {
        return act('rename', {
          id: p.id,
          name: _inp.value.trim() || "Player " + p.slot
        });
      });
      _inp.addEventListener('keydown', function (e) {
        if (keyOf(e) === 'Enter') _inp.blur();
      });
      _inp.addEventListener('focus', function () {
        if (/^Player \d+$/.test(_inp.value)) _inp.select();
      });
      _sel.addEventListener('change', function () {
        return act('sound', {
          id: p.id,
          sound: _sel.value || null
        });
      });
      _tm.addEventListener('change', function () {
        return act('team', {
          id: p.id,
          team: +_tm.value
        });
      });
      var sc = row.querySelector('.scin');
      sc.addEventListener('focus', function () {
        return sc.select();
      });
      sc.addEventListener('keydown', function (e) {
        if (keyOf(e) === 'Enter') sc.blur();
      });
      sc.addEventListener('change', function () {
        var n = parseInt(sc.value.replace(/[^\d-]/g, ''), 10);
        if (!isNaN(n)) act('setScore', {
          id: p.id,
          score: n
        });
      });
      row.querySelector('.rm').onclick = function () {
        return act('kick', {
          id: p.id
        });
      };
      row.querySelectorAll('[data-d]').forEach(function (b) {
        b.onclick = function () {
          return act('adjust', {
            id: p.id,
            delta: +b.getAttribute('data-d')
          });
        };
      });
    }
    if (box.children[i] !== row) box.insertBefore(row, box.children[i] || null);
    var inp = row.querySelector('.nm'),
      sel = row.querySelector('.snd'),
      tm = row.querySelector('.tm');
    if (document.activeElement !== inp) inp.value = p.name;
    var sci = row.querySelector('.scin');
    if (document.activeElement !== sci) sci.value = p.score;
    inp.classList.toggle('unnamed', /^Player \d+$/.test(p.name));
    if (document.activeElement !== sel && (sel.getAttribute('data-key') !== soundKey || sel.value !== (p.sound || ''))) {
      sel.innerHTML = soundOptions(p.sound);
      sel.setAttribute('data-key', soundKey);
    }
    if (S.teams && document.activeElement !== tm) {
      if (tm.getAttribute('data-key') !== teamKey) {
        tm.innerHTML = S.teams.map(function (t) {
          return "<option value=\"" + t.i + "\">" + esc(t.name) + "</option>";
        }).join('');
        tm.setAttribute('data-key', teamKey);
      }
      tm.value = p.team;
    }
    var team = teamOf(p);
    row.querySelector('.slot').textContent = rank ? list.findIndex(function (x) {
      return x.score === p.score;
    }) + 1 + "." : p.slot;
    row.querySelector('.sc').textContent = status ? "" + p.score : pts(p.score); // in a game: just the number
    if (row.getAttribute('data-slot') !== String(p.slot)) row.setAttribute('data-slot', p.slot);
    var cls = 'p' + (team ? " t-" + team.colour : '');
    if (status) {
      var st = status(p),
        stEl = row.querySelector('.st');
      stEl.textContent = st.text;
      stEl.title = st.text;
      cls += ' ' + (st.cls || '');
      row.querySelector('.chip').className = 'chip ' + (p.choice !== null && p.choice !== undefined && !['scores', 'tiebreak'].includes(S.phase) ? COLOURS[p.choice] : 'none');
    }
    if (rank && !status && p.score === list[0].score && p.score > 0) cls += ' good';
    row.className = cls;
  });
  markBuzz();
}

// ---------- the Players area: everyone's name, sound, team and score, at any time ----------
function renderPlayersView() {
  var st = S.settings,
    n = S.players.length,
    away = S.away || [],
    open = S.curtain && S.curtain.open;
  html($('plHead'), "Playing now (" + n + " of " + (S.maxPlayers || 20) + ") <span class=\"note\" style=\"font-weight:normal\">" + handsetText() + "</span>");
  teamChips($('plTeams'));
  renderPlayers($('fullPlayers'));
  // add and remove
  var lobby = S.phase === 'lobby',
    free = between();
  $('presetBtn').disabled = !lobby;
  $('testBtn').disabled = !free || !open;
  $('removeAllBtn').disabled = !n && !away.length;
  $('resetScoresBtn').disabled = !open;
  html($('plNote'), lobby ? 'Presets hand out the buzzers by name. Anyone else joins by pressing red.' : free ? 'Presets are for the lobby (press <b>Back to the lobby</b> below).' : 'New players can press red to join while a question is being read out, or on the answer.');
  // players whose set of buzzers is unplugged
  show('awayBox', away.length > 0);
  html($('awayList'), away.map(function (p) {
    return "<div class=\"aw\"><b>" + esc(p.name) + "</b><span>" + pts(p.score) + "</span><button class=\"small\" data-away=\"" + esc(p.id) + "\">Remove</button></div>";
  }).join('') + '<div class="note">Kept safe with their scores. Plug the buzzers back in (the same USB socket is best) and they carry on.</div>');
  // teams
  var canTeam = free || S.phase === 'intro';
  $('asSolo').classList.toggle('sel', !st.teams.on);
  $('asTeams').classList.toggle('sel', !!st.teams.on);
  $('asSolo').disabled = $('asTeams').disabled = !canTeam;
  show('teamSetup', !!st.teams.on && canTeam);
  $('teamCount').querySelectorAll('button').forEach(function (b) {
    var k = +b.getAttribute('data-n');
    b.classList.toggle('sel', k === st.teams.count);
    b.onclick = function () {
      return act('teams', {
        count: k
      });
    };
  });
  var tn = $('teamNames');
  if (tn.children.length !== st.teams.count) {
    tn.innerHTML = st.teams.names.slice(0, st.teams.count).map(function (nm, k) {
      return "<input class=\"t-" + ['pink', 'teal', 'purple', 'lime'][k] + "\" maxlength=\"20\" aria-label=\"Team " + (k + 1) + " name\" data-k=\"" + k + "\">";
    }).join('');
    tn.querySelectorAll('input').forEach(function (inp) {
      inp.addEventListener('change', function () {
        return act('teams', {
          name: [+inp.getAttribute('data-k'), inp.value]
        });
      });
      inp.addEventListener('keydown', function (e) {
        if (keyOf(e) === 'Enter') inp.blur();
      });
    });
  }
  tn.querySelectorAll('input').forEach(function (inp) {
    if (document.activeElement !== inp) inp.value = st.teams.names[+inp.getAttribute('data-k')];
  });
  var warn = teamWarning();
  html($('teamNote'), warn ? "<b class=\"bad\">" + esc(warn) + "</b>" : !canTeam ? 'Teams can be changed between quizzes, or on the start screen. You can still move someone to another team.' : '');
}
function handsetText() {
  var st = S.settings;
  return (!S.handsets && !st.virtualPads ? "<b class=\"bad\">" + (!S.hidAvailable ? 'Buzzer driver missing: turn phones on' : 'No buzzers found: plug in the buzzer dongle') + "</b>" : !S.hidAvailable ? 'Buzzer driver missing' : S.handsets + " handset" + (S.handsets === 1 ? '' : 's') + " found") + (st.virtualPads ? ', phones on' : '');
}

// Started by start.js, once every part of the panel has loaded
function startPlayers() {
  $('awayList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-away]');
    if (b) act('kick', {
      id: b.getAttribute('data-away')
    });
  });
}
