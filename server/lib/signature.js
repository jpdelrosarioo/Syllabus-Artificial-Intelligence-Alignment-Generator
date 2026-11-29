'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { privateRoot } = require('./storagePaths');

const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024;
const isPng = (buf) => Buffer.isBuffer(buf) && buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
const isJpeg = (buf) => Buffer.isBuffer(buf) && buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

const signatureDir = () => path.join(privateRoot(), 'signatures');
const signaturePath = (userId) => {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid user id');
  return path.join(signatureDir(), `u${id}.png`);
};

async function signatureUrlFor(userId) {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    const stat = await fs.stat(signaturePath(id));
    if (!stat.isFile()) return null;
    return `/api/users/${id}/signature?v=${Math.floor(stat.mtimeMs)}`;
  } catch {
    return null;
  }
}

async function sanitizeSignatureToPng(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    return { ok: false, status: 400, error: 'Draw or upload a PNG or JPEG signature image.' };
  }
  if (buffer.length > MAX_SIGNATURE_BYTES) {
    return { ok: false, status: 413, error: 'Signature image must be 2 MB or smaller.' };
  }
  if (!isPng(buffer) && !isJpeg(buffer)) {
    return { ok: false, status: 400, error: 'Only PNG and JPEG signature images are allowed.' };
  }
  try {
    const sharp = require('sharp');
    const out = await sharp(buffer, { limitInputPixels: 16_000_000 })
      .resize({ width: 600, height: 220, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    return { ok: true, buffer: out };
  } catch {
    if (isPng(buffer)) return { ok: true, buffer };
    return { ok: false, status: 400, error: 'Could not read signature image. Upload a valid PNG or JPEG.' };
  }
}

async function saveSignature(userId, buffer) {
  const clean = await sanitizeSignatureToPng(buffer);
  if (!clean.ok) return clean;
  await fs.mkdir(signatureDir(), { recursive: true });
  await fs.writeFile(signaturePath(userId), clean.buffer);
  const signatureUrl = await signatureUrlFor(userId);
  return { ok: true, signatureUrl };
}

async function removeSignature(userId) {
  let existed = false;
  try {
    await fs.unlink(signaturePath(userId));
    existed = true;
  } catch {
    existed = false;
  }
  return { existed, signatureUrl: null };
}

async function readSignature(userId) {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    return await fs.readFile(signaturePath(id));
  } catch {
    return null;
  }
}

module.exports = {
  MAX_SIGNATURE_BYTES,
  signatureDir,
  signaturePath,
  signatureUrlFor,
  saveSignature,
  removeSignature,
  readSignature,
};
