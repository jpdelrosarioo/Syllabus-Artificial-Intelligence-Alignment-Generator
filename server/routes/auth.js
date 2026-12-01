const express = require('express');
const { activeOnly, isDisabled, disabledBody } = require('../lib/accountStatus');
const bcrypt = require('bcryptjs');
const { issueRememberToken, revokeRememberToken, toSessionUser, requireAuth, requireSignedIn, REMEMBER_MS, startSession, endSessionsOf, sessionEnded } = require('../middleware/auth');
const totp = require('../lib/totp');
const { resolveSignInLimits } = require('../lib/signInLimits');
const passwordExpiry = require('../lib/passwordExpiry'); // a generated password that was never replaced stops working (SEC-12)
const { createLimiter } = require('../lib/rateLimit');
const { generatePassword, validatePassword } = require('../lib/passwords');
const mailer = require('../lib/mailer');
const { domain, isSchoolEmail } = require('../lib/emailDomain');
const { OAuth2Client } = require('google-auth-library');
const accountActivity = require('../lib/accountActivity'); // sign-in, sign-out and password changes in the account's Recent Activity
const router = express.Router();

let googleClient = new OAuth2Client();
const setGoogleClient = (client) => { googleClient = client || new OAuth2Client(); }; // tests put a fake verifier here (like mailer.setTransport)

// Failed sign-ins are limited (lib/signInLimits.js): per account and per address for a password, per address for Google. A slot is taken before the
// password or token is looked at, so requests sent at the same moment cannot all slip past the limit, and handed back when the sign-in turns out to be
// correct: a correct sign-in is never counted, and it does not clear earlier failures either. Only password sign-in is ever closed for an account;
// Google sign-in and a remembered device still work for its owner, so nobody is locked out of their account by someone else's guesses.
const LIMITS = resolveSignInLimits(process.env);
const accountFailures = createLimiter({ max: LIMITS.perAccount, windowMs: LIMITS.windowMs });
const ipFailures = createLimiter({ max: LIMITS.perIp, windowMs: LIMITS.windowMs });
const googleFailures = createLimiter({ max: LIMITS.perIp, windowMs: LIMITS.windowMs });
const totpLimiter = createLimiter({ max: 15, windowMs: 15 * 60 * 1000 });
const TOTP_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const TOTP_SETUP_TTL_MS = 10 * 60 * 1000;
const TOTP_MAX_ATTEMPTS = 5;

async function readTotpRow(db, userId) {
  try {
    const [rows] = await db.query('SELECT totp_secret, totp_enabled_at, totp_backup_codes FROM users WHERE user_id = ?', [userId]);
    return rows[0] || null;
  } catch (err) {
    if (err && (err.code === 'ER_BAD_FIELD_ERROR' || err.errno === 1054 || /unexpected query/i.test(err.message || ''))) return null;
    throw err;
  }
}

const signInLimiter = { reset() { accountFailures.reset(); ipFailures.reset(); googleFailures.reset(); totpLimiter.reset(); } };
const TOO_MANY = 'Too many attempts. Try again later.';
const tooMany = (res, slot) => { res.set('Retry-After', String(slot.retryAfterSec)); return res.status(429).json({ message: TOO_MANY, error: TOO_MANY, code: 'too_many_attempts' }); };
// An unknown email costs the same work as a wrong password, so the time an answer takes does not say whether the account exists.
const DUMMY_HASH = bcrypt.hashSync(require('crypto').randomBytes(18).toString('hex'), 10);
const INVALID = 'Invalid email or password';

// "Forgot password" emails a temporary password. It is kept in password_temp, apart from the real one, and lasts TEMP_MINUTES: asking for
// one never changes the current password, so nobody can lock someone out by typing their email.
const TEMP_MINUTES = 30;
const FORGOT_MESSAGE = 'If that email is registered, a temporary password has been sent.';
const forgotLimiter = createLimiter({ max: 5, windowMs: 15 * 60 * 1000 });
const changePasswordLimiter = createLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
const pendingMail = new Set(); // sends in flight, so tests can wait for them
const settled = () => Promise.all([...pendingMail]);

// The unexpired temporary password of a user, or null. A database without the table yet simply has none.
async function findTemp(db, userId) {
  try {
    const [rows] = await db.query('SELECT temp_hash FROM password_temp WHERE user_id = ? AND expires_at > NOW()', [userId]);
    return rows[0] || null;
  } catch (err) {
    if (err.code === 'ER_NO_SUCH_TABLE') return null;
    throw err;
  }
}

