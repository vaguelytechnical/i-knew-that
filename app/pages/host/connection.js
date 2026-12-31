// Host panel: the link to the game (this device's id, name and key), messages, the menus and keyboard shortcuts.
// ---------- this phone or tablet: an id it keeps, its name, and its key for the host PIN ----------
var store = {
  get: function get(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  },
  set: function set(k, v) {
    try {
      if (v === null) localStorage.removeItem(k);else localStorage.setItem(k, v);
    } catch (e) {}
  }
};
var deviceId = store.get('buzzHostDevice');
if (!deviceId) {
  deviceId = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  store.set('buzzHostDevice', deviceId);
}
function guessName() {
  var ua = navigator.userAgent,
    touch = navigator.maxTouchPoints > 1;
  if (/iPad/.test(ua) || /Macintosh/.test(ua) && touch) return 'iPad';
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return (/SAMSUNG|SM-[A-Z]/.test(ua) ? 'Samsung ' : 'Android ') + (/Mobile/.test(ua) ? 'phone' : 'tablet');
  if (/CrOS/.test(ua)) return 'Chromebook';
  if (/Windows/.test(ua)) return touch ? 'Windows tablet' : 'Windows PC';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Linux/.test(ua)) return 'Linux PC';
  return 'Another device';
}
var deviceName = function deviceName() {
  return store.get('buzzHostName') || guessName();
};
var hostKey = function hostKey() {
  return store.get('buzzHostKey') || '';
};
var hello = function hello() {
  return {
    t: 'hello',
    role: 'host',
    device: deviceId,
    key: hostKey(),
    name: deviceName()
  };
};
function connect() {
  clearTimeout(retry);
  var me;
  try {
    me = ws = new WebSocket('ws://' + location.host);
  } catch (e) {
    retry = setTimeout(connect, 1500);
    return;
  }
  me.onopen = function () {
    if (ws !== me) return;
    lastMsg = Date.now();
    beat = 0;
    me.send(JSON.stringify(hello()));
  };
  me.onclose = function () {
    if (ws !== me) return;
    link(false);
    retry = setTimeout(connect, 1500);
  };
  me.onmessage = function (e) {
    if (ws !== me) return;
    lastMsg = Date.now();
    link(true);
    var m = JSON.parse(e.data);
    if (m.t === 'beat') {
      beat = m.b;
      return;
    }
    if (m.t === 'pressing') {
      pressing(m.who);
      return;
    }
    if (m.t === 'customList') {
      CUSTOM = m.list || [];
      if (S) {
        S.customQuizzes = CUSTOM;
        drawCustoms();
        if (window.Builder && Builder.isOpen) Builder.refresh();
      }
    }
    if (m.t === 'gate') {
      if (m.key) store.set('buzzHostKey', m.key);else showGate(m);
      return;
    }
    if (m.t === 'locked') return showLock(m);
    if (m.t === 'hostAsk') return showAsk(m);
    if (m.t === 'results') {
      RESULTS = m.list || [];
      return drawResults();
    }
    if (m.t === 'state') {
      mainWait = 0;
      if (S && S.version !== m.s.version) return updReload(m.s.version);
      var fresh = !S;
      if (!S || gateOn) hideGate();
      S = m.s;
      S.customQuizzes = CUSTOM;
      if (S.bomb && S.bomb.fuse) {
        bombEnd = Date.now() + S.bomb.fuse.left;
        bombTotal = S.bomb.fuse.total || 1;
      }
      if (S.mini && S.mini.goIn !== null) miniGoAt = Date.now() + S.mini.goIn;
      if (S.mini && S.mini.endIn != null) mashEnd = Date.now() + S.mini.endIn;
      if (S.mini && S.mini.memory) memEnd = Date.now() + S.mini.memory.inputEnd;
      if (S.timer) {
        timerEnd = Date.now() + S.timer.remaining;
        timerTotal = S.timer.total || 1;
      }
      if (S.buzzTest) T = S.buzzTest;
      render();
      renderTest();
      if (fresh) updDone();
    }
    if (m.t === 'msg') {
      toast(m.text, m.warn);
      if ($('presetMenu').classList.contains('open') && /preset|Loaded|Saved|handset|buzzer players/.test(m.text)) {
        $('presetMsg').textContent = m.text;
        $('presetMsg').className = m.warn ? '' : 'ok';
        $('presetMsg').style.display = 'block';
      }
    }
    if (m.t === 'unitSound') {
      unitSound = m;
      drawUnitSound();
    }
    if (m.t === 'buzzTest') {
      T = m.test;
      renderTest();
    }
    if (m.t === 'fx' && ['ping', 'join', 'buzz'].includes(m.kind) && S && ['lobby', 'intro', 'cover'].includes(S.phase)) buzz(m.slot);
  };
}
// ---------- the Wi-Fi dropping out ----------
// The game sends a heartbeat every second. If nothing comes for a few seconds the panel goes dark and stops sending, so
// presses can't pile up and all arrive at once when the Wi-Fi is back. Everything sent says which heartbeat was heard last,
// so the game ignores anything that got stuck on the way.
var beat = 0,
  linkOk = true,
  lostAt = 0,
  everOn = false;
