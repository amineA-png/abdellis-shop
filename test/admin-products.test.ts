import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { loginAs } from "./helpers";

const A = "mamlakat-asaka";
let owner: string, mgrA: string, mgrB: string, uploader: string;

const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  SELF.fetch("https://shop.test" + path, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const dataJs = async (): Promise<any> => {
  const res = await SELF.fetch("https://shop.test/data.js");
  const window: any = {};
  new Function("window", await res.text())(window);
  return window.ABDELLIS;
};
const base = (over: Record<string, unknown> = {}) => ({
  names: { ar: "حذاء", fr: "Soulier Été", en: "Summer Shoe" },
  descs: { fr: "Joli" },
  cat: "women", type: "sneaker", origin: "import", price: 4500, was: 0, brand: "abdellis", tag: "",
  colors: ["white", "black"], sizes: [36, 41],
  ...over,
});
const create = async (cookie: string, over: Record<string, unknown> = {}) => {
  const res = await call("POST", "/admin/api/products", cookie, base(over));
  return { res, body: (await res.json()) as any };
};
const skus = async (id: number, hidden?: number) =>
  (await env.DB.prepare("SELECT sku FROM variants WHERE product_id=?" + (hidden === undefined ? "" : " AND hidden=" + hidden) + " ORDER BY color,size").bind(id).all<{ sku: string }>()).results.map((r) => r.sku);

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 9, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1]);
const upload = (id: number, cookie: string, bytes: Uint8Array, type: string, color?: string, name = "a.jpg") => {
  const fd = new FormData();
  fd.append("file", new File([bytes], name, { type }));
  if (color) fd.append("color", color);
  return SELF.fetch(`https://shop.test/admin/api/products/${id}/photos`, { method: "POST", headers: { cookie }, body: fd });
};

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM products WHERE slug LIKE 'soulier-ete%'").run();
  await env.DB.prepare("INSERT OR IGNORE INTO stores (id,name_ar,name_fr,wilaya,kind,sells_online,active) VALUES ('store-b','ب','Store B',16,'retail',1,1)").run();
  owner = await loginAs("owner");
  mgrA = await loginAs("manager", A);
  mgrB = await loginAs("manager", "store-b");
  uploader = await loginAs("uploader");
});

