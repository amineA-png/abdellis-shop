import { SELF, env } from "cloudflare:test";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { canChangePrice, canSeeStore, hashPassword, requireUser, sha256Hex, verifyPassword, type AuthVars, type SessionUser } from "../src/lib/auth";
import type { Env } from "../src/env";
// @ts-expect-error plain .mjs shared with the CLI script
import { hashPassword as scriptHash } from "../scripts/password-hash.mjs";
// @ts-expect-error plain .mjs shared with the CLI script
import { ownerSql } from "../scripts/owner-sql.mjs";

const PW = "correct-horse-1";
let hashed: string;
const url = (p: string) => "https://shop.test" + p;
const json = (method: string, p: string, body?: unknown, cookie?: string) =>
  SELF.fetch(url(p), {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const login = (email: string, password: string) => json("POST", "/admin/api/login", { email, password });
const cookieOf = (res: Response) => /ab_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
const ck = (t: string) => `ab_session=${t}`;
const mkUser = async (email: string, role: string, store: string | null = null, active = 1) =>
  (await env.DB.prepare("INSERT INTO users (email,name,pass_hash,role,store_id,active) VALUES (?,?,?,?,?,?) RETURNING id")
    .bind(email, email.split("@")[0], hashed, role, store, active).first<{ id: number }>())!.id;
const sessionFor = async (email: string) => {
  const res = await login(email, PW);
  expect(res.status).toBe(200);
  return ck(cookieOf(res)!);
};

beforeEach(async () => {
  hashed ??= await hashPassword(PW);
  await env.DB.prepare("DELETE FROM sessions").run();
  await env.DB.prepare("DELETE FROM login_attempts").run();
  await env.DB.prepare("DELETE FROM users").run();
});

describe("password hashing", () => {
  it("uses the documented format and verifies", async () => {
    expect(hashed).toMatch(/^pbkdf2\$100000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(await verifyPassword(PW, hashed)).toBe(true);
    expect(await verifyPassword("nope", hashed)).toBe(false);
    expect(await verifyPassword(PW, "garbage")).toBe(false);
  });
  it("hashes with a random salt", async () => {
    expect(await hashPassword(PW)).not.toBe(await hashPassword(PW));
  });
  it("hash from scripts/create-owner hashing verifies", async () => {
    expect(await verifyPassword("owner-pass-123", await scriptHash("owner-pass-123"))).toBe(true);
  });
  it("verifies stored hashes of any count from 1 to 100000, whatever count new hashes use (1102 remedy)", async () => {
    const b64 = (u: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(u)));
    const at = async (n: number) => {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(PW), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: n }, key, 256);
      return ["pbkdf2", String(n), b64(salt), b64(bits)].join("$");
    };
    for (const n of [50000, 100000, 1]) {
      const h = await at(n);
      expect(await verifyPassword(PW, h), String(n)).toBe(true);
      expect(await verifyPassword("nope", h), String(n)).toBe(false);
    }
    // Above the Workers PBKDF2 cap: refused up front, without deriving anything.
    const parts = (await at(100000)).split("$");
    parts[1] = "100001";
    const spy = vi.spyOn(crypto.subtle, "deriveBits");
    try {
      expect(await verifyPassword(PW, parts.join("$"))).toBe(false);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
    for (const bad of ["0", "-5", "1.5", "abc"]) expect(await verifyPassword(PW, ["pbkdf2", bad, "AAAA", "AAAA"].join("$"))).toBe(false);
  });
});

describe("create-owner SQL", () => {
  // wrangler d1 execute --file runs each statement; do the same here, in one transaction
  const runOwnerSql = (sql: string) => env.DB.batch(sql.split(/;\n/).map((s) => env.DB.prepare(s.replace(/;$/, ""))));
  it("escapes quotes, normalises email, embeds a verifiable hash", async () => {
    const sql: string = await ownerSql({ email: "  O'Neil@X.dz ", name: "Jean d'Arc", password: "owner-pass-123" });
    const m = /^INSERT INTO users \(email, name, pass_hash, role, store_id, active\) VALUES \('((?:[^']|'')*)', '((?:[^']|'')*)', '([^']*)', 'owner', NULL, 1\)\n  ON CONFLICT\(email\) DO UPDATE SET name = excluded\.name, pass_hash = excluded\.pass_hash, role = 'owner', store_id = NULL, active = 1;\nDELETE FROM sessions WHERE user_id = \(SELECT id FROM users WHERE email = '((?:[^']|'')*)'\);$/.exec(sql);
    expect(m).not.toBeNull();
    expect(m![1].replace(/''/g, "'")).toBe("o'neil@x.dz");
    expect(m![2].replace(/''/g, "'")).toBe("Jean d'Arc");
    expect(m![4]).toBe(m![1]);
    expect(await verifyPassword("owner-pass-123", m![3])).toBe(true);
    // and it is executable SQL
    await env.DB.exec("DELETE FROM users");
    await runOwnerSql(sql);
    expect((await env.DB.prepare("SELECT email FROM users").first<{ email: string }>())!.email).toBe("o'neil@x.dz");
  });
  it("running it again for the same email resets that owner's password (re-hash after lowering ITERATIONS)", async () => {
    await runOwnerSql(await ownerSql({ email: "boss@x.dz", name: "Boss", password: "first-pass-123" }));
    const id = (await env.DB.prepare("SELECT id FROM users WHERE email = 'boss@x.dz'").first<{ id: number }>())!.id;
    await env.DB.prepare("UPDATE users SET active = 0 WHERE id = ?").bind(id).run();
    await env.DB.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES ('old-session', ?, '2999-01-01T00:00:00Z')").bind(id).run();
    await runOwnerSql(await ownerSql({ email: "Boss@X.dz", name: "Boss 2", password: "second-pass-456" }));
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?").bind(id).first("n")).toBe(0);
    const u = (await env.DB.prepare("SELECT id, name, pass_hash, role, active FROM users WHERE email = 'boss@x.dz'").first<any>())!;
    expect(u).toMatchObject({ id, name: "Boss 2", role: "owner", active: 1 });
    expect(await verifyPassword("second-pass-456", u.pass_hash)).toBe(true);
    expect(await verifyPassword("first-pass-123", u.pass_hash)).toBe(false);
  });
});

describe("login / me / logout", () => {
  it("wrong password -> 401, no cookie; unknown email same body", async () => {
    await mkUser("o@x.dz", "owner");
    const a = await login("o@x.dz", "wrong");
    const b = await login("ghost@x.dz", "wrong");
    expect(a.status).toBe(401);
    expect(a.headers.get("set-cookie")).toBeNull();
    expect(b.status).toBe(401);
    expect(await a.text()).toBe(await b.text());
  });
  it("success sets a hardened cookie, stores only the token hash, /me works", async () => {
    await mkUser("o@x.dz", "owner");
    const res = await login("  O@X.dz ", PW);
    expect(res.status).toBe(200);
    const sc = res.headers.get("set-cookie")!;
    for (const a of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=2592000"]) expect(sc).toContain(a);
    const token = cookieOf(res)!;
    const rows = (await env.DB.prepare("SELECT token FROM sessions").all<{ token: string }>()).results;
    expect(rows).toHaveLength(1);
    expect(rows[0].token).toBe(await sha256Hex(token));
    expect(rows[0].token).not.toBe(token);
    const me = await json("GET", "/admin/api/me", undefined, ck(token));
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ role: "owner", email: "o@x.dz", storeId: null });
    expect(JSON.stringify(await json("GET", "/admin/api/me", undefined, ck(token)).then((r) => r.text()))).not.toContain("pass_hash");
  });
  it("me without cookie -> 401; logout deletes the session and clears the cookie", async () => {
    expect((await json("GET", "/admin/api/me")).status).toBe(401);
    await mkUser("o@x.dz", "owner");
    const c = await sessionFor("o@x.dz");
    const out = await json("POST", "/admin/api/logout", undefined, c);
    expect(out.status).toBe(200);
    expect(out.headers.get("set-cookie")).toMatch(/ab_session=;|Max-Age=0/);
    expect((await env.DB.prepare("SELECT COUNT(*) c FROM sessions").first<{ c: number }>())!.c).toBe(0);
    expect((await json("GET", "/admin/api/me", undefined, c)).status).toBe(401);
  });
  it("expired session -> 401", async () => {
    await mkUser("o@x.dz", "owner");
    const c = await sessionFor("o@x.dz");
    await env.DB.prepare("UPDATE sessions SET expires_at=?").bind(new Date(Date.now() - 1000).toISOString()).run();
    expect((await json("GET", "/admin/api/me", undefined, c)).status).toBe(401);
  });
  it("inactive user's session -> 401; inactive user cannot log in", async () => {
    const id = await mkUser("o@x.dz", "owner");
    const c = await sessionFor("o@x.dz");
    await env.DB.prepare("UPDATE users SET active=0 WHERE id=?").bind(id).run();
    expect((await json("GET", "/admin/api/me", undefined, c)).status).toBe(401);
    expect((await login("o@x.dz", PW)).status).toBe(401);
  });
  it("raw token stored in DB (hash value) is not accepted as a cookie", async () => {
    await mkUser("o@x.dz", "owner");
    await sessionFor("o@x.dz");
    const stored = (await env.DB.prepare("SELECT token FROM sessions").first<{ token: string }>())!.token;
    expect((await json("GET", "/admin/api/me", undefined, ck(stored))).status).toBe(401);
  });
});

describe("login rate limit", () => {
  it("5 failures in 15 min -> 6th is 429 even with the right password; success clears", async () => {
    await mkUser("o@x.dz", "owner");
    for (let i = 0; i < 5; i++) expect((await login(i % 2 ? "O@x.dz " : "o@x.dz", "bad")).status).toBe(401);
    expect((await login("o@x.dz", PW)).status).toBe(429);
    // age failures beyond the window -> allowed again
    await env.DB.prepare("UPDATE login_attempts SET at = at - 16*60*1000").run();
    expect((await login("o@x.dz", PW)).status).toBe(200);
    expect((await env.DB.prepare("SELECT COUNT(*) c FROM login_attempts").first<{ c: number }>())!.c).toBe(0);
  });
  it("a concurrent burst of bad logins gets at most 5 x 401", async () => {
    await mkUser("o@x.dz", "owner");
    const rs = await Promise.all(Array.from({ length: 10 }, () => login("o@x.dz", "bad")));
    const codes = rs.map((r) => r.status);
    expect(codes.filter((x) => x === 401).length).toBeLessThanOrEqual(5);
    expect(codes.filter((x) => x === 429).length).toBeGreaterThanOrEqual(5);
  });
  it("also limits unknown emails and does not affect other emails", async () => {
    await mkUser("o@x.dz", "owner");
    for (let i = 0; i < 5; i++) await login("ghost@x.dz", "bad");
    expect((await login("ghost@x.dz", "bad")).status).toBe(429);
    expect((await login("o@x.dz", PW)).status).toBe(200);
  });
});

describe("users admin routes", () => {
  it("owner only", async () => {
    await mkUser("o@x.dz", "owner");
    await mkUser("m@x.dz", "manager", "mamlakat-asaka");
    expect((await json("GET", "/admin/api/users")).status).toBe(401);
    expect((await json("GET", "/admin/api/users", undefined, await sessionFor("m@x.dz"))).status).toBe(403);
    const res = await json("GET", "/admin/api/users", undefined, await sessionFor("o@x.dz"));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain("pass_hash");
    expect(text).not.toContain("pbkdf2");
    expect(JSON.parse(text)).toHaveLength(2);
  });
  it("create validates and the new user can log in", async () => {
    await mkUser("o@x.dz", "owner");
    const c = await sessionFor("o@x.dz");
    const ok = { email: "New@X.dz", name: "New", password: "longenough1", role: "manager", storeId: "mamlakat-asaka" };
    expect((await json("POST", "/admin/api/users", { ...ok, password: "short" }, c)).status).toBe(400);
    expect((await json("POST", "/admin/api/users", { ...ok, storeId: null }, c)).status).toBe(400);
    expect((await json("POST", "/admin/api/users", { ...ok, storeId: "nope" }, c)).status).toBe(400);
    expect((await json("POST", "/admin/api/users", { ...ok, role: "boss" }, c)).status).toBe(400);
    const res = await json("POST", "/admin/api/users", ok, c);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ email: "new@x.dz", role: "manager", storeId: "mamlakat-asaka", active: true });
    expect((await json("POST", "/admin/api/users", ok, c)).status).toBe(409);
    expect((await login("new@x.dz", "longenough1")).status).toBe(200);
    // uploader: storeId forced null
    const up = await json("POST", "/admin/api/users", { ...ok, email: "u@x.dz", role: "uploader", storeId: "mamlakat-asaka" }, c);
    expect((await up.json() as any).storeId).toBeNull();
  });
  it("patch: update fields, deactivate kills sessions, self-protection", async () => {
    const oid = await mkUser("o@x.dz", "owner");
    const mid = await mkUser("m@x.dz", "manager", "mamlakat-asaka");
    const c = await sessionFor("o@x.dz");
    const mc = await sessionFor("m@x.dz");
    expect((await json("PATCH", `/admin/api/users/${oid}`, { active: false }, c)).status).toBe(400);
    expect((await json("PATCH", `/admin/api/users/${oid}`, { role: "manager", storeId: "mamlakat-asaka" }, c)).status).toBe(400);
    expect((await json("PATCH", `/admin/api/users/999`, { name: "x" }, c)).status).toBe(404);
    expect((await json("PATCH", `/admin/api/users/${mid}`, { role: "manager", storeId: "nope" }, c)).status).toBe(400);
    expect((await json("PATCH", `/admin/api/users/${mid}`, { password: "short" }, c)).status).toBe(400);
    const r = await json("PATCH", `/admin/api/users/${mid}`, { name: "Mo", role: "uploader" }, c);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ name: "Mo", role: "uploader", storeId: null });
    expect((await json("PATCH", `/admin/api/users/${mid}`, { password: "brand-new-pass" }, c)).status).toBe(200);
    expect((await json("GET", "/admin/api/me", undefined, mc)).status).toBe(401); // password change drops sessions
    const mc2 = await json("POST", "/admin/api/login", { email: "m@x.dz", password: "brand-new-pass" }).then((x) => ck(cookieOf(x)!));
    expect((await json("PATCH", `/admin/api/users/${mid}`, { active: false }, c)).status).toBe(200);
    expect((await json("GET", "/admin/api/me", undefined, mc2)).status).toBe(401);
    expect((await env.DB.prepare("SELECT COUNT(*) c FROM sessions WHERE user_id=?").bind(mid).first<{ c: number }>())!.c).toBe(0);
  });
});

