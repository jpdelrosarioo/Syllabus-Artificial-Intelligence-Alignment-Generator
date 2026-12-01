const fs = require('fs');
const path = require('path');
const multer = require('multer');
const express = require('express');
const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const { requireAuth, requireAdmin, toSessionUser, endSessionsOf } = require('../middleware/auth');
const googleProfile = require('../lib/googleProfile');
const { AVATAR_DIR, avatarRelPath, avatarFile, avatarUrlFor } = require('../lib/avatar');
const signature = require('../lib/signature');
const { inTransaction, SERVER_ERROR } = require('../lib/http'); // SERVER_ERROR: what a client is told about an unexpected failure (the reason is logged)
const { approvedTiedToAccount, accountRefused, CODE: APPROVED_CODE } = require('../lib/approvedRecords');
const accountStatus = require('../lib/accountStatus');
const adminTransfer = require('../lib/adminTransfer');
const { createNotification } = require('../lib/notify');
const { createLimiter } = require('../lib/rateLimit');
const { generatePassword } = require('../lib/passwords');
const passwordExpiry = require('../lib/passwordExpiry'); // a generated password works for GENERATED_PASSWORD_DAYS days
const mailer = require('../lib/mailer');
const { domain, isSchoolEmail } = require('../lib/emailDomain');
const assignments = require('../lib/assignments');
const accountActivity = require('../lib/accountActivity'); // name, language and photo changes in the account's Recent Activity (best effort)
const reviewStages = require('../lib/reviewStages'); // notify a newly created reviewer about pending syllabi already on their turn (best effort)
const router = express.Router();

const { STAFF_ROLES: ROLES, isReviewer } = require('../lib/roles'); // admin = Dean / Academic Administrator; asst_vpaa, lic_director and vpaa review in the approval chain
const resendLimiter = createLimiter({ max: 10, windowMs: 10 * 60 * 1000 }); // per admin

const fail = (res, status, message) => res.status(status).json({ message, error: message });

const toUser = (r) => ({
  id: r.user_id, email: r.email, role: r.role,
  firstName: r.first_name, lastName: r.last_name, createdAt: r.created_at,
  avatarUrl: avatarUrlFor(r.user_id, r.avatar_path),
});

// Account owners may update their name only; role and email remain administrator-managed.
router.patch('/me/profile', requireAuth, async (req, res) => {
  try {
    const { firstName, lastName } = req.body || {};
    if ([firstName, lastName].some(name => typeof name !== 'string' || !name.trim() || name.trim().length > 100 || /[\u0000-\u001f\u007f]/.test(name))) {
      return fail(res, 400, 'Enter a first and last name, each between 1 and 100 characters.');
    }
    if (!ROLES.includes(req.session.user.role)) return fail(res, 403, 'Profile editing is available to faculty and administrators.');
    const db = req.app.locals.db;
    const [rows] = await db.query('SELECT user_id, email, role, first_name, last_name, avatar_path, must_change_password, preferred_language FROM users WHERE user_id = ?', [req.session.user.id]);
    if (!rows[0]) return fail(res, 404, 'Account not found');
    await db.query('UPDATE users SET first_name = ?, last_name = ? WHERE user_id = ?', [firstName.trim(), lastName.trim(), req.session.user.id]);
    const before = `${rows[0].first_name} ${rows[0].last_name}`, after = `${firstName.trim()} ${lastName.trim()}`;
    if (before !== after) await accountActivity.record(db, { userId: req.session.user.id, action: 'name_change', notes: `${before} → ${after}` }); // saving the same name records nothing
    const user = toSessionUser({ ...rows[0], first_name: firstName.trim(), last_name: lastName.trim() });
    req.session.user = user;
    res.json({ user });
  } catch (err) {
    console.error('PROFILE UPDATE ERROR:', err);
    fail(res, 500, 'Could not save your name. Please try again.');
  }
});

