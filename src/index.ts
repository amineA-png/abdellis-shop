import { Hono } from "hono";
import type { Env } from "./env";
import { catalog } from "./routes/catalog";
import { orders } from "./routes/orders";
import { photos } from "./routes/photos";
import { adminAuth } from "./routes/admin/auth";
import { adminUsers } from "./routes/admin/users";
import { adminOrders } from "./routes/admin/orders";
import { adminProducts } from "./routes/admin/products";
import { adminStock } from "./routes/admin/stock";
import { adminStores } from "./routes/admin/stores";
import { adminImport } from "./routes/admin/import";
import { adminSettings } from "./routes/admin/settings";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", async (c) => {
  const row = await c.env.DB.prepare("SELECT 1 AS one").first<{ one: number }>();
  return c.json({ ok: true, db: row?.one === 1 });
});

app.route("/", catalog);
app.route("/", photos);
app.route("/", orders);
app.route("/", adminAuth);
app.route("/", adminUsers);
app.route("/", adminOrders);
app.route("/", adminProducts);
app.route("/", adminStock);
app.route("/", adminStores);
app.route("/", adminImport);
app.route("/", adminSettings);

// Anything not handled above is served from the static site in public/.
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
