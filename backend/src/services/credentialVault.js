import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

function getEncryptionKey() {
  const secret =
    process.env.CREDENTIAL_VAULT_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'centrify-local-dev-vault-key';
  return crypto.createHash('sha256').update(String(secret)).digest();
}

/**
 * Encrypts a staff password with AES-256-GCM before storing on profiles.initial_password_enc
 * so plaintext passwords never sit in the database table or logs.
 * Format: v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>
 */
export function encryptPassword(plaintext) {
  if (!plaintext) return null;
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plaintext), 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a value produced by encryptPassword. Returns null on missing/invalid payload.
 */
export function decryptPassword(encoded) {
  if (!encoded || typeof encoded !== 'string') return null;
  const parts = encoded.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;

  try {
    const [, ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(tagB64, 'base64');
    const ciphertext = Buffer.from(dataB64, 'base64');
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Generates a readable 12-character password excluding look-alike chars.
 */
export function generateStaffPassword(length = 12) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#$';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return result;
}