// Preferences belong to the authenticated account; never accept a user id or admin settings here.
router.patch('/me/preferences', requireAuth, async (req, res) => {
  try {
    if (!ROLES.includes(req.session.user.role)) return fail(res, 403, 'Language preferences are available to faculty and administrators.');
    const body = req.body;
    if (!body || Object.keys(body).some(key => key !== 'preferredLanguage') || !['en', 'tl'].includes(body.preferredLanguage)) {
      return fail(res, 400, 'Choose English or Tagalog.');
    }
    const [result] = await req.app.locals.db.query('UPDATE users SET preferred_language = ? WHERE user_id = ?', [body.preferredLanguage, req.session.user.id]);
    if (!result.affectedRows) return fail(res, 404, 'Account not found');
    if (req.session.user.preferredLanguage !== body.preferredLanguage) await accountActivity.record(req.app.locals.db, { userId: req.session.user.id, action: 'language_change', notes: body.preferredLanguage });
    req.session.user.preferredLanguage = body.preferredLanguage;
    res.json({ preferredLanguage: body.preferredLanguage });
  } catch { fail(res, 500, 'Could not save your language preference. Please try again.'); }
});

// Registered users = the sign-in allowlist.
router.get('/', requireAdmin, async (req, res) => {
  try {
    const [rows] = await req.app.locals.db.query(
      'SELECT user_id, email, role, first_name, last_name, avatar_path, created_at FROM users ORDER BY created_at DESC'
    );
    const recoveryByUser = new Map();
    if (rows.some((r) => r.role === 'student')) {
      try {
        const [spRows] = await req.app.locals.db.query(
          'SELECT user_id, recovery_email FROM student_profiles WHERE recovery_email IS NOT NULL'
        );
        for (const sp of spRows) recoveryByUser.set(Number(sp.user_id), sp.recovery_email);
      } catch (colErr) {
        if (colErr && !['ER_BAD_FIELD_ERROR', 'ER_NO_SUCH_TABLE'].includes(colErr.code) && colErr.errno !== 1054 && colErr.errno !== 1146 && !/unexpected query/i.test(colErr.message || '')) throw colErr;
      }
    }
    const off = await accountStatus.disabledIds(req.app.locals.db);
    res.json(rows.map((r) => ({ ...toUser(r), recoveryEmail: recoveryByUser.get(Number(r.user_id)) || null, disabled: off.has(Number(r.user_id)) })));
  } catch (err) {
    console.error('USERS ERROR:', err);
    fail(res, 500, SERVER_ERROR);
  }
});

// Admin registers a user. The system makes the password and emails it with the username (the email address); the user must choose
// their own at the first sign-in (must_change_password). The password is never in a response or a log. If the email cannot be sent the
// user is still registered: the response says emailSent: false and "Resend credentials" tries again. Users normally sign in with Google too.
router.post('/', requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const firstName = String(body.first_name ?? body.firstName ?? '').trim();
    const lastName = String(body.last_name ?? body.lastName ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const role = body.role ?? 'faculty';

    if (!firstName || !lastName || !email) return fail(res, 400, 'first_name, last_name and email are required');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, 400, 'Invalid email address');
    if (!isSchoolEmail(email)) return fail(res, 400, 'Use an institutional email address ending in @' + domain() + '.');
    if (role === 'admin') return fail(res, 400, 'Administrator accounts cannot be created directly. Use Transfer Admin to hand over ownership.');
    if (!ROLES.includes(role)) return fail(res, 400, 'Invalid role');

    const db = req.app.locals.db;
    const [existing] = await db.query('SELECT user_id FROM users WHERE LOWER(email) = ?', [email]);
    if (existing.length) return fail(res, 409, 'A user with this email is already registered');
    try {
      const [studentExisting] = await db.query('SELECT user_id FROM student_profiles WHERE LOWER(recovery_email) = ?', [email]);
      if (studentExisting.length) return fail(res, 409, 'A user with this email is already registered');
    } catch (colErr) {
      if (colErr && !['ER_BAD_FIELD_ERROR', 'ER_NO_SUCH_TABLE'].includes(colErr.code) && colErr.errno !== 1054 && colErr.errno !== 1146 && !/unexpected query/i.test(colErr.message || '')) throw colErr;
    }

    const password = generatePassword();
    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO users (email, password_hash, must_change_password, role, first_name, last_name) VALUES (?, ?, 1, ?, ?, ?)',
      [email, hash, role, firstName, lastName]
    );
    const [, mail] = await Promise.all([
      passwordExpiry.setExpiry(db, result.insertId),
      mailer.sendCredentials({ to: email, name: firstName, password, reason: 'welcome' }),
      // In the administrator's Recent Activity (lib/accountActivity.js): whom they registered, and as what. Never the password.
      accountActivity.record(db, { userId: req.session.user.id, action: 'user_create', subject: `${firstName} ${lastName}`, notes: role }),
      reviewStages.notifyNewReviewer(db, result.insertId, role),
    ]);
    res.status(201).json({ id: result.insertId, email, role, firstName, lastName, emailSent: mail.sent, ...(mail.sent ? {} : { emailReason: mail.reason }) });
  } catch (err) {
    console.error('USERS ERROR:', err);
    fail(res, 500, SERVER_ERROR);
  }
});

