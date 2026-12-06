import { SELF, env } from "cloudflare:test";
import { describe, expect, it, beforeEach } from "vitest";

async function load(): Promise<any> {
  const res = await SELF.fetch("https://shop.test/data.js");
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("text/javascript");
  expect(res.headers.get("cache-control")).toBe("public, max-age=60");
  const window: any = {};
  new Function("window", await res.text())(window);
  return window.ABDELLIS;
}
const nuage = (d: any) => d.products.find((p: any) => p.name.en === "Nuage");
const vid = async () =>
  (await env.DB.prepare("SELECT v.id FROM variants v JOIN products p ON p.id=v.product_id WHERE p.name_en='Nuage' AND v.color='white' AND v.size=38").first<{ id: number }>())!.id;

beforeEach(async () => {
  await env.DB.prepare("UPDATE stock SET qty=0").run();
  await env.DB.prepare("UPDATE stores SET sells_online=1 WHERE id='mamlakat-asaka'").run();
  await env.DB.prepare("DELETE FROM stock WHERE store_id='extra'").run();
  await env.DB.prepare("DELETE FROM stores WHERE id='extra'").run();
  await env.DB.prepare("DELETE FROM products WHERE slug='draft-x'").run();
});

describe("GET /data.js", () => {
  it("evaluates to the shape app.js reads", async () => {
    const d = await load();
    expect(d.wilayas.length).toBe(69);
    expect(d.wilayas[0].slice(0, 3)).toEqual([1, "Adrar", "أدرار"]);
    for (const w of d.wilayas) { expect(w).toHaveLength(5); expect(Number.isInteger(w[3]) && Number.isInteger(w[4])).toBe(true); }
    const row = await env.DB.prepare("SELECT fee_home, fee_desk FROM wilayas WHERE code = 1").first<any>();
    expect(d.wilayas[0].slice(3)).toEqual([row.fee_home, row.fee_desk]);
    expect(d.stores.length).toBeGreaterThan(0);
    for (const s of d.stores) expect(s.sellsOnline).toBeTypeOf("boolean");
    expect(d.config.whatsapp).toBe("213772997527");
    expect(d.config.phones).toEqual(["0772 99 75 27", "0559 86 07 05"]);
    expect(d.config.sampleNotice).toBe(false);
    expect(d.config.delivery).toMatchObject({ home: 600, desk: 400, freeFrom: 9000, exchangeDays: 7 });
    expect(d.config.delivery.far).toMatchObject({ home: 1000, desk: 700 });
    expect(d.config.delivery.far.wilayas).toContain(11);
    expect(d.config.delivery.far.wilayas).not.toContain(16);
    for (const k of ["facebook", "embedMaps", "showSamples", "showSampleStores", "samplesOrderable", "siteUrl", "orderEndpoint", "company", "payments"])
      expect(d.config).toHaveProperty(k);
    expect(d.config.payments.ccp).toHaveProperty("rip");
    expect(d.config.payments.card).toEqual({ enabled: false, url: "" });
    // Every active store, retail first: migration 0008 switched the BBA wholesale store on (it never sells online).
    expect(d.stores).toHaveLength(2);
    expect(d.stores[0]).toMatchObject({
      id: "mamlakat-asaka", kind: "retail", sample: false, phone: "0772 99 75 27", lat: 36.66955, lng: 3.09508,
      instagram: "https://www.instagram.com/mamelakate_asaka_16/",
    });
    expect(d.stores[0].city.ar).toBe("الجزائر");
    expect(d.stores[1]).toMatchObject({ id: "bba-wholesale", kind: "wholesale", sellsOnline: false });
  });

  it("lists the 5 published products with photo and zero stock", async () => {
    const d = await load();
    expect(d.products.map((p: any) => p.id)).toEqual([25, 26, 27, 28, 29]);
    const p = nuage(d);
    expect(p).toMatchObject({ cat: "women", type: "sneaker", price: 5900, was: 0, size: [36, 41], sample: false, brand: "abdellis", tag: "new" });
    expect(p.colors.sort()).toEqual(["black", "tan", "white"]);
    expect(p.img).toBe("/photos/seed/women-cloud.jpg");
    expect(p.photos).toEqual(["/photos/seed/women-cloud.jpg"]);
    expect(p.photoColors).toEqual([""]);
    expect(p.name.ar).toBe("نواج");
    expect(p.name.fr).toBeTruthy();
    expect(p.stock.white["38"]).toBe(0);
  });

  it("photoColors runs parallel to photos (colour tag per photo, '' when untagged)", async () => {
    await env.DB.prepare("DELETE FROM photos WHERE product_id = 26 AND r2_key LIKE 'products/26/%'").run();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO photos (product_id, r2_key, color, sort) VALUES (26, 'products/26/b.jpg', 'black', 2)"),
      env.DB.prepare("INSERT INTO photos (product_id, r2_key, color, sort) VALUES (26, 'products/26/t.jpg', 'tan', 1)"),
    ]);
    try {
      const p = nuage(await load());
      expect(p.photos).toEqual(["/photos/seed/women-cloud.jpg", "/photos/products/26/t.jpg", "/photos/products/26/b.jpg"]);
      expect(p.photoColors).toEqual(["", "tan", "black"]);
      expect(p.img).toBe(p.photos[0]);
    } finally {
      await env.DB.prepare("DELETE FROM photos WHERE product_id = 26 AND r2_key LIKE 'products/26/%'").run();
    }
  });

  it("omits drafts", async () => {
    await env.DB.prepare("INSERT INTO products (id, slug, brand, name_ar, name_fr, name_en, cat, type, origin, price, status) VALUES (900,'draft-x','abdellis','x','Draftshoe','Draftshoe','men','sneaker','local',100,'draft')").run();
    const d = await load();
    expect(d.products.find((p: any) => p.name.en === "Draftshoe")).toBeUndefined();
  });

  it("reflects stock and only counts online-selling stores", async () => {
    const v = await vid();
    await env.DB.prepare("UPDATE stock SET qty=3 WHERE variant_id=?").bind(v).run();
    expect(nuage(await load()).stock.white["38"]).toBe(3);

    await env.DB.prepare("INSERT INTO stores (id,name_ar,name_fr,name_en,wilaya,kind,sells_online,brand,active) VALUES ('extra','e','e','e',16,'retail',0,'abdellis',1)").run();
    await env.DB.prepare("INSERT INTO stock (variant_id, store_id, qty) VALUES (?, 'extra', 5)").bind(v).run();
    expect(nuage(await load()).stock.white["38"]).toBe(3);
    await env.DB.prepare("UPDATE stores SET sells_online=1 WHERE id='extra'").run();
    expect(nuage(await load()).stock.white["38"]).toBe(8);
  });
});

