// Players: names and buzzer sounds, a preset's players taking their buzzers, and teams.
const { newNight } = require('./between');
const { MAX_PLAYERS, TEAM_COLOURS, JOIN_PHASES } = require('./constants');

// These are Game methods: quiz.js adds them to the Game.
class Players {
  // A phone player sets their own name and/or buzzer sound (a sound someone else has is refused). No sound on the
  // audience display, unlike the host's sound picker. Returns false if nothing could be changed.
  setPlayer(id, { name, sound } = {}) {
    const p = this.players.find(x => x.id === id);
    if (!p) return false;
    if (typeof name === 'string') {
      const clean = name.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
      if (clean) p.name = clean;
    }
    if (sound !== undefined) {
      if (sound === null) p.sound = null;
      else if (this.soundList.includes(sound) && !this.players.some(x => x !== p && x.sound === sound)) p.sound = sound;
    }
    this.changed();
    return true;
  }

  // A player preset (the players folder): names and buzzer sounds for the buzzer handsets. Loading one starts the
  // hand-out: the audience display calls each name in turn ("Gran, press your buzzer"), and the first handset not
  // already taken that presses red becomes theirs, so nobody has to swap handsets. The buzzer players there were
  // are replaced; phone players stay. Only in the lobby. list: [{ name, sound }]
  loadPlayers(list) {
    if (this.phase !== 'lobby' || !list.length) return false;
    const clean = n => String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
    this.players = this.players.filter(p => p.id.startsWith('pad-')).map((p, i) => ({ ...p, slot: i + 1 }));
    const room = MAX_PLAYERS - this.players.length;
    const names = list.slice(0, room).map((e, i) => ({ name: clean(e.name) || `Player ${this.players.length + i + 1}`, sound: e.sound || null }));
    this.claim = { names, i: 0, ids: [] };
    this.fixTeams();
    this.changed();
    return true;
  }

  claimHandset(id) {
    const c = this.claim, e = c.names[c.i];
    const used = new Set(this.players.map(x => x.slot));
    let slot = 1; while (used.has(slot)) slot++;
    const taken = new Set(this.players.map(x => x.sound));
    const mine = this.soundList.includes(e.sound) && !taken.has(e.sound) ? e.sound
      : this.soundList.find(x => !taken.has(x) && !c.names.slice(c.i + 1).some(n => n.sound === x)) || this.soundList.find(x => !taken.has(x)) || null;
    const p = { id, slot, name: e.name, score: 0, sound: mine, team: -1, night: newNight() };
    this.clearAnswer(p);
    this.players.push(p); this.players.sort((a, b) => a.slot - b.slot);
    c.ids[c.i] = id; c.i++;
    this.fixTeams();
    this.emit('fx', { kind: 'claimed', slot, name: e.name, sound: p.sound, done: c.i >= c.names.length });
    if (c.i >= c.names.length) this.claim = null;
    this.changed();
  }

  claimAction(a) {
    const c = this.claim;
    if (!c) return;
    if (a === 'claimStop') this.claim = null;
    if (a === 'claimSkip') { c.ids[c.i] = null; c.i++; if (c.i >= c.names.length) this.claim = null; }
    if (a === 'claimBack' && c.i > 0) {                          // undo the last one (say the wrong person pressed)
      c.i--;
      if (c.ids[c.i]) this.players = this.players.filter(p => p.id !== c.ids[c.i]);
      c.ids[c.i] = null;
      this.fixTeams();
    }
    this.changed();
  }

  get canJoin() { return JOIN_PHASES.includes(this.phase) || (this.phase === 'minigame' && this.mini.stage === 'ready') || (this.phase === 'cover' && this.coverJoin); }

  // ---- teams ----
  teamList() {
    const t = this.settings.teams;
    return t.names.slice(0, t.count).map((name, i) => {
      const members = this.players.filter(p => p.team === i);
      return { i, name, colour: TEAM_COLOURS[i], members, score: members.reduce((n, p) => n + p.score, 0) };
    });
  }

  smallestTeam() {
    const t = this.teamList();
    return t.reduce((best, x) => (x.members.length < best.members.length ? x : best), t[0]).i;
  }

  // Make sure every player is in a team that exists (new players go to the smallest team)
  fixTeams() {
    if (!this.teamsOn) return;
    for (const p of this.players) if (!(p.team >= 0 && p.team < this.settings.teams.count)) { p.team = -1; p.team = this.smallestTeam(); }
  }

  shuffleTeams() {
    const list = this.players.slice();
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    list.forEach((p, k) => { p.team = k % this.settings.teams.count; });
  }
}

module.exports = Players;
