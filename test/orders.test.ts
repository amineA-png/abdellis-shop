import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

const vid = async (color = "white", size = 38) =>
  (await env.DB.prepare("SELECT v.id FROM variants v WHERE v.product_id=26 AND v.color=? AND v.size=?").bind(color, size).first<{ id: number }>())!.id;
const setStock = async (qty: number, color = "white", size = 38, store = "mamlakat-asaka") =>
  env.DB.prepare("UPDATE stock SET qty=? WHERE variant_id=? AND store_id=?").bind(qty, await vid(color, size), store).run();
const qty = async (color = "white", size = 38) =>
  (await env.DB.prepare("SELECT qty FROM stock WHERE variant_id=? AND store_id='mamlakat-asaka'").bind(await vid(color, size)).first<{ qty: number }>())!.qty;
const count = async () => (await env.DB.prepare("SELECT COUNT(*) c FROM orders").first<{ c: number }>())!.c;

const body = (over: any = {}) => ({
  items: [{ productId: 26, color: "white", size: 38, qty: 1 }],
  name: "Amine Test", phone: "0559860705", wilaya: 16, commune: "Bab Ezzouar", address: "12 rue des Oliviers",
  delivery: "home", payment: "cod", lang: "fr", ...over,
});
const post = (b: any) =>
  SELF.fetch("https://shop.test/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const order = async (no: string) => env.DB.prepare("SELECT * FROM orders WHERE number=?").bind(no).first<any>();

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM orders").run();
  await env.DB.prepare("UPDATE stock SET qty=0").run();
  await env.DB.prepare("UPDATE products SET status='published' WHERE id=26").run();
  await setStock(3);
});