// Responses carry both `message` and `error` so the UI and older callers can read either.
const fail = (res, status, message) => res.status(status).json({ message, error: message });

// Verify a Google ID token, check the pre-registered allowlist, and sign in with the session cookie.
router.post('/google', async (req, res) => {
  try {
    const body = req.body || {};
    const idToken = body.token ?? body.idToken;
    if (!idToken || typeof idToken !== 'string') return fail(res, 400, 'token is required');
    if (!process.env.GOOGLE_CLIENT_ID) {
      console.error('GOOGLE AUTH ERROR: GOOGLE_CLIENT_ID is not set in server/.env');
      return fail(res, 503, 'Google sign-in is not configured on the server.'); // a setup gap, not a crash (as lib/googleProfile.js)
    }

    const ipKey = 'ip:' + req.ip;
    const slot = googleFailures.take(ipKey);
    if (!slot.ok) return tooMany(res, slot);

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID });
      payload = ticket.getPayload();
    } catch (verifyErr) {
      console.error('GOOGLE AUTH ERROR: token verification failed:', verifyErr.message);
      return fail(res, 401, 'Google sign-in could not be verified. Please try again.');
    }

    const email = (payload.email || '').toLowerCase();
    if (!payload.email_verified || !isSchoolEmail(email)) {
      return fail(res, 403, `Access denied. Only @${domain()} accounts can sign in.`);
    }

    const db = req.app.locals.db;
    const [rows] = await db.query(
      'SELECT user_id, email, role, first_name, last_name, avatar_path, must_change_password, preferred_language FROM users WHERE LOWER(email) = LOWER(?)',
      [email]
    );
    const user = rows[0];
    // Allowlist: only users an admin has added to `users` may sign in. Offboarding = the row is deleted.
    if (!user) return fail(res, 403, 'Access Denied. Your account is not registered in the system.');
    if (await isDisabled(db, user.user_id)) { await accountActivity.record(db, { userId: user.user_id, action: 'login_failed', notes: 'disabled', request: req }); return res.status(403).json(disabledBody()); }

    // Also start the cookie session so the existing session-based routes keep working. A verified sign-in is not counted against the address.
    googleFailures.give(ipKey);
    if (user.role !== 'student') {
      const totpRow = await readTotpRow(db, user.user_id);
      if (totpRow && totpRow.totp_enabled_at && totpRow.totp_secret) {
        req.session.pending2fa = {
          userId: user.user_id,
          remember: false,
          viaTemp: false,
          viaGoogle: true,
          expiresAt: Date.now() + TOTP_CHALLENGE_TTL_MS,
          attempts: 0,
        };
        return res.json({ requires2fa: true, email: user.email });
      }
    }
    const sessionUser = toSessionUser(user); // carries mustChangePassword: an account that still has its generated password chooses its own first
    await startSession(req, sessionUser);
    await accountActivity.record(db, { userId: user.user_id, action: 'login', notes: 'google', request: req }); // the account's Recent Activity (best effort)
    res.json({ user: sessionUser }); // the session cookie is the sign-in; no token is made (SEC-16)
  } catch (error) {
    console.error('GOOGLE AUTH ERROR:', error);
    fail(res, 500, 'Sign-in failed because of a server error. Please try again.');
  }
});


