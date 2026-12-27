// Host panel: the host PIN, and one host at a time (Settings > Host control).
// ---------- the host PIN, and one host at a time ----------
// The game asks for the PIN (need: 'pin', or 'choose' the very first time), or says another phone or tablet is the host.
var gateOn = false,
  lockInfo = null,
  lockTimer = 0;
function gate(which) {
  gateOn = true;
  S = null; // nothing of the game shows behind it
  show('gate', true);
  show('gPin', which === 'pin');
  show('gLock', which === 'lock');
  toggleMore(false);
  togglePresetMenu(false);
  showAsk({
    done: true
  });
}
function hideGate() {
  gateOn = false;
  lockInfo = null;
  clearInterval(lockTimer);
  show('gate', false);
}
function showGate(m) {
  var choose = m.need === 'choose';
  gate('pin');
  $('gPin').classList.toggle('choose', choose);
  $('gPinHead').textContent = choose ? 'Choose a host PIN' : 'Type the host PIN';
  $('gPinNote').textContent = choose ? 'This is the first time the host panel has been opened. Choose 4 to 8 numbers: phones and tablets need them to control the quiz, so players can\'t. This phone or tablet remembers it.' : 'Only the host can control the quiz. Type the PIN once and this phone or tablet remembers it.';
  $('gPinBtn').textContent = choose ? 'Save PIN' : 'Unlock';
  $('gPinErr').textContent = m.wait ? "Too many wrong PINs. Try again in " + m.wait + " seconds." : m.wrong ? 'That\'s not the PIN. Try again.' : m.bad ? 'The PIN needs 4 to 8 numbers.' : '';
  $('gPinErr').className = m.wait || m.wrong || m.bad ? 'err' : 'err';
  $('gPinIn').value = '';
  if (!touchy) try {
    $('gPinIn').focus();
  } catch (e) {}
}
function sendPin() {
  var pin = $('gPinIn').value.replace(/\D/g, '');
  if (pin.length < 4) {
    $('gPinErr').textContent = 'The PIN needs 4 to 8 numbers.';
    return;
  }
  $('gPinErr').textContent = '';
  send({
    t: 'pin',
    pin: pin
  });
}
function showLock(m) {
  lockInfo = m;
  lockInfo.got = Date.now();
  gate('lock');
  drawLock();
  clearInterval(lockTimer);
  if (m.asking) lockTimer = setInterval(drawLock, 1000);
}
function drawLock() {
  var m = lockInfo;
  if (!m) return;
  var left = Math.max(0, m.left - Math.floor((Date.now() - m.got) / 1000));
  $('gLockNote').textContent = m.note || '';
  if (!m.holder) {
    $('gLockHead').textContent = 'Nobody is the host';
    $('gLockText').textContent = 'Take control to run the quiz from this phone or tablet.';
    $('gLockBtn').textContent = 'Take control';
    $('gLockBtn').disabled = false;
  } else if (!m.here) {
    $('gLockHead').textContent = m.holder + " was the host";
    $('gLockText').textContent = m.holder + " has disconnected (switched off, asleep, or out of the Wi-Fi). Take control to run the quiz from here instead.";
    $('gLockBtn').textContent = 'Take control';
    $('gLockBtn').disabled = false;
  } else if (m.asking) {
    $('gLockHead').textContent = "Asking " + m.holder + "...";
    $('gLockText').textContent = m.holder + " can hand over or keep control. If nobody answers, you take over in " + left + " second" + (left === 1 ? '' : 's') + ".";
    $('gLockBtn').textContent = 'Waiting for an answer';
    $('gLockBtn').disabled = true;
  } else {
    $('gLockHead').textContent = m.holder + " is the host";
    $('gLockText').textContent = "Only one phone or tablet controls the quiz at a time. Ask to take over: " + m.holder + " gets 30 seconds to hand over or say no, and if nobody answers, it's yours.";
    $('gLockBtn').textContent = 'Ask to take over';
    $('gLockBtn').disabled = false;
  }
}
function askHost() {
  send({
    t: 'hostAsk'
  });
  $('gLockBtn').disabled = true;
}
// The host: someone else wants control
var askInfo = null,
  askTimer = 0;
function showAsk(m) {
  clearInterval(askTimer);
  if (m.done) {
    askInfo = null;
    $('askBox').classList.remove('open');
    $('askShade').classList.remove('open');
    return;
  }
  askInfo = {
    name: m.name,
    until: Date.now() + m.secs * 1000
  };
  $('askBox').classList.add('open');
  $('askShade').classList.add('open');
  if (navigator.vibrate) try {
    navigator.vibrate([200, 100, 200]);
  } catch (e) {}
  drawAsk();
  askTimer = setInterval(drawAsk, 1000);
}
function drawAsk() {
  if (!askInfo) return;
  var left = Math.max(0, Math.ceil((askInfo.until - Date.now()) / 1000));
  $('askHead').textContent = askInfo.name + " wants to be the host";
  $('askText').textContent = "Hand over control of the quiz, or keep it? If you don't answer, it hands over in " + left + " second" + (left === 1 ? '' : 's') + ".";
}
function answerAsk(yes) {
  send({
    t: 'hostAnswer',
    yes: yes
  });
  showAsk({
    done: true
  });
}
// Settings > Host control
function renderHostBox() {
  var h = S.hostControl || {
    waiting: []
  };
  $('hostNote').innerHTML = "<b>" + esc(deviceName()) + "</b> (this one) is the host. Only one phone or tablet controls the quiz at a time: others that know the PIN can ask to take over.";
  if (document.activeElement !== $('hostNameIn')) $('hostNameIn').value = deviceName();
  html($('hostWaiting'), h.waiting.length ? h.waiting.map(function (w) {
    return "<div class=\"hw\"><b>" + esc(w.name) + "</b><button class=\"small\" data-to=\"" + esc(w.device) + "\">Hand over</button></div>";
  }).join('') : '<div class="note" style="margin:0">Open the host panel on the other phone or tablet and type the PIN: it shows up here.</div>');
  $('hostPinLabel').textContent = h.pinSet ? 'Change the host PIN' : 'Choose a host PIN';
  $('hostPinNote').textContent = h.pinSet ? 'Phones and tablets type it once. Forgotten it? Delete data/host.json in the game folder (on the quiz stick: buzz-quiz\\data\\host.json) and choose a new one.' : 'No PIN yet: choose one so other phones and tablets can be the host. (The PC that runs the game never needs it.)';
}
function saveHostName() {
  var name = $('hostNameIn').value.replace(/\s+/g, ' ').trim().slice(0, 30);
  store.set('buzzHostName', name && name !== guessName() ? name : null);
  act('hostName', {
    name: deviceName()
  });
  $('hostNameIn').blur();
}
function changePin() {
  var pin = $('hostPinIn').value.replace(/\D/g, '');
  if (pin.length < 4 || pin.length > 8) return toast('The PIN needs 4 to 8 numbers.', true);
  act('hostPin', {
    pin: pin
  });
  $('hostPinIn').value = '';
  $('hostPinIn').blur();
}

// Started by start.js, once every part of the panel has loaded
function startPin() {
  $('hostWaiting').addEventListener('click', function (e) {
    var b = e.target.closest('[data-to]');
    if (b) act('hostPass', {
      to: b.getAttribute('data-to')
    });
  });
}
