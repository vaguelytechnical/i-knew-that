// New versions. The game asks GitHub which version of I Knew That! is the newest (when it starts, then twice a day). If
// it's newer than this one, the host panel says so, and Settings > About has an "Update now" button. Nothing is ever
// installed without that button, and nothing about you or your quizzes is sent. (sharing.js is separate, and asks first.)
// Installing: the release is downloaded, checked, and copied over the game folder. Your own things stay as they are:
// data and node_modules are never touched, and in quizzes, players, sounds and themes only files that are still exactly
// as they came with the game are replaced (app/shipped.json lists those). Then the game starts again by itself. If the
// new version can't start, the old one is put back.
//   node app/host/updates.js list     makes app/shipped.json again (do this before publishing a release)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { ROOT, APP, DATA } = require('../paths');

const REPO = 'VaguelyTechnical/i-knew-that';
const SITE = process.env.BUZZ_UPDATE_SITE || 'https://github.com';            // (both can be changed for testing)
const API = process.env.BUZZ_UPDATE_API || 'https://api.github.com';
const YOURS = ['quizzes', 'players', 'sounds', 'themes'];                      // folders people change
const NEVER = ['node_modules', 'data', '.git'];                               // folders an update never touches
const MAX = 600 * 1024 * 1024;
const WORK = path.join(DATA, 'update'), OLD = path.join(WORK, 'old'), OK = path.join(WORK, 'started');
const SHIPPED = path.join(APP, 'shipped.json'), SHIPPED_HERE = path.join(DATA, 'shipped.json');
const NEEDS_PARTS = path.join(DATA, 'needs-install');                          // the new version needs an "npm install" (see server.js)
const CURRENT = (() => { try { return require('../../package.json').version; } catch (e) { return ''; } })();

const info = { state: 'idle', latest: '', notes: '', newer: false, blocked: '', done: 0, error: '', checked: 0 };
let changed = () => {}, options = {};
const set = o => { Object.assign(info, o); changed(); };
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

