// Quiz builder support: read, save and delete quiz files in the quizzes folder (or a quiz's own folder in it),
// upload pictures and clips to quizzes/media (or beside a folder quiz), and serve them to the audience display
// (with range requests so videos can seek).
const fs = require('fs');
const path = require('path');
const { QUIZZES, mediaKind, mediaMime, insideQuizzes, refreshCustom, quizPath, quizFolder, mediaRel } = require('./questions');

const MEDIA_DIR = path.join(QUIZZES, 'media');
const DELETED_DIR = path.join(QUIZZES, 'deleted');
const MAX_UPLOAD = 1024 * 1024 * 1024;          // 1 GB per file
const LETTERS = 'ABCD';

const quizName = f => quizPath(f) ? String(f).replace(/\\/g, '/') : null;     // "name.json", "Category/name.json", ...
// The folder a quiz has to itself (a picture quiz with its pictures), or '' if it shares its folder
function ownFolder(id) {
  const folder = quizFolder(id), full = quizPath(id);
  if (!folder || !full || !fs.existsSync(full)) return '';
  try {
    const others = fs.readdirSync(path.dirname(full), { withFileTypes: true })
      .filter(d => d.isDirectory() || (/\.json$/i.test(d.name) && !d.name.startsWith('.') && d.name !== path.basename(full)));
    return others.length ? '' : folder;
  } catch (e) { return ''; }
}
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'my-quiz';
function freeName(dir, base, ext) {
  let name = base + ext, n = 2;
  while (fs.existsSync(path.join(dir, name))) name = `${base}-${n++}${ext}`;
  return name;
}

// ---- one quiz in the builder's simple shape (never fails on a half-finished question) ----
function toBuilder(item) {
  item = item && typeof item === 'object' ? item : {};
  let answers = [], correct = -1;
  if (Array.isArray(item.wrong)) { answers = [item.correct, ...item.wrong]; correct = 0; }
  else if (Array.isArray(item.answers)) {
    answers = item.answers.slice();
    const c = item.correct !== undefined ? item.correct : item.answer;
    if (typeof c === 'number') correct = c;
    else if (typeof c === 'string' && /^[A-Da-d]$/.test(c.trim())) correct = c.trim().toUpperCase().charCodeAt(0) - 65;
    else if (c != null) correct = answers.findIndex(a => String(a).trim().toLowerCase() === String(c).trim().toLowerCase());
  }
  answers = answers.slice(0, 4).map(a => (a == null ? '' : String(a)));
  while (answers.length < 4) answers.push('');
  const pic = item.picture || item.image, clip = item.video || item.audio || item.sound || item.clip;
  const type = pic || item.type === 'picture' ? 'picture' : clip || item.type === 'video' ? 'video' : 'regular';
  return { type, text: String(item.question || item.q || item.text || ''), answers, correct: correct >= 0 && correct < 4 ? correct : -1,
           fact: String(item.fact || item.explanation || item.info || ''), media: String(pic || clip || ''),
           start: +item.start > 0 ? +item.start : '', end: +item.end > 0 ? +item.end : '' };
}

function fromBuilder(q) {
  q = q && typeof q === 'object' ? q : {};
  const ans = Array.isArray(q.answers) ? q.answers.slice(0, 4) : [];
  const filled = ans.map((a, i) => ({ a: String(a || '').trim(), i })).filter(x => x.a);
  const ci = filled.findIndex(x => x.i === +q.correct);
  const out = { question: String(q.text || '').trim(), answers: filled.map(x => x.a), correct: ci >= 0 ? LETTERS[ci] : null };
  const type = ['picture', 'video'].includes(q.type) ? q.type : 'regular';
  if (type !== 'regular') out.type = type;
  if (type === 'picture' && q.media) out.picture = String(q.media);
  if (type === 'video' && q.media) {
    out.video = String(q.media);
    if (+q.start > 0) out.start = +q.start;
    if (+q.end > 0) out.end = +q.end;
  }
  if (String(q.fact || '').trim()) out.fact = String(q.fact).trim();
  return out;
}

