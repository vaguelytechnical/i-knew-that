// Audience display: starts it, once every part has loaded (index.html loads this file last).
// Each part's start function adds its event handlers, timers and animation loops.
startSoundEffects();
startTheme();
startConnection();
startBasics();
startLeaderboard();
startMiniGames();
startQuestions();
startNeon();
startMusic();
startAnnouncer();

connect();
initMusic();
