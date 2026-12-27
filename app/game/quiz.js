// Game engine: one authoritative state, driven by buzzer presses and host actions.
// This file is the quiz itself: settings, buzzer presses, host actions, questions, the timer, scores and the end.
// The other parts are in this folder, and their methods are added to the Game at the bottom of this file:
//   players.js, between.js (the cover screen, the night's totals, removing players), practice.js, tie-breaker.js, view.js (what the screens are sent),
//   modes/ (one file per game mode) and mini-games/ (one file per mini game).
const { EventEmitter } = require('events');
const questions = require('../questions/questions');
const { newNight } = require('./between');
const { MAX_PLAYERS, COLOURS, MODES, TEAM_COLOURS, TEAM_NAMES, RULES, BOMB_COUNTS, LETTERS, PAUSE_PHASES, clamp, pick } = require('./constants');

const SWITCHES = ['announcer', 'autoScores', 'freshScores', 'nightTotal', 'spamMeter', 'guard'];   // settings that are just on or off

class Game extends EventEmitter {
  constructor() {
    super();
    // level: supereasy | easy | normal | expert. custom: a file in the quizzes folder (overrides level)
    // stepReveal: host reveals answers one at a time (false = all answers appear with the question)
    // source: 'online' (question databases) or 'custom' (a file in the quizzes folder). customCount 0 = every question in the file
    this.settings = { source: 'online', mode: 'everyone', level: 'easy', category: 'any', custom: null, count: 10, customCount: 0, seconds: 15, answerSeconds: 5, stepReveal: true, virtualPads: false,
                      scoresEvery: 5, tiebreak: true, practice: false,   // scoresEvery: leaderboard after every N questions (0 = only at the end)
                      bombs: 5,                                           // Pass the Bomb: bombs per game
                      teams: { on: false, count: 2, names: TEAM_NAMES.slice() },
                      theme: 'default', themeFx:true,     // audience display look: a folder in themes/
                      hallOfFame: true,                   // the lobby shows past winners (results history)
                      announcer: true,                    // the voice on the leaderboard and final scores (sounds/announcer)
                      autoScores: true,                   // the leaderboard comes up by itself (scoresEvery); off: only when the host shows it
                      freshScores: true,                  // every quiz starts from 0
                      nightTotal: true,                   // everyone's total for the night, on the cover screen and in Results
                      spamMeter: true,                    // the host sees who's pressing while the question is read out
                      guard: false, guardSeconds: 5 };    // buzz-in rounds: a countdown before the buzzers unlock (too early: it starts again)
    this.volume = 7;        // music 0-10
    this.soundList = [];    // buzzer sound ids available (set by the server)
    this.claim = null;      // handing out the buzzers to a preset's players (see loadPlayers)
    this.players = [];
    this.away = [];         // players whose set of buzzers is unplugged
    this.undo = null;       // the last players removed: { players, away }
    this.pressing = {};     // who's pressing while the question is read out: { player id: when }
    this.reset();
  }

  reset() {
    this.phase = 'lobby';
    this.questions = [];
    this.qIndex = -1;
    this.revealed = 0;
    this.timer = null;       // { start, end }
    this.revealAt = 0;
    this.load = null;        // where this game's questions came from (for the host)
    this.log = [];           // what just happened, newest last (for the host)
    this.cq = null;          // Classic mode state for the current question
    this.paused = null;      // { left: ms of timer left (or null) } while the quiz is paused
    this.clipPlays = 0;      // video/sound questions: how many times the host has played the clip
    this.clipState = null;   // what the audience display says the clip is doing: playing | ended | blocked
    this.board = null;       // scores at the last leaderboard ({ id: score }), so the next one can show who moved
    this.tiebreak = null;    // { ids, score, round, winner } during a tie-breaker
    this.spares = [];        // questions for the tie-breaker
    this.mainCount = null;
    this.practice = null;    // the warm-up question while it's being played (no points)
    this.mini = null;        // the mini game being played (phase 'minigame')
    this.bomb = null;        // Pass the Bomb state (phase 'bomb')
    this.started = null;     // { at, scores } when the questions arrived: the results history needs each player's starting score
    this.rulesOn = false;    // the start screen: the rules shown full screen on the audience display
    this.coverJoin = false;  // the cover screen: new players may join
    this.pressing = {};
    clearTimeout(this.tHandle); clearTimeout(this.miniGoHandle); clearTimeout(this.bombWait); clearInterval(this.mashTick);
    for (const p of this.players) this.clearAnswer(p);
  }

