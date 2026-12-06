import { Hono } from "hono";
import { z } from "zod";
import { requireUser, type AuthEnv } from "../../lib/auth";
import { normPhone } from "../../lib/phone";

/**
 * Store details for the owner's "Stores" screen. The lean picker (GET /admin/api/stores, every staff role) stays in
 * stock.ts; these routes are owner-only. Stores are never deleted (orders and stock reference them): deactivate instead.
 */
export const adminStores = new Hono<AuthEnv>();
const owner = requireUser("owner");

/** Store phone in E.164: Algerian mobiles (05/06/07 + 8 digits) and landlines (0 + 8 digits), with or without +213. */
export function storePhone(s: string): string | null {
  const d = normPhone(s);
  return /^0[5-7]\d{8}$/.test(d) || /^0[2-49]\d{7}$/.test(d) ? "+213" + d.slice(1) : null;
}

const SOCIAL_HOSTS = { instagram: ["instagram.com"], facebook: ["facebook.com", "fb.com"] } as const;
const SOCIAL_HANDLE = { instagram: /^@?([A-Za-z0-9._]{1,30})$/, facebook: /^@?([A-Za-z0-9.]{1,80})$/ } as const;

/**
 * '' stays ''; a bare handle (@name or name) becomes the profile URL; otherwise an http(s) URL (scheme optional) on the
 * network's own domain, stored as https. Anything else is null (invalid).
 */
export function socialUrl(kind: keyof typeof SOCIAL_HOSTS, raw: string): string | null {
  const s = raw.trim();
  if (!s) return "";
  const hasScheme = /^https?:\/\//i.test(s);
  const domainFirst = /^([a-z0-9-]+\.)*(instagram|facebook|fb)\.com(\/|\?|$)/i.test(s);
  if (!hasScheme && !domainFirst) {
    const m = SOCIAL_HANDLE[kind].exec(s);
    if (!m) return null;
    return kind === "instagram" ? `https://www.instagram.com/${m[1]}/` : `https://www.facebook.com/${m[1]}`;
  }
  let u: URL;
  try { u = new URL(hasScheme ? s : "https://" + s); } catch { return null; }
  if (u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!SOCIAL_HOSTS[kind].some((h) => host === h || host.endsWith("." + h))) return null;
  u.protocol = "https:";
  u.hash = "";
  if (kind === "instagram") u.search = ""; // share links carry ?igsh=... tracking; profiles need no query (facebook's profile.php?id= does)
  return u.href.length <= 300 ? u.href : null;
}

const text = (max: number) => z.string().trim().max(max);
const phone = z.string().max(40).transform((s, ctx) => storePhone(s) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER));
const social = (kind: keyof typeof SOCIAL_HOSTS) =>
  z.string().max(500).transform((s, ctx) => socialUrl(kind, s) ?? (ctx.addIssue({ code: "custom", message: kind }), z.NEVER));

const fields = {
  nameAr: text(100).min(1),
  nameFr: text(100).min(1),
  nameEn: text(100),
  wilaya: z.number().int().min(1).max(99),
  addressAr: text(300),
  addressFr: text(300),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  phones: z.array(phone).max(4).transform((a) => [...new Set(a)]),
  instagram: social("instagram"),
  facebook: social("facebook"),
  hoursFr: text(200),
  hoursAr: text(200),
  kind: z.enum(["retail", "wholesale"]),
  sellsOnline: z.boolean(),
  brand: z.string().min(1).max(50).nullable(),
  active: z.boolean(),
};
const patchSchema = z.object(fields).partial();
// "full" is a route (GET /admin/api/stores/full), so it cannot be a store id.
const storeId = z.string().regex(/^[a-z0-9][a-z0-9-]{2,39}$/).refine((s) => s !== "full");
const createSchema = z.object({ ...fields, id: storeId }).partial().required({ id: true, nameAr: true, nameFr: true, wilaya: true });

type Store = { [K in keyof typeof fields]: z.output<(typeof fields)[K]> } & { id: string };
type Row = {
  id: string; name_ar: string; name_fr: string; name_en: string; wilaya: number; address_ar: string; address_fr: string;
  lat: number | null; lng: number | null; phones: string; instagram: string; facebook: string; hours_fr: string; hours_ar: string;
  kind: "retail" | "wholesale"; sells_online: number; brand: string | null; active: number;
};

