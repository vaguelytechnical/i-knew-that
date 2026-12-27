// Button Mash: 3, 2, 1, GO, then 10 seconds to press red as many times as you can.
const { MINI_COUNT_IN } = require('../constants');

const MASH_TIME = 10000;

class ButtonMash {
  mashStart(m, now, later) {
    m.stage = 'countdown'; m.counts = {}; m.goAt = now + MINI_COUNT_IN; m.endAt = m.goAt + MASH_TIME;
    this.miniGoHandle = later(MINI_COUNT_IN, () => { if (m.stage === 'countdown') { m.stage = 'go'; this.changed(); } });
    this.tHandle = later(MINI_COUNT_IN + MASH_TIME, () => this.miniFinish());
    this.mashTick = setInterval(() => { if (this.mini === m && m.dirty) { m.dirty = false; this.changed(); } }, 150);   // the race, 6 times a second
    this.note(`Round ${m.round}: 3, 2, 1... then mash the red buzzer for 10 seconds.`);
    this.changed();
  }
  mashPress(p, button, m, now) {
    if (button !== 'red' || m.stage !== 'go' || now > m.endAt) return;
    m.counts[p.id] = (m.counts[p.id] || 0) + 1; m.dirty = true;
  }
  mashResults(m) {
    const rows = this.players.map(p => { const n = m.counts[p.id] || 0; return { slot: p.slot, name: p.name, count: n, value: n ? -n : null, main: `${n} press${n === 1 ? '' : 'es'}`, note: n ? `${(n / (MASH_TIME / 1000)).toFixed(1)} a second` : '' }; });
    rows.sort((a, b) => (a.value === null) - (b.value === null) || (a.value || 0) - (b.value || 0) || a.slot - b.slot);
    return rows;
  }
  mashLit(m, ids) { if (m.stage === 'go') this.players.forEach(p => ids.add(p.id)); }
  mashView(m, v, now) {
    v.counts = Object.fromEntries(this.players.map(p => [p.slot, (m.counts && m.counts[p.id]) || 0])); v.endIn = m.endAt ? m.endAt - now : null; v.time = MASH_TIME;
  }
}

module.exports = ButtonMash;