  clearAnswer(p) { p.choice = null; p.time = null; p.gained = 0; p.correct = null; p.tried = false; }

  note(text) { this.log.push({ at: Date.now(), text }); if (this.log.length > 40) this.log.shift(); }

  get q() { return this.practice || this.questions[this.qIndex]; }

  get teamsOn() { return !!this.settings.teams.on; }

  get hasClip() { const m = this.q && this.q.media; return !!m && (m.type === 'video' || m.type === 'audio'); }

  // Video / sound questions: play the clip on the audience display (again)
  playClip() {
    if (!this.hasClip || !['question', 'answering', 'reveal'].includes(this.phase) || this.paused) return;
    this.clipPlays++;
    this.clipState = 'starting';
    this.note(`${this.clipPlays > 1 ? 'Clip played again' : 'Clip playing'} on the audience display.`);
    this.emit('fx', { kind: 'clip', n: this.clipPlays, q: this.qIndex + 1 });
    this.changed();
  }

  setClipState(state) {
    if (!this.hasClip || !['playing', 'ended', 'blocked', 'error'].includes(state) || state === this.clipState) return;
    this.clipState = state;
    if (state === 'blocked') this.emit('message', 'The audience display blocked the clip\'s sound. Click the audience display once, then press "Play clip again".');
    if (state === 'error') this.emit('message', 'The audience display could not play this clip. MP4 videos and MP3 sounds work best.');
    this.changed();
  }

  get mode() { return this.settings.mode; }

  get isClassic() { return this.mode === 'classic' || !!this.tiebreak; }   // tie-breakers are always buzz-in

  // wait (ms): the clock starts that much later (the buzzed-in player's name is on the audience display first)
  setTimer(seconds, onEnd, wait = 0) {
    clearTimeout(this.tHandle);
    const now = Date.now();
    this.timer = { start: now + wait, end: now + wait + seconds * 1000 };
    this.onTimer = onEnd;
    this.tHandle = setTimeout(onEnd, wait + seconds * 1000 + 50);
  }

  // ---- pause: freeze the timer, lock the buzzers, show the pause screen ----
  pause() {
    if (this.paused || !PAUSE_PHASES.includes(this.phase)) return;
    const left = this.phase === 'answering' && this.timer ? Math.max(0, this.timer.end - Date.now()) : null;
    clearTimeout(this.tHandle);
    this.paused = { left };
    if (this.phase === 'bomb') {                               // the fuse stops burning
      const b = this.bomb; clearTimeout(this.bombWait);
      if (b.stage === 'live') this.paused.fuse = Math.max(0, b.fuseEnd - Date.now());
    }
    this.note(left !== null ? `Quiz paused with ${Math.ceil(Math.min(left, this.timer.end - this.timer.start) / 1000)} seconds left on the timer.` : 'Quiz paused.');
    this.emit('fx', { kind: 'pause' });
    this.changed();
  }

  resume() {
    if (!this.paused) return;
    const { left, fuse } = this.paused;
    this.paused = null;
    if (this.phase === 'bomb' && fuse !== undefined) {
      const b = this.bomb;
      b.fuseEnd = Date.now() + fuse;
      this.tHandle = setTimeout(() => this.bombExplode(), fuse);
      if (b.wait) { b.wait = false; this.bombQuestion(); }
    }
    if (left !== null && this.phase === 'answering' && this.timer) {
      const now = Date.now(), total = this.timer.end - this.timer.start;
      this.timer = { start: now - (total - left), end: now + left };   // carry on where it stopped
      this.tHandle = setTimeout(this.onTimer, left + 50);
    }
    this.note('Quiz resumed.');
    this.emit('fx', { kind: 'resume' });
    this.changed();
  }

