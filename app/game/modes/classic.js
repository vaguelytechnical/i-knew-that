// Classic: buzz in with red, then answer with a colour. Wrong, and one steal for everyone else.
const { BUZZED_IN_MS, COLOURS, POINTS, TIEBREAK_POINTS, LETTERS } = require('../constants');

const STEAL_GUARD = 2;                                      // the countdown before a steal is shorter (seconds)
const STRIKES = 3;                                          // too early this many times: out for the question
const SAME_STRIKE_MS = 1000;                                // hammering the button counts as one strike a second, not ten

// These are Game methods: quiz.js adds them to the Game.
class Classic {
  // The buzzers unlock and the clock starts. (The other modes start their clock here too.)
  openBuzzers() {
    const c = this.cq;
    if (this.phase !== 'answering' || (c && !['wait', 'buzz'].includes(c.stage))) return;
    if (c) { c.stage = 'buzz'; c.culprit = null; c.order = []; c.openAt = Date.now(); }
    this.setTimer(this.settings.seconds, () => { this.note("Time's up."); this.toReveal(); });
    this.note(`Buzzers unlocked - ${this.settings.seconds} seconds.`);
    this.emit('fx', { kind: 'go' });
    this.changed();
  }

  // ---- the countdown before the buzzers unlock (Settings > Countdown before buzzing) ----
  // Press red too early and it starts again, with your name on the screen. Three times, and you're out for the question.
  guardStart(seconds) {
    const c = this.cq;
    c.stage = 'wait'; c.wait = seconds; c.culprit = null; c.order = [];
    this.setTimer(seconds, () => this.openBuzzers());
    this.note(`Hands off! The buzzers unlock in ${seconds} seconds.`);
    this.changed();
  }
  tooEarly(p) {
    const c = this.cq, now = Date.now(), s = c.strikes[p.id] || (c.strikes[p.id] = { n: 0, at: 0 });
    const fresh = now - s.at > SAME_STRIKE_MS;
    if (fresh) { s.n++; s.at = now; }
    if (s.n >= STRIKES) {
      c.out.add(p.id);
      c.culprit = { id: p.id, out: true };
      this.note(`${p.name} pressed too early ${STRIKES} times, and is out for this question.`);
      this.emit('fx', { kind: 'early', slot: p.slot, name: p.name, out: true });
      if (!this.players.some(x => !c.out.has(x.id))) return this.toReveal();
      return this.changed();                                // the countdown carries on without them
    }
    this.setTimer(c.wait, () => this.openBuzzers());        // start again
    if (fresh) {
      c.culprit = { id: p.id, out: false };
      this.note(`${p.name} pressed too early. The countdown starts again.`);
      this.emit('fx', { kind: 'early', slot: p.slot, name: p.name, out: false });
    }
    this.changed();
  }

  // ---- Classic: buzz in with red, then answer with a colour ----
  classicPress(p, button) {
    const c = this.cq;
    if (button === 'red' && !c.out.has(p.id) && c.stage === 'wait') return this.tooEarly(p);
    if (button === 'red' && !c.out.has(p.id) && ['buzz', 'answer'].includes(c.stage) && !c.order.some(x => x.id === p.id)) {
      c.order.push({ id: p.id, ms: Date.now() - (c.openAt || Date.now()) });   // who pressed, in order (the host sees the list)
      if (c.stage === 'answer') this.changed();
    }
    if (c.stage === 'buzz') {
      if (button !== 'red' || c.out.has(p.id)) return;
      c.stage = 'answer';
      c.buzzer = p.id;
      p.time = Date.now() - this.timer.start;
      // too slow counts as wrong. Their name fills the audience display for a moment first, so their time starts after it.
      this.setTimer(this.settings.answerSeconds, () => this.classicAnswer(p, null), BUZZED_IN_MS);
      this.note(`${p.name} buzzed in - ${this.settings.answerSeconds} seconds to answer`);
      this.emit('fx', { kind: 'buzz', slot: p.slot, sound: p.sound });
      return this.changed();
    }
    if (c.stage === 'answer' && p.id === c.buzzer) {
      const idx = COLOURS.indexOf(button);
      if (idx < 0 || idx >= this.q.answers.length || c.wrong.includes(idx)) return; // red / missing / already ruled out
      this.classicAnswer(p, idx);
    }
  }

  classicAnswer(p, idx) {
    const c = this.cq;
    if (this.phase !== 'answering' || !c || c.stage !== 'answer' || c.buzzer !== p.id) return;
    clearTimeout(this.tHandle);
    const right = idx === this.q.correct;
    p.tried = true;
    p.choice = idx;
    p.correct = right;
    p.gained = right ? (this.tiebreak ? TIEBREAK_POINTS : POINTS) : 0;
    c.out.add(p.id);
    if (idx !== null && !right) c.wrong.push(idx);
    this.note(idx === null ? `${p.name} ran out of time` : `${p.name} answered ${LETTERS[idx]} - ${right ? `right! +${p.gained}` : 'wrong'}`);
    if (right && this.tiebreak) this.tiebreak.winner = p.id;
    this.emit('fx', { kind: 'result', slot: p.slot, right, timeout: idx === null });
    if (right) return this.toReveal();
    // one steal (a tie-breaker keeps going until every tied player has had a go)
    const canSteal = (c.round === 1 || this.tiebreak) && this.players.some(x => !c.out.has(x.id));
    if (!canSteal) return this.toReveal();
    c.round++;
    c.stage = 'buzz';
    c.buzzer = null;
    this.note(this.tiebreak ? 'Still tied! The others can buzz in.' : 'Steal! Anyone else can buzz in.');
    this.emit('fx', { kind: 'steal' });
    if (this.settings.guard) return this.guardStart(Math.min(STEAL_GUARD, this.settings.guardSeconds));
    c.order = []; c.openAt = Date.now();
    this.setTimer(this.settings.seconds, () => this.toReveal());
    this.changed();
  }
}

module.exports = Classic;
