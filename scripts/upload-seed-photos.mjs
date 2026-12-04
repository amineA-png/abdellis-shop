// Uploads public/img/<file> to R2 as seed/<file> for every "seed/<file>" key referenced in migrations/0002_seed.sql.
// Usage: node scripts/upload-seed-photos.mjs --local     (wrangler dev's local R2)
//        node scripts/upload-seed-photos.mjs --remote    (the real abdellis-photos bucket)
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv.includes("--remote") ? "--remote" : process.argv.includes("--local") ? "--local" : null;
if (!mode || (process.argv.includes("--remote") && process.argv.includes("--local"))) {
  console.error("Usage: node scripts/upload-seed-photos.mjs --local | --remote");
  process.exit(1);
}
const sql = readFileSync(join(root, "migrations/0002_seed.sql"), "utf8");
const files = [...new Set([...sql.matchAll(/seed\/([A-Za-z0-9._-]+)/g)].map((m) => m[1]))];
if (!files.length) { console.error("No seed/<file> keys found in migrations/0002_seed.sql"); process.exit(1); }

let failed = 0;
for (const f of files) {
  const file = join(root, "public/img", f);
  if (!existsSync(file)) { console.error(`MISSING public/img/${f}`); failed++; continue; }
  const r = spawnSync("npx", ["wrangler", "r2", "object", "put", `abdellis-photos/seed/${f}`, "--file", file, "--content-type", "image/jpeg", mode], { cwd: root, stdio: "inherit" });
  if (r.status !== 0) { console.error(`FAILED seed/${f}`); failed++; } else console.log(`uploaded seed/${f}`);
}
console.log(failed ? `${failed} failed` : `done: ${files.length} photos (${mode})`);
process.exit(failed ? 1 : 0);
