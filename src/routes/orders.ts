import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { isMobile, toE164 } from "../lib/phone";
import { deliveryFee } from "../lib/money";
import { notifyNewOrder, notifyReceipt } from "../lib/telegram";
import { ipBucket } from "../lib/ip";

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
    name: z.string().trim().min(3).max(80),
    phone: z.string().refine(isMobile),
    wilaya: z.number().int().min(1).max(69),
    commune: z.string().trim().min(2).max(80),
    address: z.string().trim().max(300).optional(),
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
const paymentUnavailable = () => Response.json({ error: "payment_unavailable" }, { status: 400 });
const tooManyOrders = () => Response.json({ error: "too_many_orders" }, { status: 429, headers: { "cache-control": "no-store" } });

/** A payment method's settings row (JSON) says it is switched on. Missing or unreadable = off. */
function payEnabled(value: string | null): boolean {
  try {
    return value != null && JSON.parse(value)?.enabled === true;
  } catch {
    return false;
  }
}

export type Line = { variantId: number; productId: number; color: string; size: number; qty: number; price: number; name: string };

const pad = (n: number, w: number) => String(n).padStart(w, "0");
function newNumber(now: Date) {
  const rnd = crypto.getRandomValues(new Uint32Array(1))[0] % 10000;
  return `AB-${pad(now.getUTCFullYear() % 100, 2)}${pad(now.getUTCMonth() + 1, 2)}${pad(now.getUTCDate(), 2)}-${pad(rnd, 4)}`;
}

export type OrderRow = {
  number: string; status: string; source: string; b: z.infer<typeof Body>; subtotal: number; fee: number; total: number; ts: string;
  ip: string; // rate-limit bucket, see ipBucket()
};

// Abuse limits: 20 orders per hour per IP bucket, 3 open (new / awaiting payment) orders per phone. The numbers live in
// the CHECK constraints of order_attempts (migrations/0007_order_attempts.sql).
const HOUR_MS = 60 * 60 * 1000;

/**
 * Atomically check the abuse limits, reserve stock and insert the order in ONE D1 batch (a single transaction).
 * The first statement records the order in order_attempts together with the counts it sees (orders from this IP
 * bucket in the past hour; open orders for this phone); a CHECK on those counts aborts the whole batch, so a refused
 * or failed order leaves no trace and uses up no slot.
 */
