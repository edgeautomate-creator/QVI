// One-time setup (or reset) of the answer-key password.
// Usage: TEACHER_PW=xxxx node set-password.mjs
// Writes assets/keys.json: an RSA public key (used to lock every new answer key)
// plus the matching private key, encrypted with the password. The password itself
// is never stored. Tests built before a reset keep unlocking with the OLD password.
import fs from 'node:fs';
import { subtle, b64, rand, pwKey, KEYS_FILE, ITER, readPassword } from './lib.mjs';

const pw = readPassword();
const pair = await subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
const pub = await subtle.exportKey('jwk', pair.publicKey);
const pk8 = await subtle.exportKey('pkcs8', pair.privateKey);
const psalt = rand(16), piv = rand(12);
const k = await pwKey(pw, psalt);
const pwrapped = await subtle.encrypt({ name: 'AES-GCM', iv: piv }, k, pk8);
fs.writeFileSync(KEYS_FILE, JSON.stringify({ created: new Date().toISOString().slice(0, 10), iter: ITER, pub, psalt: b64(psalt), piv: b64(piv), pwrapped: b64(pwrapped) }, null, 2) + '\n');
console.log('Saved', KEYS_FILE);
