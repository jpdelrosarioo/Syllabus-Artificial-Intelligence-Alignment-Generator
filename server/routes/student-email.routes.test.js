'use strict';
// End-to-end HTTP tests for student institutional email verification, email login, and forgot-password reset.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const mailer = require('../lib/mailer');
const authRoutes = require('./auth');
const studentRoutes = require('./students');

function makeDb() {
  let nextUserId = 10;
  const users = [
    {
      user_id: 1,
      email: 'faculty@email.lcup.edu.ph',
      password_hash: bcrypt.hashSync('FacultyPass1', 4),
      role: 'faculty',
      first_name: 'Prof',
      last_name: 'One',
      avatar_path: null,
      must_change_password: 0,
      preferred_language: 'en',
      disabled_at: null,
      password_expires_at: null,
    },
  ];
  const profiles = [];
  const enrollments = [];
  const temps = new Map();

  const query = async (sql, params = []) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    if (/^SELECT course_id, code, title FROM courses/i.test(s)) return [[]];
    if (/^SELECT .* FROM academic_years/i.test(s)) return [[{ academic_year_id: 1, label: '2026-2027', status: 'active' }]];
    if (/^SELECT .* FROM courses WHERE/i.test(s)) return [[]];
    if (/^SELECT user_id FROM users WHERE LOWER\(email\) = LOWER\(\?\)/i.test(s)) {
      const target = String(params[0] || '').toLowerCase();
      return [users.filter((u) => u.email.toLowerCase() === target).map((u) => ({ user_id: u.user_id }))];
    }
    if (/^SELECT user_id FROM student_profiles WHERE LOWER\(recovery_email\) = LOWER\(\?\)/i.test(s)) {
      const target = String(params[0] || '').toLowerCase();
      return [profiles.filter((p) => (p.recovery_email || '').toLowerCase() === target).map((p) => ({ user_id: p.user_id }))];
    }
    if (/^SELECT user_id, recovery_email FROM student_profiles WHERE LOWER\(recovery_email\) = \?/i.test(s)) {
      const target = String(params[0] || '').toLowerCase();
      return [profiles.filter((p) => (p.recovery_email || '').toLowerCase() === target).map((p) => ({ user_id: p.user_id, recovery_email: p.recovery_email }))];
    }
    if (/^SELECT user_id, first_name FROM users WHERE user_id = \?/i.test(s)) {
      const uid = Number(params[0]);
      return [users.filter((u) => u.user_id === uid && !u.disabled_at).map((u) => ({ user_id: u.user_id, first_name: u.first_name }))];
    }
    if (/^SELECT user_id, email, first_name FROM users WHERE LOWER\(email\) = \?/i.test(s)) {
      const target = String(params[0] || '').toLowerCase();
      return [users.filter((u) => u.email.toLowerCase() === target && !u.disabled_at)];
    }
    if (/^SELECT user_id, email, password_hash.*FROM users WHERE LOWER\(email\) = LOWER\(\?\)/i.test(s)) {
      const target = String(params[0] || '').toLowerCase();
      return [users.filter((u) => u.email.toLowerCase() === target)];
    }
    if (/^SELECT u\.user_id, u\.email, u\.password_hash.*FROM users u JOIN student_profiles sp ON sp\.user_id = u\.user_id WHERE LOWER\(sp\.recovery_email\) = LOWER\(\?\)/i.test(s)) {
      const target = String(params[0] || '').toLowerCase();
      const sp = profiles.find((p) => (p.recovery_email || '').toLowerCase() === target);
      return [sp ? users.filter((u) => u.user_id === sp.user_id) : []];
    }
    if (/^SELECT verification_status FROM student_profiles WHERE user_id = \?/i.test(s)) {
      const sp = profiles.find((p) => p.user_id === Number(params[0]));
      return [sp ? [{ verification_status: sp.verification_status }] : []];
    }
    if (/^INSERT INTO users/i.test(s)) {
      const id = nextUserId++;
      users.push({
        user_id: id,
        email: params[0],
        password_hash: params[1],
        role: 'student',
        first_name: params[2],
        last_name: params[3],
        avatar_path: null,
        must_change_password: 0,
        preferred_language: 'en',
        disabled_at: null,
        password_expires_at: null,
      });
      return [{ insertId: id }];
    }
    if (/^INSERT INTO student_profiles/i.test(s)) {
      profiles.push({
        user_id: params[0],
        student_id: params[1],
        recovery_email: params[2],
        student_name: params[3],
        verification_status: params[10],
      });
      return [{ affectedRows: 1 }];
    }
    if (/^INSERT INTO student_enrollments/i.test(s)) {
      enrollments.push(params);
      return [{ affectedRows: 1 }];
    }
    if (/^INSERT INTO password_temp/i.test(s)) {
      temps.set(Number(params[0]), { temp_hash: params[1] });
      return [{ affectedRows: 1 }];
    }
    if (/^SELECT temp_hash FROM password_temp WHERE user_id = \?/i.test(s)) {
      const t = temps.get(Number(params[0]));
      return [t ? [t] : []];
    }
    if (/^DELETE FROM password_temp WHERE user_id = \?/i.test(s)) {
      temps.delete(Number(params[0]));
      return [{ affectedRows: 1 }];
    }
    if (/^UPDATE users SET must_change_password = 1 WHERE user_id = \?/i.test(s)) {
      const u = users.find((x) => x.user_id === Number(params[0]));
      if (u) u.must_change_password = 1;
      return [{ affectedRows: 1 }];
    }
    return [[]];
  };

  const conn = {
    query,
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
  };

  return {
    query,
    getConnection: async () => conn,
    users,
    profiles,
  };
}

