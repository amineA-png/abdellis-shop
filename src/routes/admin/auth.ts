import { Hono } from "hono";
import { endSession, requireUser, startSession, verifyPassword, hashPassword, type AuthEnv } from "../../lib/auth";

export const adminAuth = new Hono<AuthEnv>();

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;
let dummyHash: Promise<string> | undefined;

adminAuth.post("/admin/api/login", async (c) => {
  const body = await c.req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || email.length > 200 || password.length > 500) return c.json({ error: "invalid credentials" }, 401);

  const db = c.env.DB;
  // Atomically claim an attempt slot before the (slow) password check, so bursts cannot slip past the limit.
  const slot = await db.prepare(
    "INSERT INTO login_attempts (email, at) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM login_attempts WHERE email = ?1 AND at > ?3) < ?4 RETURNING id",
  ).bind(email, Date.now(), Date.now() - WINDOW_MS, MAX_FAILS).first<{ id: number }>();
  if (!slot) return c.json({ error: "too many attempts, try again later" }, 429);

  const user = await db.prepare("SELECT id, pass_hash, active FROM users WHERE email = ?").bind(email)
    .first<{ id: number; pass_hash: string; active: number }>();
  dummyHash ??= hashPassword("dummy-password-for-timing");
  // Always run one PBKDF2 verify, even for unknown emails.
  const ok = await verifyPassword(password, user ? user.pass_hash : await dummyHash);
  if (!user || !user.active || !ok) {
    return c.json({ error: "invalid credentials" }, 401);
  }
  await db.prepare("DELETE FROM login_attempts WHERE email = ?").bind(email).run();
  await startSession(c, user.id);
  return c.json({ ok: true });
});

adminAuth.post("/admin/api/logout", async (c) => {
  await endSession(c);
  return c.json({ ok: true });
});

adminAuth.get("/admin/api/me", requireUser(), (c) => c.json(c.var.user));
