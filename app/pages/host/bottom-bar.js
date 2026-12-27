// Host panel: the bottom bar (what's happening, what to do next, the big button and the extra buttons).
// ---------- the extra buttons next to the big one ----------
// On a phone there's room for one, plus "More" for the rest (Skip and End are always under More, away from your thumb).
var ALL_X = ['xSkipScores', 'xJoin', 'xRules', 'xPractice', 'xPause', 'xClip', 'xScores', 'xReload', 'xSetup', 'xStop', 'xSkip', 'xEnd', 'xAgain', 'xReset', 'xLobby', 'xMiniEnd'];
var RISKY = ['xSkip', 'xEnd', 'xReset', 'xStop'];
function placeExtras(list) {
  var direct = list,
    more = [];
  if (mode() === 'phone') {
    var safe = list.filter(function (id) {
      return !RISKY.includes(id);
    });
    if (list.length > 1) {
      direct = ['xSkipScores', 'xJoin', 'xAgain'].filter(function (id) {
        return safe.includes(id);
      }).concat(safe).slice(0, 1);
      more = list.filter(function (id) {
        return !direct.includes(id);
      });
    }
  }
  ALL_X.forEach(function (id, k) {
    var b = $(id),
      box = more.includes(id) ? $('moreList') : $('extras');
    if (b.parentNode !== box) {
      // keep the usual order in each place
      var before = null;
      for (var j = k + 1; j < ALL_X.length && !before; j++) if ($(ALL_X[j]).parentNode === box) before = $(ALL_X[j]);
      box.insertBefore(b, before);
    }
    show(b, list.includes(id));
  });
  show('xMore', more.length > 0);
  if (!more.length) toggleMore(false);
}
function toggleMore(force) {
  var sheet = $('moreSheet'),
    open = force !== undefined ? force : !sheet.classList.contains('open');
  sheet.classList.toggle('open', !!open);
  $('xMore').classList.toggle('sel', !!open);
}

