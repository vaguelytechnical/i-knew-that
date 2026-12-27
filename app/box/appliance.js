// The quiz stick (see the alpine-stick folder): a USB stick that turns a PC into a box that only
// runs the quiz. It starts the game at power-on, shows the audience display full screen and makes its own Wi-Fi.
// With no keyboard or desktop, the host panel's Settings > This unit does the rest: restart the audience display
// screen, restart or shut down the PC, choose where the sound comes out and how loud, and install updates
// from a zip file. Only switched on when the stick's start-up service sets BUZZ_APPLIANCE=1 on Linux.
// The game runs from memory; /etc/buzz-quiz/save copies changes back to the stick.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const { ROOT, DATA } = require('../paths');
const ON = !!process.env.BUZZ_APPLIANCE && process.platform === 'linux';
const DRY = !!process.env.BUZZ_APPLIANCE_DRYRUN;          // testing: print restart/shut down instead of doing it
const PACTL = process.env.BUZZ_PACTL || 'pactl';
const MAX_UPDATE = 2 * 1024 * 1024 * 1024;                // 2 GB (quiz packs with pictures and music)
// Top folders of the game. A zip whose only top folder is one of these is used as it is; a zip of the
// whole game folder (one top folder called anything else) is unpacked from inside that folder.
const GAME_FOLDERS = ['app', 'quizzes', 'players', 'sounds', 'themes', 'alpine-stick', 'custom-quizzes', 'graphics'];
const RENAMED = { 'custom-quizzes': 'quizzes', graphics: 'themes' };        // zips made for older versions
const ALPINE = fs.existsSync('/etc/alpine-release');
const SAVE = '/etc/buzz-quiz/save';                       // copies the game from memory back to the stick
// Restart and shut down: doas on the Alpine stick, sudo + systemctl on a Debian-style install
const POWER = ALPINE ? { restart: ['doas', ['-n', '/sbin/reboot']], shutdown: ['doas', ['-n', '/sbin/poweroff']] }
  : { restart: ['sudo', ['-n', '/usr/bin/systemctl', 'reboot']], shutdown: ['sudo', ['-n', '/usr/bin/systemctl', 'poweroff']] };
const NEVER = ['node_modules', 'data', '.git'];           // an update never touches these

// The Wi-Fi the stick makes (data/appliance.json). The password is shown on the host panel and, with phone
// controllers on, on the audience display: everyone who can see it is in the room, and players need it to join.
const INFO_FILE = path.join(DATA, 'appliance.json');
const info = { wifi: 'none', wifiName: '', wifiPass: '' };
function loadInfo() {
  try {
    const a = JSON.parse(fs.readFileSync(INFO_FILE, 'utf8').replace(/^\uFEFF/, ''));
    info.wifi = a.wifi || 'none'; info.wifiName = a.wifiName || ''; info.wifiPass = a.wifiPass || '';
  } catch (e) {}
}
function saveInfo() {
  try { fs.writeFileSync(INFO_FILE, JSON.stringify({ wifi: info.wifi, wifiName: info.wifiName, wifiPass: info.wifiPass, address: '192.168.4.1' }, null, 2)); } catch (e) {}
}

if (ON) loadInfo();
// The PC's own Wi-Fi (the stick's hotspot): is there an adapter, and is it working? Checked every few seconds
// and shown on the audience display and the host panel, so a problem can be seen without a screen and
// keyboard on the PC. /etc/buzz-quiz/wifi-watch (run as root) writes how it's going to /run/buzz-wifi/state.
// BUZZ_SYS (testing) reads a pretend /sys and /run from another folder.
const SYS = process.env.BUZZ_SYS || '';
info.wifiStatus = null;                                   // { ok, text }, only when the PC makes its own Wi-Fi
let onChange = null;                                      // the server re-sends the state when the text changes
const readText = f => { try { return fs.readFileSync(f, 'utf8').trim(); } catch (e) { return ''; } };
function wifiStatus() {
  if (info.wifi !== 'hotspot') return null;
  const state = (/^state=(\w+)/m.exec(readText(SYS + '/run/buzz-wifi/state')) || [])[1] || '';
  if (!fs.existsSync(SYS + '/sys/class/net/wlan0') || state === 'none') return { ok: false, text: 'Wi-Fi: no adapter found. Plug one in.' };
  if (state === 'on') return { ok: true, text: `Wi-Fi: ${info.wifiName || 'I Knew That!'}${info.wifiPass ? `, password ${info.wifiPass}` : ''}` };
  if (state === 'failed') return { ok: false, text: 'Wi-Fi: adapter didn\'t start. Try another socket.' };
  return { ok: false, text: 'Wi-Fi: starting\u2026' };
}
function checkWifi() {
  const w = wifiStatus(), was = info.wifiStatus;
  info.wifiStatus = w;
  if (JSON.stringify(was) !== JSON.stringify(w)) onChange && onChange();
}
if (ON) { checkWifi(); setInterval(checkWifi, 5000).unref(); }

