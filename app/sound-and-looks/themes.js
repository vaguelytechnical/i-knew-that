// Themes: themes/<theme>/<picture>. Anything a theme leaves out comes from themes/default.
// The audience display asks for pictures by name without the file type ("/theme/logo"), so a theme can use any
// picture format: .webp (smallest), .png, .jpg. If a folder has two versions of a picture, the newest file is used.
const fs = require('fs');
const path = require('path');
const { THEMES } = require('../paths');

const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.avif': 'image/avif', '.gif': 'image/gif',
                '.svg': 'image/svg+xml', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' };
const IMAGES = ['.webp', '.png', '.jpg', '.jpeg', '.avif', '.gif', '.svg'];
const safeName = n => typeof n === 'string' && /^[\w][\w .()-]{0,60}$/.test(n) && !n.includes('..');

let cache = { at: 0, list: ['default'] };
function list() {                                         // looked up again at most every 3 seconds
  if (Date.now() - cache.at < 3000) return cache.list;
  let dirs = [];
  try { dirs = fs.readdirSync(THEMES, { withFileTypes: true }).filter(d => d.isDirectory() && safeName(d.name)).map(d => d.name); } catch (e) {}
  cache = { at: Date.now(), list: ['default', ...dirs.filter(d => d !== 'default').sort()] };
  return cache.list;
}

// The file for "name" in one theme folder: exactly that file, or (a name with no file type, or a picture) the
// newest picture with that name in any format
function inFolder(theme, name) {
  const dir = path.join(THEMES, theme), ext = path.extname(name).toLowerCase();
  if (ext && !IMAGES.includes(ext)) { const f = path.join(dir, name); return fs.existsSync(f) ? f : null; }
  const want = (ext ? path.parse(name).name : name).toLowerCase();
  let best = null, bestT = -1;
  let names = []; try { names = fs.readdirSync(dir); } catch (e) { return null; }
  for (const f of names) {
    if (!IMAGES.includes(path.extname(f).toLowerCase()) || path.parse(f).name.toLowerCase() !== want) continue;
    let t = 0; try { t = fs.statSync(path.join(dir, f)).mtimeMs; } catch (e) { continue; }
    if (t > bestT) { best = path.join(dir, f); bestT = t; }
  }
  return best;
}

function serve(req, res, name, theme) {
  if (!safeName(name)) { res.writeHead(404); return res.end(); }
  const file = [safeName(theme) ? theme : null, 'default'].filter(Boolean).reduce((found, t) => found || inFolder(t, name), null);
  const type = file && TYPES[path.extname(file).toLowerCase()];
  if (!type) { res.writeHead(404); return res.end(); }
  let st; try { st = fs.statSync(file); } catch (e) { res.writeHead(404); return res.end(); }
  // Pictures are checked, not downloaded again, each time the audience display loads (304 if unchanged)
  const tag = `"${Math.floor(st.mtimeMs).toString(36)}-${st.size.toString(36)}-${path.extname(file)}"`;
  const head = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: tag };
  if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
  res.writeHead(200, { ...head, 'Content-Length': st.size });
  fs.createReadStream(file).on('error', () => res.end()).pipe(res);
}

module.exports = { list, serve, safeName };