describe("GET /api/products", () => {
  it("returns product objects, filterable", async () => {
    const all: any[] = await (await SELF.fetch("https://shop.test/api/products")).json();
    expect(all).toHaveLength(5);
    const kids: any[] = await (await SELF.fetch("https://shop.test/api/products?cat=kids")).json();
    expect(kids.map((p) => p.id)).toEqual([25]);
    const none: any[] = await (await SELF.fetch("https://shop.test/api/products?brand=nope")).json();
    expect(none).toEqual([]);
  });
});

describe("GET /photos/:key", () => {
  it("falls back to the static seed image", async () => {
    const res = await SELF.fetch("https://shop.test/photos/seed/women-cloud.jpg");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/jpeg");
  });
  it("streams from R2 when present, 404 otherwise", async () => {
    await env.PHOTOS.put("products/1/1.jpg", new Uint8Array([1, 2, 3]), { httpMetadata: { contentType: "image/jpeg" } });
    const res = await SELF.fetch("https://shop.test/photos/products/1/1.jpg");
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect((await SELF.fetch("https://shop.test/photos/nope.jpg")).status).toBe(404);
  });
});

describe("hidden variants", () => {
  it("are excluded from colours, sizes and stock", async () => {
    await env.DB.prepare("UPDATE variants SET hidden=1 WHERE id=?").bind(await vid()).run();
    try {
      const p = nuage(await load());
      expect(p.stock.white?.["38"]).toBeUndefined();
    } finally {
      await env.DB.prepare("UPDATE variants SET hidden=0").run();
    }
  });
});
