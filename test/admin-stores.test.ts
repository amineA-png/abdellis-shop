import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { loginAs } from "./helpers";

const get = (cookie?: string) => SELF.fetch("https://shop.test/admin/api/stores", { headers: cookie ? { cookie } : {} });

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
});
