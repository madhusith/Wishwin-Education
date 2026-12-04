const crypto = require('crypto');

const ALGO = 'aes-256-gcm';
const PREFIX = 'enc:';

function getEncryptionKey() {
  const secret = process.env.PASSWORD_ENCRYPTION_KEY || process.env.JWT_SECRET || 'wishwin_lms_dev_fallback_secret_key_2026';
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptPassword(plainText) {
  if (!plainText) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptPassword(storedValue) {
  if (!storedValue) return null;
  if (!storedValue.startsWith(PREFIX)) {
    // Legacy unencrypted value already in DB
    return storedValue;
  }
  try {
    const parts = storedValue.slice(PREFIX.length).split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(ALGO, getEncryptionKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch (err) {
    return null;
  }
}

module.exports = {
  encryptPassword,
  decryptPassword,
};