function link(ok) {
  connState(ok);
  if (ok) everOn = true;
  if (ok === linkOk) return;
  linkOk = ok;
  lostAt = Date.now();
  show('linkLost', !ok && everOn);
  var upd = !ok && S && S.update && S.update.state === 'restarting';
  document.querySelector('#linkLost .ll1').textContent = upd ? 'Updating the game' : 'Wi-Fi connection lost';
  document.querySelector('#linkLost .ll2').textContent = upd ? 'The new version is starting...' : 'Hang on, reconnecting...';
  show('linkHelp', !upd);
  if (ok && everOn) toast('Connected again.');else {
    toggleMore(false);
    togglePresetMenu(false);
  }
  drawLost();
}
function drawLost() {
  if (!linkOk) $('linkSecs').textContent = Math.max(1, Math.round((Date.now() - lostAt) / 1000)) + " seconds";
}
function checkLink() {
  drawLost();
  var quiet = Date.now() - lastMsg;
  if (!ws || !everOn || document.hidden) return;
  if (quiet > 3500) link(false);
  if (quiet > 8000 && ws.readyState <= 1) {
    var old = ws;
    ws = null;
    lastMsg = Date.now() - 4000;
    try {
      old.close();
    } catch (e) {}
    connect();
  } // still nothing: a new connection
}
function connState(ok) {
  $('conn').textContent = ok ? 'Connected' : 'Reconnecting...';
  $('conn').className = ok ? 'ok' : 'bad';
}
// Phones and tablets put a page to sleep with the screen. When it comes back, check the link to the game straight away
// (it can look open but be dead), rather than waiting for the next change.
function wake() {
  if (document.hidden || document.webkitHidden) return;
  keepAwake();
  if (!ws || ws.readyState > 1) return connect();
  if (ws.readyState !== 1) return;
  var asked = Date.now(),
    was = ws;
  send(hello()); // the game answers with everything as it is now
  setTimeout(function () {
    if (ws === was && lastMsg < asked) {
      ws = null;
      try {
        was.close();
      } catch (e) {}
      link(false);
      connect();
    }
  }, 4000);
}
function send(o) {
  if (!ws || ws.readyState !== 1) return;
  if (beat) o.b = beat;
  ws.send(JSON.stringify(o));
}
// The presses that move the quiz on say which step they were for, so extra taps can't skip ahead (see server.js)
var STEPS = ['next', 'stop', 'skip', 'scores', 'skipScores', 'end', 'cover', 'start', 'practice', 'pause', 'resume'];
function act(a, arg) {
  if (!linkOk) return;
  var o = {
    t: 'action',
    a: a,
    arg: arg
  };
  if (S && STEPS.includes(a)) o.step = S.step;
  send(o);
}
var set = function set(s) {
  return act('settings', s);
};
// The big button: one press at a time. It waits for the game to answer (or a second) before it can be pressed again.
var mainWait = 0;
function main() {
  if ($('mainBtn').disabled || !mainAction || !linkOk || Date.now() < mainWait) return;
  mainWait = Date.now() + 1000;
  if (typeof mainAction === 'function') mainAction();else act(mainAction);
}
function toast(t, warn) {
  var el = $('toast');
  el.textContent = t;
  el.style.display = 'block';
  el.classList.toggle('warn', !!warn);
  clearTimeout(el._t);
  el._t = setTimeout(function () {
    el.style.display = 'none';
  }, warn ? 12000 : 6000);
}

// Started by start.js, once every part of the panel has loaded
function startConnection() {
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('webkitvisibilitychange', wake);
  addEventListener('pageshow', function (e) {
    if (e.persisted) wake();
  });
  setInterval(checkLink, 500);
  document.addEventListener('keydown', function (e) {
    var key = keyOf(e),
      tag = e.target.tagName;
    if (key === 'Escape') {
      if (T && T.on) act('buzzTest', {
        mode: 'close'
      });
      toggleMore(false);
      return goTo('quiz');
    }
    if (T && T.on) return; // no shortcuts during the buzzer test
    var typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || ['builder', 'results', 'settings'].includes(view) || gateOn || helloOn || $('askBox').classList.contains('open');
    if ((key === ' ' || key === 'Enter') && !typing && tag !== 'BUTTON') {
      e.preventDefault();
      main();
    } // (a focused button presses itself)
    if (key.toLowerCase() === 'p' && !typing && !e.repeat && S && ['intro', 'question', 'answering', 'reveal', 'scores', 'tiebreak'].includes(S.phase)) act('pause');
  });
}
