// Host panel: during the quiz (the start screen, questions, answers, leaderboard and the big countdown).
function answersHtml(q, opts) {
  opts = opts || {};
  var C = S.classic;
  return q.answers.map(function (a, i) {
    var hidden = opts.hideFrom !== undefined && i >= opts.hideFrom;
    var out = C && C.wrong.includes(i) && !opts.preview;
    var tag = i === q.correct ? "\u2713 Correct answer" : out ? 'Ruled out' : hidden ? 'Not shown yet' : '';
    return "<div class=\"ans " + COLOURS[i] + " " + (i === q.correct ? 'correct' : '') + " " + (hidden ? 'hide' : '') + " " + (out ? 'out' : '') + "\"><span class=\"let\">" + LET.charAt(i) + "</span><span>" + esc(a) + "</span><span class=\"tag\">" + tag + "</span></div>";
  }).join('');
}
var MEDIA_NAME = {
  picture: 'Picture',
  video: 'Video clip',
  audio: 'Sound clip'
};
var mediaChip = function mediaChip(m) {
  return m ? "<span class=\"mchip\">" + MEDIA_NAME[m.type] + "</span>" : '';
};
// Picture / clip on the host: a small copy so you know which one is up, and what the clip is doing
function mediaHtml(m, clip) {
  if (!m) return '';
  var look = m.type === 'picture' ? "<img alt=\"\" src=\"" + esc(m.url) + "\">" : m.type === 'video' ? "<video muted preload=\"metadata\" src=\"" + esc(m.url) + "#t=" + ((m.start || 0) + 0.5) + "\"></video>" : '';
  var range = m.start || m.end ? " (plays " + (m.start || 0) + "s to " + (m.end ? m.end + 's' : 'the end') + ")" : '';
  var state = !clip ? 'On the audience display now.' : clip.state === 'playing' ? '<b>Playing on the audience display...</b>' : clip.state === 'ended' ? 'Finished. You can play it again.' : clip.state === 'blocked' ? '<b class="bad">Sound blocked: click the audience display once, then play it again.</b>' : clip.state === 'error' ? '<b class="bad">The audience display could not play this file.</b>' : clip.plays ? 'Starting...' : 'Not played yet.';
  return "<div class=\"qmedia\">" + look + "<div><div class=\"mtag\">" + MEDIA_NAME[m.type] + range + "</div><div class=\"mstate\">" + state + "</div></div></div>";
}
function previewHtml(q) {
  return q ? "<div class=\"note\" style=\"margin:0 0 4px\">" + esc(q.category || '') + mediaChip(q.media) + "</div><div class=\"qtext\">" + esc(q.text) + "</div>" + (q.media ? mediaHtml(q.media, null).replace('On the audience display now.', 'Shows with the question.') : '') + answersHtml(q, {
    preview: true
  }) : '';
}
function toggleRules() {
  act('rules', {
    on: !(S && S.rulesOn)
  });
}
function renderIntro() {
  var st = S.settings,
    L = S.load || {};
  $('iTitle').textContent = S.quizName;
  var facts = [['Questions', "" + S.qTotal], ['Game mode', S.modes[st.mode]], ['Timer', timingText(st)], ['Where from', L.source || '']];
  if (L.credit) facts.push(['Credit', L.credit + (L.creditUrl ? " (" + L.creditUrl + ")" : '')]);
  if (S.teams) facts.push(['Teams', S.teams.map(function (t) {
    return t.name + " (" + t.slots.length + ")";
  }).join(', ')]);
  html($('iList'), facts.map(function (f) {
    return "<tr><td>" + f[0] + "</td><td>" + esc(f[1]) + "</td></tr>";
  }).join(''));
  html($('iNote'), L.note ? "<div class=\"warn\"><b>Heads up.</b> " + esc(L.note) + (L.custom ? '' : ' Press <b>Try online again</b> below to have another go.') + "</div>" : L.custom ? '' : '<div class="info"><b>All questions are fresh from the internet.</b></div>');
  $('iRules').textContent = "Welcome to " + S.quizName + "! " + S.rules + " " + (st.mode === 'classic' ? "You have " + st.seconds + " seconds to buzz in and " + st.answerSeconds + " seconds to answer." : "You have " + st.seconds + " seconds to answer each question.") + (S.teams ? ' You\'re playing in teams: everyone\'s points count for their team.' : '');
  $('iRulesBtn').textContent = S.rulesOn ? 'Back to the start screen' : 'Show the rules full screen';
  $('iRulesBtn').className = S.rulesOn ? 'sel' : '';
  $('iCount').textContent = S.players.length;
  teamChips($('introTeams'));
  renderPlayers($('introPlayers'));
  $('firstHead').textContent = 'Question 1 (only you can see this)';
  html($('firstBody'), previewHtml(S.upNext));
}

