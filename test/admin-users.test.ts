import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { loginAs } from "./helpers";
import { deleteUserStmts, updateUserStmts, type Row } from "../src/routes/admin/users";

const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  SELF.fetch("https://shop.test/admin/api" + path, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const idOf = async (cookie: string) => ((await (await call("GET", "/me", cookie)).json()) as any).id as number;
const userRow = (id: number) => env.DB.prepare("SELECT id, role, store_id, active FROM users WHERE id = ?").bind(id).first<any>();
const activeOwners = async () => (await env.DB.prepare("SELECT COUNT(*) n FROM users WHERE role = 'owner' AND active = 1").first<{ n: number }>())!.n;

let owner: string;
let ownerId: number;
beforeEach(async () => {
  owner = await loginAs("owner");
  ownerId = await idOf(owner);
});

describe("DELETE /admin/api/users/:id", () => {
  it("owner deletes another user: 204, sessions gone, history kept without the name", async () => {
    const mgr = await loginAs("manager", "mamlakat-asaka");
    const mid = await idOf(mgr);
    const order = await env.DB.prepare(
      `INSERT INTO orders (number, store_id, name, phone, wilaya, delivery, payment, subtotal, total)
       VALUES ('AB-261206-9001', 'mamlakat-asaka', 'Client', '+213559860705', 16, 'home', 'cod', 5900, 5900) RETURNING id`,
    ).first<{ id: number }>();
    await env.DB.prepare("INSERT INTO order_events (order_id, user_id, from_status, to_status) VALUES (?, ?, 'new', 'confirmed')").bind(order!.id, mid).run();

    const res = await call("DELETE", `/users/${mid}`, owner);
    expect(res.status).toBe(204);
    expect(await userRow(mid)).toBeNull();
    expect((await env.DB.prepare("SELECT COUNT(*) n FROM sessions WHERE user_id = ?").bind(mid).first<{ n: number }>())!.n).toBe(0);
    const ev = await env.DB.prepare("SELECT user_id, to_status FROM order_events WHERE order_id = ?").bind(order!.id).first<any>();
    expect(ev).toEqual({ user_id: null, to_status: "confirmed" });
    expect((await call("GET", "/me", mgr)).status).toBe(401);
    // Deleting again: not found.
    expect((await call("DELETE", `/users/${mid}`, owner)).status).toBe(404);
  });

  it("refuses deleting yourself; 404 for unknown, 400 for a bad id", async () => {
    const res = await call("DELETE", `/users/${ownerId}`, owner);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "you cannot delete yourself" });
    expect(await userRow(ownerId)).not.toBeNull();
    expect((await call("DELETE", "/users/999999", owner)).status).toBe(404);
    expect((await call("DELETE", "/users/abc", owner)).status).toBe(400);
  });

  it("another owner can be deleted", async () => {
    const other = await idOf(await loginAs("owner"));
    expect((await call("DELETE", `/users/${other}`, owner)).status).toBe(204);
    expect(await userRow(other)).toBeNull();
  });

  it("non-owners get 403, anonymous 401", async () => {
    const victim = await idOf(await loginAs("uploader"));
    expect((await call("DELETE", `/users/${victim}`, await loginAs("manager", "mamlakat-asaka"))).status).toBe(403);
    expect((await call("DELETE", `/users/${victim}`, await loginAs("uploader"))).status).toBe(403);
    expect((await call("DELETE", `/users/${victim}`)).status).toBe(401);
    expect(await userRow(victim)).not.toBeNull();
  });

  it("the guard never deletes the last active owner (nothing runs: sessions and history untouched)", async () => {
    // Over HTTP the caller is always another active owner, so this guard only bites when two owners delete each other
    // at once (next test). Here the statements run directly against a lone owner.
    await env.DB.prepare("UPDATE users SET active = 0 WHERE role = 'owner' AND id != ?").bind(ownerId).run();
    const order = await env.DB.prepare(
      `INSERT INTO orders (number, store_id, name, phone, wilaya, delivery, payment, subtotal, total)
       VALUES ('AB-261206-9002', 'mamlakat-asaka', 'Client', '+213559860705', 16, 'home', 'cod', 5900, 5900) RETURNING id`,
    ).first<{ id: number }>();
    await env.DB.prepare("INSERT INTO order_events (order_id, user_id, to_status) VALUES (?, ?, 'new')").bind(order!.id, ownerId).run();
    const res = await env.DB.batch(deleteUserStmts(env.DB, ownerId));
    expect(res.map((r) => r.meta.changes)).toEqual([0, 0, 0]);
    expect(await userRow(ownerId)).not.toBeNull();
    expect((await env.DB.prepare("SELECT user_id FROM order_events WHERE order_id = ?").bind(order!.id).first<any>())!.user_id).toBe(ownerId);
    expect((await call("GET", "/me", owner)).status).toBe(200);
    // An inactive owner is not "the last active owner": deleting one is fine.
    const inactive = (await env.DB.prepare("SELECT id FROM users WHERE role = 'owner' AND active = 0 LIMIT 1").first<{ id: number }>())!.id;
    expect((await env.DB.batch(deleteUserStmts(env.DB, inactive)))[2].meta.changes).toBe(1);
  });

  it("two last owners deleting each other at the same moment: exactly one remains", async () => {
    await env.DB.prepare("UPDATE users SET active = 0 WHERE role = 'owner'").run();
    const a = await loginAs("owner"), b = await loginAs("owner");
    const [ida, idb] = [await idOf(a), await idOf(b)];
    const [ra, rb] = await Promise.all([call("DELETE", `/users/${idb}`, a), call("DELETE", `/users/${ida}`, b)]);
    const statuses = [ra.status, rb.status].sort();
    expect(statuses[0]).toBe(204);
    expect([400, 401, 403]).toContain(statuses[1]);
    const loser = ra.status === 204 ? rb : ra;
    if (loser.status === 400) expect(await loser.json()).toEqual({ error: "last owner" });
    expect(await activeOwners()).toBe(1);
    expect([await userRow(ida), await userRow(idb)].filter(Boolean)).toHaveLength(1);
  });
});

