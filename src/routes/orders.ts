import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { isMobile, toE164 } from "../lib/phone";
import { deliveryFee } from "../lib/money";

export const orders = new Hono<{ Bindings: Env }>();

const Item = z.object({
  productId: z.number().int(),
  color: z.string().min(1),
  size: z.number().int(),
  qty: z.number().int().min(1).max(9),
});

const Body = z
  .object({
    items: z.array(Item).min(1).max(20),
    name: z.string().trim().min(3),
    phone: z.string().refine(isMobile),
    wilaya: z.number().int().min(1).max(69),
    commune: z.string().trim().min(2),
    address: z.string().trim().optional(),
    delivery: z.enum(["home", "desk", "pickup"]),
    pickupStore: z.string().optional(),
    payment: z.enum(["cod", "ccp", "baridimob", "whatsapp"]),
    lang: z.enum(["ar", "fr", "en"]).default("ar"),
    source: z.enum(["web", "whatsapp"]).default("web"),
    note: z.string().trim().max(500).optional(),
  })
  .superRefine((b, ctx) => {
    if (b.delivery === "home" && (b.address ?? "").length < 4) ctx.addIssue({ code: "custom", path: ["address"], message: "address" });
    if (b.delivery === "pickup" && !b.pickupStore) ctx.addIssue({ code: "custom", path: ["pickupStore"], message: "pickupStore" });
  });

const invalid = (fields: string[]) => Response.json({ error: "invalid", fields: [...new Set(fields)] }, { status: 400 });

export type Line = { variantId: number; productId: number; color: string; size: number; qty: number; price: number; name: string };

const pad = (n: number, w: number) => String(n).padStart(w, "0");
function newNumber(now: Date) {
  const rnd = crypto.getRandomValues(new Uint32Array(1))[0] % 10000;
  return `AB-${pad(now.getUTCFullYear() % 100, 2)}${pad(now.getUTCMonth() + 1, 2)}${pad(now.getUTCDate(), 2)}-${pad(rnd, 4)}`;
}

export type OrderRow = { number: string; status: string; source: string; b: z.infer<typeof Body>; subtotal: number; fee: number; total: number; ts: string };

