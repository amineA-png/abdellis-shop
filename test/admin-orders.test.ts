import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { loginAs } from "./helpers";
import { transition } from "../src/routes/admin/orders";

const A = "mamlakat-asaka";
const B = "store-b";
let seq = 0;
let owner: string, mgrA: string, mgrB: string, uploader: string;

const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  SELF.fetch("https://shop.test" + path, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const vid = async (size = 38) =>
  (await env.DB.prepare("SELECT id FROM variants WHERE product_id=26 AND color='white' AND size=?").bind(size).first<{ id: number }>())!.id;
const stock = async (store: string, size = 38) =>
  (await env.DB.prepare("SELECT qty FROM stock WHERE variant_id=? AND store_id=?").bind(await vid(size), store).first<{ qty: number }>())?.qty;
const setStock = async (store: string, qty: number, size = 38) =>
  env.DB.prepare("INSERT INTO stock (variant_id,store_id,qty) VALUES (?,?,?) ON CONFLICT(variant_id,store_id) DO UPDATE SET qty=excluded.qty")
    .bind(await vid(size), store, qty).run();

/** Inserts an order directly (stock already "reserved": the caller sets store stock to the post-reservation value). */
async function mk(over: { status?: string; store?: string; qty?: number; phone?: string; at?: string; number?: string; receipt?: string | null } = {}) {
  const number = over.number ?? `AB-261204-${String(++seq).padStart(4, "0")}`;
  const at = over.at ?? new Date(Date.UTC(2026, 11, 4, 10, 0, seq)).toISOString();
  const r = await env.DB.prepare(
    `INSERT INTO orders (number,store_id,status,name,phone,wilaya,commune,delivery,payment,subtotal,fee,total,receipt_key,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
  ).bind(number, over.store ?? A, over.status ?? "new", "Amine Test", over.phone ?? "+213559860705", 16, "Bab Ezzouar", "home", "cod", 5900, 600, 6500, over.receipt ?? null, at, at)
    .first<{ id: number }>();
  await env.DB.prepare("INSERT INTO order_items (order_id,variant_id,product_id,name,color,size,qty,unit_price) VALUES (?,?,26,'Sandale','white',38,?,5900)")
    .bind(r!.id, await vid(), over.qty ?? 1).run();
  await env.DB.prepare("INSERT INTO order_events (order_id,at,from_status,to_status) VALUES (?,?,NULL,?)").bind(r!.id, at, over.status ?? "new").run();
  return number;
}
const status = async (no: string) => (await env.DB.prepare("SELECT status FROM orders WHERE number=?").bind(no).first<{ status: string }>())!.status;
const events = async (no: string) =>
  (await env.DB.prepare("SELECT e.* FROM order_events e JOIN orders o ON o.id=e.order_id WHERE o.number=? ORDER BY e.id").bind(no).all<any>()).results;
const setStatus = (no: string, to: string, cookie = owner, note?: string) => call("POST", `/admin/api/orders/${no}/status`, cookie, { to, note });

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM orders").run();
  await env.DB.prepare("INSERT OR IGNORE INTO stores (id,name_ar,name_fr,wilaya,kind,sells_online,active) VALUES (?,?,?,?,?,1,1)").bind(B, "ب", "Store B", 16, "retail").run();
  await env.DB.prepare("UPDATE stores SET active=1, sells_online=1 WHERE id=?").bind(B).run();
  await env.DB.prepare("UPDATE stock SET qty=0").run();
  await setStock(A, 5);
  await setStock(B, 5);
  owner = await loginAs("owner");
  mgrA = await loginAs("manager", A);
  mgrB = await loginAs("manager", B);
  uploader = await loginAs("uploader");
});

describe("access", () => {
  it("anonymous 401, uploader 403, manager 404 on another store's order", async () => {
    const no = await mk({ store: B });
    expect((await call("GET", "/admin/api/orders")).status).toBe(401);
    expect((await call("GET", "/admin/api/orders", uploader)).status).toBe(403);
    expect((await call("GET", `/admin/api/orders/${no}`, mgrA)).status).toBe(404);
    expect(await (await call("GET", `/admin/api/orders/${no}`, mgrA)).json()).toEqual({ error: "not_found" });
    expect((await setStatus(no, "confirmed", mgrA)).status).toBe(404);
    expect((await call("POST", `/admin/api/orders/${no}/paid`, mgrA)).status).toBe(404);
    expect((await call("GET", `/admin/api/orders/${no}/receipt`, mgrA)).status).toBe(404);
    expect(await status(no)).toBe("new");
    expect((await call("GET", `/admin/api/orders/${no}`, mgrB)).status).toBe(200);
  });
  it("manager cannot reassign (owner only)", async () => {
    const no = await mk();
    expect((await call("POST", `/admin/api/orders/${no}/store`, mgrA, { storeId: B })).status).toBe(403);
  });
});

describe("list", () => {
  it("newest first, summary fields, manager filtered to own store regardless of ?store=", async () => {
    const a1 = await mk({ qty: 2 });
    await mk({ store: B });
    const a2 = await mk();
    const j: any = await (await call("GET", `/admin/api/orders?store=${B}`, mgrA)).json();
    expect(j.orders.map((o: any) => o.number)).toEqual([a2, a1]);
    expect(j.nextCursor).toBeNull();
    expect(j.orders[1]).toEqual({ number: a1, status: "new", name: "Amine Test", phone: "+213559860705", wilaya: 16, total: 6500, payment: "cod", delivery: "home", storeId: A, createdAt: expect.any(String), itemCount: 2 });
    const all: any = await (await call("GET", "/admin/api/orders", owner)).json();
    expect(all.orders).toHaveLength(3);
    const onlyB: any = await (await call("GET", `/admin/api/orders?store=${B}`, owner)).json();
    expect(onlyB.orders).toHaveLength(1);
  });
  it("status filter, q by number prefix and phone (any format)", async () => {
    const n1 = await mk({ phone: "+213559860705" });
    await mk({ phone: "+213772997527", status: "shipped" });
    const get = async (qs: string) => ((await (await call("GET", "/admin/api/orders?" + qs, owner)).json()) as any).orders.map((o: any) => o.number);
    expect(await get("status=shipped")).toHaveLength(1);
    expect(await get("q=0559 86 07 05")).toEqual([n1]);
    expect(await get("q=%2B213559860705")).toEqual([n1]);
    expect(await get("q=0559")).toEqual([n1]);
    expect(await get(`q=${n1.slice(0, 9).toLowerCase()}`)).toHaveLength(2);
    expect(await get(`q=${n1}`)).toEqual([n1]);
    expect(await get("q=AB-999999")).toEqual([]);
    expect((await call("GET", "/admin/api/orders?status=bogus", owner)).status).toBe(400);
  });
  it("paginates 50 per page with an opaque cursor, no duplicates, stable on equal timestamps", async () => {
    const same = "2026-12-04T10:00:00.000Z";
    for (let i = 0; i < 55; i++) await mk({ at: i < 10 ? same : undefined });
    const p1: any = await (await call("GET", "/admin/api/orders", owner)).json();
    expect(p1.orders).toHaveLength(50);
    expect(p1.nextCursor).toMatch(/^[A-Za-z0-9_-]+$/);
    const p2: any = await (await call("GET", `/admin/api/orders?cursor=${p1.nextCursor}`, owner)).json();
    expect(p2.orders).toHaveLength(5);
    expect(p2.nextCursor).toBeNull();
    expect(new Set([...p1.orders, ...p2.orders].map((o: any) => o.number)).size).toBe(55);
    expect((await call("GET", "/admin/api/orders?cursor=%25%25", owner)).status).toBe(400);
  });
});

describe("detail and receipt", () => {
  it("returns items, events with user name, wilaya names, receiptUrl", async () => {
    const no = await mk({ receipt: "receipts/x.jpg" });
    await setStatus(no, "confirmed", mgrA, "called customer");
    const j: any = await (await call("GET", `/admin/api/orders/${no}`, mgrA)).json();
    expect(j).toMatchObject({ number: no, status: "confirmed", storeId: A, total: 6500, wilayaName: { fr: "Alger", ar: expect.any(String) }, receiptUrl: `/admin/api/orders/${no}/receipt` });
    expect(j.items).toEqual([{ name: "Sandale", color: "white", size: 38, qty: 1, unitPrice: 5900 }]);
    expect(j.events).toHaveLength(2);
    expect(j.events[1]).toEqual({ at: expect.any(String), from: "new", to: "confirmed", note: "called customer", userName: expect.stringContaining("manager") });
    const none = await mk();
    expect(((await (await call("GET", `/admin/api/orders/${none}`, owner)).json()) as any).receiptUrl).toBeNull();
    expect((await call("GET", "/admin/api/orders/AB-000000-0000", owner)).status).toBe(404);
  });
  it("streams the receipt from R2 to staff, privately", async () => {
    await env.PHOTOS.put("receipts/x.jpg", "IMGDATA", { httpMetadata: { contentType: "image/jpeg" } });
    const no = await mk({ receipt: "receipts/x.jpg" });
    const res = await call("GET", `/admin/api/orders/${no}/receipt`, owner);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-disposition")).toBe("inline");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(await res.text()).toBe("IMGDATA");
    expect((await call("GET", `/admin/api/orders/${no}/receipt`)).status).toBe(401);
    const noReceipt = await mk();
    expect((await call("GET", `/admin/api/orders/${noReceipt}/receipt`, owner)).status).toBe(404);
  });
});

describe("receipt content-type hardening", () => {
  it.each(["text/html", "image/svg+xml", "", "application/pdf"])("serves stored type %j as a sandboxed download", async (ct) => {
    await env.PHOTOS.put("receipts/evil", "<script>1</script>", ct ? { httpMetadata: { contentType: ct } } : undefined);
    const no = await mk({ receipt: "receipts/evil" });
    const res = await call("GET", `/admin/api/orders/${no}/receipt`, owner);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/octet-stream");
    expect(res.headers.get("content-disposition")).toBe("attachment");
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    await res.arrayBuffer();
  });
});

describe("status changes", () => {
  it("new → confirmed → shipped → delivered writes 3 events", async () => {
    const no = await mk();
    for (const to of ["confirmed", "shipped", "delivered"]) expect((await setStatus(no, to)).status).toBe(200);
    expect(await status(no)).toBe("delivered");
    const ev = await events(no);
    expect(ev.map((e) => [e.from_status, e.to_status])).toEqual([[null, "new"], ["new", "confirmed"], ["confirmed", "shipped"], ["shipped", "delivered"]]);
    expect(ev[1].user_id).not.toBeNull();
  });
  it("invalid transitions → 400 invalid_transition; bad body → 400 invalid", async () => {
    const d = await mk({ status: "delivered" });
    const r = await setStatus(d, "new");
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "invalid_transition" });
    expect((await setStatus(d, "cancelled")).status).toBe(400);
    const n = await mk();
    expect((await setStatus(n, "shipped")).status).toBe(400);
    expect((await setStatus(n, "delivered")).status).toBe(400);
    expect(await (await setStatus(n, "bogus")).json()).toEqual({ error: "invalid" });
    expect((await setStatus(await mk({ status: "cancelled" }), "confirmed")).status).toBe(400);
    expect((await setStatus("AB-000000-0000", "confirmed")).status).toBe(404);
  });
  it("awaiting_payment cannot go to confirmed via /status; /paid does it", async () => {
    const no = await mk({ status: "awaiting_payment" });
    expect((await setStatus(no, "confirmed")).status).toBe(400);
    expect((await setStatus(no, "shipped")).status).toBe(400);
    const r = await call("POST", `/admin/api/orders/${no}/paid`, owner);
    expect(r.status).toBe(200);
    expect(await env.DB.prepare("SELECT status, paid FROM orders WHERE number=?").bind(no).first()).toEqual({ status: "confirmed", paid: 1 });
    expect((await events(no)).at(-1)).toMatchObject({ from_status: "awaiting_payment", to_status: "confirmed" });
    const again = await call("POST", `/admin/api/orders/${no}/paid`, owner);
    expect(again.status).toBe(400);
    expect(await again.json()).toEqual({ error: "not_awaiting_payment" });
    expect((await call("POST", `/admin/api/orders/${await mk()}/paid`, owner)).status).toBe(400);
  });
  it("awaiting_payment → cancelled restores stock", async () => {
    await setStock(A, 4);
    const no = await mk({ status: "awaiting_payment" });
    expect((await setStatus(no, "cancelled")).status).toBe(200);
    expect(await stock(A)).toBe(5);
  });
});

describe("stock restore", () => {
  it("confirmed → cancelled puts stock back in the order's store", async () => {
    await setStock(A, 3);
    const no = await mk({ status: "confirmed", qty: 2 });
    expect((await setStatus(no, "cancelled")).status).toBe(200);
    expect(await stock(A)).toBe(5);
    expect(await stock(B)).toBe(5);
  });
  it("returned after delivered restores stock", async () => {
    await setStock(A, 4);
    const no = await mk({ status: "delivered" });
    expect((await setStatus(no, "returned")).status).toBe(200);
    expect(await stock(A)).toBe(5);
  });
  it("shipped → returned restores; non-restoring transitions leave stock alone", async () => {
    await setStock(A, 4);
    const no = await mk({ status: "new" });
    await setStatus(no, "confirmed");
    await setStatus(no, "shipped");
    expect(await stock(A)).toBe(4);
    await setStatus(no, "returned");
    expect(await stock(A)).toBe(5);
  });
  it("cancelling twice sequentially: second is 400, stock restored once", async () => {
    await setStock(A, 4);
    const no = await mk({ status: "confirmed" });
    expect((await setStatus(no, "cancelled")).status).toBe(200);
    expect((await setStatus(no, "cancelled")).status).toBe(400);
    expect(await stock(A)).toBe(5);
    expect(await events(no)).toHaveLength(2);
  });
  it("two concurrent cancels (and mixed cancel/returned) restore once: the batch itself is race-safe", async () => {
    await setStock(A, 4);
    const no = await mk({ status: "shipped" });
    // Both pass the pre-check (order is `shipped`); only the in-batch guard can reject the loser.
    const rs = await Promise.all([setStatus(no, "cancelled"), setStatus(no, "cancelled"), setStatus(no, "returned"), setStatus(no, "cancelled")]);
    const codes = rs.map((r) => r.status).sort();
    expect(codes).toEqual([200, 400, 400, 400]);
    expect(await stock(A)).toBe(5);
    expect(await events(no)).toHaveLength(2);
  });
});

describe("transition batch guard", () => {
  it("concurrent calls holding the same stale `shipped` snapshot restore stock exactly once", async () => {
    await setStock(A, 4);
    const no = await mk({ status: "shipped" });
    const stale = (await env.DB.prepare("SELECT id, number, status FROM orders WHERE number=?").bind(no).first<any>())!;
    // No pre-check can reject these: every call believes the order is still `shipped`.
    const rs = await Promise.all([
      transition(env.DB, 1, stale, "cancelled", ""), transition(env.DB, 1, stale, "cancelled", ""),
      transition(env.DB, 1, stale, "returned", ""), transition(env.DB, 1, stale, "cancelled", ""),
    ]);
    expect(rs.filter((r) => r === "ok")).toHaveLength(1);
    expect(rs.filter((r) => r === "invalid_transition")).toHaveLength(3);
    expect(await stock(A)).toBe(5);
    expect(await events(no)).toHaveLength(2);
  });
});

describe("reassign store", () => {
  it("moves stock between stores in one batch and logs an event", async () => {
    await setStock(A, 4);
    const no = await mk({ status: "confirmed", qty: 2 });
    await setStock(A, 3);
    const r = await call("POST", `/admin/api/orders/${no}/store`, owner, { storeId: B });
    expect(r.status).toBe(200);
    expect(await stock(A)).toBe(5);
    expect(await stock(B)).toBe(3);
    expect((await env.DB.prepare("SELECT store_id FROM orders WHERE number=?").bind(no).first<any>()).store_id).toBe(B);
    expect((await events(no)).at(-1)).toMatchObject({ note: `store: ${A} → ${B}`, from_status: "confirmed", to_status: "confirmed" });
  });
  it("new store lacks stock → 409 out_of_stock, nothing changed", async () => {
    const no = await mk({ qty: 2 });
    await setStock(B, 1);
    const r = await call("POST", `/admin/api/orders/${no}/store`, owner, { storeId: B });
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: "out_of_stock" });
    expect(await stock(A)).toBe(5);
    expect(await stock(B)).toBe(1);
    expect((await env.DB.prepare("SELECT store_id FROM orders WHERE number=?").bind(no).first<any>()).store_id).toBe(A);
    expect(await events(no)).toHaveLength(1);
  });
  it("no stock row at the new store → 409", async () => {
    const no = await mk();
    await env.DB.prepare("DELETE FROM stock WHERE store_id=?").bind(B).run();
    expect((await call("POST", `/admin/api/orders/${no}/store`, owner, { storeId: B })).status).toBe(409);
  });
  it("CHECK aborts the whole batch when stock vanishes after the pre-check", async () => {
    // Pre-check passes only if B has enough; simulate by reassigning two orders concurrently against B's stock of 1.
    await setStock(A, 3);
    const n1 = await mk();
    const n2 = await mk();
    await setStock(B, 1);
    const rs = await Promise.all([n1, n2].map((n) => call("POST", `/admin/api/orders/${n}/store`, owner, { storeId: B })));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await stock(B)).toBe(0);
    expect(await stock(A)).toBe(4);
  });
  it("rejects inactive / non-online / unknown / same store, bad status, bad body", async () => {
    const no = await mk();
    await env.DB.prepare("UPDATE stores SET sells_online=0 WHERE id=?").bind(B).run();
    expect((await call("POST", `/admin/api/orders/${no}/store`, owner, { storeId: B })).status).toBe(400);
    await env.DB.prepare("UPDATE stores SET sells_online=1, active=0 WHERE id=?").bind(B).run();
    expect((await call("POST", `/admin/api/orders/${no}/store`, owner, { storeId: B })).status).toBe(400);
    expect((await call("POST", `/admin/api/orders/${no}/store`, owner, { storeId: "nope" })).status).toBe(400);
    expect((await call("POST", `/admin/api/orders/${no}/store`, owner, { storeId: A })).status).toBe(400);
    expect((await call("POST", `/admin/api/orders/${no}/store`, owner, {})).status).toBe(400);
    await env.DB.prepare("UPDATE stores SET active=1 WHERE id=?").bind(B).run();
    for (const s of ["shipped", "delivered", "cancelled", "returned"]) {
      const o = await mk({ status: s });
      const r = await call("POST", `/admin/api/orders/${o}/store`, owner, { storeId: B });
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ error: "invalid_transition" });
    }
  });
});
