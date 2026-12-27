// Player presets: players/<name>.txt, one player per line: "name, buzzer sound" (# starts a note).
// Loading one hands out the buzzers: each name is called on the audience display and the next free handset pressed
// becomes theirs. (Phones set themselves up, so presets are only for the buzzers.)
const fs = require('fs');
const path = require('path');
const { PLAYERS } = require('../paths');
const { safeName } = require('../sound-and-looks/themes');

module.exports = function presets({ game, buzzers, sounds, maxPlayers }) {
  let cache = { at: 0, list: [] };
  function list() {
    if (Date.now() - cache.at < 3000) return cache.list;
    let out = [];
    try {
      out = fs.readdirSync(PLAYERS).filter(f => /\.txt$/i.test(f) && !f.startsWith('.')).map(f => {
        const r = parse(fs.readFileSync(path.join(PLAYERS, f), 'utf8'));
        return { name: f.replace(/\.txt$/i, ''), players: r.length };
      }).filter(p => p.players > 0).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    } catch (e) {}
    cache = { at: Date.now(), list: out };
    return out;
  }
  // "Gran, Choir" (a number in front, from older presets, is ignored)
  function parse(text) {
    const players = [];
    for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r?\n/)) {
      const line = raw.replace(/#.*$/, '').trim();
      if (!line) continue;
      const parts = line.split(/[,\t]/).map(x => x.trim());
      if (/^\d{1,2}$/.test(parts[0]) && parts.length > 1) parts.shift();
      if (!parts[0] || players.length >= maxPlayers) continue;
      players.push({ name: parts[0].slice(0, 16), sound: parts[1] || '' });
    }
    return players;
  }
  const soundKey = x => String(x || '').toLowerCase().replace(/\.(opus|ogg|mp3|m4a|wav|flac)$/, '').replace(/[-_\s]+/g, ' ').trim();

  // say(text, warn): a message on the host panel
  function load(name, say) {
    if (!safeName(name)) return say('Pick a preset to load.');
    if (game.phase !== 'lobby') return say('Presets load in the lobby: finish the quiz first (Set up).');
    let text;
    try { text = fs.readFileSync(path.join(PLAYERS, name + '.txt'), 'utf8'); } catch (e) { return say(`Couldn't open the preset "${name}".`); }
    const players = parse(text);
    if (!players.length) return say(`"${name}" has no players in it.`);
    const needs = players.length, have = buzzers.handsetCount;
    if (needs > have) {
      const sets = Math.ceil(needs / 4) - Math.floor(have / 4);
      return say(`"${name}" has ${needs} players, but ${have ? `only ${have} buzzer handsets are` : 'no buzzers are'} plugged in. `
        + `Plug in ${sets} more buzzer set${sets === 1 ? '' : 's'} (each set is 4 handsets), then load it again.`, true);
    }
    const all = sounds.info().buzzers, missing = [];
    const chosen = players.map(p => {
      let sound = null;
      if (p.sound) {
        const hit = all.find(b => soundKey(b.name) === soundKey(p.sound) || soundKey(b.id) === soundKey(p.sound));
        if (hit) sound = hit.id; else missing.push(`${p.name} (${p.sound})`);
      }
      return { name: p.name, sound };
    });
    game.loadPlayers(chosen);
    say(`Loaded "${name}". Hand out the buzzers: each name comes up on the audience display, and they press any free red buzzer.`
      + (missing.length ? ` No buzzer sound with that name for ${missing.join(', ')}: they get a free one instead.` : ''));
  }

  function save(name, say) {
    name = String(name || '').replace(/[^\w .()'-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!safeName(name)) return say('Type a name for the preset first.');
    const ps = game.players.filter(p => /^hid\d+-\d$/.test(p.id)).sort((a, b) => a.slot - b.slot);
    if (!ps.length) return say('No buzzer players to save. (Presets are for the buzzers: phones set themselves up.)');
    const all = sounds.info().buzzers;
    const lines = ps.map(p => {
      const snd = all.find(b => b.id === p.sound);
      return `${p.name.replace(/[,#]/g, ' ').trim()}${snd ? ', ' + snd.name : ''}`;
    });
    const text = `# I Knew That! players: "${name}". Load it on the host panel: Players > Presets.\n`
      + `# One player per line: name, buzzer sound.\n` + lines.join('\n') + '\n';
    try { fs.mkdirSync(PLAYERS, { recursive: true }); fs.writeFileSync(path.join(PLAYERS, name + '.txt'), text); }
    catch (e) { return say(`Couldn't save the preset: ${e.message}`); }
    cache.at = 0;
    say(`Saved ${ps.length} player${ps.length === 1 ? '' : 's'} as "${name}".` + (game.players.length > ps.length ? ' (Phone players aren\'t saved: they set themselves up.)' : ''));
    return true;
  }

  return { list, load, save };
};
