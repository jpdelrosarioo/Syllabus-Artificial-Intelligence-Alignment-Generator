const express = require('express');
const multer = require('multer');
const { requireAdmin, requireAuth, requireTemplateManager } = require('../middleware/auth');
const adminSettings = require('../lib/adminSettings');
const syllabusTemplate = require('../lib/syllabusTemplate');
const router = express.Router();
const { DEFAULTS } = adminSettings; // lib/adminSettings.js: also what each switch does
const uploadLogo = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: syllabusTemplate.MAX_LOGO_BYTES } }).single('file');
const uploadDocx = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: syllabusTemplate.MAX_DOCX_BYTES } }).single('file');
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// The institutional LCUP syllabus template: any signed-in user reads it (for FormPaper preview & DOCX export),
// while only the VPAA or Academics Administrator may update, reset, or change logos.
router.get('/template', requireAuth, async (req, res) => {
  try {
    const template = await syllabusTemplate.read(req.app.locals.db);
    res.json({ template, defaults: syllabusTemplate.DEFAULT_SYLLABUS_TEMPLATE });
  } catch {
    res.status(500).json({ message: 'Could not load syllabus template. Please try again.', error: 'Could not load syllabus template. Please try again.' });
  }
});
router.put('/template', requireTemplateManager, async (req, res) => {
  try {
    const result = await syllabusTemplate.save(req.app.locals.db, req.body, req.session.user);
    if (!result.ok) return res.status(400).json({ message: result.error, error: result.error });
    res.json({ template: result.value });
  } catch {
    res.status(500).json({ message: 'Could not save syllabus template. Please try again.', error: 'Could not save syllabus template. Please try again.' });
  }
});
router.post('/template/reset', requireTemplateManager, async (req, res) => {
  try {
    const template = await syllabusTemplate.reset(req.app.locals.db, req.session.user);
    res.json({ template });
  } catch {
    res.status(500).json({ message: 'Could not reset syllabus template. Please try again.', error: 'Could not reset syllabus template. Please try again.' });
  }
});
router.get('/template/logo/:side', requireAuth, async (req, res) => {
  try {
    const bytes = await syllabusTemplate.readLogo(req.params.side);
    if (!bytes) return res.status(404).json({ error: 'No custom logo configured.' });
    res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' });
    res.send(bytes);
  } catch {
    res.status(500).json({ message: 'Could not load logo image. Please try again.', error: 'Could not load logo image. Please try again.' });
  }
});
router.post('/template/logo/:side', requireTemplateManager, (req, res) => {
  uploadLogo(req, res, async (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Logo image must be 2 MB or smaller.' : 'Upload a valid PNG or JPEG logo image.';
      return res.status(status).json({ message: msg, error: msg });
    }
    try {
      const result = await syllabusTemplate.saveLogo(req.app.locals.db, req.params.side, req.file?.buffer, req.session.user);
      if (!result.ok) return res.status(result.status || 400).json({ message: result.error, error: result.error });
      res.json({ template: result.value });
    } catch {
      res.status(500).json({ message: 'Could not save logo image. Please try again.', error: 'Could not save logo image. Please try again.' });
    }
  });
});
router.delete('/template/logo/:side', requireTemplateManager, async (req, res) => {
  try {
    const result = await syllabusTemplate.removeLogo(req.app.locals.db, req.params.side, req.session.user);
    if (!result.ok) return res.status(result.status || 400).json({ message: result.error, error: result.error });
    res.json({ template: result.value });
  } catch {
    res.status(500).json({ message: 'Could not remove logo image. Please try again.', error: 'Could not remove logo image. Please try again.' });
  }
});
// MS Word (.docx) custom template endpoints: VPAA/admin can download a starter .docx with merge placeholders,
// edit borders/columns/signatures in Microsoft Word, upload it back, and all Word exports merge into it.
router.get('/template/docx/starter', requireTemplateManager, async (req, res) => {
  try {
    const bytes = await syllabusTemplate.starterDocx(req.app.locals.db);
    res.set({
      'Content-Type': DOCX_MIME,
      'Content-Disposition': 'attachment; filename="LCUP-Syllabus-Starter-Template.docx"',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(bytes);
  } catch {
    res.status(500).json({ message: 'Could not generate starter Word template.', error: 'Could not generate starter Word template.' });
  }
});
router.get('/template/docx', requireTemplateManager, async (req, res) => {
  try {
    const bytes = await syllabusTemplate.readDocx();
    if (!bytes) return res.status(404).json({ message: 'No custom Word template uploaded.', error: 'No custom Word template uploaded.' });
    const tpl = await syllabusTemplate.read(req.app.locals.db);
    const name = tpl.document.customDocxName || 'custom-syllabus-template.docx';
    res.set({
      'Content-Type': DOCX_MIME,
      'Content-Disposition': `attachment; filename="${name.replace(/"/g, '')}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(bytes);
  } catch {
    res.status(500).json({ message: 'Could not load custom Word template. Please try again.', error: 'Could not load custom Word template. Please try again.' });
  }
});
router.post('/template/docx', requireTemplateManager, (req, res) => {
  uploadDocx(req, res, async (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Word template file must be 10 MB or smaller.' : 'Upload a valid Microsoft Word (.docx) file.';
      return res.status(status).json({ message: msg, error: msg });
    }
    try {
      const result = await syllabusTemplate.saveDocx(req.app.locals.db, req.file?.buffer, req.file?.originalname, req.session.user);
      if (!result.ok) return res.status(result.status || 400).json({ message: result.error, error: result.error });
      res.json({ template: result.value, detectedTags: result.detectedTags, hasPlanLoop: result.hasPlanLoop });
    } catch {
      res.status(500).json({ message: 'Could not save Word template. Please try again.', error: 'Could not save Word template. Please try again.' });
    }
  });
});
router.delete('/template/docx', requireTemplateManager, async (req, res) => {
  try {
    const result = await syllabusTemplate.removeDocx(req.app.locals.db, req.session.user);
    res.json({ template: result.value });
  } catch {
    res.status(500).json({ message: 'Could not remove Word template. Please try again.', error: 'Could not remove Word template. Please try again.' });
  }
});
router.post('/template/docx/render', requireAuth, async (req, res) => {
  try {
    const { content, fallback } = req.body || {};
    const bytes = await syllabusTemplate.renderCustomDocx(req.app.locals.db, content || {}, fallback || {});
    if (!bytes) return res.status(404).json({ message: 'No custom Word template configured.', error: 'No custom Word template configured.' });
    res.set({ 'Content-Type': DOCX_MIME, 'X-Content-Type-Options': 'nosniff' });
    res.send(bytes);
  } catch {
    res.status(500).json({ message: 'Could not merge syllabus into the custom Word template.', error: 'Could not merge syllabus into the custom Word template.' });
  }
});
// The switches that change how the app behaves for everyone (strict step order in the builder, AI checking, email), as booleans. Any signed-in
// person may read them: the builder needs strictValidation, the AI Checker aiChecking. Nothing else of the administrator's settings is sent.
router.get('/policy', requireAuth, async (req, res) => {
  try {
    res.json(await adminSettings.policy(req.app.locals.db));
  } catch (err) {
    console.error('SETTINGS POLICY ERROR:', err);
    res.status(500).json({ message: 'Could not load policy settings. Please try again.', error: 'Could not load policy settings. Please try again.' });
  }
});
router.get('/', requireAdmin, async (req, res) => {
  try {
    const [rows] = await req.app.locals.db.query("SELECT setting_value FROM app_settings WHERE setting_key = 'administration'");
    res.json({ settings: { ...DEFAULTS, ...(rows[0] ? JSON.parse(rows[0].setting_value) : {}) } });
  } catch { res.status(500).json({ message: 'Could not load administrator settings. Please try again.' }); }
});
router.put('/', requireAdmin, async (req, res) => {
  const body = req.body;
  if (!body || Object.keys(body).length !== Object.keys(DEFAULTS).length || Object.keys(body).some(key => !Object.hasOwn(DEFAULTS, key)) ||
    !['Undergraduate Syllabus v4', 'Undergraduate Syllabus v3'].includes(body.template) ||
    !/^\d{4}–\d{4}$/.test(body.academicYear) ||
    typeof body.department !== 'string' || !body.department.trim() || body.department.length > 255 ||
    ['aiChecking', 'strictValidation', 'emailNotifications'].some(key => typeof body[key] !== 'boolean')) {
    return res.status(400).json({ message: 'Enter valid administrator settings.' });
  }
  const settings = { ...body, department: body.department.trim() };
  try {
    await req.app.locals.db.query("INSERT INTO app_settings (setting_key, setting_value) VALUES ('administration', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [JSON.stringify(settings)]);
    res.json({ settings });
  } catch { res.status(500).json({ message: 'Could not save administrator settings. Please try again.' }); }
});
module.exports = router;
module.exports.DEFAULTS = DEFAULTS;
