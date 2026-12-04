import { Hono } from "hono";
import { z } from "zod";
import { canChangePrice, requireUser, type AuthEnv } from "../../lib/auth";
import { IMAGE_TYPES } from "../photos";

export const adminProducts = new Hono<AuthEnv>();
const staff = requireUser("owner", "manager", "uploader");
adminProducts.use("/admin/api/products", staff);
adminProducts.use("/admin/api/products/*", staff);
adminProducts.use("/admin/api/photos/*", staff);

const MAX_PHOTO = 5 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const STATUSES = ["draft", "published", "archived"] as const;

const err = (c: any, error: string, status: 400 | 403 | 404 | 413 | 415 | 500, extra: object = {}) => c.json({ error, ...extra }, status);

const name = z.string().trim().min(1).max(200);
const text = z.string().trim().max(5000);
const int = (min: number, max: number) => z.number().int().min(min).max(max);
const color = z.string().regex(/^[A-Za-z0-9_-]{1,30}$/);

const fields = {
  cat: z.enum(["men", "women", "kids"]),
  type: z.enum(["sneaker", "boot", "loafer", "sandal", "clog"]),
  origin: z.enum(["local", "import"]),
  price: int(0, 10_000_000),
  was: int(0, 10_000_000),
  wholesalePrice: int(0, 10_000_000),
  tag: z.enum(["", "new", "best"]), // the storefront only knows these badges (and renders the value)
  brand: z.string().min(1).max(50),
  status: z.enum(STATUSES),
  colors: z.array(color).min(1).max(12).refine((a) => new Set(a).size === a.length),
  sizes: z.tuple([int(15, 50), int(15, 50)]).refine(([a, b]) => a <= b && b - a < 30),
};
const descs = z.object({ ar: text.optional(), fr: text.optional(), en: text.optional() });
const createSchema = z.object({
  names: z.object({ ar: name, fr: name, en: z.string().trim().max(200).optional() }),
  descs: descs.optional(),
  cat: fields.cat, type: fields.type, origin: fields.origin, price: fields.price,
  was: fields.was.optional(), wholesalePrice: fields.wholesalePrice.optional(), tag: fields.tag.optional(),
  brand: fields.brand.optional(), status: fields.status.optional(), colors: fields.colors, sizes: fields.sizes,
});
const patchSchema = z.object({
  names: z.object({ ar: name.optional(), fr: name.optional(), en: z.string().trim().max(200).optional() }),
  descs,
  cat: fields.cat, type: fields.type, origin: fields.origin, price: fields.price, was: fields.was,
  wholesalePrice: fields.wholesalePrice, tag: fields.tag, brand: fields.brand, status: fields.status,
  colors: fields.colors, sizes: fields.sizes,
}).partial();

const MAX_VARIANTS = 120;
const tooMany = (colors: unknown[], [min, max]: number[]) => colors.length * (max - min + 1) > MAX_VARIANTS;

const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "product";

