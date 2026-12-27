// The host PIN. The first host to open the host panel chooses it. After that, a phone or tablet types it once and is
// remembered (its browser keeps a key). Kept in data/host.json, with the PIN scrambled (not as the digits).
// Forgotten the PIN? Delete data/host.json (on the quiz stick: buzz-quiz\data\host.json) and choose a new one,
// or open the host panel on the PC that runs the game, which never needs the PIN.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA } = require('../paths');

const FILE = path.join(DATA, 'host.json');
const MAX_KEYS = 30;
let st = { salt: '', hash: '', keys: {} };                 // keys: { key: { device, name, at } }
try { const saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (saved && typeof saved === 'object') st = Object.assign(st, saved); } catch (e) {}
if (!st.keys || typeof st.keys !== 'object') st.keys = {};

function save() {
  try {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(FILE + '.new', JSON.stringify(st, null, 1));
    fs.renameSync(FILE + '.new', FILE);
  } catch (e) { console.log(`  Couldn't save the host PIN: ${e.message}`); }
}
const scramble = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
const validPin = pin => /^\d{4,8}$/.test(String(pin));

function hasPin() { return !!(st.salt && st.hash); }
function checkPin(pin) {
  if (!hasPin() || !validPin(pin)) return false;
  const a = Buffer.from(scramble(pin, st.salt), 'hex'), b = Buffer.from(st.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// A new PIN: every other phone and tablet has to type it (keep = the key of the one changing it)
function setPin(pin, keep) {
  if (!validPin(pin)) return false;
  st.salt = crypto.randomBytes(16).toString('hex');
  st.hash = scramble(pin, st.salt);
  const kept = keep && st.keys[keep];
  st.keys = kept ? { [keep]: kept } : {};
  save();
  return true;
}
// A phone or tablet that typed the PIN gets a key to remember it by (one per device)
function issue(device, name) {
  for (const k of Object.keys(st.keys)) if (st.keys[k].device === device) delete st.keys[k];
  const key = crypto.randomBytes(16).toString('hex');
  st.keys[key] = { device, name, at: Date.now() };
  const all = Object.keys(st.keys).sort((a, b) => st.keys[b].at - st.keys[a].at);
  for (const k of all.slice(MAX_KEYS)) delete st.keys[k];   // only the most recent devices
  save();
  return key;
}
function deviceFor(key) { return key && Object.prototype.hasOwnProperty.call(st.keys, key) ? st.keys[key] : null; }
function rename(key, name) { const d = deviceFor(key); if (d && d.name !== name) { d.name = name; d.at = Date.now(); save(); } }

// Wrong PINs: 5 tries, then a wait (30 seconds, longer each time it happens again), per phone or tablet
const tries = new Map();                                   // address -> { fails, rounds, until }
function waitFor(addr) { const t = tries.get(addr); return t && t.until > Date.now() ? Math.ceil((t.until - Date.now()) / 1000) : 0; }
function failed(addr) {
  const t = tries.get(addr) || { fails: 0, rounds: 0, until: 0 };
  t.fails++;
  if (t.fails >= 5) { t.fails = 0; t.rounds++; t.until = Date.now() + Math.min(300, 30 * Math.pow(2, t.rounds - 1)) * 1000; }
  tries.set(addr, t);
}
function passed(addr) { tries.delete(addr); }

module.exports = { hasPin, checkPin, setPin, validPin, issue, deviceFor, rename, waitFor, failed, passed };
