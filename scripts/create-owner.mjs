// Usage: node scripts/create-owner.mjs --email x --name y --password z > owner.sql
//        npx wrangler d1 execute <db> --remote --file owner.sql
// Use --file, not --command "<sql>": the hash contains "$", which the shell would expand inside double quotes.
import { ownerSql } from "./owner-sql.mjs";

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
const { email, name, password } = args;
if (!email || !name || !password || password.length < 10) {
  console.error("Usage: node scripts/create-owner.mjs --email x --name y --password z > owner.sql   (password min 10 chars)");
  process.exit(1);
}
console.log(await ownerSql({ email, name, password }));
