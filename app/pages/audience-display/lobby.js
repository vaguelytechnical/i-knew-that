// Audience display: the lobby and its seats.
// ---------- seats (lobby + start screen) ----------
// One seat per buzzer handset (4 per set of buzzers, up to the 20-player limit). Phone players pop in as extra seats
// as they join. Players keep their seat number (slot), so a free seat lights up in place when its buzzer joins.
const maxPlayers = () => S.maxPlayers || 20;
function seatList() {
  const buzzerPlayers = S.players.filter(p => !p.virtual).length;
  const free = Math.max(0, Math.min(Math.min(S.handsets || 0, maxPlayers()) - buzzerPlayers, maxPlayers() - S.players.length));
  const total = S.players.length + free, bySlot = new Map(S.players.map(p => [p.slot, p])), list = [];
  let freeLeft = free;
  for (let slot = 1; list.length < total && slot <= 99; slot++) {
    const p = bySlot.get(slot);
    if (p) list.push({ slot, p });
    else if (freeLeft > 0) { list.push({ slot, p: null }); freeLeft--; }
  }
  return list;
}
// Lays the seats out in one row (up to 8) or two, sized to fit, and says how many rows it used
function fillSeats(box) {
  const seats = seatList(), n = seats.length, rows = n > 8 ? 2 : 1, cols = Math.max(1, Math.ceil(n / rows));
  box.classList.toggle('two', rows === 2);
  box.classList.toggle('tight', cols > 8);
  const cap = rows === 2 ? '9.6vw' : '10.6vw';
  box.style.gridTemplateColumns = `repeat(${cols}, min(${cap}, calc((var(--avail) - ${cols - 1} * var(--gap)) / ${cols})))`;
  const have = new Map([...box.children].map(el => [+el.dataset.slot, el])), first = !box.dataset.filled;
  box.dataset.filled = '1';
  seats.forEach(({ slot, p }, i) => {
    let el = have.get(slot);
    if (!el) {
      el = document.createElement('div'); el.dataset.slot = slot;
      el.innerHTML = '<div class="dome"></div><div class="base"><div class="nm"></div><div class="sc"></div></div>';
      if (!first) { el._new = true; setTimeout(() => { el._new = false; el.classList.remove('new'); }, 700); }   // pops in
    }
    have.delete(slot);
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
    el.className = 'podium' + teamCls(p) + (p ? ' lit' : ' empty') + (el._new ? ' new' : '');
    el.querySelector('.nm').textContent = p ? p.name : (rows === 2 || S.padQr || box.id === 'introSeats' ? 'Free' : 'Free seat');
    el.querySelector('.sc').textContent = p ? (p.score ? `${p.score} pts` : p.virtual ? 'Phone' : 'Ready') : '\u00a0';
  });
  have.forEach(el => el.remove());
  return rows;
}

