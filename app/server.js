// I Knew That! server: serves the audience display (/screen), the host panel (/host) and the phone buzzer (/pad),
// keeps everyone in sync over WebSocket, and talks to the Buzz buzzers.
require('./upgrade').run();                                // files from older versions go to this version's places first
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec, spawn, execSync } = require('child_process');
const { WebSocketServer } = require('ws');
let QRCode = null; try { QRCode = require('qrcode'); } catch (e) { console.log('  (QR code library missing - run npm install. Phones can still type the address.)'); }
const { Game, MAX_PLAYERS } = require('./game/quiz');
const { Buzzers } = require('./buzzers/buzzers');
const questions = require('./questions/questions');
const quizFiles = require('./questions/quiz-files');
const appliance = require('./box/appliance');
const sounds = require('./sound-and-looks/sounds');
const themes = require('./sound-and-looks/themes');
const hostLock = require('./host/pin');
const results = require('./host/results');
const updates = require('./host/updates');
const sharing = require('./host/sharing');
const { PAGES, DATA } = require('./paths');
const VERSION = (() => { try { return require('../package.json').version; } catch (e) { return ''; } })();
appliance.onChange = () => broadcast();                  // the Wi-Fi status on the audience display

const PORT = +process.env.PORT || 3000;
const game = new Game();
// Remember settings and volume between runs
const SETTINGS_FILE = path.join(DATA, 'settings.json');
try { game.restore(JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'))); } catch (e) {}
let savedJson = '', saveTimer = null;
game.on('change', () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const json = JSON.stringify({ settings: game.settings, volume: game.volume });
    if (json === savedJson) return;
    try { fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true }); fs.writeFileSync(SETTINGS_FILE, json); savedJson = json; } catch (e) {}
  }, 500);
});
const buzzers = new Buzzers();
const presets = require('./host/presets')({ game, buzzers, sounds, maxPlayers: MAX_PLAYERS });

// The address phones and tablets use to reach this PC. Checked every few seconds, because on the
// The quiz stick's hotspot or a travel router can come up after the game starts.
// BUZZ_PREFER_IP (set by the box) is the hotspot's own address, shown whenever it's there.
const PREFER_IP = process.env.BUZZ_PREFER_IP || '';
function lanIp() {
  const rank = (name, a) => {
    if (/^169\.254\./.test(a)) return -1;                                       // no network yet
    if (PREFER_IP && a === PREFER_IP) return 6;
    if (/vEthernet|VirtualBox|VMware|Hyper-V|WSL|Loopback|Bluetooth|Tailscale|ZeroTier|docker|virbr/i.test(name)) return 0;
    if (/^192\.168\./.test(a)) return 4;
    if (/^10\./.test(a)) return 3;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(a)) return 2;
    return 1;
  };
  const all = Object.entries(os.networkInterfaces()).flatMap(([name, list]) => (list || [])
    .filter(i => i && (i.family === 'IPv4' || i.family === 4) && !i.internal).map(i => ({ a: i.address, r: rank(name, i.address) })))
    .filter(i => i.r >= 0).sort((x, y) => y.r - x.r);
  return all.length ? all[0].a : 'localhost';
}
const hostAddr = () => lanIp() + (String(PORT) === '80' ? '' : `:${PORT}`);
let HOST_ADDR = hostAddr(); // typed into the tablet's browser
// Virtual controllers: phones open this page (QR code on the audience display lobby when switched on)
let PAD_URL = `http://${HOST_ADDR}/pad`;
let padQr = '';
function makePadQr() {
  const url = PAD_URL;
  if (QRCode) QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then(svg => { if (url === PAD_URL) { padQr = svg; broadcast(); } }).catch(() => {});
}
makePadQr();
setInterval(() => {
  const addr = hostAddr();
  if (addr === HOST_ADDR) return;
  HOST_ADDR = addr; PAD_URL = `http://${addr}/pad`; padQr = '';
  console.log(`  Network changed. Host (tablet): type ${addr} into the tablet's browser`);
  makePadQr(); broadcast();
}, 5000).unref();

const isLocal = addr => /^(::1|127\.|::ffff:127\.)/.test(addr || '');

// Which buzzer sounds there are (the game hands them out); looked up again whenever the sounds are
function soundInfo(fresh) { const mi = sounds.info(fresh); game.soundList = mi.buzzers.map(b => b.id); return mi; }

// Credits on the lobby: the question sites, everyone whose quizzes are in the quizzes folder, then sounds/credits.txt
function lobbyCredits() {
  const short = u => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  const quiz = questions.quizCredits().map(c => c.url && short(c.url).toLowerCase() !== c.credit.toLowerCase() ? `${c.credit} (${short(c.url)})` : c.credit);
  return { questions: ['The Trivia API (the-trivia-api.com)', 'Open Trivia DB (opentdb.com)', ...quiz], sounds: soundInfo().credits };
}

// Files are sent with a tag, so a browser that already has one (pages, fonts, the phone buzzer) just checks it
function sendFile(req, res, file, type, cache = 'no-cache') {
  let st; try { st = fs.statSync(file); } catch (e) { res.writeHead(404); return res.end('Not found'); }
  const tag = `"${Math.floor(st.mtimeMs).toString(36)}-${st.size.toString(36)}"`, head = { 'Content-Type': type, 'Cache-Control': cache, ETag: tag };
  if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
  res.writeHead(200, { ...head, 'Content-Length': st.size });
  fs.createReadStream(file).on('error', () => res.end()).pipe(res);
}

