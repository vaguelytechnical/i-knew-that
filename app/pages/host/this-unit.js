// Host panel: the quiz box (Settings > This unit) and Settings > About.
// ---------- the quiz box (a PC that only runs the quiz: Settings > This unit) ----------
var UNIT_LABEL = {
  restart: 'Restart PC',
  shutdown: 'Shut down PC'
};
var unitArmed = null,
  unitArmTimer = null,
  unitSound = null;
// How big the audience display really is (the game is made for 1920 x 1080; other sizes work, but can look different)
function sizeText() {
  var z = S.screenSize;
  if (!z || !z.w) return '';
  var px = Math.round(z.w * z.dpr) + " x " + Math.round(z.h * z.dpr);
  var ok = Math.abs(z.w * z.dpr - 1920) < 2 && Math.abs(z.h * z.dpr - 1080) < 2 && z.dpr === 1;
  return "Audience display: <b>" + px + "</b>" + (z.dpr !== 1 ? " (zoomed " + Math.round(z.dpr * 100) + "%)" : '') + (ok ? '.' : ', <span class="bad">not 1920 x 1080</span>: some things may look squashed or cut off.');
}
// Settings > About: the version, and everyone the game uses work from (the full list is CREDITS.md in the game folder)
function renderAbout() {
  var st = sizeText();
  html($('projSize'), st + (st.includes('not 1920') && !S.appliance ? ' Click the audience display once to make it full screen.' : ''));
  $('aboutVersion').textContent = S.version ? 'version ' + S.version : '';
  var c = S.credits || {
    questions: [],
    sounds: []
  };
  var key = JSON.stringify(c);
  if ($('aboutCredits')._k === key) return;
  $('aboutCredits')._k = key;
  html($('aboutCredits'), "<b>Questions:</b> " + c.questions.map(esc).join(', ') + "." + (c.sounds.length ? "<br><b>Music and sounds:</b> " + c.sounds.map(esc).join(' ') : '') + '<br><b>Fonts:</b> Fredoka by Hafontia, Lilita One by Juan Montoreano and Baloo 2 by Ek Type (SIL Open Font License).' + '<br>Everyone is credited in full in <b>CREDITS.md</b> in the game folder.');
}
function renderUnit() {
  renderAbout();
  var ap = S.appliance;
  show('unitBox', !!ap);
  show('projBox', !ap);
  if (!ap) return;
  ['restart', 'shutdown'].forEach(function (k) {
    $(k === 'restart' ? 'unitRestart' : 'unitOff').textContent = unitArmed === k ? 'Tap again to ' + UNIT_LABEL[k].replace(' PC', '').toLowerCase() : UNIT_LABEL[k];
  });
  var addr = esc((S.padUrl || '').replace(/^http:\/\//, '').replace(/\/pad$/, ''));
  var wst = ap.wifiStatus; // the stick's own Wi-Fi: on (name and password), starting, or a problem with the adapter
  var wifi = ap.wifi === 'hotspot' ? wst && !wst.ok ? "<span class=\"bad\">" + esc(wst.text) + "</span> " : "Wi-Fi: <b>" + esc(ap.wifiName || 'the stick\'s own') + "</b>" + (ap.wifiPass ? ", password <b>" + esc(ap.wifiPass) + "</b>" : '') + ". " : ap.wifi === 'router' ? 'Wi-Fi comes from the travel router. ' : '';
  var note = wifi + ("Host panel: <b>" + addr + "</b>.") + (sizeText() ? ' ' + sizeText() : '');
  html($('unitNote'), note);
  show('unitWifi', ap.wifi === 'hotspot');
  show('unitWifiNew', ap.wifi === 'hotspot' && ap.wifiName === 'Buzz Quiz'); // the game's old name
  // fill the boxes with the current Wi-Fi, unless the host is typing in them
  var typing = [$('unitWifiName'), $('unitWifiPass')].includes(document.activeElement);
  if (!typing && $('unitWifiName')._was !== ap.wifiName + '\n' + ap.wifiPass) {
    $('unitWifiName')._was = ap.wifiName + '\n' + ap.wifiPass;
    $('unitWifiName').value = ap.wifiName || '';
    $('unitWifiPass').value = ap.wifiPass || '';
  }
}
function unitWifiSet() {
  var name = $('unitWifiName').value.trim(),
    pass = $('unitWifiPass').value;
  if (!name) return toast('Type a Wi-Fi name.');
  if (pass.length < 8) return toast('The password needs 8 or more characters.');
  act('unit', {
    do: 'wifi',
    name: name,
    pass: pass
  });
}
// The Wi-Fi still has the game's old name: change it, and keep the password
function unitWifiRename() {
  act('unit', {
    do: 'wifi',
    name: 'I Knew That!',
    pass: S.appliance.wifiPass || ''
  });
}
function unitAsk() {
  if (S && S.appliance) act('unit', {
    do: 'sound'
  });
}
function drawUnitSound() {
  var u = unitSound,
    sel = $('unitOut');
  if (!u || u.error || !u.outputs || !u.outputs.length) {
    sel.innerHTML = "<option>" + (u && u.outputs && !u.outputs.length ? 'No sound outputs found' : 'Checking...') + "</option>";
    sel.disabled = true;
    $('unitVolNum').textContent = '';
    $('unitSoundNote').textContent = u && u.error ? u.error : '';
    return;
  }
  sel.disabled = false;
  var twice = function twice(l) {
    return u.outputs.filter(function (o) {
      return o.label === l;
    }).length > 1;
  }; // two of a kind: say which
  sel.innerHTML = u.outputs.map(function (o) {
    return "<option value=\"" + esc(o.name) + "\"" + (o.name === u.current ? ' selected' : '') + ">" + esc(o.label) + (twice(o.label) && o.label !== o.detail ? " - " + esc(o.detail) : '') + "</option>";
  }).join('');
  $('unitVolNum').textContent = u.volume == null ? '' : u.muted ? 'muted' : u.volume + '%';
  $('unitSoundNote').textContent = 'Audience display: its own speakers, through the video cable. Speaker socket: speakers plugged into the PC.';
}
function unitVol(d) {
  if (unitSound && unitSound.volume != null) act('unit', {
    do: 'volume',
    value: unitSound.volume + d
  });
}
function unitUpdate(input) {
  var f = input.files[0];
  input.value = '';
  if (!f) return;
  var out = $('unitUpd');
  out.textContent = "Sending " + f.name + "...";
  var x = new XMLHttpRequest();
  x.open('POST', '/api/update');
  x.setRequestHeader('Content-Type', 'application/zip');
  x.setRequestHeader('X-Host-Key', hostKey());
  x.upload.onprogress = function (e) {
    if (e.lengthComputable) out.textContent = "Sending " + f.name + ": " + Math.round(e.loaded / e.total * 100) + "%";
  };
  x.upload.onload = function () {
    out.textContent = 'Installing...';
  };
  x.onload = function () {
    var j = {};
    try {
      j = JSON.parse(x.responseText);
    } catch (e) {}
    if (x.status !== 200) {
      out.textContent = j.error || 'The update didn\'t install.';
      return;
    }
    out.textContent = "Installed " + j.files + " file" + (j.files === 1 ? '' : 's') + "." + (j.restart ? ' The game is restarting: this page reloads in a few seconds.' : j.pages ? ' Reloading...' : '');
    if (j.restart || j.pages) setTimeout(function () {
      return location.reload();
    }, j.restart ? 7000 : 2500);
  };
  x.onerror = function () {
    out.textContent = 'The upload stopped. Check the Wi-Fi and try again.';
  };
  x.send(f);
}
function unitPower(k) {
  clearTimeout(unitArmTimer);
  if (unitArmed === k) {
    unitArmed = null;
    act('unit', {
      do: k
    });
  } else {
    unitArmed = k;
    unitArmTimer = setTimeout(function () {
      unitArmed = null;
      renderUnit();
    }, 4000);
  }
  renderUnit();
}
