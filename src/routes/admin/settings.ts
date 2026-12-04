import { Hono } from "hono";
import { z } from "zod";
import { requireUser, type AuthEnv } from "../../lib/auth";

export const adminSettings = new Hono<AuthEnv>();
adminSettings.use("/admin/api/settings/*", requireUser("owner"));
adminSettings.use("/admin/api/wilayas", requireUser("owner"));

const digits = (re: RegExp) => z.string().regex(re);
// Payment details may be left blank while the method is disabled; they must be complete to enable it.
const ccp = z
  .object({
    enabled: z.boolean(),
    holder: z.string().trim().max(100),
    account: z.union([z.literal(""), digits(/^\d{6,12}$/)]),
    key: z.union([z.literal(""), digits(/^\d{2}$/)]),
    rip: z.union([z.literal(""), digits(/^\d{20}$/)]),
  })
  .refine((v) => !v.enabled || (v.holder && v.account && v.key && v.rip));
const baridimob = z
  .object({ enabled: z.boolean(), rip: z.union([z.literal(""), digits(/^\d{20}$/)]) })
  .refine((v) => !v.enabled || v.rip);

const SCHEMAS: Record<string, { schema: z.ZodType; fallback: unknown }> = {
  delivery: { schema: z.object({ freeFrom: z.number().int().min(0).max(10_000_000), exchangeDays: z.number().int().min(0).max(60) }), fallback: { freeFrom: 0, exchangeDays: 7 } },
  ccp: { schema: ccp, fallback: { enabled: false, holder: "", account: "", key: "", rip: "" } },
  baridimob: { schema: baridimob, fallback: { enabled: false, rip: "" } },
  whatsapp: { schema: digits(/^213\d{9}$/), fallback: "" },
  phones: { schema: z.array(z.string().trim().regex(/^[0-9+() -]{6,20}$/)).min(1).max(4), fallback: [] },
  telegram: { schema: z.object({ chatId: z.string().trim().min(1).max(50) }), fallback: { chatId: "" } },
};

adminSettings.get("/admin/api/settings/:key", async (c) => {
  const def = SCHEMAS[c.req.param("key")];
  if (!def) return c.json({ error: "not_found" }, 404);
  const row = await c.env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(c.req.param("key")).first<{ value: string }>();
  return c.json(row ? JSON.parse(row.value) : def.fallback);
});

// The request body is the value itself (an object, array or string depending on the key).
adminSettings.put("/admin/api/settings/:key", async (c) => {
  const key = c.req.param("key");
  const def = SCHEMAS[key];
  if (!def) return c.json({ error: "not_found" }, 404);
  const parsed = def.schema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  await c.env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, JSON.stringify(parsed.data)).run();
  return c.json(parsed.data);
});

adminSettings.get("/admin/api/wilayas", async (c) => {
  const rows = (await c.env.DB.prepare("SELECT code, name_fr, name_ar, courier_code, fee_home, fee_desk FROM wilayas ORDER BY code").all<any>()).results;
  return c.json({
    wilayas: rows.map((w) => ({ code: w.code, nameFr: w.name_fr, nameAr: w.name_ar, courierCode: w.courier_code, feeHome: w.fee_home, feeDesk: w.fee_desk })),
  });
});

const fee = z.number().int().min(0).max(20000);
adminSettings.put("/admin/api/wilayas", async (c) => {
  const parsed = z.array(z.object({ code: z.number().int(), feeHome: fee, feeDesk: fee })).min(1).max(69).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const codes = parsed.data.map((w) => w.code);
  if (new Set(codes).size !== codes.length) return c.json({ error: "invalid" }, 400);
  const db = c.env.DB;
  const known = new Set((await db.prepare("SELECT code FROM wilayas").all<{ code: number }>()).results.map((r) => r.code));
  const unknown = codes.filter((x) => !known.has(x));
  if (unknown.length) return c.json({ error: "unknown_wilaya", codes: unknown }, 400);
  await db.batch(parsed.data.map((w) => db.prepare("UPDATE wilayas SET fee_home = ?, fee_desk = ? WHERE code = ?").bind(w.feeHome, w.feeDesk, w.code)));
  return c.json({ ok: true, updated: parsed.data.length });
});