// Watchdog for the audience display. If the stick's own full-screen browser hasn't connected to the game for
// 2 minutes (say it opened just as the Wi-Fi adapter started, and was left on a blank white page), reopen it.
// Then wait at least 3 minutes before trying again. connected() says whether it's connected right now.
function watchScreen(connected) {
  if (!ON) return;
  let seen = Date.now(), tried = 0;
  setInterval(() => {
    const now = Date.now();
    if (connected()) { seen = now; return; }
    if (now - seen < 120000 || now - tried < 180000) return;
    tried = now;
    console.log('  The audience display hasn\'t connected for 2 minutes: reopening it');
    run('pkill', ['-f', 'buzz-projector'], () => {});
  }, 10000).unref();
}

function run(cmd, args, cb) {
  if (DRY && (cmd === 'sudo' || cmd === 'doas' || cmd === 'pkill')) { console.log('  (dry run)', cmd, args.join(' ')); return cb && cb(null, ''); }
  execFile(cmd, args, { timeout: 15000, maxBuffer: 16 * 1024 * 1024 }, (err, out, errOut) =>
    cb && cb(err ? new Error(String(errOut || '').trim() || err.message) : null, String(out || '')));
}

// ---- sound: which output (audience display through the video cable, or the PC's speaker socket) and volume ----
function friendly(desc) {
  if (/macrosilicon|ms91\d\d|usb.?display|usb.?(to.?)?hdmi/i.test(desc)) return 'Audience display (USB adapter)';
  if (/hdmi|displayport|\bdp\b|digital/i.test(desc)) return 'Audience display';
  if (/usb/i.test(desc)) return 'USB speaker or sound card';
  if (/bluetooth|bluez/i.test(desc)) return 'Bluetooth speaker';
  if (/analog|headphone|line.?out|speaker/i.test(desc)) return 'Speaker socket on the PC';
  return desc;
}
function sound(cb) {
  run(PACTL, ['-f', 'json', 'list', 'sinks'], (err, out) => {
    if (err) return cb({ error: 'The sound system isn\'t ready yet. Try again in a moment.' });
    let sinks = [];
    try { sinks = JSON.parse(out); } catch (e) { return cb({ error: 'Couldn\'t read the sound outputs.' }); }
    run(PACTL, ['get-default-sink'], (e2, def) => {
      const current = String(def || '').trim();
      const cur = sinks.find(s => s.name === current);
      let volume = null;
      if (cur && cur.volume) { const ch = Object.values(cur.volume)[0]; if (ch) volume = parseInt(ch.value_percent, 10); }
      cb({
        outputs: sinks.map(s => ({ name: s.name, label: friendly(s.description || s.name), detail: s.description || s.name })),
        current, volume: Number.isFinite(volume) ? volume : null, muted: !!(cur && cur.mute),
      });
    });
  });
}

// Host panel buttons. tell(text) shows a message on that host panel; reply(msg) sends it data;
// changed() tells every screen that the stick's details changed (the Wi-Fi name, say).
function action(arg, tell, reply, changed) {
  const what = String((arg && arg.do) || '');
  if (!ON) return tell('These buttons only work on the quiz stick (see the alpine-stick folder).');
  if (what === 'reload') {
    tell('Restarting the audience display...');
    run('pkill', ['-f', 'buzz-projector'], () => {});            // the kiosk script opens it again straight away
  } else if (what === 'restart' || what === 'shutdown') {
    tell(what === 'restart' ? 'Restarting the PC. The game comes back by itself in about a minute.' : 'Shutting down the PC. Press its power button to start it again.');
    console.log(`  Host asked to ${what === 'restart' ? 'restart' : 'shut down'} the PC`);
    const [cmd, args] = POWER[what];
    setTimeout(() => run(cmd, args, err => err && tell('The PC said no: ' + err.message)), 600);
  } else if (what === 'sound') {
    sound(r => reply({ t: 'unitSound', ...r }));
  } else if (what === 'output') {
    sound(r => {
      const name = String(arg.name || '');
      if (!r.outputs || !r.outputs.some(o => o.name === name)) return reply({ t: 'unitSound', ...r });
      run(PACTL, ['set-default-sink', name], err => { if (err) tell('Couldn\'t change the sound output: ' + err.message); sound(x => reply({ t: 'unitSound', ...x })); });
    });
  } else if (what === 'wifi') {
    const name = String(arg.name || '').trim(), pass = String(arg.pass || '');
    if (info.wifi !== 'hotspot') return tell('This PC isn\'t making its own Wi-Fi.');
    if (!name || name.length > 32) return tell('The Wi-Fi name must be 1 to 32 letters.');
    if (pass.length < 8 || pass.length > 63) return tell('The Wi-Fi password must be 8 to 63 characters.');
    if (/[\x00-\x1f\x7f]/.test(name + pass)) return tell('Letters, numbers and symbols only, please.');
    run('doas', ['-n', '/etc/buzz-quiz/set-wifi', name, pass], err => {
      if (err) return tell('Couldn\'t change the Wi-Fi: ' + err.message);
      info.wifiName = name; info.wifiPass = pass;
      saveInfo();
      tell(`Wi-Fi changed to "${name}". It restarts in a few seconds: join it again with the new password.`);
      changed && changed();
    });
  } else if (what === 'volume') {
    const v = Math.max(0, Math.min(100, Math.round(Number(arg.value) || 0)));
    run(PACTL, ['set-sink-mute', '@DEFAULT_SINK@', '0'], () =>
      run(PACTL, ['set-sink-volume', '@DEFAULT_SINK@', v + '%'], err => { if (err) tell('Couldn\'t change the volume: ' + err.message); sound(x => reply({ t: 'unitSound', ...x })); }));
  }
}

