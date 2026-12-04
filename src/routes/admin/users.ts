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

type Row = { id: number; email: string; name: string; role: string; store_id: string | null; active: number };
const out = (r: Row) => ({ id: r.id, email: r.email, name: r.name, role: r.role, storeId: r.store_id, active: !!r.active });
const COLS = "id, email, name, role, store_id, active";

const storeExists = async (db: D1Database, id: string) => !!(await db.prepare("SELECT 1 FROM stores WHERE id = ?").bind(id).first());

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
  if (await c.env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(d.email).first()) return c.json({ error: "email already used" }, 409);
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

  const stmts = [
    c.env.DB.prepare("UPDATE users SET name = ?, role = ?, store_id = ?, active = ? WHERE id = ?").bind(d.name ?? cur.name, newRole, storeId, active, id),
  ];
  if (d.password !== undefined)
    stmts.push(c.env.DB.prepare("UPDATE users SET pass_hash = ? WHERE id = ?").bind(await hashPassword(d.password), id));
  if (!active || d.password !== undefined) stmts.push(c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id));
  await c.env.DB.batch(stmts);
  const row = await c.env.DB.prepare(`SELECT ${COLS} FROM users WHERE id = ?`).bind(id).first<Row>();
  return c.json(out(row!));
});
