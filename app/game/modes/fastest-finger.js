// Fastest Finger: everyone answers with a colour button (as in buzz-if-you-know.js), and the quicker the right
// answer, the more points.
const { FF_MAX, FF_MIN } = require('../constants');

// These are Game methods: quiz.js adds them to the Game.
class FastestFinger {
  ffPoints(now) {
    const { start, end } = this.timer;
    const frac = Math.max(0, Math.min(1, (end - now) / (end - start)));
    return Math.round((FF_MIN + (FF_MAX - FF_MIN) * frac) / 10) * 10;
  }
}

module.exports = FastestFinger;