describe("POST /api/orders", () => {
  it("creates a COD order and reserves stock", async () => {
    const res = await post(body());
    expect(res.status).toBe(201);
    const j: any = await res.json();
    expect(j).toMatchObject({ total: 6500, status: "new", payment: "cod" });
    expect(j.number).toMatch(/^AB-\d{6}-\d{4}$/);
    expect(await qty()).toBe(2);
    const o = await order(j.number);
    expect(o).toMatchObject({ status: "new", fee: 600, total: 6500, subtotal: 5900, phone: "+213559860705", store_id: "mamlakat-asaka", source: "web", lang: "fr" });
    const items = (await env.DB.prepare("SELECT * FROM order_items WHERE order_id=?").bind(o.id).all<any>()).results;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ qty: 1, unit_price: 5900, color: "white", size: 38, product_id: 26 });
    const ev = (await env.DB.prepare("SELECT * FROM order_events WHERE order_id=?").bind(o.id).all<any>()).results;
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ from_status: null, to_status: "new" });
  });

  it("free delivery above threshold", async () => {
    const j: any = await (await post(body({ items: [{ productId: 26, color: "white", size: 38, qty: 2 }] }))).json();
    const o = await order(j.number);
    expect(o).toMatchObject({ fee: 0, total: 11800 });
  });

  it("ignores client prices", async () => {
    const res = await post(body({ unit_price: 1, total: 1, items: [{ productId: 26, color: "white", size: 38, qty: 1, unit_price: 1 }] }));
    expect(res.status).toBe(201);
    expect(((await res.json()) as any).total).toBe(6500);
  });

  it("merges duplicate lines", async () => {
    const it1 = { productId: 26, color: "white", size: 38, qty: 1 };
    const j: any = await (await post(body({ items: [it1, it1] }))).json();
    const o = await order(j.number);
    expect(o.subtotal).toBe(11800);
    expect(await qty()).toBe(1);
    expect((await env.DB.prepare("SELECT COUNT(*) c FROM order_items WHERE order_id=?").bind(o.id).first<any>()).c).toBe(1);
  });

  it("409 when over stock, nothing changes", async () => {
    const res = await post(body({ items: [{ productId: 26, color: "white", size: 38, qty: 4 }] }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "out_of_stock", items: [{ productId: 26, color: "white", size: 38, available: 3 }] });
    expect(await qty()).toBe(3);
    expect(await count()).toBe(0);
  });

  it("409 multi-line rolls back the lines that fit", async () => {
    await setStock(5, "black", 38);
    const res = await post(body({ items: [{ productId: 26, color: "black", size: 38, qty: 2 }, { productId: 26, color: "white", size: 38, qty: 9 }] }));
    expect(res.status).toBe(409);
    expect(await qty("black", 38)).toBe(5);
    expect(await qty()).toBe(3);
    expect(await count()).toBe(0);
  });

  it("concurrency: stock 1, two orders -> one 201, one 409", async () => {
    await setStock(1);
    const rs = await Promise.all([post(body()), post(body({ phone: "0661234567" }))]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await qty()).toBe(0);
    expect(await count()).toBe(1);
  });

  it("ccp/baridimob -> awaiting_payment; edahabia/card rejected", async () => {
    const j: any = await (await post(body({ payment: "ccp" }))).json();
    expect(j.status).toBe("awaiting_payment");
    expect((await order(j.number)).status).toBe("awaiting_payment");
    expect(((await (await post(body({ payment: "baridimob" }))).json()) as any).status).toBe("awaiting_payment");
    for (const p of ["edahabia", "card"]) {
      const res = await post(body({ payment: p }));
      expect(res.status).toBe(400);
      expect(((await res.json()) as any).fields).toContain("payment");
    }
  });

  it("whatsapp payment implies whatsapp source", async () => {
    const j: any = await (await post(body({ payment: "whatsapp" }))).json();
    expect(await order(j.number)).toMatchObject({ source: "whatsapp", status: "new" });
  });

  it("pickup is free in an active store, rejected for an inactive one", async () => {
    const res = await post(body({ delivery: "pickup", pickupStore: "mamlakat-asaka", address: undefined }));
    expect(res.status).toBe(201);
    const o = await order(((await res.json()) as any).number);
    expect(o).toMatchObject({ fee: 0, total: 5900, pickup_store: "mamlakat-asaka", store_id: "mamlakat-asaka" });
    const bad = await post(body({ delivery: "pickup", pickupStore: "bba-wholesale" }));
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as any).fields).toContain("pickupStore");
    expect((await post(body({ delivery: "pickup" }))).status).toBe(400);
  });

  it("validation", async () => {
    const f = async (b: any) => { const r = await post(b); expect(r.status).toBe(400); return ((await r.json()) as any).fields as string[]; };
    expect(await f(body({ phone: "12345" }))).toContain("phone");
    expect(await f(body({ phone: "0212345678" }))).toContain("phone");
    expect(await f(body({ wilaya: 70 }))).toContain("wilaya");
    expect(await f(body({ name: " a " }))).toContain("name");
    expect(await f(body({ commune: "x" }))).toContain("commune");
    expect(await f(body({ address: "abc" }))).toContain("address");
    expect(await f(body({ items: [] }))).toContain("items");
    expect(await f(body({ items: [{ productId: 26, color: "white", size: 38, qty: 10 }] }))).toContain("items");
    expect(await f(body({ items: [{ productId: 26, color: "pink", size: 38, qty: 1 }] }))).toContain("items");
    expect(await f(body({ delivery: "air" }))).toContain("delivery");
    expect(await f(body({ lang: "de" }))).toContain("lang");
    const r = await SELF.fetch("https://shop.test/api/orders", { method: "POST", body: "nope" });
    expect(r.status).toBe(400);
    await env.DB.prepare("UPDATE products SET status='draft' WHERE id=26").run();
    expect(await f(body())).toContain("items");
    expect(await count()).toBe(0);
  });

  it("variant with no stock row in the chosen store is out of stock", async () => {
    await env.DB.prepare("DELETE FROM stock WHERE variant_id=? AND store_id='mamlakat-asaka'").bind(await vid()).run();
    const res = await post(body());
    expect(res.status).toBe(409);
    expect(await count()).toBe(0);
    await env.DB.prepare("INSERT INTO stock (variant_id, store_id, qty) VALUES (?, 'mamlakat-asaka', 0)").bind(await vid()).run();
  });

  it("uses the order language for item names", async () => {
    const j: any = await (await post(body({ lang: "ar" }))).json();
    const o = await order(j.number);
    const it = await env.DB.prepare("SELECT name FROM order_items WHERE order_id=?").bind(o.id).first<any>();
    expect(it.name).toBe("نواج");
  });
});
