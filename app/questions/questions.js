// Questions: online ones from The Trivia API (the-trivia-api.com, CC BY-NC 4.0) and Open Trivia DB
// (opentdb.com, CC BY-SA 4.0), and your own quizzes (JSON files in the quizzes folder).
// Online quizzes need the internet: without it they can't start (the host panel says so) and the host picks one of
// your own quizzes instead. The two built-in files in app/questions/built-in (written for I Knew That!, for children) only
// top up Super easy and Easy when the sites run short of simple questions in a category.
const fs = require('fs');
const path = require('path');
const { QUIZZES, BUILT_IN_QUESTIONS } = require('../paths');

const OTDB = process.env.OPENTDB_BASE || 'https://opentdb.com';
const TRIVIA = process.env.TRIVIA_API_BASE || 'https://the-trivia-api.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// trivia = The Trivia API difficulty, otdb = Open Trivia DB difficulty (Normal/Expert mix the two half and half)
const LEVELS = {
  supereasy: { label: 'Super easy', trivia: 'easy',   simplest: true, bank: 'super-easy.json' },
  easy:      { label: 'Easy',       trivia: 'easy',                   bank: 'easy.json' },
  normal:    { label: 'Normal',     trivia: 'medium', otdb: 'easy' },
  expert:    { label: 'Expert',     trivia: 'hard',   otdb: 'medium', allowNiche: true },
};

// One category list for both databases (The Trivia API ids, mapped to Open Trivia DB category numbers)
const CATEGORIES = [
  { id: 'general_knowledge',   name: 'General knowledge', otdb: [9] },
  { id: 'food_and_drink',      name: 'Food & drink',      otdb: [] },
  { id: 'geography',           name: 'Geography',         otdb: [22] },
  { id: 'science',             name: 'Science & nature',  otdb: [17, 27] },
  { id: 'film_and_tv',         name: 'Film & TV',         otdb: [11, 14, 32] },
  { id: 'music',               name: 'Music',             otdb: [12] },
  { id: 'sport_and_leisure',   name: 'Sport & leisure',   otdb: [21] },
  { id: 'history',             name: 'History',           otdb: [23] },
  { id: 'arts_and_literature', name: 'Arts & literature', otdb: [10, 25] },
  { id: 'society_and_culture', name: 'Society & culture', otdb: [20, 26] },
];
const KID_CATEGORIES = ['general_knowledge', 'food_and_drink', 'geography', 'science', 'film_and_tv', 'music', 'sport_and_leisure'];
const catName = id => (CATEGORIES.find(c => c.id === id) || {}).name || String(id || 'General knowledge').replace(/_and_/g, ' & ').replace(/_/g, ' ');
const slug = c => String(c || '').toLowerCase().replace(/ & | and /g, '_and_').replace(/[^a-z_]+/g, '_');

let otdbToken = null;
let otdbLastCall = 0;
const used = new Set(); // question texts already asked this session

// ---------- helpers ----------
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Normalised question: { q, answers: [2-4], correct: index, category, fact, media }
function build(q, answers, correctIdx, category, fact, shuffleAnswers = true, media = null) {
  let list = answers.map((text, i) => ({ text: String(text), right: i === correctIdx }));
  if (shuffleAnswers) shuffle(list);
  return { q, answers: list.map(a => a.text), correct: list.findIndex(a => a.right), category, fact: fact || null, media };
}
const fromSimple = r => build(r.question, [r.correct, ...r.wrong.slice(0, 3)], 0, r.category, r.fact);
function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; } }
async function getJson(url) {
  if (typeof fetch !== 'function') throw new Error('this Node.js is too old for online questions - install Node 18 or newer');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'IKnewThat/1.0', Accept: 'application/json' } });
    if (!res.ok) throw new Error(`the site replied with error ${res.status}`);
    return await res.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('no reply within 8 seconds');
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ETIMEDOUT/i.test(String(e.message) + String(e.cause && e.cause.code))) throw new Error('could not connect (no internet?)');
    throw e;
  } finally { clearTimeout(t); }
}

// What happened the last time each online database was used - shown on the host panel
const status = { trivia: { name: 'The Trivia API', ok: null, at: 0, detail: 'not checked yet' },
                 otdb:   { name: 'Open Trivia DB', ok: null, at: 0, detail: 'not checked yet' } };
