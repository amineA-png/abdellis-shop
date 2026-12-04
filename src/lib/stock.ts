/**
 * Set-based stock writes: one JSON parameter + json_each, so a request costs a constant number of D1 statements
 * no matter how many rows it carries.
 *
 * Meaning of the numbers: staff type (and import) the PHYSICAL SHELF COUNT. stock.qty is what can still be sold online:
 * orders decrement it at creation and cancel/return put it back. Pairs held by open orders (new, awaiting payment,
 * confirmed: not yet shipped, so still on the shelf) are counted on the shelf but already taken from stock.qty, so a
 * write stores MAX(0, shelf - open_reserved), computed inside the same statement as the write.
 *
 * Known limitation: when the shelf count is below the open reservations the MAX(0, ...) clip loses the difference, so a
 * later cancel of one of those orders restores slightly too much until the next count.
 */
export type StockRow = { sku: string; qty: number };

/** Statuses whose order lines still hold stock that is physically on the shelf. */
export const OPEN_STATUSES = "('new','awaiting_payment','confirmed')";

/** SQL expression: pairs of `variantExpr` held by open orders of store `storeExpr` (both SQL expressions). */
export const RESERVED_SQL = (variantExpr: string, storeExpr: string) =>
  `(SELECT COALESCE(SUM(oi.qty), 0) FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE oi.variant_id = ${variantExpr} AND o.store_id = ${storeExpr} AND o.status IN ${OPEN_STATUSES})`;

/** Writes shelf counts for the rows' SKUs (SKUs must already be validated; unmatched ones are ignored). */
export function upsertStockStmt(db: D1Database, storeId: string, rows: StockRow[], opts: { ci?: boolean } = {}): D1PreparedStatement {
  const match = opts.ci ? "lower(v.sku) = lower(j.value ->> '$.sku') AND v.hidden = 0" : "v.sku = j.value ->> '$.sku'";
  return db
    .prepare(
      `INSERT INTO stock (variant_id, store_id, qty)
       SELECT v.id, ?1, MAX(0, CAST(j.value ->> '$.qty' AS INTEGER) - ${RESERVED_SQL("v.id", "?1")})
         FROM json_each(?2) j JOIN variants v ON ${match} WHERE true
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
