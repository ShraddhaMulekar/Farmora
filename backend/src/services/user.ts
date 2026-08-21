import { selectOne, stmt, text, textOrNull, type Row } from '../lib/d1';
import { deleteAuthUser } from '../lib/firebase';
import { UserNotFoundError } from './errors';
import type { Env } from '../types';

/** Port of user_service.py. One row per Firebase uid. */

const COLUMNS =
  'uid, email, display_name, phone_number, referral_code, photo_base64, created_at';

export interface User {
  uid: string;
  email: string | null;
  display_name: string | null;
  phone_number: string | null;
  referral_code: string | null;
  photo_base64: string | null;
  /** ISO 8601. */
  created_at: string;
}

/** The columns a client is allowed to change, and their SQL names. */
const UPDATABLE = {
  display_name: 'display_name',
  phone_number: 'phone_number',
  email: 'email',
  photo_base64: 'photo_base64',
} as const;

function generateReferralCode(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
}

function toUser(row: Row): User {
  return {
    uid: text(row.uid),
    email: textOrNull(row.email),
    display_name: textOrNull(row.display_name),
    phone_number: textOrNull(row.phone_number),
    referral_code: textOrNull(row.referral_code),
    photo_base64: textOrNull(row.photo_base64),
    created_at: text(row.created_at),
  };
}

async function fetchUser(db: D1Database, uid: string): Promise<Row | null> {
  return selectOne(db, `SELECT ${COLUMNS} FROM users WHERE uid = ?`, uid);
}

/**
 * Applies only the columns actually supplied and returns the updated row.
 * `RETURNING` keeps this to one round-trip instead of update-then-select.
 */
async function applyUpdates(
  db: D1Database,
  uid: string,
  updates: Record<string, string>,
): Promise<Row | null> {
  const columns = Object.keys(updates);
  if (columns.length === 0) return fetchUser(db, uid);

  const assignments = columns.map((column) => `${column} = ?`).join(', ');
  return selectOne(
    db,
    `UPDATE users SET ${assignments} WHERE uid = ? RETURNING ${COLUMNS}`,
    ...columns.map((column) => updates[column]),
    uid,
  );
}

export async function createUser(
  db: D1Database,
  uid: string,
  tokenEmail: string | undefined,
  phoneNumber: string | undefined,
  payload: { display_name?: string; email?: string },
): Promise<{ user: User; created: boolean }> {
  const resolvedEmail = tokenEmail ?? payload.email ?? null;

  // `DO NOTHING` makes this idempotent in one statement: a second POST /users
  // for the same uid inserts nothing and reports 0 changed rows, which is how
  // the duplicate-key check that Mongo needed is expressed in SQL.
  const inserted = await selectOne(
    db,
    `INSERT INTO users (uid, email, display_name, phone_number, referral_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (uid) DO NOTHING
     RETURNING ${COLUMNS}`,
    uid,
    resolvedEmail,
    payload.display_name ?? null,
    phoneNumber ?? null,
    generateReferralCode(),
    new Date().toISOString(),
  );

  if (inserted) return { user: toUser(inserted), created: true };

  const row = await fetchUser(db, uid);
  if (!row) throw new UserNotFoundError();
  const existing = toUser(row);

  // A provider (phone/email) or display name can become available after the
  // profile was first created -- e.g. linking a phone number to an
  // already-signed-in Google account. Pick up newly-available values rather
  // than keeping the stale ones.
  const updates: Record<string, string> = {};
  if (resolvedEmail && resolvedEmail !== existing.email) updates.email = resolvedEmail;
  if (phoneNumber && phoneNumber !== existing.phone_number) {
    updates.phone_number = phoneNumber;
  }
  if (payload.display_name && payload.display_name !== existing.display_name) {
    updates.display_name = payload.display_name;
  }

  const updated = await applyUpdates(db, uid, updates);
  if (!updated) throw new UserNotFoundError();
  return { user: toUser(updated), created: false };
}

export async function getUserByUid(db: D1Database, uid: string): Promise<User | null> {
  const row = await fetchUser(db, uid);
  return row ? toUser(row) : null;
}

export async function updateUser(
  db: D1Database,
  uid: string,
  updates: Record<string, string | undefined>,
): Promise<User> {
  const fieldsToSet: Record<string, string> = {};
  for (const [key, value] of Object.entries(updates)) {
    // Unknown keys are ignored rather than interpolated into SQL; only the
    // fixed UPDATABLE names can ever reach the statement.
    const column = UPDATABLE[key as keyof typeof UPDATABLE];
    if (column && value !== undefined && value !== null) fieldsToSet[column] = value;
  }

  const row = await applyUpdates(db, uid, fieldsToSet);
  if (!row) throw new UserNotFoundError();
  return toUser(row);
}

export async function deleteUser(db: D1Database, env: Env, uid: string): Promise<void> {
  // Note: wallets are deliberately left in place, matching the Python version --
  // financial records outlive the profile. One batch, so the profile cannot end
  // up half-deleted.
  await db.batch([
    stmt(db, 'DELETE FROM users WHERE uid = ?', uid),
    stmt(db, 'DELETE FROM cart_items WHERE uid = ?', uid),
    stmt(db, 'DELETE FROM addresses WHERE uid = ?', uid),
    stmt(db, 'DELETE FROM tickets WHERE uid = ?', uid),
  ]);

  await deleteAuthUser(env, uid);
}