function mark(src, ok, detail) {
  status[src] = { ...status[src], ok, at: Date.now(), detail };
  if (!ok) { console.log(`  ${status[src].name}: ${detail}`); if (typeof scheduleCheck === 'function') scheduleCheck(RECHECK); }
}
function takeFresh(pool, n) {
  const out = [];
  for (const r of pool) { if (out.length >= n) break; if (!used.has(r.question)) { used.add(r.question); out.push(r); } }
  return out;
}

// ---------- The Trivia API ----------
// One random batch (up to 50)
async function fetchTrivia(difficulty, category, kidOnly) {
  const cats = category !== 'any' ? category : kidOnly ? KID_CATEGORIES.join(',') : '';
  // Try the full request first; if the site rejects it, retry with fewer options before giving up
  const attempts = [
    `limit=50&difficulties=${difficulty}&region=GB` + (cats ? `&categories=${cats}` : ''),
    `limit=20&difficulties=${difficulty}` + (cats ? `&categories=${cats}` : ''),
    `limit=20` + (cats ? `&categories=${cats}` : ''),
  ];
  let lastErr;
  for (const q of attempts) {
    try {
      const data = await getJson(`${TRIVIA}/v2/questions?${q}`);
      if (!Array.isArray(data)) throw new Error('the reply was not a list of questions');
      const list = data.filter(r => r && r.correctAnswer && Array.isArray(r.incorrectAnswers) && r.incorrectAnswers.length >= 3).map(r => ({
        src: 'trivia', question: (r.question && r.question.text) || String(r.question), correct: r.correctAnswer, wrong: r.incorrectAnswers.slice(0, 3),
        category: catName(slug(r.category)), catId: slug(r.category), difficulty: r.difficulty || difficulty, niche: !!r.isNiche,
      }));
      mark('trivia', true, `working (${list.length} questions received)`);
      return list;
    } catch (e) {
      lastErr = e;
      if (/connect|too old|8 seconds/.test(e.message)) break;     // retrying won't help
    }
  }
  mark('trivia', false, lastErr.message);
  throw lastErr;
}

// Each reply is a different random batch, so keep asking (up to "tries" times) until there are enough new questions
async function triviaBatches(difficulty, category, kidOnly, enough, tries = 4) {
  const pool = [], seen = new Set();
  for (let i = 0; i < tries; i++) {
    let got;
    try { got = await fetchTrivia(difficulty, category, kidOnly); }
    catch (e) { if (!i) throw e; break; }                  // keep what earlier batches gave
    let added = 0;
    for (const r of got) if (!seen.has(r.question)) { seen.add(r.question); pool.push(r); added++; }
    if (enough(pool) || added < 3) break;                  // enough, or the site has nothing new left
  }
  return pool;
}

// "Simplest-looking" first: short question, short answers, no numbers or dates
function simplicity(r) {
  const answers = [r.correct, ...r.wrong];
  return r.question.length + 3 * Math.max(...answers.map(a => a.length)) + (/\d/.test(r.question + answers.join('')) ? 60 : 0);
}

// ---------- Open Trivia DB ----------
async function otdbApi(urlPath) {
  const wait = otdbLastCall + (+process.env.OPENTDB_GAP || 5200) - Date.now(); // 1 request per 5s per IP
  if (wait > 0) await sleep(wait);
  otdbLastCall = Date.now();
  return getJson(OTDB + urlPath);
}
const dec = s => decodeURIComponent(s);

