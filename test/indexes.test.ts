import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { listOrdersStmt } from "../src/routes/admin/orders";
import { RESERVED_SQL } from "../src/lib/stock";

// Regression guard for migrations/0006_indexes.sql: the hot paths must stay index lookups, never full scans,
// without relying on SQLite's automatic indexes or ANALYZE statistics.
const ORDERS = 400;
const ITEMS = 4; // per order
const A = "mamlakat-asaka";

const plan = async (sql: string, ...binds: unknown[]) =>
  (await env.DB.prepare("EXPLAIN QUERY PLAN " + sql).bind(...binds).all<{ detail: string }>()).results.map((r) => r.detail).join(" | ");
/** A full scan of one of the big tables (alias or name), or a transient automatic index. */
const BAD = /\bSCAN (orders|order_items|order_events|order_attempts|photos|o|i|oi|e)\b(?! USING (COVERING )?INDEX)|AUTOMATIC/;

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM orders").run();
  const vids = (await env.DB.prepare("SELECT id FROM variants WHERE product_id = 26 ORDER BY id LIMIT ?").bind(ITEMS).all<{ id: number }>()).results.map((r) => r.id);
  expect(vids).toHaveLength(ITEMS);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO orders (number, store_id, status, name, phone, wilaya, delivery, payment, subtotal, total, created_at, updated_at)
       WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?1)
       SELECT printf('IX-%06d', i), ?2, CASE i % 4 WHEN 0 THEN 'new' WHEN 1 THEN 'confirmed' WHEN 2 THEN 'shipped' ELSE 'cancelled' END,
              'Index Test', printf('+2135%08d', i), 16, 'home', 'cod', 1000, 1000,
              strftime('%Y-%m-%dT%H:%M:%fZ', '2026-01-01', '+' || i || ' minutes'), strftime('%Y-%m-%dT%H:%M:%fZ', '2026-01-01')
         FROM n`,
    ).bind(ORDERS, A),
    env.DB.prepare(
      `INSERT INTO order_items (order_id, variant_id, product_id, name, color, size, qty, unit_price)
       SELECT o.id, v.value, 26, 'x', 'white', 38, 1, 250 FROM orders o, json_each(?) v`,
    ).bind(JSON.stringify(vids)),
    env.DB.prepare(`INSERT INTO order_events (order_id, at, from_status, to_status) SELECT id, created_at, NULL, status FROM orders`),
  ]);
  expect((await env.DB.prepare("SELECT COUNT(*) c FROM order_items").first<{ c: number }>())!.c).toBe(ORDERS * ITEMS);
});

describe("admin order list reads a page, not the table", () => {
  const rowsRead = async (f: Parameters<typeof listOrdersStmt>[1]) => {
    const stmt = listOrdersStmt(env.DB, f);
    if (typeof stmt === "string") throw new Error(stmt);
    const r = await stmt.all();
    return { n: r.results.length, read: r.meta.rows_read as number };
  };
  // Without the indexes the unfiltered page read ~ORDERS + 51 * ORDERS * ITEMS rows (~82 000 here).
  const LIMIT = (ORDERS * ITEMS) / 4;

  it("unfiltered", async () => {
    const r = await rowsRead({});
    expect(r.n).toBe(51);
    expect(r.read).toBeLessThan(LIMIT);
  });

  it("every filter, and the next-page cursor", async () => {
    const first = listOrdersStmt(env.DB, {}) as D1PreparedStatement;
    const last = (await first.all<any>()).results[49];
    const cursor = btoa(`${last.created_at}|${last.id}`).replace(/=+$/, "");
    for (const f of [
      { status: "new" }, { store: A }, { store: A, status: "confirmed" }, { q: "0500000123" }, { q: "IX-00012" }, { cursor },
      { store: A, status: "shipped", cursor },
    ]) {
      const r = await rowsRead(f);
      expect(r.read, JSON.stringify(f)).toBeLessThan(LIMIT);
    }
  });

  it("a broad search reads its matching orders once, and items for one page only", async () => {
    const r = await rowsRead({ q: "05" }); // every seeded phone starts with 05
    expect(r.n).toBe(51);
    expect(r.read).toBeLessThan(ORDERS * 3);
  });

  it("plans use indexes only", async () => {
    // Same SQL shapes as listOrdersStmt (a D1PreparedStatement does not expose its text).
    expect(await plan(`SELECT o.id, (SELECT COALESCE(SUM(qty), 0) FROM order_items i WHERE i.order_id = o.id) FROM orders o ORDER BY o.created_at DESC, o.id DESC LIMIT 51`)).not.toMatch(BAD);
    expect(await plan(`SELECT o.id FROM orders o WHERE o.store_id = ? AND o.status = ? ORDER BY o.created_at DESC, o.id DESC LIMIT 51`, A, "new")).not.toMatch(/TEMP B-TREE|SCAN o\b/);
    expect(await plan(`SELECT o.id FROM orders o WHERE o.store_id = ? ORDER BY o.created_at DESC, o.id DESC LIMIT 51`, A)).not.toMatch(/TEMP B-TREE|SCAN o\b/);
    expect(await plan(`SELECT o.id FROM orders o WHERE o.phone GLOB ? ORDER BY o.created_at DESC, o.id DESC LIMIT 51`, "+213559*")).not.toMatch(BAD);
    expect(await plan(`SELECT o.id FROM orders o WHERE o.number GLOB ? ORDER BY o.created_at DESC, o.id DESC LIMIT 51`, "AB-26*")).not.toMatch(BAD);
    expect(await plan(`SELECT o.id FROM orders o WHERE (o.created_at, o.id) < (?, ?) ORDER BY o.created_at DESC, o.id DESC LIMIT 51`, "2026", 5)).not.toMatch(/TEMP B-TREE|SCAN o\b/);
  });
});

describe("other hot paths are index lookups", () => {
  const cases: [string, string, unknown[]][] = [
    ["order detail items", "SELECT name, color, size, qty, unit_price FROM order_items WHERE order_id = ? ORDER BY rowid", [1]],
    ["order detail events", "SELECT e.at, u.name FROM order_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.order_id = ? ORDER BY e.id", [1]],
    ["public lookup", "SELECT id FROM orders WHERE number = ? AND phone = ?", ["AB-1", "+213559860705"]],
    ["open orders per phone", "SELECT COUNT(*) FROM orders WHERE phone = ? AND status IN ('new','awaiting_payment')", ["+213559860705"]],
    ["transition restore lines", "SELECT variant_id, qty FROM order_items WHERE order_id = ?", [1]],
    ["transition restore update",
      "UPDATE stock SET qty = qty + ? WHERE variant_id = ? AND store_id = (SELECT store_id FROM orders WHERE number = ?) AND (SELECT status FROM orders WHERE number = ?) = ?",
      [1, 1, "AB-1", "AB-1", "new"]],
    ["syncVariants NOT EXISTS",
      `DELETE FROM variants WHERE product_id = ?1 AND sku NOT IN (SELECT value FROM json_each(?2))
         AND NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.variant_id = variants.id)
         AND NOT EXISTS (SELECT 1 FROM stock st WHERE st.variant_id = variants.id AND st.qty > 0)`, [26, "[]"]],
    ["admin products list photos",
      `SELECT p.id, (SELECT r2_key FROM photos WHERE product_id = p.id ORDER BY sort, id LIMIT 1),
              (SELECT COUNT(*) FROM photos WHERE product_id = p.id) FROM products p ORDER BY p.id DESC`, []],
    ["product detail photos", "SELECT id, r2_key, color, sort FROM photos WHERE product_id = ? ORDER BY sort, id", [26]],
    ["/data.js photos", "SELECT product_id, r2_key, color FROM photos ORDER BY product_id, sort, id", []],
    ["open-order reservation", `SELECT ${RESERVED_SQL("v.id", "?1")} FROM variants v WHERE v.id = ?2`, [A, 1]],
    ["shelf-count write (reservation per row)",
      `INSERT INTO stock (variant_id, store_id, qty) SELECT v.id, ?1, MAX(0, CAST(j.value ->> '$.qty' AS INTEGER) - ${RESERVED_SQL("v.id", "?1")})
         FROM json_each(?2) j JOIN variants v ON lower(v.sku) = lower(j.value ->> '$.sku') AND v.hidden = 0 WHERE true
       ON CONFLICT(variant_id, store_id) DO UPDATE SET qty = excluded.qty`, [A, '[{"sku":"26-white-38","qty":1}]']],
    ["import SKU match (case-insensitive)",
      "SELECT j.value AS sku FROM json_each(?) j LEFT JOIN variants v ON lower(v.sku) = lower(j.value) AND v.hidden = 0 WHERE v.id IS NULL", ['["26-white-38"]']],
    ["order abuse limits (IP bucket, open orders per phone)",
      `SELECT (SELECT COUNT(*) FROM order_attempts WHERE ip = ?1 AND at > ?2),
              (SELECT COUNT(*) FROM orders WHERE phone = ?3 AND status IN ('new','awaiting_payment'))`, ["192.0.2.1", 0, "+213559860705"]],
    ["order line lookup (json_each)",
      `SELECT CAST(j.key AS INTEGER) AS i, v.id, p.price FROM json_each(?1) j
         JOIN variants v ON v.product_id = j.value ->> '$.productId' AND v.color = j.value ->> '$.color' AND v.size = j.value ->> '$.size' AND v.hidden = 0
         JOIN products p ON p.id = v.product_id AND p.status = 'published'`, ['[{"productId":26,"color":"white","size":38}]']],
    ["admin stock grid (one product)",
      `SELECT v.sku FROM variants v JOIN products p ON p.id = v.product_id LEFT JOIN stock st ON st.variant_id = v.id AND st.store_id = ?1
        WHERE v.hidden = 0 AND v.product_id = ?2 ORDER BY v.product_id, v.color, v.size`, [A, 26]],
  ];
  for (const [name, sql, binds] of cases)
    it(name, async () => {
      const p = await plan(sql, ...binds);
      expect(p, p).not.toMatch(BAD);
      expect(p, p).not.toMatch(/\bSCAN (v|variants)\b(?! USING)/);
    });

  it("/data.js photos need no sort step", async () => {
    expect(await plan("SELECT product_id, r2_key, color FROM photos ORDER BY product_id, sort, id")).not.toMatch(/TEMP B-TREE/);
  });
});