export async function reserve(db: D1Database, store: string, lines: Line[], o: OrderRow): Promise<"ok" | "out_of_stock" | "collision" | "too_many"> {
  const { number, status, source, b, subtotal, fee, total, ts, ip } = o;
  const now = Date.parse(ts);
  const stmts = [
    db
      .prepare(
        `INSERT INTO order_attempts (ip, at, ip_n, phone_n) VALUES (?1, ?2,
           (SELECT COUNT(*) FROM order_attempts WHERE ip = ?1 AND at > ?3),
           (SELECT COUNT(*) FROM orders WHERE phone = ?4 AND status IN ('new','awaiting_payment')))`,
      )
      .bind(ip, now, now - HOUR_MS, toE164(b.phone)),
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
    if (msg.includes("ip_limit") || msg.includes("phone_limit")) return "too_many";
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

  // One statement: the wilaya must exist and, for CCP / BaridiMob, the method must be enabled in the settings.
  const pre = await db
    .prepare("SELECT (SELECT 1 FROM wilayas WHERE code = ?1) AS wilaya, (SELECT value FROM settings WHERE key = ?2) AS pay")
    .bind(b.wilaya, b.payment)
    .first<{ wilaya: number | null; pay: string | null }>();
  if (!pre?.wilaya) return invalid(["wilaya"]);
  if ((b.payment === "ccp" || b.payment === "baridimob") && !payEnabled(pre.pay)) return paymentUnavailable();

  // Resolve every line in one statement (price and name never come from the client); merge duplicates.
  const found = (
    await db
      .prepare(
        `SELECT CAST(j.key AS INTEGER) AS i, v.id, p.price, p.name_ar, p.name_fr, p.name_en
           FROM json_each(?1) j
           JOIN variants v ON v.product_id = j.value ->> '$.productId' AND v.color = j.value ->> '$.color'
                          AND v.size = j.value ->> '$.size' AND v.hidden = 0
           JOIN products p ON p.id = v.product_id AND p.status = 'published'`,
      )
      .bind(JSON.stringify(b.items.map((it) => ({ productId: it.productId, color: it.color, size: it.size }))))
      .all<{ i: number; id: number; price: number; name_ar: string; name_fr: string; name_en: string }>()
  ).results;
  const byIndex = new Map(found.map((r) => [r.i, r]));
  const merged = new Map<number, Line>();
  for (const [i, it] of b.items.entries()) {
    const r = byIndex.get(i);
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
  const ip = ipBucket(c.req.header("cf-connecting-ip"));

  for (let attempt = 0; attempt < 8; attempt++) {
    const number = newNumber(now);
    const r = await reserve(db, store, lines, { number, status, source, b, subtotal, fee, total, ts, ip });
    if (r === "too_many") return tooManyOrders();
    if (r === "ok") {
      if (Math.random() < 0.02) c.executionCtx.waitUntil(db.prepare("DELETE FROM order_attempts WHERE at < ?").bind(now.getTime() - HOUR_MS).run());
      c.executionCtx.waitUntil(
        notifyNewOrder(c.env, {
          number, total, name: b.name, phone: toE164(b.phone), wilaya: b.wilaya, payment: b.payment, delivery: b.delivery,
          storeId: b.delivery === "pickup" ? b.pickupStore! : null,
          items: lines.map((l) => ({ name: l.name, color: l.color, size: l.size, qty: l.qty })),
        }),
      );
      return Response.json({ number, total, status, payment: b.payment }, { status: 201 });
    }
    if (r === "out_of_stock") return outOfStock(await availability());
    // "collision": order number already taken, whole batch rolled back; retry with a new number
  }
  return Response.json({ error: "server_error" }, { status: 500 });
});

// ---- Public order page: lookup + receipt upload (number + phone are the only credentials) ----

const LOOKUP_WINDOW_MS = 10 * 60 * 1000;
const LOOKUP_MAX = 30;
const MAX_RECEIPT = 5 * 1024 * 1024;

/** One atomic conditional INSERT claims a slot (same pattern as the admin login limiter). false = over the limit. */
async function claimLookupSlot(c: { env: Env; req: { header(n: string): string | undefined } }): Promise<boolean> {
  const ip = ipBucket(c.req.header("cf-connecting-ip"));
  const now = Date.now();
  const slot = await c.env.DB.prepare(
    "INSERT INTO lookup_attempts (ip, at) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM lookup_attempts WHERE ip = ?1 AND at > ?3) < ?4 RETURNING id",
  ).bind(ip, now, now - LOOKUP_WINDOW_MS, LOOKUP_MAX).first<{ id: number }>();
  if (slot && Math.random() < 0.02) await c.env.DB.prepare("DELETE FROM lookup_attempts WHERE at < ?").bind(now - LOOKUP_WINDOW_MS).run();
  return !!slot;
}

const notFound = () => Response.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
const tooMany = () => Response.json({ error: "too_many_requests" }, { status: 429, headers: { "cache-control": "no-store" } });

type PublicOrder = { id: number; number: string; status: string; payment: string; delivery: string; wilaya: number; total: number; created_at: string; pickup_store: string | null; lang: string; receipt_key: string | null; name: string; phone: string };

async function findOrder(db: D1Database, number: string, phone: string): Promise<PublicOrder | null> {
  if (!isMobile(phone)) return null;
  return db
    .prepare("SELECT id, number, status, payment, delivery, wilaya, total, created_at, pickup_store, lang, receipt_key, name, phone FROM orders WHERE number = ? AND phone = ?")
    .bind(number, toE164(phone))
    .first<PublicOrder>();
}

orders.get("/api/orders/:number", async (c) => {
  if (!(await claimLookupSlot(c))) return tooMany();
  const db = c.env.DB;
  const o = await findOrder(db, c.req.param("number"), c.req.query("phone") ?? "");
  if (!o) return notFound();
  const items = (
    await db.prepare("SELECT name, color, size, qty, unit_price FROM order_items WHERE order_id = ? ORDER BY rowid").bind(o.id).all<{ name: string; color: string; size: number; qty: number; unit_price: number }>()
  ).results.map((i) => ({ name: i.name, color: i.color, size: i.size, qty: i.qty, unitPrice: i.unit_price }));
  const out: Record<string, unknown> = {
    number: o.number, status: o.status, items, total: o.total, payment: o.payment, delivery: o.delivery, wilaya: o.wilaya, createdAt: o.created_at,
  };
  if (o.delivery === "pickup" && o.pickup_store) {
    const s = await db.prepare("SELECT name_ar, name_fr, name_en FROM stores WHERE id = ?").bind(o.pickup_store).first<{ name_ar: string; name_fr: string; name_en: string }>();
    out.pickupStore = s ? (o.lang === "ar" ? s.name_ar : o.lang === "en" ? s.name_en : s.name_fr) || s.name_fr : o.pickup_store;
  }
  if (o.status === "awaiting_payment" && (o.payment === "ccp" || o.payment === "baridimob")) {
    const row = await db.prepare("SELECT value FROM settings WHERE key = ?").bind(o.payment).first<{ value: string }>();
    const v = row ? JSON.parse(row.value) : {};
    if (o.payment === "ccp") out.ccp = { holder: v.holder ?? "", account: v.account ?? "", key: v.key ?? "", rip: v.rip ?? "" };
    else out.baridimob = { rip: v.rip ?? "" };
  }
  return Response.json(out, { headers: { "cache-control": "no-store" } });
});

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);
const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.slice(at, at + len));
const HEIF_BRANDS = ["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1"];

