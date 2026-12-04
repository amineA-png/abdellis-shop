import { hashPassword } from "./password-hash.mjs";

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

/**
 * SQL that creates the owner, or, if the email already exists, resets that account to an active owner with this
 * password (used to re-hash after lowering the PBKDF2 count, see docs/DEPLOY.md). Email is trimmed and lowercased like
 * the login does.
 */
export async function ownerSql({ email, name, password }) {
  const hash = await hashPassword(password);
  return (
    `INSERT INTO users (email, name, pass_hash, role, store_id, active) VALUES (${q(email.trim().toLowerCase())}, ${q(name)}, ${q(hash)}, 'owner', NULL, 1)\n` +
    `  ON CONFLICT(email) DO UPDATE SET name = excluded.name, pass_hash = excluded.pass_hash, role = 'owner', store_id = NULL, active = 1;`
  );
}
