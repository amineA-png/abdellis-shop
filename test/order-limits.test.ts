import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { ipBucket } from "../src/lib/ip";

const A = "mamlakat-asaka";
let seq = 0;
const nextPhone = () => "0662" + String(++seq).padStart(6, "0");
const body = (over: any = {}) => ({
  items: [{ productId: 26, color: "white", size: 38, qty: 1 }],
  name: "Limit Test", phone: nextPhone(), wilaya: 16, commune: "Bab Ezzouar", address: "12 rue des Oliviers",
  delivery: "home", payment: "cod", lang: "fr", ...over,
});
const post = (b: any, ip = "198.51.100.7") =>
  SELF.fetch("https://shop.test/api/orders", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: JSON.stringify(b) });
const lookup = (ip: string) => SELF.fetch("https://shop.test/api/orders/AB-000000-0000?phone=0559860705", { headers: { "cf-connecting-ip": ip } });
const setting = (key: string, value: unknown) =>
  env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, JSON.stringify(value)).run();

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM orders").run();
  await env.DB.prepare("DELETE FROM order_attempts").run();
  await env.DB.prepare("DELETE FROM lookup_attempts").run();
  await env.DB.prepare("UPDATE products SET status = 'published' WHERE id = 26").run();
  await env.DB.prepare("UPDATE stock SET qty = 0").run();
  await env.DB.prepare("UPDATE stock SET qty = 100 WHERE store_id = ? AND variant_id = (SELECT id FROM variants WHERE sku = '26-white-38')").bind(A).run();
});

describe("ipBucket", () => {
  it("keeps IPv4, cuts IPv6 to its /64", () => {
    expect(ipBucket("203.0.113.9")).toBe("203.0.113.9");
    expect(ipBucket(" 203.0.113.9 ")).toBe("203.0.113.9");
    expect(ipBucket("2001:db8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(ipBucket("2001:0DB8:0001:0002:abcd:ef01:2345:6789")).toBe("2001:db8:1:2::/64");
    expect(ipBucket("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipBucket("::1")).toBe("0:0:0:0::/64");
    expect(ipBucket("::ffff:192.0.2.1")).toBe("192.0.2.1");
    expect(ipBucket("1::2:3:4:5:1.2.3.4")).toBe("1:0:2:3::/64");
    expect(ipBucket("")).toBe("unknown");
    expect(ipBucket(undefined)).toBe("unknown");
  });
});

describe("order abuse limits", () => {
  it("refuses the 21st order from one IP within the hour; other IPs unaffected", async () => {
    for (let i = 0; i < 20; i++) expect((await post(body())).status, `order ${i + 1}`).toBe(201);
    const r = await post(body());
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: "too_many_orders" });
    expect((await post(body(), "198.51.100.8")).status).toBe(201);
    // An hour later the slots are free again.
    await env.DB.prepare("UPDATE order_attempts SET at = at - 3600001").run();
    expect((await post(body())).status).toBe(201);
  });

  it("two IPv6 addresses in the same /64 share a bucket", async () => {
    for (let i = 0; i < 20; i++) expect((await post(body(), i % 2 ? "2001:db8:1:2::1" : "2001:db8:1:2:ffff:0:0:9")).status).toBe(201);
    expect((await post(body(), "2001:db8:1:2:abcd::77")).status).toBe(429);
    expect((await post(body(), "2001:db8:1:3::1")).status).toBe(201);
  });

  it("failed attempts (out of stock, invalid) do not use up the IP's orders", async () => {
    for (let i = 0; i < 25; i++) expect((await post(body({ items: [{ productId: 26, color: "white", size: 38, qty: 9 }], name: "x" }))).status).toBe(400);
    await env.DB.prepare("UPDATE stock SET qty = 0").run();
    for (let i = 0; i < 25; i++) expect((await post(body())).status).toBe(409);
    expect((await env.DB.prepare("SELECT COUNT(*) c FROM order_attempts").first<{ c: number }>())!.c).toBe(0);
  });

  it("refuses a 4th open order (new / awaiting payment) for the same phone", async () => {
    await setting("ccp", { enabled: true, holder: "A", account: "1234567", key: "12", rip: "00799999123456789012" });
    const phone = "0559860705";
    const nos: string[] = [];
    for (const payment of ["cod", "ccp", "cod"]) {
      const r = await post(body({ phone, payment }));
      expect(r.status).toBe(201);
      nos.push(((await r.json()) as any).number);
    }
    const r4 = await post(body({ phone: "+213 559 86 07 05" }));
    expect(r4.status).toBe(429);
    expect(await r4.json()).toEqual({ error: "too_many_orders" });
    // Once one is confirmed (the shop called the customer), a new order is accepted again.
    await env.DB.prepare("UPDATE orders SET status = 'confirmed' WHERE number = ?").bind(nos[0]).run();
    expect((await post(body({ phone }))).status).toBe(201);
    expect((await post(body({ phone }))).status).toBe(429);
  });

  it("text fields over their maximum are a 400", async () => {
    const f = async (over: any) => {
      const r = await post(body(over));
      expect(r.status).toBe(400);
      return ((await r.json()) as any).fields as string[];
    };
    expect(await f({ name: "N".repeat(81) })).toContain("name");
    expect(await f({ commune: "C".repeat(81) })).toContain("commune");
    expect(await f({ address: "A".repeat(301) })).toContain("address");
    expect(await f({ note: "n".repeat(501) })).toContain("note");
    expect((await post(body({ name: "N".repeat(80), commune: "C".repeat(80), address: "A".repeat(300), note: "n".repeat(500) }))).status).toBe(201);
  });

  it("the lookup / receipt limiter also keys IPv6 by /64", async () => {
    for (let i = 0; i < 30; i++) expect((await lookup(`2001:db8:9:9::${(i + 1).toString(16)}`)).status).toBe(404);
    expect((await lookup("2001:db8:9:9:1234::1")).status).toBe(429);
    expect((await lookup("2001:db8:9:a::1")).status).toBe(404);
  });
});

describe("disabled payment methods", () => {
  it("rejects ccp / baridimob unless enabled in settings", async () => {
    await setting("ccp", { enabled: false, holder: "", account: "", key: "", rip: "" });
    await env.DB.prepare("DELETE FROM settings WHERE key = 'baridimob'").run();
    for (const payment of ["ccp", "baridimob"]) {
      const r = await post(body({ payment }));
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ error: "payment_unavailable" });
    }
    await setting("baridimob", { enabled: false, rip: "00799999000111222333" });
    expect((await post(body({ payment: "baridimob" }))).status).toBe(400);
    await setting("ccp", { enabled: true, holder: "A", account: "1234567", key: "12", rip: "00799999123456789012" });
    await setting("baridimob", { enabled: true, rip: "00799999000111222333" });
    expect((await post(body({ payment: "ccp" }))).status).toBe(201);
    expect((await post(body({ payment: "baridimob" }))).status).toBe(201);
    expect((await post(body({ payment: "cod" }))).status).toBe(201);
    expect((await post(body({ payment: "whatsapp" }))).status).toBe(201);
    expect((await env.DB.prepare("SELECT COUNT(*) c FROM orders").first<{ c: number }>())!.c).toBe(4);
  });
});