async function fetchOpenTDB(amount, category, difficulty) {
  const cat = category === 'any' ? null : CATEGORIES.find(c => c.id === category);
  if (cat && !cat.otdb.length) return [];                                       // no matching Open Trivia DB category
  const otdbCat = cat ? cat.otdb[Math.floor(Math.random() * cat.otdb.length)] : null;
  if (!otdbToken) { try { otdbToken = (await otdbApi('/api_token.php?command=request')).token; } catch (e) { mark('otdb', false, e.message); throw e; } }
  let n = amount;
  for (let attempt = 0; attempt < 5 && n > 0; attempt++) {
    let url = `/api.php?amount=${n}&type=multiple&encode=url3986&difficulty=${difficulty}`;
    if (otdbCat) url += `&category=${otdbCat}`;
    if (otdbToken) url += `&token=${otdbToken}`;
    let data;
    try { data = await otdbApi(url); } catch (e) { mark('otdb', false, e.message); throw e; }
    const code = data.response_code;
    if (code === 0) {
      mark('otdb', true, `working (${data.results.length} questions received)`);
      return data.results.map(r => ({
        src: 'otdb', question: dec(r.question), correct: dec(r.correct_answer), wrong: r.incorrect_answers.map(dec),
        category: cat ? cat.name : dec(r.category).replace(/^(Entertainment|Science): /, ''), catId: cat ? cat.id : 'any', difficulty: r.difficulty,
      }));
    }
    if (code === 1) { n = Math.floor(n / 2); continue; }                            // not enough questions
    if (code === 3) { otdbToken = (await otdbApi('/api_token.php?command=request')).token; continue; }
    if (code === 4) { await otdbApi(`/api_token.php?command=reset&token=${otdbToken}`); continue; }
    if (code === 5) continue;                                                        // rate limited; otdbApi() waits
    break;
  }
  return [];
}

// ---------- are the question sites reachable? ----------
// Checked at start-up, by the host's "Check now", every 2 minutes while both work, and every 30 seconds once
// either has failed (so plugging in a network cable is noticed by itself). onStatus: tell the host panel.
const RECHECK = +process.env.SOURCES_RECHECK || 30e3;
let watchTimer = null, nextCheck = 0, onStatus = () => {};
function scheduleCheck(ms) {
  if (watchTimer && nextCheck <= Date.now() + ms) return;            // one's already due sooner
  clearTimeout(watchTimer); nextCheck = Date.now() + ms;
  watchTimer = setTimeout(() => { watchTimer = null; checkSources(); }, ms); watchTimer.unref();
}
async function checkSources() {
  const before = JSON.stringify([status.trivia.ok, status.otdb.ok]);
  await Promise.all([
    getJson(`${TRIVIA}/v2/questions?limit=1`).then(() => mark('trivia', true, 'working')).catch(e => mark('trivia', false, e.message)),
    getJson(`${OTDB}/api_category.php`).then(() => mark('otdb', true, 'working')).catch(e => mark('otdb', false, e.message)),
  ]);
  if (JSON.stringify([status.trivia.ok, status.otdb.ok]) !== before) {
    for (const k of ['trivia', 'otdb']) if (status[k].ok) console.log(`  ${status[k].name}: working`);   // (problems are logged as they happen)
    onStatus();
  }
  clearTimeout(watchTimer); watchTimer = null;
  scheduleCheck(status.trivia.ok && status.otdb.ok ? 120e3 : RECHECK);
  return status;
}
function watchSources(fn) { onStatus = fn || (() => {}); return checkSources(); }
const getStatus = () => status;
// Can an online quiz start? Super easy and Easy use The Trivia API (with Open Trivia DB as a backup); Food & drink
// is only on The Trivia API.
function onlineReady(category = 'any') {
  const cat = CATEGORIES.find(c => c.id === category);
  return status.trivia.ok !== false || (status.otdb.ok !== false && (!cat || cat.otdb.length > 0));
}

// ---------- built-in top-up questions (app/questions/built-in) ----------
// Their own category names ("Numbers & Words") that match each online category
const BANK_MATCH = {
  general_knowledge: ['General Knowledge', 'Everyday Life', 'Numbers', 'Numbers & Words', 'Colours & Shapes'],
  food_and_drink: ['Food', 'Food & Drink'], geography: ['Geography'],
  science: ['Science & Space', 'Nature & Space', 'Animals', 'Animals & Nature'],
  film_and_tv: ['Films & Stories', 'Films, TV & Music'], music: ['Films, TV & Music'],
  sport_and_leisure: ['Sport', 'Sport & Games'], history: ['History'],
  arts_and_literature: ['Films & Stories', 'Films, TV & Music'], society_and_culture: ['Everyday Life', 'General Knowledge'],
};
const bankInCategory = (cat, r) => cat === 'any' || !BANK_MATCH[cat] || BANK_MATCH[cat].includes(r.category);
let banks = null;
function bank(L) {
  if (!banks) banks = {};
  if (!L.bank) return [];
  if (!banks[L.bank]) banks[L.bank] = readJson(path.join(BUILT_IN_QUESTIONS, L.bank), []);
  return banks[L.bank];
}
// Built-in questions show the chosen category's name, not their own ("Numbers & Words")
const labelled = (cat, list) => cat === 'any' ? list : list.map(r => ({ ...r, category: catName(cat) }));
function fromBank(L, cat, n) { return labelled(cat, takeFresh(shuffle(bank(L).filter(r => bankInCategory(cat, r))), n)); }

