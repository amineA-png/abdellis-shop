import { Hono } from "hono";
import { z } from "zod";
import { canSeeStore, requireUser, type AuthEnv } from "../../lib/auth";
import { normPhone } from "../../lib/phone";

export const adminOrders = new Hono<AuthEnv>();
adminOrders.use("/admin/api/orders", requireUser("owner", "manager"));
adminOrders.use("/admin/api/orders/*", requireUser("owner", "manager"));

const PAGE = 50;
const STATUSES = ["new", "awaiting_payment", "confirmed", "shipped", "delivered", "cancelled", "returned"] as const;
type Status = (typeof STATUSES)[number];

/** Allowed moves through /status. awaiting_payment -> confirmed is only possible via /paid. */
const TRANSITIONS: Record<string, readonly string[]> = {
  new: ["confirmed", "cancelled"],
  awaiting_payment: ["cancelled"],
  confirmed: ["shipped", "cancelled"],
  shipped: ["delivered", "returned", "cancelled"],
  delivered: ["returned"],
};
const RESTORES = new Set(["cancelled", "returned"]);
const REASSIGNABLE = ["new", "awaiting_payment", "confirmed"];

const err = (c: any, error: string, status: 400 | 404 | 409) => c.json({ error }, status);

type OrderRow = { id: number; number: string; status: string; store_id: string; receipt_key: string | null; [k: string]: any };

/** The order, or null when missing OR belonging to a store the user may not see (callers answer 404 either way). */
async function loadOrder(c: any, number: string): Promise<OrderRow | null> {
  const o = await c.env.DB.prepare("SELECT * FROM orders WHERE number = ?").bind(number).first();
  if (!o || !canSeeStore(c.var.user, o.store_id)) return null;
  return o;
}

const b64u = {
  enc: (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0))),
};

export type ListFilters = { status?: string; store?: string | null; q?: string; cursor?: string };

/**
 * The admin list query (exported for test/indexes.test.ts, which checks its rows_read). Every filter maps onto an index:
 * unfiltered -> idx_orders_created, status -> idx_orders_status_created, store (+ status) -> idx_orders_store_*,
 * phone/number prefix -> GLOB on the BINARY phone / number indexes (LIKE is case-insensitive and cannot use them),
 * cursor -> a row-value range on (created_at, id). The item count is one indexed lookup per listed order.
 */
export function listOrdersStmt(db: D1Database, f: ListFilters): D1PreparedStatement | "invalid" | "empty" {
  const where: string[] = [];
  const args: unknown[] = [];
  if (f.status) {
    if (!(STATUSES as readonly string[]).includes(f.status)) return "invalid";
    where.push("o.status = ?");
    args.push(f.status);
  }
  if (f.store) {
    where.push("o.store_id = ?");
    args.push(f.store);
  }
  const q = (f.q ?? "").trim();
  if (q) {
    if (/^[\d+\s-]+$/.test(q)) {
      const n = normPhone(q);
      if (!n) return "invalid";
      if (n.startsWith("0")) {
        where.push("o.phone GLOB ?");
        args.push("+213" + n.slice(1) + "*");
      } else {
        // Digits from the middle of a number: no index can serve a "contains" search (scan of the matching store/status).
        where.push("instr(o.phone, ?) > 0");
        args.push(n);
      }
    } else {
      // Order numbers are AB-YYMMDD-NNNN: anything with other characters cannot match (and could carry GLOB wildcards).
      const p = q.toUpperCase();
      if (!/^[A-Z0-9-]+$/.test(p)) return "empty";
      where.push("o.number GLOB ?");
      args.push(p + "*");
    }
  }
  if (f.cursor) {
    let at: string, id: number;
    try {
      const raw = b64u.dec(f.cursor);
      const i = raw.lastIndexOf("|");
      at = raw.slice(0, i);
      id = Number(raw.slice(i + 1));
      if (i < 1 || !Number.isInteger(id)) throw new Error("bad");
    } catch {
      return "invalid";
    }
    where.push("(o.created_at, o.id) < (?, ?)");
    args.push(at, id);
  }
  // The item count runs on the page only (outer query), not on every order the filter matches before the sort.
  return db
    .prepare(
      `SELECT p.*, (SELECT COALESCE(SUM(qty), 0) FROM order_items i WHERE i.order_id = p.id) AS item_count FROM (
         SELECT o.id, o.number, o.status, o.name, o.phone, o.wilaya, o.total, o.payment, o.delivery, o.store_id, o.created_at
           FROM orders o ${where.length ? "WHERE " + where.join(" AND ") : ""}
          ORDER BY o.created_at DESC, o.id DESC LIMIT ${PAGE + 1}
       ) p ORDER BY p.created_at DESC, p.id DESC`,
    )
    .bind(...args);
}

