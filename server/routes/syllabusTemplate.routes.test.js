const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');

const tmpPrivateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcup-tpl-test-'));
process.env.PRIVATE_DIR = tmpPrivateDir;
process.env.JWT_SECRET = 'template-tests-only';
process.env.GOOGLE_CLIENT_ID = 'test-client';
process.env.ALLOWED_EMAIL_DOMAIN = 'x.ph';

const auth = require('./auth');
const settings = require('./settings');
const { DEFAULT_SYLLABUS_TEMPLATE } = require('../../shared/syllabusTemplate.cjs');

test.after(() => {
  fs.rmSync(tmpPrivateDir, { recursive: true, force: true });
});

async function withServer(fn) {
  const rows = [
    { user_id: 1, email: 'admin@x.ph', role: 'admin', first_name: 'Diana', last_name: 'Evale' },
    { user_id: 2, email: 'vpaa@x.ph', role: 'vpaa', first_name: 'Divina', last_name: 'Reyes' },
    { user_id: 3, email: 'faculty@x.ph', role: 'faculty', first_name: 'Ana', last_name: 'Cruz' },
    { user_id: 4, email: 'asst@x.ph', role: 'asst_vpaa', first_name: 'Roberto', last_name: 'Santos' },
    { user_id: 5, email: 'lic@x.ph', role: 'lic_director', first_name: 'Liza', last_name: 'Lim' },
    { user_id: 6, email: 'student@x.ph', role: 'student', first_name: 'Juan', last_name: 'Dela Cruz' },
  ].map((u) => ({ ...u, avatar_path: null, password_hash: bcrypt.hashSync('Test-pass-12', 4) }));

  const store = new Map();
  const app = express();
  app.use(express.json());
  app.use(session({ secret: 'test-session', resave: false, saveUninitialized: false }));
  app.locals.db = {
    query: async (sql, params = []) => {
      if (sql.includes('FROM users WHERE LOWER(email)')) return [rows.filter((u) => u.email === params[0])];
      if (sql.startsWith('SELECT user_id FROM users WHERE user_id')) return [rows.filter((u) => u.user_id === params[0])];
      if (sql.startsWith('SELECT user_id, email, role, first_name, last_name, avatar_path, must_change_password')) return [rows.filter((u) => u.user_id === params[0])];
      if (sql.startsWith('SELECT verification_status FROM student_profiles')) return [[{ verification_status: 'approved' }]];
      if (sql.startsWith('DELETE FROM remember_tokens')) return [{}];
      if (sql.startsWith('SELECT disabled_at FROM users WHERE user_id')) return [[{ disabled_at: null }]];
      if (sql.startsWith('INSERT INTO account_activity')) return [{}];
      if (sql.startsWith('SELECT setting_value FROM app_settings WHERE setting_key = ?')) {
        const val = store.get(params[0]);
        return [val !== undefined ? [{ setting_value: val }] : []];
      }
      if (sql.startsWith('INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)')) {
        store.set(params[0], params[1]);
        return [{}];
      }
      if (sql.startsWith('DELETE FROM app_settings WHERE setting_key = ?')) {
        store.delete(params[0]);
        return [{}];
      }
      throw new Error('Unexpected query: ' + sql);
    },
  };
  app.use('/api/auth', auth);
  app.use('/api/settings', settings);

  const server = await new Promise((resolve) => {
    const sv = app.listen(0, '127.0.0.1', () => resolve(sv));
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';

  const makeClient = () => {
    let cookie = '';
    const captureCookie = (response) => {
      for (const item of response.headers.getSetCookie()) {
        if (item.startsWith('connect.sid=')) cookie = item.split(';')[0];
      }
    };
    const json = async (route, method = 'GET', body) => {
      const response = await fetch(base + route, {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      captureCookie(response);
      return { status: response.status, body: await response.json(), headers: response.headers };
    };
    const raw = async (route, opts = {}) => {
      const headers = { ...(opts.headers || {}), Cookie: cookie };
      const response = await fetch(base + route, { ...opts, headers });
      captureCookie(response);
      return response;
    };
    return { json, raw };
  };

  try {
    await fn({ makeClient, store });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('all signed-in users can read the syllabus template, while only VPAA and admin can edit or reset it', () => withServer(async ({ makeClient }) => {
  const anon = makeClient();
  assert.equal((await anon.json('/settings/template')).status, 401);

  const vpaa = makeClient();
  const admin = makeClient();
  const faculty = makeClient();
  const asst = makeClient();
  const lic = makeClient();
  const student = makeClient();

  await vpaa.json('/auth/login', 'POST', { email: 'vpaa@x.ph', password: 'Test-pass-12' });
  await admin.json('/auth/login', 'POST', { email: 'admin@x.ph', password: 'Test-pass-12' });
  await faculty.json('/auth/login', 'POST', { email: 'faculty@x.ph', password: 'Test-pass-12' });
  await asst.json('/auth/login', 'POST', { email: 'asst@x.ph', password: 'Test-pass-12' });
  await lic.json('/auth/login', 'POST', { email: 'lic@x.ph', password: 'Test-pass-12' });
  await student.json('/auth/login', 'POST', { email: 'student@x.ph', password: 'Test-pass-12' });

  // Every signed-in role gets the default template on GET
  for (const c of [vpaa, admin, faculty, asst, lic, student]) {
    const res = await c.json('/settings/template');
    assert.equal(res.status, 200);
    assert.equal(res.body.template.header.institutionName, DEFAULT_SYLLABUS_TEMPLATE.header.institutionName);
  }

  // Non-VPAA/non-admin roles get 403 on PUT and reset
  const customPayload = {
    ...DEFAULT_SYLLABUS_TEMPLATE,
    header: { ...DEFAULT_SYLLABUS_TEMPLATE.header, collegeName: 'College of Computing Studies' },
    document: { ...DEFAULT_SYLLABUS_TEMPLATE.document, formCode: 'PRE-VPAA-FO-002(012)', orientation: 'portrait' },
  };
  for (const c of [faculty, asst, lic, student]) {
    assert.equal((await c.json('/settings/template', 'PUT', customPayload)).status, 403);
    assert.equal((await c.json('/settings/template/reset', 'POST')).status, 403);
  }

  // VPAA can save updates, and faculty immediately reads the updated template
  const saved = await vpaa.json('/settings/template', 'PUT', customPayload);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.template.header.collegeName, 'College of Computing Studies');
  assert.equal(saved.body.template.document.formCode, 'PRE-VPAA-FO-002(012)');
  assert.equal(saved.body.template.document.orientation, 'portrait');
  assert.equal(saved.body.template.updatedBy, 'Divina Reyes');

  const facultyRead = await faculty.json('/settings/template');
  assert.equal(facultyRead.body.template.header.collegeName, 'College of Computing Studies');

  // Invalid payload returns 400
  const bad = await vpaa.json('/settings/template', 'PUT', {
    ...customPayload,
    header: { ...customPayload.header, institutionName: '' },
  });
  assert.equal(bad.status, 400);

  // Admin can reset back to defaults
  const reset = await admin.json('/settings/template/reset', 'POST');
  assert.equal(reset.status, 200);
  assert.equal(reset.body.template.header.collegeName, DEFAULT_SYLLABUS_TEMPLATE.header.collegeName);
  assert.equal(reset.body.template.document.orientation, 'landscape');
}));

test('VPAA can upload, serve, and remove custom header logos with magic-byte validation', () => withServer(async ({ makeClient }) => {
  const vpaa = makeClient();
  const faculty = makeClient();
  await vpaa.json('/auth/login', 'POST', { email: 'vpaa@x.ph', password: 'Test-pass-12' });
  await faculty.json('/auth/login', 'POST', { email: 'faculty@x.ph', password: 'Test-pass-12' });

  const pngBytes = await sharp({
    create: { width: 16, height: 16, channels: 4, background: { r: 11, g: 45, b: 143, alpha: 1 } },
  }).png().toBuffer();

  // Faculty cannot upload a logo
  const facForm = new FormData();
  facForm.append('file', new Blob([pngBytes], { type: 'image/png' }), 'logo.png');
  const facRes = await faculty.raw('/settings/template/logo/left', { method: 'POST', body: facForm });
  assert.equal(facRes.status, 403);

  // Non-image file disguised as PNG is rejected with 400
  const badForm = new FormData();
  badForm.append('file', new Blob([Buffer.from('not a real png image')], { type: 'image/png' }), 'fake.png');
  const badRes = await vpaa.raw('/settings/template/logo/left', { method: 'POST', body: badForm });
  assert.equal(badRes.status, 400);

  // Valid PNG succeeds and returns versioned template
  const okForm = new FormData();
  okForm.append('file', new Blob([pngBytes], { type: 'image/png' }), 'seal.png');
  const okRes = await vpaa.raw('/settings/template/logo/left', { method: 'POST', body: okForm });
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.ok(okBody.template.header.leftLogoVersion, 'leftLogoVersion is populated');

  // Signed-in faculty can fetch the uploaded custom logo PNG
  const imgRes = await faculty.raw('/settings/template/logo/left');
  assert.equal(imgRes.status, 200);
  assert.equal(imgRes.headers.get('content-type'), 'image/png');
  assert.equal(imgRes.headers.get('x-content-type-options'), 'nosniff');
  const imgBuf = Buffer.from(await imgRes.arrayBuffer());
  assert.equal(imgBuf[0], 0x89);
  assert.equal(imgBuf[1], 0x50);

  // VPAA can remove the custom logo and subsequent GET returns 404
  const delRes = await vpaa.json('/settings/template/logo/left', 'DELETE');
  assert.equal(delRes.status, 200);
  assert.equal(delRes.body.template.header.leftLogoVersion, '');
  const goneRes = await faculty.raw('/settings/template/logo/left');
  assert.equal(goneRes.status, 404);
}));

test('VPAA can download starter .docx, upload custom .docx template, merge syllabus exports, and remove it', () => withServer(async ({ makeClient }) => {
  const vpaa = makeClient();
  const faculty = makeClient();
  await vpaa.json('/auth/login', 'POST', { email: 'vpaa@x.ph', password: 'Test-pass-12' });
  await faculty.json('/auth/login', 'POST', { email: 'faculty@x.ph', password: 'Test-pass-12' });

  // Faculty cannot download starter template or upload a custom .docx
  assert.equal((await faculty.raw('/settings/template/docx/starter')).status, 403);

  // VPAA downloads starter .docx
  const starterRes = await vpaa.raw('/settings/template/docx/starter');
  assert.equal(starterRes.status, 200);
  const starterBytes = Buffer.from(await starterRes.arrayBuffer());
  assert.equal(starterBytes[0], 0x50);
  assert.equal(starterBytes[1], 0x4b);

  // Invalid non-docx file is rejected with 400
  const badForm = new FormData();
  badForm.append('file', new Blob([Buffer.from('plain text not docx')], { type: 'application/octet-stream' }), 'bad.docx');
  assert.equal((await vpaa.raw('/settings/template/docx', { method: 'POST', body: badForm })).status, 400);

  // Faculty upload gets 403
  const facForm = new FormData();
  facForm.append('file', new Blob([starterBytes]), 'LCUP-Custom-2027.docx');
  assert.equal((await faculty.raw('/settings/template/docx', { method: 'POST', body: facForm })).status, 403);

  // VPAA uploads custom .docx template
  const okForm = new FormData();
  okForm.append('file', new Blob([starterBytes]), 'LCUP-Custom-2027.docx');
  const upRes = await vpaa.raw('/settings/template/docx', { method: 'POST', body: okForm });
  assert.equal(upRes.status, 200);
  const upBody = await upRes.json();
  assert.equal(upBody.template.document.useCustomDocx, true);
  assert.equal(upBody.template.document.customDocxName, 'LCUP-Custom-2027.docx');
  assert.ok(upBody.template.document.customDocxVersion);
  assert.equal(upBody.hasPlanLoop, true);
  assert.ok(upBody.detectedTags.includes('course_code'));

  // Any signed-in user (e.g. faculty) can render a syllabus through the uploaded custom Word template
  const renderRes = await faculty.raw('/settings/template/docx/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: {
        meta: { code: 'IT 305', title: 'Web Systems', lecture: '2', lab: '1' },
        plan: [{ id: 'p1', week: '1', kind: 'lesson', ilos: [{ id: 'i1', text: 'Define HTTP', tags: [] }], contents: 'HTTP', activities: 'Lab', tasks: 'Quiz', values: 'Honesty' }],
      },
      fallback: { faculty: 'Prof. Ana Cruz' },
    }),
  });
  assert.equal(renderRes.status, 200);
  const mergedBuf = Buffer.from(await renderRes.arrayBuffer());
  const { parseZip } = require('../lib/docxTemplateEngine');
  const docXml = parseZip(mergedBuf).find((e) => e.name === 'word/document.xml').data.toString('utf8');
  assert.ok(docXml.includes('IT 305') && docXml.includes('Web Systems') && docXml.includes('Prof. Ana Cruz'));

  // VPAA can re-download and delete the custom Word template
  const dlRes = await vpaa.raw('/settings/template/docx');
  assert.equal(dlRes.status, 200);
  const delRes = await vpaa.json('/settings/template/docx', 'DELETE');
  assert.equal(delRes.status, 200);
  assert.equal(delRes.body.template.document.useCustomDocx, false);
  assert.equal(delRes.body.template.document.customDocxVersion, '');
  assert.equal((await vpaa.raw('/settings/template/docx')).status, 404);
}));
