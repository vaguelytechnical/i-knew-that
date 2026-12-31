// "Help make it better": if the host says yes on the welcome page, the game lets Vaguely Technical know when it's started
// and when a quiz is finished. That's all that's ever sent: the word "started" or "finished", and the game's version. No
// names, scores, questions, PIN, or anything to tell one PC from another. The website notes the country it came from, and
// doesn't keep the internet address. Until somebody presses Yes, nothing is sent. It's switched in Settings > About.
const fs = require('fs');
const path = require('path');
const { DATA } = require('../paths');

const TO = process.env.BUZZ_SHARE_SITE || 'https://vaguelytechnical.co.uk';    // (can be changed for testing)
const VERSION = (() => { try { return require('../../package.json').version; } catch (e) { return ''; } })();
const FILE = path.join(DATA, 'sharing.json');                                 // { answer: true, false or null (not asked yet), updated }
const AGAIN = [60000, 600000];                                                // no internet yet? Two more tries, then it's forgotten
const OFF = !process.env.BUZZ_SHARE_SITE && !!(process.env.BUZZ_NO_UPDATES || +process.env.BUZZ_FAKE);   // testing doesn't count

// This runs before the game saves anything, so files in data mean the game's been played here before: "Thank you for updating"
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const before = ['settings.json', 'host.json', 'results.json', 'shipped.json'].some(f => fs.existsSync(path.join(DATA, f)));
const saved = readJson(FILE), info = { answer: saved && typeof saved.answer === 'boolean' ? saved.answer : null, updated: saved ? !!saved.updated : before };
let said = false;                                                              // this start has been sent
function save() {
  try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(info)); } catch (e) {}
}
if (!saved) save();

function tell(what, tries = 0) {
  if (OFF || info.answer !== true) return;
  fetch(`${TO}/game/i-knew-that/${what}?v=${encodeURIComponent(VERSION)}`, { method: 'POST', headers: { 'User-Agent': 'I-Knew-That' }, signal: AbortSignal.timeout(15000) })
    .catch(() => { if (tries < AGAIN.length) setTimeout(tell, AGAIN[tries], what, tries + 1).unref(); });
}
// The game's up and running. (Starting again after an update isn't somebody opening the game.)
function started() {
  if (info.answer !== true || said) return;
  said = true;
  if (process.env.BUZZ_UPDATE_FAILED === undefined) tell('started');
}
const finished = () => tell('finished');
function answer(yes) {
  info.answer = !!yes; save();
  if (yes && !said) { said = true; tell('started'); }
}

module.exports = { started, finished, answer, view: () => ({ asked: info.answer !== null, on: info.answer === true, updated: info.updated }) };
