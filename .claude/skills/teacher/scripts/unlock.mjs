// Check a password, and optionally print a built test's answer key.
// Usage: TEACHER_PW=xxxx node unlock.mjs            -> prints "correct" or "incorrect"
//        TEACHER_PW=xxxx node unlock.mjs test.html  -> also prints the answer key
// Exit code 0 = correct, 1 = incorrect.
import fs from 'node:fs';
import { subtle, unb64, openPrivateKey, KEYS_FILE, readPassword } from './lib.mjs';

const pw = readPassword();
const file = process.argv[2];
let keys = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'));
let data = null;
if (file) {
  const html = fs.readFileSync(file, 'utf8');
  const m = html.match(/const T = (\{.*?\});\n/s);
  if (!m) { console.error('No test data found in', file); process.exit(2); }
  data = JSON.parse(m[1]);
  if (!data.lock) { console.log('This page has no locked answer key (answers are already visible).'); process.exit(0); }
  keys = data.lock; // use the key material the page was built with
}
let priv;
try { priv = await openPrivateKey(keys, pw); } catch { console.log('incorrect'); process.exit(1); }
console.log('correct');
if (data) {
  const L = data.lock;
  const raw = await subtle.decrypt({ name: 'RSA-OAEP' }, priv, unb64(L.ek));
  const ak = await subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const key = JSON.parse(new TextDecoder().decode(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(L.civ) }, ak, unb64(L.ct))));
  const qs = [...(data.questions || []), ...(data.extra || [])];
  qs.forEach((q, i) => console.log(`${i + 1}. [${q.id}] ${q.q}\n   Answer: ${key[q.id].answer}${key[q.id].explain ? `\n   Why: ${key[q.id].explain}` : ''}`));
}
