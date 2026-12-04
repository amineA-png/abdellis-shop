import { SELF, env } from "cloudflare:test";
import { hashPassword } from "../src/lib/auth";

const PW = "correct-horse-1";
let hashed: string | undefined;
let n = 0;

/** Creates a staff user and returns a ready-to-use `ab_session=...` cookie (logs in through the real endpoint). */
export async function loginAs(role: "owner" | "manager" | "uploader", storeId: string | null = null): Promise<string> {
  hashed ??= await hashPassword(PW);
  const email = `${role}${++n}-${Date.now()}@test.dz`;
  await env.DB.prepare("INSERT INTO users (email,name,pass_hash,role,store_id,active) VALUES (?,?,?,?,?,1)")
    .bind(email, `${role} ${n}`, hashed, role, role === "owner" || role === "uploader" ? null : storeId).run();
  const res = await SELF.fetch("https://shop.test/admin/api/login", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: PW }),
  });
  if (res.status !== 200) throw new Error("login failed " + res.status);
  return `ab_session=${/ab_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")![1]}`;
}
