import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { loginAs } from "./helpers";

// End to end through the real routes: storefront POST /api/orders, admin login, admin status changes.
const A = "mamlakat-asaka";
let owner: string;
let n = 0;

const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  SELF.fetch("https://shop.test" + path, {
    method,
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.50", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const qty = async (size = 38) =>
  (await env.DB.prepare("SELECT st.qty FROM stock st JOIN variants v ON v.id = st.variant_id WHERE v.sku = ? AND st.store_id = ?")
    .bind(`26-white-${size}`, A).first<{ qty: number }>())!.qty;
const place = async (items: { size: number; qty: number }[], payment = "cod") => {
  const r = await call("POST", "/api/orders", undefined, {
    items: items.map((i) => ({ productId: 26, color: "white", size: i.size, qty: i.qty })),
    name: "E2E Test", phone: "0663" + String(++n).padStart(6, "0"), wilaya: 16, commune: "Bab Ezzouar",
    address: "12 rue des Oliviers", delivery: "home", payment, lang: "fr",
  });
  expect(r.status).toBe(201);
  return ((await r.json()) as any).number as string;
};
const to = (no: string, status: string) => call("POST", `/admin/api/orders/${no}/status`, owner, { to: status });
const detail = async (no: string) => (await (await call("GET", `/admin/api/orders/${no}`, owner)).json()) as any;

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM orders").run();
  await env.DB.prepare("DELETE FROM order_attempts").run();
  await env.DB.prepare("UPDATE products SET status = 'published' WHERE id = 26").run();
  await env.DB.prepare("UPDATE stock SET qty = 0").run();
  await env.DB.prepare("UPDATE stock SET qty = 5 WHERE store_id = ? AND variant_id IN (SELECT id FROM variants WHERE sku IN ('26-white-38', '26-white-39'))").bind(A).run();
  owner = await loginAs("owner");
});

describe("storefront order -> admin", () => {
  it("cancel restores the stock exactly once", async () => {
    const no = await place([{ size: 38, qty: 2 }, { size: 39, qty: 1 }]);
    expect([await qty(38), await qty(39)]).toEqual([3, 4]);
    const d = await detail(no);
    expect(d).toMatchObject({ number: no, status: "new", storeId: A });
    expect(d.items).toHaveLength(2);

    const r = await to(no, "cancelled");
    expect(r.status).toBe(200);
    expect([await qty(38), await qty(39)]).toEqual([5, 5]);
    // A second cancel (double tap, stale tab) is refused and restores nothing.
    const again = await to(no, "cancelled");
    expect(again.status).toBe(400);
    expect(await again.json()).toEqual({ error: "invalid_transition" });
    expect([await qty(38), await qty(39)]).toEqual([5, 5]);
    // Nor can a cancelled order come back to life and be cancelled again.
    expect((await to(no, "confirmed")).status).toBe(400);
    expect([await qty(38), await qty(39)]).toEqual([5, 5]);
    expect((await detail(no)).events.map((e: any) => e.to)).toEqual(["new", "cancelled"]);
  });

  it("confirmed -> shipped -> delivered -> returned restores once, at the return", async () => {
    const no = await place([{ size: 38, qty: 2 }]);
    expect(await qty()).toBe(3);
    for (const s of ["confirmed", "shipped", "delivered"]) {
      expect((await to(no, s)).status, s).toBe(200);
      expect(await qty(), s).toBe(3);
    }
    expect((await to(no, "returned")).status).toBe(200);
    expect(await qty()).toBe(5);
    expect((await to(no, "returned")).status).toBe(400);
    expect((await to(no, "cancelled")).status).toBe(400);
    expect(await qty()).toBe(5);
    expect((await detail(no)).events.map((e: any) => e.to)).toEqual(["new", "confirmed", "shipped", "delivered", "returned"]);
  });

  it("CCP order: payment received -> confirmed, then cancel restores once", async () => {
    await env.DB.prepare("UPDATE settings SET value = ? WHERE key = 'ccp'").bind('{"enabled":true,"holder":"A","account":"1234567","key":"89","rip":"00799999123456789012"}').run();
    const no = await place([{ size: 38, qty: 1 }], "ccp");
    expect(await qty()).toBe(4);
    expect((await call("POST", `/admin/api/orders/${no}/paid`, owner)).status).toBe(200);
    expect((await detail(no)).status).toBe("confirmed");
    expect((await to(no, "cancelled")).status).toBe(200);
    expect((await to(no, "cancelled")).status).toBe(400);
    expect(await qty()).toBe(5);
  });
});