describe("products", () => {
  it("requires staff; unknown product 404", async () => {
    expect((await call("GET", "/admin/api/products")).status).toBe(401);
    expect((await call("GET", "/admin/api/products/999999", owner)).status).toBe(404);
  });

  it("uploader creates a draft (even when asking for published) that is not in /data.js; owner publishes it", async () => {
    const { res, body } = await create(uploader, { status: "published" });
    expect(res.status).toBe(201);
    expect(body.status).toBe("draft");
    expect(body.slug).toBe("soulier-ete");
    expect((await dataJs()).products.some((p: any) => p.id === body.id)).toBe(false);

    expect((await call("PATCH", `/admin/api/products/${body.id}`, uploader, { status: "published" })).status).toBe(403);
    expect((await call("PATCH", `/admin/api/products/${body.id}`, owner, { status: "published" })).status).toBe(200);
    const p = (await dataJs()).products.find((x: any) => x.id === body.id);
    expect(p.name.fr).toBe("Soulier Été");
    expect(p.colors.sort()).toEqual(["black", "white"]);
    expect(p.size).toEqual([36, 41]);
  });

  it("generates unique slugs and creates variants with a zero stock row per active store", async () => {
    const a = (await create(owner)).body;
    const b = (await create(owner)).body;
    expect(b.slug).toBe("soulier-ete-2");
    expect((await create(owner)).body.slug).toBe("soulier-ete-3");
    expect(await skus(a.id)).toHaveLength(12);
    const n = await env.DB.prepare("SELECT COUNT(*) n FROM stock s JOIN variants v ON v.id=s.variant_id WHERE v.product_id=?").bind(a.id).first<{ n: number }>();
    const stores = await env.DB.prepare("SELECT COUNT(*) n FROM stores WHERE active=1").first<{ n: number }>();
    expect(n!.n).toBe(12 * stores!.n);
  });

  it("validates input", async () => {
    for (const over of [{ price: -1 }, { price: 10.5 }, { cat: "dogs" }, { sizes: [41, 36] }, { colors: [] }, { colors: ["a b"] }, { names: { ar: "x", fr: "" } }]) {
      const r = await call("POST", "/admin/api/products", owner, base(over));
      expect(r.status, JSON.stringify(over)).toBe(400);
      expect(((await r.json()) as any).error).toBe("invalid");
    }
  });

  it("caps colours x sizes at 120 (create and patch) with too_many_variants", async () => {
    const colors = Array.from({ length: 6 }, (_, i) => "c" + i);
    const r = await call("POST", "/admin/api/products", owner, base({ colors, sizes: [30, 50] })); // 6 x 21 = 126
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "too_many_variants" });
    const ok = await create(owner, { colors, sizes: [30, 49] }); // 6 x 20 = 120
    expect(ok.res.status).toBe(201);
    const p = await call("PATCH", `/admin/api/products/${ok.body.id}`, owner, { sizes: [30, 50] });
    expect(p.status).toBe(400);
    expect(((await p.json()) as any).error).toBe("too_many_variants");
  });

  it("uploader cannot change the price of a published product (403) but can edit other fields", async () => {
    const id = (await create(owner, { status: "published" })).body.id;
    const r = await call("PATCH", `/admin/api/products/${id}`, uploader, { price: 1 });
    expect(r.status).toBe(403);
    expect(((await r.json()) as any).error).toBe("forbidden");
    expect((await call("PATCH", `/admin/api/products/${id}`, uploader, { tag: "new", price: 4500 })).status).toBe(200);
    // draft: price editable
    const d = (await create(uploader)).body.id;
    expect((await call("PATCH", `/admin/api/products/${d}`, uploader, { price: 1000 })).status).toBe(200);
  });

  it("tag is one of the storefront's badges: '', new, best (it is rendered on the public site)", async () => {
    const seeded = (await env.DB.prepare("SELECT DISTINCT tag FROM products").all<{ tag: string }>()).results.map((r) => r.tag);
    for (const tg of seeded) expect(["", "new", "best"]).toContain(tg);
    const id = (await create(owner, { status: "published" })).body.id;
    for (const tag of ['new" onmouseover="alert(1)', "<img src=x onerror=alert(1)>", "sale", "NEW"]) {
      const r = await call("PATCH", `/admin/api/products/${id}`, uploader, { tag });
      expect(r.status, tag).toBe(400);
      expect(((await r.json()) as any).error).toBe("invalid");
    }
    expect((await create(owner, { tag: "x" })).res.status).toBe(400);
    for (const tag of ["best", "new", ""]) expect((await call("PATCH", `/admin/api/products/${id}`, uploader, { tag })).status).toBe(200);
  });

  it("PATCH sizes 36-41 -> 40-43 keeps variants with stock (hidden), deletes empty ones, adds 42-43; unhides when back", async () => {
    const id = (await create(owner, { colors: ["white"], status: "published" })).body.id;
    await env.DB.prepare("UPDATE stock SET qty=3 WHERE store_id=? AND variant_id=(SELECT id FROM variants WHERE sku=?)").bind(A, `${id}-white-36`).run();
    expect((await call("PATCH", `/admin/api/products/${id}`, owner, { sizes: [40, 43] })).status).toBe(200);
    expect(await skus(id, 0)).toEqual([40, 41, 42, 43].map((s) => `${id}-white-${s}`));
    expect(await skus(id, 1)).toEqual([`${id}-white-36`]); // has stock -> hidden
    expect(await skus(id)).toHaveLength(5); // 37..39 had no stock/orders -> deleted
    const p = (await dataJs()).products.find((x: any) => x.id === id);
    expect(p.size).toEqual([40, 43]);
    expect(Object.keys(p.stock.white)).not.toContain("36");
    const orphan = await env.DB.prepare("SELECT COUNT(*) n FROM stock WHERE variant_id NOT IN (SELECT id FROM variants)").first<{ n: number }>();
    expect(orphan!.n).toBe(0);

    await call("PATCH", `/admin/api/products/${id}`, owner, { sizes: [36, 43] });
    expect(await skus(id, 1)).toEqual([]);
    const back = await env.DB.prepare("SELECT qty FROM stock WHERE store_id=? AND variant_id=(SELECT id FROM variants WHERE sku=?)").bind(A, `${id}-white-36`).first<{ qty: number }>();
    expect(back!.qty).toBe(3);
  });

  it("hides (does not delete) a variant that has order lines, and a removed colour", async () => {
    const id = (await create(owner, { colors: ["white", "black"], sizes: [36, 37] })).body.id;
    const v = await env.DB.prepare("SELECT id FROM variants WHERE sku=?").bind(`${id}-black-36`).first<{ id: number }>();
    await env.DB.prepare(
      "INSERT INTO orders (number,store_id,status,name,phone,wilaya,commune,delivery,payment,subtotal,fee,total) VALUES ('AB-X-1',?,'new','n','+213559860705',16,'c','home','cod',1,1,2)",
    ).bind(A).run();
    const oid = (await env.DB.prepare("SELECT id FROM orders WHERE number='AB-X-1'").first<{ id: number }>())!.id;
    await env.DB.prepare("INSERT INTO order_items (order_id,variant_id,product_id,name,color,size,qty,unit_price) VALUES (?,?,?,?,?,?,1,1)").bind(oid, v!.id, id, "x", "black", 36).run();
    await call("PATCH", `/admin/api/products/${id}`, owner, { colors: ["white"] });
    expect(await skus(id, 1)).toEqual([`${id}-black-36`]);
    expect(await skus(id)).toEqual([`${id}-black-36`, `${id}-white-36`, `${id}-white-37`]);
    await env.DB.prepare("DELETE FROM orders WHERE number='AB-X-1'").run();
  });

  it("GET detail and list expose fields, colours, sizes, photos", async () => {
    const id = (await create(owner)).body.id;
    const d = (await (await call("GET", `/admin/api/products/${id}`, uploader)).json()) as any;
    expect(d).toMatchObject({ id, names: { fr: "Soulier Été" }, cat: "women", price: 4500, colors: ["black", "white"], sizes: [36, 41], photos: [] });
    const list = (await (await call("GET", "/admin/api/products", uploader)).json()) as any;
    expect(list.products.some((p: any) => p.id === id)).toBe(true);
  });
});

