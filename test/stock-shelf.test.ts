import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { loginAs } from "./helpers";

// Staff type the physical shelf count; stock.qty stays "available online" = shelf - pairs held by open orders.
const A = "mamlakat-asaka";
const SKU = "26-white-38";
let owner: string;
let phoneSeq = 0;

const call = (method: string, path: string, cookie?: string, body?: unknown, ip = "10.0.0.1") =>
  SELF.fetch("https://shop.test" + path, {
    method,
    headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const qty = async (store = A) =>
  (await env.DB.prepare("SELECT st.qty FROM stock st JOIN variants v ON v.id = st.variant_id WHERE v.sku = ? AND st.store_id = ?").bind(SKU, store).first<{ qty: number }>())!.qty;
const setQty = (n: number, store = A) =>
  env.DB.prepare("UPDATE stock SET qty = ? WHERE store_id = ? AND variant_id = (SELECT id FROM variants WHERE sku = ?)").bind(n, store, SKU).run();
/** A real storefront order (POST /api/orders); a new phone each time so per-phone caps never interfere. */
const order = async (q: number) => {
  const phone = "0661" + String(++phoneSeq).padStart(6, "0");
  const res = await call("POST", "/api/orders", undefined, {
    items: [{ productId: 26, color: "white", size: 38, qty: q }], name: "Shelf Test", phone, wilaya: 16, commune: "Bab Ezzouar",
    address: "12 rue des Oliviers", delivery: "home", payment: "cod", lang: "fr",
  }, `10.1.0.${phoneSeq % 250}`);
  return { status: res.status, body: (await res.json()) as any };
};
const putShelf = (n: number) => call("PUT", "/admin/api/stock", owner, { storeId: A, rows: [{ sku: SKU, qty: n }] });
const importShelf = (n: number | string) =>
  call("POST", "/admin/api/import/stock", owner, { storeId: A, dryRun: false, rows: [{ line: 2, sku: SKU, qty: n }] });
const reservedOf = async () =>
  (((await (await call("GET", `/admin/api/stock?store=${A}&product=26`, owner)).json()) as any).rows as any[]).find((r) => r.sku === SKU);

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM orders").run();
  await env.DB.prepare("DELETE FROM order_attempts").run();
  await env.DB.prepare("UPDATE products SET status = 'published' WHERE id = 26").run();
  await env.DB.prepare("UPDATE stock SET qty = 0").run();
  await setQty(5);
  owner = await loginAs("owner");
});

describe("shelf count vs available stock", () => {
  it("PUT shelf 2 with one open order of 1 stores qty 1; then 2 more fail, 1 more succeeds", async () => {
    expect((await order(1)).status).toBe(201);
    expect(await qty()).toBe(4);
    expect((await putShelf(2)).status).toBe(200);
    expect(await qty()).toBe(1);
    const two = await order(2);
    expect(two.status).toBe(409);
    expect(two.body.error).toBe("out_of_stock");
    expect((await order(1)).status).toBe(201);
    expect(await qty()).toBe(0);
  });

  it("an import gives the same result", async () => {
    expect((await order(1)).status).toBe(201);
    const r = await importShelf("2");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ updated: 1, skipped: [] });
    expect(await qty()).toBe(1);
    expect((await order(2)).status).toBe(409);
    expect((await order(1)).status).toBe(201);
  });

  it("GET returns reserved per row; awaiting_payment and confirmed hold stock, shipped / cancelled / other stores do not", async () => {
    const o1 = (await order(1)).body.number;
    const o2 = (await order(2)).body.number;
    expect(await reservedOf()).toMatchObject({ sku: SKU, qty: 2, reserved: 3 });
    await env.DB.prepare("UPDATE orders SET status = 'awaiting_payment' WHERE number = ?").bind(o1).run();
    await env.DB.prepare("UPDATE orders SET status = 'confirmed' WHERE number = ?").bind(o2).run();
    expect((await reservedOf()).reserved).toBe(3);
    // Shipped: the pair has left the shelf, so it is no longer reserved.
    await env.DB.prepare("UPDATE orders SET status = 'shipped' WHERE number = ?").bind(o2).run();
    expect((await reservedOf()).reserved).toBe(1);
    expect((await putShelf(2)).status).toBe(200);
    expect(await qty()).toBe(1);
    await env.DB.prepare("UPDATE orders SET status = 'cancelled' WHERE number = ?").bind(o1).run();
    expect((await reservedOf()).reserved).toBe(0);
    expect((await putShelf(2)).status).toBe(200);
    expect(await qty()).toBe(2);
    // An open order of another store does not reduce this store's count.
    await env.DB.prepare("INSERT OR IGNORE INTO stores (id,name_ar,name_fr,wilaya,kind,sells_online,active) VALUES ('store-b','ب','Store B',16,'retail',1,1)").run();
    await env.DB.prepare("UPDATE orders SET status = 'new', store_id = 'store-b' WHERE number = ?").bind(o1).run();
    expect((await putShelf(3)).status).toBe(200);
    expect(await qty()).toBe(3);
  });

  it("re-importing the template (shelf = qty + reserved for every row of the store) changes nothing", async () => {
    await env.DB.prepare("UPDATE stock SET qty = 4 WHERE store_id = ? AND variant_id IN (SELECT id FROM variants WHERE product_id = 25)").bind(A).run();
    expect((await order(2)).status).toBe(201);
    expect((await order(1)).status).toBe(201);
    const snapshot = async () =>
      (await env.DB.prepare("SELECT variant_id, qty FROM stock WHERE store_id = ? ORDER BY variant_id").bind(A).all()).results;
    const before = await snapshot();
    const rows = (((await (await call("GET", `/admin/api/stock?store=${A}`, owner)).json()) as any).rows as any[]);
    expect(rows.find((r) => r.sku === SKU)).toMatchObject({ qty: 2, reserved: 3 });
    const r = await call("POST", "/admin/api/import/stock", owner, {
      storeId: A, dryRun: false, rows: rows.map((x, i) => ({ line: i + 2, sku: x.sku, qty: String(x.qty + x.reserved) })),
    });
    expect(r.status).toBe(200);
    expect(((await r.json()) as any).skipped).toEqual([]);
    expect(await snapshot()).toEqual(before);
  });

  it("never stores a negative quantity (shelf below reservations clips to 0)", async () => {
    expect((await order(3)).status).toBe(201);
    expect((await putShelf(1)).status).toBe(200);
    expect(await qty()).toBe(0);
    expect((await importShelf(0)).status).toBe(200);
    expect(await qty()).toBe(0);
  });
});
