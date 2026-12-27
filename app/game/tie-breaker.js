// The tie-breaker: sudden death between the players level in first place at the end.
const questions = require('../questions/questions');

// These are Game methods: quiz.js adds them to the Game.
class TieBreaker {
  // ---- tie-breaker: sudden death between the players level in first place ----
  // Who is level in first place: { ids (players who can buzz), names, score } or null
  tieInfo() {
    if (this.teamsOn) {
      const teams = this.teamList().filter(t => t.members.length), top = Math.max(0, ...teams.map(t => t.score));
      const tied = teams.filter(t => t.score === top);
      return top > 0 && tied.length > 1 ? { ids: tied.flatMap(t => t.members.map(p => p.id)), names: tied.map(t => t.name), score: top, teams: tied.map(t => t.i) } : null;
    }
    const top = Math.max(0, ...this.players.map(p => p.score)), tied = this.players.filter(p => p.score === top);
    return top > 0 && tied.length > 1 ? { ids: tied.map(p => p.id), names: tied.map(p => p.name), score: top, teams: null } : null;
  }

  toTiebreak(info) {
    clearTimeout(this.tHandle);
    this.tiebreak = { ids: info.ids, names: info.names, teams: info.teams, score: info.score, round: 0, winner: null, loading: true };
    for (const p of this.players) this.clearAnswer(p);
    this.cq = null; this.timer = null;
    this.phase = 'tiebreak';
    this.note(`Tie! ${info.names.join(' and ')} are level on ${info.score}. Tie-breaker time.`);
    this.emit('fx', { kind: 'tiebreak' });
    this.changed();
    this.loadSpares();
  }

  // Questions for the tie-breaker: unused ones from your quiz first. Then, for an online quiz with the internet working,
  // fresh online ones; otherwise (or if those don't come) any of your other quizzes, picked at random. So there's always
  // one, with or without the internet.
  async loadSpares() {
    const s = this.settings, asked = new Set(this.questions.map(q => q.q)), ok = q => !asked.has(q.q) && !q.media;
    let list = this.spares.filter(q => !asked.has(q.q));
    const online = async () => {
      if (list.length || !questions.onlineReady(s.source === 'custom' ? 'any' : s.category)) return;
      try { list = list.concat((await questions.getQuestions({ level: s.level, category: s.source === 'custom' ? 'any' : s.category, count: 3 })).questions.filter(ok)); } catch (e) {}
    };
    if (s.source === 'custom' && s.custom && list.length < 3) {
      try { list = list.concat((await questions.getQuestions({ custom: s.custom, count: 200 })).questions.filter(ok)); } catch (e) {}
    }
    if (s.source !== 'custom') await online();
    if (!list.length) list = questions.fromYourQuizzes(3, asked);
    if (s.source === 'custom') await online();
    this.spares = list;
    if (this.tiebreak) { this.tiebreak.loading = false; this.changed(); }
  }

  tiebreakQuestion() {
    const t = this.tiebreak;
    if (!t || t.loading) return;
    const q = this.spares.shift();
    if (!q) { this.emit('message', 'No more tie-breaker questions, so first place is shared.'); return this.toFinal(true); }
    if (this.spares.length < 1) this.loadSpares();               // fetch more in case it's still tied
    this.questions.push(q);
    this.qIndex = this.questions.length - 1;
    t.round++;
    for (const p of this.players) this.clearAnswer(p);
    this.phase = 'question';
    this.revealed = this.settings.stepReveal ? 0 : q.answers.length;
    this.timer = null; this.cq = null; this.paused = null;
    this.clipPlays = 0; this.clipState = null;
    this.note(`Tie-breaker question ${t.round} on screen.`);
    this.changed();
  }
}

module.exports = TieBreaker;
