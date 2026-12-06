import { Hono } from "hono";
import { z } from "zod";
import { RESERVED_SQL, upsertStockStmt, unknownSkus } from "../../lib/stock";
import { canSeeStore, requireUser, type AuthEnv } from "../../lib/auth";

export const adminStock = new Hono<AuthEnv>();
adminStock.use("/admin/api/stock", requireUser("owner", "manager", "uploader"));
adminStock.use("/admin/api/stores", requireUser("owner", "manager", "uploader"));

// Store picker for the admin UI: every store the user may see (a manager: only their own).
// Order matters: screens default to the first active store, so the online shop's store comes before others (wholesale last).
adminStock.get("/admin/api/stores", async (c) => {
  const u = c.var.user;
  const rows = (
    await c.env.DB.prepare("SELECT id, name_ar, name_fr, kind, sells_online, active FROM stores ORDER BY active DESC, sells_online DESC, kind = 'wholesale', id").all<any>()
  ).results;
  return c.json({
    stores: rows.filter((r) => canSeeStore(u, r.id)).map((r) => ({
      id: r.id, nameAr: r.name_ar, nameFr: r.name_fr, kind: r.kind, sellsOnline: !!r.sells_online, active: !!r.active,
    })),
  });
});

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
      `SELECT v.sku, v.product_id, COALESCE(NULLIF(p.name_fr, ''), p.name_ar) AS name, p.name_ar, v.color, v.size, COALESCE(st.qty, 0) AS qty,
              ${RESERVED_SQL("v.id", "?1")} AS reserved
         FROM variants v JOIN products p ON p.id = v.product_id
         LEFT JOIN stock st ON st.variant_id = v.id AND st.store_id = ?1
        WHERE v.hidden = 0 ${product === undefined ? "" : "AND v.product_id = ?2"}
        ORDER BY v.product_id, v.color, v.size`,
    ).bind(...(product === undefined ? [store] : [store, Number(product)])).all<any>()
  ).results;
  // qty = available online; reserved = pairs of open orders still on the shelf. The grid shows and edits shelf = qty + reserved.
  return c.json({
    storeId: store,
    rows: rows.map((r) => ({ sku: r.sku, productId: r.product_id, name: r.name, nameAr: r.name_ar, color: r.color, size: r.size, qty: r.qty, reserved: r.reserved })),
  });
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

  const unknown = await unknownSkus(db, skus);
  if (unknown.length) return c.json({ error: "unknown_sku", skus: unknown }, 400);

  // rows carry shelf counts; the statement stores shelf - open reservations (see lib/stock.ts).
  await upsertStockStmt(db, storeId, rows).run();
  return c.json({ ok: true, updated: rows.length });
});
