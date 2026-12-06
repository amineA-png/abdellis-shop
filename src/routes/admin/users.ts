import { Hono } from "hono";
import { z } from "zod";
import { hashPassword, requireUser, type AuthEnv } from "../../lib/auth";

export const adminUsers = new Hono<AuthEnv>();
adminUsers.use("/admin/api/users/*", requireUser("owner"));
adminUsers.use("/admin/api/users", requireUser("owner"));

const role = z.enum(["owner", "manager", "uploader"]);
const createSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(10).max(500),
  role,
  storeId: z.string().nullish(),
});
const patchSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  role: role.optional(),
  storeId: z.string().nullish(),
  active: z.boolean().optional(),
  password: z.string().min(10).max(500).optional(),
});

export type Row = { id: number; email: string; name: string; role: string; store_id: string | null; active: number };
const out = (r: Row) => ({ id: r.id, email: r.email, name: r.name, role: r.role, storeId: r.store_id, active: !!r.active });
const COLS = "id, email, name, role, store_id, active";

// Managers may be attached to any existing store, retail or wholesale, active or not.
const storeExists = async (db: D1Database, id: string) => !!(await db.prepare("SELECT 1 FROM stores WHERE id = ?").bind(id).first());

/**
 * SQL condition, with ?1 bound to a user id: false only when that user is the shop's last active owner.
 * It is evaluated inside each write rather than checked beforehand, so two owners removing each other at the same moment
 * cannot both succeed (D1 runs a statement, and a batch, as one transaction).
 */
export const KEEPS_AN_OWNER = `(NOT EXISTS (SELECT 1 FROM users WHERE id = ?1 AND role = 'owner' AND active = 1)
  OR EXISTS (SELECT 1 FROM users WHERE id != ?1 AND role = 'owner' AND active = 1))`;

/**
 * Deletes a user unless they are the last active owner. order_events keep the history, without the name (user_id NULL);
 * sessions go with the user. Every statement carries the guard, so either all three run or none does.
 * The last statement's meta.changes is 1 when the user was deleted.
 */
export function deleteUserStmts(db: D1Database, id: number): D1PreparedStatement[] {
  return [
    db.prepare(`UPDATE order_events SET user_id = NULL WHERE user_id = ?1 AND ${KEEPS_AN_OWNER}`).bind(id),
    db.prepare(`DELETE FROM sessions WHERE user_id = ?1 AND ${KEEPS_AN_OWNER}`).bind(id),
    db.prepare(`DELETE FROM users WHERE id = ?1 AND ${KEEPS_AN_OWNER}`).bind(id),
  ];
}

type Next = { name: string; role: string; storeId: string | null; active: number };
/** True when the change takes an active owner's owner rights away (demotion or deactivation). */
const removesOwner = (cur: Row, next: Next) => cur.role === "owner" && !!cur.active && (next.role !== "owner" || !next.active);

/**
 * The PATCH writes. When the change removes an active owner, every statement carries KEEPS_AN_OWNER, so a refused
 * demotion also leaves the password and sessions alone; the first statement's meta.changes is 0 when it was refused.
 * (Later statements see the first one's result: once applied, the user is no longer an active owner and the guard holds.)
 */
export function updateUserStmts(db: D1Database, cur: Row, next: Next, passHash?: string): D1PreparedStatement[] {
  const guard = removesOwner(cur, next) ? ` AND ${KEEPS_AN_OWNER}` : "";
  const stmts = [
    db.prepare(`UPDATE users SET name = ?2, role = ?3, store_id = ?4, active = ?5 WHERE id = ?1${guard}`).bind(cur.id, next.name, next.role, next.storeId, next.active),
  ];
  if (passHash !== undefined) stmts.push(db.prepare(`UPDATE users SET pass_hash = ?2 WHERE id = ?1${guard}`).bind(cur.id, passHash));
  if (!next.active || passHash !== undefined) stmts.push(db.prepare(`DELETE FROM sessions WHERE user_id = ?1${guard}`).bind(cur.id));
  return stmts;
}

adminUsers.get("/admin/api/users", async (c) => {
  const rows = await c.env.DB.prepare(`SELECT ${COLS} FROM users ORDER BY id`).all<Row>();
  return c.json(rows.results.map(out));
});

adminUsers.post("/admin/api/users", async (c) => {
  const p = createSchema.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json({ error: "invalid input" }, 400);
  const d = p.data;
  const storeId = d.role === "manager" ? (d.storeId ?? null) : null;
  if (d.role === "manager" && (!storeId || !(await storeExists(c.env.DB, storeId)))) return c.json({ error: "manager needs an existing storeId" }, 400);
  // The id lets the admin UI open that account for editing (change its role or store) instead of creating it again.
  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(d.email).first<{ id: number }>();
  if (existing) return c.json({ error: "email already used", id: existing.id }, 409);
  const row = await c.env.DB.prepare(`INSERT INTO users (email, name, pass_hash, role, store_id, active) VALUES (?, ?, ?, ?, ?, 1) RETURNING ${COLS}`)
    .bind(d.email, d.name, await hashPassword(d.password), d.role, storeId).first<Row>();
  return c.json(out(row!), 201);
});

adminUsers.patch("/admin/api/users/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const p = patchSchema.safeParse(await c.req.json().catch(() => null));
  if (!p.success || !Number.isInteger(id)) return c.json({ error: "invalid input" }, 400);
  const d = p.data;
  const cur = await c.env.DB.prepare(`SELECT ${COLS} FROM users WHERE id = ?`).bind(id).first<Row>();
  if (!cur) return c.json({ error: "not found" }, 404);

  if (id === c.var.user.id && (d.active === false || (d.role !== undefined && d.role !== "owner")))
    return c.json({ error: "you cannot deactivate or demote yourself" }, 400);

  const newRole = d.role ?? cur.role;
  let storeId = d.storeId !== undefined ? d.storeId : cur.store_id;
  if (newRole !== "manager") storeId = null;
  if (newRole === "manager" && (!storeId || !(await storeExists(c.env.DB, storeId)))) return c.json({ error: "manager needs an existing storeId" }, 400);
  const active = d.active === undefined ? cur.active : d.active ? 1 : 0;

  const db = c.env.DB;
  const next = { name: d.name ?? cur.name, role: newRole, storeId, active };
  const res = await db.batch(updateUserStmts(db, cur, next, d.password === undefined ? undefined : await hashPassword(d.password)));
  if (removesOwner(cur, next) && !res[0].meta.changes) return c.json({ error: "last owner" }, 400);
  const row = await db.prepare(`SELECT ${COLS} FROM users WHERE id = ?`).bind(id).first<Row>();
  return row ? c.json(out(row)) : c.json({ error: "not found" }, 404); // deleted in the meantime
});

adminUsers.delete("/admin/api/users/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.json({ error: "invalid input" }, 400);
  if (id === c.var.user.id) return c.json({ error: "you cannot delete yourself" }, 400);
  const db = c.env.DB;
  if (!(await db.prepare("SELECT 1 FROM users WHERE id = ?").bind(id).first())) return c.json({ error: "not found" }, 404);
  const res = await db.batch(deleteUserStmts(db, id));
  if (!res[2].meta.changes) {
    // Gone in the meantime (another tab deleted it), or the guard refused: it was the last active owner.
    const still = await db.prepare("SELECT 1 FROM users WHERE id = ?").bind(id).first();
    return still ? c.json({ error: "last owner" }, 400) : c.json({ error: "not found" }, 404);
  }
  return c.body(null, 204);
});