// ---- static files ----
// Each page has its own folder in app/pages: /host is pages/host/index.html, and its style and scripts are /host/<file>
const PAGE_FOLDERS = { '/screen': 'audience-display', '/host': 'host', '/pad': 'phone' };
const ASSET_TYPES = { css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', opus: 'audio/ogg' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  // Only the host can use the quiz builder, install updates and read the results (the quizzes have the answers in them)
  if (url.pathname.startsWith('/api/') && !hostAllowed(req, url)) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'only the host can do that (open the host panel and type the PIN)' }));
  }
  if (url.pathname === '/api/results.csv') {               // the results history as a spreadsheet
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="i-knew-that-results.csv"', 'Cache-Control': 'no-store' });
    return res.end(results.csv());
  }
  // Quiz stick: install an update or quiz pack from a zip (host panel > Settings > This unit)
  if (appliance.handleHttp(req, res, url, summary => appliance.afterUpdate(summary, console.log))) return;
  // Quiz builder (save, delete, upload) and the pictures and clips it uses
  if (quizFiles.handle(req, res, url, (oldFile) => {
    if (oldFile && game.settings.custom === oldFile) game.settings.custom = null;   // deleted quiz was selected
    broadcast();
  })) return;
  if (url.pathname === '/music.json') {                      // the audience display (re)loading its sounds: look again
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(soundInfo(true)));
  }
  if (url.pathname.startsWith('/sounds/')) return sounds.serve(req, res, url.pathname);
  const themeFile = url.pathname.match(/^\/theme\/([^/]+)$/);
  if (themeFile) {
    let name = ''; try { name = decodeURIComponent(themeFile[1]); } catch (e) {}
    return themes.serve(req, res, name, url.searchParams.get('t') || game.settings.theme);
  }
  const font = url.pathname.match(/^\/fonts\/([\w-]+\.woff2)$/);
  if (font) return sendFile(req, res, path.join(PAGES, 'fonts', font[1]), 'font/woff2', 'max-age=86400');
  const asset = url.pathname.match(/^\/(host|screen|pad)\/([\w-]+)\.(css|js|png|jpg|opus)$/);
  if (asset) return sendFile(req, res, path.join(PAGES, PAGE_FOLDERS['/' + asset[1]], `${asset[2]}.${asset[3]}`), ASSET_TYPES[asset[3]]);
  // "/" opens the audience display on the PC itself, and the host panel on any other device
  const page = url.pathname === '/' ? (isLocal(req.socket.remoteAddress) ? '/screen' : '/host') : url.pathname;
  if (!Object.prototype.hasOwnProperty.call(PAGE_FOLDERS, page)) { res.writeHead(404); return res.end('Not found'); }
  sendFile(req, res, path.join(PAGES, PAGE_FOLDERS[page], 'index.html'), 'text/html; charset=utf-8');
});

// ---- websocket ----
const wss = new WebSocketServer({ server });

