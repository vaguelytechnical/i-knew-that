// Audience display: the theme's pictures and its moving extras (falling snow...).
// ---------- theme pictures: themes/<theme>/<name>, chosen in the host's Settings ----------
// Every picture a theme can have (themes/<theme>/<name>.webp, .png or .jpg: any format)
const THEME_FILES = ['answer-blue', 'answer-empty', 'answer-green', 'answer-orange', 'answer-yellow', 'background', 'button-blue', 'button-green', 'button-orange', 'button-yellow', 'card', 'dome-blue', 'dome-green', 'dome-off', 'dome-on', 'dome-orange', 'dome-yellow', 'logo', 'media-frame', 'pause-icon', 'pill-warn', 'pill', 'podium-empty', 'podium-right', 'podium-wrong', 'podium', 'question-panel', 'row-gold', 'row', 'step-gold', 'step', 'tag-cyan', 'tag-green', 'tag-orange', 'tag-pink', 'tag-red', 'tag-white', 'tag-yellow', 'tile-highlight', 'tile'];
let themeNow = null;
function applyTheme(name) {
  name = name || 'default';
  if (name === themeNow) return;
  themeNow = name;
  const v = encodeURIComponent(name), root = document.documentElement.style;
  for (const f of THEME_FILES) root.setProperty('--g-' + f, `url("/theme/${f}?t=${v}")`);
  $('themeCss').href = `/theme/theme.css?t=${v}`;
}

// ---------- theme extras: moving particles (falling snow...) ----------
// A theme's theme.css turns them on with --fx-count and styles "#fx i". Each particle gets four random numbers
// (--r1 to --r4, between 0 and 1) to vary its place, size, speed and delay. They are small, so they cost the PC
// little, and they stop during questions and the pause screen so the timer and buzzers get its full attention.
let fxCount = -1;
function updateFx() {
  const box = $('fx');
  const n = Math.max(0, Math.min(150, parseInt(getComputedStyle(document.documentElement).getPropertyValue('--fx-count'), 10) || 0));
  if (n !== fxCount) {
    fxCount = n;
    const r = () => Math.random().toFixed(3);
    box.innerHTML = Array.from({ length: n }, () => `<i style="--r1:${r()};--r2:${r()};--r3:${r()};--r4:${r()}"></i>`).join('');
  }
  const quiet = !S || S.paused || S.settings.themeFx === false || ['loading', 'question', 'answering', 'reveal'].includes(S.phase);
  box.classList.toggle('off', !n || quiet);
  SWAY.want = !quiet && !matchMedia('(prefers-reduced-motion: reduce)').matches
    && parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--curtain-sway')) > 0;
  if (SWAY.want && !SWAY.raf) SWAY.raf = requestAnimationFrame(swayFrame);
}

