'use strict';
// Transfers Academics Administrator ownership from the signed-in administrator to another active staff account.
// Runs atomically in one transaction with deterministic row locking (ORDER BY user_id FOR UPDATE) so concurrent
// transfers cannot deadlock or leave the system without an active administrator.
const { inTransaction, httpError } = require('./http');
const { STAFF_ROLES } = require('./roles');

const ELIGIBLE_RECIPIENT_ROLES = STAFF_ROLES.filter((role) => role !== 'admin');
const SELF = 'You are already an administrator.';
const ALREADY_ADMIN = 'This account is already an administrator.';
const TARGET_DISABLED = 'Enable this account before transferring administrator ownership.';
const INELIGIBLE_ROLE = 'Administrator ownership can only be transferred to an active staff member.';
const ACTOR_NOT_ADMIN = 'Only an active administrator can transfer ownership.';

const missingDisabledColumn = (error) => !!error && (error.code === 'ER_BAD_FIELD_ERROR' || error.errno === 1054);
const fullNameOf = (row) => `${String(row.first_name || '').trim()} ${String(row.last_name || '').trim()}`.trim() || row.email || ('user #' + row.user_id);

async function lockPair(conn, actorId, targetId) {
  try {
    const [rows] = await conn.query(
      'SELECT user_id, email, role, first_name, last_name, disabled_at FROM users WHERE user_id IN (?, ?) ORDER BY user_id FOR UPDATE',
      [actorId, targetId]
    );
    return rows;
  } catch (error) {
    if (!missingDisabledColumn(error)) throw error;
    const [rows] = await conn.query(
      'SELECT user_id, email, role, first_name, last_name FROM users WHERE user_id IN (?, ?) ORDER BY user_id FOR UPDATE',
      [actorId, targetId]
    );
    return rows.map((row) => ({ ...row, disabled_at: null }));
  }
}

async function transferAdminOwnership(db, actorId, targetId) {
  const fromId = Number(actorId);
  const toId = Number(targetId);
  if (!Number.isInteger(toId) || toId <= 0) throw httpError(404, 'User not found');
  if (toId === fromId) throw httpError(400, SELF, { code: 'cannot_transfer_self' });

  return inTransaction(db, async (conn) => {
    const rows = await lockPair(conn, fromId, toId);
    const actor = rows.find((row) => Number(row.user_id) === fromId);
    const target = rows.find((row) => Number(row.user_id) === toId);

    if (!actor || actor.role !== 'admin' || actor.disabled_at) {
      throw httpError(403, ACTOR_NOT_ADMIN, { code: 'actor_not_admin' });
    }
    if (!target) throw httpError(404, 'User not found');
    if (target.disabled_at) throw httpError(409, TARGET_DISABLED, { code: 'target_disabled' });
    if (target.role === 'admin') throw httpError(409, ALREADY_ADMIN, { code: 'already_admin' });
    if (!ELIGIBLE_RECIPIENT_ROLES.includes(target.role)) {
      throw httpError(400, INELIGIBLE_ROLE, { code: 'ineligible_role' });
    }

    await conn.query("UPDATE users SET role = 'admin' WHERE user_id = ?", [toId]);
    await conn.query("UPDATE users SET role = 'faculty' WHERE user_id = ?", [fromId]);

    return {
      from: { id: fromId, email: actor.email, name: fullNameOf(actor), previousRole: actor.role, role: 'faculty' },
      to: { id: toId, email: target.email, name: fullNameOf(target), previousRole: target.role, role: 'admin' },
    };
  });
}

module.exports = {
  ELIGIBLE_RECIPIENT_ROLES,
  SELF,
  ALREADY_ADMIN,
  TARGET_DISABLED,
  INELIGIBLE_ROLE,
  ACTOR_NOT_ADMIN,
  transferAdminOwnership,
};
