// Old browsers (Android 4.4 tablets, Chrome 28 to 40, iOS 8): add the few newer helpers this page uses. Plain old JavaScript.
(function () {
  function add(obj, name, fn) { if (obj && !obj[name]) { try { Object.defineProperty(obj, name, { value: fn, configurable: true, writable: true }); } catch (e) { obj[name] = fn; } } }
  add(Array.prototype, 'find', function (f, t) { for (var i = 0; i < this.length; i++) if (f.call(t, this[i], i, this)) return this[i]; });
  add(Array.prototype, 'findIndex', function (f, t) { for (var i = 0; i < this.length; i++) if (f.call(t, this[i], i, this)) return i; return -1; });
  add(Array.prototype, 'includes', function (v) { for (var i = 0; i < this.length; i++) if (this[i] === v || (v !== v && this[i] !== this[i])) return true; return false; });
  add(String.prototype, 'includes', function (s, from) { return this.indexOf(s, from || 0) !== -1; });
  add(String.prototype, 'startsWith', function (s, from) { from = from || 0; return this.substr(from, s.length) === s; });
  var E = window.Element && Element.prototype;
  add(E, 'matches', E && (E.webkitMatchesSelector || E.mozMatchesSelector || E.msMatchesSelector));
  add(E, 'closest', function (sel) { var el = this; while (el && el.nodeType === 1) { if (el.matches(sel)) return el; el = el.parentNode; } return null; });
  add(E, 'remove', function () { if (this.parentNode) this.parentNode.removeChild(this); });
  if (window.NodeList) add(NodeList.prototype, 'forEach', Array.prototype.forEach);
  // classList.toggle(name, on): old browsers ignore the second part
  var d = document.createElement('div');
  if (d.classList) {
    d.classList.toggle('x', false);
    if (d.classList.contains('x')) {
      var toggle = DOMTokenList.prototype.toggle;
      DOMTokenList.prototype.toggle = function (c, on) { if (arguments.length > 1) { if (on) this.add(c); else this.remove(c); return !!on; } return toggle.call(this, c); };
    }
  }
  if (!window.requestAnimationFrame) window.requestAnimationFrame = window.webkitRequestAnimationFrame || function (f) { return setTimeout(f, 16); };
})();