/** Atomically reserve stock and insert the order in ONE D1 batch (a single transaction). */
export async function reserve(db: D1Database, store: string, lines: Line[], o: OrderRow): Promise<"ok" | "out_of_stock" | "collision"> {
  const { number, status, source, b, subtotal, fee, total, ts } = o;
  const stmts = [
    ...lines.map((l) => db.prepare("UPDATE stock SET qty = qty - ? WHERE variant_id = ? AND store_id = ?").bind(l.qty, l.variantId, store)),
    db
      .prepare(
        `INSERT INTO orders (number, store_id, status, source, name, phone, wilaya, commune, address, delivery, pickup_store, payment,
           subtotal, fee, total, lang, note, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(number, store, status, source, b.name, toE164(b.phone), b.wilaya, b.commune, b.address ?? "", b.delivery,
        b.delivery === "pickup" ? b.pickupStore! : null, b.payment, subtotal, fee, total, b.lang, b.note ?? "", ts, ts),
    ...lines.map((l) =>
      db
        .prepare(
          `INSERT INTO order_items (order_id, variant_id, product_id, name, color, size, qty, unit_price)
           VALUES ((SELECT id FROM orders WHERE number = ?), ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(number, l.variantId, l.productId, l.name, l.color, l.size, l.qty, l.price),
    ),
    db
      .prepare("INSERT INTO order_events (order_id, at, from_status, to_status) VALUES ((SELECT id FROM orders WHERE number = ?), ?, NULL, ?)")
      .bind(number, ts, status),
  ];
  try {
    await db.batch(stmts);
    return "ok";
  } catch (e: any) {
    const msg = String(e?.message ?? e) + String(e?.cause?.message ?? "");
    if (msg.includes("orders.number")) return "collision";
    if (msg.includes("CHECK constraint failed")) return "out_of_stock";
    throw e;
  }
}

orders.post("/api/orders", async (c) => {
  const db = c.env.DB;
  let raw: unknown;
  try { raw = await c.req.json(); } catch { return invalid(["body"]); }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error.issues.map((i) => String(i.path[0] ?? "body")));
  const b = parsed.data;
  const source = b.payment === "whatsapp" ? "whatsapp" : b.source;

  if (!(await db.prepare("SELECT 1 FROM wilayas WHERE code = ?").bind(b.wilaya).first())) return invalid(["wilaya"]);

  // Resolve lines from the database (price and name never come from the client); merge duplicates.
  const merged = new Map<number, Line>();
  for (const it of b.items) {
    const r = await db
      .prepare(
        `SELECT v.id, p.price, p.name_ar, p.name_fr, p.name_en FROM variants v JOIN products p ON p.id = v.product_id
         WHERE v.product_id = ? AND v.color = ? AND v.size = ? AND v.hidden = 0 AND p.status = 'published'`,
      )
      .bind(it.productId, it.color, it.size)
      .first<{ id: number; price: number; name_ar: string; name_fr: string; name_en: string }>();
    if (!r) return invalid(["items"]);
    const prev = merged.get(r.id);
    if (prev) prev.qty += it.qty;
    else {
      const name = (b.lang === "ar" ? r.name_ar : b.lang === "en" ? r.name_en : r.name_fr) || r.name_fr;
      merged.set(r.id, { variantId: r.id, productId: it.productId, color: it.color, size: it.size, qty: it.qty, price: r.price, name });
    }
  }
  const lines = [...merged.values()];
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);

  // Candidate stores.
  let candidates: string[];
  if (b.delivery === "pickup") {
    const st = await db.prepare("SELECT id FROM stores WHERE id = ? AND active = 1 AND sells_online = 1").bind(b.pickupStore).first<{ id: string }>();
    if (!st) return invalid(["pickupStore"]);
    candidates = [st.id];
  } else {
    candidates = (await db.prepare("SELECT id FROM stores WHERE active = 1 AND sells_online = 1 ORDER BY id").all<{ id: string }>()).results.map((r) => r.id);
  }

  const availability = async (): Promise<Map<string, Map<number, number>>> => {
    const m = new Map<string, Map<number, number>>();
    for (const s of candidates) m.set(s, new Map());
    const ids = lines.map((l) => l.variantId);
    const rows = (
      await db
        .prepare(`SELECT variant_id, store_id, qty FROM stock WHERE variant_id IN (${ids.map(() => "?").join(",")})`)
        .bind(...ids)
        .all<{ variant_id: number; store_id: string; qty: number }>()
    ).results;
    for (const r of rows) m.get(r.store_id)?.set(r.variant_id, r.qty);
    return m;
  };
  const outOfStock = (av: Map<string, Map<number, number>>) => {
    const items = lines
      .map((l) => ({ productId: l.productId, color: l.color, size: l.size, need: l.qty, available: Math.max(0, ...candidates.map((s) => av.get(s)?.get(l.variantId) ?? 0)) }))
      .filter((x) => x.available < x.need)
      .map(({ need, ...rest }) => rest);
    return Response.json({ error: "out_of_stock", items }, { status: 409 });
  };

  const av = await availability();
  const store = candidates.find((s) => lines.every((l) => av.get(s)!.has(l.variantId) && av.get(s)!.get(l.variantId)! >= l.qty));
  if (!store) {
    const r = outOfStock(av);
    // If lines individually fit somewhere but not all in one store, still report them.
    const j: any = await r.clone().json();
    if (j.items.length === 0) j.items = lines.map((l) => ({ productId: l.productId, color: l.color, size: l.size, available: Math.max(0, ...candidates.map((s) => av.get(s)?.get(l.variantId) ?? 0)) }));
    return Response.json(j, { status: 409 });
  }

  const fee = await deliveryFee(db, b.wilaya, b.delivery, subtotal);
  const total = subtotal + fee;
  const status = b.payment === "ccp" || b.payment === "baridimob" ? "awaiting_payment" : "new";
  const now = new Date();
  const ts = now.toISOString();

  for (let attempt = 0; attempt < 8; attempt++) {
    const number = newNumber(now);
    const r = await reserve(db, store, lines, { number, status, source, b, subtotal, fee, total, ts });
    if (r === "ok") return Response.json({ number, total, status, payment: b.payment }, { status: 201 });
    if (r === "out_of_stock") return outOfStock(await availability());
    // "collision": order number already taken, whole batch rolled back; retry with a new number
  }
  return Response.json({ error: "server_error" }, { status: 500 });
});
