// Host panel: the results history.
// ---------- results history ----------
var RESULTS = null;
var resOpen = {};
var resArmed = null,
  resArmTimer = 0;
var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function when(iso) {
  var d = new Date(iso),
    two = function two(n) {
      return (n < 10 ? '0' : '') + n;
    };
  return DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '') + ", " + two(d.getHours()) + ":" + two(d.getMinutes());
}
var andList = function andList(list) {
  return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
};
var pts = function pts(n) {
  return n + " pt" + (n === 1 ? '' : 's');
};
function winnerLine(r) {
  if (!r.winners.length) return 'No winner: nobody scored';
  if (r.teams) {
    var t = r.teams.filter(function (x) {
      return x.place === 1 && x.score > 0;
    });
    return (t.length > 1 ? 'Level winners' : 'Winners') + ": <b>" + esc(andList(t.map(function (x) {
      return x.name;
    }))) + "</b> (" + esc(andList(t.reduce(function (a, x) {
      return a.concat(x.members);
    }, []))) + "), " + pts(r.winnerScore);
  }
  return (r.winners.length > 1 ? 'Level winners' : 'Winner') + ": <b>" + esc(andList(r.winners)) + "</b>, " + pts(r.winnerScore);
}
function drawResults() {
  if (view !== 'results' || !S) return;
  var hall = S.hall;
  // everyone's total for the night, best first
  var night = S.settings.nightTotal !== false,
    list = S.players.slice().sort(function (a, b) {
      return b.night.points - a.night.points || a.slot - b.slot;
    }),
    played = list.some(function (p) {
      return p.night.quizzes;
    });
  html($('resNight'), '<h2>Tonight so far</h2>' + (!night ? '<div class="note" style="margin:0">The night total is switched off (Settings, Quiz and scores).</div>' : !played ? '<div class="note" style="margin:0">Points from every quiz tonight add up here, once the first one has finished.</div>' : "<table class=\"stand\">" + list.map(function (p, i) {
    return "<tr class=\"" + (i === 0 && p.night.points > 0 ? 'win' : '') + "\"><td class=\"pl\">" + (i + 1) + ".</td><td class=\"nm\">" + esc(p.name) + "</td><td class=\"gain\" style=\"color:#555;font-weight:normal\">" + (p.night.wins ? p.night.wins + " win" + (p.night.wins === 1 ? '' : 's') : '') + "</td><td class=\"pts\"><b>" + pts(p.night.points) + "</b></td></tr>";
  }).join('') + "</table><button style=\"margin-top:8px;width:100%\" onclick=\"act('resetNight')\">Start the night total again</button>"));
  html($('resHall'), '<h2>Hall of fame</h2>' + (hall && hall.top.length ? "<div class=\"wins\">Most wins: " + hall.top.map(function (t) {
    return "<b>" + esc(t.name) + "</b> (" + t.wins + ")";
  }).join(', ') + "</div>" : '<div class="note" style="margin:0 0 8px">Nobody has won yet. Winners show up here after each quiz.</div>') + '<div class="note">A win counts for each person by name ("Player 3" doesn\'t count). In teams, everyone in the winning team gets one.</div>');
  if (RESULTS === null) return html($('resList'), '<div class="note">Getting the results...</div>');
  html($('resList'), RESULTS.length ? RESULTS.map(function (r) {
    var n = r.players.length,
      rows = r.teams || r.players;
    var what = [n + " player" + (n === 1 ? '' : 's'), r.modeName, r.of ? r.ended ? "ended after " + r.questions + " of " + r.of + " questions" : r.of + " questions" : r.questions + " questions"].concat(r.carried ? ['scores carried on from before'] : []).join(', ');
    var table = "<table class=\"stand\">" + rows.map(function (x) {
      return "<tr class=\"" + (x.place === 1 && x.score > 0 ? 'win' : '') + "\"><td class=\"pl\">" + x.place + ".</td><td class=\"nm\">" + esc(x.name) + (x.members ? " <span class=\"mem\">" + esc(x.members.join(', ')) + "</span>" : x.team ? " <span class=\"mem\">" + esc(x.team) + "</span>" : '') + "</td>" + ("<td class=\"pts\"><b>" + pts(x.score) + "</b></td><td class=\"gain\">" + (r.carried ? "" + (x.gained >= 0 ? '+' : '') + x.gained + " this quiz" : '') + "</td></tr>");
    }).join('') + "</table>";
    return "<div class=\"res" + (resOpen[r.id] ? ' open' : '') + "\"><button class=\"rh\" data-open=\"" + r.id + "\"><span class=\"rq\">" + esc(r.quiz) + "</span><span class=\"rw\">" + winnerLine(r) + "</span><span class=\"rn\">" + esc(when(r.at)) + ". " + esc(what) + ".</span></button>" + ("<div class=\"rb\">" + table + "<button class=\"rdel red\" data-del=\"" + r.id + "\">" + (resArmed === r.id ? 'Tap again to delete' : 'Delete this result') + "</button></div></div>");
  }).join('') : '<div class="note" style="margin:0">No results yet. Each quiz is saved here when it ends.</div>');
  $('resCsv').href = '/api/results.csv' + (hostKey() ? '?key=' + encodeURIComponent(hostKey()) : '');
  show('resTools', RESULTS.length > 0);
  $('resClear').textContent = resArmed === '*' ? 'Tap again to clear every result' : 'Clear all results';
}
// Deleting needs a second tap (it can't be undone)
function armRes(id) {
  clearTimeout(resArmTimer);
  if (resArmed === id) {
    resArmed = null;
    act('results', id === '*' ? {
      do: 'clear'
    } : {
      do: 'delete',
      id: id
    });
    return;
  }
  resArmed = id;
  resArmTimer = setTimeout(function () {
    resArmed = null;
    drawResults();
  }, 4000);
  drawResults();
}
function clearResults() {
  armRes('*');
}

// Started by start.js, once every part of the panel has loaded
function startResults() {
  $('resList').addEventListener('click', function (e) {
    var o = e.target.closest('[data-open]'),
      d = e.target.closest('[data-del]');
    if (d) return armRes(d.getAttribute('data-del'));
    if (o) {
      var id = o.getAttribute('data-open');
      resOpen[id] = !resOpen[id];
      drawResults();
    }
  });
}
