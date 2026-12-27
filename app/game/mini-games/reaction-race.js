// Reaction Race: "Get ready", then a random wait, then GO: the quickest red press wins. Pressing before GO is a false start.
const REACT_READY = 1500, REACT_WAIT = [2500, 6500], REACT_AFTER = 3000;   // "Get ready", a random wait, then GO; the round ends 3 s after GO

class ReactionRace {
  reactionStart(m, now, later) {
    m.stage = 'countdown'; m.early = {};
    const wait = REACT_READY + REACT_WAIT[0] + Math.random() * (REACT_WAIT[1] - REACT_WAIT[0]);
    m.goAt = now + wait;
    this.miniGoHandle = later(wait, () => { if (m.stage === 'countdown') { m.stage = 'go'; this.changed(); } });
    this.tHandle = later(wait + REACT_AFTER, () => this.miniFinish());
    this.note(`Round ${m.round}: wait for GO...`);
    this.changed();
  }
  reactionPress(p, button, m, now) {
    if (button !== 'red' || m.times[p.id] !== undefined || m.early[p.id]) return;
    if (now < m.goAt) { m.early[p.id] = true; this.emit('fx', { kind: 'miniEarly', slot: p.slot }); }
    else m.times[p.id] = now - m.goAt;
    if (!this.players.every(x => m.times[x.id] !== undefined || m.early[x.id])) return this.changed();
    return this.miniFinish();                                   // everyone has pressed (or jumped the gun)
  }
  reactionResults(m) {
    const rows = this.players.map(p => { const ms = m.times[p.id], early = !!m.early[p.id];
      return { slot: p.slot, name: p.name, ms: ms === undefined ? null : ms, value: ms === undefined ? null : ms, main: early ? 'Too soon!' : ms === undefined ? 'No press' : `${(ms / 1000).toFixed(3)}s`, note: early ? 'false start' : '' }; });
    rows.sort((a, b) => (a.value === null) - (b.value === null) || (a.value || 0) - (b.value || 0) || a.slot - b.slot);
    return rows;
  }
  reactionLit(m, ids) { if (m.stage === 'go') this.players.filter(p => m.times[p.id] === undefined && !m.early[p.id]).forEach(p => ids.add(p.id)); }   // dark until GO
  reactionView(m, v, now, slots) {
    v.early = slots(p => m.early && m.early[p.id]);
    if (m.stage !== 'countdown') v.times = Object.fromEntries(this.players.filter(p => m.times[p.id] !== undefined).map(p => [p.slot, m.times[p.id]]));
  }
}

module.exports = ReactionRace;