// The curtains on the audience display: closed at start-up (dim spotlights drifting over them) until the host
// presses "Start the show"; "Close the curtains" closes them again. seq changes with every change.
const BOOT_ID = Date.now().toString(36);
const curtain = { open: false, seq: 1 };
// While the curtains are closed (the waiting screen) the buzzers and phone buttons do nothing and their lights are off.
// The buzzer test, and handing out the buzzers to a preset's players, still work (the host starts those).
const buzzersLive = () => curtain.open || !!game.claim;
// Until the show starts, the host can't start or change anything in the game either: only hand out a buzzer preset
// (and use Settings and Results). These are the game actions allowed before then.
const BEFORE_SHOW = ['claimSkip', 'claimBack', 'claimStop', 'option', 'volume', 'checkOnline', 'rename', 'sound', 'kick', 'removeAll', 'undoRemove', 'resetNight'];
const notYet = ws => send(ws, { t: 'msg', text: 'Press "Start the show" first. Until the curtains are up, you can only hand out a buzzer preset.' });
// A heartbeat to the host and the phones, once a second. If it stops, their screens go dark until it's back. Everything
// they send says which beat they last heard, so the game can tell when something has arrived late.
const BEAT_MS = 1000, LATE_BEATS = 4;
let beat = 1;
setInterval(() => { beat++; const msg = JSON.stringify({ t: 'beat', b: beat }); wss.clients.forEach(c => { if (['host', 'gate', 'waiting', 'pad'].includes(c.role) && c.readyState === 1) c.send(msg); }); }, BEAT_MS);
const padByAddress = new Map();                             // a phone's address on the Wi-Fi -> its player id
wss.on('connection', (ws, req) => {
  ws.role = null;
  ws.local = isLocal(req.socket.remoteAddress);
  ws.address = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object') { if (process.env.DEBUG) console.log('ignored message:', String(raw).slice(0, 80)); return; }
    if (m.t === 'hello') {
      if (m.role === 'pad') {                                     // a phone being used as a buzzer
        ws.role = 'pad';
        ws.padId = String(m.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 24) || Math.random().toString(36).slice(2, 10);
        // A phone's browser can forget its id (a private tab, cleared data). If this is a brand new id from the same
        // phone (same address on the Wi-Fi) as a player whose phone has gone quiet, it's still them.
        const old = !ws.local && padByAddress.get(ws.address);
        if (m.fresh && old && old !== ws.padId && game.players.some(p => p.id === `pad-${old}`)
            && ![...wss.clients].some(c => c !== ws && c.role === 'pad' && c.padId === old && c.readyState === 1)) {
          ws.padId = old;
          send(ws, { t: 'padId', id: old });
        }
        if (!ws.local) padByAddress.set(ws.address, ws.padId);
        ws.lastLit = null;
        return sendState(ws);
      }
      if (m.role === 'host') return hostHello(ws, m);             // the PIN, then control (one host at a time)
      if (m.role === 'driver' && ws.local && buzzers.fake) { ws.role = 'driver'; return; }   // testing with pretend buzzers only: sends game actions
      ws.role = 'screen';
      return sendState(ws);
    }
    // A press that got stuck in a Wi-Fi drop-out and has only just arrived is out of date: ignore it
    if (m.b !== undefined && beat - m.b > LATE_BEATS && (m.t === 'action' || m.t === 'pad')) return;
    // ---- the host PIN and handing over control ----
    if (m.t === 'pin' && ws.role === 'gate') return hostPin(ws, m);
    if (m.t === 'hostAsk' && ws.role === 'waiting') return askControl(ws);
    if (m.t === 'hostAnswer' && ws.role === 'host') return answerAsk(ws, !!m.yes);
    if (m.t === 'action' && ws.role === 'host' && m.a === 'hostPass') return passControl(ws, String((m.arg || {}).to || ''));
    if (m.t === 'action' && ws.role === 'host' && m.a === 'hostRelease') return releaseControl(ws);
    if (m.t === 'action' && ws.role === 'host' && m.a === 'hostPin') return changePin(ws, String((m.arg || {}).pin || ''));
    if (m.t === 'action' && ws.role === 'host' && m.a === 'hostName') return renameDevice(ws, (m.arg || {}).name);
    // ---- results history ----
    if (m.t === 'action' && ws.role === 'host' && m.a === 'results') return resultsAction(ws, m.arg || {});
    // Host actions: from the tablet, or keyboard on the PC running the screen
    if (m.t === 'action' && ws.role === 'host' && m.a === 'buzzTest') return !curtain.open && (m.arg || {}).mode !== 'close' ? notYet(ws) : buzzTest(ws, m.arg || {});
    if (m.t === 'action' && ws.role === 'host' && m.a === 'unit') return appliance.action(m.arg || {}, text => send(ws, { t: 'msg', text }), msg => send(ws, msg), () => broadcast());
    // A new version of the game (Settings > About)
    if (m.t === 'action' && ws.role === 'host' && m.a === 'update') {
      if ((m.arg || {}).do !== 'install') return updates.check();
      if (!quizOver()) return send(ws, { t: 'msg', text: 'Finish the quiz first, then update.', warn: true });
      return updates.install();
    }
    // The welcome page, and Settings > About: may the game say when it's started and a quiz is finished?
    if (m.t === 'action' && ws.role === 'host' && m.a === 'share') { sharing.answer(!!(m.arg || {}).on); return broadcast(); }
    // The curtains: "Start the show" raises them (the opening), "Close the curtains" fades to black and closes them
    if (m.t === 'action' && (ws.role === 'host' || ws.role === 'driver') && (m.a === 'curtainUp' || m.a === 'curtainDown')) {
      const open = m.a === 'curtainUp';
      if (curtain.open !== open) { curtain.open = open; curtain.seq++; broadcast(); }
      return send(ws, { t: 'msg', text: !firstScreen() ? 'No audience display is open.' : open ? 'Curtain up! The show starts on the audience display.'
        : 'Closing the curtains: the audience display fades to black, then the curtains close.' });
    }
    // Player presets (the players folder)
    const say = (text, warn) => send(ws, { t: 'msg', text, warn: !!warn });
    if (m.t === 'action' && ws.role === 'host' && m.a === 'loadPlayers') return presets.load(String((m.arg || {}).name || ''), say);
    if (m.t === 'action' && ws.role === 'host' && m.a === 'savePlayers') { if (presets.save((m.arg || {}).name, say)) broadcast(); return; }
    if (m.t === 'action' && !['musicRestart', 'openScreen', 'unit', 'curtainUp', 'curtainDown', 'loadPlayers', 'savePlayers', 'hostPass', 'hostRelease', 'hostPin', 'hostName', 'results'].includes(m.a) && (ws.role === 'host' || ws.role === 'driver' || (ws.role === 'screen' && ws.local && ['next', 'stop', 'skip', 'pause'].includes(m.a)))) {
      if (!curtain.open && !BEFORE_SHOW.includes(m.a)) return notYet(ws);
      // Every press that moves the quiz on says which step of the game the host was looking at. If the game has moved on
      // since (a second tap, or taps that piled up while the Wi-Fi was slow), it's ignored: one step, one press.
      if (m.step !== undefined && m.step !== game.step) return;
      if (test.on && m.a === 'start') closeTest();               // starting a quiz ends the buzzer test
      return game.action(m.a, m.arg || {});
    }
    // Audience display reports whether its music is loaded and playing
    if (m.t === 'music' && ws.role === 'screen') {
      ws.musicReady = !!m.ready; ws.musicStatus = m.status; ws.musicNote = m.note || ''; ws.musicLoading = !!m.loading;
      return broadcast();
    }
    // Sound controls on the tablet (handled here, not by the game)
    if (m.t === 'action' && ws.role === 'host' && m.a === 'musicRestart') {
      let n = 0; wss.clients.forEach(c => { if (c.role === 'screen' && c.readyState === 1) { send(c, { t: 'musicRestart' }); n++; } });
      return send(ws, { t: 'msg', text: n ? 'Restarting the music on the audience display...' : 'No audience display is open. Press "Open sound-enabled audience display window".' });
    }
    if (m.t === 'action' && ws.role === 'host' && m.a === 'openScreen') {
      const how = openScreen();
      return send(ws, { t: 'msg', text: how === 'app' ? 'Opened a separate audience display window on the PC that can play sound without a click. Close the old tab.' : 'Chrome or Edge not found, so the audience display opened in the PC\'s browser. Click it once to allow sound.' });
    }
    // Audience display reports whether a video/sound clip is playing
    if (m.t === 'clip' && ws.role === 'screen') return game.setClipState(String(m.state));
    if (m.t === 'podium' && ws.role === 'screen') return podiumUp();
    // The audience display's real size (shown in the host's Settings)
    if (m.t === 'size' && ws.role === 'screen') {
      const n = (v, max) => Math.max(0, Math.min(max, Math.round(+v) || 0));
      ws.size = { w: n(m.w, 20000), h: n(m.h, 20000), dpr: Math.max(0, Math.min(8, +m.dpr || 1)) };
      return broadcast();
    }
    // No keyboard players: buzzers or phones only. Testing with pretend buzzers (BUZZ_FAKE): the PC's keys press those.
    // (pad 1-20 = handset 1-4 of pretend dongle 1, then dongle 2...)
    if (m.t === 'fakePlug' && ws.local && buzzers.fake) return buzzers.fakePlug(+m.set, !!m.on);
    if (m.t === 'key' && ws.local && buzzers.fake && +m.pad >= 1 && +m.pad <= buzzers.handsetCount) handlePress(`hid${(+m.pad - 1) >> 2}-${(+m.pad - 1) % 4}`, m.button);
    // A phone joins with its own name and buzzer sound, or changes them later (before or between rounds)
    if ((m.t === 'padJoin' || m.t === 'padSet') && ws.role === 'pad') {
      if (!game.settings.virtualPads) return send(ws, { t: 'padOff' });
      const id = `pad-${ws.padId}`;
      if (m.t === 'padJoin' && !game.players.some(x => x.id === id)) handlePress(id, 'red');
      const p = game.players.find(x => x.id === id);
      if (!p) return sendPadState(ws);                       // couldn't join just now (mid-question, full...)
      if (m.t === 'padSet' && !(EDIT_PHASES.includes(game.phase) || (game.phase === 'minigame' && ['ready', 'results'].includes(game.mini.stage)))) return sendPadState(ws);
      const sound = m.sound === undefined ? undefined : m.sound === null || m.sound === '' ? null : String(m.sound);
      game.setPlayer(id, { name: typeof m.name === 'string' ? m.name : undefined, sound });
      return;
    }
    // Virtual controller presses
    if (m.t === 'pad' && ws.role === 'pad' && ['red', 'blue', 'orange', 'green', 'yellow'].includes(m.button)) {
      if (!game.settings.virtualPads) return send(ws, { t: 'padOff' });
      handlePress(`pad-${ws.padId}`, m.button);
    }
  });
  ws.on('close', () => {
    if (control.ask && control.ask.ws === ws) cancelAsk();
    if (ws === control.ws) { control.ws = null; cancelAsk(); lockAll(); }   // the host's gone: anyone with the PIN can take over
    if (test.on && !hostCount()) closeTest();                // no host left: stop the buzzer test
    broadcast();
  });
});

