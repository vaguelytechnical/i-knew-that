// Host panel: setting up a quiz (the quiz list, categories and the quiz settings).
// ---------- custom quiz list with search ----------
// Every word typed must appear in the quiz name (or its file name); matches are highlighted
function quizSearch(input) {
  var words = String(input.value || '').toLowerCase().split(/\s+/).filter(Boolean);
  var test = function test(q) {
    return words.every(function (w) {
      return (q.title + " " + q.file).toLowerCase().includes(w);
    });
  };
  var mark = function mark(text) {
    // highlight on the plain text, then escape letter by letter
    var t = String(text),
      low = t.toLowerCase(),
      on = [];
    words.forEach(function (w) {
      for (var i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + 1)) for (var k = i; k < i + w.length; k++) on[k] = true;
    });
    var out = '',
      open = false;
    for (var k = 0; k < t.length; k++) {
      var hit = !!on[k];
      if (hit !== open) {
        out += hit ? '<mark>' : '</mark>';
        open = hit;
      }
      out += esc(t.charAt(k));
    }
    return out + (open ? '</mark>' : '');
  };
  return {
    words: words,
    test: test,
    mark: mark
  };
}
// ---------- categories: the first folder inside the quizzes folder ----------
var CUSTOM = [],
  customKey = '',
  drawnList = null;
var catName = function catName(c) {
  return c || 'Other quizzes';
};
var catVal = function catVal(q) {
  return q.category || '~';
}; // '~' = quizzes that aren't in a category folder
function catCounts(list) {
  // { counts, order } with categories in list order
  var counts = Object.create(null),
    order = [];
  list.forEach(function (q) {
    var c = catVal(q);
    if (!counts[c]) {
      counts[c] = 0;
      order.push(c);
    }
    counts[c]++;
  });
  return {
    counts: counts,
    order: order
  };
}
function catOptions(sel, customs, pick) {
  // "All categories (1321)", then each category with its count
  var cc = catCounts(customs);
  var opts = "<option value=\"*\">All categories (" + customs.length + ")</option>" + cc.order.map(function (c) {
    return "<option value=\"" + esc(c) + "\">" + esc(catName(c === '~' ? '' : c)) + " (" + cc.counts[c] + ")</option>";
  }).join('');
  if (sel._h !== opts) {
    sel._h = opts;
    sel.innerHTML = opts;
  }
  if (pick !== '*' && !cc.counts[pick]) pick = '*';
  if (sel.value !== pick) sel.value = pick;
  return pick;
}
// Quizzes in list order, with a heading where each category starts (only when showing all categories)
function groupedList(list, all, item) {
  var out = '',
    cat = null;
  var per = all ? catCounts(list).counts : null;
  list.forEach(function (q) {
    if (all && catVal(q) !== cat) {
      cat = catVal(q);
      out += "<div class=\"qcat\">" + esc(catName(q.category)) + "<span>" + per[cat] + "</span></div>";
    }
    out += item(q);
  });
  return out;
}
var catPick = '*';
try {
  catPick = localStorage.getItem('buzzQuizCat') || '*';
} catch (e) {}
// On a wide screen the quiz list grows into the empty space at the bottom of the Questions pane
function fitCustoms(reset) {
  var list = $('customs'),
    pane = list.closest('.pane'),
    panel = $('customPanel');
  if (reset || !pane || !list.offsetParent || innerWidth < 1180) list.style.maxHeight = '';
  if (!pane || !list.offsetParent || innerWidth < 1180) return;
  var free = pane.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom - 14;
  if (Math.abs(free) >= 3) list.style.maxHeight = Math.max(140, Math.round(list.getBoundingClientRect().height + free)) + 'px';
}
function pickCat(c) {
  catPick = c;
  try {
    localStorage.setItem('buzzQuizCat', c);
  } catch (e) {}
  drawCustoms();
  $('customs').scrollTop = 0;
}
function drawCustoms() {
  if (!S) return;
  var st = S.settings,
    customs = S.customQuizzes || [],
    box = $('customSearch');
  var key = catPick + "|" + box.value + "|" + st.custom;
  requestAnimationFrame(function () {
    return fitCustoms();
  });
  if (customs === drawnList && key === customKey) return; // nothing changed: skip rebuilding a long list
  drawnList = customs;
  customKey = key;
  show('customSearch', customs.length > 1);
  show('customCat', customs.length > 1);
  catPick = catOptions($('customCat'), customs, catPick);
  var f = quizSearch(customs.length > 1 ? box : {
      value: ''
    }),
    list = customs.filter(function (q) {
      return (catPick === '*' || catVal(q) === catPick) && f.test(q);
    });
  html($('customs'), groupedList(list, catPick === '*', function (q) {
    return q.error ? "<div class=\"err\"><b>" + f.mark(q.title) + "</b> can't be played yet: " + esc(q.error) + "</div>" : "<button class=\"choice quiz " + (st.custom === q.file ? 'sel' : '') + "\" onclick=\"set({custom:" + esc(JSON.stringify(q.file)) + "})\">" + f.mark(q.title) + "<small>" + q.count + " questions" + (q.pictures ? ", " + q.pictures + " with pictures" : '') + (q.clips ? ", " + q.clips + " with clips" : '') + (q.credit ? ", from " + esc(q.credit) : '') + (q.total > q.count ? ". " + (q.total - q.count) + " not finished (skipped)" : '') + "</small></button>";
  }) || (customs.length ? "<div class=\"note\">No quizzes match \"" + esc(box.value.trim()) + "\"" + (catPick === '*' ? '' : " in " + esc(catName(catPick === '~' ? '' : catPick))) + ". <a href=\"#\" onclick=\"$('customSearch').value='';pickCat('*');return false\">Show all " + customs.length + "</a></div>" : '<div class="warn">No custom quizzes yet. Make one with the quiz builder.</div>'));
}