// ---------- is there a new one? ----------
const numbers = v => { const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim()); return m && m.slice(1).map(Number); };
function newerThan(a, b) {
  const x = numbers(a), y = numbers(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
// The release notes as plain text (GitHub writes them in Markdown)
const plain = t => String(t || '').replace(/\r/g, '').replace(/```/g, '').replace(/^#+\s*/gm, '').replace(/\*\*|__/g, '').replace(/^\s*[-*]\s+/gm, '\u2022 ')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
const ask = (url, more) => fetch(url, { headers: { 'User-Agent': 'I-Knew-That', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000), ...more });
async function newest() {
  const r = await ask(`${API}/repos/${REPO}/releases/latest`);
  if (r.status === 200) { const j = await r.json(); return { tag: String(j.tag_name || ''), notes: plain(j.body) }; }
  if (r.status === 404) return null;                                           // nothing published yet
  // GitHub only answers so many questions an hour from one address: the releases page knows the number too
  const p = await ask(`${SITE}/${REPO}/releases/latest`, { redirect: 'manual' });
  const m = /\/releases\/tag\/([^/?#]+)$/.exec(p.headers.get('location') || '');
  if (m) return { tag: decodeURIComponent(m[1]), notes: '' };
  if (p.status >= 300 && p.status < 400) return null;
  throw new Error('GitHub answered ' + r.status);
}
const busy = () => ['checking', 'downloading', 'installing', 'restarting'].includes(info.state);
async function check() {
  if (busy()) return;
  set({ state: 'checking', error: '' });
  try {
    const n = await newest(), ok = n && numbers(n.tag);
    set({ state: 'idle', latest: ok ? n.tag.replace(/^v/, '') : '', tag: ok ? n.tag : '', notes: ok ? n.notes : '', newer: !!ok && newerThan(n.tag, CURRENT), checked: Date.now() });
    if (info.newer) console.log(`  Version ${info.latest} is out: see Settings > About on the host panel`);
  } catch (e) { set({ state: 'idle', error: 'Couldn\'t check for a new version (is the PC on the internet?).' }); }
}

// ---------- unpacking the download (a .tar.gz) ----------
function untar(buf) {
  const files = new Map(), text = (o, n) => { const s = buf.toString('utf8', o, o + n), z = s.indexOf('\0'); return z < 0 ? s : s.slice(0, z); };
  let long = '';
  for (let o = 0; o + 512 <= buf.length && buf[o];) {
    const size = parseInt(text(o + 124, 12).trim() || '0', 8), type = String.fromCharCode(buf[o + 156] || 48), at = o + 512;
    if (!Number.isFinite(size) || at + size > buf.length) throw new Error('The download is damaged.');
    const pre = text(o + 345, 155);
    let name = long || (pre ? pre + '/' : '') + text(o, 100);
    if (type === 'x') {                                                        // a long file name, for the next file
      let p = at; const end = at + size;
      while (p < end) { const sp = buf.indexOf(32, p), n = parseInt(buf.toString('latin1', p, sp), 10); if (!(n > 0)) break; const l = buf.toString('utf8', sp + 1, p + n - 1); if (l.startsWith('path=')) long = l.slice(5); p += n; }
    } else if (type === 'L') long = text(at, size);
    else {
      long = '';
      if (type === '0') {                                                      // an ordinary file (links are left out)
        name = name.split('/').slice(1).join('/');                             // without the top folder
        const parts = name.split('/');
        if (!name || /[\\:\x00-\x1f]/.test(name) || parts.some(p => p === '' || p === '.' || p === '..')) throw new Error('The download has a file in the wrong place.');
        files.set(name, buf.subarray(at, at + size));
      }
    }
    o = at + Math.ceil(size / 512) * 512;
  }
  return files;
}

// ---------- which files are still as they came? ----------
const isText = f => /\.(txt|json|md|css)$/i.test(f);
function hash(name, data) {                                                    // (Windows and Linux line endings count as the same)
  return crypto.createHash('sha1').update(isText(name) ? data.toString('latin1').replace(/\r/g, '') : data, isText(name) ? 'latin1' : undefined).digest('hex').slice(0, 16);
}
const listOf = files => { const l = {}; for (const [n, d] of files) if (YOURS.includes(n.split('/')[0])) l[n] = hash(n, d); return l; };
function shippedNow() {
  const here = readJson(SHIPPED_HERE);
  return (here && here.version === CURRENT ? here : readJson(SHIPPED) || {}).files || {};
}
// What to do with one file: 'same', 'write', or 'keep' (it's yours, or you've deleted it)
function plan(name, data, shipped) {
  const top = name.split('/')[0], file = path.join(ROOT, name);
  if (NEVER.includes(top)) return 'keep';
  if (top === 'docs' && !fs.existsSync(path.join(ROOT, 'docs'))) return 'keep';  // only pictures for the GitHub page
  let now = null; try { now = fs.readFileSync(file); } catch (e) {}
  if (now && (now.equals(data) || hash(name, now) === hash(name, data))) return 'same';
  if (!YOURS.includes(top)) return 'write';
  if (now) return shipped[name] === hash(name, now) ? 'write' : 'keep';
  if (shipped[name]) return 'keep';                                            // it came with the game and you removed it
  const stem = path.parse(name).name.toLowerCase();                            // yours may be another type: lobby.mp3 for lobby.opus
  try { if (fs.readdirSync(path.dirname(file)).some(f => path.parse(f).name.toLowerCase() === stem)) return 'keep'; } catch (e) {}
  return 'write';
}

// ---------- installing ----------
const clean = () => { try { fs.rmSync(WORK, { recursive: true, force: true }); } catch (e) {} };
function putBack() {
  const log = readJson(path.join(WORK, 'log.json')) || { files: [] };
  for (const f of log.files) {
    const to = path.join(ROOT, f.name);
    try { if (f.had) { fs.copyFileSync(path.join(OLD, f.name), to); if (f.at) fs.utimesSync(to, f.at / 1000, f.at / 1000); } else fs.rmSync(to, { force: true }); } catch (e) { console.error('  Couldn\'t put back ' + f.name + ': ' + e.message); }
  }
  for (const f of [NEEDS_PARTS, SHIPPED_HERE]) { try { fs.rmSync(f, { force: true }); } catch (e) {} }
}
async function download(tag) {
  const r = await fetch(`${SITE}/${REPO}/archive/refs/tags/${encodeURIComponent(tag)}.tar.gz`, { headers: { 'User-Agent': 'I-Knew-That' }, signal: AbortSignal.timeout(20 * 60 * 1000) });
  if (r.status !== 200 || !r.body) throw new Error('GitHub answered ' + r.status + '.');
  const bits = []; let size = 0, told = 0;
  for await (const c of r.body) {
    bits.push(c); size += c.length;
    if (size > MAX) throw new Error('The download is too big.');
    if (Date.now() - told > 500) { told = Date.now(); set({ done: size }); }
  }
  return new Promise((ok, no) => zlib.gunzip(Buffer.concat(bits), { maxOutputLength: MAX }, (e, d) => e ? no(new Error('The download is damaged.')) : ok(d)));
}
async function install() {
  if (busy()) return;
  if (!info.newer || !info.tag) return;
  if (info.blocked) return set({ error: info.blocked });
  const tag = info.tag;
  let started = false;
  set({ state: 'downloading', done: 0, error: '' });
  try {
    const files = untar(await download(tag));
    const pack = files.has('package.json') && JSON.parse(files.get('package.json').toString('utf8'));
    if (!pack || !files.has('server.js') || !files.has('app/server.js') || !newerThan(pack.version, CURRENT) || pack.version !== tag.replace(/^v/, '')) throw new Error('The download isn\'t the version it should be.');
    const mine = readJson(path.join(ROOT, 'package.json')) || {}, parts = p => JSON.stringify([p.dependencies || {}, p.optionalDependencies || {}]);
    const newParts = parts(pack) !== parts(mine);
    if (newParts && options.stick) throw new Error('This version needs new parts that the quiz stick can\'t fetch by itself. Make the stick again with the new version.');
    if (options.ready && !options.ready()) throw new Error('A quiz has started, so nothing was changed. Update when it\'s finished.');
    set({ state: 'installing' });
    clean(); fs.mkdirSync(OLD, { recursive: true });
    const shipped = shippedNow(), todo = [...files].filter(([n, d]) => plan(n, d, shipped) === 'write'), log = { files: [] };
    for (const [name] of todo) {                                               // first, a copy of everything that will change
      const from = path.join(ROOT, name), had = fs.existsSync(from);
      if (had) { fs.mkdirSync(path.dirname(path.join(OLD, name)), { recursive: true }); fs.copyFileSync(from, path.join(OLD, name)); }
      log.files.push({ name, had, at: had ? fs.statSync(from).mtimeMs : 0 });
    }
    fs.writeFileSync(path.join(WORK, 'log.json'), JSON.stringify(log));
    started = true;
    for (const [i, [name, data]] of todo.entries()) {
      const to = path.join(ROOT, name);
      fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data);
      // the newest of two sounds with the same name is the one that plays, so a replaced one keeps its old date
      if (YOURS.includes(name.split('/')[0]) && log.files[i].at) fs.utimesSync(to, log.files[i].at / 1000, log.files[i].at / 1000);
    }
    fs.writeFileSync(SHIPPED_HERE, JSON.stringify({ version: pack.version, files: listOf(files) }));
    if (newParts) fs.writeFileSync(NEEDS_PARTS, '');
    console.log(`  Updated to ${pack.version}: ${todo.length} files. Starting again...`);
    set({ state: 'restarting' });
    const summary = { files: todo.length, folders: [...new Set(todo.map(([n]) => n.split('/')[0]))], restart: true, pages: true };
    if (options.stick) clean();                                                // (the stick saves everything and starts the game again)
    setTimeout(() => options.restart(summary), 900);
  } catch (e) {
    if (started) putBack();
    clean();
    console.error('  The update didn\'t install: ' + e.message);
    set({ state: 'idle', error: 'The update didn\'t install, so nothing has changed. ' + (/fetch failed|terminated|aborted|timeout/i.test(e.message) ? 'The internet connection stopped.' : e.message) });
  }
}
// Starts the new version in this same window and waits for it to finish. If it can't start, the old one goes back.
function startAgain() {
  const go = failed => spawnSync(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, NO_BROWSER: '1', BUZZ_UPDATE_FAILED: failed || '' } });
  let r = go();
  if (r.status !== 0 && !r.signal && !fs.existsSync(OK) && fs.existsSync(path.join(WORK, 'log.json'))) {
    console.error('\n  The new version didn\'t start, so the old one is being put back.\n');
    putBack(); clean();
    r = go(info.latest);
  }
  process.exit(r.status || 0);
}
// The game calls this once it's up and running: the copy of the old version can go
function started() {
  if (!fs.existsSync(WORK)) return;
  try { fs.writeFileSync(OK, ''); } catch (e) {}
  setTimeout(() => { if (!busy()) clean(); }, 60000).unref();
}

// ready(): is it a good moment (no quiz being played)?  restart(summary): start the game again.  stick: it's the quiz stick
function begin(o) {
  options = o; changed = o.changed || changed;
  info.failed = process.env.BUZZ_UPDATE_FAILED || '';                          // the last try didn't start, and this version was put back
  if (fs.existsSync(path.join(ROOT, '.git'))) info.blocked = 'This folder is linked to GitHub, so update it with GitHub Desktop instead.';
  else { try { fs.accessSync(ROOT, fs.constants.W_OK); } catch (e) { info.blocked = 'The game folder can\'t be changed. Move it somewhere like your Desktop, then try again.'; } }
  started();
  if (process.env.BUZZ_NO_UPDATES) return;
  setTimeout(check, 4000).unref();
  setInterval(check, 12 * 3600 * 1000).unref();
}
const view = () => ({ state: info.state, latest: info.latest, notes: info.newer ? info.notes : '', newer: info.newer, failed: info.newer && info.failed === info.latest, blocked: info.blocked, mb: Math.round(info.done / 1048576), error: info.error, checked: !!info.checked });

module.exports = { begin, check, install, startAgain, view, test: { untar, plan, newerThan, hash } };

if (require.main === module && process.argv[2] === 'list') {
  const files = {};
  const walk = d => { for (const f of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const n = d + '/' + f.name; if (f.isDirectory()) walk(n); else files[n] = hash(n, fs.readFileSync(path.join(ROOT, n))); } };
  YOURS.forEach(d => fs.existsSync(path.join(ROOT, d)) && walk(d));
  fs.writeFileSync(SHIPPED, JSON.stringify({ version: CURRENT, files }, null, 0).replace(/,"/g, ',\n"') + '\n');
  console.log(`app/shipped.json: ${Object.keys(files).length} files, version ${CURRENT}`);
}
