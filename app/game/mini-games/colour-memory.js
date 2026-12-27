// Colour Memory: the audience display plays a colour sequence; everyone repeats it on the colour buttons. A wrong colour,
// or running out of time, and you're out. One more colour each round: the last player in wins.
const { COLOURS } = require('../constants');

const MEM_START = 3, MEM_MAX = 30;                            // colours in the first round, and the most there can be
const memStep = len => ({ on: Math.max(380, 720 - len * 25), gap: 220 });   // each colour lights for 'on' ms (quicker as it grows)

class ColourMemory {
  memoryStart(m) {
    m.seq = []; m.out = {}; m.best = {}; m.reached = {}; m.knocked = 0;
    while (m.seq.length < MEM_START - 1) m.seq.push(Math.floor(Math.random() * 4));
    this.note(`Game ${m.round}: watch the colours, then repeat them.`);
    return this.memRound();
  }
  memoryPress(p, button) { return this.memPress(p, button); }
  // Colour Memory: one more colour, shown on the audience display, then everyone repeats the whole sequence
  memRound() {
    const m = this.mini, now = Date.now(), step = memStep(m.seq.length + 1);
    m.seq.push(Math.floor(Math.random() * 4));
    m.stage = 'show'; m.prog = {}; m.done = {};
    m.showAt = now + 1500;                                       // a moment to look up at the screen
    m.inputAt = m.showAt + m.seq.length * (step.on + step.gap) + 300;
    m.inputEnd = m.inputAt + 3000 + m.seq.length * 1100;
    this.miniStop();
    this.miniGoHandle = setTimeout(() => { if (this.mini === m && m.stage === 'show') { m.stage = 'input'; this.changed(); } }, m.inputAt - now);
    this.tHandle = setTimeout(() => this.memTimeUp(m), m.inputEnd - now);
    this.changed();
  }
  memPress(p, button) {
    const m = this.mini, c = COLOURS.indexOf(button);
    if (m.stage !== 'input' || m.out[p.id] || m.done[p.id] || c < 0) return;   // (red does nothing)
    const i = m.prog[p.id] || 0;
    if (c === m.seq[i]) {
      m.prog[p.id] = i + 1;
      if (i + 1 === m.seq.length) { m.done[p.id] = true; m.best[p.id] = m.seq.length; }
    } else {
      m.out[p.id] = m.seq.length; m.reached[p.id] = i; m.knocked++;
      this.emit('fx', { kind: 'miniOut', slot: p.slot });
    }
    if (this.players.every(x => m.out[x.id] || m.done[x.id])) return this.memNext();
    this.changed();
  }
  memTimeUp(m) {
    if (this.mini !== m || m.stage !== 'input') return;
    for (const x of this.players) if (!m.out[x.id] && !m.done[x.id]) { m.out[x.id] = m.seq.length; m.reached[x.id] = m.prog[x.id] || 0; }
    this.memNext();
  }
  memNext() {
    const m = this.mini;
    this.miniStop();
    const still = this.players.filter(x => !m.out[x.id]);
    // the game ends when one player is left (or nobody), or a player on their own goes out
    if (!still.length || (this.players.length > 1 && still.length === 1) || m.seq.length >= MEM_MAX) return this.miniFinish();
    m.stage = 'next';                                             // "Next: 5 colours", then the next round
    this.miniGoHandle = setTimeout(() => { if (this.mini === m && m.stage === 'next') this.memRound(); }, 2200);
    this.changed();
  }
  memoryResults(m) {
    // the longest sequence repeated, then how far into the next one
    const rows = this.players.map(p => { const best = m.best[p.id] || 0, got = m.out[p.id] ? m.reached[p.id] || 0 : 0, still = !m.out[p.id];
      return { slot: p.slot, name: p.name, best, value: -(best * 100 + got + (still ? 50 : 0)), main: best ? `${best} colour${best === 1 ? '' : 's'}` : 'None',
        note: still ? (best === m.seq.length ? 'last one in!' : '') : `out on ${m.out[p.id]}` }; });
    rows.sort((a, b) => a.value - b.value || a.slot - b.slot);
    if (rows.length && rows[0].best === 0) rows.forEach(r => { r.value = null; });   // nobody got a single sequence right
    return rows;
  }
  memoryLit(m, ids) { if (m.stage === 'input') this.players.filter(p => !m.out[p.id] && !m.done[p.id]).forEach(p => ids.add(p.id)); }   // your turn
  memoryView(m, v, now, slots) {
    if (!m.seq) return;
    const step = memStep(m.seq.length);
    v.memory = { len: m.seq.length, seq: m.seq, on: step.on, gap: step.gap, showIn: m.showAt - now, inputIn: m.inputAt - now, inputEnd: m.inputEnd - now,
      prog: Object.fromEntries(this.players.map(p => [p.slot, m.prog[p.id] || 0])), out: slots(p => m.out[p.id]), done: slots(p => m.done[p.id]),
      left: slots(p => !m.out[p.id]).length };
  }
}

module.exports = ColourMemory;