  // ---- buzzer input ----
  press(id, button) {
    if (this.claim && this.phase === 'lobby') {                  // handing out the buzzers: only a free handset's red counts
      if (button === 'red' && /^hid\d+-\d$/.test(id) && !this.players.some(x => x.id === id)) this.claimHandset(id);
      return;
    }
    let p = this.players.find(x => x.id === id);
    if (!p && button === 'red' && this.canJoin) {
      if (this.players.length >= MAX_PLAYERS) return;
      const used = new Set(this.players.map(x => x.slot));
      let slot = 1; while (used.has(slot)) slot++;
      // give each new player a different buzzer sound, if there are any
      const taken = new Set(this.players.map(x => x.sound));
      const sound = this.soundList.find(s => !taken.has(s)) || this.soundList[(slot - 1) % (this.soundList.length || 1)] || null;
      p = { id, slot, name: `Player ${slot}`, score: 0, sound, team: -1, night: newNight() };
      this.clearAnswer(p);
      this.players.push(p);
      this.fixTeams();
      this.players.sort((a, b) => a.slot - b.slot);
      if (this.phase !== 'lobby') this.note(`${p.name} joined${['intro', 'minigame'].includes(this.phase) ? '' : ' late'}${id.startsWith('pad-') ? ' (phone)' : ''} - give them a name in the player list.`);
      this.emit('fx', { kind: 'join', slot, sound: p.sound });
      return this.changed();
    }
    if (this.phase === 'cover') return;                         // the host is choosing the next quiz: hands off
    if (this.phase === 'question' && p && !this.paused) { this.pressing[p.id] = Date.now(); this.emit('pressing'); return; }
    if (this.phase === 'minigame') { if (p) this.miniPress(p, button); return; }
    if (this.phase === 'bomb') { if (p && !this.paused) this.bombPress(p, button); return; }
    if (this.phase === 'lobby' || this.phase === 'intro') {   // test presses: light up on the host and screen
      if (p) this.emit('fx', button === 'red' ? { kind: 'buzz', slot: p.slot, sound: p.sound } : { kind: 'ping', slot: p.slot, button });
      return;
    }
    if (this.phase !== 'answering' || !p || this.paused) return;
    if (this.isClassic) return this.classicPress(p, button);

    return this.everyonePress(p, button);   // Buzz If You Know and Fastest Finger
  }

