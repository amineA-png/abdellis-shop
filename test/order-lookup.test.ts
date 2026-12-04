import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

const vid = async () => (await env.DB.prepare("SELECT id FROM variants WHERE product_id=26 AND color='white' AND size=38").first<{ id: number }>())!.id;
const body = (over: any = {}) => ({
  items: [{ productId: 26, color: "white", size: 38, qty: 1 }],
  name: "Amine Test", phone: "0559860705", wilaya: 16, commune: "Bab Ezzouar", address: "12 rue des Oliviers",
  delivery: "home", payment: "ccp", lang: "fr", ...over,
});
const place = async (over: any = {}): Promise<string> => {
  const r = await SELF.fetch("https://shop.test/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body(over)) });
  expect(r.status).toBe(201);
  return ((await r.json()) as any).number;
};
const get = (no: string, phone: string, ip?: string) =>
  SELF.fetch(`https://shop.test/api/orders/${no}?phone=${encodeURIComponent(phone)}`, { headers: ip ? { "cf-connecting-ip": ip } : {} });

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const upload = (no: string, phone: string, bytes: Uint8Array, type = "image/jpeg", name = "r.jpg", ip?: string) => {
  const fd = new FormData();
  fd.append("file", new File([bytes], name, { type }));
  return SELF.fetch(`https://shop.test/api/orders/${no}/receipt?phone=${encodeURIComponent(phone)}`, { method: "POST", body: fd, headers: ip ? { "cf-connecting-ip": ip } : {} });
};

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM orders").run();
  await env.DB.prepare("DELETE FROM lookup_attempts").run();
  await env.DB.prepare("DELETE FROM order_attempts").run();
  await env.DB.prepare("UPDATE stock SET qty=0").run();
  await env.DB.prepare("UPDATE products SET status='published' WHERE id=26").run();
  await env.DB.prepare("UPDATE stock SET qty=50 WHERE variant_id=? AND store_id='mamlakat-asaka'").bind(await vid()).run();
  await env.DB.prepare("UPDATE settings SET value=? WHERE key='ccp'").bind('{"enabled":true,"holder":"ABDELLIS","account":"1234567","key":"89","rip":"00799999123456789"}').run();
  await env.DB.prepare("INSERT OR REPLACE INTO settings (key,value) VALUES ('baridimob', ?)").bind('{"enabled":true,"rip":"00799999000111222333"}').run();
});

describe("GET /api/orders/:number", () => {
  it("wrong phone and unknown number give the identical 404", async () => {
    const no = await place();
    const a = await get(no, "0661000000");
    const b = await get("AB-000000-0000", "0559860705");
    expect(a.status).toBe(404);
    expect(b.status).toBe(404);
    expect(await a.text()).toBe(await b.text());
  });

  it("right phone (any format) returns exactly the allowed fields, no address or phone", async () => {
    const no = await place();
    const res = await get(no, "+213 559-86-07-05");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const j: any = await res.json();
    expect(Object.keys(j).sort()).toEqual(["baridimob", "ccp", "createdAt", "delivery", "items", "number", "payment", "status", "total", "wilaya"].filter((k) => k !== "baridimob").sort());
    expect(j).toMatchObject({ number: no, status: "awaiting_payment", payment: "ccp", delivery: "home", wilaya: 16, total: 6500 });
    expect(j.ccp).toEqual({ holder: "ABDELLIS", account: "1234567", key: "89", rip: "00799999123456789" });
    expect(j.items).toEqual([{ name: expect.any(String), color: "white", size: 38, qty: 1, unitPrice: 5900 }]);
    const s = JSON.stringify(j);
    expect(s).not.toContain("Oliviers");
    expect(s).not.toContain("559860705");
    expect(s).not.toContain("Amine");
  });

  it("baridimob details only while awaiting_payment; cod has none; pickup carries store", async () => {
    const bm = await place({ payment: "baridimob" });
    const j: any = await (await get(bm, "0559860705")).json();
    expect(j.baridimob).toEqual({ rip: "00799999000111222333" });
    expect(j.ccp).toBeUndefined();
    await env.DB.prepare("UPDATE orders SET status='confirmed' WHERE number=?").bind(bm).run();
    const j2: any = await (await get(bm, "0559860705")).json();
    expect(j2.baridimob).toBeUndefined();
    const cod = await place({ payment: "cod" });
    const j3: any = await (await get(cod, "0559860705")).json();
    expect(j3.ccp).toBeUndefined();
    expect(j3.baridimob).toBeUndefined();
    const pk = await place({ payment: "cod", delivery: "pickup", pickupStore: "mamlakat-asaka", address: undefined });
    const j4: any = await (await get(pk, "0559860705")).json();
    expect(j4.delivery).toBe("pickup");
    expect(typeof j4.pickupStore).toBe("string");
  });
});

