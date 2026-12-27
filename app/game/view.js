// What the audience display, host panel and phones are sent, and which buzzer lights are on.
const questions = require('../questions/questions');
const { BUZZED_IN_MS, POINTS, FF_MAX, FF_MIN, MODES, BOMB_RIGHT, BOMB_PENALTY, BOMB_COUNTS, RULES, MINI_GAMES } = require('./constants');

// These are Game methods: quiz.js adds them to the Game.
class View {
  // Which handsets should be lit right now
  litIds(now = Date.now()) {
    const ids = new Set();
    const blink = Math.floor(now / 250) % 2 === 0;
    if (this.paused) return ids;                              // all lights off while paused
    if (this.phase === 'lobby' || this.phase === 'intro' || (this.phase === 'cover' && this.coverJoin)) this.players.forEach(p => ids.add(p.id));
    else if (this.phase === 'bomb') { const b = this.bomb; if (b.stage === 'boom' || Math.floor(now / 150) % 2 === 0) ids.add(b.holder); }
    else if (this.phase === 'minigame') {
      const m = this.mini;
      if (m.stage === 'results') { if (blink) m.results.filter(r => r.place === 1).forEach(r => ids.add((this.players.find(p => p.slot === r.slot) || {}).id)); }   // the winner flashes
      else if (m.stage === 'ready') this.players.forEach(p => ids.add(p.id));
      else this[`${m.game}Lit`](m, ids);                       // each mini game's own lights (in mini-games/)
    }
    else if (this.phase === 'tiebreak') { if (blink) this.tiebreak.ids.forEach(id => ids.add(id)); }
    else if (this.phase === 'scores') {
      const top = Math.max(...this.players.map(p => p.score));
      this.players.filter(p => p.score === top && top > 0).forEach(p => ids.add(p.id));
    }
    else if (this.phase === 'answering' && this.cq) {
      if (this.cq.stage === 'wait') { if (this.cq.culprit && blink) ids.add(this.cq.culprit.id); }                  // lights off until they unlock; the one who pressed flashes
      else if (this.cq.stage === 'buzz') this.players.filter(p => !this.cq.out.has(p.id)).forEach(p => ids.add(p.id)); // can buzz
      else if (this.cq.stage === 'answer' && blink) ids.add(this.cq.buzzer);                                      // answering now
    }
    else if (this.phase === 'answering') this.players.filter(p => p.choice !== null).forEach(p => ids.add(p.id));
    else if (this.phase === 'reveal') this.players.filter(p => p.correct).forEach(p => { if (now - this.revealAt > 2500 || blink) ids.add(p.id); });
    else if (this.phase === 'final') {
      const top = Math.max(...this.players.map(p => p.score));
      this.players.filter(p => p.score === top).forEach(p => { if (blink) ids.add(p.id); });
    }
    return ids;
  }

  // Where the game has got to, as a short text that changes with every step (see the host's presses in server.js)
  get step() {
    const c = this.cq, m = this.mini, b = this.bomb;
    return [this.phase, this.qIndex, this.revealed, this.clipPlays, this.paused ? 'p' : '', this.practice ? 'w' : '', this.rulesOn ? 'r' : '',
      c ? c.stage + c.round : '', m ? m.game + m.stage + m.round : '', b ? `${b.n}${b.stage}` : '', this.tiebreak ? `t${this.tiebreak.round}${this.tiebreak.loading}` : ''].join('.');
  }