router.post('/login', async (req, res) => {
  try {
    const { email, password, remember } = req.body || {};
    const db = req.app.locals.db;
    // A student ID may be typed with or without its dashes: 244233624 is the same as 24-4233-624.
    const typed = String(email || '').trim();
    const idMatch = typed.match(/^(\d{2})\s*-?\s*(\d{4})\s*-?\s*(\d{3})$/);
    const login = idMatch ? `${idMatch[1]}-${idMatch[2]}-${idMatch[3]}` : typed;
    const ipKey = 'ip:' + req.ip, accountKey = 'account:' + login.toLowerCase().slice(0, 254);
    const ipSlot = ipFailures.take(ipKey);
    if (!ipSlot.ok) return tooMany(res, ipSlot);
    const accountSlot = accountFailures.take(accountKey);
    if (!accountSlot.ok) return tooMany(res, accountSlot);
    const loginBaseCols = 'user_id, email, password_hash, role, first_name, last_name, avatar_path, must_change_password, preferred_language';
    const loginJoinCols = 'u.user_id, u.email, u.password_hash, u.role, u.first_name, u.last_name, u.avatar_path, u.must_change_password, u.preferred_language';
    async function findUserDirect(param) {
      try {
        const [r] = await db.query(`SELECT ${loginBaseCols}, disabled_at, password_expires_at FROM users WHERE LOWER(email) = LOWER(?)`, [param]);
        return r[0] || null;
      } catch (colErr) {
        if (!colErr || (colErr.code !== 'ER_BAD_FIELD_ERROR' && colErr.errno !== 1054)) throw colErr;
        try {
          const [r] = await db.query(`SELECT ${loginBaseCols}, disabled_at FROM users WHERE LOWER(email) = LOWER(?)`, [param]);
          return r[0] || null;
        } catch (colErr2) {
          if (!colErr2 || (colErr2.code !== 'ER_BAD_FIELD_ERROR' && colErr2.errno !== 1054)) throw colErr2;
          const [r] = await db.query(`SELECT ${loginBaseCols} FROM users WHERE LOWER(email) = LOWER(?)`, [param]);
          return r[0] || null;
        }
      }
    }
    async function findStudentByRecoveryEmail(param) {
      const from = 'users u JOIN student_profiles sp ON sp.user_id = u.user_id WHERE LOWER(sp.recovery_email) = LOWER(?)';
      try {
        const [r] = await db.query(`SELECT ${loginJoinCols}, u.disabled_at, u.password_expires_at FROM ${from}`, [param]);
        return r[0] || null;
      } catch (colErr) {
        if (!colErr || (colErr.code !== 'ER_BAD_FIELD_ERROR' && colErr.errno !== 1054)) throw colErr;
        try {
          const [r] = await db.query(`SELECT ${loginJoinCols}, u.disabled_at FROM ${from}`, [param]);
          return r[0] || null;
        } catch (colErr2) {
          if (!colErr2 || (colErr2.code !== 'ER_BAD_FIELD_ERROR' && colErr2.errno !== 1054)) throw colErr2;
          const [r] = await db.query(`SELECT ${loginJoinCols} FROM ${from}`, [param]);
          return r[0] || null;
        }
      }
    }
    let user = await findUserDirect(login);
    if (!user && login.includes('@')) {
      try {
        user = await findStudentByRecoveryEmail(login);
      } catch (joinErr) {
        if (joinErr && !['ER_BAD_FIELD_ERROR', 'ER_NO_SUCH_TABLE'].includes(joinErr.code) && joinErr.errno !== 1054 && joinErr.errno !== 1146 && !/unexpected query/i.test(joinErr.message || '')) throw joinErr;
      }
    }
    // An unknown email gets the answer of a wrong password, after the same work: the reply does not say which emails are registered.
    if (!user) {
      await bcrypt.compare(String(password || ''), DUMMY_HASH);
      // recorded with no account (it has none), naming what was typed, so the administrator can see attempts on addresses that do not exist
      await accountActivity.record(db, { userId: null, action: 'login_failed', subject: login.slice(0, 254), notes: 'unknown_account', request: req });
      return fail(res, 401, INVALID);
    }

    let valid = user.password_hash ? await bcrypt.compare(String(password || ''), user.password_hash) : false;
    let viaTemp = false;
    if (!valid) { // the current password did not match: it may be the temporary one from "Forgot password"
      const temp = await findTemp(db, user.user_id);
      if (temp && await bcrypt.compare(String(password || ''), temp.temp_hash)) { valid = true; viaTemp = true; }
    }
    // A failed sign-in is recorded on the account it was for, so its owner (and the administrator) can see attempts they did not make. An unknown
    // email has no account to record it on. The answer to the person signing in is unchanged.
    if (!valid) { await accountActivity.record(db, { userId: user.user_id, action: 'login_failed', notes: 'password', request: req }); return fail(res, 401, INVALID); }
    ipFailures.give(ipKey); accountFailures.give(accountKey); // the password is right: this attempt is not a failure, whatever is answered next
    if (user.disabled_at) { await accountActivity.record(db, { userId: user.user_id, action: 'login_failed', notes: 'disabled', request: req }); return res.status(403).json(disabledBody()); }
    // A generated password past its time (only after the password is proven, so a guesser learns nothing). The temporary password of "Forgot password" is apart.
    if (!viaTemp && passwordExpiry.isExpired(user)) {
      await accountActivity.record(db, { userId: user.user_id, action: 'login_failed', notes: 'password_expired', request: req });
      return res.status(403).json({ message: passwordExpiry.EXPIRED, error: passwordExpiry.EXPIRED, code: 'password_expired' });
    } // only after the password is proven, so the answer reveals nothing to a guesser
    if (user.role !== 'student') {
      const totpRow = await readTotpRow(db, user.user_id);
      if (totpRow && totpRow.totp_enabled_at && totpRow.totp_secret) {
        req.session.pending2fa = {
          userId: user.user_id,
          remember: !!remember,
          viaTemp: !!viaTemp,
          expiresAt: Date.now() + TOTP_CHALLENGE_TTL_MS,
          attempts: 0,
        };
        return res.json({ requires2fa: true, email: user.email });
      }
    }

    if (viaTemp) { // the current password stays valid until the new one is chosen
      await db.query('DELETE FROM password_temp WHERE user_id = ?', [user.user_id]).catch(() => {}); // a temporary password signs in once
      await db.query('UPDATE users SET must_change_password = 1 WHERE user_id = ?', [user.user_id]);
      user.must_change_password = 1;
    }

    if (user.role === 'student') {
      const [[profile]] = await db.query('SELECT verification_status FROM student_profiles WHERE user_id = ?', [user.user_id]);
      // 'pending' is from before 2026-11-23, when an unclear scan still made an account for an administrator to check. Nobody checks them now: the
      // administrator removes the account in Users & Roles, and the student registers again with a clearer photo.
      if (!profile || profile.verification_status === 'pending') return fail(res, 403, 'Your registration could not be verified. Ask the administrator to remove it, then register again with a clearer photo of your COR.');
      if (profile.verification_status === 'rejected') return fail(res, 403, 'Your registration was rejected. Contact the administrator.');
    }

    const sessionUser = toSessionUser(user);
    await startSession(req, sessionUser); // a new session id at every sign-in
    if (remember) {
      req.session.cookie.maxAge = REMEMBER_MS;
      await issueRememberToken(db, res, user.user_id);
    } else {
      req.session.cookie.expires = false; // browser-session cookie
      await revokeRememberToken(db, req, res);
    }
    await accountActivity.record(db, { userId: user.user_id, action: 'login', notes: viaTemp ? 'temporary' : 'password', request: req }); // the account's Recent Activity (best effort)
    res.json({ user: sessionUser }); // the session cookie is the sign-in; no token is made (SEC-16)
  } catch (err) {
    console.error('LOGIN ERROR:', err);
    fail(res, 500, 'Sign-in failed because of a server error. Please try again.');
  }
});