async function withServer(fn) {
  const db = makeDb();
  const sentEmails = [];
  mailer.setTransport({
    sendMail: async (msg) => {
      sentEmails.push(msg);
      return { accepted: [msg.to] };
    },
  });
  authRoutes.signInLimiter.reset();
  authRoutes.forgotLimiter.reset();
  studentRoutes.registerLimiter.reset();
  studentRoutes.emailCodeIpLimiter.reset();
  studentRoutes.emailCodeAddrLimiter.reset();
  studentRoutes.emailCodeSessionLimiter.reset();

  const app = express();
  app.use(express.json());
  app.use(session({ secret: 'test-secret', resave: false, saveUninitialized: false }));
  app.locals.db = db;

  // Test helper route to seed a valid COR scan in the session (without calling Claude)
  app.post('/test/seed-scan', (req, res) => {
    req.session.corScan = {
      file: null,
      at: Date.now(),
      terms: '2026-04-01',
      termsAt: new Date().toISOString(),
      parsed: {
        isOfficialCor: 'yes',
        studentId: '24-1234-567',
        studentName: 'DELA CRUZ, JUAN',
        program: 'BS Information Technology',
        programCode: 'BSIT',
        programOk: 'yes',
        yearLevel: 2,
        section: '2A',
        schoolYear: '2026-2027',
        term: '1st Semester',
        subjects: [{ code: 'IT201', title: 'Data Structures', section: '2A' }],
      },
    };
    res.json({ ok: true });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/students', studentRoutes);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const post = async (url, body) => {
    const res = await fetch(base + url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body || {}),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  try {
    await fn({ post, db, sentEmails });
  } finally {
    mailer.setTransport(null);
    await new Promise((r) => server.close(r));
  }
}

test('student email verification blocks staff email collisions and requires valid 6-digit code', () => withServer(async ({ post, db, sentEmails }) => {
  await post('/test/seed-scan');

  // Non-institutional email rejected
  const badDomain = await post('/api/students/send-code', { email: 'juan@gmail.com' });
  assert.strictEqual(badDomain.status, 400);

  // Staff email collision rejected with 409
  const staffCollision = await post('/api/students/send-code', { email: 'faculty@email.lcup.edu.ph' });
  assert.strictEqual(staffCollision.status, 409);

  // Valid student institutional email sends 6-digit code
  const okSend = await post('/api/students/send-code', { email: 'juan.student@email.lcup.edu.ph' });
  assert.strictEqual(okSend.status, 200);
  assert.strictEqual(sentEmails.length, 1);
  assert.strictEqual(sentEmails[0].to, 'juan.student@email.lcup.edu.ph');
  const codeMatch = sentEmails[0].text.match(/Verification code:\s*(\d{6})/);
  assert.ok(codeMatch, '6-digit code is present in verification email');
  const code = codeMatch[1];

  // Wrong code is rejected
  const wrongCode = await post('/api/students/register', {
    password: 'MyPassword123',
    email: 'juan.student@email.lcup.edu.ph',
    code: code === '000000' ? '111111' : '000000',
  });
  assert.strictEqual(wrongCode.status, 400);

  // Correct code creates student account strictly with role='student'
  const reg = await post('/api/students/register', {
    password: 'MyPassword123',
    email: 'juan.student@email.lcup.edu.ph',
    code,
  });
  assert.strictEqual(reg.status, 200);
  assert.strictEqual(db.profiles.length, 1);
  assert.strictEqual(db.profiles[0].recovery_email, 'juan.student@email.lcup.edu.ph');

  // Student can sign in with Student ID -> role is strictly 'student'
  const loginById = await post('/api/auth/login', { email: '24-1234-567', password: 'MyPassword123' });
  assert.strictEqual(loginById.status, 200);
  assert.strictEqual(loginById.data.user.role, 'student');

  // Student can also sign in with institutional email -> role is still strictly 'student'
  const loginByEmail = await post('/api/auth/login', { email: 'juan.student@email.lcup.edu.ph', password: 'MyPassword123' });
  assert.strictEqual(loginByEmail.status, 200);
  assert.strictEqual(loginByEmail.data.user.role, 'student');

  // Forgot password sends a temporary password to student's recovery_email
  const forgot = await post('/api/auth/forgot-password', { email: 'juan.student@email.lcup.edu.ph' });
  assert.strictEqual(forgot.status, 200);
  await authRoutes.settled();
  assert.strictEqual(sentEmails.length, 2);
  assert.strictEqual(sentEmails[1].to, 'juan.student@email.lcup.edu.ph');
  const tempMatch = sentEmails[1].text.match(/Temporary password:\s*(\S+)/);
  assert.ok(tempMatch, 'temporary password is sent to student recovery email');

  // Student signs in with temporary password via email and is prompted to change password
  const loginTemp = await post('/api/auth/login', { email: 'juan.student@email.lcup.edu.ph', password: tempMatch[1] });
  assert.strictEqual(loginTemp.status, 200);
  assert.strictEqual(loginTemp.data.user.role, 'student');
  assert.strictEqual(loginTemp.data.user.mustChangePassword, true);
}));
