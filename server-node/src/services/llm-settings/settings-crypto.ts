import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** An encrypted secret as stored: base64 ciphertext, iv and GCM tag. */
export interface SealedSecret {
  ciphertext: string;
  iv: string;
  tag: string;
}

/**
 * AES-256-GCM with a random iv. The secret's name is the associated data, so
 * a ciphertext copied to another name does not open.
 */
export function sealSecret(
  key: Buffer,
  name: string,
  plaintext: string,
): SealedSecret {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: TAG_BYTES,
  });
  cipher.setAAD(Buffer.from(name, 'utf8'));
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
  };
}

/**
 * Throws when the key, the name or the stored bytes do not match, or when the
 * iv or the tag is not the length sealSecret writes (a short tag would weaken
 * the authentication).
 */
export function openSecret(
  key: Buffer,
  name: string,
  sealed: SealedSecret,
): string {
  const iv = Buffer.from(sealed.iv, 'base64');
  const tag = Buffer.from(sealed.tag, 'base64');
  if (iv.length !== IV_BYTES) {
    throw new Error(`sealed secret: iv must be ${IV_BYTES} bytes`);
  }
  if (tag.length !== TAG_BYTES) {
    throw new Error(`sealed secret: tag must be ${TAG_BYTES} bytes`);
  }
  const decipher = createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(Buffer.from(name, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(Buffer.from(sealed.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

/** SETTINGS_KEY as 32 bytes, from hex (openssl rand -hex 32) or base64. */
export function parseSettingsKey(raw: string): Buffer {
  const value = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(value)) return Buffer.from(value, 'hex');
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    const bytes = Buffer.from(value, 'base64');
    if (bytes.length === KEY_BYTES && bytes.toString('base64') === value) {
      return bytes;
    }
  }
  throw new Error(
    `SETTINGS_KEY must be ${KEY_BYTES} bytes, in hex (openssl rand -hex 32) or base64`,
  );
}