  // ---- host actions ----
  async action(a, arg = {}) {
    switch (a) {
      case 'settings':
        if (!this.between) return;
        if (arg.level && questions.LEVELS[arg.level]) this.settings.level = arg.level;
        if (arg.custom !== undefined) {                            // picking a custom quiz switches to custom
          const quiz = questions.listCustom().find(q => q.file === arg.custom && !q.error);
          if (quiz) { this.settings.custom = quiz.file; this.settings.source = 'custom'; this.settings.customCount = 0; }
        }
        if (arg.source === 'online') this.settings.source = 'online';
        if (arg.source === 'custom') {
          const ok = questions.listCustom().filter(q => !q.error);
          if (!ok.length) { this.emit('message', 'There are no custom quizzes yet. Put a quiz .json file in the quizzes folder.'); return this.changed(); }
          if (!ok.some(q => q.file === this.settings.custom)) this.settings.custom = ok[0].file;
          this.settings.source = 'custom';
        }
        if (arg.mode && !MODES[arg.mode]) delete arg.mode;
        Object.assign(this.settings, pick(arg, ['mode', 'category', 'count', 'customCount', 'seconds', 'answerSeconds', 'scoresEvery', 'bombs']));
        this.settings.bombs = BOMB_COUNTS.includes(+this.settings.bombs) ? +this.settings.bombs : 5;
        if (arg.tiebreak !== undefined) this.settings.tiebreak = !!arg.tiebreak;
        if (arg.practice !== undefined) this.settings.practice = !!arg.practice;
        this.settings.scoresEvery = clamp(Math.round(+this.settings.scoresEvery || 0), 0, 50);
        this.settings.count = clamp(+this.settings.count || 10, 1, 50);
        this.settings.customCount = clamp(+this.settings.customCount || 0, 0, 200);
        this.settings.seconds = clamp(+this.settings.seconds || 15, 3, 120);
        this.settings.answerSeconds = clamp(+this.settings.answerSeconds || 5, 2, 30);
        this.settings.category = String(this.settings.category || 'any');
        return this.changed();
      case 'kick':
        return this.removePlayers([arg.id]);
      case 'removeAll':                                            // everyone, at any time ('undoRemove' puts them back)
        this.claim = null;
        return this.removePlayers(this.players.concat(this.away).map(p => p.id));
      case 'undoRemove': return this.undoRemove();
      case 'rename': {
        const p = this.players.concat(this.away).find(x => x.id === arg.id);
        if (p && arg.name) p.name = String(arg.name).slice(0, 16);
        return this.changed();
      }
      case 'sound': {                                              // assign a buzzer sound (null = built-in beep)
        const p = this.players.find(x => x.id === arg.id);
        if (!p) return;
        p.sound = this.soundList.includes(arg.sound) ? arg.sound : null;
        if (this.phase !== 'answering') this.emit('fx', { kind: 'buzz', slot: p.slot, sound: p.sound, preview: true });   // let the host hear it
        return this.changed();
      }
      case 'adjust': {
        const p = this.players.find(x => x.id === arg.id);
        if (p) this.setScore(p, p.score + (+arg.delta || 0));
        return;
      }
      case 'setScore': { this.setScore(this.players.find(x => x.id === arg.id), arg.score); return; }
      case 'start': this.claim = null; return this.start();
      case 'claimSkip': case 'claimBack': case 'claimStop': return this.claimAction(a);
      case 'mini': return this.startMini(arg.game);
      case 'rules':                                               // the start screen: the rules full screen (or not)
        if (this.phase !== 'intro') return;
        this.rulesOn = arg.on !== undefined ? !!arg.on : !this.rulesOn;
        return this.changed();
      case 'practice':                                            // a practice question now (from the start screen, or after one)
        if (this.phase === 'intro' || (this.phase === 'reveal' && this.practice)) { if (!this.players.length) return this.emit('message', 'Nobody has joined yet - each player presses their red buzzer.'); this.rulesOn = false; return this.practiceQuestion(); }
        return;
      case 'miniEnd': return this.endMini();
      case 'next': return this.next();
      case 'pause': return this.paused ? this.resume() : this.pause();
      case 'playClip': return this.playClip();
      case 'resume': return this.resume();
      case 'stop': if (this.phase === 'answering') { this.paused = null; this.note('Host stopped the timer.'); this.toReveal(); } return;
      case 'skip':
        if (this.phase === 'bomb') { if (this.bomb.stage === 'live' && !this.bomb.wait) this.bombQuestion(); return; }
        if (!['question', 'answering', 'reveal'].includes(this.phase)) return;
        if (this.practice) { this.practice = null; for (const p of this.players) p.gained = 0; this.note('Practice question skipped.'); return this.nextQuestion(); }
        this.note(this.tiebreak ? 'Tie-breaker question skipped.' : `Question ${this.qIndex + 1} skipped (no points).`);
        for (const p of this.players) p.gained = 0;
        return this.tiebreak ? this.tiebreakQuestion() : this.nextQuestion();
      case 'scores': if (this.phase === 'reveal' && !this.tiebreak && !this.practice) this.toScores(); return;
      case 'skipScores': if (this.phase === 'reveal' && !this.tiebreak && !this.practice) this.nextQuestion(); return;   // straight on, no leaderboard
      case 'cover': return this.toCover();
      case 'coverJoin': if (this.phase === 'cover') { this.coverJoin = arg.on !== undefined ? !!arg.on : !this.coverJoin; this.changed(); } return;
      case 'resetNight': this.resetNight(); return this.changed();
      case 'end':
        if (this.phase === 'intro' || this.phase === 'loading') return this.backToSetup();
        if (!this.between) this.toFinal(!!this.tiebreak);   // ending a tie-breaker: shared first place
        return;
      case 'lobby': if (this.phase === 'intro') return this.backToSetup(); this.reset(); return this.changed();   // keep scores
      case 'reload': if (this.phase === 'intro') return this.start(); return;     // try to fetch the questions again
      case 'checkOnline': {
        const st = await questions.checkSources();
        this.emit('message', Object.values(st).map(x => `${x.name}: ${x.ok ? 'working' : x.detail}`).join('. ') + '.');
        return this.changed();
      }
      case 'resetScores': for (const p of this.players.concat(this.away)) p.score = 0; return this.changed();
      case 'volume': this.volume = clamp(arg.value !== undefined ? +arg.value : this.volume + (+arg.delta || 0), 0, 10); return this.changed();
      case 'option':                                               // settings menu: allowed at any time
        if (arg.virtualPads !== undefined) this.settings.virtualPads = !!arg.virtualPads;
        if (arg.theme !== undefined) this.settings.theme = /^[\w][\w .()-]{0,60}$/.test(String(arg.theme)) ? String(arg.theme) : 'default';
        if (arg.themeFx !== undefined) this.settings.themeFx = !!arg.themeFx;
        if (arg.hallOfFame !== undefined) this.settings.hallOfFame = !!arg.hallOfFame;
        for (const k of SWITCHES) if (arg[k] !== undefined) this.settings[k] = !!arg[k];
        if (arg.guardSeconds !== undefined) this.settings.guardSeconds = clamp(Math.round(+arg.guardSeconds) || 5, 3, 10);
        if (arg.stepReveal !== undefined) {
          this.settings.stepReveal = !!arg.stepReveal;
          if (!this.settings.stepReveal && this.phase === 'question') this.revealed = this.q.answers.length;
        }
        return this.changed();
      case 'teams': {                                              // { on, count, name: [i, text] }
        if (!this.between && this.phase !== 'intro') return;
        const t = this.settings.teams;
        if (arg.count) t.count = clamp(+arg.count || 2, 2, 4);
        if (Array.isArray(arg.name) && arg.name[0] >= 0 && arg.name[0] < 4) t.names[arg.name[0]] = String(arg.name[1] || '').trim().slice(0, 20) || TEAM_NAMES[arg.name[0]];
        if (arg.on !== undefined) {
          const was = t.on; t.on = !!arg.on;
          if (t.on && !was && this.players.every(p => !(p.team >= 0 && p.team < t.count))) this.shuffleTeams();
        }
        this.fixTeams();
        return this.changed();
      }
      case 'team': {
        const p = this.players.find(x => x.id === arg.id);
        if (p && +arg.team >= 0 && +arg.team < this.settings.teams.count) p.team = +arg.team;
        return this.changed();
      }
      case 'shuffleTeams': if (this.teamsOn && (this.between || this.phase === 'intro')) { this.shuffleTeams(); this.changed(); } return;
    }
  }

