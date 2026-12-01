'use strict';
// End-to-end HTTP tests for Authenticator App TOTP 2FA setup, login challenge, one-time backup codes, and disable.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const totp = require('../lib/totp');
const authRoutes = require('./auth');

function makeDb() {
  const admin = {
    user_id: 1,
    email: 'dean@email.lcup.edu.ph',
    password_hash: bcrypt.hashSync('DeanPass123', 4),
    role: 'admin',
    first_name: 'Dean',
    last_name: 'One',
    avatar_path: null,
    must_change_password: 0,
    preferred_language: 'en',
    disabled_at: null,
    password_expires_at: null,
    totp_secret: null,
    totp_enabled_at: null,
    totp_backup_codes: null,
  };

  const query = async (sql, params = []) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    if (/^SELECT user_id FROM users WHERE user_id = \?/i.test(s)) {
      return [Number(params[0]) === admin.user_id && !admin.disabled_at ? [{ user_id: admin.user_id }] : []];
    }
    if (/^SELECT user_id, email, password_hash.*FROM users WHERE LOWER\(email\) = LOWER\(\?\)/i.test(s)) {
      return [admin.email === String(params[0] || '').toLowerCase() ? [admin] : []];
    }
    if (/^SELECT user_id, email, role, first_name, last_name, avatar_path, must_change_password, preferred_language FROM users WHERE LOWER\(email\) = LOWER\(\?\)/i.test(s)) {
      return [admin.email === String(params[0] || '').toLowerCase() ? [admin] : []];
    }
    if (/^SELECT totp_secret, totp_enabled_at, totp_backup_codes FROM users WHERE user_id = \?/i.test(s)) {
      return [[{ totp_secret: admin.totp_secret, totp_enabled_at: admin.totp_enabled_at, totp_backup_codes: admin.totp_backup_codes }]];
    }
    if (/^SELECT totp_enabled_at, totp_backup_codes FROM users WHERE user_id = \?/i.test(s)) {
      return [[{ totp_enabled_at: admin.totp_enabled_at, totp_backup_codes: admin.totp_backup_codes }]];
    }
    if (/^SELECT password_hash, totp_secret, totp_enabled_at, totp_backup_codes FROM users WHERE user_id = \?/i.test(s)) {
      return [[admin]];
    }
    if (/^SELECT user_id, email, role, first_name, last_name, avatar_path, must_change_password, preferred_language FROM users WHERE user_id = \?/i.test(s)) {
      return [[admin]];
    }
    if (/^UPDATE users SET totp_secret = \?, totp_enabled_at = NOW\(\), totp_backup_codes = \? WHERE user_id = \?/i.test(s)) {
      admin.totp_secret = params[0];
      admin.totp_enabled_at = new Date().toISOString();
      admin.totp_backup_codes = params[1];
      return [{ affectedRows: 1 }];
    }
    if (/^UPDATE users SET totp_backup_codes = \? WHERE user_id = \?/i.test(s)) {
      admin.totp_backup_codes = params[0];
      return [{ affectedRows: 1 }];
    }
    if (/^UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL, totp_backup_codes = NULL WHERE user_id = \?/i.test(s)) {
      admin.totp_secret = null;
      admin.totp_enabled_at = null;
      admin.totp_backup_codes = null;
      return [{ affectedRows: 1 }];
    }
    return [[]];
  };

  return { query, admin };
}

