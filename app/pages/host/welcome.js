// Host panel: hello from Reece, the first time the panel's opened, with one question: may the game say when it's played?
// What the game sends: S.sharing = { asked, on, updated } (see app/host/sharing.js). The switch is in Settings > About.
var helloOn = false;
function renderHello() {
  var h = S.sharing || { asked: true },
    was = helloOn;
  helloOn = !h.asked && between(); // never over a quiz
  show('hello', helloOn);
  if (helloOn && !was) {
    $('helloThanks').textContent = h.updated ? 'Thank you so much for updating I Knew That!' : 'Thank you so much for downloading I Knew That!';
    $('helloHead').textContent = h.updated ? 'Hello again!' : 'Welcome!';
    $('helloVersion').textContent = 'Version ' + S.version;
    $('hello').scrollTop = 0;
    try {
      $('helloBox').focus();
    } catch (e) {}
  }
  if (view === 'settings') $('shareSeg').querySelectorAll('button').forEach(function (b, i) {
    b.className = h.on === !i ? i ? 'sel' : 'on' : '';
  });
}
function answerHello(yes) {
  act('share', {
    on: yes
  });
  if (yes) toast('Thank you! Have a great time.');
}
