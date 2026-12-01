'use strict';
// RFC 6238 TOTP (Google Authenticator / Microsoft Authenticator / Authy) + AES-256-GCM encryption at rest + one-time backup codes.
const crypto = require('crypto');
const QRCode = require('qrcode');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BACKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // omits confusing 0/O/1/I
const TOTP_STEP_SEC = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW = 1; // +/- 30s clock skew

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateSecret() {
  return base32Encode(crypto.randomBytes(20)); // 160-bit secret
}

function hotp(secretBase32, counter) {
  const key = base32Decode(secretBase32);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[offset] & 0x7f) << 24)
    | ((hmac[offset + 1] & 0xff) << 16)
    | ((hmac[offset + 2] & 0xff) << 8)
    | (hmac[offset + 3] & 0xff);
  return String(bin % (10 ** TOTP_DIGITS)).padStart(TOTP_DIGITS, '0');
}

function generateTotp(secretBase32, nowMs = Date.now()) {
  const counter = Math.floor(nowMs / 1000 / TOTP_STEP_SEC);
  return hotp(secretBase32, counter);
}

function verifyTotp(secretBase32, token, nowMs = Date.now()) {
  const clean = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const counter = Math.floor(nowMs / 1000 / TOTP_STEP_SEC);
  const given = Buffer.from(clean, 'utf8');
  for (let delta = -TOTP_WINDOW; delta <= TOTP_WINDOW; delta++) {
    const expected = Buffer.from(hotp(secretBase32, counter + delta), 'utf8');
    if (expected.length === given.length && crypto.timingSafeEqual(expected, given)) return true;
  }
  return false;
}

function deriveEncryptionKey(env = process.env) {
  const base = String(env.TOTP_ENCRYPTION_KEY || env.SESSION_SECRET || 'dev-totp-key');
  return crypto.createHash('sha256').update('syllbase-totp-v1:' + base).digest();
}

function encryptSecret(secretBase32, env = process.env) {
  const key = deriveEncryptionKey(env);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(secretBase32, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSecret(stored, env = process.env) {
  const parts = String(stored || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  try {
    const key = deriveEncryptionKey(env);
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const enc = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function normalizeBackupCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashBackupCode(salt, normalizedCode) {
  return crypto.createHash('sha256').update(`${salt}:${normalizedCode}`).digest('hex');
}

function generateBackupCodes(count = 8) {
  const plain = [];
  const stored = [];
  for (let i = 0; i < count; i++) {
    let raw = '';
    for (let j = 0; j < 8; j++) raw += BACKUP_ALPHABET[crypto.randomInt(0, BACKUP_ALPHABET.length)];
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    const salt = crypto.randomBytes(8).toString('hex');
    plain.push(formatted);
    stored.push({ salt, hash: hashBackupCode(salt, raw) });
  }
  return { plain, stored };
}

function consumeBackupCode(storedJson, rawInput) {
  const norm = normalizeBackupCode(rawInput);
  if (norm.length !== 8) return { matched: false, remainingJson: storedJson };
  let list;
  try { list = JSON.parse(storedJson || '[]'); } catch { return { matched: false, remainingJson: storedJson }; }
  if (!Array.isArray(list)) return { matched: false, remainingJson: storedJson };
  const idx = list.findIndex((entry) => {
    if (!entry || !entry.salt || !entry.hash) return false;
    const expected = Buffer.from(entry.hash, 'hex');
    const actual = Buffer.from(hashBackupCode(entry.salt, norm), 'hex');
    return expected.length > 0 && expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  });
  if (idx < 0) return { matched: false, remainingJson: storedJson };
  const next = list.filter((_, i) => i !== idx);
  return { matched: true, remainingJson: JSON.stringify(next), remainingCount: next.length };
}

function countBackupCodes(storedJson) {
  try {
    const list = JSON.parse(storedJson || '[]');
    return Array.isArray(list) ? list.length : 0;
  } catch {
    return 0;
  }
}

function buildOtpAuthUri({ email, secret, issuer = 'SyllBase' }) {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const iss = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${iss}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SEC}`;
}

async function toQrDataUrl(uri) {
  return QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', width: 220, margin: 2 });
}

module.exports = {
  generateSecret,
  generateTotp,
  verifyTotp,
  encryptSecret,
  decryptSecret,
  generateBackupCodes,
  consumeBackupCode,
  countBackupCodes,
  buildOtpAuthUri,
  toQrDataUrl,
};
