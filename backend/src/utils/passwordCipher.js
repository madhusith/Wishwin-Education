const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');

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

/**
 * On startup, verifies every stored raw_password against its actual bcrypt password_hash.
 * - If raw_password does NOT match password_hash (stale/incorrect old data), clears it to NULL
 *   so Admin User Management never displays an incorrect password.
 * - If raw_password matches and is legacy plaintext, upgrades it to AES-256-GCM encryption.
 */
async function verifyAndCleanStoredPasswords() {
  try {
    const [rows] = await pool.query(
      `SELECT id, password_hash, raw_password FROM users WHERE raw_password IS NOT NULL AND raw_password != ''`
    );

    let clearedCount = 0;
    let upgradedCount = 0;

    for (const u of rows) {
      const candidate = decryptPassword(u.raw_password);
      const isValid = candidate ? await bcrypt.compare(candidate, u.password_hash) : false;

      if (!isValid) {
        await pool.query(`UPDATE users SET raw_password = NULL WHERE id = ?`, [u.id]);
        clearedCount += 1;
      } else if (!u.raw_password.startsWith(PREFIX)) {
        await pool.query(`UPDATE users SET raw_password = ? WHERE id = ?`, [
          encryptPassword(candidate),
          u.id,
        ]);
        upgradedCount += 1;
      }
    }

    if (clearedCount > 0 || upgradedCount > 0) {
      console.log(
        `Password audit sync: cleared ${clearedCount} mismatched old password(s), encrypted ${upgradedCount} legacy password(s).`
      );
    }
  } catch (err) {
    console.warn('Skipping stored password verification:', err.message);
  }
}

module.exports = {
  encryptPassword,
  decryptPassword,
  verifyAndCleanStoredPasswords,
};
