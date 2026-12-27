// Audience display: the neon logo flickers now and then, like a real sign with a tube that's going.
//
// A theme with a neon logo sets --neon:1 in its theme.css. The letters are found in the logo picture itself, so a
// new logo needs no extra files. To put a letter "out", the logo is given a mask that fades just that letter.
// Never more than 3 blinks in a second, and mostly one letter at a time, so it's comfortable to watch.
const NEON = { theme: null, parts: [], dodgy: 0, timer: 0 };

function startNeon() { neonLater(5000); }
function neonLater(ms) { clearTimeout(NEON.timer); NEON.timer = setTimeout(neonFlicker, ms); }

// The letters: joined-up bright tubes, each with the glow nearest to it
function neonParts() {
  NEON.theme = themeNow; NEON.parts = [];
  const img = new Image(), theme = themeNow;
  img.onload = () => {
    if (theme !== themeNow) return;
    const w = 364, h = Math.max(1, Math.round(w * img.naturalHeight / img.naturalWidth)), c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, label = new Int16Array(w * h).fill(-1), found = [];
    for (let i = 0; i < w * h; i++) {
      if (label[i] >= 0 || d[i * 4 + 3] < 226) continue;
      const p = { x0: w, y0: h, x1: 0, y1: 0, n: 0, into: found.length }, todo = [i];
      label[i] = p.into;
      while (todo.length) {
        const j = todo.pop(), jx = j % w, jy = (j - jx) / w;
        p.n++; p.x0 = Math.min(p.x0, jx); p.x1 = Math.max(p.x1, jx); p.y0 = Math.min(p.y0, jy); p.y1 = Math.max(p.y1, jy);
        for (const k of [jx > 0 ? j - 1 : -1, jx < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < w * h && label[k] < 0 && d[k * 4 + 3] >= 226) { label[k] = p.into; todo.push(k); }
      }
      found.push(p);
    }
    // small bits (a reflection, the hole in an A, the lines by the buzzer) belong to the letter they're in or next to
    const big = found.filter(p => p.n >= w * h * .0022), gap = (p, q) => Math.hypot(Math.max(0, q.x0 - p.x1, p.x0 - q.x1), Math.max(0, q.y0 - p.y1, p.y0 - q.y1));
    const inside = (p, q) => p !== q && p.x0 >= q.x0 && p.x1 <= q.x1 && p.y0 >= q.y0 && p.y1 <= q.y1;
    if (!big.length) return;
    for (const p of found) {
      const home = big.find(q => inside(p, q)) || (big.includes(p) ? p : big.reduce((a, q) => gap(p, q) < gap(p, a) ? q : a));
      p.into = found.indexOf(home);
    }
    // spread each letter outwards, so every bit of glow goes with its nearest letter
    let edge = [];
    for (let i = 0; i < w * h; i++) if (label[i] >= 0) { label[i] = found[label[i]].into; edge.push(i); }
    while (edge.length) {
      const next = [];
      for (const j of edge) { const jx = j % w; for (const k of [jx > 0 ? j - 1 : -1, jx < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < w * h && label[k] < 0) { label[k] = label[j]; next.push(k); } }
      edge = next;
    }
    const mask = dim => {                                         // dim(label) = how bright that letter is, 0 to 1
      const m = x.createImageData(w, h);
      for (let i = 0; i < w * h; i++) m.data[i * 4 + 3] = 255 * dim(label[i]);
      const a = document.createElement('canvas'); a.width = w; a.height = h; a.getContext('2d').putImageData(m, 0, 0);
      const b = document.createElement('canvas'); b.width = w; b.height = h; const y = b.getContext('2d');
      y.filter = 'blur(1.2px)'; y.drawImage(a, 0, 0); y.filter = 'none'; y.globalCompositeOperation = 'destination-over';
      y.drawImage(a, 0, 0);                                       // (the blur thins the picture's outside edge: fill it back in)
      return `url(${b.toDataURL()})`;
    };
    NEON.parts = [...new Set(found.map(p => p.into))].map(id => ({ off: mask(l => l === id ? .13 : 1), low: mask(l => l === id ? .5 : 1) }));
    NEON.all = { off: mask(() => .45), low: mask(() => .7) };
    // used once out of sight, so each mask is ready the instant it's needed (a mask still loading would hide the whole logo)
    if (!NEON.warm) { NEON.warm = document.createElement('div'); NEON.warm.setAttribute('aria-hidden', 'true'); NEON.warm.style.cssText = 'position:fixed;left:0;bottom:0;opacity:.01;pointer-events:none'; document.body.appendChild(NEON.warm); }
    NEON.warm.innerHTML = '';
    for (const p of [...NEON.parts, NEON.all]) for (const m of [p.off, p.low]) { const e = document.createElement('div'); e.style.cssText = 'position:absolute;width:2px;height:1px;background:#000'; neonSet(e, m); NEON.warm.appendChild(e); }
    NEON.dodgy = Math.floor(Math.random() * NEON.parts.length);   // the one that plays up most tonight
  };
  img.src = `/theme/logo?t=${encodeURIComponent(themeNow)}`;
}

function neonSet(logo, mask) { logo.style.webkitMask = mask ? `${mask} center / contain no-repeat` : ''; }

// Is this theme's logo a neon one? (looked up again at most once a second)
function neonOn() {
  const now = performance.now();
  if (NEON.on === undefined || now - NEON.at > 1000) { NEON.at = now; NEON.on = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--neon')) > 0; }
  return NEON.on;
}

function neonFlicker() {
  const on = neonOn() && !(S && S.settings.themeFx === false)
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;   // ("Moving extras" in the host's Settings stops it too)
  if (on && themeNow && NEON.theme !== themeNow) neonParts();
  // which logo is showing: on the closed curtains (both its pictures), or on the lobby or the screen between quizzes
  const closed = $('curtainUp').classList.contains('on');
  const logos = !on || document.hidden ? [] : closed ? (IN.idle && IN.sign >= IDLE.sign ? [$('introLogo'), $('introNeon')] : []) : [...document.querySelectorAll('.screen.on .logo')].filter(l => l.clientWidth);
  if (!logos.length || !NEON.parts.length) return neonLater(1500);
  const r = Math.random, whole = r() < .1, part = whole ? NEON.all : NEON.parts[r() < .5 ? NEON.dodgy : Math.floor(r() * NEON.parts.length)];
  // [how bright, for how long]: a few uneven blinks, and sometimes the tube sticks off for a moment before it catches
  const steps = [];
  const blinks = whole ? 1 + Math.round(r()) : 1 + Math.floor(r() * 3);
  for (let i = 0; i < blinks; i++) steps.push([r() < .3 ? 'low' : 'off', 45 + r() * 70], [null, 290 + r() * 260 * r()]);
  if (!whole && r() < .4) steps.push(['off', 350 + r() * 650], ['low', 60 + r() * 60], [null, 300], ['low', 50], [null, 0]);
  let i = 0;
  const step = () => {
    if (i >= steps.length || (closed && !IN.idle)) { logos.forEach(l => neonSet(l, null)); return closed ? neonLater(4000 + r() * 8000) : neonLater(6000 + r() * 12000); }
    const [level, ms] = steps[i++];
    if (closed) IN.surge = .14;
    logos.forEach(l => neonSet(l, level && part[level])); NEON.timer = setTimeout(step, ms);
  };
  step();
}
