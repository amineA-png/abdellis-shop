import type { Env } from "../env";
import { CONFIG_STATIC } from "../routes/catalog";

export type AlertOrder = {
  number: string;
  total: number;
  name: string;
  phone: string;
  wilaya: number;
  payment: string;
  delivery: string;
  storeId: string | null; // pickup store id (delivery = 'pickup')
  items: { name: string; color: string; size: number; qty: number }[];
};

const PAY: Record<string, string> = { cod: "À la livraison", ccp: "CCP", baridimob: "BaridiMob", whatsapp: "WhatsApp" };
const da = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " DA";
const phone10 = (p: string) => {
  const d = p.replace(/\D/g, "").replace(/^213/, "0");
  return /^0\d{9}$/.test(d) ? d.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4") : p;
};

/** Plain-text alert (no parse_mode, so customer-entered text cannot inject markup). */
export async function buildMessage(env: Env, o: AlertOrder): Promise<string> {
  const w = await env.DB.prepare("SELECT name_fr FROM wilayas WHERE code = ?").bind(o.wilaya).first<{ name_fr: string }>();
  let delivery = o.delivery === "home" ? "Livraison à domicile" : o.delivery === "desk" ? "Stop-desk" : "Retrait en magasin";
  if (o.delivery === "pickup" && o.storeId) {
    const s = await env.DB.prepare("SELECT name_fr FROM stores WHERE id = ?").bind(o.storeId).first<{ name_fr: string }>();
    delivery += ` (${s?.name_fr ?? o.storeId})`;
  }
  const msg = [
    `🛒 Nouvelle commande ${o.number}`,
    `${o.name} · ${phone10(o.phone)}`,
    `${o.wilaya} - ${w?.name_fr ?? ""} · ${delivery}`,
    `Paiement : ${PAY[o.payment] ?? o.payment}`,
    ...o.items.map((i) => `• ${i.name} — ${i.color} taille ${i.size} × ${i.qty}`),
    `Total : ${da(o.total)}`,
    `${CONFIG_STATIC.siteUrl}/admin/#/orders/${o.number}`,
  ].join("\n");
  return msg.length > 4000 ? msg.slice(0, 4000) : msg;
}

/** Sends `build()`'s text to the staff Telegram group. Never throws; does nothing without a token or chat id. */
async function send(env: Env, build: () => Promise<string> | string): Promise<void> {
  try {
    const token = env.TELEGRAM_TOKEN;
    if (!token) return;
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'telegram'").first<{ value: string }>();
    const chatId = String(JSON.parse(row?.value ?? "{}").chatId ?? "").trim();
    if (!chatId) return;
    const text = await build();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 5000);
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
        signal: ctl.signal,
      });
      if (!res.ok) console.error("telegram alert failed", res.status);
    } finally {
      clearTimeout(timer);
    }
  } catch (e) {
    // Never log the error object: a fetch error message could contain the bot URL (and token).
    console.error("telegram alert error", e instanceof Error ? e.name : "unknown");
  }
}

/** Fire-and-forget alert to the staff Telegram group. Never throws. */
export async function notifyNewOrder(env: Env, order: AlertOrder): Promise<void> {
  await send(env, () => buildMessage(env, order));
}

export type ReceiptAlert = { number: string; name: string; phone: string; payment: string; total: number; replaced: boolean };

/** Plain-text receipt alert, French like the new-order alert. */
export function buildReceiptMessage(r: ReceiptAlert): string {
  return [
    `🧾 ${r.replaced ? "Nouveau reçu (remplace le précédent)" : "Reçu de paiement envoyé"} ${r.number}`,
    `${r.name} · ${phone10(r.phone)}`,
    `Paiement : ${PAY[r.payment] ?? r.payment} · Total : ${da(r.total)}`,
    "À vérifier sur le compte avant de confirmer.",
    `${CONFIG_STATIC.siteUrl}/admin/#/orders/${r.number}`,
  ].join("\n").slice(0, 4000);
}

/** Fire-and-forget alert when a customer uploads a CCP / BaridiMob receipt. Never throws. */
export async function notifyReceipt(env: Env, r: ReceiptAlert): Promise<void> {
  await send(env, () => buildReceiptMessage(r));
}