function read(file) {
  const name = quizName(file);
  if (!name) throw new Error('That isn\'t a quiz file name');
  const raw = JSON.parse(fs.readFileSync(quizPath(name), 'utf8')), folder = quizFolder(name);
  const list = Array.isArray(raw) ? raw : Array.isArray(raw.questions) ? raw.questions : [];
  return {
    file: name,
    title: (!Array.isArray(raw) && raw.title) || path.parse(path.basename(name)).name.replace(/[-_]+/g, ' '),
    description: (!Array.isArray(raw) && raw.description) || '',
    shuffleQuestions: !Array.isArray(raw) && raw.shuffleQuestions === true,
    shuffleAnswers: Array.isArray(raw) || raw.shuffleAnswers !== false,
    credit: (!Array.isArray(raw) && raw.credit) || '',
    creditUrl: (!Array.isArray(raw) && raw.creditUrl) || '',
    // the builder works with paths from the quizzes folder, so a folder quiz's "01.jpg" becomes "Folder/01.jpg"
    questions: list.map(toBuilder).map(q => (q.media ? { ...q, media: mediaRel(q.media, folder) } : q)),
  };
}

// Save (and create, if there's no file yet). The file name comes from the title the first time.
function save(body) {
  const q = body && body.quiz && typeof body.quiz === 'object' ? body.quiz : {};
  const title = String(q.title || '').trim().slice(0, 80) || 'My quiz';
  let file = quizName(body.file);
  if (!file || !fs.existsSync(quizPath(file))) file = freeName(QUIZZES, slug(title), '.json');
  const folder = quizFolder(file), full = quizPath(file);
  const near = m => (folder && m && m.startsWith(folder + '/') ? m.slice(folder.length + 1) : m);   // keep folder quizzes' paths short
  let old = {}; try { old = JSON.parse(fs.readFileSync(full, 'utf8')) || {}; } catch (e) {}
  // who the questions came from: from the builder, or kept from the file (so editing a quiz never loses its credit)
  const credit = String(q.credit !== undefined ? q.credit : old.credit || '').trim().slice(0, 80);
  const creditUrl = String(q.creditUrl !== undefined ? q.creditUrl : old.creditUrl || '').trim().slice(0, 200);
  const json = {
    title,
    description: String(q.description || '').trim().slice(0, 300),
    ...(credit ? { credit } : {}),
    ...(credit && creditUrl ? { creditUrl } : {}),
    shuffleQuestions: q.shuffleQuestions === true,
    shuffleAnswers: q.shuffleAnswers !== false,
    questions: (Array.isArray(q.questions) ? q.questions : []).slice(0, 500).map(fromBuilder).map(x => {
      if (x.picture) x.picture = near(x.picture);
      if (x.video) x.video = near(x.video);
      return x;
    }),
  };
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const tmp = path.join(path.dirname(full), `.${path.basename(full)}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(json, null, 2));
  fs.renameSync(tmp, full);
  refreshCustom();
  return { file };
}

// "Delete" moves the quiz into quizzes/deleted, so it can be brought back.
// A quiz in a folder of its own takes the folder (and its pictures) with it.
function remove(file) {
  const name = quizName(file);
  if (!name || !fs.existsSync(quizPath(name))) throw new Error('That quiz isn\'t there any more');
  fs.mkdirSync(DELETED_DIR, { recursive: true });
  const own = ownFolder(name), full = quizPath(name);
  if (own) fs.renameSync(path.dirname(full), path.join(DELETED_DIR, freeName(DELETED_DIR, path.basename(own), '')));
  else { const p = path.parse(full); fs.renameSync(full, path.join(DELETED_DIR, freeName(DELETED_DIR, p.name, p.ext))); }
  refreshCustom();
}

// Upload: the request body is the file itself; X-Filename says what it was called
function upload(req, res) {
  let original = '';
  try { original = decodeURIComponent(req.headers['x-filename'] || ''); } catch (e) {}
  const ext = path.extname(original).toLowerCase();
  const kind = mediaKind(original);
  if (!kind) return json(res, 400, { error: `"${original || 'That file'}" isn't a picture, video or sound file. Use JPG, PNG, MP4, MP3 and similar.` });
  if (+req.headers['content-length'] > MAX_UPLOAD) return json(res, 413, { error: 'That file is too big (1 GB at most).' });
  // a quiz in a folder of its own keeps its pictures beside it; other quizzes use quizzes/media
  let quiz = ''; try { quiz = quizName(decodeURIComponent(req.headers['x-quiz'] || '')) || ''; } catch (e) {}
  const folder = quiz ? ownFolder(quiz) : '';
  const dir = folder ? path.join(QUIZZES, folder) : MEDIA_DIR, prefix = folder ? folder + '/' : 'media/';
  fs.mkdirSync(dir, { recursive: true });
  const base = slug(path.parse(original).name) || 'file';
  const name = freeName(dir, base, ext);
  const full = path.join(dir, name), part = full + '.part';
  const out = fs.createWriteStream(part);
  let size = 0, failed = false;
  const fail = (code, msg) => { if (failed) return; failed = true; out.destroy(); fs.rm(part, () => {}); json(res, code, { error: msg }); };
  req.on('data', chunk => { size += chunk.length; if (size > MAX_UPLOAD) { fail(413, 'That file is too big (1 GB at most).'); req.destroy(); } });
  req.on('aborted', () => fail(400, 'The upload was interrupted.'));
  out.on('error', e => fail(500, `Couldn't save the file: ${e.message}`));
  out.on('finish', () => {
    if (failed) return;
    if (!size) return fail(400, 'The file was empty.');
    fs.rename(part, full, e => e ? fail(500, `Couldn't save the file: ${e.message}`) : json(res, 200, { path: prefix + name, type: kind }));
  });
  req.pipe(out);
}

// Serve /quiz-media/<path inside the quizzes folder>, with range requests for video
function serve(req, res, rel) {
  const full = insideQuizzes(rel), type = mediaMime(rel);
  if (!full || !type) { res.writeHead(404); return res.end(); }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end(); }
    const head = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      return fs.createReadStream(full, { start, end }).on('error', () => res.end()).pipe(res);
    }
    res.writeHead(200, { ...head, 'Content-Length': st.size });
    fs.createReadStream(full).on('error', () => res.end()).pipe(res);
  });
}

