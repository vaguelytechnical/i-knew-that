// The game's fixed numbers, names and rules, shared by the files in this folder.
// A number that only one game mode or mini game uses is at the top of that game's own file instead.

const BUZZED_IN_MS = 1500;                                // how long a buzzed-in player's name fills the screen
const MAX_PLAYERS = 20;                                   // 5 sets of Buzz! buzzers, or buzzers and phones together
const COLOURS = ['blue', 'orange', 'green', 'yellow']; // answer A..D, top to bottom like Buzz
const POINTS = 500;                                     // per correct answer (Buzz If You Know + Classic)
const FF_MAX = 1000, FF_MIN = 100;
const TIEBREAK_POINTS = 100;                            // the tie-breaker winner's bonus (enough to be first)
// everyone: all players answer with a colour. fastest: same, but quicker = more points.
// classic: red buzzer to buzz in, buzzer answers; if wrong, one steal for everyone else.
const MODES = { classic: 'Classic', everyone: 'Buzz If You Know', fastest: 'Fastest Finger', bomb: 'Pass the Bomb' };   // shown in this order
// Pass the Bomb: only the player holding the bomb answers. Right: points, and the bomb moves to the next player.
// Wrong: they keep it. The hidden fuse goes off after BOMB_FUSE ms, and whoever holds it loses BOMB_PENALTY.
const BOMB_FUSE = [20000, 40000];
const BOMB_RIGHT = 100, BOMB_PENALTY = 300;
const BOMB_SHOW = 900;                                   // ms to show right/wrong before the next question
const BOMB_COUNTS = [3, 5, 8, 10];
const TEAM_COLOURS = ['pink', 'teal', 'purple', 'lime'];
const TEAM_NAMES = ['Pink team', 'Teal team', 'Purple team', 'Lime team'];
const RULES = {
  everyone: `Everyone answers with a colour button. Every right answer scores ${POINTS}.`,
  fastest: `Everyone answers with a colour button. Right answers score ${FF_MAX} down to ${FF_MIN} - the quicker, the more points.`,
  classic: `Buzz in with red, then answer with a colour. Right scores ${POINTS}. Wrong, and someone else can buzz in to steal.`,
  bomb: `Only the player holding the bomb answers. Right scores ${BOMB_RIGHT} and passes the bomb on. Wrong, and you keep it. When it goes off, the holder loses ${BOMB_PENALTY}.`,
};
const JOIN_PHASES = ['lobby', 'intro', 'question', 'reveal', 'scores'];   // when a new player can press red to join
const LETTERS = 'ABCD';
const PAUSE_PHASES = ['intro', 'question', 'answering', 'reveal', 'scores', 'tiebreak', 'bomb'];
// Mini games: the numbers several of them share (each game's own rules and numbers are in its file in mini-games/)
const MINI_GAMES = { tensec: '10 Second Challenge', reaction: 'Reaction Race', mash: 'Button Mash', memory: 'Colour Memory' };
const MINI_COUNT_IN = 4000;     // ms from "Start" to GO (1 s get ready, then a beep each second: 3, 2, 1)
const MINI_TARGET = 10000;
const MINI_LIMIT = 30000;

// small helpers
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));

module.exports = {
  BUZZED_IN_MS, MAX_PLAYERS, COLOURS, POINTS, FF_MAX, FF_MIN,
  TIEBREAK_POINTS, MODES, BOMB_FUSE, BOMB_RIGHT, BOMB_PENALTY, BOMB_SHOW,
  BOMB_COUNTS, TEAM_COLOURS, TEAM_NAMES, RULES, JOIN_PHASES, LETTERS,
  PAUSE_PHASES, MINI_GAMES, MINI_COUNT_IN, MINI_TARGET, MINI_LIMIT, clamp,
  pick,
};