adminOrders.get("/admin/api/orders", async (c) => {
  const u = c.var.user;
  // A manager only ever sees their own store, whatever ?store= says.
  const store = u.role === "manager" ? u.storeId : c.req.query("store");
  if (u.role === "manager" && !store) return c.json({ orders: [], nextCursor: null });
  const stmt = listOrdersStmt(c.env.DB, { status: c.req.query("status"), store, q: c.req.query("q"), cursor: c.req.query("cursor") });
  if (stmt === "invalid") return err(c, "invalid", 400);
  if (stmt === "empty") return c.json({ orders: [], nextCursor: null });
  const rows = (await stmt.all<any>()).results;
  const page = rows.slice(0, PAGE);
  const last = page[page.length - 1];
  return c.json({
    orders: page.map((r) => ({
      number: r.number, status: r.status, name: r.name, phone: r.phone, wilaya: r.wilaya, total: r.total,
      payment: r.payment, delivery: r.delivery, storeId: r.store_id, createdAt: r.created_at, itemCount: r.item_count,
    })),
    nextCursor: rows.length > PAGE ? b64u.enc(`${last.created_at}|${last.id}`) : null,
  });
});

adminOrders.get("/admin/api/orders/:number", async (c) => {
  const o = await loadOrder(c, c.req.param("number"));
  if (!o) return err(c, "not_found", 404);
  const db = c.env.DB;
  const [items, events, w] = await Promise.all([
    db.prepare("SELECT name, color, size, qty, unit_price FROM order_items WHERE order_id = ? ORDER BY rowid").bind(o.id).all<any>(),
    db
      .prepare(
        `SELECT e.at, e.from_status, e.to_status, e.note, u.name AS user_name FROM order_events e
           LEFT JOIN users u ON u.id = e.user_id WHERE e.order_id = ? ORDER BY e.id`,
      )
      .bind(o.id)
      .all<any>(),
    db.prepare("SELECT name_fr, name_ar FROM wilayas WHERE code = ?").bind(o.wilaya).first<any>(),
  ]);
  return c.json({
    number: o.number, status: o.status, source: o.source, storeId: o.store_id,
    name: o.name, phone: o.phone, wilaya: o.wilaya, wilayaName: { fr: w?.name_fr ?? null, ar: w?.name_ar ?? null },
    commune: o.commune, address: o.address, delivery: o.delivery, pickupStore: o.pickup_store, payment: o.payment,
    subtotal: o.subtotal, fee: o.fee, total: o.total, paid: !!o.paid, lang: o.lang, note: o.note,
    createdAt: o.created_at, updatedAt: o.updated_at,
    items: items.results.map((i) => ({ name: i.name, color: i.color, size: i.size, qty: i.qty, unitPrice: i.unit_price })),
    events: events.results.map((e) => ({ at: e.at, from: e.from_status, to: e.to_status, note: e.note, userName: e.user_name })),
    receiptUrl: o.receipt_key ? `/admin/api/orders/${o.number}/receipt` : null,
  });
});

