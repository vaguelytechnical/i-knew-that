// Quiz builder for the host panel: make and change custom quizzes with regular, picture and video/sound questions.
// Uses the host page's helpers ($, arr, esc, html, show, toast, act, set, S, render, mode). Changes save by themselves.
// Written to run on old tablets too: no fetch, Promise, async or Set.
window.Builder = function () {
  var LETTERS = 'ABCD',
    COLS = ['blue', 'orange', 'green', 'yellow'];
  var TYPES = {
    regular: 'Regular',
    picture: 'Picture',
    video: 'Video or sound'
  };
  var EXT = {
    picture: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'bmp', 'svg'],
    video: ['mp4', 'm4v', 'webm', 'mov', 'ogv'],
    audio: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'flac']
  };
  var kindOf = function kindOf(name) {
    var e = String(name).split('.').pop().toLowerCase();
    return Object.keys(EXT).find(function (k) {
      return EXT[k].includes(e);
    }) || null;
  };
  var mediaUrl = function mediaUrl(rel) {
    return '/quiz-media/' + String(rel).split('/').map(encodeURIComponent).join('/');
  };
  var blank = function blank(type) {
    return {
      type: type,
      text: '',
      answers: ['', '', '', ''],
      correct: -1,
      fact: '',
      media: '',
      start: '',
      end: ''
    };
  };
  var B = {
    open: false,
    file: null,
    quiz: null,
    dirty: false,
    saving: false,
    again: false,
    timer: 0,
    error: '',
    uploads: 0,
    undo: null,
    undoTimer: 0
  };

  // Ask the game for something: done(error, answer)
  function api(method, url, body, done) {
    var x = new XMLHttpRequest();
    x.open(method, url + (method === 'GET' ? (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now() : ''));
    if (body) x.setRequestHeader('Content-Type', 'application/json');
    x.setRequestHeader('X-Host-Key', hostKey()); // only the host can open and change quizzes
    x.onload = function () {
      var d = {};
      try {
        d = JSON.parse(x.responseText);
      } catch (e) {}
      if (x.status !== 200) return done(new Error(d.error || 'the PC said no'), d);
      done(null, d);
    };
    x.onerror = function () {
      return done(new Error('lost the connection to the PC'), {});
    };
    x.send(body ? JSON.stringify(body) : null);
  }

  // ---------- open / close ----------
  function open(file) {
    B.open = true;
    view = 'builder';
    render();
    window.scrollTo(0, 0);
    if (file && file !== B.file) load(file);else draw();
  }
  function close(to) {
    flush(function () {
      B.open = false;
      view = 'builder';
      goTo(VIEWS.includes(to) ? to : 'quiz');
    });
  }
  function play() {
    flush(function () {
      if (!B.file) return;
      if (!between()) return toast('A quiz is already running. Finish it first.');
      set({
        custom: B.file
      });
      B.open = false;
      goTo('quiz');
    });
  }

  // ---------- load / new / delete ----------
  function load(file) {
    flush(function () {
      return api('GET', '/api/quiz?file=' + encodeURIComponent(file), null, function (err, d) {
        if (err) toast(err.message === 'the PC said no' ? 'Could not open that quiz' : err.message);else {
          B.file = d.file;
          B.quiz = d;
          B.error = '';
          B.undo = null;
          delete B.quiz.file;
          if (!B.quiz.questions.length) B.quiz.questions.push(blank('regular'));
        }
        draw();
        if (!err) window.scrollTo(0, 0);
      });
    });
  }
  function newQuiz() {
    flush(function () {
      B.file = null;
      B.error = '';
      B.undo = null;
      B.quiz = {
        title: '',
        description: '',
        credit: '',
        creditUrl: '',
        shuffleQuestions: false,
        shuffleAnswers: true,
        questions: [blank('regular')]
      };
      draw();
      window.scrollTo(0, 0);
      $('bTitle').focus();
    });
  }
  // Phones show the list or a quiz, not both: back to the list
  function back() {
    flush(function () {
      B.quiz = null;
      B.undo = null;
      draw();
      window.scrollTo(0, 0);
    });
  }
  function deleteQuiz() {
    flush(function () {
      if (!B.file) {
        B.quiz = null;
        return draw();
      }
      api('POST', '/api/quiz-delete?file=' + encodeURIComponent(B.file), null, function (err) {
        if (err) return toast("Couldn't delete it: " + err.message);
        toast("\"" + (B.quiz.title || 'Quiz') + "\" deleted. It's in the quizzes/deleted folder on the PC if you want it back.");
        B.file = null;
        B.quiz = null;
        draw();
      });
    });
  }

  // ---------- saving (by itself, shortly after each change) ----------
  function changed(soon) {
    B.dirty = true;
    status();
    clearTimeout(B.timer);
    B.timer = setTimeout(function () {
      return save(false);
    }, soon ? 50 : 800);
  }
  function save(force) {
    clearTimeout(B.timer);
    if (!B.quiz || !B.dirty) return;
    if (!force && !B.file && document.activeElement === $('bTitle')) return; // new quiz: wait until the name is typed
    if (B.saving) {
      B.again = true;
      return;
    }
    B.saving = true;
    B.dirty = false;
    status();
    api('POST', '/api/quiz', {
      file: B.file,
      quiz: B.quiz
    }, function (err, d) {
      if (err) {
        B.error = err.message;
        B.dirty = true;
      } else {
        B.file = d.file;
        B.error = '';
      }
      B.saving = false;
      if (B.again) {
        B.again = false;
        return save(force);
      }
      status();
      renderList();
    });
  }
  // Save anything unsaved, then carry on
  function flush(then) {
    clearTimeout(B.timer);
    if (B.quiz && B.dirty) save(true);
    (function wait() {
      if (B.saving) setTimeout(wait, 50);else then();
    })();
  }

  // ---------- what a question still needs ----------
  function needs(q) {
    var n = [],
      filled = q.answers.filter(function (a) {
        return a.trim();
      }).length;
    if (q.type === 'regular' && !q.text.trim()) n.push('the question');
    if (q.type !== 'regular' && !q.media) n.push(q.type === 'picture' ? 'a picture' : 'a video or sound file');
    if (filled < 2) n.push('at least 2 answers');
    if (!(q.correct >= 0 && q.answers[q.correct] && q.answers[q.correct].trim())) n.push('the right answer ticked');
    return n;
  }
  var readyCount = function readyCount() {
    return B.quiz ? B.quiz.questions.filter(function (q) {
      return !needs(q).length;
    }).length : 0;
  };

  // ---------- drawing ----------
  function status() {
    var el = $('bSave');
    if (!el) return;
    el.className = 'bsave ' + (B.error ? 'bad' : !B.dirty && !B.saving && B.file ? 'ok' : '');
    el.textContent = B.error ? "Not saved: " + B.error + ". Trying again when you make a change." : B.saving ? 'Saving...' : B.dirty ? B.file ? 'Saving soon...' : 'Not saved yet - type a name for the quiz' : B.file ? 'All changes saved' : 'Nothing to save yet';
    show('bUndo', !!B.undo);
    renderAction();
  }
  function renderList() {
    var all = S && S.customQuizzes || [],
      box = $('bSearch'),
      sel = $('bCat');
    show('bSearch', all.length > 1);
    show('bCat', all.length > 1);
    var cat = catOptions(sel, all, sel.value || '*');
    var f = quizSearch(all.length > 1 ? box : {
        value: ''
      }),
      list = all.filter(function (q) {
        return (cat === '*' || catVal(q) === cat) && f.test(q);
      });
    html($('bList'), groupedList(list, cat === '*', function (q) {
      var sub = q.error ? "Not ready yet: " + q.error : q.count + " question" + (q.count === 1 ? '' : 's') + (q.pictures ? ", " + q.pictures + " with pictures" : '') + (q.clips ? ", " + q.clips + " with clips" : '') + (q.total > q.count ? ". " + (q.total - q.count) + " not finished" : '');
      return "<button class=\"choice bitem " + (q.file === B.file ? 'sel' : '') + "\" data-file=\"" + esc(q.file) + "\">" + f.mark(q.title) + "<small>" + esc(sub) + "</small></button>";
    }) || (all.length ? "<div class=\"empty\">No quizzes match \"" + esc(box.value.trim()) + "\".</div>" : '<div class="empty">No quizzes yet. Press "New quiz" to make one.</div>'));
  }
  function draw() {
    renderList();
    show('bEmpty', !B.quiz);
    show('bEditor', !!B.quiz);
    $('builder').classList.toggle('editing', !!B.quiz);
    if (!B.quiz) return renderAction();
    $('bTitle').value = B.quiz.title;
    $('bDesc').value = B.quiz.description || '';
    $('bCredit').value = B.quiz.credit || '';
    $('bCreditUrl').value = B.quiz.creditUrl || '';
    $('bShufQ').checked = !!B.quiz.shuffleQuestions;
    $('bShufA').checked = B.quiz.shuffleAnswers !== false;
    drawQuestions();
    status();
  }
  function preview(q) {
    if (!q.media) return "<div class=\"none\">No " + (q.type === 'picture' ? 'picture' : 'clip') + " yet</div>";
    var k = kindOf(q.media),
      url = esc(mediaUrl(q.media));
    return k === 'picture' ? "<img alt=\"\" src=\"" + url + "\">" : k === 'video' ? "<video controls preload=\"metadata\" src=\"" + url + "\"></video>" : "<audio controls preload=\"metadata\" src=\"" + url + "\"></audio>";
  }
  function card(q, i, total) {
    var ph = {
      regular: 'e.g. What is the capital of France?',
      picture: 'e.g. Which landmark is this?',
      video: 'e.g. Which film is this clip from?'
    }[q.type];
    var media = q.type === 'regular' ? '' : "\n      <label>" + (q.type === 'picture' ? 'Picture' : 'Video or sound clip') + "</label>\n      <div class=\"bmedia\" data-drop=\"" + i + "\">\n        <div class=\"bprev\">" + preview(q) + "</div>\n        <div class=\"bmctl\">\n          <label class=\"btn " + (q.media ? '' : 'go') + "\">" + (q.media ? 'Change' : 'Choose') + " " + (q.type === 'picture' ? 'picture' : 'video or sound file') + "\n            <input type=\"file\" data-f=\"file\" accept=\"" + (q.type === 'picture' ? 'image/*' : 'video/*,audio/*') + "\"></label>\n          " + (q.media ? '<button data-a="rmmedia">Remove</button>' : '') + "\n          <div class=\"note\">" + (q.type === 'picture' ? 'Or drag a photo here. JPG and PNG work best.' : 'Or drag a file here. MP4 videos and MP3 sounds work best.') + "</div>\n          <div class=\"bprog\"></div>\n        </div>\n      </div>\n      " + (q.type === 'video' ? "<div class=\"brange\"><div><label>Play from (seconds)</label><input data-f=\"start\" inputmode=\"decimal\" placeholder=\"Start\" value=\"" + esc(q.start) + "\"></div>\n        <div><label>Stop at (seconds)</label><input data-f=\"end\" inputmode=\"decimal\" placeholder=\"The end\" value=\"" + esc(q.end) + "\"></div></div>\n        <div class=\"note\" style=\"margin:0 0 12px\">Leave these empty to play the whole clip.</div>" : '');
    return "<div class=\"box bq\" data-i=\"" + i + "\">\n      <div class=\"bqhead\"><b class=\"bqn\">Question " + (i + 1) + "</b><span class=\"bqok\"></span>\n        <span class=\"bqtools\"><button data-a=\"up\" " + (i === 0 ? 'disabled' : '') + ">Move up</button><button data-a=\"down\" " + (i === total - 1 ? 'disabled' : '') + ">Move down</button><button data-a=\"del\" class=\"red\">Delete</button></span></div>\n      <div class=\"btypes\" role=\"group\" aria-label=\"Question type\">" + Object.keys(TYPES).map(function (t) {
      return "<button data-a=\"type\" data-t=\"" + t + "\" class=\"" + (q.type === t ? 'sel' : '') + "\">" + TYPES[t] + "</button>";
    }).join('') + "</div>\n      <label>Question" + (q.type === 'regular' ? '' : ' (optional)') + "</label>\n      <input data-f=\"text\" maxlength=\"300\" placeholder=\"" + ph + "\" value=\"" + esc(q.text) + "\">\n      " + media + "\n      <label>Answers: fill in 2 to 4, then tick the right one</label>\n      " + q.answers.map(function (a, j) {
      return "<div class=\"bans\"><span class=\"let " + COLS[j] + "\">" + LETTERS.charAt(j) + "</span><input data-f=\"ans\" data-j=\"" + j + "\" maxlength=\"120\" placeholder=\"" + (j < 2 ? 'Answer' : 'Answer (optional)') + "\" value=\"" + esc(a) + "\">\n        <label class=\"bright" + (q.correct === j ? ' on' : '') + "\"><input type=\"radio\" name=\"right" + i + "\" data-f=\"right\" data-j=\"" + j + "\" " + (q.correct === j ? 'checked' : '') + ">Right answer</label></div>";
    }).join('') + "\n      <div class=\"bfill\"><button data-a=\"fill\">Fill empty answers from other questions</button></div>\n      <label>Fact to read out after the answer (optional)</label>\n      <input data-f=\"fact\" maxlength=\"300\" value=\"" + esc(q.fact) + "\">\n    </div>";
  }
  function drawQuestions() {
    var qs = B.quiz.questions;
    $('bQs').innerHTML = qs.map(function (q, i) {
      return card(q, i, qs.length);
    }).join('');
    arr($('bQs').children).forEach(updateOk);
    $('bCount').textContent = qs.length + " question" + (qs.length === 1 ? '' : 's') + ", " + readyCount() + " ready";
  }
  function updateOk(el) {
    var q = B.quiz.questions[+el.getAttribute('data-i')],
      n = needs(q),
      ok = el.querySelector('.bqok');
    ok.className = 'bqok ' + (n.length ? 'bad' : 'ok');
    ok.textContent = n.length ? "Still needs " + n.join(', ') : 'Ready';
    el.querySelectorAll('.bright').forEach(function (l) {
      return l.classList.toggle('on', l.querySelector('input').checked);
    });
    $('bCount').textContent = B.quiz.questions.length + " question" + (B.quiz.questions.length === 1 ? '' : 's') + ", " + readyCount() + " ready";
  }

  // ---------- editing ----------
  function add(type) {
    B.quiz.questions.push(blank(type));
    drawQuestions();
    changed();
    var last = $('bQs').lastElementChild;
    last.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
    last.querySelector(type === 'regular' ? '[data-f=text]' : '.btn').focus();
  }
  function fill(i) {
    var q = B.quiz.questions[i],
      have = {};
    q.answers.forEach(function (a) {
      if (a.trim()) have[a.trim().toLowerCase()] = true;
    });
    var others = B.quiz.questions.filter(function (o, k) {
      return k !== i;
    });
    var rightOf = function rightOf(o) {
      return (o.answers[o.correct] || '').trim();
    };
    // right answers from questions of the same kind first (landmarks for a landmark picture, and so on)
    var rights = shuffle(others.filter(function (o) {
      return o.type === q.type;
    }).map(rightOf)).concat(shuffle(others.filter(function (o) {
      return o.type !== q.type;
    }).map(rightOf))).filter(Boolean);
    var rest = others.reduce(function (all, o) {
      return all.concat(o.answers);
    }, []).map(function (a) {
      return a.trim();
    }).filter(Boolean);
    var pool = [];
    rights.concat(shuffle(rest)).forEach(function (a) {
      if (!have[a.toLowerCase()]) {
        have[a.toLowerCase()] = true;
        pool.push(a);
      }
    });
    var empty = q.answers.map(function (a, j) {
      return a.trim() ? -1 : j;
    }).filter(function (j) {
      return j >= 0;
    });
    if (!empty.length) return toast('This question already has 4 answers.');
    if (!pool.length) return toast('Add a few more questions first. Their right answers are used as the wrong answers here.');
    if (q.correct < 0 && q.answers.filter(function (a) {
      return a.trim();
    }).length === 1) q.correct = q.answers.findIndex(function (a) {
      return a.trim();
    });
    empty.slice(0, pool.length).forEach(function (j, k) {
      q.answers[j] = pool[k];
    });
    drawQuestions();
    changed();
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)),
        t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }
  function swap(qs, a, b) {
    var t = qs[a];
    qs[a] = qs[b];
    qs[b] = t;
  }
  function upload(q, file) {
    var kind = kindOf(file.name);
    if (!kind) return toast("\"" + file.name + "\" isn't a picture, video or sound file.");
    if (q.type === 'picture' && kind !== 'picture') return toast('That\'s not a picture. Pick a photo (JPG or PNG), or change the question type.');
    if (q.type === 'video' && kind === 'picture') return toast('That\'s a picture. Pick a video or sound file, or make this a picture question.');
    var el = $('bQs').children[B.quiz.questions.indexOf(q)],
      prog = el && el.querySelector('.bprog');
    var xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media');
    xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name));
    xhr.setRequestHeader('X-Quiz', encodeURIComponent(B.file || ''));
    xhr.setRequestHeader('X-Host-Key', hostKey());
    B.uploads++;
    renderAction();
    var done = function done() {
      B.uploads--;
      renderAction();
    };
    xhr.upload.onprogress = function (e) {
      if (prog && e.lengthComputable) prog.textContent = "Uploading " + Math.round(e.loaded / e.total * 100) + "%...";
    };
    xhr.onload = function () {
      done();
      var d = {};
      try {
        d = JSON.parse(xhr.responseText);
      } catch (e) {}
      if (xhr.status !== 200) {
        if (prog) prog.textContent = '';
        return toast(d.error || 'The upload failed.');
      }
      q.media = d.path;
      if (B.quiz && B.quiz.questions.includes(q)) {
        drawQuestions();
        changed(true);
      }
    };
    xhr.onerror = function () {
      done();
      if (prog) prog.textContent = '';
      toast('The upload failed: lost the connection to the PC.');
    };
    if (prog) prog.textContent = 'Uploading...';
    xhr.send(file);
  }
  function onInput(e) {
    var el = e.target,
      f = el.getAttribute('data-f'),
      cardEl = el.closest('.bq');
    if (!cardEl || !f) return;
    var q = B.quiz.questions[+cardEl.getAttribute('data-i')],
      j = +el.getAttribute('data-j');
    if (f === 'text') q.text = el.value;else if (f === 'ans') q.answers[j] = el.value;else if (f === 'fact') q.fact = el.value;else if (f === 'start' || f === 'end') q[f] = el.value.replace(/[^\d.]/g, '');else if (f === 'right') q.correct = j;else return;
    updateOk(cardEl);
    changed();
  }
  function onClick(e) {
    var b = e.target.closest('button[data-a]');
    if (!b) return;
    var i = +b.closest('.bq').getAttribute('data-i'),
      qs = B.quiz.questions,
      q = qs[i],
      t = b.getAttribute('data-t');
    switch (b.getAttribute('data-a')) {
      case 'up':
        if (i > 0) {
          swap(qs, i - 1, i);
          drawQuestions();
          changed();
          $('bQs').children[i - 1].scrollIntoView(false);
        }
        break;
      case 'down':
        if (i < qs.length - 1) {
          swap(qs, i + 1, i);
          drawQuestions();
          changed();
          $('bQs').children[i + 1].scrollIntoView(false);
        }
        break;
      case 'del':
        B.undo = {
          q: qs.splice(i, 1)[0],
          i: i
        };
        clearTimeout(B.undoTimer);
        B.undoTimer = setTimeout(function () {
          B.undo = null;
          status();
        }, 15000);
        if (!qs.length) qs.push(blank('regular'));
        drawQuestions();
        changed();
        break;
      case 'type':
        if (q.type === t) break;
        if (q.media && (t === 'regular' || t === 'picture' !== (kindOf(q.media) === 'picture'))) q.media = '';
        q.type = t;
        drawQuestions();
        changed();
        break;
      case 'rmmedia':
        q.media = '';
        drawQuestions();
        changed();
        break;
      case 'fill':
        fill(i);
        break;
    }
  }
  function undoDelete() {
    if (!B.undo || !B.quiz) return;
    B.quiz.questions.splice(Math.min(B.undo.i, B.quiz.questions.length), 0, B.undo.q);
    B.undo = null;
    drawQuestions();
    changed();
  }

  // ---------- wiring (once the page has loaded) ----------
  document.addEventListener('DOMContentLoaded', function () {
    var qs = $('bQs');
    qs.addEventListener('input', onInput);
    qs.addEventListener('change', function (e) {
      var f = e.target.getAttribute('data-f');
      if (f === 'right') return onInput(e);
      if (f === 'file' && e.target.files[0]) upload(B.quiz.questions[+e.target.closest('.bq').getAttribute('data-i')], e.target.files[0]);
    });
    qs.addEventListener('click', onClick);
    qs.addEventListener('dragover', function (e) {
      var z = e.target.closest('.bmedia');
      if (z) {
        e.preventDefault();
        z.classList.add('over');
      }
    });
    qs.addEventListener('dragleave', function (e) {
      var z = e.target.closest('.bmedia');
      if (z) z.classList.remove('over');
    });
    qs.addEventListener('drop', function (e) {
      var z = e.target.closest('.bmedia');
      if (!z) return;
      e.preventDefault();
      z.classList.remove('over');
      var f = e.dataTransfer.files[0];
      if (f) upload(B.quiz.questions[+z.getAttribute('data-drop')], f);
    });
    $('bList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-file]');
      if (b) load(b.getAttribute('data-file'));
    });
    $('bTitle').addEventListener('input', function () {
      B.quiz.title = $('bTitle').value;
      changed();
    });
    $('bTitle').addEventListener('blur', function () {
      if (B.dirty) changed(true);
    });
    $('bDesc').addEventListener('input', function () {
      B.quiz.description = $('bDesc').value;
      changed();
    });
    $('bCredit').addEventListener('input', function () {
      B.quiz.credit = $('bCredit').value;
      changed();
    });
    $('bCreditUrl').addEventListener('input', function () {
      B.quiz.creditUrl = $('bCreditUrl').value;
      changed();
    });
    $('bShufQ').addEventListener('change', function () {
      B.quiz.shuffleQuestions = $('bShufQ').checked;
      changed();
    });
    $('bShufA').addEventListener('change', function () {
      B.quiz.shuffleAnswers = $('bShufA').checked;
      changed();
    });
    window.addEventListener('beforeunload', function (e) {
      if (B.dirty || B.saving || B.uploads) {
        save(true);
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    });
  });

  // The bottom bar while the builder is open
  function bar() {
    var ready = readyCount(),
      total = B.quiz ? B.quiz.questions.length : 0;
    var x;
    if (!B.quiz) x = "Pick a quiz" + (mode() === 'phone' ? '' : ' on the left') + " to change it, or make a new one.";else x = total + " question" + (total === 1 ? '' : 's') + ", " + ready + " ready. Changes save by themselves." + (total > ready ? ' Unfinished questions are skipped when you play.' : '') + (B.uploads ? " Uploading " + B.uploads + " file" + (B.uploads > 1 ? 's' : '') + "..." : '');
    return {
      tone: '',
      t: B.quiz ? "Quiz builder: " + (B.quiz.title || 'new quiz') : 'Quiz builder',
      x: x,
      label: 'Play this quiz',
      action: play,
      disabled: !B.file || !ready || B.uploads > 0
    };
  }
  return {
    get isOpen() {
      return B.open;
    },
    openBuilder: open,
    close: close,
    newQuiz: newQuiz,
    deleteQuiz: deleteQuiz,
    add: add,
    undoDelete: undoDelete,
    bar: bar,
    refresh: renderList,
    back: back
  };
}();
