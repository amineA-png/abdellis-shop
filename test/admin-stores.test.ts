import { SELF, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { loginAs } from "./helpers";
import { socialUrl, storePhone } from "../src/routes/admin/stores";

const get = (cookie?: string) => SELF.fetch("https://shop.test/admin/api/stores", { headers: cookie ? { cookie } : {} });
const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  SELF.fetch("https://shop.test/admin/api" + path, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("GET /admin/api/stores", () => {
  it("401 without a session", async () => expect((await get()).status).toBe(401));
  it("owner and uploader see every store, a manager only their own", async () => {
    const all = ((await (await get(await loginAs("owner"))).json()) as any).stores;
    expect(all.map((s: any) => s.id)).toContain("mamlakat-asaka");
    expect(all.length).toBeGreaterThan(1);
    expect(((await (await get(await loginAs("uploader"))).json()) as any).stores.length).toBe(all.length);
    const mine = ((await (await get(await loginAs("manager", "mamlakat-asaka"))).json()) as any).stores;
    expect(mine.map((s: any) => s.id)).toEqual(["mamlakat-asaka"]);
  });
  it("the wholesale store is listed, active, not selling online (migration 0008), after the online store", async () => {
    const all = ((await (await get(await loginAs("owner"))).json()) as any).stores;
    expect(all.find((s: any) => s.id === "bba-wholesale")).toMatchObject({ kind: "wholesale", active: true, sellsOnline: false });
    // Stock, import and product screens default to the first active store: it must stay the online shop's store.
    expect(all[0].id).toBe("mamlakat-asaka");
    expect(all.findIndex((s: any) => s.id === "bba-wholesale")).toBeGreaterThan(0);
  });
});

describe("store phone and social link normalisation", () => {
  it("phones become E.164", () => {
    expect(storePhone("0772 99 75 27")).toBe("+213772997527");
    expect(storePhone("05.59.86.07.05")).toBe("+213559860705");
    expect(storePhone("+213 772997527")).toBe("+213772997527");
    expect(storePhone("00213661234567")).toBe("+213661234567");
    expect(storePhone("021 23 45 67")).toBe("+21321234567");
    expect(storePhone("035 68 12 34")).toBe("+21335681234");
    expect(storePhone("0872997527")).toBeNull();
    expect(storePhone("12345")).toBeNull();
    expect(storePhone("")).toBeNull();
  });
  it("instagram / facebook: handle, URL with or without scheme, other sites refused", () => {
    expect(socialUrl("instagram", "")).toBe("");
    expect(socialUrl("instagram", "@mamelakate_asaka_16")).toBe("https://www.instagram.com/mamelakate_asaka_16/");
    expect(socialUrl("instagram", "abdellis.dz")).toBe("https://www.instagram.com/abdellis.dz/");
    expect(socialUrl("instagram", "https://www.instagram.com/abdellis/?igsh=abc123")).toBe("https://www.instagram.com/abdellis/");
    expect(socialUrl("instagram", "instagram.com/abdellis")).toBe("https://instagram.com/abdellis");
    expect(socialUrl("instagram", "http://instagram.com/abdellis")).toBe("https://instagram.com/abdellis");
    expect(socialUrl("instagram", "https://instagram.com.evil.dz/x")).toBeNull();
    expect(socialUrl("instagram", "https://evil.dz/instagram.com")).toBeNull();
    expect(socialUrl("instagram", "https://instagram.com@evil.dz/")).toBeNull();
    expect(socialUrl("instagram", "javascript:alert(1)")).toBeNull();
    expect(socialUrl("instagram", "https://www.facebook.com/abdellis")).toBeNull();
    expect(socialUrl("facebook", "https://www.facebook.com/profile.php?id=1000#x")).toBe("https://www.facebook.com/profile.php?id=1000");
    expect(socialUrl("facebook", "https://fb.com/abdellis")).toBe("https://fb.com/abdellis");
    expect(socialUrl("facebook", "m.facebook.com/abdellis")).toBe("https://m.facebook.com/abdellis");
    expect(socialUrl("facebook", "abdellis.shoes")).toBe("https://www.facebook.com/abdellis.shoes");
    expect(socialUrl("facebook", "https://www.instagram.com/abdellis/")).toBeNull();
    expect(socialUrl("facebook", "two words")).toBeNull();
  });
});

describe("owner store routes", () => {
  it("full list and one store: every field, owner only", async () => {
    const owner = await loginAs("owner");
    const r = await call("GET", "/stores/full", owner);
    expect(r.status).toBe(200);
    const stores = ((await r.json()) as any).stores;
    expect(stores.map((s: any) => s.id)).toEqual(expect.arrayContaining(["mamlakat-asaka", "bba-wholesale"]));
    expect(stores.find((s: any) => s.id === "mamlakat-asaka")).toEqual({
      id: "mamlakat-asaka", nameAr: "مملكة أساكا", nameFr: "Mamlakat Asaka", nameEn: "Mamlakat Asaka", wilaya: 16,
      addressAr: "بازار بوخاري، الجزائر", addressFr: "Bazar Boukhari, Alger", lat: 36.66955, lng: 3.09508,
      phones: ["+213772997527", "+213559860705"], instagram: "https://www.instagram.com/mamelakate_asaka_16/", facebook: "",
      hoursFr: "", hoursAr: "", kind: "retail", sellsOnline: true, brand: "mamlakat-asaka", active: true,
    });
    const one = await call("GET", "/stores/bba-wholesale", owner);
    expect(await one.json()).toMatchObject({ id: "bba-wholesale", kind: "wholesale", wilaya: 34, active: true, sellsOnline: false, phones: [] });
    expect((await call("GET", "/stores/nope", owner)).status).toBe(404);
    for (const role of ["manager", "uploader"] as const) {
      const ck = await loginAs(role, "mamlakat-asaka");
      expect((await call("GET", "/stores/full", ck)).status).toBe(403);
      expect((await call("GET", "/stores/bba-wholesale", ck)).status).toBe(403);
      expect((await call("PATCH", "/stores/bba-wholesale", ck, { instagram: "" })).status).toBe(403);
      expect((await call("POST", "/stores", ck, { id: "x-store", nameAr: "س", nameFr: "X", wilaya: 16 })).status).toBe(403);
    }
    expect((await call("GET", "/stores/full")).status).toBe(401);
  });

  it("PATCH fills in the wholesale store's details, normalised", async () => {
    const owner = await loginAs("owner");
    const res = await call("PATCH", "/stores/bba-wholesale", owner, {
      addressFr: "  Cité 1000 logements, BBA ", addressAr: "حي 1000 مسكن، برج بوعريريج",
      phones: ["0661 23 45 67", "035 68 12 34", "+213661234567"], lat: 36.0731, lng: 4.7608,
      instagram: "@abdellis_gros", facebook: "https://www.facebook.com/abdellis.gros", hoursFr: "Sam–Jeu 9h–18h", hoursAr: "السبت–الخميس 9–18",
    });
    expect(res.status).toBe(200);
    const s = (await res.json()) as any;
    expect(s).toMatchObject({
      id: "bba-wholesale", addressFr: "Cité 1000 logements, BBA", phones: ["+213661234567", "+21335681234"], lat: 36.0731, lng: 4.7608,
      instagram: "https://www.instagram.com/abdellis_gros/", facebook: "https://www.facebook.com/abdellis.gros",
      hoursFr: "Sam–Jeu 9h–18h", hoursAr: "السبت–الخميس 9–18", kind: "wholesale", sellsOnline: false, active: true,
      nameFr: "Abdelli’s Gros - Bordj Bou Arréridj", wilaya: 34,
    });
    const row = await env.DB.prepare("SELECT phones, instagram, hours_fr FROM stores WHERE id = 'bba-wholesale'").first<any>();
    expect(JSON.parse(row.phones)).toEqual(["+213661234567", "+21335681234"]);
    expect(row.instagram).toBe("https://www.instagram.com/abdellis_gros/");
    // Active, so it now has a stock row (qty 0) for every visible variant.
    const n = await env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM variants WHERE hidden = 0) v, (SELECT COUNT(*) FROM stock WHERE store_id = 'bba-wholesale') s",
    ).first<any>();
    expect(n.s).toBe(n.v);
    // Clearing works too.
    const cleared = (await (await call("PATCH", "/stores/bba-wholesale", owner, { instagram: "", lat: null, lng: null, phones: [] })).json()) as any;
    expect(cleared).toMatchObject({ instagram: "", lat: null, lng: null, phones: [] });
  });

  it("PATCH validation", async () => {
    const owner = await loginAs("owner");
    const bad = async (body: unknown) => {
      const r = await call("PATCH", "/stores/bba-wholesale", owner, body);
      expect(r.status).toBe(400);
      return (await r.json()) as any;
    };
    expect(await bad({ sellsOnline: true })).toEqual({ error: "wholesale cannot sell online" });
    expect(await bad({ kind: "wholesale", sellsOnline: true })).toEqual({ error: "wholesale cannot sell online" });
    expect(await bad({ instagram: "https://evil.dz/abdellis" })).toEqual({ error: "invalid", fields: ["instagram"] });
    expect(await bad({ facebook: "https://www.instagram.com/x/" })).toEqual({ error: "invalid", fields: ["facebook"] });
    expect(await bad({ phones: ["0772 99 75 27", "123"] })).toEqual({ error: "invalid", fields: ["phones"] });
    expect(await bad({ phones: ["0661234561", "0661234562", "0661234563", "0661234564", "0661234565"] })).toEqual({ error: "invalid", fields: ["phones"] });
    expect(await bad({ lat: 91, lng: 3 })).toEqual({ error: "invalid", fields: ["lat"] });
    expect(await bad({ lat: 36, lng: -181 })).toEqual({ error: "invalid", fields: ["lng"] });
    expect(await bad({ lat: 36.1, lng: null })).toEqual({ error: "invalid", fields: ["lat", "lng"] });
    expect(await bad({ wilaya: 70 })).toEqual({ error: "unknown_wilaya", codes: [70] });
    expect(await bad({ nameFr: "  " })).toEqual({ error: "invalid", fields: ["nameFr"] });
    expect(await bad({ kind: "outlet" })).toEqual({ error: "invalid", fields: ["kind"] });
    expect(await bad({ brand: "nope" })).toEqual({ error: "invalid", fields: ["brand"] });
    expect((await bad(null)).error).toBe("invalid");
    expect((await call("PATCH", "/stores/nope", owner, { instagram: "" })).status).toBe(404);
    // A retail store may sell online; turning it into wholesale needs selling online off.
    expect((await call("PATCH", "/stores/mamlakat-asaka", owner, { kind: "wholesale" })).status).toBe(400);
    const s = await env.DB.prepare("SELECT kind, sells_online, active FROM stores WHERE id = 'mamlakat-asaka'").first<any>();
    expect(s).toEqual({ kind: "retail", sells_online: 1, active: 1 });
  });

  it("POST creates a store (inactive by default); an active one gets zero stock rows; ids are unique slugs", async () => {
    const owner = await loginAs("owner");
    const res = await call("POST", "/stores", owner, { id: "oran-centre", nameAr: "عبدليس وهران", nameFr: "Abdellis Oran", wilaya: 31, phones: ["0550 11 22 33"] });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      id: "oran-centre", nameAr: "عبدليس وهران", nameFr: "Abdellis Oran", nameEn: "", wilaya: 31, addressAr: "", addressFr: "",
      lat: null, lng: null, phones: ["+213550112233"], instagram: "", facebook: "", hoursFr: "", hoursAr: "",
      kind: "retail", sellsOnline: false, brand: "abdellis", active: false,
    });
    expect((await env.DB.prepare("SELECT COUNT(*) n FROM stock WHERE store_id = 'oran-centre'").first<{ n: number }>())!.n).toBe(0);
    expect((await call("POST", "/stores", owner, { id: "oran-centre", nameAr: "ب", nameFr: "B", wilaya: 31 })).status).toBe(409);

    const act = await call("POST", "/stores", owner, { id: "setif-1", nameAr: "سطيف", nameFr: "Sétif", wilaya: 19, active: true, sellsOnline: true });
    expect(act.status).toBe(201);
    const n = await env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM variants WHERE hidden = 0) v, (SELECT COUNT(*) FROM stock WHERE store_id = 'setif-1' AND qty = 0) s",
    ).first<any>();
    expect(n.s).toBe(n.v);
    // Visible in the picker for stock screens.
    expect(((await (await get(owner)).json()) as any).stores.map((s: any) => s.id)).toContain("setif-1");
    await env.DB.prepare("DELETE FROM stock WHERE store_id = 'setif-1'").run();
    await env.DB.prepare("DELETE FROM stores WHERE id = 'setif-1'").run();

    for (const id of ["ab", "Oran", "oran centre", "-oran", "full", "x".repeat(41), ""])
      expect((await call("POST", "/stores", owner, { id, nameAr: "ب", nameFr: "B", wilaya: 31 })).status).toBe(400);
    expect((await call("POST", "/stores", owner, { id: "no-wilaya", nameAr: "ب", nameFr: "B" })).status).toBe(400);
    expect((await call("POST", "/stores", owner, { id: "gros-2", nameAr: "ب", nameFr: "B", wilaya: 16, kind: "wholesale", sellsOnline: true })).status).toBe(400);
    expect((await call("POST", "/stores", owner, { id: "bad-wil", nameAr: "ب", nameFr: "B", wilaya: 0 })).status).toBe(400);
  });

  it("stores cannot be deleted", async () => {
    const owner = await loginAs("owner");
    const r = await call("DELETE", "/stores/oran-centre", owner);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(await env.DB.prepare("SELECT 1 FROM stores WHERE id = 'oran-centre'").first()).not.toBeNull();
  });
});