// ---------- your quizzes (the quizzes folder) ----------
let customCache = { at: 0, list: null, version: 0 };
const MEDIA_TYPES = {
  picture: { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml' },
  video: { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.ogv': 'video/ogg' },
  audio: { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.flac': 'audio/flac' },
};
const mediaKind = f => Object.keys(MEDIA_TYPES).find(k => MEDIA_TYPES[k][path.extname(String(f)).toLowerCase()]) || null;
const mediaMime = f => { const k = mediaKind(f); return k ? MEDIA_TYPES[k][path.extname(String(f)).toLowerCase()] : null; };
// A path inside the quizzes folder, or null if it tries to leave it
function insideQuizzes(rel) {
  const clean = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean || clean.split('/').some(x => x === '..' || x === '')) return null;
  const full = path.resolve(QUIZZES, clean);
  return full.startsWith(path.resolve(QUIZZES) + path.sep) ? full : null;
}
// A quiz id is its path inside the quizzes folder: "name.json", "Category/name.json", or a quiz in its own
// folder with its pictures beside it ("Folder/name.json" or "Category/Folder/name.json").
// The first folder is the quiz's category. Returns the full path, or null if the id isn't allowed.
const SKIP_FOLDERS = ['deleted', 'media'];
const MAX_DEPTH = 3;                                        // file + up to two folders
const idParts = id => String(id || '').replace(/\\/g, '/').split('/');
function quizPath(id) {
  const parts = idParts(id);
  if (parts.length > MAX_DEPTH || !/\.json$/i.test(parts[parts.length - 1])) return null;
  if (parts.some(x => !x || x.startsWith('.') || /[<>:"|?*]/.test(x))) return null;
  if (parts.length > 1 && SKIP_FOLDERS.includes(parts[0].toLowerCase())) return null;
  return insideQuizzes(parts.join('/'));
}
const quizFolder = id => idParts(id).slice(0, -1).join('/');            // where its pictures live
const quizCategory = id => { const p = idParts(id); return p.length > 1 ? p[0] : ''; };

// Natural order for quiz titles: "Quiz", "Quiz II", "Quiz IX", "Quiz X"; "Quiz E5" before "Quiz E12"
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const ROMAN = /^(?=[MDCLXVI]+$)M{0,4}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
function romanValue(r) {
  const v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let n = 0; for (let i = 0; i < r.length; i++) n += v[r[i]] < (v[r[i + 1]] || 0) ? -v[r[i]] : v[r[i]];
  return n;
}
function titleKey(title) {
  const t = String(title || '').trim(), m = /^(.*?)\s+(?:E(\d+)|(\d+)|([MDCLXVI]+))$/.exec(t);
  if (m && (m[2] || m[3] || ROMAN.test(m[4]))) return { base: m[1], kind: m[2] ? 1 : 0, n: m[2] ? +m[2] : m[3] ? +m[3] : romanValue(m[4]) };
  return { base: t, kind: 0, n: 1 };
}
function compareTitles(a, b) {
  const x = titleKey(a), y = titleKey(b);
  return collator.compare(x.base, y.base) || x.kind - y.kind || x.n - y.n || collator.compare(a, b);
}
// Categories in alphabetical order, with quizzes that aren't in a category folder last
const compareQuizzes = (a, b) => (!a.category - !b.category) || collator.compare(a.category, b.category) || compareTitles(a.title, b.title);
// A picture or clip named in a quiz: beside the quiz first (folder quizzes), then from the quizzes folder
function mediaRel(rel, folder) {
  rel = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (folder && !rel.startsWith(folder + '/')) {
    const near = `${folder}/${rel}`, full = insideQuizzes(near);
    if (full && fs.existsSync(full)) return near;
  }
  return rel;
}
const mediaUrl = rel => '/quiz-media/' + String(rel).replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/');

// Picture, video or sound for a question: { type: picture|video|audio, src, url, start, end }
function mediaOf(item, where, folder) {
  const pic = item.picture || item.image, clip = item.video || item.audio || item.sound || item.clip;
  const want = item.type === 'picture' ? 'a picture' : item.type === 'video' ? 'a video or sound file' : null;
  if (!pic && !clip) { if (want) throw new Error(`${where} needs ${want}`); return null; }
  const named = String(pic || clip), rel = mediaRel(named, folder), full = insideQuizzes(rel), type = mediaKind(rel);
  if (!type) throw new Error(`${where}: "${named}" isn't a picture, video or sound file`);
  if (!full || !fs.existsSync(full)) throw new Error(`${where}: can't find "${named}" in ${folder ? `the "${folder}" folder` : 'the quizzes folder'}`);
  return { type, src: rel, url: mediaUrl(rel), start: Math.max(0, +item.start || 0), end: Math.max(0, +item.end || 0) };
}

function normaliseCustom(item, i, folder) {
  const where = `Question ${i + 1}`;
  if (!item || typeof item !== 'object') throw new Error(`${where} is not an object`);
  const media = mediaOf(item, where, folder);
  const q = item.question || item.q || item.text || (media ? { picture: "What's in the picture?", video: 'Watch the clip!', audio: 'Listen to the clip!' }[media.type] : '');
  if (!q) throw new Error(`${where} has no question`);
  let answers, correctIdx;
  if (Array.isArray(item.wrong)) {                     // { correct: "text", wrong: [...] }
    answers = [item.correct, ...item.wrong]; correctIdx = 0;
  } else if (Array.isArray(item.answers)) {            // { answers: [...], correct: "B" | 1 | "text" }
    answers = item.answers;
    const c = item.correct !== undefined ? item.correct : item.answer;
    if (typeof c === 'number') correctIdx = c;
    else if (typeof c === 'string' && /^[A-Da-d]$/.test(c.trim())) correctIdx = c.trim().toUpperCase().charCodeAt(0) - 65;
    else correctIdx = answers.findIndex(a => String(a).trim().toLowerCase() === String(c).trim().toLowerCase());
  } else throw new Error(`${where} has no answers`);
  if (answers.some(a => a === undefined || a === null || String(a).trim() === '')) throw new Error(`${where} has an empty answer`);
  if (answers.length < 2) throw new Error(`${where} needs at least 2 answers`);
  if (answers.length > 4) throw new Error(`${where} has ${answers.length} answers (4 at most)`);
  if (!(correctIdx >= 0 && correctIdx < answers.length)) throw new Error(`${where}: the right answer isn't chosen`);
  return { q: String(q), answers: answers.map(String), correctIdx, fact: item.fact || item.explanation || item.info || null, media };
}

// Who a quiz's questions (and pictures) came from: "credit" (a name) and "creditUrl" (the page they came from), shown
// on the audience display and the host panel whenever the quiz is picked or played
function quizCredit(raw) {
  if (!raw || Array.isArray(raw)) return { credit: '', creditUrl: '' };
  const credit = String(raw.credit || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const url = String(raw.creditUrl || '').trim();
  return { credit, creditUrl: credit && /^https?:\/\/[^\s"<>]{3,200}$/i.test(url) ? url : '' };
}
// Unfinished or broken questions are skipped (and listed in "problems"), so one mistake doesn't stop the quiz
function loadCustom(file) {
  const full = quizPath(file);
  if (!full) throw new Error('That isn\'t a quiz file name');
  const raw = JSON.parse(fs.readFileSync(full, 'utf8')), folder = quizFolder(file);
  const list = Array.isArray(raw) ? raw : raw.questions;
  const title = (!Array.isArray(raw) && raw.title) || path.parse(file).name.replace(/[-_]+/g, ' ');
  if (!Array.isArray(list) || !list.length) throw new Error('No questions yet');
  const questions = [], problems = [];
  list.forEach((item, i) => { try { questions.push(normaliseCustom(item, i, folder)); } catch (e) { problems.push(e.message); } });
  if (!questions.length) throw new Error(problems.length === 1 ? problems[0] : `None of the ${list.length} questions are finished yet`);
  return {
    title, questions, problems, total: list.length,
    description: (!Array.isArray(raw) && raw.description) || '',
    ...quizCredit(raw),
    shuffleQuestions: !Array.isArray(raw) && raw.shuffleQuestions === true,
    shuffleAnswers: Array.isArray(raw) || raw.shuffleAnswers !== false,
  };
}

// A few questions from any of your quizzes, picked at random (for a tie-breaker with no internet): words only, no pictures
// or clips. If none of them has one that's not been asked, the built-in children's questions.
function fromYourQuizzes(n, asked = new Set()) {
  const out = [];
  for (const entry of shuffle((listCustom() || []).filter(q => !q.error && q.count > q.pictures + q.clips).slice()).slice(0, 25)) {
    if (out.length >= n) break;
    try {
      const quiz = loadCustom(entry.file);
      const x = shuffle(quiz.questions.filter(q => !q.media && !asked.has(q.q)))[0];
      if (x) out.push(build(x.q, x.answers, x.correctIdx, quiz.title, x.fact, quiz.shuffleAnswers));
    } catch (e) {}
  }
  if (!out.length) out.push(...shuffle(bank(LEVELS.easy).slice()).filter(r => !asked.has(r.question)).slice(0, n).map(fromSimple));
  return out;
}

// List of custom quizzes for the host. The folders are rescanned at most every 3 seconds, and a quiz file
// is only read again when it (or the folder it is in) changes. version goes up whenever the list changes.
const customFiles = new Map();                              // id -> { sig, entry }
function findQuizFiles() {
  const out = [], isJson = d => d.isFile() && d.name.toLowerCase().endsWith('.json') && !d.name.startsWith('.');
  const walk = (dir, rel, depth) => {
    let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    let dirTime = 0; try { dirTime = fs.statSync(dir).mtimeMs; } catch (e) {}
    for (const d of list) {
      if (isJson(d)) out.push({ id: rel + d.name, full: path.join(dir, d.name), dirTime });
      else if (d.isDirectory() && !d.name.startsWith('.') && depth < MAX_DEPTH - 1 && !(depth === 0 && SKIP_FOLDERS.includes(d.name.toLowerCase())))
        walk(path.join(dir, d.name), rel + d.name + '/', depth + 1);
    }
  };
  walk(QUIZZES, '', 0);
  return out;
}
function customEntry(file) {
  const category = quizCategory(file);
  try {
    const quiz = loadCustom(file);
    return { file, category, title: quiz.title, count: quiz.questions.length, total: quiz.total, problems: quiz.problems.slice(0, 3),
             credit: quiz.credit, creditUrl: quiz.creditUrl,
             pictures: quiz.questions.filter(q => q.media && q.media.type === 'picture').length,
             clips: quiz.questions.filter(q => q.media && q.media.type !== 'picture').length };
  } catch (e) {
    let title = path.basename(file); try { title = JSON.parse(fs.readFileSync(quizPath(file), 'utf8')).title || title; } catch (e2) {}
    return { file, category, title, count: 0, error: e.message };
  }
}
function listCustom() {
  if (Date.now() - customCache.at < 3000) return customCache.list;
  const seen = new Set(); let changed = false;
  for (const f of findQuizFiles()) {
    let st = null; try { st = fs.statSync(f.full); } catch (e) { continue; }
    const sig = `${st.mtimeMs}:${st.size}:${f.dirTime}`, old = customFiles.get(f.id);
    seen.add(f.id);
    if (old && old.sig === sig) continue;
    customFiles.set(f.id, { sig, entry: customEntry(f.id) }); changed = true;
  }
  for (const id of [...customFiles.keys()]) if (!seen.has(id)) { customFiles.delete(id); changed = true; }
  if (changed || !customCache.list) customCache = { at: 0, list: [...customFiles.values()].map(x => x.entry).sort(compareQuizzes), version: (customCache.version || 0) + 1 };
  customCache.at = Date.now();
  return customCache.list;
}
const customVersion = () => { listCustom(); return customCache.version || 0; };
const refreshCustom = () => { customCache.at = 0; };

// ---------- public ----------
function getCategories() { return [{ id: 'any', name: 'Any category' }, ...CATEGORIES.map(c => ({ id: c.id, name: c.name }))]; }
// Everyone whose quizzes are in the quizzes folder (for the credits on the lobby), most quizzes first
// (one page for everyone's quizzes from the same site; quizzes from several of its pages credit the site itself)
function quizCredits() {
  const by = new Map();
  for (const q of listCustom()) if (q.credit) {
    const k = q.credit.toLowerCase(), x = by.get(k) || { credit: q.credit, urls: new Set(), n: 0 };
    x.n++; if (q.creditUrl) x.urls.add(q.creditUrl); by.set(k, x);
  }
  const site = u => { try { return new URL(u).origin + '/'; } catch (e) { return ''; } };
  return [...by.values()].sort((a, b) => b.n - a.n)
    .map(({ credit, urls }) => ({ credit, url: urls.size === 1 ? [...urls][0] : urls.size ? site([...urls][0]) : '' }));
}

// returns { questions, note, source, credit, creditUrl } - source says where the questions came from, for the host.
// An online quiz with neither site reachable throws, with a message for the host.
async function getQuestions({ level, category = 'any', count, custom }) {
  const amount = Math.max(1, Math.min(50, count | 0));
  if (custom) {
    const quiz = loadCustom(custom);
    let qs = quiz.questions.map((x, i) => ({ ...x, i }));
    if (quiz.shuffleQuestions) shuffle(qs);
    if (qs.length > amount) qs = shuffle(qs.slice()).slice(0, amount).sort((a, b) => quiz.shuffleQuestions ? 0 : a.i - b.i);
    return { questions: qs.map(x => build(x.q, x.answers, x.correctIdx, quiz.title, x.fact, quiz.shuffleAnswers, x.media)),
             note: null, source: `Your quiz: ${quiz.title}`, credit: quiz.credit, creditUrl: quiz.creditUrl };
  }
  return onlineQuestions(LEVELS[level] || LEVELS.easy, category, amount);
}

const NEARBY = { easy: 'medium', medium: 'easy', hard: 'medium' };
async function onlineQuestions(L, category, amount) {
  const cat = category === 'any' || CATEGORIES.some(c => c.id === category) ? category : 'any';
  const otdbFits = cat === 'any' || CATEGORIES.find(c => c.id === cat).otdb.length > 0;
  const problems = [], tally = { trivia: 0, otdb: 0, nearby: 0, builtin: 0, repeats: 0, other: 0 };
  let picked = [];
  const need = () => amount - picked.length;
  const add = (list, key) => { picked = picked.concat(list); tally[key] += list.length; };
  const fresh = r => !used.has(r.question);
  const usable = r => (cat === 'any' || r.catId === cat || !r.catId) && (L.allowNiche || !r.niche);
  // Super easy: the simplest-looking half first (shuffled), then the rest simplest first
  const order = (list, n) => {
    const l = list.filter(fresh);
    if (!L.simplest) return shuffle(l);
    l.sort((a, b) => simplicity(a) - simplicity(b));
    const cut = Math.max(n, Math.ceil(l.length / 2));
    return shuffle(l.slice(0, cut)).concat(l.slice(cut));
  };
  const triviaShare = L.otdb && otdbFits ? Math.ceil(amount / 2) : amount;

  // 1) The Trivia API - asks again (up to 4 batches) until there are enough new questions.
  //    Normal/Expert take half from here and half from Open Trivia DB.
  let tPool = [], triviaOk = false, otdbOk = false;
  try {
    tPool = await triviaBatches(L.trivia, cat, L.simplest, p => p.filter(r => usable(r) && fresh(r)).length >= triviaShare * (L.simplest ? 2 : 1));
    triviaOk = true;
  } catch (e) { problems.push(`The Trivia API: ${e.message}`); }
  add(takeFresh(order(tPool.filter(usable), triviaShare), triviaShare), 'trivia');

  // 2) Open Trivia DB: the other half for Normal/Expert, and the backup whenever still short
  if (need() > 0 && otdbFits) {
    try {
      const list = await fetchOpenTDB(Math.min(50, need() * (L.simplest ? 2 : 1)), cat, L.otdb || 'easy');
      otdbOk = true;
      add(takeFresh(order(list, need()), need()), 'otdb');
    } catch (e) { problems.push(`Open Trivia DB: ${e.message}`); }
  }
  if (!triviaOk && !otdbOk) {
    throw new Error(`the question sites can't be reached (${problems.join('; ') || 'no internet'}). `
      + 'Online quizzes need the internet: plug in a network cable, or pick one of your own quizzes.');
  }

  // 3) The rest of The Trivia API's batches, then its "niche" (less well known) questions
  if (need() > 0) add(takeFresh(order(tPool.filter(usable), need()), need()), 'trivia');
  if (need() > 0) add(takeFresh(shuffle(tPool.filter(r => (cat === 'any' || r.catId === cat) && r.niche)), need()), 'trivia');

  // 4) Still short (the sites ran out of new questions in this category): online ones one level harder or easier,
  //    and for Super easy and Easy the built-in children's questions first
  const nearby = async () => {
    if (need() <= 0 || !triviaOk) return;
    try {
      const near = await triviaBatches(NEARBY[L.trivia], cat, L.simplest, p => p.filter(r => usable(r) && fresh(r)).length >= need(), 2);
      add(takeFresh(order(near.filter(usable), need()), need()), 'nearby');
    } catch (e) {}
  };
  if (L.bank) { if (need() > 0) add(fromBank(L, cat, need()), 'builtin'); await nearby(); } else await nearby();
  // 5) Repeats from earlier this session in the same category, and only then other categories
  if (need() > 0) {
    const taken = new Set(picked.map(r => r.question)), seen = new Set();
    const cands = shuffle([...tPool.filter(r => cat === 'any' || r.catId === cat || !r.catId), ...labelled(cat, bank(L).filter(r => bankInCategory(cat, r)))])
      .filter(r => !taken.has(r.question) && !seen.has(r.question) && seen.add(r.question));
    cands.forEach(r => used.delete(r.question));
    add(takeFresh(cands, need()), 'repeats');
  }
  if (need() > 0 && triviaOk) {
    try {
      const any = await triviaBatches(L.trivia, 'any', L.simplest, p => p.filter(fresh).length >= need(), 2);
      add(takeFresh(order(any.filter(r => L.allowNiche || !r.niche), need()), need()), 'other');
    } catch (e) {}
  }

  const parts = [];
  if (tally.trivia) parts.push(`${tally.trivia} from The Trivia API`);
  if (tally.otdb) parts.push(`${tally.otdb} from Open Trivia DB`);
  if (tally.nearby) parts.push(`${tally.nearby} ${L.trivia === 'easy' ? 'harder' : 'other-level'} ones from The Trivia API`);
  if (tally.builtin) parts.push(`${tally.builtin} built-in`);
  if (tally.repeats) parts.push(`${tally.repeats} repeated`);
  if (tally.other) parts.push(`${tally.other} from other categories`);

  const what = cat === 'any' ? '' : `${catName(cat)} `, notes = [];
  if (problems.length) notes.push(`Note: ${problems.join('; ')}.`);
  if (tally.builtin) notes.push(`${tally.builtin} ${what}question${tally.builtin === 1 ? ' is a' : 's are'} built-in, because the sites ran short of simple ones.`);
  if (tally.nearby) notes.push(`${tally.nearby} question${tally.nearby === 1 ? ' is' : 's are'} ${L.trivia === 'easy' ? 'a bit harder' : 'from the next level'}, because there weren't enough new ${what}questions at this level.`);
  if (tally.repeats) notes.push(`${tally.repeats} question${tally.repeats === 1 ? ' was' : 's were'} already asked earlier, because there weren't enough new ${what}questions.`);
  if (tally.other) notes.push(`${tally.other} question${tally.other === 1 ? ' is' : 's are'} from other categories, because there are no ${what}questions left.`);
  return { questions: shuffle(picked).map(fromSimple), note: notes.join(' ') || null, source: parts.join(', ') };
}

module.exports = { fromYourQuizzes, LEVELS, checkSources, watchSources, getStatus, onlineReady, getQuestions, getCategories, listCustom, refreshCustom, catName,
                   quizCredits, QUIZZES, MEDIA_TYPES, mediaKind, mediaMime, insideQuizzes, quizPath, quizFolder, quizCategory, mediaRel, SKIP_FOLDERS,
                   customVersion, compareTitles };