async function withServer(fn) {
  const db = makeDb();
  authRoutes.signInLimiter.reset();

  const app = express();
  app.use(express.json());
  app.use(session({ secret: 'test-2fa-secret', resave: false, saveUninitialized: false }));
  app.locals.db = db;
  app.use('/api/auth', authRoutes);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const reqJson = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
    const sid = cookies.find((c) => c.startsWith('connect.sid='));
    if (sid) cookie = sid.split(';')[0];
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  const resetCookie = () => { cookie = ''; };

  try {
    await fn({ reqJson, resetCookie, db });
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test('TOTP 2FA setup, login challenge, one-time backup code, and disable work end-to-end', () => withServer(async ({ reqJson, resetCookie, db }) => {
  // 1. Admin signs in normally before 2FA is enabled
  const login1 = await reqJson('POST', '/api/auth/login', { email: 'dean@email.lcup.edu.ph', password: 'DeanPass123' });
  assert.strictEqual(login1.status, 200);
  assert.strictEqual(login1.data.user.role, 'admin');

  // 2. Start 2FA setup -> receives secret and QR PNG data URL
  const setup = await reqJson('POST', '/api/auth/2fa/setup', {});
  assert.strictEqual(setup.status, 200);
  assert.ok(setup.data.secret && setup.data.secret.length >= 26);
  assert.match(setup.data.qrDataUrl, /^data:image\/png;base64,/);

  // 3. Invalid 6-digit code refused
  const badEnable = await reqJson('POST', '/api/auth/2fa/enable', { code: '000000' });
  assert.strictEqual(badEnable.status, 400);

  // 4. Valid TOTP code enables 2FA, encrypts secret at rest, returns 8 backup codes
  const validCode = totp.generateTotp(setup.data.secret);
  const enabled = await reqJson('POST', '/api/auth/2fa/enable', { code: validCode });
  assert.strictEqual(enabled.status, 200);
  assert.strictEqual(enabled.data.enabled, true);
  assert.strictEqual(enabled.data.backupCodes.length, 8);
  assert.ok(db.admin.totp_secret.startsWith('v1:'), 'TOTP secret is encrypted at rest');
  assert.notStrictEqual(db.admin.totp_secret, setup.data.secret);

  // 5. Fresh browser login now requires 2FA and does NOT authenticate yet
  resetCookie();
  const login2 = await reqJson('POST', '/api/auth/login', { email: 'dean@email.lcup.edu.ph', password: 'DeanPass123' });
  assert.strictEqual(login2.status, 200);
  assert.strictEqual(login2.data.requires2fa, true);
  assert.strictEqual(login2.data.user, undefined);
  const meBefore = await reqJson('GET', '/api/auth/me');
  assert.strictEqual(meBefore.status, 401);

  // 6. Wrong 2FA code refused; valid TOTP code completes sign-in
  const bad2fa = await reqJson('POST', '/api/auth/login/2fa', { code: '999999' });
  assert.strictEqual(bad2fa.status, 401);
  const ok2fa = await reqJson('POST', '/api/auth/login/2fa', { code: totp.generateTotp(setup.data.secret) });
  assert.strictEqual(ok2fa.status, 200);
  assert.strictEqual(ok2fa.data.user.role, 'admin');

  // 7. Backup code works once, then cannot be reused
  resetCookie();
  await reqJson('POST', '/api/auth/login', { email: 'dean@email.lcup.edu.ph', password: 'DeanPass123' });
  const backupCode = enabled.data.backupCodes[0];
  const okBackup = await reqJson('POST', '/api/auth/login/2fa', { code: backupCode });
  assert.strictEqual(okBackup.status, 200);

  resetCookie();
  await reqJson('POST', '/api/auth/login', { email: 'dean@email.lcup.edu.ph', password: 'DeanPass123' });
  const reuseBackup = await reqJson('POST', '/api/auth/login/2fa', { code: backupCode });
  assert.strictEqual(reuseBackup.status, 401);

  // 8. Complete sign-in and disable 2FA with current password
  const ok2faAgain = await reqJson('POST', '/api/auth/login/2fa', { code: totp.generateTotp(setup.data.secret) });
  assert.strictEqual(ok2faAgain.status, 200);
  const badDisable = await reqJson('POST', '/api/auth/2fa/disable', { password: 'WrongPassword' });
  assert.strictEqual(badDisable.status, 400);
  const okDisable = await reqJson('POST', '/api/auth/2fa/disable', { password: 'DeanPass123' });
  assert.strictEqual(okDisable.status, 200);
  assert.strictEqual(okDisable.data.enabled, false);
}));

test('Google Sign-In enforces TOTP 2FA when enabled on a staff account', () => withServer(async ({ reqJson, resetCookie }) => {
  const prevClientId = process.env.GOOGLE_CLIENT_ID;
  process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
  authRoutes.setGoogleClient({
    verifyIdToken: async () => ({
      getPayload: () => ({ email: 'dean@email.lcup.edu.ph', email_verified: true }),
    }),
  });

  try {
    // 1. Before 2FA is enabled, Google Sign-In authenticates directly
    const g1 = await reqJson('POST', '/api/auth/google', { idToken: 'fake-token' });
    assert.strictEqual(g1.status, 200);
    assert.strictEqual(g1.data.user.role, 'admin');

    // 2. Enable 2FA for the account
    const setup = await reqJson('POST', '/api/auth/2fa/setup', {});
    assert.strictEqual(setup.status, 200);
    const enabled = await reqJson('POST', '/api/auth/2fa/enable', { code: totp.generateTotp(setup.data.secret) });
    assert.strictEqual(enabled.status, 200);

    // 3. Fresh browser Google Sign-In now requires 2FA and does NOT create a logged-in session yet
    resetCookie();
    const g2 = await reqJson('POST', '/api/auth/google', { idToken: 'fake-token' });
    assert.strictEqual(g2.status, 200);
    assert.strictEqual(g2.data.requires2fa, true);
    assert.strictEqual(g2.data.email, 'dean@email.lcup.edu.ph');
    assert.strictEqual(g2.data.user, undefined);
    const meBefore = await reqJson('GET', '/api/auth/me');
    assert.strictEqual(meBefore.status, 401);

    // 4. Valid authenticator code completes Google Sign-In
    const ok2fa = await reqJson('POST', '/api/auth/login/2fa', { code: totp.generateTotp(setup.data.secret) });
    assert.strictEqual(ok2fa.status, 200);
    assert.strictEqual(ok2fa.data.user.role, 'admin');
  } finally {
    authRoutes.setGoogleClient(null);
    if (prevClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevClientId;
  }
}));
