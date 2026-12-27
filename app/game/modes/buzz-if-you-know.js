// Buzz If You Know: everyone answers with a colour button, and every right answer scores the same.
// Fastest Finger answers the same way; its points are in fastest-finger.js.
const { COLOURS, POINTS, LETTERS } = require('../constants');

// These are Game methods: quiz.js adds them to the Game.
class BuzzIfYouKnow {
  everyonePress(p, button) {
    const idx = COLOURS.indexOf(button);
    if (p.choice === null && idx >= 0 && idx < this.q.answers.length) {
      const now = Date.now();
      p.choice = idx;
      p.tried = true;
      p.time = now - this.timer.start;
      p.correct = p.choice === this.q.correct;
      p.gained = p.correct ? (this.mode === 'fastest' ? this.ffPoints(now) : POINTS) : 0;
      this.note(`${p.name} answered ${LETTERS[idx]} - ${p.correct ? 'right' : 'wrong'}${p.correct && this.mode === 'fastest' ? ` (${p.gained} pts)` : ''}`);
      this.emit('fx', { kind: 'lock', slot: p.slot });
      if (this.players.every(x => x.choice !== null)) { this.note('Everyone has answered.'); return this.toReveal(); }
      return this.changed();
    }
  }
}

module.exports = BuzzIfYouKnow;