// Adds a choice to a list if it's missing (a setting from an older version, say)
function ensureOption(sel, value, text) {
  if (!arr(sel.options).some(function (o) {
    return +o.value === value;
  })) sel.add(new Option(text || String(value), String(value)));
}
function renderSetup() {
  var st = S.settings,
    online = st.source !== 'custom',
    n = S.players.length,
    final = S.phase === 'final';
  // who's in (their sounds, teams and scores are in the Players area)
  html($('pHeadTitle'), final ? 'Final scores' : "Players (" + n + ") <span class=\"note\" style=\"font-weight:normal\">" + handsetText() + "</span>");
  if (S.teams && (final || S.teams.some(function (t) {
    return t.score;
  }))) teamChips($('setupTeams'));else html($('setupTeams'), ''); // team scores once there are some
  renderPlayers($('setupPlayers'), null, final);
  var warn = teamWarning();
  // only say something here when it matters (keeps the list on one screen)
  $('buzzInfo').innerHTML = warn ? "<b class=\"bad\">" + esc(warn) + "</b>" : '';

  // questions
  $('srcOnline').classList.toggle('sel', online);
  $('srcCustom').classList.toggle('sel', !online);
  $('srcOnlineSub').textContent = S.onlineReady === false ? 'Needs the internet (not connected)' : 'New questions every game';
  $('srcOnline').classList.toggle('off', S.onlineReady === false);
  $('srcCustomSub').textContent = goodCustoms().length ? "Your own quizzes (" + goodCustoms().length + ")" : 'Your own quizzes (none yet)';
  show('onlinePanel', online);
  show('customPanel', !online);
  html($('levels'), S.levels.map(function (l) {
    return "<button class=\"choice " + (st.level === l.id ? 'sel' : '') + "\" onclick=\"set({level:'" + l.id + "'})\">" + esc(l.label) + "<small>" + (LEVEL_HELP[l.id] || '') + "</small></button>";
  }).join(''));
  html($('cats'), (S.categories || []).map(function (c) {
    return "<button class=\"" + (st.category === c.id ? 'sel' : '') + "\" onclick=\"set({category:'" + c.id + "'})\">" + esc(c.name) + "</button>";
  }).join(''));
  ensureOption($('count'), st.count);
  $('count').value = st.count;
  var online2 = S.online || {},
    sources = Object.keys(online2).map(function (k) {
      return online2[k];
    });
  html($('onlineStatus'), '<b>Internet:</b>' + sources.map(function (x) {
    return "<span title=\"" + esc(x.ok === false ? x.detail : '') + "\"><span class=\"dot " + (x.ok === true ? 'ok' : x.ok === false ? 'bad' : 'unk') + "\">" + (x.ok === true ? 'OK' : x.ok === false ? 'Problem' : '?') + "</span> " + esc(x.name) + "</span>";
  }).join('') + '<button onclick="act(\'checkOnline\')">Check</button>' + (sources.some(function (x) {
    return x.ok === false;
  }) ? "<span class=\"note\" style=\"flex-basis:100%;width:100%;margin:0 10px 6px 0\">" + esc(sources.filter(function (x) {
    return x.ok === false;
  }).map(function (x) {
    return x.name + ": " + x.detail;
  }).join('. ')) + ". " + (S.onlineReady === false ? '<b class="bad">Online quizzes need the internet.</b> Plug in a network cable (it\'s checked again every 30 seconds), or play a custom quiz.' : 'The other site is used instead.') + '</span>' : ''));
  drawCustoms();
  var cq = goodCustoms().find(function (q) {
    return q.file === st.custom;
  });
  var total = cq ? cq.count : 0;
  var opts = [0].concat([5, 10, 15, 20, 25, 30, 40, 50].filter(function (k) {
    return k < total;
  }));
  html($('ccount'), opts.map(function (k) {
    return "<option value=\"" + k + "\">" + (k ? k + " (picked at random)" : "All " + total) + "</option>";
  }).join(''));
  $('ccount').value = opts.includes(st.customCount) ? st.customCount : 0;
  html($('customCredit'), cq && cq.credit ? "Questions from <b>" + esc(cq.credit) + "</b>" + (cq.creditUrl ? " (<a href=\"" + esc(cq.creditUrl) + "\" target=\"_blank\" rel=\"noopener\">" + esc(cq.creditUrl.replace(/^https?:\/\/(www\.)?/, '')) + "</a>)" : '') + ": credited on the audience display." : '');

  // how to play
  html($('modes'), Object.keys(S.modes).map(function (id) {
    return "<button class=\"choice " + (st.mode === id ? 'sel' : '') + "\" onclick=\"set({mode:'" + id + "'})\">" + esc(S.modes[id]) + "<small>" + (MODE_HELP[id] || '') + "</small></button>";
  }).join(''));
  show('ansRow', st.mode === 'classic');
  var bomb = st.mode === 'bomb'; // Pass the Bomb: no timer, leaderboard or practice question
  show('bombRow', bomb);
  show('timeRow', !bomb);
  show('boardRow', !bomb && st.autoScores !== false);
  html($('bombs'), (S.bombCounts || [5]).map(function (k) {
    return "<option value=\"" + k + "\">" + k + " bombs</option>";
  }).join(''));
  $('bombs').value = st.bombs;
  $('secsLabel').textContent = st.mode === 'classic' ? 'Time to buzz in' : 'Time to answer';
  ensureOption($('secs'), st.seconds);
  ensureOption($('ansSecs'), st.answerSeconds);
  arr($('secs').options).forEach(function (o) {
    o.textContent = o.value + " seconds" + (cd().includes(+o.value) ? ' (music)' : '');
  });
  arr($('ansSecs').options).forEach(function (o) {
    o.textContent = o.value + " seconds";
  });
  $('secs').value = st.seconds;
  $('ansSecs').value = st.answerSeconds;
  ensureOption($('scoresEvery'), st.scoresEvery, "After every " + st.scoresEvery + " questions");
  $('scoresEvery').value = st.scoresEvery;
  $('tbOn').classList.toggle('sel', !!st.tiebreak);
  $('tbOff').classList.toggle('sel', !st.tiebreak);
  var guard = st.mode === 'classic' && st.guard ? "There's a " + st.guardSeconds + " second countdown before the buzzers unlock (Settings, Buzzers and phones). " : '';
  $('cdNote').textContent = bomb ? 'Each bomb has a secret fuse of 20 to 40 seconds. It ticks faster as it burns down.' : guard + (cd().length ? '"(music)" means countdown music plays for that time.' : '');
  $('optNote').textContent = (st.tiebreak ? 'Tie-breaker: if first place is level at the end, they play sudden-death questions. ' : 'No tie-breaker: level players share first place. ') + (bomb ? '' : 'A practice question is your choice on the start screen.');
}

// One-paragraph summary of the quiz for the bottom bar
function summaryText() {
  var st = S.settings,
    n = S.players.length;
  return [questionsText(st), S.modes[st.mode] + ": " + timingText(st), st.scoresEvery && st.autoScores !== false && st.mode !== 'bomb' ? "Scoreboard after every " + st.scoresEvery + "." : '', S.teams ? S.teams.length + " teams." : '', n ? n + " player" + (n === 1 ? '' : 's') + " (more can join on the start screen)." : 'No players yet: they can also join on the start screen.'].filter(Boolean).join(' ');
}