function json(res, code, obj) {
  if (res.headersSent) return;
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req, limit = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('Too much data')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(new Error('Bad data')); } });
    req.on('error', reject);
  });
}

// Routes for the server. Returns true if it handled the request.
// onChange(oldFile, newFile) lets the game follow a deleted quiz.
function handle(req, res, url, onChange) {
  const p = url.pathname;
  if (p.startsWith('/quiz-media/')) {
    let rel = '';
    try { rel = p.slice(12).split('/').map(decodeURIComponent).join('/'); } catch (e) { res.writeHead(404); res.end(); return true; }
    serve(req, res, rel); return true;
  }
  if (!p.startsWith('/api/')) return false;
  try {
    if (p === '/api/quiz' && req.method === 'GET') { json(res, 200, read(url.searchParams.get('file'))); return true; }
    if (p === '/api/quiz' && req.method === 'POST') {
      readBody(req).then(body => { const r = save(body); json(res, 200, r); onChange && onChange(); })
        .catch(e => json(res, 400, { error: e.message }));
      return true;
    }
    if (p === '/api/quiz-delete' && req.method === 'POST') { remove(url.searchParams.get('file')); json(res, 200, { ok: true }); onChange && onChange(url.searchParams.get('file'), null); return true; }
    if (p === '/api/media' && req.method === 'POST') { upload(req, res); return true; }
  } catch (e) { json(res, 400, { error: e.code === 'ENOENT' ? 'That quiz isn\'t there any more' : e.message }); return true; }
  json(res, 404, { error: 'Not found' });
  return true;
}

module.exports = { handle, read, save, remove, toBuilder, fromBuilder };
