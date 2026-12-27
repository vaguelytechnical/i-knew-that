// Moving up from an older version of I Knew That! Each time the game starts it checks for the places older versions
// used and moves what it finds to this version's places:
//   custom-quizzes  ->  quizzes        graphics  ->  themes
//   sounds/lobby_bgm.*, quiz_bgm/, ptb_bgm.*, answering.*, countdown/  ->  sounds/music/
//   sounds/right.*, wrong.*, tick.*, explode.*, "spare sounds"/        ->  sounds/effects/
// and removes what's no longer part of the game (the old program folders src, public and questions, the saved
// online questions, and the old copies of program files that now live in folders inside app/). Nothing of yours is thrown away: a quiz that clashes with a newer copy goes to quizzes/deleted,
// a sound already in its new place is left where it was, and a theme picture is only removed when this version
// already has it (a picture changed after this version was made is kept and used instead).
const fs = require('fs');
const path = require('path');
const { ROOT, APP, QUIZZES, SOUNDS, THEMES, DATA } = require('./paths');
const { isAudio } = require('./sound-and-looks/sounds');

const V1_MADE = Date.parse('2026-12-23T18:00:00Z');                // when version 1.0.0's files were made
const SHIPPED_THEMES = ['default', 'christmas', 'emerald', 'purple'];
const RETIRED_THEMES = ['halloween'];
const notes = [];
const exists = p => { try { fs.lstatSync(p); return true; } catch (e) { return false; } };
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };
const rm = p => { try { fs.rmSync(p, { recursive: true, force: true }); return true; } catch (e) { return false; } };
const mtime = p => { try { return fs.statSync(p).mtimeMs; } catch (e) { return 0; } };
function sameFile(a, b) {
  try {
    const sa = fs.statSync(a), sb = fs.statSync(b);
    return sa.size === sb.size && Buffer.compare(fs.readFileSync(a), fs.readFileSync(b)) === 0;
  } catch (e) { return false; }
}
function freeName(dir, name) {
  const p = path.parse(name); let n = name, i = 2;
  while (exists(path.join(dir, n))) n = `${p.name} (${i++})${p.ext}`;
  return n;
}
function removeIfEmpty(dir) { try { if (isDir(dir) && !fs.readdirSync(dir).length) fs.rmdirSync(dir); } catch (e) {} }
function move(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try { fs.renameSync(from, to); } catch (e) { fs.cpSync(from, to, { recursive: true }); rm(from); }
}

// custom-quizzes -> quizzes. Same file in both: the old copy goes. Different: the newer one stays, the other goes to
// quizzes/deleted (the builder's "deleted" folder, so it can be brought back).
function mergeQuizzes(from, to, rel = '') {
  for (const name of fs.readdirSync(from)) {
    const a = path.join(from, name), b = path.join(to, name);
    if (!exists(b)) { move(a, b); continue; }
    if (isDir(a) && isDir(b)) { mergeQuizzes(a, b, rel + name + '/'); removeIfEmpty(a); continue; }
    if (sameFile(a, b)) { rm(a); continue; }
    const bin = path.join(QUIZZES, 'deleted');
    fs.mkdirSync(bin, { recursive: true });
    if (mtime(a) > mtime(b)) { move(b, path.join(bin, freeName(bin, name))); move(a, b); } else move(a, path.join(bin, freeName(bin, name)));
    notes.push(`kept the newer copy of ${rel}${name} (the other is in quizzes/deleted)`);
  }
}

// graphics -> themes
function mergeThemes(from) {
  for (const t of fs.readdirSync(from)) {
    const a = path.join(from, t), b = path.join(THEMES, t);
    if (!isDir(a)) { rm(a); continue; }                                       // HOW-TO-MAKE-A-THEME.txt: themes/ has this version's
    if (RETIRED_THEMES.includes(t)) { rm(a); continue; }
    if (!exists(b)) { move(a, b); notes.push(`moved your theme "${t}" to themes`); continue; }
    if (!SHIPPED_THEMES.includes(t)) { mergeQuizzes(a, b); removeIfEmpty(a); continue; }  // your own theme, in both places
    // A theme that comes with the game: this version has its own (smaller) copy of every picture. Only pictures
    // changed after this version was made are moved over, replacing this version's picture of the same name.
    for (const f of fs.readdirSync(a)) {
      const old = path.join(a, f);
      if (!isDir(old) && mtime(old) > V1_MADE) {
        const stem = path.parse(f).name.toLowerCase();
        for (const g of fs.readdirSync(b)) if (path.parse(g).name.toLowerCase() === stem) rm(path.join(b, g));
        move(old, path.join(b, f));
        notes.push(`kept your newer ${t}/${f}`);
      }
    }
    rm(a);
  }
}

// Sounds: old names -> new places. A sound that's already in its new place (any file type) stays where it was.
const SOUND_FILES = [['lobby_bgm', 'music', 'lobby'], ['ptb_bgm', 'music', 'bomb'], ['answering', 'music', 'answering'],
  ['right', 'effects', 'right'], ['wrong', 'effects', 'wrong'], ['tick', 'effects', 'tick'], ['explode', 'effects', 'explode']];
