// Usage: node scripts/create-owner.mjs --email x --name y --password z
// Prints an INSERT statement for: wrangler d1 execute DB --remote --command "<sql>"
import { hashPassword } from "./password-hash.mjs";

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
const { email, name, password } = args;
if (!email || !name || !password || password.length < 10) {
  console.error("Usage: node scripts/create-owner.mjs --email x --name y --password z   (password min 10 chars)");
  process.exit(1);
}
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const hash = await hashPassword(password);
console.log(
  `INSERT INTO users (email, name, pass_hash, role, store_id, active) VALUES (${q(email.trim().toLowerCase())}, ${q(name)}, ${q(hash)}, 'owner', NULL, 1);`,
);