describe("photos", () => {
  it("accepts jpeg/png/webp, stores key + contentType, shows up in catalog; first photo is img", async () => {
    const id = (await create(owner, { status: "published" })).body.id;
    for (const [bytes, type, ext] of [[JPEG, "image/jpeg", "jpg"], [PNG, "image/png", "png"], [WEBP, "image/webp", "webp"]] as const) {
      const r = await upload(id, uploader, bytes, type, "white");
      expect(r.status).toBe(201);
      const b = (await r.json()) as any;
      expect(b.key).toMatch(new RegExp(`^products/${id}/[0-9a-f-]{36}\\.${ext}$`));
      const obj = await env.PHOTOS.get(b.key);
      expect(obj!.httpMetadata!.contentType).toBe(type);
    }
    const p = (await dataJs()).products.find((x: any) => x.id === id);
    expect(p.photos).toHaveLength(3);
    expect(p.img).toBe(p.photos[0]);
    const pub = await SELF.fetch("https://shop.test" + p.img);
    expect(pub.status).toBe(200);
    expect(pub.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  });

  it("6 MB -> 413 too_large, text/html -> 415, wrong magic bytes -> 415, bad colour -> 400, missing product -> 404", async () => {
    const id = (await create(owner)).body.id;
    const big = new Uint8Array(6 * 1024 * 1024);
    big.set(JPEG);
    let r = await upload(id, owner, big, "image/jpeg");
    expect(r.status).toBe(413);
    expect(((await r.json()) as any).error).toBe("too_large");
    r = await upload(id, owner, JPEG, "text/html");
    expect(r.status).toBe(415);
    expect(((await r.json()) as any).error).toBe("unsupported_type");
    expect((await upload(id, owner, new TextEncoder().encode("<script>alert(1)</script>"), "image/jpeg")).status).toBe(415);
    expect((await upload(id, owner, PNG, "image/jpeg")).status).toBe(415);
    expect((await upload(id, owner, JPEG, "image/jpeg", "green")).status).toBe(400);
    expect((await upload(999999, owner, JPEG, "image/jpeg")).status).toBe(404);
  });

  it("delete removes the R2 object and the row; order endpoint sorts by index and validates ownership", async () => {
    const id = (await create(owner)).body.id;
    const other = (await create(owner)).body.id;
    const a = (await (await upload(id, owner, JPEG, "image/jpeg")).json()) as any;
    const b = (await (await upload(id, owner, PNG, "image/png")).json()) as any;
    const o = (await (await upload(other, owner, PNG, "image/png")).json()) as any;

    expect((await call("PATCH", "/admin/api/photos/order", owner, { productId: id, ids: [b.id, o.id] })).status).toBe(400);
    expect((await call("PATCH", "/admin/api/photos/order", owner, { productId: id, ids: [b.id, a.id] })).status).toBe(200);
    const d = (await (await call("GET", `/admin/api/products/${id}`, owner)).json()) as any;
    expect(d.photos.map((x: any) => x.id)).toEqual([b.id, a.id]);

    expect((await call("DELETE", `/admin/api/photos/${a.id}`, uploader)).status).toBe(200);
    expect(await env.PHOTOS.get(a.key)).toBeNull();
    expect(await env.DB.prepare("SELECT 1 FROM photos WHERE id=?").bind(a.id).first()).toBeNull();
    expect((await call("DELETE", `/admin/api/photos/${a.id}`, uploader)).status).toBe(404);
  });
});

describe("public /photos", () => {
  it("refuses receipts/ and anything outside products/ and seed/, adds nosniff, allow-lists content-type", async () => {
    await env.PHOTOS.put("receipts/x.jpg", "SECRET", { httpMetadata: { contentType: "image/jpeg" } });
    await env.PHOTOS.put("other/x.jpg", "x", { httpMetadata: { contentType: "image/jpeg" } });
    await env.PHOTOS.put("products/9/ok.jpg", "ok", { httpMetadata: { contentType: "image/jpeg" } });
    await env.PHOTOS.put("products/9/evil.html", "<script>", { httpMetadata: { contentType: "text/html" } });
    expect((await SELF.fetch("https://shop.test/photos/receipts/x.jpg")).status).toBe(404);
    expect((await SELF.fetch("https://shop.test/photos/other/x.jpg")).status).toBe(404);
    expect((await SELF.fetch("https://shop.test/photos/products/9/evil.html")).status).toBe(404);
    const ok = await SELF.fetch("https://shop.test/photos/products/9/ok.jpg");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("x-content-type-options")).toBe("nosniff");
    expect(ok.headers.get("content-type")).toBe("image/jpeg");
    await ok.arrayBuffer();
  });
});

