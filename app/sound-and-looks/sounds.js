// The sounds folder. Everything is optional: anything missing uses the game's own beeps (or silence for music).
//   music/lobby.*                  plays in the lobby (the curtain rises 12 seconds in)
//   music/quiz/                    quiz music: one track picked at random for each quiz, looping
//   music/bomb.*                   Pass the Bomb
//   music/leaderboard.*            the leaderboard between questions (with disco lights on the beat)
//   music/final.*                  the final scores (with spotlights and disco lights on the beat)
//   music/beats.txt                the tempo of those two, for the disco lights
//   music/answering.*              while the buzzers are open, when there's no countdown music for the answer time
//   music/countdown/<N> seconds/   countdown music, lined up to end as the timer hits zero
//   effects/right.* wrong.* tick.* explode.*
//   announcer/                     the announcer's lines: <moment>-<number> (lead-new-1, lead-new-2, winner-1...)
//   buzzers/                       the players' buzzer sounds
//   credits.txt                    credits shown on the lobby (lines starting with # are notes)
// Any audio format the browser plays: Opus (.opus, smallest), .ogg, .mp3, .m4a, .wav, .flac. If one place has two
// versions of a sound (lobby.wav and lobby.opus), the newest file is used.
const fs = require('fs');
const path = require('path');
const { SOUNDS } = require('../paths');

const AUDIO_TYPES = { '.opus': 'audio/ogg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
                      '.wav': 'audio/wav', '.flac': 'audio/flac', '.webm': 'audio/webm' };
const isAudio = f => !!AUDIO_TYPES[path.extname(f).toLowerCase()] && !f.startsWith('.');
const base = f => path.parse(f).name.toLowerCase();
const url = rel => '/sounds/' + rel.split('/').map(encodeURIComponent).join('/');

// The audio files in a folder, one per name (the newest), in name order
function audioIn(rel) {
  const dir = path.join(SOUNDS, rel), best = new Map();
  let names = []; try { names = fs.readdirSync(dir).filter(isAudio); } catch (e) { return []; }
  for (const f of names) {
    let t = 0; try { t = fs.statSync(path.join(dir, f)).mtimeMs; } catch (e) { continue; }
    const k = base(f), old = best.get(k);
    if (!old || t > old.t) best.set(k, { f, t });
  }
  return [...best.values()].map(x => x.f).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}
const one = (rel, name) => { const f = audioIn(rel).find(x => base(x) === name); return f ? url(rel ? `${rel}/${f}` : f) : null; };

// music/beats.txt: the tempo of the leaderboard and final music, so the disco lights flash on the beat. One line each:
//   final: 117 bpm, first beat 0.016
// (the first beat is how many seconds into the track it comes). Anything missing: the audience display's own tempo.
function tempo() {
  const out = {};
  let text = ''; try { text = fs.readFileSync(path.join(SOUNDS, 'music', 'beats.txt'), 'utf8'); } catch (e) { return out; }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(final|leaderboard)\s*:\s*([\d.]+)\s*bpm(?:.*?first beat\s*([\d.]+))?/i);
    if (m && +m[2] >= 40 && +m[2] <= 240) out[m[1].toLowerCase()] = { bpm: +m[2], first: Math.min(10, +m[3] || 0) };
  }
  return out;
}

let cache = { at: 0, info: null };
function info(fresh) {
  if (!fresh && cache.info && Date.now() - cache.at < 3000) return cache.info;
  const out = {
    lobby: one('music', 'lobby'), bomb: one('music', 'bomb'), answering: one('music', 'answering'),
    leaderboard: one('music', 'leaderboard'), final: one('music', 'final'), tempo: tempo(),
    right: one('effects', 'right'), wrong: one('effects', 'wrong'), tick: one('effects', 'tick'), explode: one('effects', 'explode'),
    quiz: audioIn('music/quiz').map(f => url(`music/quiz/${f}`)),
    buzzers: audioIn('buzzers').map(f => ({ id: f, name: path.parse(f).name.replace(/[-_]+/g, ' '), url: url(`buzzers/${f}`) })),
    countdown: {}, credits: [], announcer: {},
  };
  for (const f of audioIn('announcer')) {                    // announcer/lead-new-2.opus -> { 'lead-new': [...] }
    const kind = base(f).replace(/[-_ ]*\d+$/, '');
    (out.announcer[kind] = out.announcer[kind] || []).push(url(`announcer/${f}`));
  }
  // music/countdown/<N> seconds/* -> { N: [tracks] } (any folder name starting with a number)
  try {
    for (const sub of fs.readdirSync(path.join(SOUNDS, 'music', 'countdown'), { withFileTypes: true })) {
      const secs = parseInt(sub.name, 10);
      if (!sub.isDirectory() || !(secs > 0)) continue;
      const tracks = audioIn(`music/countdown/${sub.name}`).map(f => ({ id: `${sub.name}/${f}`, url: url(`music/countdown/${sub.name}/${f}`) }));
      if (tracks.length) out.countdown[secs] = (out.countdown[secs] || []).concat(tracks);
    }
  } catch (e) {}
  try {
    out.credits = fs.readFileSync(path.join(SOUNDS, 'credits.txt'), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)
      .map(l => l.trim()).filter(l => l && !l.startsWith('#')).slice(0, 8).map(l => l.slice(0, 240));
  } catch (e) {}
  out.any = !!(out.lobby || out.bomb || out.answering || out.leaderboard || out.final || out.right || out.wrong || out.tick || out.explode)
    || out.quiz.length > 0 || Object.keys(out.announcer).length > 0 || out.buzzers.length > 0 || Object.keys(out.countdown).length > 0;
  cache = { at: Date.now(), info: out };
  return out;
}

// /sounds/<path inside the sounds folder>, with byte ranges so the audience display can stream a long track.
// Never outside the sounds folder, never a hidden file, only audio.
function serve(req, res, pathname) {
  let parts = [];
  try { parts = pathname.slice('/sounds/'.length).split('/').map(decodeURIComponent); } catch (e) {}
  const ok = parts.length >= 1 && parts.length <= 4 && parts.every(x => x && !x.startsWith('.') && !/[\\/:]/.test(x)) && isAudio(parts[parts.length - 1]);
  if (!ok) { res.writeHead(404); return res.end(); }
  const file = path.join(SOUNDS, ...parts);
  let size;
  try { size = fs.statSync(file).size; } catch (e) { res.writeHead(404); return res.end(); }
  const head = { 'Content-Type': AUDIO_TYPES[path.extname(file).toLowerCase()], 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2]) && size > 0) {
    const start = m[1] ? +m[1] : Math.max(0, size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (start >= size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    return fs.createReadStream(file, { start, end }).on('error', () => res.end()).pipe(res);
  }
  res.writeHead(200, { ...head, 'Content-Length': size });
  fs.createReadStream(file).on('error', () => res.end()).pipe(res);
}

module.exports = { info, serve, AUDIO_TYPES, isAudio };
