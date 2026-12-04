import { Hono } from "hono";
import { z } from "zod";
import { canSeeStore, requireUser, type AuthEnv } from "../../lib/auth";

export const adminStock = new Hono<AuthEnv>();
adminStock.use("/admin/api/stock", requireUser("owner", "manager", "uploader"));

adminStock.get("/admin/api/stock", async (c) => {
  const u = c.var.user;
  const store = c.req.query("store") || (u.role === "manager" ? u.storeId : null);
  if (!store) return c.json({ error: "invalid" }, 400);
  if (!canSeeStore(u, store)) return c.json({ error: "forbidden" }, 403);
  if (!(await c.env.DB.prepare("SELECT 1 FROM stores WHERE id = ?").bind(store).first())) return c.json({ error: "not_found" }, 404);
  const product = c.req.query("product");
  if (product !== undefined && !/^\d+$/.test(product)) return c.json({ error: "invalid" }, 400);

  const rows = (
    await c.env.DB.prepare(
      `SELECT v.sku, v.product_id, COALESCE(NULLIF(p.name_fr, ''), p.name_ar) AS name, v.color, v.size, COALESCE(st.qty, 0) AS qty
         FROM variants v JOIN products p ON p.id = v.product_id
         LEFT JOIN stock st ON st.variant_id = v.id AND st.store_id = ?1
        WHERE v.hidden = 0 AND (?2 IS NULL OR v.product_id = ?2)
        ORDER BY v.product_id, v.color, v.size`,
    ).bind(store, product === undefined ? null : Number(product)).all<any>()
  ).results;
  return c.json({ storeId: store, rows: rows.map((r) => ({ sku: r.sku, productId: r.product_id, name: r.name, color: r.color, size: r.size, qty: r.qty })) });
});

const putSchema = z.object({
  storeId: z.string().min(1),
  rows: z.array(z.object({ sku: z.string().min(1).max(100), qty: z.number().int().min(0).max(99999) })).min(1).max(500),
});

adminStock.put("/admin/api/stock", async (c) => {
  const parsed = putSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const { storeId, rows } = parsed.data;
  if (!canSeeStore(c.var.user, storeId)) return c.json({ error: "forbidden" }, 403);
  const db = c.env.DB;
  if (!(await db.prepare("SELECT 1 FROM stores WHERE id = ?").bind(storeId).first())) return c.json({ error: "not_found" }, 404);
  const skus = rows.map((r) => r.sku);
  if (new Set(skus).size !== skus.length) return c.json({ error: "invalid" }, 400);

  const unknown = (
    await db.prepare("SELECT j.value AS sku FROM json_each(?) j LEFT JOIN variants v ON v.sku = j.value WHERE v.id IS NULL").bind(JSON.stringify(skus)).all<{ sku: string }>()
  ).results.map((r) => r.sku);
  if (unknown.length) return c.json({ error: "unknown_sku", skus: unknown }, 400);

  await db.batch(
    rows.map((r) =>
      db.prepare(
        `INSERT INTO stock (variant_id, store_id, qty) SELECT id, ?, ? FROM variants WHERE sku = ?
         ON CONFLICT(variant_id, store_id) DO UPDATE SET qty = excluded.qty`,
      ).bind(storeId, r.qty, r.sku),
    ),
  );
  return c.json({ ok: true, updated: rows.length });
});
