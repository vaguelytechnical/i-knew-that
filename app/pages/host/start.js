// Host panel: starts it, once every part has loaded (index.html loads this file last).
// Each part's start function adds its buttons' handlers and timers, in the order of the files.
startConnection();
startAreas();
startLayout();
startPlayers();
startSettings();
startKeepAwake();
startPin();
startResults();
startQuestions();
startPresets();
startMiniGames();
startBottomBar();
arrange();
connect();

// For filming: open the panel with ?clicks on the end of its address (.../host?clicks) and every click or tap shows a
// ring, and the mouse pointer is a big yellow one. Without it, nothing changes.
if (/[?&]clicks\b/.test(location.search)) {
  var ringAt = function ringAt(x, y) {
    var r = document.createElement('div'),
      t0 = Date.now();
    r.style.cssText = "position:fixed;left:" + (x - 45) + "px;top:" + (y - 45) + "px;width:90px;height:90px;box-sizing:border-box;border-radius:50%;border:7px solid #ff2a2a;background:rgba(255,214,10,.45);pointer-events:none;z-index:99999";
    document.body.appendChild(r);
    var tick = setInterval(function () {
      // shrinks onto the spot, stays a moment, then fades
      var t = Date.now() - t0,
        size = 1.25 - .5 * Math.min(1, t / 180);
      r.style.webkitTransform = r.style.transform = "scale(" + size + ")";
      r.style.opacity = t < 550 ? 1 : Math.max(0, 1 - (t - 550) / 300);
      if (t > 850) {
        clearInterval(tick);
        r.parentNode.removeChild(r);
      }
    }, 16);
  };
  // The big pointer is part of the page, so whatever is filming the window sees it. The real one is hidden over the page.
  var css = document.createElement('style'),
    arrow = document.createElement('div');
  css.textContent = 'html.bigmouse, html.bigmouse * { cursor:none !important; }';
  document.head.appendChild(css);
  arrow.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:64px;margin:-3px 0 0 -3px;pointer-events:none;z-index:100000;display:none';
  arrow.innerHTML = '<svg width="44" height="64" viewBox="0 0 44 64"><path d="M3 3 L3 50 L14 40 L21.5 58 L30.5 54 L23 37 L38 36 Z" fill="#ffd60a" stroke="#000" stroke-width="4" stroke-linejoin="round"/></svg>';
  document.body.appendChild(arrow);
  var mouse = function mouse(on) {
    arrow.style.display = on ? 'block' : 'none';
    document.documentElement.className = on ? 'bigmouse' : '';
  };
  var touched = 0;
  document.addEventListener('mousemove', function (e) {
    if (Date.now() - touched < 1000) return;
    arrow.style.left = e.clientX + 'px';
    arrow.style.top = e.clientY + 'px';
    if (arrow.style.display === 'none') mouse(true);
  }, true);
  document.addEventListener('mouseout', function (e) {
    if (!e.relatedTarget) mouse(false);
  }, true);
  document.addEventListener('touchstart', function (e) {
    touched = Date.now();
    mouse(false);
    var p = e.changedTouches[0];
    ringAt(p.clientX, p.clientY);
  }, true);
  document.addEventListener('mousedown', function (e) {
    if (Date.now() - touched > 1000) ringAt(e.clientX, e.clientY);
  }, true);
}
