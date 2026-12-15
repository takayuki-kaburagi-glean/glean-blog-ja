import { webcrypto } from 'node:crypto';

const subtle = globalThis.crypto?.subtle ?? webcrypto.subtle;
const getRandomValues = (arr) => (globalThis.crypto ?? webcrypto).getRandomValues(arr);

export const IV_LENGTH = 12;

/**
 * Import a 32-byte Base64 AES-256-GCM key.
 */
export async function importAesKey(base64Key) {
  if (!base64Key || typeof base64Key !== 'string') {
    throw new Error('BLOG_ENCRYPTION_KEY is required (32-byte base64 string). Run `npm run keygen`.');
  }
  const raw = Buffer.from(base64Key.trim(), 'base64');
  if (raw.length !== 32) {
    throw new Error(`BLOG_ENCRYPTION_KEY must decode to 32 bytes (got ${raw.length} bytes).`);
  }
  return subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

/**
 * Encrypt Buffer/Uint8Array -> Buffer([12B IV][Ciphertext + 16B AuthTag])
 */
export async function encryptBytes(plainBytes, cryptoKey) {
  const iv = new Uint8Array(IV_LENGTH);
  getRandomValues(iv);
  const cipherBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    plainBytes
  );
  return Buffer.concat([Buffer.from(iv), Buffer.from(cipherBuf)]);
}

/**
 * Decrypt Buffer([12B IV][Ciphertext + 16B AuthTag]) -> Buffer
 */
export async function decryptBytes(encryptedBytes, cryptoKey) {
  const buf = Buffer.isBuffer(encryptedBytes) ? encryptedBytes : Buffer.from(encryptedBytes);
  if (buf.length <= IV_LENGTH + 16) {
    throw new Error('Encrypted payload is too short.');
  }
  const iv = buf.subarray(0, IV_LENGTH);
  const ciphertext = buf.subarray(IV_LENGTH);
  const plainBuf = await subtle.decrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    ciphertext
  );
  return Buffer.from(plainBuf);
}

export async function encryptJson(obj, cryptoKey) {
  const bytes = Buffer.from(JSON.stringify(obj), 'utf-8');
  return encryptBytes(bytes, cryptoKey);
}

export async function decryptJson(encryptedBytes, cryptoKey) {
  const plain = await decryptBytes(encryptedBytes, cryptoKey);
  return JSON.parse(plain.toString('utf-8'));
}
