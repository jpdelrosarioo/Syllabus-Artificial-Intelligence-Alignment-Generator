'use strict';
// Admin ownership transfer (lib/adminTransfer.js, POST /api/users/:id/transfer-admin): atomic role swap,
// immediate session/access updates for both accounts, audit trail, notification, and edge-case refusals.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
process.env.JWT_SECRET = 'admin-transfer-tests-only';

const PASS = 'Test-pass-12';

async function withServer(fn, { migrated = true } = {}) {
  const users = [
    { user_id: 1, email: 'admin@x.ph', role: 'admin', first_name: 'Ana', last_name: 'Admin' },
    { user_id: 2, email: 'dean2@x.ph', role: 'admin', first_name: 'Dan', last_name: 'Dean' },
    { user_id: 5, email: 'faculty@x.ph', role: 'faculty', first_name: 'Fay', last_name: 'Faculty' },
    { user_id: 6, email: 'vpaa@x.ph', role: 'vpaa', first_name: 'Vic', last_name: 'Vpaa' },
    { user_id: 7, email: 'student@x.ph', role: 'student', first_name: 'Stu', last_name: 'Dent' },
    { user_id: 8, email: 'disabled@x.ph', role: 'faculty', first_name: 'Dis', last_name: 'Abled', disabled_at: '2026-11-01 00:00:00' },
  ].map((u) => ({
    avatar_path: null,
    must_change_password: 0,
    preferred_language: 'en',
    created_at: '2026-01-01',
    password_hash: bcrypt.hashSync(PASS, 4),
    disabled_at: null,
    disabled_by: null,
    ...u,
  }));

  const s = { users, open: false, activity: [], notifications: [] };
  const noColumn = () => Object.assign(new Error("Unknown column 'disabled_at' in 'field list'"), { code: 'ER_BAD_FIELD_ERROR', errno: 1054 });

  const query = async (sql, p = []) => {
    if (!migrated && /disabled_at|disabled_by/.test(sql)) throw noColumn();
    const active = sql.includes('AND disabled_at IS NULL');
    const pick = (rows) => (active ? rows.filter((u) => !u.disabled_at) : rows);

    if (sql.includes('FROM users WHERE LOWER(email) = LOWER(?)') && sql.includes('password_hash')) {
      return [s.users.filter((u) => u.email === String(p[0]).toLowerCase())];
    }
    if (sql.startsWith('SELECT user_id FROM users WHERE user_id')) {
      return [pick(s.users.filter((u) => u.user_id === p[0])).map((u) => ({ user_id: u.user_id }))];
    }
    if (sql.startsWith('SELECT role, must_change_password FROM users WHERE user_id')) {
      return [s.users.filter((u) => u.user_id === p[0]).map((u) => ({ role: u.role, must_change_password: u.must_change_password }))];
    }
    if (sql.startsWith('SELECT disabled_at FROM users WHERE user_id')) {
      return [s.users.filter((u) => u.user_id === p[0]).map((u) => ({ disabled_at: u.disabled_at }))];
    }
    if (sql.startsWith('SELECT user_id, email, role, first_name, last_name, avatar_path, created_at FROM users ORDER BY')) {
      return [s.users.map((u) => ({ ...u }))];
    }
    if (sql.startsWith('SELECT user_id FROM users WHERE disabled_at IS NOT NULL')) {
      return [s.users.filter((u) => u.disabled_at).map((u) => ({ user_id: u.user_id }))];
    }
    if (sql.includes('FROM users WHERE user_id IN (?, ?) ORDER BY user_id FOR UPDATE')) {
      assert.equal(s.open, true, 'row lock must run inside a transaction');
      const ids = new Set([Number(p[0]), Number(p[1])]);
      return [s.users.filter((u) => ids.has(u.user_id)).sort((a, b) => a.user_id - b.user_id).map((u) => ({ ...u }))];
    }
    if (sql === "UPDATE users SET role = 'admin' WHERE user_id = ?") {
      assert.equal(s.open, true);
      const u = s.users.find((x) => x.user_id === Number(p[0]));
      u.role = 'admin';
      return [{ affectedRows: 1 }];
    }
    if (sql === "UPDATE users SET role = 'faculty' WHERE user_id = ?") {
      assert.equal(s.open, true);
      const u = s.users.find((x) => x.user_id === Number(p[0]));
      u.role = 'faculty';
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('INSERT INTO account_activity')) {
      const [user_id, action, , subject, notes] = p;
      s.activity.push({ user_id, action, subject, notes });
      return [{}];
    }
    if (sql.startsWith('INSERT INTO notifications')) {
      const [user_id, type, , title, body] = p;
      s.notifications.push({ user_id, type, title, body });
      return [{}];
    }
    if (sql.includes('FROM syllabi') || sql.includes('FROM syllabus_review_stages')) {
      return [[]];
    }
    throw new Error('Unexpected query: ' + sql);
  };

  const conn = {
    query,
    beginTransaction: async () => { s.open = true; },
    commit: async () => { s.open = false; },
    rollback: async () => { s.open = false; },
    release() {},
  };

  const app = express();
  app.use(express.json());
  app.use(session({ secret: 'test-session', resave: false, saveUninitialized: false }));
  app.locals.db = { query, getConnection: async () => conn };
  app.use('/api/auth', require('./auth'));
  app.use('/api/users', require('./users'));

  const server = await new Promise((resolve) => { const sv = app.listen(0, '127.0.0.1', () => resolve(sv)); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const client = () => {
    let cookie = '';
    return async (route, method = 'GET', body) => {
      const response = await fetch(base + route, {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      for (const item of response.headers.getSetCookie()) if (item.startsWith('connect.sid=')) cookie = item.split(';')[0];
      return { status: response.status, body: await response.json() };
    };
  };
  const signedIn = async (email) => {
    const c = client();
    assert.equal((await c('/auth/login', 'POST', { email, password: PASS })).status, 200, email);
    return c;
  };
  try { await fn({ s, client, signedIn }); } finally { await new Promise((resolve) => server.close(resolve)); }
}

test('admin transfers ownership to an active faculty member: roles swap atomically, sessions update immediately, audit + notification recorded', () => withServer(async ({ s, signedIn }) => {
  const admin = await signedIn('admin@x.ph');
  const faculty = await signedIn('faculty@x.ph');

  assert.equal((await faculty('/users')).status, 403, 'faculty cannot list users before transfer');

  const res = await admin('/users/5/transfer-admin', 'POST');
  assert.equal(res.status, 200);
  assert.equal(res.body.user.role, 'faculty');
  assert.equal(res.body.transferredTo.id, 5);
  assert.equal(res.body.transferredTo.role, 'admin');
  assert.equal(res.body.transferredTo.previousRole, 'faculty');

  assert.equal(s.users.find((u) => u.user_id === 1).role, 'faculty');
  assert.equal(s.users.find((u) => u.user_id === 5).role, 'admin');

  assert.equal((await admin('/users')).status, 403, 'outgoing admin immediately loses admin access');
  assert.equal((await faculty('/users')).status, 200, 'new admin immediately gains admin access');

  assert.ok(s.activity.some((a) => a.user_id === 1 && a.action === 'admin_transfer' && a.subject === 'Fay Faculty' && a.notes === 'faculty'));
  assert.ok(s.notifications.some((n) => n.user_id === 5 && n.type === 'role_change'));
}));

test('admin can transfer ownership to another active staff role such as VPAA', () => withServer(async ({ s, signedIn }) => {
  const admin = await signedIn('admin@x.ph');
  const res = await admin('/users/6/transfer-admin', 'POST');
  assert.equal(res.status, 200);
  assert.equal(res.body.transferredTo.previousRole, 'vpaa');
  assert.equal(s.users.find((u) => u.user_id === 6).role, 'admin');
  assert.equal(s.users.find((u) => u.user_id === 1).role, 'faculty');
}));

test('refuses self-transfer, non-admin caller, student, disabled account, already-admin, and unknown user', () => withServer(async ({ s, signedIn }) => {
  const admin = await signedIn('admin@x.ph');
  const faculty = await signedIn('faculty@x.ph');

  const self = await admin('/users/1/transfer-admin', 'POST');
  assert.equal(self.status, 400);
  assert.equal(self.body.code, 'cannot_transfer_self');

  const nonAdmin = await faculty('/users/6/transfer-admin', 'POST');
  assert.equal(nonAdmin.status, 403);

  const student = await admin('/users/7/transfer-admin', 'POST');
  assert.equal(student.status, 400);
  assert.equal(student.body.code, 'ineligible_role');

  const disabled = await admin('/users/8/transfer-admin', 'POST');
  assert.equal(disabled.status, 409);
  assert.equal(disabled.body.code, 'target_disabled');

  const alreadyAdmin = await admin('/users/2/transfer-admin', 'POST');
  assert.equal(alreadyAdmin.status, 409);
  assert.equal(alreadyAdmin.body.code, 'already_admin');

  const unknown = await admin('/users/999/transfer-admin', 'POST');
  assert.equal(unknown.status, 404);

  assert.equal(s.users.find((u) => u.user_id === 1).role, 'admin');
}));

test('refuses creating another admin directly via POST /api/users', () => withServer(async ({ signedIn }) => {
  const admin = await signedIn('admin@x.ph');
  const res = await admin('/users', 'POST', {
    firstName: 'New',
    lastName: 'Admin',
    email: 'newadmin@email.lcup.edu.ph',
    role: 'admin',
  });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /Transfer Admin/i);
}));

test('works cleanly on databases before the disabled_at migration', () => withServer(async ({ s, signedIn }) => {
  const admin = await signedIn('admin@x.ph');
  const res = await admin('/users/5/transfer-admin', 'POST');
  assert.equal(res.status, 200);
  assert.equal(s.users.find((u) => u.user_id === 5).role, 'admin');
  assert.equal(s.users.find((u) => u.user_id === 1).role, 'faculty');
}, { migrated: false }));