// Names level in first place right now (teams or players)
function topTied() {
  var list = S.teams ? S.teams.filter(function (t) {
    return t.slots.length;
  }).map(function (t) {
    return {
      name: t.name,
      score: t.score
    };
  }) : S.players.map(function (p) {
    return {
      name: p.name,
      score: p.score
    };
  });
  var top = maxOf(list.map(function (x) {
    return x.score;
  }), 0);
  return top > 0 ? list.filter(function (x) {
    return x.score === top;
  }) : [];
}
function playStatus(p) {
  var C = S.classic,
    live = S.phase === 'answering',
    rev = S.phase === 'reveal',
    pts = function pts(g) {
      return S.practice || !g ? '' : " +" + g;
    };
  if (S.phase === 'bomb') {
    var b = S.bomb;
    if (b.stage === 'boom' && b.boom && b.boom.slot === p.slot) return {
      text: "BOOM!" + (b.boom.lost ? ' -' + b.boom.lost : ''),
      cls: 'badr'
    };
    if (b.last && b.last.slot === p.slot) return b.last.correct ? {
      text: "Right +" + b.right,
      cls: 'good'
    } : {
      text: "Wrong (" + LET.charAt(b.last.choice) + ")",
      cls: 'badr'
    };
    if (b.holder === p.slot && b.stage === 'live') return {
      text: 'Has the bomb',
      cls: 'now'
    };
    return {
      text: ''
    };
  }
  if (S.tiebreak && !S.tiebreak.slots.includes(p.slot)) return {
    text: 'Not playing',
    cls: 'out'
  };
  if (S.phase === 'tiebreak') return {
    text: 'Tie-breaker',
    cls: 'now'
  };
  if (S.phase === 'scores') return {
    text: ''
  };
  if (C && (live || rev)) {
    if (p.tried) return p.correct ? {
      text: "Right" + pts(p.gained),
      cls: 'good'
    } : {
      text: p.choice === null ? 'Too slow' : "Wrong (" + LET.charAt(p.choice) + ")",
      cls: 'badr'
    };
    if (live && C.buzzer === p.slot) return {
      text: 'Answering...',
      cls: 'now'
    };
    if (C.out.includes(p.slot)) return {
      text: C.culprit && C.culprit.slot === p.slot ? 'Too early: out' : 'Out',
      cls: 'out'
    };
    if (live && C.stage === 'wait') return C.culprit && C.culprit.slot === p.slot ? {
      text: 'Too early!',
      cls: 'badr'
    } : {
      text: 'Hands off'
    };
    return {
      text: live ? C.stage === 'buzz' ? 'Can buzz in' : 'Waiting' : 'Didn\'t buzz'
    };
  }
  if (live) return p.locked ? {
    text: LET.charAt(p.choice) + " in " + (p.time / 1000).toFixed(1) + "s",
    cls: p.correct ? 'good' : 'badr'
  } : {
    text: 'Thinking...'
  };
  if (rev) return p.choice === null ? {
    text: 'No answer'
  } : p.correct ? {
    text: "Right" + pts(p.gained),
    cls: 'good'
  } : {
    text: "Wrong (" + LET.charAt(p.choice) + ")",
    cls: 'badr'
  };
  return pressNow.includes(p.slot) ? {
    text: 'Pressing!',
    cls: 'now'
  } : {
    text: S.phase === 'question' ? 'Ready' : ''
  };
}
var qLabel = function qLabel() {
  return S.phase === 'bomb' ? "Bomb " + S.bomb.n + " of " + S.bomb.of + ": question " + S.qNumber : S.practice ? 'Practice question (no points)' : S.tiebreak ? "Tie-breaker question" + (S.tiebreak.round > 1 ? ' ' + S.tiebreak.round : '') : "Question " + S.qNumber + " of " + S.qTotal;
};
var tiedNames = function tiedNames(t) {
  return t.names.length === 2 ? t.names.join(' and ') : t.names.slice(0, -1).join(', ') + ' and ' + t.names.slice(-1);
};
// Leaderboard (host copy) with who moved up or down since the last one
function boardHtml() {
  var prev = S.board && S.board.prev || {};
  var rows = S.players.map(function (p) {
    return {
      slot: p.slot,
      name: p.name,
      now: p.score,
      prev: prev[p.slot] || 0,
      mem: ''
    };
  });
  if (S.teams) rows = S.teams.filter(function (t) {
    return t.slots.length;
  }).map(function (t) {
    return {
      slot: t.i,
      name: t.name,
      now: t.score,
      prev: t.slots.reduce(function (n, sl) {
        return n + (prev[sl] || 0);
      }, 0),
      mem: t.slots.map(function (sl) {
        return nameOf(sl);
      }).join(', ')
    };
  });
  var before = rows.slice().sort(function (a, b) {
    return b.prev - a.prev || a.slot - b.slot;
  });
  before.forEach(function (r, i) {
    r.order = i;
  });
  var after = rows.slice().sort(function (a, b) {
    return b.now - a.now || a.order - b.order;
  });
  var places = function places(list, val, key) {
    return list.forEach(function (r, i) {
      r[key] = i && val(r) === val(list[i - 1]) ? list[i - 1][key] : i + 1;
    });
  };
  places(before, function (r) {
    return r.prev;
  }, 'was');
  places(after, function (r) {
    return r.now;
  }, 'place');
  var moved = rows.some(function (r) {
    return r.prev !== rows[0].prev;
  });
  return "<table class=\"stand board\">" + after.map(function (r) {
    var d = moved ? r.was - r.place : 0;
    return "<tr><td class=\"pl\">" + r.place + ".</td><td class=\"nm\">" + esc(r.name) + (r.mem ? " <span class=\"mem\">" + esc(r.mem) + "</span>" : '') + "</td><td class=\"gain\">" + (r.now > r.prev ? '+' + (r.now - r.prev) : '') + "</td><td class=\"mv " + (d > 0 ? 'up' : d < 0 ? 'down' : '') + "\">" + (d > 0 ? "up " + d : d < 0 ? "down " + -d : '') + "</td><td class=\"pts\"><b>" + r.now + " pts</b></td></tr>";
  }).join('') + "</table>";
}
function renderPlay() {
  var q = S.question,
    alt = S.phase === 'scores' || S.phase === 'tiebreak';
  show('pAlt', alt);
  show('pQ', !alt);
  if (S.phase === 'scores') {
    $('altHead').textContent = "Scoreboard after question " + (S.board ? S.board.after : S.qNumber) + " of " + S.qTotal + " (on the audience display)";
    html($('altBody'), boardHtml());
  }
  if (S.phase === 'tiebreak' && S.tiebreak) {
    var tb = S.tiebreak;
    $('altHead').textContent = 'Tie-breaker!';
    html($('altBody'), "<div style=\"font-size:18px\"><b>" + esc(tiedNames(tb)) + "</b> are level in first place on <b>" + tb.score + "</b> points.</div>\n      <div class=\"readout\"><b>Read this out:</b> It's a tie-breaker! Only " + (S.teams ? "players in " + esc(tiedNames(tb)) : esc(tiedNames(tb))) + " can buzz in. The first to buzz in with red and get it right wins" + (S.teams ? ' for their team' : '') + ". Get it wrong and the others get a go.</div>\n      <div class=\"note\">The winner gets 100 points, enough for first place. " + (tb.loading ? '<b>Getting a tie-breaker question...</b>' : '') + "</div>");
  }
  if (alt || !q) return renderSide();
  $('qnum').textContent = qLabel();
  $('qcat').textContent = q.category || '';
  $('qtext').textContent = q.text;
  html($('qmedia'), mediaHtml(q.media, S.clip));
  html($('answers'), answersHtml(q, S.phase === 'question' ? {
    hideFrom: S.revealed
  } : {}));
  html($('fact'), q.fact ? "<div class=\"fact\"><b>" + (S.phase === 'reveal' ? 'Read out now:' : 'Fact for after the answer:') + "</b> " + esc(q.fact) + "</div>" : '');
  renderSide();
}
// Players, up next and the activity list (every part of the game)
function renderSide() {
  $('ppHead').textContent = "Scores (" + S.players.length + " playing)";
  teamChips($('playTeams'));
  renderPlayers($('playPlayers'), playStatus, true);
  renderWho();
  var tiedNow = S.settings.tiebreak && !S.tiebreak && topTied().length > 1;
  $('upHead').textContent = S.upNext ? S.upNext.number === 'tiebreak' ? 'Up next: tie-breaker question (not on screen yet)' : "Up next: question " + S.upNext.number + " of " + S.qTotal + " (not on screen yet)" : S.tiebreak ? 'Up next: final scores' : tiedNow && S.phase === 'reveal' ? 'Up next: tie-breaker' : 'Up next: final scores';
  var u = S.upNext;
  html($('upBody'), u ? "<div class=\"upq\">" + esc(u.text) + (u.media ? " (" + MEDIA_NAME[u.media.type].toLowerCase() + ")" : '') + "</div><ol class=\"upa\">" + u.answers.map(function (a, i) {
    return "<li class=\"" + (i === u.correct ? 'ok' : '') + "\">" + LET.charAt(i) + ": " + esc(a) + (i === u.correct ? ' (right)' : '') + "</li>";
  }).join('') + "</ol>" : "<div style=\"font-size:13px\">" + (S.tiebreak ? S.tiebreak.winner ? 'The tie-breaker is won. Next the audience display shows the final scores and the podium.' : 'Getting the next tie-breaker question...' : 'This is the last question. After it, the audience display shows the final scores and the podium' + (S.settings.tiebreak ? ', or a tie-breaker if first place is level' : '') + '.') + "</div>");
  var two = function two(n) {
    return (n < 10 ? '0' : '') + n;
  };
  var fmt = function fmt(t) {
    var d = new Date(t);
    return two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds());
  };
  html($('log'), (S.log || []).slice().reverse().map(function (l) {
    return "<li><time>" + fmt(l.at) + "</time><span>" + esc(l.text) + "</span></li>";
  }).join('') || '<li>Nothing yet.</li>');
}

