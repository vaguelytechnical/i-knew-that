// 10 Second Challenge: "Get ready", 3, 2, 1, GO, then everyone counts 10 seconds in silence and presses a buzzer.
// It ends when the last player presses, or MINI_LIMIT after GO. Closest to 10 seconds wins.
const { MINI_COUNT_IN, MINI_LIMIT, MINI_TARGET } = require('../constants');

const sec = ms => `${(ms / 1000).toFixed(2)}s`;

class TenSeconds {
  tensecStart(m, now, later) {
    m.stage = 'countdown'; m.goAt = now + MINI_COUNT_IN;
    this.miniGoHandle = later(MINI_COUNT_IN, () => { if (m.stage === 'countdown') { m.stage = 'counting'; this.changed(); } });
    this.tHandle = later(MINI_COUNT_IN + MINI_LIMIT, () => this.miniFinish());
    this.note(`Round ${m.round}: 3, 2, 1... then everyone counts in silence.`);
    this.changed();
  }
  tensecPress(p, button, m, now) {
    if (now < m.goAt || m.times[p.id] !== undefined) return;     // too early, or already pressed
    m.times[p.id] = now - m.goAt;
    if (m.stage === 'countdown') m.stage = 'counting';
    if (this.players.every(x => m.times[x.id] !== undefined || (m.early && m.early[x.id]))) return this.miniFinish();
    this.changed();
  }
  tensecResults(m) {
    const rows = this.players.map(p => { const ms = m.times[p.id];
      return { slot: p.slot, name: p.name, ms: ms === undefined ? null : ms, off: ms === undefined ? null : Math.abs(ms - MINI_TARGET) }; });
    rows.sort((a, b) => (a.off === null) - (b.off === null) || (a.off || 0) - (b.off || 0) || a.slot - b.slot);
    rows.forEach(r => { r.value = r.off; r.main = r.ms === null ? 'No press' : sec(r.ms); r.note = r.ms === null ? '' : `${r.ms >= MINI_TARGET ? '+' : '-'}${sec(r.off)}`; });
    return rows;
  }
  tensecLit(m, ids) { this.players.filter(p => m.times[p.id] === undefined).forEach(p => ids.add(p.id)); }   // lit until they press
  tensecView() {}                                               // nothing extra: the shared view has who has pressed
}

module.exports = TenSeconds;
