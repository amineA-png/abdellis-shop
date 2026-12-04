/**
 * Set-based stock writes: one JSON parameter + json_each, so a request costs a constant number of D1 statements
 * no matter how many rows it carries.
 */
export type StockRow = { sku: string; qty: number };

/** Upserts absolute quantities for the rows' SKUs (SKUs must already be validated; unmatched ones are ignored). */
export function upsertStockStmt(db: D1Database, storeId: string, rows: StockRow[], opts: { ci?: boolean } = {}): D1PreparedStatement {
  const match = opts.ci ? "lower(v.sku) = lower(j.value ->> '$.sku') AND v.hidden = 0" : "v.sku = j.value ->> '$.sku'";
  return db
    .prepare(
      `INSERT INTO stock (variant_id, store_id, qty)
       SELECT v.id, ?, CAST(j.value ->> '$.qty' AS INTEGER) FROM json_each(?) j JOIN variants v ON ${match} WHERE true
       ON CONFLICT(variant_id, store_id) DO UPDATE SET qty = excluded.qty`,
    )
    .bind(storeId, JSON.stringify(rows));
}

/** The subset of `skus` (as given) that matches no variant. Exact match, or case-insensitive over visible variants. */
export async function unknownSkus(db: D1Database, skus: string[], opts: { ci?: boolean } = {}): Promise<string[]> {
  const match = opts.ci ? "lower(v.sku) = lower(j.value) AND v.hidden = 0" : "v.sku = j.value";
  return (
    await db.prepare(`SELECT j.value AS sku FROM json_each(?) j LEFT JOIN variants v ON ${match} WHERE v.id IS NULL`).bind(JSON.stringify(skus)).all<{ sku: string }>()
  ).results.map((r) => r.sku);
}
