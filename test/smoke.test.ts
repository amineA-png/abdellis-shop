import { SELF, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";

describe("worker skeleton", () => {
  it("serves the current site at /", async () => {
    const res = await SELF.fetch("https://shop.test/");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Abdellis");
  });

  it("reports health with a live D1 connection", async () => {
    const res = await SELF.fetch("https://shop.test/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: true });
  });

  it("applies the schema migration", async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('products','orders','stock','wilayas')",
    ).all();
    expect(results).toHaveLength(4);
  });
});