router.post('/login/2fa', async (req, res) => {
  try {
    const slot = totpLimiter.take('totp:' + req.ip);
    if (!slot.ok) return tooMany(res, slot);
    const pending = req.session && req.session.pending2fa;
    if (!pending || !pending.userId) return fail(res, 401, 'Your sign-in challenge expired. Sign in again.');
    if (Date.now() > pending.expiresAt) {
      req.session.pending2fa = null;
      return fail(res, 401, 'Your sign-in challenge expired. Sign in again.');
    }
    if (pending.attempts >= TOTP_MAX_ATTEMPTS) {
      req.session.pending2fa = null;
      return fail(res, 429, 'Too many incorrect codes. Sign in again.');
    }

    const db = req.app.locals.db;
    const totpRow = await readTotpRow(db, pending.userId);
    if (!totpRow || !totpRow.totp_enabled_at || !totpRow.totp_secret) {
      req.session.pending2fa = null;
      return fail(res, 401, 'Two-factor authentication is no longer active. Sign in again.');
    }
    const secret = totp.decryptSecret(totpRow.totp_secret);
    if (!secret) {
      req.session.pending2fa = null;
      return fail(res, 500, 'Could not verify two-factor authentication. Contact an administrator.');
    }

    const code = String((req.body && req.body.code) || '').trim();
    let matched = totp.verifyTotp(secret, code);
    let usedBackup = false;
    let remainingBackupJson = totpRow.totp_backup_codes;
    if (!matched) {
      const backup = totp.consumeBackupCode(totpRow.totp_backup_codes, code);
      if (backup.matched) {
        matched = true;
        usedBackup = true;
        remainingBackupJson = backup.remainingJson;
      }
    }
    if (!matched) {
      pending.attempts += 1;
      if (pending.attempts >= TOTP_MAX_ATTEMPTS) req.session.pending2fa = null;
      await accountActivity.record(db, { userId: pending.userId, action: 'login_failed', notes: '2fa', request: req });
      return fail(res, 401, 'Invalid authenticator or backup code.');
    }

    const [rows] = await activeOnly(db, 'SELECT user_id, email, role, first_name, last_name, avatar_path, must_change_password, preferred_language FROM users WHERE user_id = ?', [pending.userId]);
    const user = rows[0];
    if (!user) {
      req.session.pending2fa = null;
      return fail(res, 403, 'This account is no longer active.');
    }

    if (usedBackup) {
      await db.query('UPDATE users SET totp_backup_codes = ? WHERE user_id = ?', [remainingBackupJson, user.user_id]);
    }
    if (pending.viaTemp) {
      await db.query('DELETE FROM password_temp WHERE user_id = ?', [user.user_id]).catch(() => {});
      await db.query('UPDATE users SET must_change_password = 1 WHERE user_id = ?', [user.user_id]);
      user.must_change_password = 1;
    }

    const remember = !!pending.remember;
    req.session.pending2fa = null;
    const sessionUser = toSessionUser(user);
    await startSession(req, sessionUser);
    if (remember) {
      req.session.cookie.maxAge = REMEMBER_MS;
      await issueRememberToken(db, res, user.user_id);
    } else {
      req.session.cookie.expires = false;
      await revokeRememberToken(db, req, res);
    }
    await accountActivity.record(db, { userId: user.user_id, action: 'login', notes: usedBackup ? '2fa_backup' : '2fa', request: req });
    res.json({ user: sessionUser });
  } catch (err) {
    console.error('2FA LOGIN ERROR:', err);
    fail(res, 500, 'Sign-in failed because of a server error. Please try again.');
  }
});