// ---------- one host at a time ----------
// A phone or tablet types the PIN once (or has its key from before), then it's the host if nobody else is. Others wait,
// and can ask to take over: the host hands over, or says no. If the host doesn't answer in 30 seconds, or its phone or
// tablet has gone (switched off, out of Wi-Fi), the one asking takes over. Devices that are waiting see no game at all.
const ASK_MS = 30000;
const control = { device: null, name: '', ws: null, ask: null };   // ask: { ws, until, timer }
const cleanDevice = v => String(v || '').replace(/[^\w-]/g, '').slice(0, 40);
const cleanName = v => String(v || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30) || 'Another device';
const hostHere = () => !!(control.ws && control.ws.readyState === 1);
function hostHello(ws, m) {
  ws.device = cleanDevice(m.device) || 'x' + Math.random().toString(36).slice(2, 12);
  ws.devName = cleanName(m.name);
  const known = hostLock.deviceFor(m.key);
  if (known && known.device === ws.device) { ws.key = m.key; hostLock.rename(m.key, ws.devName); return claim(ws); }
  if (ws.local) { ws.key = null; return claim(ws); }         // the PC that runs the game never needs the PIN
  ws.role = 'gate';
  send(ws, { t: 'gate', need: hostLock.hasPin() ? 'pin' : 'choose' });
}
function hostPin(ws, m) {
  const wait = hostLock.waitFor(ws.address);
  if (wait) return send(ws, { t: 'gate', need: 'pin', wait });
  const pin = String(m.pin || '').trim();
  if (!hostLock.hasPin()) {                                  // the very first host chooses the PIN
    if (!hostLock.validPin(pin)) return send(ws, { t: 'gate', need: 'choose', bad: true });
    hostLock.setPin(pin);
    console.log('  Host PIN chosen.');
  } else if (!hostLock.checkPin(pin)) {
    hostLock.failed(ws.address);
    return send(ws, { t: 'gate', need: 'pin', wrong: true, wait: hostLock.waitFor(ws.address) });
  }
  hostLock.passed(ws.address);
  ws.key = hostLock.issue(ws.device, ws.devName);
  send(ws, { t: 'gate', key: ws.key });
  claim(ws);
}
function claim(ws) {
  if (!control.device || control.device === ws.device) return makeHost(ws);
  ws.role = 'waiting';
  sendLock(ws);
  broadcast();                                               // the host sees who's waiting
}
// ws becomes the host. The old host (if it's still here) waits, and is told why (note).
function makeHost(ws, note) {
  const old = control.ws;
  if (control.ask) { clearTimeout(control.ask.timer); control.ask = null; }
  Object.assign(control, { device: ws.device, name: ws.devName, ws });
  ws.role = 'host';
  if (old && old !== ws && old.readyState === 1 && old.role === 'host') { old.role = 'waiting'; sendLock(old, note); }
  lockAll(old);
  if (old !== ws) console.log(`  Host: ${ws.devName}`);
  broadcast();
}
function sendLock(ws, note) {
  const a = control.ask;
  send(ws, { t: 'locked', holder: control.device ? control.name : '', here: hostHere(), asking: !!(a && a.ws === ws),
    left: a ? Math.max(0, Math.ceil((a.until - Date.now()) / 1000)) : 0, note: note || '' });
}
function lockAll(skip) { wss.clients.forEach(c => { if (c.role === 'waiting' && c !== skip) sendLock(c); }); }
function askControl(ws) {
  if (!control.device || !hostHere()) return makeHost(ws, '');               // nobody's in control: take over straight away
  if (control.ask && control.ask.ws !== ws && control.ask.ws.readyState === 1) return sendLock(ws, `${control.ask.ws.devName} is already asking. Try again in a moment.`);
  if (control.ask) clearTimeout(control.ask.timer);
  const name = control.name;
  control.ask = { ws, until: Date.now() + ASK_MS, timer: setTimeout(() => {
    if (control.ask && control.ask.ws === ws && ws.readyState === 1) makeHost(ws, `${ws.devName} took over, because nobody answered on ${name} for 30 seconds.`);
  }, ASK_MS) };
  send(control.ws, { t: 'hostAsk', name: ws.devName, secs: ASK_MS / 1000 });
  lockAll();
}
function answerAsk(ws, yes) {
  const a = control.ask;
  if (!a) return send(ws, { t: 'hostAsk', done: true });
  if (yes && a.ws.readyState === 1) return makeHost(a.ws, `You handed control to ${a.ws.devName}.`);
  cancelAsk();
  if (a.ws.readyState === 1) sendLock(a.ws, `${control.name} is keeping control for now.`);
}
function cancelAsk() {
  if (!control.ask) return;
  clearTimeout(control.ask.timer); control.ask = null;
  if (hostHere()) send(control.ws, { t: 'hostAsk', done: true });
  lockAll();
}
function passControl(ws, device) {
  const to = [...wss.clients].find(c => c.role === 'waiting' && c.device === device && c.readyState === 1);
  if (!to) return send(ws, { t: 'msg', text: 'That phone or tablet has gone. Open the host panel on it again.' });
  makeHost(to, `You handed control to ${to.devName}.`);
}
function releaseControl(ws) {
  if (control.ask) { clearTimeout(control.ask.timer); control.ask = null; }
  Object.assign(control, { device: null, name: '', ws: null });
  ws.role = 'waiting';
  sendLock(ws, 'You let go of control. The next phone or tablet to ask becomes the host.');
  lockAll(ws);
  if (test.on) closeTest();
  broadcast();
}
function changePin(ws, pin) {
  if (!hostLock.validPin(pin)) return send(ws, { t: 'msg', text: 'The PIN needs 4 to 8 numbers.', warn: true });
  hostLock.setPin(pin, ws.key);
  // devices that only knew the old PIN have to type the new one
  wss.clients.forEach(c => { if ((c.role === 'waiting' || c.role === 'gate') && !c.local && !hostLock.deviceFor(c.key)) { c.role = 'gate'; send(c, { t: 'gate', need: 'pin' }); } });
  send(ws, { t: 'msg', text: 'PIN changed. Other phones and tablets need the new PIN to be the host.' });
  broadcast();
}
function renameDevice(ws, name) {
  ws.devName = cleanName(name);
  if (ws.key) hostLock.rename(ws.key, ws.devName);
  if (control.ws === ws) control.name = ws.devName;
  lockAll(); broadcast();
}
// HTTP requests from the host panel carry its key; the PC that runs the game is always allowed
function hostAllowed(req, url) {
  if (isLocal(req.socket.remoteAddress)) return true;
  const d = hostLock.deviceFor(req.headers['x-host-key'] || url.searchParams.get('key'));
  return !!(d && control.device === d.device);
}

