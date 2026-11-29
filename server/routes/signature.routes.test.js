const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');

const tmpPrivateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcup-sig-test-'));
process.env.PRIVATE_DIR = tmpPrivateDir;
process.env.JWT_SECRET = 'signature-tests-only';
process.env.GOOGLE_CLIENT_ID = 'test-client';
process.env.ALLOWED_EMAIL_DOMAIN = 'x.ph';

const auth = require('./auth');
const users = require('./users');
const reviewStages = require('../lib/reviewStages');

test.after(() => {
  fs.rmSync(tmpPrivateDir, { recursive: true, force: true });
});

async function withServer(fn) {
  const rows = [
    { user_id: 1, email: 'dean@x.ph', role: 'admin', first_name: 'Edna', last_name: 'Dayao' },
    { user_id: 2, email: 'vpaa@x.ph', role: 'vpaa', first_name: 'Jaymark', last_name: 'Santos' },
    { user_id: 3, email: 'faculty@x.ph', role: 'faculty', first_name: 'Alessandro', last_name: 'Solis' },
    { user_id: 4, email: 'other@x.ph', role: 'faculty', first_name: 'Ana', last_name: 'Cruz' },
    { user_id: 5, email: 'student@x.ph', role: 'student', first_name: 'Juan', last_name: 'Student' },
  ].map((u) => ({ ...u, avatar_path: null, password_hash: bcrypt.hashSync('Test-pass-12', 4) }));

  const approvedAuthors = new Set();
  const activity = [];
  const app = express();
  app.use(express.json());
  app.use(session({ secret: 'test-session', resave: false, saveUninitialized: false }));
  app.locals.db = {
    query: async (sql, params = []) => {
      if (sql.includes('FROM users WHERE LOWER(email)')) return [rows.filter((u) => u.email === params[0])];
      if (sql.startsWith('SELECT user_id FROM users WHERE user_id')) return [rows.filter((u) => u.user_id === params[0])];
      if (sql.startsWith('SELECT user_id, email, role, first_name, last_name, avatar_path, must_change_password')) return [rows.filter((u) => u.user_id === params[0])];
      if (sql.startsWith('SELECT role FROM users WHERE user_id')) return [rows.filter((u) => u.user_id === params[0]).map((u) => ({ role: u.role }))];
      if (sql.startsWith("SELECT 1 FROM syllabi WHERE user_id = ? AND status = 'approved'")) return [approvedAuthors.has(params[0]) ? [{ 1: 1 }] : []];
      if (sql.startsWith('SELECT verification_status FROM student_profiles')) return [[{ verification_status: 'approved' }]];
      if (sql.startsWith('DELETE FROM remember_tokens')) return [{}];
      if (sql.startsWith('SELECT disabled_at FROM users WHERE user_id')) return [[{ disabled_at: null }]];
      if (sql.startsWith('INSERT INTO account_activity')) { activity.push(params); return [{}]; }
      throw new Error('Unexpected query: ' + sql);
    },
  };
  app.use('/api/auth', auth);
  app.use('/api/users', users);

  const server = await new Promise((resolve) => {
    const sv = app.listen(0, '127.0.0.1', () => resolve(sv));
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';

  const makeClient = () => {
    let cookie = '';
    const capture = (r) => {
      for (const item of r.headers.getSetCookie()) {
        if (item.startsWith('connect.sid=')) cookie = item.split(';')[0];
      }
    };
    const json = async (route, method = 'GET', body) => {
      const response = await fetch(base + route, {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      capture(response);
      return { status: response.status, body: await response.json(), headers: response.headers };
    };
    const raw = async (route, opts = {}) => {
      const response = await fetch(base + route, { ...opts, headers: { ...(opts.headers || {}), Cookie: cookie } });
      capture(response);
      return response;
    };
    return { json, raw };
  };

  try {
    await fn({ makeClient, approvedAuthors, activity });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('staff accounts can save, view, and remove their own e-signature, and syllabi attach signer signature URLs automatically', () => withServer(async ({ makeClient, approvedAuthors }) => {
  const faculty = makeClient();
  const otherFaculty = makeClient();
  const dean = makeClient();
  const vpaa = makeClient();
  const student = makeClient();

  await faculty.json('/auth/login', 'POST', { email: 'faculty@x.ph', password: 'Test-pass-12' });
  await otherFaculty.json('/auth/login', 'POST', { email: 'other@x.ph', password: 'Test-pass-12' });
  await dean.json('/auth/login', 'POST', { email: 'dean@x.ph', password: 'Test-pass-12' });
  await vpaa.json('/auth/login', 'POST', { email: 'vpaa@x.ph', password: 'Test-pass-12' });
  await student.json('/auth/login', 'POST', { email: 'student@x.ph', password: 'Test-pass-12' });

  // Student accounts cannot manage e-signatures
  assert.equal((await student.json('/users/me/signature')).status, 403);

  // Initially no signature
  assert.equal((await faculty.json('/users/me/signature')).body.signatureUrl, null);

  const sigPng = await sharp({
    create: { width: 120, height: 40, channels: 4, background: { r: 11, g: 45, b: 143, alpha: 1 } },
  }).png().toBuffer();

  // Reject non-image disguised as PNG
  const badForm = new FormData();
  badForm.append('file', new Blob([Buffer.from('not an image')], { type: 'image/png' }), 'bad.png');
  assert.equal((await faculty.raw('/users/me/signature', { method: 'POST', body: badForm })).status, 400);

  // Faculty, Dean, and VPAA each save their own e-signature
  for (const client of [faculty, dean, vpaa]) {
    const form = new FormData();
    form.append('file', new Blob([sigPng], { type: 'image/png' }), 'sig.png');
    const res = await client.raw('/users/me/signature', { method: 'POST', body: form });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.match(body.signatureUrl, /^\/api\/users\/\d+\/signature\?v=\d+$/);
  }

  // Another faculty cannot read faculty #3's signature until #3 has an approved syllabus; reviewer (dean) can always read it
  assert.equal((await otherFaculty.raw('/users/3/signature')).status, 404);
  assert.equal((await dean.raw('/users/3/signature')).status, 200);

  // Faculty CAN read institutional signers' signatures (Dean #1, VPAA #2) for their own reviewed/approved syllabi
  const deanImg = await faculty.raw('/users/1/signature');
  assert.equal(deanImg.status, 200);
  assert.equal(deanImg.headers.get('content-type'), 'image/png');
  assert.equal(deanImg.headers.get('x-content-type-options'), 'nosniff');

  // Once faculty #3 has an approved syllabus, students/other faculty can view their signature on that approved form
  approvedAuthors.add(3);
  assert.equal((await student.raw('/users/3/signature')).status, 200);

  // reviewStages automatically attaches signature URLs on submitted, cleared stage, and approved records
  const sub = await reviewStages.submittedOf({ query: async () => [[{ action_date: '2026-08-10T00:00:00Z', user_id: 3 }]] }, 99);
  assert.match(sub.signatureUrl, /^\/api\/users\/3\/signature\?v=\d+$/);

  const stageSummary = reviewStages.summarize(
    [{ syllabus_id: 99, version_id: 1, stage: 'dean', reviewer_id: 1, first_name: 'Edna', last_name: 'Dayao', cleared_at: '2026-08-12T00:00:00Z', note: '' }],
    1,
  );
  const enriched = await reviewStages.attachStageSignatures(stageSummary);
  assert.match(enriched.dean.signatureUrl, /^\/api\/users\/1\/signature\?v=\d+$/);
  const pub = reviewStages.publicStages(enriched);
  assert.match(pub.dean.signatureUrl, /^\/api\/users\/1\/signature\?v=\d+$/);
  assert.equal(pub.dean.byId, undefined, 'publicStages still strips reviewer byId');

  const appr = await reviewStages.approvalOf({ query: async () => [[{ action_date: '2026-08-15T00:00:00Z', user_id: 2, first_name: 'Jaymark', last_name: 'Santos' }]] }, 99);
  assert.match(appr.signatureUrl, /^\/api\/users\/2\/signature\?v=\d+$/);

  // Removing faculty signature clears it immediately
  const del = await faculty.json('/users/me/signature', 'DELETE');
  assert.equal(del.status, 200);
  assert.equal(del.body.signatureUrl, null);
  assert.equal((await faculty.raw('/users/3/signature')).status, 404);
}));
