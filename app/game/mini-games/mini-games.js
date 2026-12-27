// Mini games (no quiz points), each played in rounds and ending on a podium.
// This file is the part they share: starting one, rounds, results and places, and going back to the quiz.
// Each game's own rules are in its own file in this folder, as Game methods named after the game:
//   <game>Start (a new round), <game>Press (a buzzer press), <game>Results (the round's result rows),
//   <game>Lit (which buzzer lights are on) and <game>View (what the screens are sent).
// The games: tensec (ten-seconds.js), reaction (reaction-race.js), mash (button-mash.js), memory (colour-memory.js).
const { MINI_GAMES, MINI_LIMIT, MINI_TARGET } = require('../constants');

class MiniGames {
  // Start one, from the lobby or the final scores, or switch to another between rounds
  startMini(game) {
    if (!MINI_GAMES[game]) return;
    if (this.phase === 'minigame') { if (!['ready', 'results'].includes(this.mini.stage)) return; }
    else if (!this.between) return;
    this.miniStop();
    if (this.phase !== 'minigame') this.miniReturn = this.phase;
    this.phase = 'minigame';
    this.mini = { game, stage: 'ready', round: 0, goAt: 0, times: {}, results: null };
    this.note(`Mini game: ${MINI_GAMES[game]}.${this.players.length ? '' : ' Players press a red buzzer to join.'}`);
    this.changed();
  }
  miniStop() { clearTimeout(this.tHandle); clearTimeout(this.miniGoHandle); clearInterval(this.mashTick); }
  miniNext() {
    const m = this.mini;
    if (m.stage === 'ready' || m.stage === 'results') return this.miniStart();
    return this.miniFinish();                                   // the host ends it early
  }
  miniStart() {
    const m = this.mini, now = Date.now();
    if (!this.players.length) return this.emit('message', 'Nobody has joined yet - each player presses their red buzzer.');
    this.miniStop();
    m.round++; m.times = {}; m.results = null;
    const later = (ms, fn) => setTimeout(() => { if (this.mini === m) fn(); }, ms);
    return this[`${m.game}Start`](m, now, later);
  }
  miniPress(p, button) {
    const m = this.mini, now = Date.now();
    if (m.stage === 'ready') return this.emit('fx', button === 'red' ? { kind: 'buzz', slot: p.slot, sound: p.sound } : { kind: 'ping', slot: p.slot, button });
    if (m.stage === 'results') return;
    return this[`${m.game}Press`](p, button, m, now);
  }
  // The round is over: each game makes its result rows ({slot, name, value, main, note}; lowest value first,
  // value null = no place), then the places, the winner's note and the podium are the same for every game
  miniFinish() {
    const m = this.mini;
    if (!m || m.stage === 'ready' || m.stage === 'results') return;
    this.miniStop();
    m.stage = 'results';
    const rows = this[`${m.game}Results`](m);
    rows.forEach((r, i) => { r.place = r.value === null ? null : i && rows[i - 1].value === r.value ? rows[i - 1].place : i + 1; });
    m.results = rows;
    const w = rows.filter(r => r.place === 1);
    this.note(w.length ? `${w.map(r => r.name).join(' and ')} win${w.length > 1 ? '' : 's'} (${w[0].main}).` : 'Nobody won that one.');
    this.emit('fx', { kind: 'miniResults' });
    this.changed();
  }
  endMini() {
    if (this.phase !== 'minigame') return;
    this.miniStop();
    this.phase = this.miniReturn || 'lobby';
    this.mini = null;
    this.changed();
  }
  miniView() {
    const m = this.mini, now = Date.now(), slots = test => this.players.filter(test).map(p => p.slot);
    const v = { game: m.game, name: MINI_GAMES[m.game], stage: m.stage, round: m.round, limit: MINI_LIMIT, target: MINI_TARGET,
      goIn: ['countdown', 'counting', 'go'].includes(m.stage) ? m.goAt - now : null,
      pressed: slots(p => m.times[p.id] !== undefined), results: m.stage === 'results' ? m.results : null };
    this[`${m.game}View`](m, v, now, slots);
    return v;
  }
}

module.exports = MiniGames;