function parsePhones(s: string): string[] {
  try { const a = JSON.parse(s); return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
}
const out = (r: Row): Store => ({
  id: r.id, nameAr: r.name_ar, nameFr: r.name_fr, nameEn: r.name_en, wilaya: r.wilaya,
  addressAr: r.address_ar, addressFr: r.address_fr, lat: r.lat, lng: r.lng, phones: parsePhones(r.phones),
  instagram: r.instagram, facebook: r.facebook, hoursFr: r.hours_fr, hoursAr: r.hours_ar,
  kind: r.kind, sellsOnline: !!r.sells_online, brand: r.brand, active: !!r.active,
});
const DEFAULTS: Omit<Store, "id" | "nameAr" | "nameFr" | "wilaya"> = {
  nameEn: "", addressAr: "", addressFr: "", lat: null, lng: null, phones: [], instagram: "", facebook: "", hoursFr: "", hoursAr: "",
  kind: "retail", sellsOnline: false, brand: "abdellis", active: false,
};

const invalid = (c: any, issues: { path: PropertyKey[] }[]) =>
  c.json({ error: "invalid", fields: [...new Set(issues.map((i) => String(i.path[0] ?? "")).filter(Boolean))] }, 400);

/** Cross-field and reference checks on the merged store; returns an error response or null. */
async function check(c: any, s: Store, cur: Store | null) {
  const db: D1Database = c.env.DB;
  if ((s.lat === null) !== (s.lng === null)) return c.json({ error: "invalid", fields: ["lat", "lng"] }, 400);
  if (s.kind === "wholesale" && s.sellsOnline) return c.json({ error: "wholesale cannot sell online" }, 400);
  if (s.wilaya !== cur?.wilaya && !(await db.prepare("SELECT 1 FROM wilayas WHERE code = ?").bind(s.wilaya).first()))
    return c.json({ error: "unknown_wilaya", codes: [s.wilaya] }, 400);
  if (s.brand !== null && s.brand !== cur?.brand && !(await db.prepare("SELECT 1 FROM brands WHERE id = ?").bind(s.brand).first()))
    return c.json({ error: "invalid", fields: ["brand"] }, 400);
  return null;
}

/** Gives an active store a qty 0 stock row for every visible variant (as product edits do), so its grid and imports see them. */
const stockRowsStmt = (db: D1Database, id: string) =>
  db.prepare("INSERT OR IGNORE INTO stock (variant_id, store_id, qty) SELECT v.id, ?, 0 FROM variants v WHERE v.hidden = 0").bind(id);

const COLS = "id, name_ar, name_fr, name_en, wilaya, address_ar, address_fr, lat, lng, phones, instagram, facebook, hours_fr, hours_ar, kind, sells_online, brand, active";
const values = (s: Store) => [
  s.id, s.nameAr, s.nameFr, s.nameEn, s.wilaya, s.addressAr, s.addressFr, s.lat, s.lng, JSON.stringify(s.phones),
  s.instagram, s.facebook, s.hoursFr, s.hoursAr, s.kind, s.sellsOnline ? 1 : 0, s.brand, s.active ? 1 : 0,
];
const load = async (db: D1Database, id: string) => {
  const r = await db.prepare(`SELECT ${COLS} FROM stores WHERE id = ?`).bind(id).first<Row>();
  return r ? out(r) : null;
};

adminStores.get("/admin/api/stores/full", owner, async (c) => {
  const rows = (await c.env.DB.prepare(`SELECT ${COLS} FROM stores ORDER BY active DESC, kind = 'wholesale', id`).all<Row>()).results;
  return c.json({ stores: rows.map(out) });
});

adminStores.get("/admin/api/stores/:id", owner, async (c) => {
  const s = await load(c.env.DB, c.req.param("id"));
  return s ? c.json(s) : c.json({ error: "not_found" }, 404);
});

adminStores.post("/admin/api/stores", owner, async (c) => {
  const p = createSchema.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return invalid(c, p.error.issues);
  const s: Store = { ...DEFAULTS, ...p.data };
  const db = c.env.DB;
  const bad = await check(c, s, null);
  if (bad) return bad;
  if (await db.prepare("SELECT 1 FROM stores WHERE id = ?").bind(s.id).first()) return c.json({ error: "store_exists" }, 409);
  const stmts = [db.prepare(`INSERT INTO stores (${COLS}) VALUES (${COLS.split(",").map(() => "?").join(", ")})`).bind(...values(s))];
  if (s.active) stmts.push(stockRowsStmt(db, s.id));
  try {
    await db.batch(stmts);
  } catch (e) {
    if (/UNIQUE|PRIMARY KEY/i.test(String(e))) return c.json({ error: "store_exists" }, 409);
    throw e;
  }
  return c.json(await load(db, s.id), 201);
});

adminStores.patch("/admin/api/stores/:id", owner, async (c) => {
  const db = c.env.DB;
  const cur = await load(db, c.req.param("id"));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const p = patchSchema.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return invalid(c, p.error.issues);
  const s: Store = { ...cur, ...p.data, id: cur.id };
  const bad = await check(c, s, cur);
  if (bad) return bad;
  const [, ...rest] = values(s);
  const stmts = [
    db.prepare(`UPDATE stores SET ${COLS.split(", ").slice(1).map((col) => `${col} = ?`).join(", ")} WHERE id = ?`).bind(...rest, s.id),
  ];
  if (s.active) stmts.push(stockRowsStmt(db, s.id));
  await db.batch(stmts);
  return c.json(await load(db, s.id));
});
