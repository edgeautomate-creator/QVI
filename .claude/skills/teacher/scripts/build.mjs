// Build a /teacher page from a content JSON file.
// Usage: node build.mjs content.json out.html [--standalone]
// --standalone writes a complete HTML document for hosting on any website (e.g. edgeautomate.co/teach).
// See references/content-format.md for the JSON format.
// For mode "test" and "climb" the answers are removed from the page: right/wrong is checked
// against salted hashes, and the answer key + explanations are encrypted so only the
// password (via assets/keys.json) can open them.
import fs from 'node:fs';
import path from 'node:path';
import { subtle, b64, unb64, rand, sha, norm, KEYS_FILE, TEMPLATE } from './lib.mjs';

const args = process.argv.slice(2), standalone = args.includes('--standalone');
const [src, out] = args.filter(a => !a.startsWith('--'));
if (!src || !out) { console.error('Usage: node build.mjs content.json out.html'); process.exit(2); }
const C = JSON.parse(fs.readFileSync(src, 'utf8'));
const errors = [], warn = [];
const MODES = ['practice', 'test', 'climb', 'games', 'study'];
const TYPES = ['mc', 'bank', 'fill'];
if (!MODES.includes(C.mode)) errors.push(`mode must be one of ${MODES.join(', ')}`);
if (!C.title) errors.push('title is required');
if (!Number.isInteger(C.grade)) errors.push('grade must be a whole number (e.g. 3)');
const locked = C.mode === 'test' || C.mode === 'climb';
const banks = C.banks || {};

function checkQ(q, where) {
  if (!TYPES.includes(q.type)) errors.push(`${where}: type must be mc, bank or fill`);
  if (!q.q) errors.push(`${where}: missing q`);
  if (q.answer == null || String(q.answer).trim() === '') errors.push(`${where}: missing answer`);
  if (q.type === 'mc') {
    if (!Array.isArray(q.choices) || q.choices.length < 2) errors.push(`${where}: mc needs choices`);
    else if (!q.choices.includes(q.answer)) errors.push(`${where}: answer "${q.answer}" is not exactly one of the choices`);
    else if (new Set(q.choices.map(norm)).size !== q.choices.length) errors.push(`${where}: duplicate choices`);
  }
  if (q.type === 'bank') {
    if (!banks[q.bank]) errors.push(`${where}: bank "${q.bank}" not found in banks`);
    else if (!banks[q.bank].includes(q.answer)) errors.push(`${where}: answer "${q.answer}" is not in bank ${q.bank}`);
  }
  if (q.type !== 'mc' && !/_{3,}/.test(q.q)) warn.push(`${where}: no ___ blank in the question text (one will be added at the end)`);
  if (!q.explain) warn.push(`${where}: no explanation`);
}
const qs = C.questions || [], xs = C.extra || [];
let n = 0;
for (const q of [...qs, ...xs]) q.id = q.id || 'q' + (++n);
const ids = new Set();
for (const q of [...qs, ...xs]) { if (ids.has(q.id)) errors.push(`duplicate id ${q.id}`); ids.add(q.id); }
qs.forEach((q, i) => checkQ(q, `questions[${i}]`));
xs.forEach((q, i) => { checkQ(q, `extra[${i}]`); if (q.of && !qs.some(o => o.id === q.of)) errors.push(`extra[${i}]: "of" points to unknown id ${q.of}`); });
if (['practice', 'test', 'climb'].includes(C.mode) && !qs.length) errors.push('questions are required for this mode');
if (C.mode === 'climb') {
  if (qs.length !== 20) warn.push(`climb usually has exactly 20 round-1 questions (found ${qs.length})`);
  const max = C.climb?.maxExtra ?? 30;
  if (xs.length < max) warn.push(`climb pool has ${xs.length} extra questions; maxExtra is ${max}. Kids who start low may run out.`);
}
if (C.mode === 'games' && (C.terms || []).length < 6) errors.push('games need at least 6 terms');
if (C.mode === 'study') {
  if (!C.study?.sections?.length) errors.push('study needs study.sections');
  (C.study?.quick || []).forEach((q, i) => { if (!q.choices?.includes(q.answer)) errors.push(`study.quick[${i}]: answer must be one of the choices`); q.id = q.id || 'k' + (i + 1); });
}
(C.terms || []).forEach((t, i) => { if (!t.term || !t.clue) errors.push(`terms[${i}] needs term and clue`); });
warn.forEach(w => console.warn('warning:', w));
if (errors.length) { errors.forEach(e => console.error('error:', e)); process.exit(1); }

const id = (C.id || C.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)) + '-' + Buffer.from(rand(3)).toString('hex');
const data = { id, title: C.title, subject: C.subject || '', grade: C.grade, mode: C.mode, student: C.student || '', spelling: !!C.spelling, banks, terms: C.terms || [], games: C.games || [], climb: C.climb || {}, study: C.study || null };
const pub = ({ id, type, q, choices, bank, of }) => ({ id, type, q, ...(choices && { choices }), ...(bank && { bank }), ...(of && { of }) });

if (locked) {
  if (!fs.existsSync(KEYS_FILE)) { console.error('error: no assets/keys.json yet. Ask the parent for the password and run scripts/set-password.mjs first (see SKILL.md).'); process.exit(1); }
  const keys = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'));
  data.salt = Buffer.from(rand(16)).toString('hex');
  const answerKey = {};
  const lockQ = async q => {
    const ok = [...new Set([q.answer, ...(q.accept || [])].map(norm))];
    answerKey[q.id] = { answer: q.answer, explain: q.explain || '' };
    return { ...pub(q), h: await Promise.all(ok.map(a => sha(`${data.salt}|${q.id}|${a}`))) };
  };
  data.questions = await Promise.all(qs.map(lockQ));
  data.extra = await Promise.all(xs.map(lockQ));
  const pubKey = await subtle.importKey('jwk', keys.pub, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const raw = rand(32), civ = rand(12);
  const ak = await subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv: civ }, ak, new TextEncoder().encode(JSON.stringify(answerKey)));
  const ek = await subtle.encrypt({ name: 'RSA-OAEP' }, pubKey, raw);
  data.lock = { iter: keys.iter, psalt: keys.psalt, piv: keys.piv, pwrapped: keys.pwrapped, ek: b64(ek), civ: b64(civ), ct: b64(ct) };
} else {
  data.questions = qs;
  data.extra = xs;
}

const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16));
const escHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let html = fs.readFileSync(TEMPLATE, 'utf8');
if (!html.includes('"__TEACHER_DATA__"')) { console.error('template placeholder missing'); process.exit(1); }
html = html.replace('__TITLE__', () => escHtml(C.title)).replace('"__TEACHER_DATA__"', () => json);
if (locked) {
  for (const q of [...qs, ...xs]) if (q.explain && q.explain.length > 25 && html.includes(JSON.stringify(q.explain).slice(1, -1))) { console.error('error: an explanation leaked into the page'); process.exit(1); }
}
if (standalone) {
  const cut = html.indexOf('<header');
  html = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<meta name="robots" content="noindex, nofollow">\n'
    + html.slice(0, cut) + '</head>\n<body>\n' + html.slice(cut) + '\n</body>\n</html>\n';
}
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, html);
console.log(`Built ${out}: mode=${C.mode}, ${qs.length} questions${xs.length ? ` + ${xs.length} climb extras` : ''}, ${(C.terms || []).length} terms${locked ? ', answer key locked' : ''}.`);