  // Load the questions, then show the quiz start screen (players can still join there)
  async start() {
    if (!this.between && this.phase !== 'intro') return;
    if (this.phase !== 'intro') this.fromCover = this.phase === 'cover';     // where "Change the quiz" goes back to
    this.reset();
    this.phase = 'loading';
    this.changed();
    const s = this.settings;
    const custom = s.source === 'custom' ? s.custom : null;
    let res;
    const count = custom ? (s.customCount || 200) : s.mode === 'bomb' ? Math.min(50, Math.max(s.count, s.bombs * 8)) : s.count;
    try { res = await questions.getQuestions({ level: s.level, category: s.category, count, custom }); }
    catch (e) { this.emit('message', `Couldn't start: ${e.message}`); return this.backToSetup(); }
    if (this.phase !== 'loading') return; // host bailed out
    if (!res.questions.length) { this.emit('message', 'The question sites sent no questions for that. Try another category or level.'); return this.backToSetup(); }
    if (s.freshScores) for (const p of this.players.concat(this.away)) p.score = 0;
    this.questions = res.questions;
    this.mainCount = res.questions.length;       // tie-breaker questions get added after these
    this.board = this.snapshot();
    this.started = { at: Date.now(), scores: this.snapshot() };   // scores carry on between quizzes, so remember where they started
    this.load = { source: res.source, note: res.note, custom: !!custom, credit: res.credit || '', creditUrl: res.creditUrl || '' };
    this.phase = 'intro';
    this.note(`${res.questions.length} questions ready${res.source ? ` (${res.source})` : ''}.`);
    this.emit('fx', { kind: 'intro' });
    this.changed();
  }