describe("PATCH /admin/api/users/:id", () => {
  it("promotes a manager to owner (store cleared) and the new owner can use owner screens", async () => {
    const mgr = await loginAs("manager", "mamlakat-asaka");
    const mid = await idOf(mgr);
    expect((await call("GET", "/users", mgr)).status).toBe(403);
    const res = await call("PATCH", `/users/${mid}`, owner, { role: "owner" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: mid, role: "owner", storeId: null, active: true });
    expect((await call("GET", "/users", mgr)).status).toBe(200);
  });

  it("changes name, role and store in one call; a manager can be attached to the wholesale store", async () => {
    const up = await idOf(await loginAs("uploader"));
    const res = await call("PATCH", `/users/${up}`, owner, { name: "Gérant BBA", role: "manager", storeId: "bba-wholesale" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: "Gérant BBA", role: "manager", storeId: "bba-wholesale" });
    const back = await call("PATCH", `/users/${up}`, owner, { storeId: "mamlakat-asaka" });
    expect(((await back.json()) as any).storeId).toBe("mamlakat-asaka");
  });

  it("an owner can demote or deactivate another owner while one active owner remains", async () => {
    const other = await idOf(await loginAs("owner"));
    expect((await call("PATCH", `/users/${other}`, owner, { role: "uploader" })).status).toBe(200);
    expect((await userRow(other)).role).toBe("uploader");
    const third = await idOf(await loginAs("owner"));
    expect((await call("PATCH", `/users/${third}`, owner, { active: false })).status).toBe(200);
    expect((await userRow(third)).active).toBe(0);
  });

  it("two last owners demoting each other at the same moment: exactly one owner remains", async () => {
    await env.DB.prepare("UPDATE users SET active = 0 WHERE role = 'owner'").run();
    const a = await loginAs("owner"), b = await loginAs("owner");
    const [ida, idb] = [await idOf(a), await idOf(b)];
    const [ra, rb] = await Promise.all([
      call("PATCH", `/users/${idb}`, a, { role: "uploader" }),
      call("PATCH", `/users/${ida}`, b, { active: false }),
    ]);
    const statuses = [ra.status, rb.status].sort();
    expect(statuses[0]).toBe(200);
    expect([400, 401, 403]).toContain(statuses[1]);
    const loser = ra.status === 200 ? rb : ra;
    if (loser.status === 400) expect(await loser.json()).toEqual({ error: "last owner" });
    expect(await activeOwners()).toBe(1);
  });

  it("the guarded writes refuse to demote or deactivate a lone owner, password and sessions untouched", async () => {
    // Over HTTP the caller is always another active owner (see the race test above); here the route's own statements
    // run directly against a lone owner.
    await env.DB.prepare("UPDATE users SET active = 0 WHERE role = 'owner' AND id != ?").bind(ownerId).run();
    const cur = await env.DB.prepare("SELECT id, email, name, role, store_id, active FROM users WHERE id = ?").bind(ownerId).first<Row>();
    const hashBefore = (await env.DB.prepare("SELECT pass_hash FROM users WHERE id = ?").bind(ownerId).first<{ pass_hash: string }>())!.pass_hash;
    for (const next of [
      { name: "x", role: "manager", storeId: "mamlakat-asaka", active: 1 },
      { name: "x", role: "owner", storeId: null, active: 0 },
    ]) {
      const res = await env.DB.batch(updateUserStmts(env.DB, cur!, next, "pbkdf2$1$AAAA$BBBB"));
      expect(res.map((r) => r.meta.changes)).toEqual([0, 0, 0]);
    }
    expect(await userRow(ownerId)).toMatchObject({ role: "owner", active: 1 });
    expect((await env.DB.prepare("SELECT pass_hash FROM users WHERE id = ?").bind(ownerId).first<{ pass_hash: string }>())!.pass_hash).toBe(hashBefore);
    expect((await call("GET", "/me", owner)).status).toBe(200);
    // Same statements once another active owner exists: applied, sessions dropped.
    await loginAs("owner");
    const res = await env.DB.batch(updateUserStmts(env.DB, cur!, { name: "x", role: "uploader", storeId: null, active: 0 }));
    expect(res.map((r) => r.meta.changes > 0)).toEqual([true, true]);
    expect((await call("GET", "/me", owner)).status).toBe(401);
  });
});

describe("POST /admin/api/users", () => {
  it("an existing email answers 409 with that account's id", async () => {
    const body = { email: "Dad@Example.com", name: "Dad", password: "long-enough-1", role: "manager", storeId: "mamlakat-asaka" };
    const created = await call("POST", "/users", owner, body);
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as any;
    const again = await call("POST", "/users", owner, { ...body, email: " dad@example.com ", role: "owner", storeId: null });
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: "email already used", id });
  });

  it("creates a manager for the wholesale store", async () => {
    const res = await call("POST", "/users", owner, { email: `bba-${Date.now()}@x.dz`, name: "BBA", password: "long-enough-1", role: "manager", storeId: "bba-wholesale" });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ role: "manager", storeId: "bba-wholesale", active: true });
  });
});