// ---------- the curtains swaying ----------
// A theme whose background is curtains can make them sway gently, as if there's a breeze behind them: theme.css sets
// --curtain-sway:1 (bigger numbers sway more). The background picture is drawn again over itself with the hanging
// fabric rippling slowly from side to side and catching the light: the top of it stays put (it's fixed to the rail)
// and the floor stays still. It's drawn by the graphics chip (WebGL), 30 times a second. Like the moving extras, it
// stops during questions and the pause screen (settling back to still first), when the host turns off "Moving extras"
// in Settings, or if the PC is set to reduce motion. Without WebGL the background just stays still.
const SWAY = { want: false, ok: true, gl: null, loc: null, tex: null, img: null, theme: null, ready: false, raf: 0, last: 0, level: 0 };
const SWAY_VERT = 'attribute vec2 p; varying vec2 s; void main() { s = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }';
const SWAY_FRAG = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D img; uniform vec2 scale, off; uniform float t, amp; varying vec2 s;
void main() {
  vec2 uv = s * scale + off;                                   // the picture's own coordinates ("cover", like the page's background)
  float hang = smoothstep(.04, .8, uv.y) * (1. - smoothstep(.79, .86, uv.y));   // still at the rail and on the floor
  float a = uv.x * 22. + t * .9 + uv.y * 4., b = uv.x * 9. - t * .6 + 1.3 + uv.y * 2., c = uv.x * 41. + t * 1.4;
  float dx = amp * hang * (.55 * sin(a) + .35 * sin(b) + .1 * sin(c));
  float shade = 1. + hang * amp * (6. * cos(a) + 3.5 * cos(b));   // the folds catch the light as they move
  gl_FragColor = vec4(texture2D(img, vec2(clamp(uv.x + dx, 0., 1.), uv.y)).rgb * shade, 1.);
}`;
function swaySetup() {
  const c = $('sway'), gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false });
  if (!gl) return false;
  const shader = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null; };
  const vs = shader(gl.VERTEX_SHADER, SWAY_VERT), fs = shader(gl.FRAGMENT_SHADER, SWAY_FRAG);
  if (!vs || !fs) return false;
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  SWAY.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, SWAY.tex);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  SWAY.loc = { scale: gl.getUniformLocation(prog, 'scale'), off: gl.getUniformLocation(prog, 'off'), t: gl.getUniformLocation(prog, 't'), amp: gl.getUniformLocation(prog, 'amp') };
  c.addEventListener('webglcontextlost', () => { SWAY.ok = false; c.classList.remove('on'); });
  SWAY.gl = gl;
  return true;
}
function swayFrame(now) {
  SWAY.raf = 0;
  const target = SWAY.want && !(typeof IN !== 'undefined' && IN.idle) && !document.hidden ? 1 : 0;   // (nothing to see behind closed curtains)
  if (!SWAY.ok || (!target && SWAY.level <= 0)) { $('sway').classList.remove('on'); SWAY.level = 0; return; }
  SWAY.raf = requestAnimationFrame(swayFrame);
  if (now - SWAY.last < 32) return;                             // 30 frames a second is plenty
  const dt = Math.min(.1, (now - SWAY.last) / 1000); SWAY.last = now;
  if (!SWAY.gl && !swaySetup()) { SWAY.ok = false; return; }
  const gl = SWAY.gl, c = gl.canvas;
  if (SWAY.theme !== themeNow) {                                // (re)load this theme's background picture
    SWAY.theme = themeNow; SWAY.ready = false;
    const img = SWAY.img = new Image();
    img.onload = () => { if (SWAY.img !== img) return; gl.bindTexture(gl.TEXTURE_2D, SWAY.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); SWAY.ready = true; };
    img.src = `/theme/background?t=${encodeURIComponent(themeNow)}`;
  }
  if (!SWAY.ready) return;
  SWAY.level = Math.max(0, Math.min(1, SWAY.level + (target ? dt : -dt) / 1.5));   // ease in and out over 1.5 seconds
  const r = Math.min(2, devicePixelRatio || 1), W = Math.round(innerWidth * r), H = Math.round(innerHeight * r);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; gl.viewport(0, 0, W, H); }
  const iw = SWAY.img.naturalWidth, ih = SWAY.img.naturalHeight, k = Math.max(c.width / iw, c.height / ih);
  const sx = c.width / (iw * k), sy = c.height / (ih * k);
  const strength = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--curtain-sway')) || 1;
  gl.uniform2f(SWAY.loc.scale, sx, sy); gl.uniform2f(SWAY.loc.off, (1 - sx) / 2, (1 - sy) / 2);
  gl.uniform1f(SWAY.loc.t, (now / 1000) % 3600); gl.uniform1f(SWAY.loc.amp, .009 * strength * SWAY.level * SWAY.level * (3 - 2 * SWAY.level));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  $('sway').classList.add('on');
}

// Started by start.js, once every part of the page has loaded
function startTheme() {
  applyTheme('default');
  $('themeCss').addEventListener('load', updateFx);
}