// Send a user new credentials: a new generated password replaces their current one and must be changed at the next sign-in. The
// current password is only replaced once the email has gone out; if it cannot be sent, nothing changes. For a lost or never-delivered email. Not for yourself, and not for a student (they sign in with their student ID).
router.post('/:id/resend-credentials', requireAdmin, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return fail(res, 404, 'User not found');
    if (id === req.session.user.id) return fail(res, 400, 'You cannot reset your own password here.');
    const slot = resendLimiter.take('resend:' + req.session.user.id);
    if (!slot.ok) {
      res.set('Retry-After', String(slot.retryAfterSec));
      return fail(res, 429, 'You are sending too often. Try again in ' + slot.retryAfterSec + ' seconds.');
    }
    const [rows] = await db.query('SELECT user_id, email, role, first_name FROM users WHERE user_id = ?', [id]);
    const user = rows[0];
    if (!user) return fail(res, 404, 'User not found');
    if (await accountStatus.isDisabled(db, id)) return res.status(409).json({ message: accountStatus.RESEND_DISABLED, error: accountStatus.RESEND_DISABLED, code: accountStatus.CODE });
    let targetEmail = user.email;
    if (user.role === 'student') {
      targetEmail = null;
      try {
        const [[sp]] = await db.query('SELECT recovery_email FROM student_profiles WHERE user_id = ?', [id]);
        if (sp && sp.recovery_email) targetEmail = sp.recovery_email;
      } catch (colErr) {
        if (colErr && !['ER_BAD_FIELD_ERROR', 'ER_NO_SUCH_TABLE'].includes(colErr.code) && colErr.errno !== 1054 && colErr.errno !== 1146 && !/unexpected query/i.test(colErr.message || '')) throw colErr;
      }
    }
    if (!targetEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(targetEmail)) {
      return fail(res, 400, 'This account signs in with a student ID and has no email address on file.');
    }

    // Send first, change the password only if the email went out: a failed send must never leave someone with a password nobody has seen.
    const password = generatePassword();
    const mail = await mailer.sendCredentials({ to: targetEmail, name: user.first_name, password, reason: 'welcome' });
    if (mail.sent) {
      await db.query('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE user_id = ?', [await bcrypt.hash(password, 10), id]);
      await passwordExpiry.setExpiry(db, id);
      await db.query('DELETE FROM password_temp WHERE user_id = ?', [id]).catch(() => {});
      await db.query('DELETE FROM remember_tokens WHERE user_id = ?', [id]);
      await endSessionsOf(id); // the account's open sessions end too: the new password is the only way back in
      await accountActivity.record(db, { userId: req.session.user.id, action: 'user_credentials', subject: await accountActivity.personOf(db, id) }); // only when the password was replaced
    }
    res.json({ id, email: targetEmail, emailSent: mail.sent, ...(mail.sent ? {} : { emailReason: mail.reason }) });
  } catch (err) {
    console.error('USERS ERROR:', err);
    fail(res, 500, SERVER_ERROR);
  }
});

