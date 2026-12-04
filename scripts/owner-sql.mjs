import { hashPassword } from "./password-hash.mjs";

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

/** INSERT statement for the first owner. Email is trimmed and lowercased like the login does. */
export async function ownerSql({ email, name, password }) {
  const hash = await hashPassword(password);
  return `INSERT INTO users (email, name, pass_hash, role, store_id, active) VALUES (${q(email.trim().toLowerCase())}, ${q(name)}, ${q(hash)}, 'owner', NULL, 1);`;
}