// ---------- results history ----------
let finalWins = null;                                         // "3rd win!" on the podium for the quiz that just finished
game.on('finished', r => {
  const saved = results.add(r);
  finalWins = results.winsFor(saved);
  if (!r.ended) sharing.finished();                          // only if the host said yes, and only that a quiz was finished
  console.log(`  Result saved: ${r.quiz}${r.winners.length ? `, won by ${r.winners.join(' and ')}` : ''}`);
  if (hostHere()) send(control.ws, { t: 'results', list: results.list() });
});
game.on('change', () => { if (game.phase === 'loading') finalWins = null; });
// The final scores with the announcer: the audience display builds up to the winner, so phones and buzzer lights wait until
// it says the winner is up ("podium"), or 25 seconds, so they don't give it away.
let podiumHold = null, phaseWas = '';
const podiumUp = () => { if (!podiumHold) return; clearTimeout(podiumHold); podiumHold = null; broadcast(); };
game.on('change', () => {
  if (game.phase === phaseWas) return;
  const from = phaseWas; phaseWas = game.phase;
  clearTimeout(podiumHold); podiumHold = null;
  if (game.phase === 'final' && from !== 'minigame' && game.settings.announcer !== false && (soundInfo().announcer || {}).winner && musicScreen() && game.players.some(p => p.score > 0))
    podiumHold = setTimeout(podiumUp, 25000);
});
function resultsAction(ws, arg) {
  if (arg.do === 'delete') results.remove(String(arg.id || ''));
  if (arg.do === 'clear') results.clear();
  send(ws, { t: 'results', list: results.list() });
  if (arg.do === 'delete' || arg.do === 'clear') broadcast();
}

// No quiz or mini game is being played, so the game can be updated and started again
const quizOver = () => ['lobby', 'final', 'cover'].includes(game.phase) && !game.claim;
function restartGame(summary) {
  if (appliance.ON) return appliance.afterUpdate(summary, console.log);
  buzzers.shutdown();
  wss.clients.forEach(c => c.terminate()); wss.close(); server.close();
  if (server.closeAllConnections) server.closeAllConnections();
  setTimeout(updates.startAgain, 400);
}
function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function hostCount() { return hostHere() ? 1 : 0; }
// One update for everyone: the parts that are the same for every screen and phone are worked out once (frame)
function shared(frame) {
  if (frame.ready) return frame;
  const mi = soundInfo(), scr = musicScreen() || firstScreen();
  const customs = questions.listCustom(), chosen = game.settings.custom && customs.find(q => q.file === game.settings.custom);
  Object.assign(frame, {
    ready: true, mi, customs, version: questions.customVersion(),
    view: { host: null, screen: null }, playerView: null,
    common: {
      version: VERSION,
      hostConnected: hostCount() > 0, handsets: buzzers.handsetCount, maxPlayers: MAX_PLAYERS, hidAvailable: buzzers.available,
      categories: questions.getCategories(), levels: Object.entries(questions.LEVELS).map(([id, l]) => ({ id, label: l.label })),
      onlineReady: questions.onlineReady(game.settings.category),
      customChosen: chosen ? { file: chosen.file, title: chosen.title, count: chosen.count, category: chosen.category, credit: chosen.credit, creditUrl: chosen.creditUrl } : null,
      themes: themes.list(),
      countdownTimes: Object.keys(mi.countdown).map(Number).sort((a, b) => a - b),
      credits: lobbyCredits(),
      music: { files: mi.any, playing: musicScreen() !== null, screen: !!scr, status: scr ? scr.musicStatus || 'loading' : 'noscreen',
               note: scr ? scr.musicNote : '', loading: scr ? scr.musicLoading : false },
      buzzerSounds: mi.buzzers.map(b => ({ id: b.id, name: b.name })),
      curtain: { open: curtain.open, key: `${BOOT_ID}-${curtain.seq}` },
      appliance: appliance.ON ? { wifi: appliance.info.wifi, wifiName: appliance.info.wifiName, wifiPass: appliance.info.wifiPass, wifiStatus: appliance.info.wifiStatus } : null,
      padUrl: PAD_URL,
      screenSize: (() => { const c = firstScreen() || [...wss.clients].find(x => x.role === 'screen' && x.size); return c && c.size ? c.size : null; })(),
      pads: [...wss.clients].filter(c => c.role === 'pad' && c.readyState === 1).length,
      hall: game.settings.hallOfFame !== false && results.list().length ? results.hallOfFame() : null,   // past winners, for the lobby
      finalWins: game.phase === 'final' ? finalWins : null,
      allTime: game.phase === 'cover' && results.list().length ? Object.fromEntries(game.players.map(p => [p.slot, results.record(p.name)])) : null,   // for the cover screen
    },
  });
  return frame;
}
function sendState(ws, frame = {}) {
  if (ws.role === 'pad') return sendPadState(ws, frame);
  if (ws.role !== 'host' && ws.role !== 'screen') return;    // still at the PIN, or waiting while another device is the host
  const f = shared(frame), host = ws.role === 'host', key = host ? 'host' : 'screen';
  if (!f.view[key]) f.view[key] = game.view(host);
  const s = { ...f.view[key], ...f.common };
  if (host) {
    s.step = game.step;
    s.buzzTest = testView();
    s.presets = presets.list();
    s.update = updates.view();
    s.sharing = sharing.view();
    s.hostControl = { name: control.name, pinSet: hostLock.hasPin(), local: !!ws.local,
      waiting: [...wss.clients].filter(c => c.role === 'waiting' && c.readyState === 1).map(c => ({ device: c.device, name: c.devName })) };
    s.resultsCount = results.list().length;
    // The quiz list can be over a thousand quizzes, so the host gets it only when it changes
    if (ws.customVersion !== f.version) { ws.customVersion = f.version; send(ws, { t: 'customList', list: f.customs, version: f.version }); }
  } else {
    s.hostAddr = HOST_ADDR;
    if (game.settings.virtualPads) s.padQr = padQr || `<div style="font-size:2.4vh;padding:2vh 0;word-break:break-all"><b>${PAD_URL.replace('http://', '')}</b></div>`;
  }
  send(ws, { t: 'state', s });
}
function broadcast() { const frame = {}; wss.clients.forEach(c => c.role && sendState(c, frame)); }
function toAll(obj) { wss.clients.forEach(c => (c.role === 'host' || c.role === 'screen' || c.role === 'pad') && send(c, obj)); }