const SOUND_FOLDERS = [['quiz_bgm', 'music/quiz'], ['background', 'music/quiz'], ['countdown', 'music/countdown'], ['spare sounds', 'effects/spare']];
const hasSound = (dir, stem) => { try { return fs.readdirSync(dir).some(f => isAudio(f) && path.parse(f).name.toLowerCase() === stem); } catch (e) { return false; } };
function moveSoundFolder(from, to) {
  for (const f of fs.readdirSync(from)) {
    const a = path.join(from, f), b = path.join(to, f);
    if (isDir(a)) { fs.mkdirSync(b, { recursive: true }); moveSoundFolder(a, b); removeIfEmpty(a); continue; }
    if (isAudio(f) && hasSound(to, path.parse(f).name.toLowerCase())) { if (exists(b) && sameFile(a, b)) rm(a); continue; }
    if (!exists(b)) move(a, b); else if (sameFile(a, b) || !isAudio(f)) rm(a);     // (this version's own notes replace the old ones)
  }
}
function upgradeSounds() {
  if (!isDir(SOUNDS)) return;
  let top = []; try { top = fs.readdirSync(SOUNDS); } catch (e) { return; }
  for (const f of top.filter(isAudio)) {
    const stem = path.parse(f).name.toLowerCase(), ext = path.extname(f);
    let hit = SOUND_FILES.find(([old]) => old === stem);
    // sounds/background.* (the old "music everywhere"): the lobby music if there isn't any, otherwise a quiz track
    if (stem === 'background') hit = hasSound(path.join(SOUNDS, 'music'), 'lobby') ? ['background', 'music/quiz', 'background'] : ['background', 'music', 'lobby'];
    if (!hit) continue;
    const dir = path.join(SOUNDS, hit[1]);
    if (hasSound(dir, hit[2])) {
      const same = fs.readdirSync(dir).some(g => isAudio(g) && path.parse(g).name.toLowerCase() === hit[2] && sameFile(path.join(SOUNDS, f), path.join(dir, g)));
      if (same) rm(path.join(SOUNDS, f));                                      // the same file is already there
      else notes.push(`sounds/${f} isn't used any more (sounds/${hit[1]} has a ${hit[2]} already): delete it if you like`);
      continue;
    }
    move(path.join(SOUNDS, f), path.join(dir, hit[2] + ext));
    notes.push(`moved sounds/${f} to sounds/${hit[1]}/${hit[2]}${ext}`);
  }
  for (const [old, to] of SOUND_FOLDERS) {
    const a = path.join(SOUNDS, old);
    if (!isDir(a)) continue;
    fs.mkdirSync(path.join(SOUNDS, to), { recursive: true });
    moveSoundFolder(a, path.join(SOUNDS, to));
    removeIfEmpty(a);
    notes.push(exists(a) ? `some of sounds/${old} is already in sounds/${to}: the old copies are left in sounds/${old}` : `moved sounds/${old} to sounds/${to}`);
  }
  if (exists(path.join(SOUNDS, 'HOW-TO-ADD-SOUNDS.txt'))) rm(path.join(SOUNDS, 'PUT-YOUR-SOUNDS-HERE.txt'));
}

// The program now lives in folders (app/game, app/pages...). An update unpacked over an older copy leaves the old
// files behind: each goes once its new home is there. [old file, where it is now]
const MOVED_INTO_FOLDERS = [
  ['game.js', 'game/quiz.js'], ['questions.js', 'questions/questions.js'], ['quizfiles.js', 'questions/quiz-files.js'],
  ['built-in-questions', 'questions/built-in'], ['hostlock.js', 'host/pin.js'], ['results.js', 'host/results.js'],
  ['presets.js', 'host/presets.js'], ['sounds.js', 'sound-and-looks/sounds.js'], ['themes.js', 'sound-and-looks/themes.js'],
  ['buzzers.js', 'buzzers/buzzers.js'], ['appliance.js', 'box/appliance.js'], ['public', 'pages/host/index.html'],
];
function tidyApp() {
  let n = 0;
  for (const [old, now] of MOVED_INTO_FOLDERS) if (exists(path.join(APP, old)) && exists(path.join(APP, now)) && rm(path.join(APP, old))) n++;
  if (n) notes.push(`removed ${n} old program file${n === 1 ? '' : 's'} (the program is in folders now)`);
}

function run() {
  try {
    const oldQuizzes = path.join(ROOT, 'custom-quizzes');
    if (isDir(oldQuizzes)) {
      if (!exists(QUIZZES)) { move(oldQuizzes, QUIZZES); notes.push('moved custom-quizzes to quizzes'); }
      else { rm(path.join(oldQuizzes, 'HOW-TO-MAKE-A-QUIZ.txt')); mergeQuizzes(oldQuizzes, QUIZZES); removeIfEmpty(oldQuizzes); notes.push('moved custom-quizzes into quizzes'); }
    }
    const oldThemes = path.join(ROOT, 'graphics');
    if (isDir(oldThemes)) {
      if (!exists(THEMES)) { move(oldThemes, THEMES); for (const t of RETIRED_THEMES) rm(path.join(THEMES, t)); notes.push('moved graphics to themes'); }
      else { mergeThemes(oldThemes); removeIfEmpty(oldThemes); notes.push('moved graphics into themes'); }
    }
    upgradeSounds();
    // The old program (this version's is in app/), and the online questions older versions saved for offline use
    if (APP !== ROOT) for (const old of ['src', 'public', 'questions']) if (isDir(path.join(ROOT, old)) && rm(path.join(ROOT, old))) notes.push(`removed the old ${old} folder`);
    tidyApp();
    const cache = path.join(DATA, 'question-cache.json');
    if (exists(cache) && rm(cache)) notes.push('removed the saved online questions (online quizzes now need the internet)');
  } catch (e) { notes.push(`couldn't finish moving older files: ${e.message}`); }
  for (const n of notes) console.log(`  Upgrade: ${n}`);
  return notes;
}

module.exports = { run };