describe("POST /api/orders/:number/receipt", () => {
  it("stores the receipt (204) and sets receipt_key + contentType", async () => {
    const no = await place();
    const res = await upload(no, "0559860705", JPEG);
    expect(res.status).toBe(204);
    const o = await env.DB.prepare("SELECT receipt_key FROM orders WHERE number=?").bind(no).first<any>();
    expect(o.receipt_key).toMatch(new RegExp(`^receipts/${no}/[0-9a-f-]{36}\\.jpg$`));
    const obj = await env.PHOTOS.get(o.receipt_key);
    expect(obj!.httpMetadata?.contentType).toBe("image/jpeg");
  });

  it("second upload replaces the first and deletes the old object", async () => {
    const no = await place();
    await upload(no, "0559860705", JPEG);
    const k1 = (await env.DB.prepare("SELECT receipt_key k FROM orders WHERE number=?").bind(no).first<any>()).k;
    expect((await upload(no, "0559860705", PNG, "image/png", "r.png")).status).toBe(204);
    const k2 = (await env.DB.prepare("SELECT receipt_key k FROM orders WHERE number=?").bind(no).first<any>()).k;
    expect(k2).not.toBe(k1);
    expect(k2.endsWith(".png")).toBe(true);
    expect(await env.PHOTOS.get(k1)).toBeNull();
    expect(await env.PHOTOS.get(k2)).not.toBeNull();
  });

  it("409 when the order is no longer awaiting payment", async () => {
    const no = await place();
    await env.DB.prepare("UPDATE orders SET status='confirmed' WHERE number=?").bind(no).run();
    expect((await upload(no, "0559860705", JPEG)).status).toBe(409);
  });

  it("404 for wrong phone and unknown number (same body)", async () => {
    const no = await place();
    const a = await upload(no, "0661000000", JPEG);
    const b = await upload("AB-000000-0000", "0559860705", JPEG);
    expect(a.status).toBe(404);
    expect(b.status).toBe(404);
    expect(await a.text()).toBe(await b.text());
  });

  it("415 for wrong declared type, bad magic bytes, or non-image; 413 over 5 MB", async () => {
    const no = await place();
    expect((await upload(no, "0559860705", JPEG, "application/pdf", "r.pdf")).status).toBe(415);
    expect((await upload(no, "0559860705", new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), "image/jpeg")).status).toBe(415);
    expect((await upload(no, "0559860705", PNG, "image/jpeg")).status).toBe(415);
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(JPEG);
    expect((await upload(no, "0559860705", big)).status).toBe(413);
    const heic = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0]);
    expect((await upload(no, "0559860705", heic, "image/heic", "r.heic")).status).toBe(204);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0, 0]);
    expect((await upload(no, "0559860705", webp, "image/webp", "r.webp")).status).toBe(204);
    const row = await env.DB.prepare("SELECT receipt_key k FROM orders WHERE number=?").bind(no).first<any>();
    expect(row.k.endsWith(".webp")).toBe(true);
  });
});

describe("per-IP brute-force guard", () => {
  it("allows 30 lookups+uploads per IP, then 429; other IPs unaffected", async () => {
    const no = await place();
    for (let i = 0; i < 29; i++) expect((await get(no, "0661000000", "9.9.9.9")).status).toBe(404);
    expect((await upload(no, "0559860705", JPEG, "image/jpeg", "r.jpg", "9.9.9.9")).status).toBe(204); // 30th
    expect((await get(no, "0559860705", "9.9.9.9")).status).toBe(429);
    expect((await upload(no, "0559860705", JPEG, "image/jpeg", "r.jpg", "9.9.9.9")).status).toBe(429);
    expect((await get(no, "0559860705", "8.8.8.8")).status).toBe(200);
  });
});
