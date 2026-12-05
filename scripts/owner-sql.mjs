import { hashPassword } from "./password-hash.mjs";

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

/**
 * SQL that creates the owner, or, if the email already exists, resets that account to an active owner with this
 * password (used to re-hash after lowering the PBKDF2 count, see docs/DEPLOY.md). An existing manager or uploader
 * with that email becomes the owner. The second statement signs that account out everywhere, like a password reset
 * in admin -> Team, so no session keeps the old password's access. Email is trimmed and lowercased like the login does.
 * Two statements: run the file with `wrangler d1 execute --file`.
 */
export async function ownerSql({ email, name, password }) {
  const hash = await hashPassword(password);
  const e = q(email.trim().toLowerCase());
  return (
    `INSERT INTO users (email, name, pass_hash, role, store_id, active) VALUES (${e}, ${q(name)}, ${q(hash)}, 'owner', NULL, 1)\n` +
    `  ON CONFLICT(email) DO UPDATE SET name = excluded.name, pass_hash = excluded.pass_hash, role = 'owner', store_id = NULL, active = 1;\n` +
    `DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ${e});`
  );
}