// ---------- lobby ----------
function renderLobby() {
  show('lobby'); builtQ = null;
  logoSparkle();
  const pads = !!S.padQr, buzz = (S.handsets || 0) > 0;
  $('lobby').classList.toggle('tworows', fillSeats($('lobbySeats')) === 2);
  // How to join, or (nothing to play with yet) a faint breathing line instead of seats
  const join = S.players.length >= maxPlayers() ? 'Everyone\u2019s in. The game is full!'
    : buzz && pads ? 'Press your <b>red buzzer</b>, or scan the code, to join' : buzz ? 'Press your <b>red buzzer</b> to join'
    : pads && S.players.length ? 'Scan the code to join on your phone' : '';
  if ($('lobbyJoin')._h !== join) { $('lobbyJoin')._h = join; $('lobbyJoin').innerHTML = join; }
  $('lobbyJoin').style.display = join ? '' : 'none';
  const msg = buzz || (pads && S.players.length) ? '' : pads ? 'Join the Wi-Fi and scan the code to play'
    : 'Please attach PlayStation 2 or 3 Buzz! controllers';
  $('lobbyMsg').textContent = msg; $('lobbyMsg').classList.toggle('on', !!msg);
  $('lobby').classList.toggle('with-pads', pads);
  $('padBox').style.display = pads ? 'block' : 'none';
  const ap = S.appliance;
  $('clickHint').style.display = ap ? 'none' : '';
  requestAnimationFrame(hintRoom);                                        // (one measurement per update)
  // The small print: who the questions come from, then sounds/credits.txt (music that needs a credit), as one paragraph
  const c = S.credits || { questions: [], sounds: [] };
  const credits = `Questions from ${c.questions.map(esc).join(', ')}.` + (c.sounds.length ? ' ' + c.sounds.map(esc).join(' ') : '');
  if ($('credits')._h !== credits) { $('credits')._h = credits; $('credits').innerHTML = credits; }
  if ($('version').textContent !== (S.version ? 'v' + S.version : '')) $('version').textContent = S.version ? 'v' + S.version : '';
  const qc = isCustom() && S.customChosen ? creditHtml(S.customChosen.credit, S.customChosen.creditUrl) : '';
  if ($('lobbyCredit')._h !== qc) { $('lobbyCredit')._h = qc; $('lobbyCredit').innerHTML = qc; }
  // Phones: join the Wi-Fi, then scan the code (it opens the buzzer page in the phone's browser)
  const wifi = ap && ap.wifiName && ap.wifi !== 'none'
    ? `Join the Wi-Fi <b>${esc(ap.wifiName)}</b>${ap.wifiPass ? `, password <b>${esc(ap.wifiPass)}</b>,` : ''} first`
    : 'Your phone must be on the same Wi-Fi as this PC';
  if ($('padWifi')._h !== wifi) { $('padWifi')._h = wifi; $('padWifi').innerHTML = wifi; }
  if (pads && $('padQr').dataset.url !== S.padUrl) { $('padQr').innerHTML = S.padQr; $('padQr').dataset.url = S.padUrl; }
  // Big: what's being played, and how many are in
  const what = isCustom() ? (S.quizTitle || 'Custom quiz') : S.settings.category === 'any' ? 'Mixed categories' : catName();
  $('lobbyWhat').innerHTML = `<span class="lq-cat ${what.length > 22 ? 'long' : ''}">${esc(what)}</span><span class="tag ${modeClass()}">${esc(modeName())}</span>` + (isCustom() ? '' : levelTag());
  const n = S.players.length, st = S.settings;
  const stats = [[qCount(), 'questions', ''], [st.seconds, `seconds to ${st.mode === 'classic' ? 'buzz in' : 'answer'}`, ''],
                 [n, n >= maxPlayers() ? 'players (full)' : n === 1 ? 'player' : 'players', 'players']];
  if (S.teams) S.teams.forEach(t => stats.push([t.slots.length, t.name, `team tc-${t.colour}`]));
  $('lobbyStats').innerHTML = stats.map(([v, l, c]) => `<div class="stat ${c}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  // Bottom right, small: what's still needed before playing (the Wi-Fi and the host panel; the middle of the screen
  // asks for buzzers). It goes once the host panel is connected and there's something to play with.
  const ws = ap && ap.wifiStatus, needBuzzers = !buzz && !pads, lines = [];
  if (!S.hostConnected || needBuzzers) {
    if (ws) lines.push(['', esc(ws.text)]);
    if (!S.hostConnected) lines.push(['warn', `Host not connected. Host controls: <b>${esc(S.hostAddr || '')}</b>`]);
    if (needBuzzers && !S.hidAvailable) lines.push(['warn', 'Buzzer driver missing: turn phone controllers on']);
  }
  const need = lines.map(([c, h]) => `<div class="${c}">${h}</div>`).join('');
  if ($('lobbyStatus')._h !== need) { $('lobbyStatus')._h = need; $('lobbyStatus').innerHTML = need; }
  // Bottom left: the hall of fame, from the results history (the host can turn it off in Results)
  const h = S.hall, last = h && h.last, names = list => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  const hall = !h || (!last && !h.top.length) ? '' : '<div class="ht">Hall of fame</div>'
    + (last ? `<div>Last winner${last.winners.length > 1 ? 's' : ''}: <b>${esc(names(last.winners))}</b>, ${esc(last.quiz)}</div>` : '')
    + (h.top.length ? `<div>Most wins: ${h.top.slice(0, 3).map(t => `<b>${esc(t.name)}</b> (${t.wins})`).join(', ')}</div>` : '');
  if ($('lobbyHall')._h !== hall) { $('lobbyHall')._h = hall; $('lobbyHall').innerHTML = hall; }
  requestAnimationFrame(() => requestAnimationFrame(hallRoom));            // after the small print has its height
}
// The hall of fame only shows where it has room: hidden if it would touch anything else on the lobby
function hallRoom() {
  const h = $('lobbyHall');
  h.style.visibility = '';
  if (!h.innerHTML || !$('lobby').classList.contains('on')) return;
  const a = h.getBoundingClientRect();
  const boxes = [...document.querySelectorAll('#lobbyStats .stat, #lobbySeats > *, #lobbyWhat > *, #lobbyStatus > *, #lobbyMsg.on, #padBox')];   // the things themselves, not their rows
  const hit = boxes.some(el => {
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  });
  if (hit) h.style.visibility = 'hidden';
}

// ---------- a little sparkle on the logo ----------
// A few small stars twinkle on the logo, each one somewhere new every time: on the edges of the bright parts of the
// logo picture (themes/<theme>/logo), where a letter meets its dark outline, so they land on the letters whatever the
// theme and show up against the outline. They stop if the PC is set to reduce motion.
const SPARK = { made: false, theme: null, spots: [], iw: 1, ih: 1 };
function logoSparkle() {
  if (SPARK.theme !== themeNow) {                                 // where the bright parts of this theme's logo are
    SPARK.theme = themeNow; SPARK.spots = [];
    const img = new Image();
    img.onload = () => {
      const w = 240, h = Math.max(1, Math.round(240 * img.naturalHeight / img.naturalWidth)), c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data, spots = [];
      const sum = i => d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2], bright = i => d[i * 4 + 3] > 200 && sum(i) > 480, dark = i => d[i * 4 + 3] < 60 || sum(i) < 180;
      for (let y = 2; y < h - 2; y++) for (let xx = 2; xx < w - 2; xx++) {
        const i = y * w + xx;
        if (bright(i) && (dark(i - 2) || dark(i + 2) || dark(i - 2 * w) || dark(i + 2 * w))) spots.push([(xx + .5) / w, (y + .5) / h]);
      }
      SPARK.spots = spots; SPARK.iw = img.naturalWidth; SPARK.ih = img.naturalHeight;
    };
    img.src = `/theme/logo?t=${encodeURIComponent(themeNow)}`;
  }
  if (SPARK.made) return;
  SPARK.made = true;
  const logo = document.querySelector('#lobby .logo');
  for (let i = 0; i < 4; i++) {
    const el = document.createElement('i');
    el.className = 'spark';
    el.style.animationDuration = `${1.5 + i * .35}s`; el.style.animationDelay = `${-i * .55}s`;
    el.addEventListener('animationiteration', () => moveSpark(el, logo));   // (it's invisible at that moment)
    logo.appendChild(el); moveSpark(el, logo);
  }
}
function moveSpark(el, logo) {
  const bw = logo.clientWidth, bh = logo.clientHeight;
  if (!bw || !bh) return;
  const k = Math.min(bw / SPARK.iw, bh / SPARK.ih), w = SPARK.iw * k, h = SPARK.ih * k;   // the picture's place in its box ("contain")
  const [u, v] = SPARK.spots.length ? SPARK.spots[Math.floor(Math.random() * SPARK.spots.length)] : [.15 + Math.random() * .7, .3 + Math.random() * .4];
  el.style.left = `${(((bw - w) / 2 + u * w) / bw * 100).toFixed(1)}%`;
  el.style.top = `${(((bh - h) / 2 + v * h) / bh * 100).toFixed(1)}%`;
}