// ---- Program and course assignments ----
// A faculty member can create and edit syllabi only for courses an admin assigned to them (lib/assignments.js).
// /me/assignments is registered before /:id/assignments: the two have the same shape.
router.get('/me/assignments', requireAuth, async (req, res) => {
  try {
    const me = req.session.user;
    if (isReviewer(me) && me.role !== 'admin') return res.json({ unrestricted: true, programIds: [], courseIds: [], programs: [], courses: [] });
    const db = req.app.locals.db;
    res.json({ unrestricted: false, ...(await assignments.describeAssignments(db, await assignments.loadAssignments(db, me.id))) });
  } catch (err) {
    console.error('ASSIGNMENTS ERROR:', err);
    fail(res, 500, SERVER_ERROR);
  }
});

// Faculty and administrators are assignable (an administrator writes syllabi too, and is then held to the subject's deadlines: lib/deadlines.js).
// The other reviewers (Asst. VPAA, LIC Director, VPAA) do not write syllabi and are not. 404 for an unknown id, 400 for a reviewer or a student.
async function findFaculty(db, rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) throw Object.assign(new Error('User not found'), { status: 404 });
  const [rows] = await db.query('SELECT user_id, role, first_name, last_name FROM users WHERE user_id = ?', [id]);
  if (!rows[0]) throw Object.assign(new Error('User not found'), { status: 404 });
  if (!['faculty', 'admin'].includes(rows[0].role)) throw Object.assign(new Error('Only faculty and administrators can be assigned programs and courses'), { status: 400 });
  return rows[0];
}

const sendAssignmentsError = (res, err) => {
  if (err.status) return res.status(err.status).json({ message: err.message, error: err.message, ...(err.body || {}) });
  if (err && err.code === 'ER_DUP_ENTRY') return fail(res, 409, 'A subject was just assigned to someone else. Reload and try again; a subject has one faculty member.');
  console.error('ASSIGNMENTS ERROR:', err);
  return fail(res, 500, SERVER_ERROR);
};

// Who holds each subject (one faculty member per subject), so the assignment screen can show it before the admin ticks.
router.get('/subject-holders', requireAdmin, async (req, res) => {
  try { res.json({ holders: await assignments.subjectHolders(req.app.locals.db) }); } catch (err) { sendAssignmentsError(res, err); }
});

router.get('/:id/assignments', requireAdmin, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const user = await findFaculty(db, req.params.id);
    res.json(await assignments.describeAssignments(db, await assignments.loadAssignments(db, user.user_id)));
  } catch (err) { sendAssignmentsError(res, err); }
});

// Body: { programs: [ids], courses: [ids] }. Replaces everything; a course whose program is not in the list is dropped.
router.put('/:id/assignments', requireAdmin, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const user = await findFaculty(db, req.params.id);
    const catalog = await assignments.loadCatalogIds(db);
    const next = assignments.normalizeAssignments(req.body, catalog);
    const before = await assignments.loadAssignments(db, user.user_id);
    await inTransaction(db, async (conn) => {
      await assignments.assertSubjectsFree(conn, user.user_id, next.courseIds);   // a subject has one faculty member
      await assignments.saveAssignments(conn, user.user_id, next);
    });

    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    const changed = !same(before.programIds, next.programIds) || !same(before.courseIds, next.courseIds);
    if (changed) {
      await accountActivity.record(db, { userId: req.session.user.id, action: 'user_assignments', subject: `${user.first_name} ${user.last_name}`, notes: String(next.courseIds.length) }); // the number of subjects now assigned
      // After the commit: a failed notification never affects the result.
      await createNotification(db, {
        userId: user.user_id,
        type: 'assignment',
        title: 'Your program and course assignments were updated',
        body: next.courseIds.length
          ? `You can now create syllabi for ${next.courseIds.length} subject${next.courseIds.length === 1 ? '' : 's'}.`
          : (next.programIds.length ? assignments.NO_SUBJECT_YET : 'No program or subject is assigned to you right now. Ask an administrator.'),
      });
    }
    // Saving a program that has no subjects in the catalog yet is fine; the admin is told so the UI can explain it.
    const described = await assignments.describeAssignments(db, next);
    const emptyPrograms = described.programs
      .filter((p) => !catalog.courses.some((c) => c.programId === p.id))
      .map((p) => ({ id: p.id, code: p.code }));
    res.json({ ...described, dropped: next.dropped, changed, emptyPrograms });
  } catch (err) { sendAssignmentsError(res, err); }
});

