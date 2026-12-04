import { Hono } from "hono";
import type { Env } from "./env";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", async (c) => {
  const row = await c.env.DB.prepare("SELECT 1 AS one").first<{ one: number }>();
  return c.json({ ok: true, db: row?.one === 1 });
});

// Anything not handled above is served from the static site in public/.
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