describe("stock", () => {
  let id: number;
  beforeEach(async () => {
    id = (await create(owner, { colors: ["white"], sizes: [36, 37] })).body.id;
  });
  const get = async (cookie: string, q: string) => call("GET", "/admin/api/stock" + q, cookie);

  it("GET lists rows for a store; manager limited to own store", async () => {
    const r = await get(owner, `?store=${A}&product=${id}`);
    const rows = ((await r.json()) as any).rows;
    expect(rows).toEqual([
      { sku: `${id}-white-36`, productId: id, name: "Soulier Été", nameAr: "حذاء", color: "white", size: 36, qty: 0, reserved: 0 },
      { sku: `${id}-white-37`, productId: id, name: "Soulier Été", nameAr: "حذاء", color: "white", size: 37, qty: 0, reserved: 0 },
    ]);
    expect((await get(mgrB, `?store=${A}&product=${id}`)).status).toBe(403);
    expect((await get(mgrA, `?store=${A}&product=${id}`)).status).toBe(200);
    expect((await get(mgrA, `?product=${id}`)).status).toBe(200);
    expect((await get(uploader, `?store=${A}`)).status).toBe(200);
    expect((await get(owner, "")).status).toBe(400);
    expect((await get(owner, "?store=nope")).status).toBe(404);
  });

  it("PUT sets absolute qty (upserting missing rows); manager only own store; uploader all", async () => {
    await env.DB.prepare("DELETE FROM stock WHERE variant_id IN (SELECT id FROM variants WHERE product_id=?)").bind(id).run();
    const put = (cookie: string, storeId: string, rows: unknown) => call("PUT", "/admin/api/stock", cookie, { storeId, rows });
    expect((await put(owner, A, [{ sku: `${id}-white-36`, qty: 7 }])).status).toBe(200);
    expect((await put(owner, A, [{ sku: `${id}-white-36`, qty: 2 }])).status).toBe(200);
    const q = async (s: string) => (await env.DB.prepare("SELECT qty FROM stock WHERE store_id=? AND variant_id=(SELECT id FROM variants WHERE sku=?)").bind(s, `${id}-white-36`).first<{ qty: number }>())?.qty;
    expect(await q(A)).toBe(2);
    expect((await put(mgrB, A, [{ sku: `${id}-white-36`, qty: 9 }])).status).toBe(403);
    expect((await put(mgrA, A, [{ sku: `${id}-white-36`, qty: 4 }])).status).toBe(200);
    expect((await put(uploader, "store-b", [{ sku: `${id}-white-36`, qty: 5 }])).status).toBe(200);
    expect(await q(A)).toBe(4);
    expect(await q("store-b")).toBe(5);
    expect((await put(owner, "nope", [{ sku: `${id}-white-36`, qty: 5 }])).status).toBe(404);
  });

  it("rejects bad qty and unknown skus, all-or-nothing", async () => {
    const put = (rows: unknown) => call("PUT", "/admin/api/stock", owner, { storeId: A, rows });
    for (const qty of [-1, 1.5, 100000, "3"]) expect((await put([{ sku: `${id}-white-36`, qty }])).status).toBe(400);
    const r = await put([{ sku: `${id}-white-36`, qty: 9 }, { sku: "ghost-1" }, { sku: "ghost-2", qty: 1 }]);
    expect(r.status).toBe(400);
    const r2 = await put([{ sku: `${id}-white-36`, qty: 9 }, { sku: "ghost-2", qty: 1 }]);
    expect(r2.status).toBe(400);
    expect(await r2.json()).toEqual({ error: "unknown_sku", skus: ["ghost-2"] });
    const row = await env.DB.prepare("SELECT qty FROM stock WHERE store_id=? AND variant_id=(SELECT id FROM variants WHERE sku=?)").bind(A, `${id}-white-36`).first<{ qty: number }>();
    expect(row!.qty).toBe(0);
  });
});