// ---- Profile picture (own account only: there is no user id in the URL) ----
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: AVATAR_MAX_BYTES, files: 1 } }).single('avatar');

// Identify the image from its first bytes; the client's mimetype and filename are never trusted.
function detectImageExt(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const removeFile = async (file) => { if (file) await fs.promises.unlink(file).catch(() => {}); };

async function saveAvatar(db, userId, buffer, ext) {
  const [rows] = await db.query('SELECT avatar_path FROM users WHERE user_id = ?', [userId]);
  if (!rows[0]) throw Object.assign(new Error('Account not found'), { status: 404 });
  const oldPath = rows[0].avatar_path;
  const name = `u${userId}-${randomUUID()}-${Date.now()}.${ext}`;
  const newFile = path.join(AVATAR_DIR, name);
  try {
    await fs.promises.mkdir(AVATAR_DIR, { recursive: true });
    await fs.promises.writeFile(newFile, buffer);
    const avatarPath = avatarRelPath(name);
    await db.query('UPDATE users SET avatar_path = ? WHERE user_id = ?', [avatarPath, userId]);
    await removeFile(avatarFile(oldPath));
    return avatarUrlFor(userId, avatarPath);
  } catch (err) {
    await removeFile(newFile);
    throw err;
  }
}

router.post('/me/avatar/google', requireAuth, async (req, res) => {
  try {
    const me = req.session.user;
    if (!ROLES.includes(me.role)) return fail(res, 403, 'Photo sync is available to faculty and administrators.');
    const db = req.app.locals.db;
    const [rows] = await db.query('SELECT user_id, email, role, first_name, last_name, avatar_path, must_change_password, preferred_language FROM users WHERE user_id = ?', [me.id]);
    if (!rows[0]) return fail(res, 404, 'Account not found');
    const buffer = req.body?.accessToken !== undefined
      ? await googleProfile.getGooglePhotoWithAccessToken(req.body.accessToken, rows[0].email)
      : await googleProfile.getGooglePhoto(req.body?.token, rows[0].email);
    const avatarUrl = await saveAvatar(db, me.id, buffer, 'webp');
    req.session.user.avatarUrl = avatarUrl;
    await accountActivity.record(db, { userId: me.id, action: 'photo_change', notes: 'google' });
    res.json({ avatarUrl });
  } catch (err) {
    fail(res, err.status || 500, err.status ? err.message : 'Could not sync your Google photo. Please try again.');
  }
});

router.post('/me/avatar', requireAuth, (req, res) => {
  avatarUpload(req, res, async (uploadErr) => {
    if (uploadErr) {
      if (uploadErr.code === 'LIMIT_FILE_SIZE') return fail(res, 413, 'Image is too large. The maximum size is 2 MB.');
      if (uploadErr.code === 'LIMIT_UNEXPECTED_FILE') return fail(res, 400, 'Upload the image in the "avatar" field, one file only.');
      console.error('AVATAR UPLOAD ERROR:', uploadErr);
      return fail(res, 400, 'The upload could not be processed.');
    }
    try {
      if (!req.file) return fail(res, 400, 'No image uploaded. Choose a JPEG, PNG or WebP file.');
      const ext = detectImageExt(req.file.buffer);
      if (!ext) return fail(res, 400, 'Unsupported file. Use a JPEG, PNG or WebP image.');

      const userId = req.session.user.id;
      const db = req.app.locals.db;
      const avatarUrl = await saveAvatar(db, userId, req.file.buffer, ext);
      req.session.user.avatarUrl = avatarUrl;
      await accountActivity.record(db, { userId, action: 'photo_change', notes: 'upload' });
      res.json({ avatarUrl });
    } catch (err) {
      console.error('AVATAR ERROR:', err);
      fail(res, 500, 'Could not save your photo. Please try again.');
    }
  });
});

router.delete('/me/avatar', requireAuth, async (req, res) => {
  try {
    const userId = req.session.user.id;
    const db = req.app.locals.db;
    const [rows] = await db.query('SELECT avatar_path FROM users WHERE user_id = ?', [userId]);
    await db.query('UPDATE users SET avatar_path = NULL WHERE user_id = ?', [userId]);
    await removeFile(avatarFile(rows[0]?.avatar_path));
    req.session.user.avatarUrl = null;
    if (rows[0]?.avatar_path) await accountActivity.record(db, { userId, action: 'photo_change', notes: 'remove' }); // there was a photo to remove
    res.json({ avatarUrl: null });
  } catch (err) {
    console.error('AVATAR ERROR:', err);
    fail(res, 500, 'Could not remove your photo. Please try again.');
  }
});

// Personal e-signature for staff accounts (faculty, dean/admin, Asst. VPAA, LIC Director, VPAA).
// Automatically placed above the user's name on submitted, reviewed, and approved syllabi.
const signatureUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: signature.MAX_SIGNATURE_BYTES },
}).single('file');

