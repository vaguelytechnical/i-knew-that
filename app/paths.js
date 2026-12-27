// Where everything lives. The game folder holds what you can change (quizzes, sounds, themes, players);
// the program itself is in app/, and data/ is this PC's own settings (made by the game).
const path = require('path');
const ROOT = path.join(__dirname, '..');
module.exports = {
  ROOT,
  APP: __dirname,
  PAGES: path.join(__dirname, 'pages'),                  // the audience display, host panel and phone pages
  BUILT_IN_QUESTIONS: path.join(__dirname, 'questions', 'built-in'),
  QUIZZES: path.join(ROOT, 'quizzes'),                   // your quizzes, in category folders
  SOUNDS: path.join(ROOT, 'sounds'),
  THEMES: path.join(ROOT, 'themes'),
  PLAYERS: path.join(ROOT, 'players'),                   // player presets
  DATA: path.join(ROOT, 'data'),
};