describe("settings and wilayas", () => {
  const put = (key: string, cookie: string, body: unknown) => call("PUT", `/admin/api/settings/${key}`, cookie, body);

  it("manager and uploader get 403 on settings and wilayas; unknown key 404", async () => {
    expect((await put("ccp", mgrA, {})).status).toBe(403);
    expect((await call("GET", "/admin/api/settings/ccp", uploader)).status).toBe(403);
    expect((await call("PUT", "/admin/api/wilayas", mgrA, [])).status).toBe(403);
    expect((await put("nope", owner, {})).status).toBe(404);
    expect((await call("GET", "/admin/api/settings/nope", owner)).status).toBe(404);
  });

  it("owner updates ccp/baridimob/delivery and /data.js reflects them", async () => {
    const ccp = { enabled: true, holder: "ABDELLIS", account: "0012345678", key: "42", rip: "00799999001234567842" };
    expect((await put("ccp", owner, ccp)).status).toBe(200);
    expect((await put("baridimob", owner, { enabled: true, rip: "00799999001234567899" })).status).toBe(200);
    expect((await put("delivery", owner, { freeFrom: 12000, exchangeDays: 10 })).status).toBe(200);
    expect(await (await call("GET", "/admin/api/settings/ccp", owner)).json()).toEqual(ccp);
    const d = await dataJs();
    expect(d.config.payments.ccp).toEqual(ccp);
    expect(d.config.payments.baridimob).toEqual({ enabled: true, rip: "00799999001234567899" });
    expect(d.config.delivery).toMatchObject({ freeFrom: 12000, exchangeDays: 10 });
    await put("ccp", owner, { ...ccp, enabled: false });
    await put("baridimob", owner, { enabled: false, rip: "" });
    await put("delivery", owner, { freeFrom: 9000, exchangeDays: 7 });
  });

  it("validates each key", async () => {
    const bad: [string, unknown][] = [
      ["delivery", { freeFrom: -1, exchangeDays: 7 }],
      ["delivery", { freeFrom: 100, exchangeDays: 61 }],
      ["ccp", { enabled: true, holder: "X", account: "12a", key: "42", rip: "00799999001234567842" }],
      ["ccp", { enabled: true, holder: "X", account: "0012345678", key: "4", rip: "00799999001234567842" }],
      ["ccp", { enabled: true, holder: "X", account: "0012345678", key: "42", rip: "123" }],
      ["baridimob", { enabled: true, rip: "123" }],
      ["whatsapp", "0772997527"],
      ["whatsapp", "21377299752"],
      ["phones", []],
      ["phones", ["1", "2", "3", "4", "5"]],
      ["phones", [5]],
      ["telegram", {}],
    ];
    for (const [k, v] of bad) expect((await put(k, owner, v)).status, k + JSON.stringify(v)).toBe(400);
    expect((await put("whatsapp", owner, "213772997527")).status).toBe(200);
    expect((await put("phones", owner, ["0772 99 75 27"])).status).toBe(200);
    expect((await put("telegram", owner, { chatId: "123" })).status).toBe(200);
    await put("phones", owner, ["0772 99 75 27", "0559 86 07 05"]);
  });

  it("wilaya fees: GET, PUT validates ints 0-20000 and existing codes (all-or-nothing)", async () => {
    const list = (await (await call("GET", "/admin/api/wilayas", owner)).json()) as any;
    expect(list.wilayas).toHaveLength(69);
    const before = list.wilayas.find((w: any) => w.code === 16);
    expect((await call("PUT", "/admin/api/wilayas", owner, [{ code: 16, feeHome: 650, feeDesk: 450 }, { code: 70, feeHome: 1, feeDesk: 1 }])).status).toBe(400);
    expect((await call("PUT", "/admin/api/wilayas", owner, [{ code: 16, feeHome: -5, feeDesk: 1 }])).status).toBe(400);
    expect((await call("PUT", "/admin/api/wilayas", owner, [{ code: 16, feeHome: 20001, feeDesk: 1 }])).status).toBe(400);
    const same = (await (await call("GET", "/admin/api/wilayas", owner)).json()) as any;
    expect(same.wilayas.find((w: any) => w.code === 16)).toEqual(before);
    expect((await call("PUT", "/admin/api/wilayas", owner, [{ code: 16, feeHome: 650, feeDesk: 450 }])).status).toBe(200);
    const row = await env.DB.prepare("SELECT fee_home, fee_desk FROM wilayas WHERE code=16").first<any>();
    expect(row).toEqual({ fee_home: 650, fee_desk: 450 });
    await call("PUT", "/admin/api/wilayas", owner, [{ code: 16, feeHome: before.feeHome, feeDesk: before.feeDesk }]);
  });
});