appliance.watchScreen(() => !!firstScreen());
function firstScreen() { let found = null; wss.clients.forEach(c => { if (!found && c.role === 'screen' && c.local && c.readyState === 1) found = c; }); return found; }
function musicScreen() { let found = null; wss.clients.forEach(c => { if (!found && c.role === 'screen' && c.local && c.musicReady && c.readyState === 1) found = c; }); return found; }
game.on('change', broadcast);
game.on('fx', fx => toAll({ t: 'fx', ...fx }));
game.on('message', (text, warn) => wss.clients.forEach(c => c.role === 'host' && send(c, { t: 'msg', text, warn: !!warn })));
// Who's pressing while the question is read out: the host's "Still pressing" list (at most 5 updates a second)
let pressT = null;
game.on('pressing', () => {
  if (pressT || game.settings.spamMeter === false) return;
  pressT = setTimeout(() => {
    pressT = null;
    if (game.phase !== 'question' || !hostHere()) return;
    const now = Date.now();
    send(control.ws, { t: 'pressing', who: game.players.filter(p => now - (game.pressing[p.id] || 0) < 1500).map(p => p.slot) });
  }, 200);
});
// A set of buzzers unplugged: a few seconds' grace first, in case it's only a loose cable
const UNPLUG_GRACE = 4000, unplugT = {};
buzzers.on('unplugged', n => { clearTimeout(unplugT[n]); unplugT[n] = setTimeout(() => { delete unplugT[n]; game.setUnplugged(n); }, UNPLUG_GRACE); });
buzzers.on('plugged', n => { clearTimeout(unplugT[n]); delete unplugT[n]; game.setPlugged(n); });
buzzers.on('press', ({ id, button }) => handlePress(id, button));
buzzers.on('change', n => { console.log(`  Buzz handsets connected: ${n}`); broadcast(); if (test.on) sendTest(); });

// ---------- buzzer test (host panel) ----------
// While it's open, the host decides which handset lights are on (all, one at a time, flashing, or one handset),
// and button presses are shown on the host instead of going to the game, so testing doesn't join players or answer.
const test = { on: false, mode: 'off', one: null, start: 0, last: null, seq: 0, idle: null };
const TEST_MODES = ['off', 'all', 'cycle', 'flash'];
function testLit(now = Date.now()) {
  const ids = buzzers.handsetIds;
  if (test.mode === 'all') return new Set(ids);
  if (test.mode === 'flash') return new Set(Math.floor((now - test.start) / 400) % 2 ? [] : ids);
  if (test.mode === 'cycle') return new Set(ids.length ? [ids[Math.floor((now - test.start) / 600) % ids.length]] : []);
  if (test.mode === 'one' && ids.includes(test.one)) return new Set([test.one]);
  return new Set();
}
function testView() { return { on: test.on, mode: test.mode, one: test.one, lit: [...testLit()], last: test.last, handsets: buzzers.handsetIds }; }
function sendTest() { const t = testView(); wss.clients.forEach(c => c.role === 'host' && send(c, { t: 'buzzTest', test: t })); }
function closeTest() { Object.assign(test, { on: false, mode: 'off', one: null, last: null }); clearTimeout(test.idle); sendTest(); }
function buzzTest(ws, arg) {
  if (arg.mode === 'close') return closeTest();
  if (!test.on && !game.between) return send(ws, { t: 'msg', text: 'The buzzer test is only on the set-up screen, between quizzes.' });
  if (arg.mode === 'one') {                                     // click a handset: light just that one (click again: off)
    const same = test.mode === 'one' && test.one === arg.handset;
    test.mode = same ? 'off' : 'one'; test.one = same ? null : String(arg.handset || '');
  } else if (TEST_MODES.includes(arg.mode)) test.mode = arg.mode;
  test.on = true; test.start = Date.now();
  clearTimeout(test.idle); test.idle = setTimeout(closeTest, 10 * 60e3);   // forgotten? stop after 10 minutes
  sendTest();
}
// Every press comes through here: to the buzzer test while it's open, otherwise to the game
function handlePress(id, button) {
  if (!test.on) return buzzersLive() ? game.press(id, button) : undefined;
  test.last = { id, button, seq: ++test.seq };
  clearTimeout(test.idle); test.idle = setTimeout(closeTest, 10 * 60e3);
  sendTest();
}

// Drive the buzzer lights
let testLitKey = '';
setInterval(() => {
  const lit = test.on ? testLit() : buzzersLive() && !podiumHold ? game.litIds() : new Set();
  buzzers.setLit(lit);
  if (test.on) { const k = [...lit].join(); if (k !== testLitKey) { testLitKey = k; sendTest(); } }   // the host's panel shows the lights too
  wss.clients.forEach(c => {                                   // phones mirror their buzzer light too
    if (c.role !== 'pad') return;
    const on = !test.on && lit.has(`pad-${c.padId}`);
    if (on !== c.lastLit) { c.lastLit = on; send(c, { t: 'lit', on }); }
  });
}, 100);

