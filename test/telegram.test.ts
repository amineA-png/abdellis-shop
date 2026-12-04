import { SELF, env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notifyNewOrder } from "../src/lib/telegram";

// Outbound fetch is mocked with vi.spyOn(globalThis, "fetch"); it also intercepts calls made by the Worker under SELF.fetch.
const TG = "https://api.telegram.org/bottest-token/sendMessage";
const order = {
  number: "AB-261204-1234", total: 6500, name: "Amine <b>Test</b>", phone: "+213559860705", wilaya: 16, payment: "cod", delivery: "home",
  storeId: null, items: [{ name: "Sneaker", color: "white", size: 38, qty: 2 }],
};
const setChat = (chatId: string) =>
  env.DB.prepare("INSERT INTO settings (key,value) VALUES ('telegram',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify({ chatId })).run();
let spy: ReturnType<typeof vi.spyOn>;
const real = globalThis.fetch;
const tgCalls = () => spy.mock.calls.filter((c: any[]) => String(c[0]).startsWith("https://api.telegram.org/"));

beforeEach(async () => {
  await setChat("-100123");
  spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (i: any, init?: any) =>
    String(i instanceof Request ? i.url : i).startsWith("https://api.telegram.org/") ? new Response('{"ok":true}') : real(i, init));
});
afterEach(() => vi.restoreAllMocks());

describe("notifyNewOrder", () => {
  it("sends a plain-text French message to the chat", async () => {
    await notifyNewOrder(env, order);
    expect(tgCalls()).toHaveLength(1);
    const [url, init] = tgCalls()[0] as [string, RequestInit];
    expect(url).toBe(TG);
    const b = JSON.parse(init.body as string);
    expect(b.chat_id).toBe("-100123");
    expect(b.parse_mode).toBeUndefined();
    expect(b.text).toContain("Nouvelle commande AB-261204-1234");
    expect(b.text).toContain("Amine <b>Test</b> · 0559 86 07 05");
    expect(b.text).toMatch(/^16 - .+ · Livraison à domicile$/m);
    expect(b.text).toContain("Paiement : À la livraison");
    expect(b.text).toContain("• Sneaker — white taille 38 × 2");
    expect(b.text).toContain("Total : 6 500 DA");
    expect(b.text).toContain("https://abdellis.com/admin/#/orders/AB-261204-1234");
  });

  it("labels pickup with the store name and other payments", async () => {
    await notifyNewOrder(env, { ...order, delivery: "pickup", storeId: "mamlakat-asaka", payment: "baridimob" });
    const b = JSON.parse((tgCalls()[0][1] as RequestInit).body as string);
    expect(b.text).toMatch(/Retrait en magasin \(.+\)/);
    expect(b.text).toContain("Paiement : BaridiMob");
  });

  it("truncates to 4000 characters", async () => {
    await notifyNewOrder(env, { ...order, items: Array.from({ length: 400 }, () => ({ name: "X".repeat(30), color: "c", size: 40, qty: 1 })) });
    expect(JSON.parse((tgCalls()[0][1] as RequestInit).body as string).text.length).toBeLessThanOrEqual(4000);
  });

  it("does nothing without a token", async () => {
    await notifyNewOrder({ ...env, TELEGRAM_TOKEN: undefined }, order);
    expect(tgCalls()).toHaveLength(0);
  });

  it("does nothing without a chat id", async () => {
    await setChat("");
    await notifyNewOrder(env, order);
    expect(tgCalls()).toHaveLength(0);
    await env.DB.prepare("DELETE FROM settings WHERE key='telegram'").run();
    await notifyNewOrder(env, order);
    expect(tgCalls()).toHaveLength(0);
  });

  it("never throws when fetch rejects or Telegram errors", async () => {
    spy.mockRejectedValue(new Error("https://api.telegram.org/bottest-token boom"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(notifyNewOrder(env, order)).resolves.toBeUndefined();
    expect(JSON.stringify(err.mock.calls)).not.toContain("test-token");
    spy.mockResolvedValue(new Response("no", { status: 500 }));
    await expect(notifyNewOrder(env, order)).resolves.toBeUndefined();
  });

  it("aborts after 5 s", async () => {
    vi.useFakeTimers();
    spy.mockImplementation((_u: any, init?: any) => new Promise((_r, rej) => init.signal.addEventListener("abort", () => rej(new Error("aborted")))));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const p = notifyNewOrder(env, order);
    await vi.advanceTimersByTimeAsync(5100);
    await expect(p).resolves.toBeUndefined();
    vi.useRealTimers();
  });
});

describe("POST /api/orders alert", () => {
  const vidBody = (over: any = {}) => ({
    items: [{ productId: 26, color: "white", size: 38, qty: 1 }], name: "Amine Test", phone: "0559860705", wilaya: 16,
    commune: "Bab Ezzouar", address: "12 rue des Oliviers", delivery: "home", payment: "cod", lang: "fr", ...over,
  });
  const post = (b: any) => SELF.fetch("https://shop.test/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM orders").run();
    await env.DB.prepare("UPDATE products SET status='published' WHERE id=26").run();
    await env.DB.prepare("UPDATE stock SET qty=3 WHERE store_id='mamlakat-asaka' AND variant_id IN (SELECT id FROM variants WHERE product_id=26 AND color='white' AND size=38)").run();
  });

  it("alerts on 201 with the order number", async () => {
    const res = await post(vidBody());
    expect(res.status).toBe(201);
    const j: any = await res.json();
    await vi.waitFor(() => expect(tgCalls()).toHaveLength(1));
    expect(JSON.parse((tgCalls()[0][1] as RequestInit).body as string).text).toContain(j.number);
  });

  it("still returns 201 when the alert fails", async () => {
    spy.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post(vidBody())).status).toBe(201);
    await vi.waitFor(() => expect(tgCalls()).toHaveLength(1)); // let the background alert settle before the next test
  });

  it("does not alert on 409 or 400", async () => {
    await env.DB.prepare("UPDATE stock SET qty=0").run();
    expect((await post(vidBody())).status).toBe(409);
    expect((await post(vidBody({ name: "x" }))).status).toBe(400);
    await new Promise((r) => setTimeout(r, 50));
    expect(tgCalls()).toHaveLength(0);
  });
});