// ---------- who's pressing: while the question is read out, then who buzzed, in order ----------
var pressNow = [];
function pressing(who) {
  // from the game, while a question is being read out
  clearTimeout(pressing.t);
  pressNow = who || [];
  if (pressNow.length) pressing.t = setTimeout(function () {
    return pressing([]);
  }, 1700); // nothing more: they've stopped
  if (S && S.phase === 'question' && view === 'quiz') {
    renderPlayers($('playPlayers'), playStatus, true);
    renderWho();
  }
}
var secs = function secs(ms) {
  return (ms / 1000).toFixed(ms < 9950 ? 1 : 0) + "s";
};
var places = ['1st', '2nd', '3rd'],
  placeOf = function placeOf(i) {
    return places[i] || i + 1 + "th";
  };
function renderWho() {
  var C = S.classic,
    rows = [];
  var head = '',
    h = '';
  if (S.phase === 'question' && !S.paused) {
    if (S.settings.spamMeter !== false) {
      head = 'Buzzers';
      h = pressNow.length ? "<div class=\"wbig stop\"><b>Still pressing</b><span>" + esc(andList(pressNow.map(nameOf))) + "</span></div>" : '<div class="wbig calm"><b>Quiet</b><span>Nobody is pressing. A good time to unlock.</span></div>';
    }
  } else if (C && C.stage === 'wait') {
    var c = C.culprit;
    head = 'Countdown before buzzing';
    h = c ? "<div class=\"wbig stop\"><b>" + esc(nameOf(c.slot)) + " pressed too early</b><span>" + (c.out ? 'Three times now, so they\'re out for this question.' : 'The countdown started again.') + "</span></div>" : '<div class="wbig calm"><b>Hands off!</b><span>Nobody has pressed early.</span></div>';
  } else if (C && ['answering', 'reveal'].includes(S.phase)) {
    head = 'Who buzzed';
    var order = C.order || [];
    if (!order.length) h = "<div class=\"wbig calm\"><b>" + (S.phase === 'reveal' ? 'Nobody buzzed' : 'Nobody yet') + "</b><span>" + (S.phase === 'reveal' ? 'No time left.' : 'The first to press red shows here.') + "</span></div>";else {
      var first = S.players.find(function (p) {
        return p.slot === order[0].slot;
      }) || {};
      h = "<div class=\"wbig first\"><b>1st: " + esc(first.name || 'Someone') + "</b><span>" + secs(order[0].ms) + (first.tried ? first.correct ? ', right' : first.choice === null ? ', too slow to answer' : ', wrong' : ', answering now') + "</span></div>";
      order.slice(1, 6).forEach(function (o, i) {
        return rows.push([placeOf(i + 1) + ": " + esc(nameOf(o.slot)), secs(o.ms), '']);
      });
    }
  } else if (!S.tiebreak && ['answering', 'reveal'].includes(S.phase)) {
    var done = S.players.filter(function (p) {
      return p.locked;
    }).sort(function (a, b) {
      return a.time - b.time;
    });
    head = "Answered: " + done.length + " of " + S.players.length;
    done.forEach(function (p, i) {
      return rows.push([placeOf(i) + ": " + esc(p.name), secs(p.time), "<i class=\"chip " + COLOURS[p.choice] + "\"></i>" + LET.charAt(p.choice) + " " + (p.correct ? '<b class="ok">right</b>' : '<b class="bad">wrong</b>')]);
    });
    if (!done.length) h = '<div class="wbig calm"><b>Nobody yet</b><span>Answers show here as they come in.</span></div>';
  }
  show('pWho', !!head);
  $('whoHead').textContent = head;
  html($('whoBody'), h + (rows.length ? "<table class=\"wlist\">" + rows.map(function (r) {
    return "<tr><td class=\"n\">" + r[0] + "</td><td>" + r[1] + "</td><td>" + r[2] + "</td></tr>";
  }).join('') + "</table>" : ''));
}

