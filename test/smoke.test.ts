import { SELF, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";

describe("worker skeleton", () => {
  it("serves the current site at /", async () => {
    const res = await SELF.fetch("https://shop.test/");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Abdelli’s"); // brand as written since the rename (typographic apostrophe)
  });

  it("serves the custom 404 page, with status 404, for unknown paths (assets not_found_handling)", async () => {
    for (const path of ["/no-such-page", "/deep/nested/path.html"]) {
      const res = await SELF.fetch("https://shop.test" + path);
      expect(res.status, path).toBe(404);
      const html = await res.text();
      expect(html).toContain('data-page="notfound"');
      expect(html).toContain('<base href="/">'); // so its relative styles.css / data.js / app.js load from any depth
    }
    expect((await SELF.fetch("https://shop.test/order.html")).status).toBe(200);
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
