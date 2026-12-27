// Results history: every finished quiz, newest first, in data/results.json (the last 500).
// Each one: when, which quiz, the mode, how many questions, everyone's place and points, and who won.
const fs = require('fs');
const path = require('path');
const { DATA } = require('../paths');

const FILE = path.join(DATA, 'results.json');
const KEEP = 500;
let list = [];
try { const saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (Array.isArray(saved)) list = saved; } catch (e) {}
let version = 1, hallCache = null;

function save() {
  version++; hallCache = null;
  try {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(FILE + '.new', JSON.stringify(list));
    fs.renameSync(FILE + '.new', FILE);                     // a whole file or the old one, never half of one
  } catch (e) { console.log(`  Couldn't save the results history: ${e.message}`); }
}

const nameKey = name => String(name || '').trim().toLowerCase();
const counts = name => !!String(name || '').trim() && !/^player \d+$/i.test(String(name).trim());   // "Player 3" isn't a person
// Everyone who won a game: the winner (or level winners), or everyone in the winning team
function winnersOf(r) {
  if (r.teams) return r.teams.filter(t => t.place === 1 && t.score > 0).reduce((all, t) => all.concat(t.members), []);
  return r.players.filter(p => p.place === 1 && p.score > 0).map(p => p.name);
}
// Wins per person across every saved game: { key: { name, wins } } (the name as it was last spelt)
function wins() {
  const w = {};
  for (const r of list) for (const n of winnersOf(r)) {
    if (!counts(n)) continue;
    const k = nameKey(n);
    if (!w[k]) w[k] = { name: n, wins: 0 };
    w[k].wins++;
  }
  return w;
}

function add(result) {
  const r = Object.assign({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString() }, result);
  list.unshift(r);
  if (list.length > KEEP) list.length = KEEP;
  save();
  return r;
}
function remove(id) { const before = list.length; list = list.filter(r => r.id !== id); if (list.length !== before) save(); }
function clear() { if (list.length) { list = []; save(); } }

// For the lobby: the last game won, and who has won most (top 5)
function hallOfFame() {
  if (hallCache) return hallCache;
  const w = wins(), top = Object.keys(w).map(k => w[k]);
  top.sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name));
  const last = list.find(r => r.winners && r.winners.length);
  hallCache = {
    games: list.length,
    top: top.slice(0, 5),
    last: last ? { winners: last.winners, quiz: last.quiz, score: last.winnerScore, at: last.at, teams: !!last.teams } : null,
  };
  return hallCache;
}
// How many wins each winner of this result has now (for "3rd win!" on the podium)
function winsFor(r) {
  const w = wins(), out = {};
  for (const n of winnersOf(r)) if (counts(n) && w[nameKey(n)]) out[nameKey(n)] = w[nameKey(n)].wins;
  return out;
}

// Someone's record across every saved game: { games, wins, best (most points in one quiz) }, or null if they've none
let records = null, recordsFor = -1;
function record(name) {
  if (!counts(name)) return null;
  if (recordsFor !== version) {                             // worked out once for each change to the list
    records = {}; recordsFor = version;
    for (const r of list) {
      const won = new Set(winnersOf(r).map(nameKey));
      for (const p of r.players) {
        const k = nameKey(p.name), x = records[k] || (records[k] = { games: 0, wins: 0, best: 0 });
        x.games++; if (won.has(k)) x.wins++;
        x.best = Math.max(x.best, p.gained === undefined ? p.score : p.gained);
      }
    }
  }
  return records[nameKey(name)] || null;
}

// A spreadsheet of everything: one row per player per game
function csv() {
  const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [['Date', 'Time', 'Quiz', 'Mode', 'Questions', 'Place', 'Name', 'Team', 'Points', 'Points this quiz', 'Won']];
  for (const r of list) {
    const d = new Date(r.at), two = n => String(n).padStart(2, '0');
    const date = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time = `${two(d.getHours())}:${two(d.getMinutes())}`;
    const won = winnersOf(r).map(nameKey);
    for (const p of r.players) rows.push([date, time, r.quiz, r.modeName, r.of ? `${r.questions} of ${r.of}` : r.questions, p.place, p.name, p.team || '', p.score, p.gained,
      won.includes(nameKey(p.name)) ? 'yes' : '']);
  }
  return '\ufeff' + rows.map(row => row.map(q).join(',')).join('\r\n') + '\r\n';   // (the mark at the start tells Excel it's UTF-8)
}

module.exports = { add, remove, clear, hallOfFame, winsFor, record, csv, list: () => list, version: () => version };