router.get('/2fa/status', requireAuth, async (req, res) => {
  try {
    const me = req.session.user;
    if (me.role === 'student') return res.json({ enabled: false, supported: false, enabledAt: null, backupCodesRemaining: 0 });
    const db = req.app.locals.db;
    let row = null;
    let supported = true;
    try {
      const [rows] = await db.query('SELECT totp_enabled_at, totp_backup_codes FROM users WHERE user_id = ?', [me.id]);
      row = rows[0] || null;
    } catch (err) {
      if (err && (err.code === 'ER_BAD_FIELD_ERROR' || err.errno === 1054)) supported = false;
      else throw err;
    }
    const enabled = Boolean(row && row.totp_enabled_at);
    res.json({
      supported,
      enabled,
      enabledAt: enabled ? row.totp_enabled_at : null,
      backupCodesRemaining: enabled ? totp.countBackupCodes(row.totp_backup_codes) : 0,
    });
  } catch (err) {
    console.error('2FA STATUS ERROR:', err);
    fail(res, 500, 'Could not load two-factor authentication status.');
  }
});

router.post('/2fa/setup', requireAuth, async (req, res) => {
  try {
    const me = req.session.user;
    if (me.role === 'student') return fail(res, 403, 'Two-factor authentication is available for staff accounts.');
    const secret = totp.generateSecret();
    const uri = totp.buildOtpAuthUri({ email: me.email, secret, issuer: 'SyllBase' });
    const qrDataUrl = await totp.toQrDataUrl(uri);
    req.session.pending2faSetup = { secret, expiresAt: Date.now() + TOTP_SETUP_TTL_MS };
    res.json({ secret, qrDataUrl });
  } catch (err) {
    console.error('2FA SETUP ERROR:', err);
    fail(res, 500, 'Could not start two-factor setup.');
  }
});