async function uniqueSlug(db: D1Database, base: string): Promise<string> {
  const taken = new Set(
    (await db.prepare("SELECT slug FROM products WHERE slug = ? OR slug LIKE ?").bind(base, base + "-%").all<{ slug: string }>()).results.map((r) => r.slug),
  );
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

/**
 * Makes the product's visible variants exactly colors x sizes. Missing ones are created (with a qty 0 stock row per active store);
 * variants that fall outside are deleted when they carry no stock and no order lines, hidden otherwise; returning ones are unhidden.
 */
function syncVariants(db: D1Database, id: number, colors: string[], [min, max]: [number, number]): D1PreparedStatement[] {
  const want: { color: string; size: number; sku: string }[] = [];
  for (const c of colors) for (let s = min; s <= max; s++) want.push({ color: c, size: s, sku: `${id}-${c}-${s}` });
  const wantJson = JSON.stringify(want.map((w) => w.sku));
  const unwanted = "product_id = ?1 AND sku NOT IN (SELECT value FROM json_each(?2))";
  const free = "NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.variant_id = variants.id) AND NOT EXISTS (SELECT 1 FROM stock st WHERE st.variant_id = variants.id AND st.qty > 0)";
  return [
    db.prepare(`DELETE FROM stock WHERE variant_id IN (SELECT id FROM variants WHERE ${unwanted} AND ${free})`).bind(id, wantJson),
    db.prepare(`DELETE FROM variants WHERE ${unwanted} AND ${free}`).bind(id, wantJson),
    db.prepare(`UPDATE variants SET hidden = 1 WHERE ${unwanted}`).bind(id, wantJson),
    ...want.map((w) =>
      db.prepare("INSERT INTO variants (product_id, color, size, sku) VALUES (?, ?, ?, ?) ON CONFLICT(sku) DO UPDATE SET hidden = 0")
        .bind(id, w.color, w.size, w.sku),
    ),
    db.prepare(
      `INSERT OR IGNORE INTO stock (variant_id, store_id, qty)
       SELECT v.id, s.id, 0 FROM variants v, stores s WHERE v.product_id = ? AND v.hidden = 0 AND s.active = 1`,
    ).bind(id),
  ];
}

async function detail(db: D1Database, id: number) {
  const [p, ph, vs] = await db.batch<any>([
    db.prepare("SELECT * FROM products WHERE id = ?").bind(id),
    db.prepare("SELECT id, r2_key, color, sort FROM photos WHERE product_id = ? ORDER BY sort, id").bind(id),
    db.prepare("SELECT sku, color, size FROM variants WHERE product_id = ? AND hidden = 0 ORDER BY color, size").bind(id),
  ]).then((r) => r.map((x) => x.results));
  const row = p[0];
  if (!row) return null;
  const sizes = vs.map((v: any) => v.size as number);
  return {
    id: row.id, slug: row.slug, brand: row.brand,
    names: { ar: row.name_ar, fr: row.name_fr, en: row.name_en },
    descs: { ar: row.desc_ar, fr: row.desc_fr, en: row.desc_en },
    cat: row.cat, type: row.type, origin: row.origin,
    price: row.price, was: row.was, wholesalePrice: row.wholesale_price, tag: row.tag, status: row.status,
    colors: [...new Set<string>(vs.map((v: any) => v.color))],
    sizes: sizes.length ? [Math.min(...sizes), Math.max(...sizes)] : [0, 0],
    photos: ph.map((x: any) => ({ id: x.id, key: x.r2_key, url: "/photos/" + x.r2_key, color: x.color, sort: x.sort })),
    variants: vs,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function brandExists(db: D1Database, brand: string) {
  return !!(await db.prepare("SELECT 1 FROM brands WHERE id = ?").bind(brand).first());
}

adminProducts.get("/admin/api/products", async (c) => {
  const status = c.req.query("status");
  const where = status && (STATUSES as readonly string[]).includes(status) ? "WHERE p.status = ?" : "";
  const stmt = c.env.DB.prepare(
    `SELECT p.id, p.slug, p.brand, p.name_ar, p.name_fr, p.name_en, p.cat, p.type, p.price, p.status,
            (SELECT r2_key FROM photos WHERE product_id = p.id ORDER BY sort, id LIMIT 1) AS photo,
            (SELECT COUNT(*) FROM photos WHERE product_id = p.id) AS photo_count
       FROM products p ${where} ORDER BY p.id DESC`,
  );
  const rows = (await (where ? stmt.bind(status) : stmt).all<any>()).results;
  return c.json({
    products: rows.map((r) => ({
      id: r.id, slug: r.slug, brand: r.brand, names: { ar: r.name_ar, fr: r.name_fr, en: r.name_en },
      cat: r.cat, type: r.type, price: r.price, status: r.status, photo: r.photo ? "/photos/" + r.photo : "", photoCount: r.photo_count,
    })),
  });
});

adminProducts.get("/admin/api/products/:id{[0-9]+}", async (c) => {
  const p = await detail(c.env.DB, Number(c.req.param("id")));
  return p ? c.json(p) : err(c, "not_found", 404);
});

adminProducts.post("/admin/api/products", async (c) => {
  const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return err(c, "invalid", 400);
  const b = parsed.data;
  const db = c.env.DB;
  if (tooMany(b.colors, b.sizes)) return err(c, "too_many_variants", 400);
  const brand = b.brand ?? "abdellis";
  if (!(await brandExists(db, brand))) return err(c, "invalid", 400, { fields: ["brand"] });
  // Uploaders can only create drafts; publishing is for owner/manager.
  const status = c.var.user.role === "uploader" ? "draft" : (b.status ?? "draft");

  const slug0 = slugify(b.names.fr);
  let id: number | null = null;
  for (let attempt = 0; attempt < 3 && id === null; attempt++) {
    const slug = await uniqueSlug(db, slug0);
    try {
      const r = await db.prepare(
        `INSERT INTO products (slug, brand, name_ar, name_fr, name_en, desc_ar, desc_fr, desc_en, cat, type, origin, price, was, wholesale_price, tag, status, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')) RETURNING id`,
      ).bind(
        slug, brand, b.names.ar, b.names.fr, b.names.en ?? "", b.descs?.ar ?? "", b.descs?.fr ?? "", b.descs?.en ?? "",
        b.cat, b.type, b.origin, b.price, b.was ?? 0, b.wholesalePrice ?? null, b.tag ?? "", status,
      ).first<{ id: number }>();
      id = r!.id;
    } catch (e) {
      if (!/UNIQUE/i.test(String(e))) throw e;
    }
  }
  if (id === null) return err(c, "conflict" as any, 500);
  try {
    await db.batch(syncVariants(db, id, b.colors, b.sizes));
  } catch (e) {
    await db.prepare("DELETE FROM products WHERE id = ?").bind(id).run();
    throw e;
  }
  return c.json(await detail(db, id), 201);
});

adminProducts.patch("/admin/api/products/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  const db = c.env.DB;
  const parsed = patchSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return err(c, "invalid", 400);
  const b = parsed.data;
  const cur = await db.prepare("SELECT * FROM products WHERE id = ?").bind(id).first<any>();
  if (!cur) return err(c, "not_found", 404);
  const user = c.var.user;

  if (user.role === "uploader") {
    if (b.status !== undefined && b.status !== cur.status) return err(c, "forbidden", 403);
    const touchesPrice =
      (b.price !== undefined && b.price !== cur.price) ||
      (b.was !== undefined && b.was !== cur.was) ||
      (b.wholesalePrice !== undefined && b.wholesalePrice !== cur.wholesale_price);
    if (touchesPrice && !canChangePrice(user, cur)) return err(c, "forbidden", 403);
  }
  if (b.brand !== undefined && !(await brandExists(db, b.brand))) return err(c, "invalid", 400, { fields: ["brand"] });

  const sets: string[] = [];
  const args: unknown[] = [];
  const set = (col: string, v: unknown) => { sets.push(`${col} = ?`); args.push(v); };
  if (b.names?.ar !== undefined) set("name_ar", b.names.ar);
  if (b.names?.fr !== undefined) set("name_fr", b.names.fr);
  if (b.names?.en !== undefined) set("name_en", b.names.en);
  if (b.descs?.ar !== undefined) set("desc_ar", b.descs.ar);
  if (b.descs?.fr !== undefined) set("desc_fr", b.descs.fr);
  if (b.descs?.en !== undefined) set("desc_en", b.descs.en);
  for (const [k, col] of [["cat", "cat"], ["type", "type"], ["origin", "origin"], ["price", "price"], ["was", "was"], ["wholesalePrice", "wholesale_price"], ["tag", "tag"], ["brand", "brand"], ["status", "status"]] as const)
    if (b[k] !== undefined) set(col, b[k]);

  const stmts: D1PreparedStatement[] = [];
  sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')");
  stmts.push(db.prepare(`UPDATE products SET ${sets.join(", ")} WHERE id = ?`).bind(...args, id));
  if (b.colors || b.sizes) {
    const vs = (await db.prepare("SELECT color, size FROM variants WHERE product_id = ? AND hidden = 0").bind(id).all<{ color: string; size: number }>()).results;
    const colors = b.colors ?? [...new Set(vs.map((v) => v.color))];
    const sizes = b.sizes ?? [Math.min(...vs.map((v) => v.size)), Math.max(...vs.map((v) => v.size))];
    if (!colors.length || !Number.isFinite(sizes[0]) || !Number.isFinite(sizes[1])) return err(c, "invalid", 400);
    if (tooMany(colors, sizes)) return err(c, "too_many_variants", 400);
    stmts.push(...syncVariants(db, id, colors, sizes as [number, number]));
  }
  await db.batch(stmts);
  return c.json(await detail(db, id));
});

// --- photos ---------------------------------------------------------------------------------------------------------

function sniff(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const at = (o: number, s: string) => [...s].every((ch, i) => b[o + i] === ch.charCodeAt(0));
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  return null;
}

adminProducts.post("/admin/api/products/:id{[0-9]+}/photos", async (c) => {
  const id = Number(c.req.param("id"));
  const db = c.env.DB;
  if (!(await db.prepare("SELECT 1 FROM products WHERE id = ?").bind(id).first())) return err(c, "not_found", 404);
  // Cheap early refusal before buffering the body (multipart framing adds a little to the file size).
  if (Number(c.req.header("content-length") ?? 0) > MAX_PHOTO + 64 * 1024) return err(c, "too_large", 413);

  const form = await c.req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !file || typeof file === "string") return err(c, "invalid", 400);
  if (file.size > MAX_PHOTO) return err(c, "too_large", 413);
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return err(c, "unsupported_type", 415);

  const col = form.get("color");
  let colorVal: string | null = null;
  if (typeof col === "string" && col !== "") {
    const ok = await db.prepare("SELECT 1 FROM variants WHERE product_id = ? AND color = ? AND hidden = 0 LIMIT 1").bind(id, col).first();
    if (!ok) return err(c, "invalid", 400, { fields: ["color"] });
    colorVal = col;
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (sniff(bytes) !== file.type) return err(c, "unsupported_type", 415);

  const key = `products/${id}/${crypto.randomUUID()}.${EXT[file.type]}`;
  await c.env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: file.type } });
  try {
    const r = await db.prepare(
      "INSERT INTO photos (product_id, r2_key, color, sort) VALUES (?, ?, ?, COALESCE((SELECT MAX(sort) + 1 FROM photos WHERE product_id = ?), 0)) RETURNING id, sort",
    ).bind(id, key, colorVal, id).first<{ id: number; sort: number }>();
    return c.json({ id: r!.id, key, url: "/photos/" + key, color: colorVal, sort: r!.sort }, 201);
  } catch (e) {
    await c.env.PHOTOS.delete(key);
    throw e;
  }
});

