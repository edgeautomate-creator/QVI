// Shared helpers for the /teacher skill scripts. Node 18+ (uses WebCrypto).
import { webcrypto as wc } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const subtle = wc.subtle;
export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const KEYS_FILE = path.join(SKILL_DIR, 'assets', 'keys.json');
export const TEMPLATE = path.join(SKILL_DIR, 'assets', 'template.html');
export const ITER = 600000;

export const b64 = buf => Buffer.from(buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf).toString('base64');
export const unb64 = s => new Uint8Array(Buffer.from(s, 'base64'));
export const rand = n => wc.getRandomValues(new Uint8Array(n));

// Must match norm() in assets/template.html exactly.
export const norm = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export async function sha(s) {
  const d = await subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Buffer.from(d).toString('hex');
}

export async function pwKey(pw, salt, iter = ITER) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// Returns the RSA private key if the password is right, throws otherwise.
export async function openPrivateKey(keys, pw) {
  const k = await pwKey(pw, unb64(keys.psalt), keys.iter);
  const pk8 = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(keys.piv) }, k, unb64(keys.pwrapped));
  return subtle.importKey('pkcs8', pk8, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
}

export function readPassword() {
  const pw = process.env.TEACHER_PW;
  if (!pw) { console.error('Set the password in the TEACHER_PW environment variable.'); process.exit(2); }
  return pw;
}