router.post('/2fa/enable', requireAuth, async (req, res) => {
  try {
    const me = req.session.user;
    if (me.role === 'student') return fail(res, 403, 'Two-factor authentication is available for staff accounts.');
    const setup = req.session && req.session.pending2faSetup;
    if (!setup || !setup.secret || Date.now() > setup.expiresAt) {
      if (req.session) req.session.pending2faSetup = null;
      return fail(res, 400, 'Your setup QR code expired. Generate a new QR code and try again.');
    }
    const code = String((req.body && req.body.code) || '').trim();
    if (!totp.verifyTotp(setup.secret, code)) {
      return fail(res, 400, 'That 6-digit code did not match. Check your authenticator app and try again.');
    }
    const encrypted = totp.encryptSecret(setup.secret);
    const { plain, stored } = totp.generateBackupCodes(8);
    const db = req.app.locals.db;
    try {
      await db.query(
        'UPDATE users SET totp_secret = ?, totp_enabled_at = NOW(), totp_backup_codes = ? WHERE user_id = ?',
        [encrypted, JSON.stringify(stored), me.id]
      );
    } catch (err) {
      if (err && (err.code === 'ER_BAD_FIELD_ERROR' || err.errno === 1054)) {
        return fail(res, 503, 'Two-factor authentication requires a database update (migrate-totp-2fa).');
      }
      throw err;
    }
    req.session.pending2faSetup = null;
    await accountActivity.record(db, { userId: me.id, action: '2fa_enabled', request: req });
    res.json({ enabled: true, backupCodes: plain });
  } catch (err) {
    console.error('2FA ENABLE ERROR:', err);
    fail(res, 500, 'Could not enable two-factor authentication.');
  }
});

router.post('/2fa/disable', requireAuth, async (req, res) => {
  try {
    const me = req.session.user;
    if (me.role === 'student') return fail(res, 403, 'Two-factor authentication is available for staff accounts.');
    const db = req.app.locals.db;
    const [[u]] = await db.query('SELECT password_hash, totp_secret, totp_enabled_at, totp_backup_codes FROM users WHERE user_id = ?', [me.id]);
    if (!u || !u.totp_enabled_at) return res.json({ enabled: false });

    const password = String((req.body && req.body.password) || '');
    const code = String((req.body && req.body.code) || '').trim();
    let authorized = false;
    if (password && u.password_hash) {
      authorized = await bcrypt.compare(password, u.password_hash);
    }
    if (!authorized && code && u.totp_secret) {
      const secret = totp.decryptSecret(u.totp_secret);
      if (secret && totp.verifyTotp(secret, code)) authorized = true;
      else if (totp.consumeBackupCode(u.totp_backup_codes, code).matched) authorized = true;
    }
    if (!authorized) {
      return fail(res, 400, 'Enter your current password or a valid 6-digit authenticator code to disable 2FA.');
    }

    await db.query('UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL, totp_backup_codes = NULL WHERE user_id = ?', [me.id]);
    await accountActivity.record(db, { userId: me.id, action: '2fa_disabled', request: req });
    res.json({ enabled: false });
  } catch (err) {
    console.error('2FA DISABLE ERROR:', err);
    fail(res, 500, 'Could not disable two-factor authentication.');
  }
});

router.post('/logout', async (req, res) => {
  const who = req.session && req.session.user ? req.session.user.id : null; // signing out of a session that already ended records nothing
  if (Number.isInteger(who)) await accountActivity.record(req.app.locals.db, { userId: who, action: 'logout', request: req });
  try { await revokeRememberToken(req.app.locals.db, req, res); } catch {}
  req.session.destroy(() => res.json({ message: 'Logged out' }));
});