  // Back to choosing a quiz: the cover screen if that's where the host came from, otherwise the lobby
  backToSetup() {
    this.reset();
    if (this.fromCover) this.phase = 'cover';
    this.changed();
  }

  next() {
    if (this.phase === 'minigame') return this.miniNext();
    if (this.paused) return this.resume();
    if (this.phase === 'bomb') return this.bombNext();
    if (this.between) return this.start();
    if (this.phase === 'intro') {
      if (!this.players.length) return this.emit('message', 'Nobody has joined yet - each player presses their red buzzer.');
      this.rulesOn = false;
      if (this.mode === 'bomb') return this.bombStart();
      return this.nextQuestion();                               // a practice question is the host's choice on the start screen
    }
    if (this.phase === 'question') {
      if (this.hasClip && this.clipPlays === 0) return this.playClip();        // play the clip first
      if (this.revealed < this.q.answers.length) { this.revealed++; this.emit('fx', { kind: 'answer' }); return this.changed(); }
      return this.startTimer();
    }
    if (this.phase === 'answering') return this.cq && this.cq.stage === 'wait' ? this.openBuzzers() : this.toReveal();
    if (this.phase === 'reveal' && this.practice) { this.practice = null; return this.nextQuestion(); }   // now for real
    if (this.phase === 'reveal' && this.tiebreak) return this.tiebreak.winner ? this.toFinal(true) : this.tiebreakQuestion();
    if (this.phase === 'reveal') return this.scoresDue() ? this.toScores() : this.nextQuestion();
    if (this.phase === 'scores') return this.nextQuestion();
    if (this.phase === 'tiebreak') return this.tiebreakQuestion();
  }

  // ---- leaderboard between questions ----
  snapshot() { return Object.fromEntries(this.players.map(p => [p.id, p.score])); }

  scoresDue() {
    const every = this.settings.scoresEvery, done = this.qIndex + 1;
    return this.settings.autoScores && every > 0 && done < (this.mainCount || this.questions.length) && done % every === 0;
  }

  toScores() {
    this.boardPrev = this.board || {};
    this.board = this.snapshot();
    this.phase = 'scores';
    this.note(`Scoreboard after question ${this.qIndex + 1}.`);
    this.emit('fx', { kind: 'scores' });
    this.changed();
  }

  nextQuestion() {
    clearTimeout(this.tHandle);
    this.paused = null;
    this.qIndex++;
    if (this.qIndex >= (this.mainCount || this.questions.length) || this.tiebreak) return this.toFinal();
    for (const p of this.players) this.clearAnswer(p);
    this.phase = 'question';
    this.revealed = this.settings.stepReveal ? 0 : this.q.answers.length;
    this.timer = null;
    this.cq = null;
    this.clipPlays = 0;
    this.clipState = null;
    this.note(`Question ${this.qIndex + 1} of ${this.questions.length} on screen.`);
    this.changed();
  }

  // Host unlocks the buzzers: the timer starts now
  startTimer() {
    if (this.phase !== 'question') return;
    this.phase = 'answering';
    this.pressing = {};
    if (this.isClassic) this.cq = { stage: 'buzz', round: 1, buzzer: null, wrong: [], order: [], strikes: {}, culprit: null,
                                    out: new Set(this.tiebreak ? this.players.filter(p => !this.tiebreak.ids.includes(p.id)).map(p => p.id) : []) };
    if (this.cq && this.settings.guard) return this.guardStart(this.settings.guardSeconds);
    this.openBuzzers();
  }

