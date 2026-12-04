import type { MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Context } from "hono";
import type { Env } from "../env";

export type Role = "owner" | "manager" | "uploader";
export type SessionUser = { id: number; role: Role; storeId: string | null; name: string; email: string };
export type AuthVars = { user: SessionUser };
export type AuthEnv = { Bindings: Env; Variables: AuthVars };

export const COOKIE = "ab_session";
export const SESSION_SECONDS = 30 * 24 * 3600;
// Iterations for NEW hashes. Workers' WebCrypto caps PBKDF2 at 100 000. If logins hit the CPU limit (error 1102), lower
// this (and PBKDF2_ITERATIONS in scripts/password-hash.mjs): stored hashes keep verifying, each at its own count.
export const ITERATIONS = 100000;
/** Any stored hash from 1 to this many iterations verifies, independent of ITERATIONS. */
export const MAX_ITERATIONS = 100000;

const enc = new TextEncoder();
const toB64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
const b64url = (buf: Uint8Array) => toB64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function derive(pw: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${toB64(salt)}$${toB64(await derive(pw, salt, ITERATIONS))}`;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return d === 0;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > MAX_ITERATIONS) return false;
  try {
    const got = new Uint8Array(await derive(pw, fromB64(parts[2]), iterations));
    return timingSafeEqual(got, fromB64(parts[3]));
  } catch {
    return false;
  }
}

export async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  return [...d].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** Creates a session row (storing only the token hash) and sets the cookie with the raw token. */
export async function startSession(c: Context<AuthEnv>, userId: number): Promise<void> {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await c.env.DB.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256Hex(token), userId, expires).run();
  setCookie(c, COOKIE, token, { httpOnly: true, secure: true, sameSite: "Strict", path: "/", maxAge: SESSION_SECONDS });
}

export async function endSession(c: Context<AuthEnv>): Promise<void> {
  const token = getCookie(c, COOKIE);
  if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(await sha256Hex(token)).run();
  deleteCookie(c, COOKIE, { path: "/", secure: true });
}

type Row = { user_id: number; expires_at: string; email: string; name: string; role: Role; store_id: string | null };

/** 401 unless a valid session of an active user; 403 if roles are given and the user's role is not among them. */
export function requireUser(...roles: Role[]): MiddlewareHandler<AuthEnv> {
  return async (c, next) => {
    const token = getCookie(c, COOKIE);
    if (!token) return c.json({ error: "unauthorized" }, 401);
    const tokenHash = await sha256Hex(token);
    const row = await c.env.DB.prepare(
      `SELECT s.user_id, s.expires_at, u.email, u.name, u.role, u.store_id
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND u.active = 1`,
    ).bind(tokenHash).first<Row>();
    if (!row) return c.json({ error: "unauthorized" }, 401);
    if (Date.parse(row.expires_at) <= Date.now()) {
      await c.env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(tokenHash).run();
      return c.json({ error: "unauthorized" }, 401);
    }
    const user: SessionUser = { id: row.user_id, role: row.role, storeId: row.store_id, name: row.name, email: row.email };
    if (roles.length && !roles.includes(user.role)) return c.json({ error: "forbidden" }, 403);
    c.set("user", user);
    await next();
  };
}

/** owner and uploader: every store; manager: only their own. (Order access for uploaders is blocked by route role gating.) */
export function canSeeStore(user: Pick<SessionUser, "role" | "storeId">, storeId: string): boolean {
  if (user.role === "manager") return user.storeId !== null && user.storeId === storeId;
  return true;
}

/** Uploaders may not change the price of a published product. */
export function canChangePrice(user: Pick<SessionUser, "role">, product: { status: string }): boolean {
  return !(user.role === "uploader" && product.status === "published");
}
