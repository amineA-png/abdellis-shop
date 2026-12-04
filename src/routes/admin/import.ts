import { Hono } from "hono";
import { z } from "zod";
import { canSeeStore, requireUser, type AuthEnv } from "../../lib/auth";
import { unknownSkus, upsertStockStmt, type StockRow } from "../../lib/stock";

export const adminImport = new Hono<AuthEnv>();
adminImport.use("/admin/api/import/*", requireUser("owner", "manager", "uploader"));

const MAX_ROWS = 5000;
const MAX_QTY = 99999;
const bodySchema = z.object({
  storeId: z.string().min(1),
  rows: z.array(z.object({ line: z.number().int(), sku: z.string().max(500), qty: z.unknown() })),
  dryRun: z.boolean(),
});

type Reason = "unknown_sku" | "bad_qty" | "blank" | "duplicate";
type Skipped = { line: number; sku: string; reason: Reason };

/** Integer number 0..99999, or a string of digits only (trimmed). Otherwise null. */
function parseQty(q: unknown): number | null {
  if (typeof q === "number") return Number.isInteger(q) && q >= 0 && q <= MAX_QTY ? q : null;
  if (typeof q === "string") {
    const t = q.trim();
    if (!/^\d{1,9}$/.test(t)) return null;
    const n = Number(t);
    return n <= MAX_QTY ? n : null;
  }
  return null;
}

adminImport.post("/admin/api/import/stock", async (c) => {
  const raw = await c.req.json().catch(() => null);
  if (raw && Array.isArray(raw.rows) && raw.rows.length > MAX_ROWS) return c.json({ error: "too_many_rows" }, 400);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const { storeId, rows, dryRun } = parsed.data;
  if (!canSeeStore(c.var.user, storeId)) return c.json({ error: "forbidden" }, 403);
  const db = c.env.DB;
  if (!(await db.prepare("SELECT 1 FROM stores WHERE id = ?").bind(storeId).first())) return c.json({ error: "not_found" }, 404);

  const skipped: Skipped[] = [];
  const valid: { line: number; sku: string; qty: number }[] = [];
  for (const r of rows) {
    const sku = r.sku.trim();
    if (!sku) skipped.push({ line: r.line, sku, reason: "blank" });
    else {
      const qty = parseQty(r.qty);
      if (qty === null) skipped.push({ line: r.line, sku, reason: "bad_qty" });
      else valid.push({ line: r.line, sku, qty });
    }
  }

  // Same SKU twice (case-insensitive): the last row wins.
  const last = new Map<string, number>();
  valid.forEach((r, i) => last.set(r.sku.toLowerCase(), i));
  const kept = valid.filter((r, i) => {
    if (last.get(r.sku.toLowerCase()) === i) return true;
    skipped.push({ line: r.line, sku: r.sku, reason: "duplicate" });
    return false;
  });

  let writable: StockRow[] = [];
  if (kept.length) {
    const unknown = new Set((await unknownSkus(db, kept.map((r) => r.sku), { ci: true })).map((s) => s.toLowerCase()));
    for (const r of kept) {
      if (unknown.has(r.sku.toLowerCase())) skipped.push({ line: r.line, sku: r.sku, reason: "unknown_sku" });
      else writable.push({ sku: r.sku, qty: r.qty });
    }
  }
  if (writable.length && !dryRun) await upsertStockStmt(db, storeId, writable, { ci: true }).run();

  skipped.sort((a, b) => a.line - b.line);
  return c.json({ updated: writable.length, skipped });
});