  toReveal() {
    clearTimeout(this.tHandle);
    if (this.phase !== 'answering') return;
    this.paused = null;
    if (this.cq) { this.cq.stage = 'done'; this.cq.buzzer = null; }
    if (this.practice) for (const p of this.players) p.gained = 0;      // practice: right or wrong, but no points
    for (const p of this.players) p.score += p.gained;
    this.tallyQuestion();
    const winners = this.players.filter(p => p.gained > 0);
    this.note(this.practice ? `Practice answer: ${LETTERS[this.q.correct]}. ${this.players.filter(p => p.correct).length} got it right.`
      : `Answer: ${LETTERS[this.q.correct]}. ${winners.length ? winners.map(p => `${p.name} +${p.gained}`).join(', ') : 'Nobody scored.'}`);
    this.phase = 'reveal';
    this.revealAt = Date.now();
    this.emit('fx', { kind: 'reveal', anyCorrect: this.players.some(p => p.correct) });
    this.changed();
  }

  toFinal(skipTiebreak = false) {
    clearTimeout(this.tHandle); clearTimeout(this.bombWait);
    this.bomb = null;
    this.paused = null;
    if (!skipTiebreak && !this.tiebreak && this.settings.tiebreak) {
      const tie = this.tieInfo();
      if (tie) return this.toTiebreak(tie);
    }
    this.tiebreak = null;
    this.practice = null;
    this.cq = null;
    this.phase = 'final';
    this.revealAt = Date.now();
    const result = this.resultSummary();
    if (result) { this.tallyQuiz(); this.lastQuiz = { quiz: result.quiz, winners: result.winners }; }
    if (result) this.emit('finished', result);                   // the server saves it in the results history
    this.emit('fx', { kind: 'final' });
    this.changed();
  }

  // The quiz that just finished, for the results history (null if no question was asked)
  resultSummary() {
    if (!this.started || this.qIndex < 0) return null;
    const st = this.settings, start = this.started.scores || {}, bomb = st.mode === 'bomb';
    const placed = (list) => {                                    // 1st, 2nd... (level scores share a place)
      const sorted = list.slice().sort((a, b) => b.score - a.score);
      sorted.forEach((x, i) => { x.place = i && x.score === sorted[i - 1].score ? sorted[i - 1].place : i + 1; });
      return sorted;
    };
    const players = placed(this.players.map(p => ({ name: p.name, score: p.score, gained: p.score - (start[p.id] || 0),
      team: this.teamsOn ? (this.settings.teams.names[p.team] || null) : null, phone: !!p.virtual })));
    const teams = this.teamsOn ? placed(this.teamList().filter(t => t.members.length).map(t => ({ name: t.name, colour: t.colour, score: t.score,
      gained: t.members.reduce((n, p) => n + p.score - (start[p.id] || 0), 0), members: t.members.map(p => p.name) }))) : null;
    const top = (teams || players).filter(x => x.place === 1 && x.score > 0);
    const played = Math.min(this.qIndex + 1, this.mainCount || this.questions.length);
    return {
      quiz: this.quizName(), mode: st.mode, modeName: MODES[st.mode], custom: !!(this.load && this.load.custom),
      source: (this.load && this.load.source) || '', credit: (this.load && this.load.credit) || '',
      questions: played, of: bomb ? null : this.mainCount, ended: !bomb && played < (this.mainCount || 0),
      carried: this.players.some(p => start[p.id]), started: new Date(this.started.at).toISOString(),
      players, teams, winners: top.map(x => x.name), winnerScore: top.length ? top[0].score : 0,
    };
  }

  quizName() {
    const st = this.settings;
    const quizTitle = st.source === 'custom' && st.custom ? ((questions.listCustom().find(q => q.file === st.custom) || {}).title || '') : null;
    const levelLabel = (questions.LEVELS[st.level] || {}).label;
    return quizTitle || `${levelLabel} quiz${st.category !== 'any' ? ` - ${questions.catName(st.category)}` : ''}`;
  }