// Receipts are private customer documents: staff-only, store-scoped, never cacheable.
adminOrders.get("/admin/api/orders/:number/receipt", async (c) => {
  const o = await loadOrder(c, c.req.param("number"));
  if (!o || !o.receipt_key) return err(c, "not_found", 404);
  const obj = await c.env.PHOTOS.get(o.receipt_key);
  if (!obj) return err(c, "not_found", 404);
  // The stored content-type is customer-controlled: only raster image types are ever rendered inline.
  const ct = (obj.httpMetadata?.contentType ?? "").toLowerCase().trim();
  const safe = /^image\/(jpeg|png|webp|gif|heic|heif)$/.test(ct);
  return new Response(obj.body, {
    headers: {
      "content-type": safe ? ct : "application/octet-stream",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-disposition": safe ? "inline" : "attachment",
      "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
});

/**
 * Every statement in a transition batch is conditional on the order STILL being in `from` (and, for restores,
 * the event insert too) and the status UPDATE comes last. D1 runs a batch as one transaction, so of any number
 * of concurrent identical requests exactly one sees `from`; the rest see the new status and every statement is a no-op.
 */
export async function transition(
  db: D1Database, userId: number, o: { id: number; number: string; status: string }, to: Status, note: string, extra = "",
): Promise<"ok" | "invalid_transition"> {
  const ts = new Date().toISOString();
  const still = "(SELECT status FROM orders WHERE number = ?) = ?";
  const stmts: D1PreparedStatement[] = [];
  if (RESTORES.has(to)) {
    const items = (await db.prepare("SELECT variant_id, qty FROM order_items WHERE order_id = ?").bind(o.id).all<{ variant_id: number; qty: number }>()).results;
    for (const i of items)
      stmts.push(
        db
          .prepare(`UPDATE stock SET qty = qty + ? WHERE variant_id = ? AND store_id = (SELECT store_id FROM orders WHERE number = ?) AND ${still}`)
          .bind(i.qty, i.variant_id, o.number, o.number, o.status),
      );
  }
  stmts.push(
    db
      .prepare(
        `INSERT INTO order_events (order_id, at, user_id, from_status, to_status, note)
         SELECT id, ?, ?, ?, ?, ? FROM orders WHERE number = ? AND status = ?`,
      )
      .bind(ts, userId, o.status, to, note, o.number, o.status),
    db
      .prepare(`UPDATE orders SET status = ?, updated_at = ?${extra} WHERE number = ? AND status = ?`)
      .bind(to, ts, o.number, o.status),
  );
  const res = await db.batch(stmts);
  return res[res.length - 1].meta.changes === 1 ? "ok" : "invalid_transition";
}

const statusBody = z.object({ to: z.enum(STATUSES), note: z.string().trim().max(500).optional() });
const parse = async <T extends z.ZodTypeAny>(c: any, schema: T): Promise<z.infer<T> | null> => {
  let raw: unknown = {};
  try { raw = await c.req.json(); } catch { /* empty body */ }
  const p = schema.safeParse(raw);
  return p.success ? p.data : null;
};

adminOrders.post("/admin/api/orders/:number/status", async (c) => {
  const body = await parse(c, statusBody);
  if (!body) return err(c, "invalid", 400);
  const o = await loadOrder(c, c.req.param("number"));
  if (!o) return err(c, "not_found", 404);
  if (!TRANSITIONS[o.status]?.includes(body.to)) return err(c, "invalid_transition", 400);
  const r = await transition(c.env.DB, c.var.user.id, o, body.to, body.note ?? "");
  if (r !== "ok") return err(c, "invalid_transition", 400);
  return c.json({ number: o.number, status: body.to });
});

adminOrders.post("/admin/api/orders/:number/paid", async (c) => {
  const o = await loadOrder(c, c.req.param("number"));
  if (!o) return err(c, "not_found", 404);
  if (o.status !== "awaiting_payment") return err(c, "not_awaiting_payment", 400);
  const r = await transition(c.env.DB, c.var.user.id, o, "confirmed", "payment received", ", paid = 1");
  if (r !== "ok") return err(c, "not_awaiting_payment", 400);
  return c.json({ number: o.number, status: "confirmed", paid: true });
});

adminOrders.post("/admin/api/orders/:number/store", requireUser("owner"), async (c) => {
  const body = await parse(c, z.object({ storeId: z.string().min(1) }));
  if (!body) return err(c, "invalid", 400);
  const o = await loadOrder(c, c.req.param("number"));
  if (!o) return err(c, "not_found", 404);
  if (!REASSIGNABLE.includes(o.status)) return err(c, "invalid_transition", 400);
  if (body.storeId === o.store_id) return err(c, "invalid", 400);
  const db = c.env.DB;
  const target = await db.prepare("SELECT id FROM stores WHERE id = ? AND active = 1 AND sells_online = 1").bind(body.storeId).first();
  if (!target) return err(c, "invalid", 400);

  const items = (await db.prepare("SELECT variant_id, qty FROM order_items WHERE order_id = ?").bind(o.id).all<{ variant_id: number; qty: number }>()).results;
  // A missing stock row would make the "take" UPDATE silently match nothing, so require every row up front.
  for (const i of items) {
    const row = await db.prepare("SELECT qty FROM stock WHERE variant_id = ? AND store_id = ?").bind(i.variant_id, body.storeId).first<{ qty: number }>();
    if (!row || row.qty < i.qty) return err(c, "out_of_stock", 409);
  }

  const ts = new Date().toISOString();
  // All conditional on the order still being in the same status AND store; the final UPDATE reports whether we won.
  const still = "(SELECT status FROM orders WHERE number = ?) = ? AND (SELECT store_id FROM orders WHERE number = ?) = ?";
  const sb = [o.number, o.status, o.number, o.store_id];
  const stmts: D1PreparedStatement[] = [
    ...items.map((i) =>
      db.prepare(`UPDATE stock SET qty = qty + ? WHERE variant_id = ? AND store_id = ? AND ${still}`).bind(i.qty, i.variant_id, o.store_id, ...sb)),
    ...items.map((i) =>
      db.prepare(`UPDATE stock SET qty = qty - ? WHERE variant_id = ? AND store_id = ? AND ${still}`).bind(i.qty, i.variant_id, body.storeId, ...sb)),
    db
      .prepare(
        `INSERT INTO order_events (order_id, at, user_id, from_status, to_status, note)
         SELECT id, ?, ?, status, status, ? FROM orders WHERE number = ? AND status = ? AND store_id = ?`,
      )
      .bind(ts, c.var.user.id, `store: ${o.store_id} → ${body.storeId}`, o.number, o.status, o.store_id),
    db
      .prepare("UPDATE orders SET store_id = ?, updated_at = ? WHERE number = ? AND status = ? AND store_id = ?")
      .bind(body.storeId, ts, o.number, o.status, o.store_id),
  ];
  try {
    const res = await db.batch(stmts);
    if (res[res.length - 1].meta.changes !== 1) return err(c, "invalid_transition", 400);
  } catch (e: any) {
    if (String(e?.message ?? e).includes("CHECK constraint failed") || String(e?.cause?.message ?? "").includes("CHECK constraint failed"))
      return err(c, "out_of_stock", 409);
    throw e;
  }
  return c.json({ number: o.number, storeId: body.storeId });
});