adminProducts.patch("/admin/api/photos/order", async (c) => {
  const parsed = z.object({ productId: z.number().int(), ids: z.array(z.number().int()).min(1).max(100) }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success || new Set(parsed.data.ids).size !== parsed.data.ids.length) return err(c, "invalid", 400);
  const { productId, ids } = parsed.data;
  const own = (await c.env.DB.prepare("SELECT id FROM photos WHERE product_id = ?").bind(productId).all<{ id: number }>()).results.map((r) => r.id);
  if (!ids.every((i) => own.includes(i))) return err(c, "invalid", 400);
  await c.env.DB.batch(ids.map((pid, i) => c.env.DB.prepare("UPDATE photos SET sort = ? WHERE id = ? AND product_id = ?").bind(i, pid, productId)));
  return c.json({ ok: true });
});

adminProducts.delete("/admin/api/photos/:id{[0-9]+}", async (c) => {
  const row = await c.env.DB.prepare("SELECT r2_key FROM photos WHERE id = ?").bind(Number(c.req.param("id"))).first<{ r2_key: string }>();
  if (!row) return err(c, "not_found", 404);
  await c.env.DB.prepare("DELETE FROM photos WHERE id = ?").bind(Number(c.req.param("id"))).run();
  // Seed photos live in static assets as a fallback; only delete objects that are really ours.
  await c.env.PHOTOS.delete(row.r2_key);
  return c.json({ ok: true });
});
