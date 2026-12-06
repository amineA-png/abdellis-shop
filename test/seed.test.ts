import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const one = <T>(sql: string, ...b: unknown[]) => env.DB.prepare(sql).bind(...b).first<T>();

describe("seed data", () => {
  it("has 69 wilayas with BBA at 34", async () => {
    expect((await one<{ n: number }>("SELECT COUNT(*) n FROM wilayas"))!.n).toBe(69);
    expect((await one<{ name_fr: string }>("SELECT name_fr FROM wilayas WHERE code=34"))!.name_fr).toBe("Bordj Bou Arréridj");
  });

  it("applies courier codes and fees", async () => {
    const w60 = await one<any>("SELECT * FROM wilayas WHERE code=60");
    expect(w60).toMatchObject({ courier_code: 5, fee_home: 600, fee_desk: 400 });
    expect(await one<any>("SELECT * FROM wilayas WHERE code=11")).toMatchObject({ courier_code: 11, fee_home: 1000, fee_desk: 700 });
    expect(await one<any>("SELECT * FROM wilayas WHERE code=16")).toMatchObject({ fee_home: 600, fee_desk: 400 });
  });

  it("seeds stores and brands", async () => {
    const s = await one<any>("SELECT * FROM stores WHERE id='mamlakat-asaka'");
    expect(s).toMatchObject({ sells_online: 1, kind: "retail", brand: "mamlakat-asaka", wilaya: 16, active: 1, lat: 36.66955, lng: 3.09508 });
    expect(JSON.parse(s.phones)).toEqual(["+213772997527", "+213559860705"]);
    // Migration 0008 switches the wholesale store on (never selling online) and adds the social / opening-hours columns.
    expect(await one<any>("SELECT * FROM stores WHERE id='bba-wholesale'")).toMatchObject({ kind: "wholesale", wilaya: 34, sells_online: 0, active: 1, instagram: "", facebook: "", hours_fr: "", hours_ar: "" });
    expect(s).toMatchObject({ instagram: "https://www.instagram.com/mamelakate_asaka_16/", facebook: "", hours_fr: "", hours_ar: "" });
    expect((await one<{ n: number }>("SELECT COUNT(*) n FROM brands"))!.n).toBe(2);
  });

  it("seeds settings", async () => {
    const v = async (k: string) => JSON.parse((await one<{ value: string }>("SELECT value FROM settings WHERE key=?", k))!.value);
    expect(await v("delivery")).toEqual({ freeFrom: 9000, exchangeDays: 7 });
    expect(await v("whatsapp")).toBe("213772997527");
    expect(await v("phones")).toEqual(["0772 99 75 27", "0559 86 07 05"]);
    expect((await v("ccp")).enabled).toBe(false);
  });

  it("seeds the 5 real published products", async () => {
    expect((await one<{ n: number }>("SELECT COUNT(*) n FROM products WHERE status='published'"))!.n).toBe(5);
    expect((await one<{ n: number }>("SELECT COUNT(*) n FROM products"))!.n).toBe(5);
    const nuage = await one<{ id: number }>("SELECT id FROM products WHERE name_fr='Nuage'");
    expect((await one<{ n: number }>("SELECT COUNT(*) n FROM variants WHERE product_id=?", nuage!.id))!.n).toBe(18);
    expect((await one<{ n: number }>("SELECT COUNT(*) n FROM photos WHERE product_id=? AND r2_key LIKE 'seed/%'", nuage!.id))!.n).toBe(1);
  });

  it("gives every variant a zero stock row in mamlakat-asaka", async () => {
    const r = await one<any>("SELECT (SELECT COUNT(*) FROM variants) v, (SELECT COUNT(*) FROM stock WHERE store_id='mamlakat-asaka' AND qty=0) s");
    expect(r.v).toBe(18 + 10 * 2 + 6 * 3 + 6 + 6);
    expect(r.s).toBe(r.v);
  });
});