// Always the same answer, whether or not the email is registered (and the work happens after the answer, so the time is the same too).
router.post('/forgot-password', async (req, res) => {
  const email = String(req.body && req.body.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, 400, 'Enter the email address you registered with.');
  const slot = [forgotLimiter.take('ip:' + req.ip), forgotLimiter.take('email:' + email)].find((x) => !x.ok);
  if (slot) {
    res.set('Retry-After', String(slot.retryAfterSec));
    return fail(res, 429, 'Too many requests. Try again in ' + Math.ceil(slot.retryAfterSec / 60) + ' minute(s).');
  }
  res.json({ message: FORGOT_MESSAGE });

  const db = req.app.locals.db;
  const job = (async () => {
    const [rows] = await activeOnly(db, 'SELECT user_id, email, first_name FROM users WHERE LOWER(email) = ?', [email]); // a disabled account gets no temporary password
    let user = rows[0];
    let targetEmail = user ? user.email : null;
    if (!user) {
      try {
        const [spRows] = await db.query('SELECT user_id, recovery_email FROM student_profiles WHERE LOWER(recovery_email) = ?', [email]);
        const sp = spRows[0];
        if (sp) {
          const [uRows] = await activeOnly(db, 'SELECT user_id, first_name FROM users WHERE user_id = ?', [sp.user_id]);
          if (uRows[0]) {
            user = uRows[0];
            targetEmail = sp.recovery_email;
          }
        }
      } catch (spErr) {
        if (spErr && !['ER_BAD_FIELD_ERROR', 'ER_NO_SUCH_TABLE'].includes(spErr.code) && spErr.errno !== 1054 && spErr.errno !== 1146 && !/unexpected query/i.test(spErr.message || '')) throw spErr;
      }
    }
    if (!user || !targetEmail) return;
    const password = generatePassword();
    const hash = await bcrypt.hash(password, 10);
    await db.query(
      'INSERT INTO password_temp (user_id, temp_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ' + TEMP_MINUTES + ' MINUTE)) ON DUPLICATE KEY UPDATE temp_hash = VALUES(temp_hash), expires_at = VALUES(expires_at), created_at = CURRENT_TIMESTAMP',
      [user.user_id, hash]
    );
    await mailer.sendCredentials({ to: targetEmail, name: user.first_name, password, reason: 'forgot' });
  })().catch((err) => console.error('FORGOT PASSWORD ERROR:', err.message));
  pendingMail.add(job);
  job.finally(() => pendingMail.delete(job));
});

// The signed-in user chooses their own password. Right after a generated one (welcome email or "Forgot password") the sign-in itself
// was the proof, so the current password is not asked again; otherwise it is.
router.post('/change-password', requireSignedIn, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const me = req.session.user;
    const cpKey = 'cp:' + me.id;
    const cpSlot = changePasswordLimiter.take(cpKey);
    if (!cpSlot.ok) return tooMany(res, cpSlot);
    const { currentPassword, newPassword } = req.body || {};
    const problem = validatePassword(newPassword, { email: me.email });
    if (problem) return fail(res, 400, problem);
    const [rows] = await db.query('SELECT user_id, password_hash FROM users WHERE user_id = ?', [me.id]);
    if (!rows[0]) return fail(res, 404, 'Account not found');
    if (!me.mustChangePassword) {
      const ok = rows[0].password_hash ? await bcrypt.compare(String(currentPassword || ''), rows[0].password_hash) : false;
      if (!ok) return fail(res, 401, 'Your current password is not correct.');
    }
    changePasswordLimiter.give(cpKey);
    const hash = await bcrypt.hash(String(newPassword), 10);
    await db.query('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE user_id = ?', [hash, me.id]);
    await db.query('DELETE FROM password_temp WHERE user_id = ?', [me.id]).catch(() => {}); // a database without the table has nothing to clear
    await db.query('DELETE FROM remember_tokens WHERE user_id = ?', [me.id]); // devices that stayed signed in must sign in again
    await endSessionsOf(me.id); // every other open session of this account ends (with the database store: its rows are deleted, for every server process)
    await startSession(req, { ...me, mustChangePassword: false }, { keepCookie: true }); // and this one continues on a new session id
    await accountActivity.record(db, { userId: me.id, action: 'password_change', notes: me.mustChangePassword ? 'required' : 'self', request: req }); // never the password itself
    res.json({ message: 'Your password was changed.', user: req.session.user });
  } catch (err) {
    console.error('CHANGE PASSWORD ERROR:', err);
    fail(res, 500, 'The password could not be changed because of a server error.');
  }
});

router.get('/me', async (req, res) => {
  if (!req.session.user || sessionEnded(req)) return res.status(401).json({ error: 'Not authenticated' });
  try {
    // The account is authoritative, including preferences saved from another tab or device.
    const [rows] = await activeOnly(req.app.locals.db, 'SELECT user_id, email, role, first_name, last_name, avatar_path, must_change_password, preferred_language FROM users WHERE user_id = ?', [req.session.user.id]);
    if (!rows[0]) return res.status(401).json({ error: 'Not authenticated' });
    req.session.user = toSessionUser(rows[0]);
    res.json({ user: req.session.user });
  } catch { fail(res, 500, 'Could not load your account. Please try again.'); }
});

module.exports = router;
module.exports.forgotLimiter = forgotLimiter;
module.exports.changePasswordLimiter = changePasswordLimiter;
module.exports.signInLimiter = signInLimiter;
module.exports.setGoogleClient = setGoogleClient;
module.exports.settled = settled;