describe("guards and permission helpers", () => {
  const u = (role: SessionUser["role"], storeId: string | null = null): SessionUser => ({ id: 1, role, storeId, name: "n", email: "e" });
  it("canSeeStore", () => {
    expect(canSeeStore(u("owner"), "a")).toBe(true);
    expect(canSeeStore(u("manager", "a"), "a")).toBe(true);
    expect(canSeeStore(u("manager", "a"), "b")).toBe(false);
    expect(canSeeStore(u("manager", null), "b")).toBe(false);
    expect(canSeeStore(u("uploader"), "b")).toBe(true);
  });
  it("canChangePrice false only for uploader on published", () => {
    expect(canChangePrice(u("uploader"), { status: "published" })).toBe(false);
    expect(canChangePrice(u("uploader"), { status: "draft" })).toBe(true);
    expect(canChangePrice(u("manager", "a"), { status: "published" })).toBe(true);
    expect(canChangePrice(u("owner"), { status: "published" })).toBe(true);
  });

  // A dummy app proving how later routes will use the guards.
  const app = new Hono<{ Bindings: Env; Variables: AuthVars }>();
  app.get("/orders", requireUser("owner", "manager"), (c) => c.json({ ok: true }));
  app.get("/orders/:store", requireUser("owner", "manager"), (c) =>
    canSeeStore(c.var.user, c.req.param("store")) ? c.json({ ok: true }) : c.json({ error: "forbidden" }, 403));
  app.patch("/products/:id", requireUser(), async (c) => {
    const p = await c.env.DB.prepare("SELECT status FROM products WHERE id=?").bind(c.req.param("id")).first<{ status: string }>();
    return p && canChangePrice(c.var.user, p) ? c.json({ ok: true }) : c.json({ error: "forbidden" }, 403);
  });
  const call = (path: string, cookie?: string, method = "GET") =>
    app.request(path, { method, headers: cookie ? { cookie } : {} }, env);

  it("role gating, store scoping, uploader price rule", async () => {
    await mkUser("o@x.dz", "owner");
    await mkUser("ma@x.dz", "manager", "mamlakat-asaka");
    await mkUser("up@x.dz", "uploader");
    const [o, m, up] = [await sessionFor("o@x.dz"), await sessionFor("ma@x.dz"), await sessionFor("up@x.dz")];
    expect((await call("/orders")).status).toBe(401);
    expect((await call("/orders", up)).status).toBe(403);
    expect((await call("/orders", m)).status).toBe(200);
    expect((await call("/orders/mamlakat-asaka", m)).status).toBe(200);
    expect((await call("/orders/bba-wholesale", m)).status).toBe(403);
    expect((await call("/orders/bba-wholesale", o)).status).toBe(200);
    await env.DB.prepare("UPDATE products SET status='published' WHERE id=26").run();
    expect((await call("/products/26", up, "PATCH")).status).toBe(403);
    expect((await call("/products/26", m, "PATCH")).status).toBe(200);
    await env.DB.prepare("UPDATE products SET status='draft' WHERE id=26").run();
    expect((await call("/products/26", up, "PATCH")).status).toBe(200);
    await env.DB.prepare("UPDATE products SET status='published' WHERE id=26").run();
  });
});