router.get('/me/signature', requireAuth, async (req, res) => {
  try {
    if (!ROLES.includes(req.session.user.role)) return fail(res, 403, 'E-signatures are available to staff accounts only.');
    const signatureUrl = await signature.signatureUrlFor(req.session.user.id);
    res.json({ signatureUrl });
  } catch {
    fail(res, 500, 'Could not load your signature.');
  }
});

router.post('/me/signature', requireAuth, (req, res) => {
  if (!ROLES.includes(req.session.user.role)) return fail(res, 403, 'E-signatures are available to staff accounts only.');
  signatureUpload(req, res, async (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return fail(res, status, err.code === 'LIMIT_FILE_SIZE' ? 'Signature image must be 2 MB or smaller.' : 'Draw or upload a valid PNG or JPEG signature image.');
    }
    try {
      const userId = req.session.user.id;
      const result = await signature.saveSignature(userId, req.file?.buffer);
      if (!result.ok) return fail(res, result.status || 400, result.error);
      await accountActivity.record(req.app.locals.db, { userId, action: 'signature_change', notes: 'upload' });
      res.json({ signatureUrl: result.signatureUrl });
    } catch (e) {
      console.error('SIGNATURE ERROR:', e);
      fail(res, 500, 'Could not save your signature. Please try again.');
    }
  });
});

router.delete('/me/signature', requireAuth, async (req, res) => {
  try {
    if (!ROLES.includes(req.session.user.role)) return fail(res, 403, 'E-signatures are available to staff accounts only.');
    const userId = req.session.user.id;
    const { existed, signatureUrl } = await signature.removeSignature(userId);
    if (existed) await accountActivity.record(req.app.locals.db, { userId, action: 'signature_change', notes: 'remove' });
    res.json({ signatureUrl });
  } catch (e) {
    console.error('SIGNATURE ERROR:', e);
    fail(res, 500, 'Could not remove your signature. Please try again.');
  }
});

