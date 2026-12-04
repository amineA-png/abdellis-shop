export type Delivery = "home" | "desk" | "pickup";

/** Delivery fee in DZD: 0 for pickup or when subtotal reaches the free-delivery threshold. */
export async function deliveryFee(db: D1Database, wilaya: number, delivery: Delivery, subtotal: number): Promise<number> {
  if (delivery === "pickup") return 0;
  const s = await db.prepare("SELECT value FROM settings WHERE key = 'delivery'").first<{ value: string }>();
  const freeFrom: number = s ? (JSON.parse(s.value).freeFrom ?? 0) : 0;
  if (freeFrom > 0 && subtotal >= freeFrom) return 0;
  const w = await db.prepare("SELECT fee_home, fee_desk FROM wilayas WHERE code = ?").bind(wilaya).first<{ fee_home: number; fee_desk: number }>();
  if (!w) throw new Error("unknown wilaya " + wilaya);
  return delivery === "home" ? w.fee_home : w.fee_desk;
}
