import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { loginAs } from "./helpers";

const A = "mamlakat-asaka";
let owner: string, mgrA: string, mgrB: string, uploader: string;
const call = (cookie: string | undefined, body: unknown) =>
  SELF.fetch("https://shop.test/admin/api/import/stock", {
    method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body),
  });
const qtyOf = async (sku: string, store = A) =>
  (await env.DB.prepare("SELECT st.qty FROM stock st JOIN variants v ON v.id = st.variant_id WHERE v.sku = ? AND st.store_id = ?").bind(sku, store).first<{ qty: number }>())?.qty;

beforeEach(async () => {
  await env.DB.prepare("INSERT OR IGNORE INTO stores (id,name_ar,name_fr,wilaya,kind,sells_online,active) VALUES ('store-b','ب','Store B',16,'retail',1,1)").run();
  await env.DB.prepare("DELETE FROM products WHERE slug = 'imp-test'").run();
  const p = await env.DB.prepare(
    "INSERT INTO products (slug,brand,name_ar,name_fr,cat,type,origin,price,status) VALUES ('imp-test','abdellis','ا','Imp','men','sneaker','local',1000,'draft') RETURNING id",
  ).first<{ id: number }>();
  for (const [sku, hidden] of [["IMP-1", 0], ["IMP-2", 0], ["IMP-3", 0], ["IMP-H", 1]] as const)
    await env.DB.prepare("INSERT INTO variants (product_id,color,size,sku,hidden) VALUES (?,?,?,?,?)").bind(p!.id, "w", 40, sku, hidden).run();
  await env.DB.prepare("INSERT INTO stock (variant_id,store_id,qty) SELECT id,?,5 FROM variants WHERE product_id=?").bind(A, p!.id).run();
  owner = await loginAs("owner");
  mgrA = await loginAs("manager", A);
  mgrB = await loginAs("manager", "store-b");
  uploader = await loginAs("uploader");
});

describe("stock import", () => {
  it("imports good rows, skips unknown/blank/bad qty with line numbers", async () => {
    const res = await call(owner, {
      storeId: A, dryRun: false,
      rows: [
        { line: 2, sku: "IMP-1", qty: 10 },
        { line: 3, sku: " imp-2 ", qty: " 7 " },
        { line: 4, sku: "IMP-3", qty: "0" },
        { line: 5, sku: "NOPE", qty: 1 },
        { line: 6, sku: "  ", qty: 1 },
        { line: 7, sku: "IMP-1x", qty: -2 },
        { line: 8, sku: "IMP-3y", qty: "abc" },
      ],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      updated: 3,
      skipped: [
        { line: 5, sku: "NOPE", reason: "unknown_sku" },
        { line: 6, sku: "", reason: "blank" },
        { line: 7, sku: "IMP-1x", reason: "bad_qty" },
        { line: 8, sku: "IMP-3y", reason: "bad_qty" },
      ],
    });
    expect([await qtyOf("IMP-1"), await qtyOf("IMP-2"), await qtyOf("IMP-3")]).toEqual([10, 7, 0]);
  });

  it("dryRun reports the same but writes nothing", async () => {
    const res = await call(owner, { storeId: A, dryRun: true, rows: [{ line: 1, sku: "IMP-1", qty: 99 }, { line: 2, sku: "X", qty: 1 }] });
    expect(await res.json()).toEqual({ updated: 1, skipped: [{ line: 2, sku: "X", reason: "unknown_sku" }] });
    expect(await qtyOf("IMP-1")).toBe(5);
  });

  it("qty rules: digits strings and integer numbers only, max 99999", async () => {
    const bad = ["12.0", "1.5", "", "1e3", "-1", 1.5, 100000, "100000", null, true];
    const res = await call(owner, { storeId: A, dryRun: true, rows: bad.map((qty, i) => ({ line: i + 1, sku: "IMP-1", qty })) });
    const body = (await res.json()) as any;
    expect(body.updated).toBe(0);
    expect(body.skipped.map((s: any) => s.reason)).toEqual(bad.map(() => "bad_qty"));
  });

  it("hidden variants are unknown; duplicates: last row wins (case-insensitive)", async () => {
    const res = await call(owner, {
      storeId: A, dryRun: false,
      rows: [{ line: 1, sku: "IMP-H", qty: 1 }, { line: 2, sku: "IMP-1", qty: 11 }, { line: 3, sku: "imp-1", qty: 12 }],
    });
    expect(await res.json()).toEqual({
      updated: 1,
      skipped: [{ line: 1, sku: "IMP-H", reason: "unknown_sku" }, { line: 2, sku: "IMP-1", reason: "duplicate" }],
    });
    expect(await qtyOf("IMP-1")).toBe(12);
    expect(await qtyOf("IMP-H")).toBe(5);
  });

  it("leaves variants not in the file untouched; creates missing stock rows", async () => {
    await env.DB.prepare("DELETE FROM stock WHERE store_id = ? AND variant_id IN (SELECT id FROM variants WHERE sku='IMP-2')").bind(A).run();
    await call(owner, { storeId: A, dryRun: false, rows: [{ line: 1, sku: "IMP-2", qty: 4 }] });
    expect(await qtyOf("IMP-2")).toBe(4);
    expect(await qtyOf("IMP-1")).toBe(5);
  });

  it("permissions, store existence, limits", async () => {
    const rows = [{ line: 1, sku: "IMP-1", qty: 1 }];
    expect((await call(undefined, { storeId: A, dryRun: true, rows })).status).toBe(401);
    expect((await call(mgrB, { storeId: A, dryRun: false, rows })).status).toBe(403);
    expect(await qtyOf("IMP-1")).toBe(5);
    expect((await call(mgrA, { storeId: A, dryRun: false, rows })).status).toBe(200);
    expect((await call(uploader, { storeId: A, dryRun: true, rows })).status).toBe(200);
    expect((await call(owner, { storeId: "nope", dryRun: true, rows })).status).toBe(404);
    expect((await call(owner, { storeId: A, rows })).status).toBe(400);
    const many = Array.from({ length: 5001 }, (_, i) => ({ line: i + 1, sku: "IMP-1", qty: 1 }));
    const r = await call(owner, { storeId: A, dryRun: true, rows: many });
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "too_many_rows" });
  });

  it("handles 5000 rows in one request", async () => {
    const rows = Array.from({ length: 5000 }, (_, i) => ({ line: i + 1, sku: i % 2 ? "IMP-1" : "IMP-2", qty: i }));
    const r = await call(owner, { storeId: A, dryRun: false, rows });
    const b = (await r.json()) as any;
    expect(b.updated).toBe(2);
    expect(b.skipped).toHaveLength(4998);
    expect(await qtyOf("IMP-1")).toBe(4999);
    expect(await qtyOf("IMP-2")).toBe(4998);
  });
});