router.get('/:id/signature', requireAuth, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) return res.sendStatus(404);
    const viewer = req.session.user;
    const db = req.app.locals.db;

    if (!isReviewer(viewer) && viewer.id !== targetId) {
      const [uRows] = await db.query('SELECT role FROM users WHERE user_id = ?', [targetId]);
      const targetRole = uRows && uRows[0] ? uRows[0].role : null;
      let allowed = ['admin', 'asst_vpaa', 'lic_director', 'vpaa'].includes(targetRole);
      if (!allowed) {
        const [approvedRows] = await db.query("SELECT 1 FROM syllabi WHERE user_id = ? AND status = 'approved' LIMIT 1", [targetId]);
        allowed = !!(approvedRows && approvedRows.length > 0);
      }
      if (!allowed) return res.sendStatus(404);
    }

    const bytes = await signature.readSignature(targetId);
    if (!bytes) return res.sendStatus(404);
    res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' });
    res.send(bytes);
  } catch (e) {
    console.error('SIGNATURE ERROR:', e);
    fail(res, 500, 'Could not load that signature.');
  }
});

// Anyone may see an avatar if they are an admin, the owner, or share a message thread with that user.
// Everything else gets a 404 (not 403) so the route doesn't reveal which users have photos.
router.get('/:id/avatar', requireAuth, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) return res.sendStatus(404);
    const viewer = req.session.user;
    const db = req.app.locals.db;

    if (!isReviewer(viewer) && viewer.id !== targetId) {
      const [shared] = await db.query(
        'SELECT 1 FROM messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?) LIMIT 1',
        [viewer.id, targetId, targetId, viewer.id]
      );
      let allowed = shared.length > 0;
      if (!allowed) {
        // Someone they have not written to yet: still the administrator who would receive their messages (the first administrator account)
        // when they have a submitted syllabus, because the chat shows that administrator's profile from the first message. No one else.
        const [[firstAdmin]] = await db.query("SELECT user_id FROM users WHERE role = 'admin' ORDER BY user_id ASC LIMIT 1");
        if (firstAdmin && firstAdmin.user_id === targetId) {
          const [owns] = await db.query("SELECT 1 FROM syllabi WHERE user_id = ? AND status <> 'draft' LIMIT 1", [viewer.id]);
          allowed = owns.length > 0;
        }
      }
      if (!allowed) return res.sendStatus(404);
    }

    const [rows] = await db.query('SELECT avatar_path FROM users WHERE user_id = ?', [targetId]);
    const file = avatarFile(rows[0]?.avatar_path);
    if (!file) return res.sendStatus(404);
    res.sendFile(file, {
      dotfiles: 'deny',
      cacheControl: false, // set explicitly below; Express still adds an ETag and answers If-None-Match with 304
      headers: { 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' },
    }, (err) => {
      if (err && !res.headersSent) res.sendStatus(404); // file missing on disk
    });
  } catch (err) {
    console.error('AVATAR ERROR:', err);
    fail(res, 500, 'Could not load that photo.');
  }
});

// Moderation: an admin can remove any user's photo.
router.delete('/:id/avatar', requireAdmin, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) return fail(res, 404, 'User not found');
    const db = req.app.locals.db;
    const [rows] = await db.query('SELECT avatar_path FROM users WHERE user_id = ?', [targetId]);
    if (rows.length === 0) return fail(res, 404, 'User not found');
    await db.query('UPDATE users SET avatar_path = NULL WHERE user_id = ?', [targetId]);
    await removeFile(avatarFile(rows[0].avatar_path));
    // In the administrator's Recent Activity (account_activity, lib/accountActivity.js), naming whose photo it was; the server log keeps its line too.
    console.warn(`AVATAR MODERATION: admin ${req.session.user.id} removed the photo of user ${targetId}`);
    if (rows[0].avatar_path) await accountActivity.record(db, { userId: req.session.user.id, action: 'photo_change', subject: await accountActivity.personOf(db, targetId), notes: 'remove_other' });
    res.json({ avatarUrl: null });
  } catch (err) {
    console.error('AVATAR ERROR:', err);
    fail(res, 500, 'Could not remove that photo. Please try again.');
  }
});