// The bottom bar: what's happening, what to do next, and the one big button
function renderAction() {
  if (!S) return;
  if (view === 'builder' && between() && S.curtain && S.curtain.open) {
    // between quizzes, the builder's own bar: "Play this quiz"
    var b = Builder.bar();
    $('guide').className = b.tone;
    $('gT').textContent = b.t;
    $('gX').textContent = b.x;
    $('mainTxt').textContent = b.label;
    $('mainBtn').disabled = b.disabled;
    $('mainBtn').className = 'go';
    $('mainBtn').querySelector('.key').style.display = 'none';
    mainAction = b.action;
    return placeExtras([]);
  }
  $('mainBtn').querySelector('.key').style.display = '';
  if (!(S.curtain && S.curtain.open)) {
    // the curtains are closed: nothing starts until the show does
    var c = S.phase === 'lobby' ? S.claim : null;
    $('guide').className = '';
    $('gT').textContent = c ? "Handing out the buzzers: " + c.name + ", press a free red buzzer" : 'The curtains are closed';
    $('gX').textContent = 'Press Start the show to raise the curtains on the audience display. Until then nothing else can start: you can only set up the players (Players, then Presets).';
    $('mainTxt').textContent = 'Start the show';
    $('mainBtn').disabled = false;
    $('mainBtn').className = 'go';
    mainAction = function mainAction() {
      return act('curtainUp');
    };
    return placeExtras([]);
  }
  var st = S.settings,
    q = S.question,
    C = S.classic,
    n = S.players.length;
  var tone = '',
    t = '',
    x = '',
    label = 'Next',
    action = 'next',
    disabled = false;
  var extras = [];
  if (view === 'mini' && between()) {
    // the mini games area, before a game is picked
    $('guide').className = '';
    $('gT').textContent = 'Mini games';
    $('gX').textContent = 'Pick a game. Its rules go up on the audience display, and players can still press red to join.';
    $('mainTxt').textContent = 'Back to the quiz';
    $('mainBtn').disabled = false;
    $('mainBtn').className = 'go';
    mainAction = function mainAction() {
      return goTo('quiz');
    };
    $('mainBtn').querySelector('.key').style.display = 'none';
    return placeExtras([]);
  }
  switch (S.phase) {
    case 'minigame':
      {
        var m = S.mini,
          done = m.pressed.length,
          mm = m.memory;
        if (m.stage === 'ready') {
          t = m.name + ": get everyone ready";
          x = n ? n + " playing. Latecomers can still press red to join. Read out the rules on the audience display, then start when everyone is ready." : 'Nobody has joined yet. Each player presses their red buzzer.';
          label = m.game === 'memory' ? 'Start the game' : m.game === 'reaction' ? 'Start the round' : 'Start countdown';
          disabled = !n;
        } else if (m.stage === 'results') {
          var w = m.results.filter(function (r) {
            return r.place === 1;
          });
          t = w.length ? w.map(function (r) {
            return r.name;
          }).join(' and ') + " win" + (w.length > 1 ? '' : 's') + "!" : 'Nobody won that one';
          x = 'The podium is on the audience display. Play again, pick a different mini game, or go back to the quiz.';
          label = 'Play again';
        } else if (m.game === 'reaction') {
          tone = 'calm';
          t = m.stage === 'go' ? 'GO! Press red!' : 'Wait for it...';
          x = m.stage === 'go' ? done + " of " + n + " pressed. It ends when everyone has pressed, or 3 seconds after GO." : 'GO comes after a random wait. Anyone who presses before it is out of this round.';
          label = 'Stop the round';
        } else if (m.game === 'mash') {
          tone = 'live';
          t = m.stage === 'go' ? 'Mash that red buzzer!' : 'Counting down: 3, 2, 1...';
          x = '10 seconds of pressing red as fast as they can. A whistle ends it.';
          label = 'Stop now';
        } else if (m.game === 'memory') {
          tone = 'calm';
          t = m.stage === 'show' ? "Watch the colours: " + mm.len + " this round" : m.stage === 'input' ? "Their turn: " + mm.len + " colours" : "Next round: " + (mm.len + 1) + " colours";
          x = mm.left + " of " + n + " still in. A wrong colour or running out of time is out. The last one in wins.";
          label = 'End the game';
        } else {
          tone = 'calm';
          t = m.stage === 'countdown' ? 'Counting down: 3, 2, 1...' : 'Counting in silence - shh!';
          x = done + " of " + n + " pressed. It ends when the last player presses, or 30 seconds after GO.";
          label = 'Finish now';
        }
        extras.push('xMiniEnd');
        break;
      }
    case 'bomb':
      {
        var _b = S.bomb;
        if (_b.stage === 'live') {
          tone = 'calm';
          t = "Bomb " + _b.n + " of " + _b.of + ": " + nameOf(_b.holder) + " has the bomb";
          x = "Only " + nameOf(_b.holder) + " can answer. Right passes the bomb to the next player; wrong keeps it. New questions come up by themselves.";
          label = 'Bomb is ticking...';
          disabled = true;
          extras.push('xSkip', 'xEnd');
        } else {
          t = "BOOM! It went off on " + nameOf(_b.boom && _b.boom.slot);
          x = _b.boom && _b.boom.lost ? "They lose " + _b.boom.lost + " points." : 'They had no points to lose.';
          label = _b.n >= _b.of ? 'Show final scores' : "Light bomb " + (_b.n + 1);
          extras.push('xEnd');
        }
        break;
      }
    case 'cover':
    case 'lobby':
      {
        var noQuiz = st.source === 'custom' && !goodCustoms().some(function (c) {
          return c.file === st.custom;
        });
        var noNet = st.source !== 'custom' && S.onlineReady === false;
        t = "Ready to play: " + S.quizName;
        x = summaryText();
        label = 'Load quiz';
        action = 'start';
        disabled = noQuiz || noNet;
        if (teamWarning()) x += ' ' + teamWarning();
        if (S.phase === 'cover') {
          t = S.cover.join ? 'New players can join now' : "Choose the next quiz: " + S.quizName;
          x = (S.cover.join ? 'The audience display asks new players to press red. ' : 'The audience display is showing everyone\'s stats, and the buzzers are off. ') + x;
          extras.push('xJoin', 'xLobby');
        }
        if (noQuiz) {
          tone = 'warnb';
          x = 'Choose a custom quiz first, or switch to Online quiz.';
        }
        if (noNet) {
          tone = 'warnb';
          t = 'No internet: online quizzes can\'t start';
          x = 'Plug a network cable into the PC (it\'s checked again every 30 seconds), or switch to Custom quiz and play one of your own.';
        }
        break;
      }
    case 'loading':
      tone = 'calm';
      t = 'Getting the questions...';
      x = 'Please wait. The start screen appears on the audience display when they are ready.';
      label = 'Loading...';
      disabled = true;
      extras.push('xSetup');
      break;
    case 'intro':
      t = S.rulesOn ? 'The rules are on the audience display' : 'Start screen is on the audience display';
      x = "Read out the rules" + (S.rulesOn ? '' : ', or show them full screen') + ". Late players can still press red to join (" + n + " playing). A practice question is up to you. When everyone is ready, start the first question.";
      label = !n ? 'Waiting for players' : 'Start first question';
      disabled = !n;
      if (!n) x = 'Nobody has joined yet. Each player presses their red buzzer to join.';
      extras.push('xRules', 'xPractice', 'xSetup');
      if (S.load && S.load.note && !S.load.custom) extras.push('xReload');
      break;
    case 'question':
      {
        var total = q.answers.length;
        if (S.clip && !S.clip.plays) {
          t = qLabel() + ": " + (q.media.type === 'video' ? 'video' : 'sound') + " clip";
          x = "Read the question out loud, then play the " + (q.media.type === 'video' ? 'video' : 'sound') + " clip on the audience display. The answers come after it.";
          label = "Play the " + (q.media.type === 'video' ? 'video' : 'sound') + " clip";
        } else if (S.revealed < total) {
          t = qLabel() + ": read it out";
          if (S.practice && S.revealed === 0) x = 'This one is just for practice, so nobody scores. Show players which button is which colour.';else x = S.revealed === 0 ? S.clip ? "When the clip has finished, show the answers one at a time (" + total + " answers)." : "Read the question out loud. Then show the answers one at a time (" + total + " answers)." : "Read out answer " + LET.charAt(S.revealed - 1) + ", then show the next one.";
          if (S.clip && S.clip.state === 'playing') x = 'The clip is playing on the audience display. ' + x;
          label = "Show answer " + LET.charAt(S.revealed) + " (" + (S.revealed + 1) + " of " + total + ")";
        } else {
          t = qLabel() + ": all answers showing";
          x = "When you've read them out, unlock the buzzers. " + (S.tiebreak ? "Only " + tiedNames(S.tiebreak) + " can buzz in with red, for " + st.seconds + " seconds." : st.mode === 'classic' ? "Players get " + st.seconds + " seconds to buzz in with red." : "Players get " + st.seconds + " seconds to answer.");
          label = "Unlock buzzers (" + st.seconds + "s)";
        }
        extras.push('xSkip', 'xEnd');
        break;
      }
    case 'answering':
      tone = 'live';
      if (C && C.stage === 'wait') {
        var _c = C.culprit;
        tone = _c ? 'warnb' : 'live';
        t = _c ? nameOf(_c.slot) + " pressed too early!" : 'Hands off! The buzzers unlock in a moment';
        x = _c ? _c.out ? 'Three times now, so they\'re out for this question. The countdown carries on.' : 'The countdown started again, and the audience display says who it was.' : 'If anyone presses red before it finishes, the countdown starts again. You can skip the wait.';
        label = 'Unlock now';
        action = 'next';
        extras.push('xSkip', 'xEnd');
        break;
      }
      if (C && C.stage === 'answer') {
        t = nameOf(C.buzzer) + " buzzed in!";
        x = "Waiting for them to press a colour (" + st.answerSeconds + " seconds). Wrong answers get crossed out" + (S.tiebreak ? ' and the other player gets a go' : C.round === 1 ? ' and everyone else can steal' : '') + ".";
      } else if (C && S.tiebreak) {
        t = C.round > 1 ? 'Still tied! The others can buzz in' : 'Tie-breaker: buzzers open';
        x = "Only " + tiedNames(S.tiebreak) + " can buzz in. The first to press red answers.";
      } else if (C) {
        t = C.round === 2 ? 'Steal! Anyone else can buzz in' : 'Buzzers are open';
        x = C.round === 2 ? 'The first player to press red now gets one go. If nobody buzzes in, the answer is shown.' : 'The first player to press red gets to answer.';
      } else {
        var answered = S.players.filter(function (p) {
          return p.locked;
        }).length;
        t = "Buzzers are open: " + answered + " of " + n + " answered";
        x = 'The answer shows by itself when everyone has answered or the time runs out. You can also stop the timer early.';
      }
      label = 'Stop timer and show answer';
      action = 'stop';
      extras.push('xSkip', 'xEnd');
      break;
    case 'reveal':
      {
        tone = 'done';
        if (S.practice) {
          var right = S.players.filter(function (p) {
            return p.correct;
          }).length;
          t = "Practice answer: " + LET.charAt(q.correct) + ", " + q.answers[q.correct];
          x = right + " of " + n + " got it right. That was just practice, so nobody scored. Now for real!";
          label = "Start question 1 of " + S.qTotal;
          extras.push('xPractice', 'xEnd');
          break;
        }
        var winners = S.players.filter(function (p) {
          return p.gained > 0;
        });
        t = "The answer is " + LET.charAt(q.correct) + ": " + q.answers[q.correct];
        x = (winners.length ? "Scored: " + winners.map(function (p) {
          return p.name + " +" + p.gained;
        }).join(', ') + "." : 'Nobody scored this time.') + (q.fact ? ' Read out the fact under the question.' : '');
        var due = !!S.scoresDue;
        if (S.tiebreak) {
          var _w = S.tiebreak.winner && S.players.find(function (p) {
            return p.slot === S.tiebreak.winner;
          });
          if (_w) {
            t = _w.name + " wins the tie-breaker!";
            x = "The answer was " + LET.charAt(q.correct) + ": " + q.answers[q.correct] + ". " + _w.name + " gets 100 points and first place.";
            label = 'Show final scores';
          } else {
            tone = 'live';
            t = "Still tied! The answer was " + LET.charAt(q.correct) + ": " + q.answers[q.correct];
            x = 'Nobody got it, so play another tie-breaker question. Or press End quiz to let them share first place.';
            label = 'Next tie-breaker question';
          }
          extras.push('xEnd');
          break;
        }
        label = S.qNumber >= S.qTotal ? st.tiebreak && topTied().length > 1 ? 'Go to the tie-breaker' : 'Show final scores' : due ? 'Show the scoreboard' : "Next: question " + (S.qNumber + 1) + " of " + S.qTotal;
        if (S.qNumber >= S.qTotal && st.tiebreak && topTied().length > 1) x += " First place is tied between " + topTied().map(function (p) {
          return p.name;
        }).join(' and ') + ", so there's a tie-breaker next.";
        if (S.qNumber < S.qTotal) extras.push(due ? 'xSkipScores' : 'xScores');
        extras.push('xEnd');
        break;
      }
    case 'scores':
      {
        tone = 'done';
        t = 'The scoreboard is on the audience display';
        var lead = topTied();
        x = (lead.length ? lead.map(function (p) {
          return p.name;
        }).join(' and ') + " " + (lead.length > 1 ? 'are' : 'is') + " in the lead with " + lead[0].score + ". " : '') + 'Read out who is in the lead and who has moved up, then carry on.';
        label = S.qNumber >= S.qTotal ? 'Show final scores' : "Next: question " + (S.qNumber + 1) + " of " + S.qTotal;
        extras.push('xEnd');
        break;
      }
    case 'tiebreak':
      {
        var tb = S.tiebreak;
        tone = 'live';
        t = "Tie-breaker: " + tiedNames(tb) + " are level on " + tb.score;
        x = "Read out the rules" + (mode() === 'phone' ? '' : ' (on the left)') + ", then start the question. Only they can buzz in. Or press End quiz to let them share first place.";
        label = tb.loading ? 'Getting a question...' : 'Start the tie-breaker question';
        disabled = tb.loading;
        extras.push('xEnd');
        break;
      }
    case 'final':
      {
        tone = 'done';
        var _w2 = topTied();
        if (!_w2.length) {
          var list = S.teams ? S.teams.map(function (tm) {
            return {
              name: tm.name,
              score: tm.score
            };
          }) : S.players;
          var top = maxOf(list.map(function (p) {
            return p.score;
          }), 0);
          _w2 = top > 0 ? list.filter(function (p) {
            return p.score === top;
          }) : [];
        }
        t = _w2.length ? _w2.map(function (p) {
          return p.name;
        }).join(' and ') + " " + (_w2.length > 1 ? 'win' : 'wins') + " with " + _w2[0].score + " points!" : 'Game over';
        x = 'The podium is on the audience display. Next quiz puts everyone\'s stats up while you choose another one.' + (S.finalWins ? ' This quiz is saved in Results.' : '');
        label = 'Next quiz';
        action = 'cover';
        extras.push('xAgain', 'xLobby');
        if (st.freshScores === false) extras.push('xReset');
        break;
      }
  }
  var canPause = ['intro', 'question', 'answering', 'reveal', 'scores', 'tiebreak'].includes(S.phase);
  if (S.paused) {
    tone = 'pause';
    t = 'Quiz paused';
    x = 'The audience display shows the pause screen with the scores so far. The buzzers are locked' + (S.phase === 'answering' ? ' and the timer is frozen' : '') + '. Resume when you are ready.';
    label = 'Resume quiz';
    action = 'resume';
    disabled = false;
    extras.length = 0;
    extras.push('xEnd');
  } else if (canPause) {
    if (S.phase === 'intro') extras.splice(2, 0, 'xPause');else extras.unshift('xPause');
    if (S.clip && S.clip.plays && ['question', 'answering', 'reveal'].includes(S.phase)) extras.unshift('xClip');
  }
  $('guide').className = tone + ($('guide').classList.contains('open') ? ' open' : '');
  $('gT').textContent = t;
  $('gX').textContent = x;
  $('xRules').textContent = S.rulesOn ? 'Back to the start screen' : 'Show the rules';
  $('xJoin').textContent = S.cover && S.cover.join ? 'Stop people joining' : 'Let people join';
  $('xJoin').className = S.cover && S.cover.join ? 'sel' : '';
  $('xPractice').textContent = S.practice ? 'Another practice question' : 'Practice question';
  $('mainTxt').textContent = label;
  $('mainBtn').disabled = disabled;
  $('mainBtn').className = label.indexOf('Unlock') === 0 ? 'amber' : action === 'stop' ? 'red' : 'go';
  mainAction = action;
  placeExtras(extras);
}

// Started by start.js, once every part of the panel has loaded
function startBottomBar() {
  $('moreList').addEventListener('click', function (e) {
    if (e.target.closest('button')) setTimeout(function () {
      return toggleMore(false);
    }, 0);
  });
  document.addEventListener('click', function (e) {
    if (outside(e, '#moreSheet, #xMore')) toggleMore(false);
  });
}
