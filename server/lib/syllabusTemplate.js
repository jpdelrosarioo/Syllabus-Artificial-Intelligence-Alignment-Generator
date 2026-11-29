'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { privateRoot } = require('./storagePaths');
const { DEFAULT_SYLLABUS_TEMPLATE, normalizeSyllabusTemplate, validateSyllabusTemplate } = require('../../shared/syllabusTemplate.cjs');
const {
  MAX_DOCX_BYTES,
  inspectDocxTemplate,
  renderDocxTemplate,
  buildStarterDocx,
} = require('./docxTemplateEngine');

const SETTING_KEY = 'syllabus_template';
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const VALID_SIDES = new Set(['left', 'right']);

const isPng = (buf) => Buffer.isBuffer(buf) && buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
const isJpeg = (buf) => Buffer.isBuffer(buf) && buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

const logoDir = () => path.join(privateRoot(), 'template');
const logoPath = (side) => {
  if (!VALID_SIDES.has(side)) throw new Error('Invalid logo side');
  return path.join(logoDir(), `logo-${side}.png`);
};
const docxPath = () => path.join(logoDir(), 'custom-template.docx');

const actorName = (user) => {
  if (!user) return '';
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email || '';
};

async function read(db) {
  try {
    const [rows] = await db.query('SELECT setting_value FROM app_settings WHERE setting_key = ?', [SETTING_KEY]);
    if (!rows || !rows[0] || !rows[0].setting_value) return normalizeSyllabusTemplate(null);
    return normalizeSyllabusTemplate(JSON.parse(rows[0].setting_value));
  } catch {
    return normalizeSyllabusTemplate(null);
  }
}

async function write(db, template) {
  await db.query(
    'INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
    [SETTING_KEY, JSON.stringify(template)],
  );
  return template;
}

async function save(db, body, user) {
  const existing = await read(db);
  const check = validateSyllabusTemplate(body, existing);
  if (!check.ok) return check;
  const next = {
    ...check.value,
    updatedAt: new Date().toISOString(),
    updatedBy: actorName(user),
  };
  await write(db, next);
  return { ok: true, value: next };
}

async function reset(db, user) {
  for (const side of VALID_SIDES) {
    await fs.unlink(logoPath(side)).catch(() => {});
  }
  await fs.unlink(docxPath()).catch(() => {});
  const next = {
    ...normalizeSyllabusTemplate(null),
    updatedAt: new Date().toISOString(),
    updatedBy: actorName(user),
  };
  await write(db, next);
  return next;
}

async function sanitizeLogoToPng(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) return { ok: false, status: 400, error: 'Choose a PNG or JPEG logo image.' };
  if (buffer.length > MAX_LOGO_BYTES) return { ok: false, status: 413, error: 'Logo image must be 2 MB or smaller.' };
  if (!isPng(buffer) && !isJpeg(buffer)) return { ok: false, status: 400, error: 'Only PNG and JPEG logo images are allowed.' };
  try {
    const sharp = require('sharp');
    const out = await sharp(buffer, { limitInputPixels: 16_000_000 })
      .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    return { ok: true, buffer: out };
  } catch (err) {
    if (isPng(buffer)) return { ok: true, buffer };
    return { ok: false, status: 400, error: 'Could not read logo image. Upload a valid PNG or JPEG.' };
  }
}

async function saveLogo(db, side, buffer, user) {
  if (!VALID_SIDES.has(side)) return { ok: false, status: 400, error: 'Logo side must be left or right.' };
  const clean = await sanitizeLogoToPng(buffer);
  if (!clean.ok) return clean;
  await fs.mkdir(logoDir(), { recursive: true });
  await fs.writeFile(logoPath(side), clean.buffer);
  const existing = await read(db);
  const token = crypto.randomBytes(6).toString('hex');
  const next = normalizeSyllabusTemplate({
    ...existing,
    header: {
      ...existing.header,
      ...(side === 'left' ? { leftLogoVersion: token, showLeftLogo: true } : { rightLogoVersion: token, showRightLogo: true }),
    },
    updatedAt: new Date().toISOString(),
    updatedBy: actorName(user),
  });
  await write(db, next);
  return { ok: true, value: next };
}

async function removeLogo(db, side, user) {
  if (!VALID_SIDES.has(side)) return { ok: false, status: 400, error: 'Logo side must be left or right.' };
  await fs.unlink(logoPath(side)).catch(() => {});
  const existing = await read(db);
  const next = normalizeSyllabusTemplate({
    ...existing,
    header: {
      ...existing.header,
      ...(side === 'left' ? { leftLogoVersion: '' } : { rightLogoVersion: '' }),
    },
    updatedAt: new Date().toISOString(),
    updatedBy: actorName(user),
  });
  await write(db, next);
  return { ok: true, value: next };
}

async function readLogo(side) {
  if (!VALID_SIDES.has(side)) return null;
  try {
    return await fs.readFile(logoPath(side));
  } catch {
    return null;
  }
}

const cleanDocxName = (name) => {
  const base = path.basename(String(name || 'custom-template.docx')).replace(/[^A-Za-z0-9._ -]+/g, '_').trim();
  const safe = base || 'custom-template.docx';
  return (safe.toLowerCase().endsWith('.docx') ? safe : `${safe}.docx`).slice(0, 140);
};

async function saveDocx(db, buffer, originalName, user) {
  const check = inspectDocxTemplate(buffer);
  if (!check.ok) return check;
  await fs.mkdir(logoDir(), { recursive: true });
  await fs.writeFile(docxPath(), buffer);
  const existing = await read(db);
  const token = crypto.randomBytes(6).toString('hex');
  const next = normalizeSyllabusTemplate({
    ...existing,
    document: {
      ...existing.document,
      useCustomDocx: true,
      customDocxVersion: token,
      customDocxName: cleanDocxName(originalName),
    },
    updatedAt: new Date().toISOString(),
    updatedBy: actorName(user),
  });
  await write(db, next);
  return { ok: true, value: next, detectedTags: check.detectedTags, hasPlanLoop: check.hasPlanLoop };
}

async function removeDocx(db, user) {
  await fs.unlink(docxPath()).catch(() => {});
  const existing = await read(db);
  const next = normalizeSyllabusTemplate({
    ...existing,
    document: {
      ...existing.document,
      useCustomDocx: false,
      customDocxVersion: '',
      customDocxName: '',
    },
    updatedAt: new Date().toISOString(),
    updatedBy: actorName(user),
  });
  await write(db, next);
  return { ok: true, value: next };
}

async function readDocx() {
  try {
    return await fs.readFile(docxPath());
  } catch {
    return null;
  }
}

async function renderCustomDocx(db, content, fallback) {
  const buf = await readDocx();
  if (!buf) return null;
  const tpl = await read(db);
  return renderDocxTemplate(buf, content, fallback, tpl);
}

async function starterDocx(db) {
  const tpl = await read(db);
  return buildStarterDocx(tpl);
}

module.exports = {
  SETTING_KEY,
  MAX_LOGO_BYTES,
  MAX_DOCX_BYTES,
  DEFAULT_SYLLABUS_TEMPLATE,
  normalizeSyllabusTemplate,
  validateSyllabusTemplate,
  read,
  save,
  reset,
  saveLogo,
  removeLogo,
  readLogo,
  saveDocx,
  removeDocx,
  readDocx,
  renderCustomDocx,
  starterDocx,
};