// Disabling ends access and keeps every record the account is part of (lib/accountStatus.js). Re-enabling restores sign-in.
async function setAccountDisabled(req, res, disabled) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return fail(res, 404, 'User not found');
    const { changed, ...result } = await accountStatus.setDisabled(req.app.locals.db, req.session.user.id, id, disabled);
    // On the administrator's Recent Activity, naming the account; asking again for what is already so records nothing
    if (changed) await accountActivity.record(req.app.locals.db, { userId: req.session.user.id, action: disabled ? 'user_disable' : 'user_enable', subject: await accountActivity.personOf(req.app.locals.db, id) });
    res.json(result);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message, error: err.message, ...(err.body || {}) });
    console.error('USERS ERROR:', err);
    fail(res, 500, 'Could not change this account. Please try again.');
  }
}
router.post('/:id/disable', requireAdmin, (req, res) => setAccountDisabled(req, res, true));
router.post('/:id/enable', requireAdmin, (req, res) => setAccountDisabled(req, res, false));

// Transfer Academics Administrator ownership to another active staff account; the outgoing administrator becomes faculty.
router.post('/:id/transfer-admin', requireAdmin, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const result = await adminTransfer.transferAdminOwnership(db, req.session.user.id, req.params.id);
    req.session.user = { ...req.session.user, role: 'faculty' };
    await Promise.all([
      accountActivity.record(db, {
        userId: result.from.id,
        action: 'admin_transfer',
        subject: result.to.name,
        notes: result.to.previousRole,
        request: req,
      }),
      createNotification(db, {
        userId: result.to.id,
        type: 'role_change',
        title: 'Administrator ownership transferred to you',
        body: `${result.from.name} transferred Academics Administrator ownership to your account. You now have full administrative access.`,
      }),
      !isReviewer({ role: result.to.previousRole }) ? reviewStages.notifyNewReviewer(db, result.to.id, 'admin') : Promise.resolve(),
    ]);
    res.json({ user: req.session.user, transferredTo: result.to });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message, error: err.message, ...(err.body || {}) });
    console.error('ADMIN TRANSFER ERROR:', err);
    fail(res, 500, 'Could not transfer administrator ownership. Please try again.');
  }
});

// Offboarding: deleting the row removes access (the user can no longer sign in).
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return fail(res, 404, 'User not found');
    if (id === req.session.user.id) return fail(res, 400, 'You cannot remove your own account');
    const db = req.app.locals.db;
    const whose = await accountActivity.personOf(db, id); // read before the row is gone
    let oldAvatar = null;
    try {
      const [av] = await db.query('SELECT avatar_path FROM users WHERE user_id = ?', [id]);
      oldAvatar = av[0]?.avatar_path || null;
    } catch { /* avatar column/query optional in minimal test mocks */ }
    const result = await inTransaction(db, async (conn) => {
      const approved = await approvedTiedToAccount(conn, id);
      if (approved.length) throw accountRefused(approved);
      await accountActivity.keepAuditName(conn, id, whose); // its review history and activity stay, under this name (ON DELETE SET NULL)
      const [deleted] = await conn.query('DELETE FROM users WHERE user_id = ?', [id]);
      return deleted;
    });
    if (result.affectedRows === 0) return fail(res, 404, 'User not found');
    await removeFile(avatarFile(oldAvatar));
    await endSessionsOf(id);
    // On the administrator's record. The removed account's own activity and review history stay too, with no account (db/migrate-audit-retention.js).
    await accountActivity.record(db, { userId: req.session.user.id, action: 'user_delete', subject: whose });
    res.json({ message: 'User deleted' });
  } catch (err) {
    if (err.body && err.body.code === APPROVED_CODE) return res.status(err.status).json({ message: err.message, error: err.message, ...err.body });
    console.error('USERS ERROR:', err);
    fail(res, 500, SERVER_ERROR);
  }
});

module.exports = router;
module.exports.resendLimiter = resendLimiter;