/** Checks the declared type AND the magic bytes agree; returns the file extension or null. */
function receiptExt(type: string, b: Uint8Array): string | null {
  const t = type.toLowerCase().trim();
  if (t === "image/jpeg") return startsWith(b, [0xff, 0xd8, 0xff]) ? "jpg" : null;
  if (t === "image/png") return startsWith(b, [0x89, 0x50, 0x4e, 0x47]) ? "png" : null;
  if (t === "image/webp") return b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP" ? "webp" : null;
  if (t === "image/heic" || t === "image/heif") {
    if (b.length < 12 || ascii(b, 4, 4) !== "ftyp" || !HEIF_BRANDS.includes(ascii(b, 8, 4))) return null;
    return t === "image/heic" ? "heic" : "heif";
  }
  return null;
}

orders.post("/api/orders/:number/receipt", async (c) => {
  if (!(await claimLookupSlot(c))) return tooMany();
  const db = c.env.DB;
  const number = c.req.param("number");
  const o = await findOrder(db, number, c.req.query("phone") ?? "");
  if (!o) return notFound();
  if (o.status !== "awaiting_payment") return Response.json({ error: "not_awaiting_payment" }, { status: 409 });

  const len = Number(c.req.header("content-length") ?? 0);
  if (len > MAX_RECEIPT + 64 * 1024) return Response.json({ error: "too_large" }, { status: 413 });
  let file: unknown;
  try { file = (await c.req.formData()).get("file"); } catch { return Response.json({ error: "invalid" }, { status: 400 }); }
  if (!file || typeof file === "string") return Response.json({ error: "invalid" }, { status: 400 });
  const f = file as File;
  if (f.size > MAX_RECEIPT) return Response.json({ error: "too_large" }, { status: 413 });
  const bytes = new Uint8Array(await f.arrayBuffer());
  const ext = receiptExt(f.type, bytes);
  if (!ext) return Response.json({ error: "unsupported_type" }, { status: 415 });

  const key = `receipts/${number}/${crypto.randomUUID()}.${ext}`;
  await c.env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: f.type.toLowerCase().trim() } });
  const old = await db.prepare("SELECT receipt_key FROM orders WHERE id = ?").bind(o.id).first<{ receipt_key: string | null }>();
  const upd = await db
    .prepare("UPDATE orders SET receipt_key = ?, updated_at = ? WHERE id = ? AND status = 'awaiting_payment'")
    .bind(key, new Date().toISOString(), o.id)
    .run();
  if (!upd.meta.changes) {
    await c.env.PHOTOS.delete(key);
    return Response.json({ error: "not_awaiting_payment" }, { status: 409 });
  }
  if (old?.receipt_key && old.receipt_key !== key) await c.env.PHOTOS.delete(old.receipt_key);
  c.executionCtx.waitUntil(
    notifyReceipt(c.env, { number: o.number, name: o.name, phone: o.phone, payment: o.payment, total: o.total, replaced: !!old?.receipt_key }),
  );
  return new Response(null, { status: 204 });
});