// What a phone controller shows: who you are, your score, what to do now, and what's happening in the game
// (the quiz coming up, the question and answers, your result, the scores, the bomb, the mini game...).
// It only shows what the audience display shows, so nobody gets an answer early.
const EDIT_PHASES = ['lobby', 'intro', 'scores', 'final', 'cover'];   // when a phone player may change their name and sound
function sendPadState(ws, frame = {}) {
  if (podiumHold && ws.padSeen) return;                      // still showing the last screen until the winner is announced
  ws.padSeen = true;
  const id = `pad-${ws.padId}`, p = game.players.find(x => x.id === id), C = game.cq, ph = game.phase;
  const nameOf = pid => (game.players.find(x => x.id === pid) || {}).name || 'Someone';
  let status;
  if (!game.settings.virtualPads) status = 'Phone controllers are switched off. Ask the host to turn them on.';
  else if (!buzzersLive()) status = p ? 'The curtains are closed, so the buttons are off for now.' : "The show hasn't started yet. You can join when the curtains go up!";
  else if (!p) status = game.players.length >= MAX_PLAYERS ? `The game is full (${MAX_PLAYERS} players).`
    : ['lobby', 'intro', 'question', 'reveal', 'scores'].includes(ph) || (ph === 'minigame' && game.mini.stage === 'ready') ? 'Press the red buzzer to join!'
    : ph === 'cover' ? (game.coverJoin ? 'Press the red buzzer to join!' : 'The host is choosing the next quiz. You can join in a moment.')
    : ph === 'minigame' ? 'A mini game is being played. Press red to join after it.' : 'A question is being answered. Press red to join after it.';
  else if (game.paused) status = 'The quiz is paused. Back in a moment!';
  else if (ph === 'bomb') {
    const b = game.bomb;
    status = b.stage === 'boom' ? (b.holder === id ? 'BOOM! It went off on you!' : `BOOM! It went off on ${nameOf(b.holder)}!`)
      : b.holder === id ? 'You have the bomb! Answer to pass it on!' : `${nameOf(b.holder)} has the bomb...`;
  }
  else if (ph === 'minigame') {
    const m = game.mini, done = m.times[id] !== undefined;
    status = m.stage === 'ready' ? 'Mini game! Get ready...' : m.stage === 'results' ? 'Look at the big screen for the results!'
      : m.game === 'reaction' ? (m.early[id] ? 'Too soon! Wait for GO next time.' : done ? 'Pressed!' : m.stage === 'go' ? 'GO! Press red!' : 'Wait for GO...')
      : m.game === 'mash' ? (m.stage === 'go' ? 'Mash the red button!' : 'Get ready to mash red...')
      : m.game === 'memory' ? (m.out[id] ? "You're out. Watch the others!" : m.stage === 'show' ? 'Watch the big screen...' : m.stage === 'input' ? (m.done[id] ? 'Done! Wait for the others.' : 'Your turn: press the colours in order!') : 'Next round...')
      : done ? 'Pressed! Keep quiet...' : 'Eyes closed! Press any button when you think 10 seconds are up.';
  }
  else if (ph === 'cover') status = 'Hang on! The host is choosing the next quiz.';
  else if (ph === 'scores') status = 'Look at the big screen for the scores!';
  else if (ph === 'tiebreak') status = game.tiebreak.ids.includes(id) ? "Tie-breaker! Get ready to buzz in with red." : 'Tie-breaker! Watch the big screen.';
  else if (game.tiebreak && !game.tiebreak.ids.includes(id) && ph === 'answering') status = 'Tie-breaker: only the tied players can buzz in.';
  else if (ph === 'lobby') status = "You're in! Waiting for the host to start.";
  else if (ph === 'intro') status = "You're in! The quiz is about to start.";
  else if (ph === 'loading' || ph === 'question') status = 'Get ready...';
  else if (ph === 'answering' && C) {
    status = C.stage === 'wait' ? (C.out.has(id) ? "You're out for this question." : 'Hands off! Wait for the buzzers to unlock...')
      : C.stage === 'answer' ? (C.buzzer === id ? 'Answer now!' : `${nameOf(C.buzzer)} is answering...`)
      : C.out.has(id) ? "You're out for this question." : C.round === 2 ? 'Steal! Buzz in with red!' : 'Buzz in with red!';
  }
  else if (ph === 'answering') status = p.choice !== null ? 'Answer locked in!' : 'Pick your answer!';
  else if (ph === 'reveal') status = (game.settings.mode === 'classic' || game.tiebreak) && p.tried ? (p.correct ? `Correct! +${p.gained}` : 'Wrong!') : 'Look at the big screen!';
  else status = 'Game over! Look at the big screen.';
  const hideGain = ph === 'reveal' && game.settings.mode !== 'classic' && !game.tiebreak;
  if (!frame.playerView) frame.playerView = game.view(false);
  const v = frame.playerView, slotName = slot => (v.players.find(x => x.slot === slot) || {}).name || 'Someone';
  const me = p ? v.players.find(x => x.id === p.id) : null, mi = soundInfo();
  // standings: everyone by score (ties share a place), or teams when playing in teams
  const order = v.players.slice().sort((a, b) => b.score - a.score || a.slot - b.slot);
  const board = order.map((x, i) => ({ name: x.name, score: x.score, me: !!me && x.id === me.id, team: x.team,
    place: i && x.score === order[i - 1].score ? null : i + 1 }));
  board.forEach((r, i) => { if (r.place === null) r.place = board[i - 1].place; });
  const q = v.question, myTeam = me && v.teams && v.teams[me.team];
  const st = {
    t: 'padState', v: 2, version: VERSION, enabled: game.settings.virtualPads, joined: !!p, name: p ? p.name : null, slot: p ? p.slot : null,
    score: p ? (hideGain ? p.score - p.gained : p.score) : null, status, phase: ph, paused: !!game.paused,
    answers: (ph === 'answering' || ph === 'bomb') && game.q ? game.q.answers.length : 4,
    canJoin: !p && game.settings.virtualPads && buzzersLive() && game.canJoin && game.players.length < MAX_PLAYERS,
    canEdit: !!p && (EDIT_PHASES.includes(ph) || (ph === 'minigame' && ['ready', 'results'].includes(game.mini.stage))),
    place: me && order.length && order[0].score > 0 ? (board.find(r => r.me) || {}).place : null,     // no "1st" until someone has scored
    playerCount: v.players.length, maxPlayers: MAX_PLAYERS,
    sound: p ? p.sound : null, team: myTeam ? { name: myTeam.name, colour: myTeam.colour } : null,
    sounds: mi.buzzers.map(b => ({ id: b.id, name: b.name, url: b.url, taken: game.players.some(x => x !== p && x.sound === b.id) })),
    sfx: { right: mi.right, wrong: mi.wrong, explode: mi.explode },   // sound effects only, never music
    quiz: { name: v.quizName, mode: (v.modes[v.settings.mode] || ''), modeId: v.settings.mode, level: v.levelLabel,
            category: v.categoryName, custom: v.settings.source === 'custom', count: v.qTotal || (v.settings.source === 'custom' ? null : v.settings.count), rules: v.rules },
    q: q ? { n: v.qNumber, total: v.qTotal, text: q.text, answers: q.answers, correct: q.correct, practice: v.practice,
             tiebreak: !!v.tiebreak, picture: !!q.media } : null,
    me: me ? { choice: me.choice, locked: me.locked, tried: me.tried, correct: me.correct, gained: me.gained } : null,
    classic: v.classic ? { stage: v.classic.stage, round: v.classic.round, buzzer: v.classic.buzzer ? slotName(v.classic.buzzer) : null,
                           mine: !!me && v.classic.buzzer === me.slot, out: !!me && v.classic.out.includes(me.slot), wrong: v.classic.wrong } : null,
    timer: v.timer && ph === 'answering' ? { remaining: v.timer.remaining, total: v.timer.total } : null,
    bomb: v.bomb ? { n: v.bomb.n, of: v.bomb.of, stage: v.bomb.stage, holder: slotName(v.bomb.holder), mine: !!me && v.bomb.holder === me.slot,
                     last: v.bomb.last ? { name: slotName(v.bomb.last.slot), mine: !!me && v.bomb.last.slot === me.slot, correct: v.bomb.last.correct, to: v.bomb.last.to ? slotName(v.bomb.last.to) : null } : null,
                     boom: v.bomb.boom ? { name: slotName(v.bomb.boom.slot), mine: !!me && v.bomb.boom.slot === me.slot, lost: v.bomb.boom.lost } : null,
                     right: v.bomb.right, penalty: v.bomb.penalty,
                     fuse: v.bomb.fuse } : null,                 // phones tick (and the holder's buzzes) faster as it burns
    mini: v.mini ? { game: v.mini.game, name: v.mini.name, stage: v.mini.stage, round: v.mini.round, pressed: !!me && v.mini.pressed.includes(me.slot),
                     results: v.mini.results ? v.mini.results.map(r => ({ name: r.name, ms: r.ms, place: r.place, main: r.main, note: r.note, me: !!me && r.slot === me.slot })) : null,
                     target: v.mini.target, goIn: v.mini.goIn, endIn: v.mini.endIn,
                     early: !!me && !!v.mini.early && v.mini.early.includes(me.slot),
                     time: me && v.mini.times ? (v.mini.times[me.slot] === undefined ? null : v.mini.times[me.slot]) : null,
                     count: me && v.mini.counts ? v.mini.counts[me.slot] || 0 : null,
                     memory: v.mini.memory ? { len: v.mini.memory.len, inputEnd: v.mini.memory.inputEnd, left: v.mini.memory.left,
                       prog: me ? v.mini.memory.prog[me.slot] || 0 : 0, out: !!me && v.mini.memory.out.includes(me.slot), done: !!me && v.mini.memory.done.includes(me.slot) } : null } : null,
    tiebreak: v.tiebreak ? { names: v.tiebreak.names, score: v.tiebreak.score, in: !!me && v.tiebreak.slots.includes(me.slot),
                             winner: v.tiebreak.winner ? slotName(v.tiebreak.winner) : null } : null,
    guard: C && C.stage === 'wait' && C.culprit ? { mine: C.culprit.id === id, name: nameOf(C.culprit.id), out: C.culprit.out, n: (C.strikes[id] || { n: 0 }).n } : null,
    night: me && ph === 'cover' ? { ...me.night, on: v.settings.nightTotal !== false } : null, coverJoin: ph === 'cover' && game.coverJoin,
    board: ['scores', 'final'].includes(ph) || game.paused || ph === 'lobby' || ph === 'intro' ? board : null,
    teams: v.teams ? v.teams.filter(t => t.slots.length).map(t => ({ name: t.name, colour: t.colour, score: t.score, mine: !!myTeam && t.i === me.team }))
      .sort((a, b) => b.score - a.score) : null,
    scoresAfter: v.board ? v.board.after : null,
    got: ph === 'reveal' ? v.players.filter(x => x.correct).map(x => x.name) : null,       // who got it right
  };
  send(ws, st);
}

