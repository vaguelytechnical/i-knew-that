// Pass the Bomb: only the player holding the bomb answers. Right: points, and the bomb moves to the next player.
// Wrong: they keep it. The hidden fuse goes off after BOMB_FUSE ms, and whoever holds it loses BOMB_PENALTY.
const { COLOURS, BOMB_FUSE, BOMB_RIGHT, BOMB_PENALTY, BOMB_SHOW } = require('../constants');

// These are Game methods: quiz.js adds them to the Game.
class PassTheBomb {
  // ---- Pass the Bomb ----
  bombStart() {
    const first = this.players[Math.floor(Math.random() * this.players.length)];
    this.bomb = { n: 0, holder: first.id, stage: 'live', fuseEnd: 0, fuseTotal: 0, last: null, boom: null, wait: false, passes: 0 };
    this.phase = 'bomb';
    this.bombLight();
  }

  bombLight() {                                               // a new bomb with a new, secret fuse
    const b = this.bomb;
    clearTimeout(this.tHandle); clearTimeout(this.bombWait);
    b.n++; b.stage = 'live'; b.boom = null; b.wait = false; b.passes = 0;
    b.fuseTotal = BOMB_FUSE[0] + Math.random() * (BOMB_FUSE[1] - BOMB_FUSE[0]);
    b.fuseEnd = Date.now() + b.fuseTotal;
    this.tHandle = setTimeout(() => this.bombExplode(), b.fuseTotal);
    const h = this.players.find(p => p.id === b.holder);
    this.note(`Bomb ${b.n} of ${this.settings.bombs} is lit. ${h ? h.name : 'Someone'} has it.`);
    this.emit('fx', { kind: 'bombLit' });
    this.bombQuestion();
  }

  bombQuestion() {
    const b = this.bomb;
    if (this.qIndex + 1 >= this.questions.length) {          // out of questions: go round again in a new order
      const again = this.questions.slice(0, this.mainCount || this.questions.length).map(q => ({ ...q }));
      for (let i = again.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [again[i], again[j]] = [again[j], again[i]]; }
      if (!again.length) return this.toFinal();
      this.questions = this.questions.concat(again);
      this.note('That was every question in the quiz, so they come round again in a new order.');
    }
    this.qIndex++;
    for (const p of this.players) this.clearAnswer(p);
    this.revealed = this.q.answers.length;
    b.last = null; b.wait = false;
    this.changed();
  }

  bombPress(p, button) {
    const b = this.bomb, idx = COLOURS.indexOf(button);
    if (b.stage !== 'live' || b.wait || p.id !== b.holder || idx < 0 || idx >= this.q.answers.length) return;
    const correct = idx === this.q.correct;
    b.last = { slot: p.slot, choice: idx, correct };
    p.choice = idx; p.correct = correct; p.tried = true;
    if (correct) {
      p.score += BOMB_RIGHT; p.gained = BOMB_RIGHT;
      this.tallyRight(p, 0);
      const next = this.nextBombHolder(p);
      b.holder = next.id; b.passes++;
      b.last.to = next.slot;
      this.note(`${p.name} got it right (+${BOMB_RIGHT}) and passed the bomb to ${next.name}.`);
    } else this.note(`${p.name} got it wrong and keeps the bomb.`);
    this.emit('fx', { kind: correct ? 'bombPass' : 'wrong' });
    b.wait = true;
    this.bombWait = setTimeout(() => { if (this.bomb === b && b.stage === 'live' && !this.paused) this.bombQuestion(); }, BOMB_SHOW);
    this.changed();
  }

  nextBombHolder(p) {                                         // the next player along, by buzzer order
    const list = this.players, i = list.findIndex(x => x.id === p.id);
    return list[(i + 1) % list.length] || p;
  }

  bombExplode() {
    const b = this.bomb;
    if (!b || b.stage !== 'live' || this.paused) return;
    clearTimeout(this.bombWait);
    b.stage = 'boom'; b.wait = false;
    const p = this.players.find(x => x.id === b.holder);
    const lost = p ? Math.min(p.score, BOMB_PENALTY) : 0;
    if (p) p.score -= lost;
    b.boom = { slot: p ? p.slot : null, lost };
    this.note(`BOOM! The bomb went off on ${p ? p.name : 'someone'}${lost ? ` (-${lost})` : ''}.`);
    this.emit('fx', { kind: 'boom' });
    this.changed();
  }

  bombNext() {
    const b = this.bomb;
    if (b.stage === 'live') { if (!b.wait) this.bombQuestion(); return; }        // skip a question (the fuse keeps burning)
    if (b.n >= this.settings.bombs) return this.toFinal();
    const p = this.players.find(x => x.id === b.holder);                         // the next bomb starts with the next player
    b.holder = (p ? this.nextBombHolder(p) : this.players[0]).id;
    this.bombLight();
  }
}

module.exports = PassTheBomb;