  // forHost: include the correct answer before the reveal
  view(forHost) {
    const q = this.q;
    const showAnswer = forHost || this.phase === 'reveal' || (this.phase === 'bomb' && (this.bomb.stage === 'boom' || (this.bomb.last && this.bomb.last.correct)));
    const hidePicks = this.phase === 'answering' && !forHost && !this.cq; // classic shows wrong picks at once
    const slotOf = id => (this.players.find(p => p.id === id) || {}).slot || null;
    const st = this.settings;
    const quizTitle = st.source === 'custom' && st.custom ? ((questions.listCustom().find(q => q.file === st.custom) || {}).title || '') : null;
    const levelLabel = (questions.LEVELS[st.level] || {}).label;
    // the question after the one on screen (or the first, on the start screen) - host only
    const t = this.tiebreak;
    const nq = !forHost ? null : t ? (t.winner ? null : this.spares[0])
      : ['intro', 'question', 'answering', 'reveal', 'scores', 'bomb'].includes(this.phase) ? this.questions[this.qIndex + 1] : null;
    const c = this.phase === 'lobby' ? this.claim : null;
    return {
      phase: this.phase,
      // handing out the buzzers to a preset's players: who's next, and how far through
      claim: c ? { name: c.names[c.i].name, i: c.i, total: c.names.length, next: (c.names[c.i + 1] || {}).name || null } : null,
      settings: st,
      modes: MODES,
      rules: RULES[st.mode],
      levelLabel,
      categoryName: st.category === 'any' ? 'Any category' : questions.catName(st.category),
      quizTitle,
      quizName: quizTitle || `${levelLabel} quiz${st.category !== 'any' ? ` - ${questions.catName(st.category)}` : ''}`,
      load: this.load,
      upNext: nq ? { text: nq.q, category: nq.category, answers: nq.answers, correct: nq.correct, number: t ? 'tiebreak' : this.qIndex + 2, media: nq.media } : null,
      board: this.phase === 'scores' ? { after: this.qIndex + 1,
        prev: Object.fromEntries(this.players.map(p => [p.slot, (this.boardPrev || {})[p.id] || 0])) } : null,
      practice: !!this.practice,
      rulesOn: this.phase === 'intro' && this.rulesOn,
      teams: this.teamsOn ? this.teamList().map(x => ({ i: x.i, name: x.name, colour: x.colour, score: x.score, slots: x.members.map(p => p.slot) })) : null,
      tiebreak: t ? { slots: this.players.filter(p => t.ids.includes(p.id)).map(p => p.slot), names: t.names, teams: t.teams,
                      score: t.score, round: t.round, loading: !!t.loading, winner: t.winner ? (this.players.find(p => p.id === t.winner) || {}).slot || null : null,
                      spares: this.spares.length } : null,
      clip: this.hasClip ? { plays: this.clipPlays, state: this.clipState } : null,
      log: forHost ? this.log.slice(-12) : [],
      online: forHost ? questions.getStatus() : null,
      qNumber: this.qIndex + 1,
      qTotal: this.mainCount || this.questions.length,
      question: q && !['final', 'tiebreak'].includes(this.phase) ? {
        text: q.q, category: q.category, fact: forHost ? q.fact : null, media: q.media || null,
        answers: q.answers.map((a, i) => (forHost || i < this.revealed || this.phase !== 'question' ? a : null)),
        correct: showAnswer ? q.correct : null,
      } : null,
      classic: this.cq ? { stage: this.cq.stage, round: this.cq.round, buzzer: slotOf(this.cq.buzzer), out: [...this.cq.out].map(slotOf), wrong: this.cq.wrong,
        wait: this.cq.wait || 0, culprit: this.cq.culprit ? { slot: slotOf(this.cq.culprit.id), out: this.cq.culprit.out } : null,
        order: forHost ? this.cq.order.map(x => ({ slot: slotOf(x.id), ms: x.ms })) : null } : null,
      revealed: this.revealed,
      timer: this.timer ? { remaining: this.paused && this.paused.left !== null ? this.paused.left : Math.max(0, this.timer.end - Date.now()), total: this.timer.end - this.timer.start, buzzedInMs: BUZZED_IN_MS } : null,
      paused: !!this.paused,
      volume: this.volume,
      players: this.players.map(p => ({
        id: p.id, slot: p.slot, name: p.name, score: p.score, sound: p.sound, virtual: p.id.startsWith('pad-'), team: this.teamsOn ? p.team : null,
        locked: p.choice !== null, tried: p.tried,
        choice: hidePicks ? null : p.choice,
        correct: this.phase === 'reveal' || forHost || (this.cq && p.tried) ? p.correct : null,
        gained: this.phase === 'reveal' || forHost ? p.gained : 0,
        time: p.time, night: { ...p.night },
      })),
      away: this.away.map(p => ({ id: p.id, name: p.name, score: p.score })),   // their buzzers are unplugged
      undo: forHost && this.undo ? this.undo.players.concat(this.undo.away).map(p => p.name) : null,
      cover: this.phase === 'cover' ? { join: this.coverJoin, last: this.lastQuiz || null } : null,
      scoresDue: forHost && this.phase === 'reveal' && !this.practice && !t && this.scoresDue(),
      ff: { max: FF_MAX, min: FF_MIN }, points: POINTS, bombPoints: { right: BOMB_RIGHT, penalty: BOMB_PENALTY },
      bombCounts: BOMB_COUNTS,
      bomb: this.bomb ? {
        n: this.bomb.n, of: st.bombs, stage: this.bomb.stage, holder: slotOf(this.bomb.holder), wait: this.bomb.wait, passes: this.bomb.passes,
        fuse: this.bomb.stage === 'live' ? { total: this.bomb.fuseTotal, left: this.paused && this.paused.fuse !== undefined ? this.paused.fuse : Math.max(0, this.bomb.fuseEnd - Date.now()) } : null,
        last: this.bomb.last, boom: this.bomb.boom, right: BOMB_RIGHT, penalty: BOMB_PENALTY,
      } : null,
      miniGames: MINI_GAMES,
      mini: this.mini ? this.miniView() : null,
    };
  }
}

module.exports = View;