// The big countdown on the host (runs every 100 ms). On a phone it's the number at the left of the bottom bar.
function renderClock() {
  if (!S || stage() !== 'play') {
    $('mc').className = '';
    $('mcBar').className = '';
    return;
  }
  var C = S.classic,
    st = S.settings,
    box = $('clock');
  var cls = 'idle',
    lbl = '',
    num = '',
    frac = 1,
    sub = '';
  if (S.paused) {
    var fuse = S.phase === 'bomb' && S.bomb.fuse;
    var left = S.phase === 'answering' && S.timer ? S.timer.remaining : fuse ? fuse.left : null;
    cls = 'paused';
    lbl = fuse ? 'Paused: the fuse has stopped' : 'Paused';
    num = left !== null ? Math.ceil(left / 1000) : S.phase === 'question' ? st.seconds : '-';
    frac = left !== null ? Math.min(1, left / (fuse ? fuse.total : timerTotal)) : S.phase === 'question' ? 1 : 0;
    sub = left !== null ? 'The timer is frozen. It carries on from here when you resume.' : 'Press Resume when you are ready.';
  } else if (S.phase === 'question') {
    num = st.seconds;
    lbl = 'Timer not started';
    sub = 'The buzzers are locked. The timer starts when you unlock them.';
  } else if (S.phase === 'answering') {
    var _left = Math.min(timerTotal, Math.max(0, timerEnd - Date.now())); // a buzzed-in player's clock starts a moment later
    frac = Math.min(1, _left / timerTotal);
    num = Math.ceil(_left / 1000);
    cls = frac > 0.5 ? 'g' : frac > 0.25 ? 'y' : 'r';
    if (C && C.stage === 'wait') {
      cls = 'w';
      lbl = 'Buzzers unlock in';
      sub = 'Hands off! Anyone who presses early starts it again.';
    } else if (C && C.stage === 'answer') {
      lbl = nameOf(C.buzzer) + " must answer";
      sub = 'They pick a colour now. Too slow counts as wrong.';
    } else if (C) {
      lbl = C.round === 2 ? 'Steal! Time left to buzz in' : 'Time left to buzz in';
      sub = 'First to press red gets to answer.';
    } else {
      lbl = 'Time left to answer';
      var answered = S.players.filter(function (p) {
        return p.locked;
      }).length;
      sub = answered + " of " + S.players.length + " answered." + (st.mode === 'fastest' ? " A right answer now scores " + Math.round((S.ff.min + (S.ff.max - S.ff.min) * frac) / 10) * 10 + "." : '');
    }
  } else if (S.phase === 'bomb') {
    var b = S.bomb;
    if (b.stage === 'live') {
      // only the host sees the fuse
      var _left2 = Math.max(0, bombEnd - Date.now());
      frac = Math.min(1, _left2 / bombTotal);
      num = Math.ceil(_left2 / 1000);
      cls = frac > 0.5 ? 'g' : frac > 0.25 ? 'y' : 'r';
      lbl = "Fuse left: " + nameOf(b.holder) + " has bomb " + b.n + " of " + b.of;
      sub = 'Only you can see this. The audience display just ticks faster as it burns down.';
    } else {
      num = '-';
      frac = 0;
      cls = 'idle';
      lbl = "Bomb " + b.n + " went off";
      sub = "It went off on " + nameOf(b.boom && b.boom.slot) + ".";
    }
  } else if (S.phase === 'scores' || S.phase === 'tiebreak') {
    num = '-';
    frac = 0;
    lbl = S.phase === 'scores' ? 'Scoreboard' : 'Tie-breaker';
    sub = 'No timer running.';
  } else {
    num = 0;
    frac = 0;
    lbl = 'Answer shown';
    sub = 'The timer will reset for the next question.';
  }
  box.className = cls;
  $('cLbl').textContent = lbl;
  $('cNum').textContent = num;
  $('cBar').style.width = (frac * 100).toFixed(1) + '%';
  $('cSub').textContent = sub;
  // phone: the number and a thin bar along the top of the bottom bar, only while a clock is running (or paused)
  var running = cls !== 'idle' && num !== '-';
  $('mc').className = running ? 'on ' + cls : '';
  $('mcBar').className = running ? 'on ' + cls : '';
  if (running) {
    if ($('mcNum').textContent !== String(num)) $('mcNum').textContent = num;
    $('mcBar').style.width = (frac * 100).toFixed(1) + '%';
  }
}

// Started by start.js, once every part of the panel has loaded
function startQuestions() {
  setInterval(renderClock, 100);
}