  // Restore settings saved from a previous run (ignoring anything invalid)
  restore(saved) {
    if (!saved || typeof saved !== 'object') return;
    const st = saved.settings || {};
    if (MODES[st.mode]) this.settings.mode = st.mode;
    if (questions.LEVELS[st.level]) this.settings.level = st.level;
    if (typeof st.category === 'string') this.settings.category = st.category;
    if (st.custom) {                                       // a quiz moved into a category folder is found again by its file name
      const ok = questions.listCustom().filter(q => !q.error), base = String(st.custom).split('/').pop();
      const q = ok.find(x => x.file === st.custom) || ok.find(x => x.file.split('/').pop() === base);
      if (q) this.settings.custom = q.file;
    }
    this.settings.source = st.source === 'custom' && this.settings.custom ? 'custom' : 'online';
    for (const [k, lo, hi] of [['count', 1, 50], ['seconds', 3, 120], ['answerSeconds', 2, 30], ['customCount', 0, 200]]) if (+st[k]) this.settings[k] = clamp(+st[k], lo, hi);
    if (typeof st.stepReveal === 'boolean') this.settings.stepReveal = st.stepReveal;
    if (typeof st.tiebreak === 'boolean') this.settings.tiebreak = st.tiebreak;
    if (typeof st.practice === 'boolean') this.settings.practice = st.practice;
    if (BOMB_COUNTS.includes(+st.bombs)) this.settings.bombs = +st.bombs;
    if (typeof st.theme === 'string' && /^[\w][\w .()-]{0,60}$/.test(st.theme)) this.settings.theme = st.theme;
    if (typeof st.themeFx === 'boolean') this.settings.themeFx = st.themeFx;
    if (typeof st.hallOfFame === 'boolean') this.settings.hallOfFame = st.hallOfFame;
    for (const k of SWITCHES) if (typeof st[k] === 'boolean') this.settings[k] = st[k];
    if (+st.guardSeconds) this.settings.guardSeconds = clamp(Math.round(+st.guardSeconds), 3, 10);
    if (st.teams && typeof st.teams === 'object') {
      const t = this.settings.teams;
      t.on = !!st.teams.on; t.count = clamp(+st.teams.count || 2, 2, 4);
      if (Array.isArray(st.teams.names)) st.teams.names.slice(0, 4).forEach((n, i) => { if (typeof n === 'string' && n.trim()) t.names[i] = n.trim().slice(0, 20); });
    }
    if (st.scoresEvery !== undefined && +st.scoresEvery >= 0) this.settings.scoresEvery = clamp(Math.round(+st.scoresEvery), 0, 50);
    if (typeof st.virtualPads === 'boolean') this.settings.virtualPads = st.virtualPads;
    if (saved.volume !== undefined) this.volume = clamp(+saved.volume || 0, 0, 10);
  }

  changed() { this.emit('change'); }
}

// Add each part's methods to the Game (a name used twice is a mistake, so it stops)
for (const file of [
  './players',
  './between',
  './practice',
  './tie-breaker',
  './view',
  './modes/classic',
  './modes/buzz-if-you-know',
  './modes/fastest-finger',
  './modes/pass-the-bomb',
  './mini-games/mini-games',
  './mini-games/ten-seconds',
  './mini-games/reaction-race',
  './mini-games/button-mash',
  './mini-games/colour-memory',
]) {
  const part = require(file).prototype;
  for (const name of Object.getOwnPropertyNames(part)) {
    if (name === 'constructor') continue;
    if (Object.prototype.hasOwnProperty.call(Game.prototype, name)) throw new Error(`Game.${name} is in two places (${file})`);
    Object.defineProperty(Game.prototype, name, Object.getOwnPropertyDescriptor(part, name));
  }
}

module.exports = { Game, COLOURS, MODES, TEAM_COLOURS, MAX_PLAYERS, RULES };
