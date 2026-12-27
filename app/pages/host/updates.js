// Host panel: a new version of the game (the bar on the Quiz page, and Settings > About).
// What the game sends: S.update = { state, latest, notes, newer, blocked, mb, error, checked } (see app/host/updates.js)
var UPD_BUSY = {
  checking: 'Checking...',
  downloading: 'Downloading',
  installing: 'Putting the new files in...',
  restarting: 'Starting the new version. This page comes back by itself in a few seconds.'
};
var updLater = '';
function updReady() {
  return S.update && S.update.newer && !S.update.blocked;
}
function renderUpdate() {
  var u = S.update || {},
    busy = UPD_BUSY[u.state],
    quiz = S.phase !== 'lobby' && S.phase !== 'final' && S.phase !== 'cover';
  if (updLater === '') updLater = store.get('buzzHostLater') || 'none';
  show('navNew', !!u.newer);
  show('updBar', !!(updReady() && view === 'quiz' && between() && !busy && updLater !== u.latest && !u.failed));
  $('updBarText').textContent = "Version " + u.latest + " is out.";
  if (view !== 'settings') return;
  show('updNow', !!(updReady() && !busy));
  $('updNow').disabled = quiz;
  $('updNow').textContent = quiz ? 'Finish the quiz, then you can update' : "Update to version " + u.latest;
  show('updCheck', !u.newer && !busy);
  var line = busy ? busy + (u.state === 'downloading' ? u.mb ? ": " + u.mb + " MB so far..." : '...' : '') : u.newer ? "Version " + u.latest + " is out. You have " + S.version + "." : u.error ? '' : u.checked ? u.latest ? 'You have the newest version.' : 'No newer version yet.' : '';
  $('updLine').textContent = line;
  $('updError').textContent = !busy ? u.newer && u.blocked || u.error || (u.failed ? "Version " + u.latest + " didn't start on this PC, so this version was put back. Nothing was lost." : '') : '';
  show('updError', !!$('updError').textContent);
  $('updNotes').textContent = u.newer && !busy ? u.notes || '' : '';
  show('updNotes', !!$('updNotes').textContent);
  show('updKeep', !!(updReady() && !busy));
}
function updDismiss() {
  updLater = S.update.latest;
  store.set('buzzHostLater', updLater);
  renderUpdate();
}
function updInstall() {
  act('update', {
    do: 'install'
  });
}
// The game has started again as another version: this page needs to be the new one too
function updReload(v) {
  store.set('buzzHostUpdated', v);
  location.reload();
}
function updDone() {
  if (S.version && store.get('buzzHostUpdated') === S.version) {
    store.set('buzzHostUpdated', null);
    toast("Updated: this is version " + S.version + " now.");
  }
}
