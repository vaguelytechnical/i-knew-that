// Host panel: starts it, once every part has loaded (index.html loads this file last).
// Each part's start function adds its buttons' handlers and timers, in the order of the files.
startConnection();
startAreas();
startLayout();
startPlayers();
startSettings();
startKeepAwake();
startPin();
startResults();
startQuestions();
startPresets();
startMiniGames();
startBottomBar();
arrange();
connect();