server.listen(PORT, async () => {
  soundInfo(); // load the buzzer sound list
  updates.begin({ ready: quizOver, restart: restartGame, changed: () => broadcast(), stick: appliance.ON });
  sharing.started();
  console.log(`\n  I KNEW THAT! ${VERSION}`);
  console.log(`  Audience display: http://localhost:${PORT}/screen`);
  console.log(`  Host (tablet)    : type ${HOST_ADDR} into the tablet's browser`);
  console.log(`  Buzzer support   : ${buzzers.available ? 'on' : 'OFF (node-hid failed to install) - phones only'}\n`);
  await questions.watchSources(broadcast);                 // are the question sites reachable? (checked again and again)
  broadcast();
  if (appliance.ON) console.log('  Quiz stick: the kiosk opens the audience display full screen');
  else if (!process.env.NO_BROWSER) openDefaultBrowser();
});

// ---- audience display window ----
// Opens Chrome or Edge as its own app window with autoplay allowed, so music starts without anyone
// clicking the audience display. Uses a separate profile so it works even if the browser is already open.
// Falls back to the default browser (then the audience display needs one click for sound).
function findBrowser() {
  const e = process.env, pf = e['PROGRAMFILES'] || 'C:\\Program Files', pf86 = e['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', la = e['LOCALAPPDATA'] || '';
  const candidates = process.platform === 'win32' ? [
    path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    la && path.join(la, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ] : process.platform === 'darwin' ? [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ] : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map(b => {
    try { return execSync(`command -v ${b}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (err) { return null; }
  });
  return candidates.find(c => c && fs.existsSync(c)) || null;
}
// Normal start-up: open the audience display as a tab in your usual browser (click it once for sound)
function openDefaultBrowser() {
  const url = `http://localhost:${PORT}/screen`;
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
}
// Settings menu option: a separate Chrome/Edge window that's allowed to play sound without a click
function openScreen() {
  const url = `http://localhost:${PORT}/screen`;
  const browser = process.env.SCREEN_BROWSER || findBrowser();
  if (browser) {
    try {
      const profile = path.join(DATA, 'projector-browser');
      fs.mkdirSync(profile, { recursive: true });
      spawn(browser, [`--app=${url}`, '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${profile}`,
        '--start-maximized', '--no-first-run', '--no-default-browser-check'], { detached: true, stdio: 'ignore' }).unref();
      console.log(`  Opened the audience display window (${path.basename(browser)}, sound allowed)`);
      return 'app';
    } catch (err) { /* fall through */ }
  }
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
  console.log('  Opened the audience display page in your default browser - click it once to allow sound');
  return 'default';
}

process.on('SIGINT', () => { buzzers.shutdown(); process.exit(0); });
// Never let one bad event stop the quiz mid-game
process.on('uncaughtException', e => console.error('  Error (game keeps running):', e && e.message));
process.on('unhandledRejection', e => console.error('  Error (game keeps running):', e && e.message));
