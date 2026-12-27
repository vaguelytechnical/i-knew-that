// Between quizzes, and looking after the players: the cover screen while the host picks the next quiz, everyone's
// totals for the night, removing players (with an undo), and players whose buzzers have been unplugged.
const { MAX_PLAYERS } = require('./constants');

const BETWEEN = ['lobby', 'final', 'cover'];               // no quiz is being played
const setOf = id => { const m = /^hid(\d+)-/.exec(id); return m ? +m[1] : null; };   // which set of buzzers a player is on
const newNight = () => ({ points: 0, quizzes: 0, wins: 0, right: 0, fastest: null });

// These are Game methods: quiz.js adds them to the Game.
class Between {
  get between() { return BETWEEN.includes(this.phase); }

  // ---- the cover screen ----
  // It shows between quizzes instead of the lobby. The buzzers do nothing, unless the host lets new people join.
  toCover() {
    if (!this.between || this.phase === 'cover') return;
    this.reset();
    this.phase = 'cover';
    this.coverJoin = false;
    this.changed();
  }

  // ---- everyone's night so far: points, quizzes, wins, right answers and quickest right answer ----
  // A question has been answered (not a practice one)
  tallyQuestion() {
    if (this.practice) return;
    for (const p of this.players) if (p.correct && p.tried) this.tallyRight(p, p.time);
  }
  tallyRight(p, ms) {
    p.night.right++;
    if (ms > 0 && (p.night.fastest === null || ms < p.night.fastest)) p.night.fastest = ms;
  }
  // The quiz has finished: add its points
  tallyQuiz() {
    if (!this.started || this.started.counted) return;
    this.started.counted = true;
    const from = this.started.scores || {}, info = this.teamsOn ? this.teamList().filter(t => t.members.length) : null;
    const top = Math.max(0, ...(info || this.players).map(x => x.score));
    for (const p of this.players) {
      p.night.points += p.score - (from[p.id] || 0);
      p.night.quizzes++;
      const mine = info ? (info.find(t => t.i === p.team) || { score: 0 }).score : p.score;
      if (top > 0 && mine === top) p.night.wins++;
    }
  }
  resetNight() { for (const p of this.players.concat(this.away)) p.night = newNight(); }

  // ---- scores ----
  setScore(p, score) {
    const to = Math.max(-99999, Math.min(99999, Math.round(+score)));
    if (!p || !Number.isFinite(to) || to === p.score) return;
    const diff = to - p.score;
    p.score = to;
    if (this.between && p.night.quizzes) p.night.points += diff;   // the quiz's points have been added up already
    this.note(`${p.name}'s score ${diff > 0 ? 'up' : 'down'} ${Math.abs(diff)} to ${p.score}.`);
    this.emit('fx', { kind: 'adjust', slot: p.slot, up: diff > 0 });
    this.changed();
  }

  // ---- taking players out ----
  freeSlot() { const used = new Set(this.players.map(x => x.slot)); let n = 1; while (used.has(n)) n++; return n; }
  // Put someone back: their own seat if it's free. false if there's no room, or their buzzer has a new player
  putBack(p) {
    if (this.players.length >= MAX_PLAYERS || this.players.some(x => x.id === p.id)) return false;
    if (this.players.some(x => x.slot === p.slot)) p.slot = this.freeSlot();
    this.clearAnswer(p);
    this.players.push(p);
    this.players.sort((a, b) => a.slot - b.slot);
    this.fixTeams();
    return true;
  }
  // Take these out of the game, and carry on without them. Returns the players taken out
  takeOut(ids) {
    const list = this.players.filter(p => ids.includes(p.id));
    if (!list.length) return list;
    const b = this.phase === 'bomb' ? this.bomb : null;
    if (b && ids.includes(b.holder)) {                         // the bomb moves on to the next player who's staying
      const i = this.players.findIndex(p => p.id === b.holder), after = this.players.slice(i + 1).concat(this.players.slice(0, i));
      const next = after.find(p => !ids.includes(p.id));
      if (next) { b.holder = next.id; if (b.last && !b.last.correct) b.last = null; }
    }
    this.players = this.players.filter(p => !ids.includes(p.id));
    if (this.phase === 'bomb' && !this.players.length) { this.toFinal(true); return list; }
    if (this.phase === 'answering') {
      if (this.cq && ids.includes(this.cq.buzzer)) this.toReveal();
      else if (!this.cq && this.players.length && this.players.every(x => x.choice !== null)) this.toReveal();
    }
    return list;
  }
  removePlayers(ids) {
    const away = this.away.filter(p => ids.includes(p.id)), out = this.takeOut(ids);
    this.away = this.away.filter(p => !ids.includes(p.id));
    if (!out.length && !away.length) return;
    this.undo = { players: out, away };
    const all = out.concat(away);
    this.note(all.length === 1 ? `${all[0].name} was removed.` : `${all.length} players were removed.`);
    this.changed();
  }
  undoRemove() {
    const u = this.undo; this.undo = null;
    if (!u) return;
    const back = u.players.filter(p => this.putBack(p));
    this.away = this.away.concat(u.away.filter(p => !this.away.some(x => x.id === p.id)));
    this.note(back.length === 1 ? `${back[0].name} is back.` : `${back.length} players are back.`);
    this.changed();
  }

  // ---- a set of buzzers unplugged, or plugged back in ----
  // Its players are kept safe, with their names, sounds and scores, until it comes back.
  setUnplugged(n) {
    const out = this.takeOut(this.players.filter(p => setOf(p.id) === n).map(p => p.id));
    if (!out.length) return this.changed();
    this.away = this.away.concat(out);
    const text = `A set of buzzers was unplugged, so ${names(out)} ${out.length === 1 ? 'is' : 'are'} out for now. Plug it back in and they carry on where they were.`;
    this.note(text); this.emit('message', text, true);
    this.changed();
  }
  setPlugged(n) {
    const mine = this.away.filter(p => setOf(p.id) === n);
    if (!mine.length) return;
    const back = mine.filter(p => this.putBack(p));
    this.away = this.away.filter(p => !back.includes(p));
    if (back.length) {
      const text = `The buzzers are back, and so ${back.length === 1 ? 'is' : 'are'} ${names(back)}.`;
      this.note(text); this.emit('message', text);
    }
    this.changed();
  }
}
const names = list => { const n = list.map(p => p.name); return n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; };

module.exports = Between;
module.exports.newNight = newNight;