// ---- updates: POST a zip to /api/update. It's unpacked over the game folder (never node_modules or data).
// Quiz packs work too: a zip of quizzes/... adds those quizzes. ----
function handleHttp(req, res, url, done) {
  if (url.pathname !== '/api/update') return false;
  const reply = (code, o) => { if (!res.headersSent) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); } };
  if (req.method !== 'POST') { reply(405, { error: 'Send the zip with POST.' }); return true; }
  if (!ON) { req.resume(); reply(400, { error: 'Updating from a zip only works on the quiz stick.' }); return true; }
  const tmp = path.join(DATA, 'update');
  const clean = () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} };
  clean(); fs.mkdirSync(tmp, { recursive: true });
  const zip = path.join(tmp, 'update.zip');
  const out = fs.createWriteStream(zip);
  let size = 0, failed = false;
  const fail = (code, msg) => { if (failed) return; failed = true; out.destroy(); clean(); reply(code, { error: msg }); };
  req.on('data', c => { size += c.length; if (size > MAX_UPDATE) { fail(413, 'That zip is too big (2 GB at most).'); req.destroy(); } });
  req.on('aborted', () => fail(400, 'The upload was interrupted.'));
  out.on('error', e => fail(500, 'Couldn\'t save the zip: ' + e.message));
  out.on('finish', () => {
    if (failed) return;
    install(zip, tmp, (err, summary) => {
      clean();
      if (err) return reply(400, { error: err.message });
      reply(200, summary);
      done && done(summary);
    });
  });
  req.pipe(out);
  return true;
}

function install(zip, tmp, cb) {
  run('unzip', ['-Z1', zip], (err, list) => {
    if (err) return cb(new Error('That isn\'t a zip file the box can open.'));
    const names = list.split('\n').map(s => s.trim()).filter(Boolean);
    if (!names.length) return cb(new Error('The zip is empty.'));
    if (names.some(n => n.startsWith('/') || /^[a-z]:/i.test(n) || n.split(/[\\/]/).includes('..'))) return cb(new Error('The zip points outside the game folder, so nothing was installed.'));
    const ex = path.join(tmp, 'files');
    run('unzip', ['-q', '-o', zip, '-d', ex], err2 => {
      if (err2) return cb(new Error('Couldn\'t unpack the zip: ' + err2.message));
      let base = ex;
      const top = fs.readdirSync(ex).filter(n => n !== '__MACOSX');
      if (top.length === 1 && !GAME_FOLDERS.includes(top[0]) && fs.statSync(path.join(ex, top[0])).isDirectory()) base = path.join(ex, top[0]);
      let files = 0;
      const changed = new Set();
      try {
        for (const name of fs.readdirSync(base)) {
          if (NEVER.includes(name) || name === '__MACOSX') continue;
          const to = RENAMED[name] || name;
          changed.add(to);
          fs.cpSync(path.join(base, name), path.join(ROOT, to), {
            recursive: true, force: true,
            filter: src => { const st = fs.lstatSync(src); if (st.isSymbolicLink()) return false; if (st.isFile()) files++; return true; },
          });
        }
      } catch (e) { return cb(new Error('Couldn\'t copy the files: ' + e.message)); }
      if (!files) return cb(new Error('Nothing in the zip to install.'));
      const restart = ['server.js', 'app', 'package.json'].some(n => changed.has(n));
      const pages = restart || changed.has('themes');
      cb(null, { files, restart, pages, folders: [...changed] });
    });
  });
}

// After an update: save it to the stick, reopen the audience display (new pages), and restart the game if its
// code changed (the stick's start-up service starts it again by itself).
function afterUpdate(summary, log) {
  log(`  Update installed: ${summary.files} files (${summary.folders.join(', ')})`);
  const next = () => {
    if (summary.pages) run('pkill', ['-f', 'buzz-projector'], () => {});
    if (summary.restart) setTimeout(() => { log('  Restarting the game for the update...'); process.exit(0); }, 1500);
  };
  // On the stick, save the update from memory to the stick straight away, before anything restarts
  if (ALPINE && fs.existsSync(SAVE)) run('doas', ['-n', SAVE], err => { if (err) log('  Saving the update to the stick failed: ' + err.message); next(); });
  else next();
}

module.exports = { ON, info, action, handleHttp, afterUpdate, watchScreen, set onChange(f) { onChange = f; } };
