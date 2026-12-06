import { Hono } from "hono";
import type { Env } from "../env";

export const catalog = new Hono<{ Bindings: Env }>();

// Constants that are not (yet) settings. Same values as the old static data.js.
export const CONFIG_STATIC = {
  facebook: "https://www.facebook.com/profile.php?id=100064311240304",
  embedMaps: true,
  sampleNotice: false,
  showSamples: true,
  showSampleStores: false,
  samplesOrderable: false,
  siteUrl: "https://abdellis.com",
  orderEndpoint: "",
  company: {
    legalName: "ABDELLIS",
    form: "[Forme juridique : SARL / EURL / personne physique]",
    rc: "[N° RC]",
    nif: "[NIF]",
    nis: "[NIS]",
    address: "[Adresse du siège], Algérie",
    email: "[contact@abdellis.com]",
    host: "[Hébergeur en Algérie, adresse]",
  },
};

type Row = Record<string, any>;

const mode = (xs: number[], fallback: number) => {
  const n = new Map<number, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  let best = fallback, bc = 0;
  for (const [v, c] of n) if (c > bc || (c === bc && v < best)) { best = v; bc = c; }
  return best;
};

const fmtPhone = (p: string) => {
  const d = p.replace(/\D/g, "").replace(/^213/, "0");
  if (/^0\d{9}$/.test(d)) return `${d.slice(0, 4)} ${d.slice(4, 6)} ${d.slice(6, 8)} ${d.slice(8)}`; // mobile: 0772 99 75 27
  if (/^0\d{8}$/.test(d)) return `${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 7)} ${d.slice(7)}`; // landline: 035 68 12 34
  return p;
};

export async function loadProducts(db: D1Database, filter: { cat?: string; brand?: string } = {}) {
  const where = ["status = 'published'"];
  const binds: string[] = [];
  if (filter.cat) { where.push("cat = ?"); binds.push(filter.cat); }
  if (filter.brand) { where.push("brand = ?"); binds.push(filter.brand); }
  const [prods, photoRows, stockRows] = await db.batch<Row>([
    db.prepare(`SELECT * FROM products WHERE ${where.join(" AND ")} ORDER BY id`).bind(...binds),
    db.prepare("SELECT product_id, r2_key, color FROM photos ORDER BY product_id, sort, id"),
    db.prepare(
      `SELECT v.product_id, v.color, v.size, COALESCE(SUM(CASE WHEN s.sells_online = 1 THEN st.qty ELSE 0 END), 0) AS qty
       FROM variants v LEFT JOIN stock st ON st.variant_id = v.id LEFT JOIN stores s ON s.id = st.store_id
       WHERE v.hidden = 0
       GROUP BY v.id ORDER BY v.product_id, v.color, v.size`,
    ),
  ]).then((r) => r.map((x) => x.results));

  return prods.map((p) => {
    const own = photoRows.filter((r) => r.product_id === p.id);
    const photos = own.map((r) => "/photos/" + r.r2_key);
    const photoColors = own.map((r) => r.color ?? ""); // parallel to photos: the colour each photo shows, "" if untagged
    const stock: Record<string, Record<string, number>> = {};
    const sizes: number[] = [];
    for (const r of stockRows) {
      if (r.product_id !== p.id) continue;
      (stock[r.color] ??= {})[String(r.size)] = r.qty;
      sizes.push(r.size);
    }
    return {
      id: p.id,
      name: { en: p.name_en || p.name_fr, ar: p.name_ar, fr: p.name_fr },
      cat: p.cat, type: p.type, origin: p.origin,
      colors: Object.keys(stock),
      price: p.price, was: p.was,
      size: sizes.length ? [Math.min(...sizes), Math.max(...sizes)] : [0, 0],
      tag: p.tag, img: photos[0] ?? "", sample: false, brand: p.brand, photos, photoColors, stock,
    };
  });
}

catalog.get("/api/products", async (c) =>
  c.json(await loadProducts(c.env.DB, { cat: c.req.query("cat") || undefined, brand: c.req.query("brand") || undefined })),
);

catalog.get("/data.js", async (c) => {
  const db = c.env.DB;
  const [settingRows, wilayaRows, storeRows] = await db.batch<Row>([
    db.prepare("SELECT key, value FROM settings"),
    db.prepare("SELECT code, name_fr, name_ar, fee_home, fee_desk FROM wilayas ORDER BY code"),
    db.prepare(
      `SELECT s.*, w.name_fr AS w_fr, w.name_ar AS w_ar FROM stores s LEFT JOIN wilayas w ON w.code = s.wilaya
       WHERE s.active = 1 ORDER BY s.kind, s.id`,
    ),
  ]).then((r) => r.map((x) => x.results));

  const set: Record<string, any> = {};
  for (const r of settingRows) set[r.key] = JSON.parse(r.value);

  const home = mode(wilayaRows.map((w) => w.fee_home), 600);
  const desk = mode(wilayaRows.map((w) => w.fee_desk), 400);
  const far = wilayaRows.filter((w) => w.fee_home !== home || w.fee_desk !== desk);
  const farHome = mode(far.map((w) => w.fee_home), home);
  const farDesk = mode(far.map((w) => w.fee_desk), desk);

  const ccp = set.ccp ?? {};
  const config = {
    whatsapp: set.whatsapp ?? "",
    facebook: CONFIG_STATIC.facebook,
    phones: (set.phones ?? []).map(fmtPhone),
    embedMaps: CONFIG_STATIC.embedMaps,
    sampleNotice: CONFIG_STATIC.sampleNotice,
    showSamples: CONFIG_STATIC.showSamples,
    showSampleStores: CONFIG_STATIC.showSampleStores,
    samplesOrderable: CONFIG_STATIC.samplesOrderable,
    siteUrl: CONFIG_STATIC.siteUrl,
    orderEndpoint: CONFIG_STATIC.orderEndpoint,
    company: CONFIG_STATIC.company,
    delivery: {
      home, desk,
      freeFrom: set.delivery?.freeFrom ?? 0,
      exchangeDays: set.delivery?.exchangeDays ?? 7,
      far: { home: farHome, desk: farDesk, wilayas: far.map((w) => w.code) },
    },
    payments: {
      cod: true,
      ccp: { enabled: !!ccp.enabled, holder: ccp.holder ?? "", account: ccp.account ?? "", key: ccp.key ?? "", rip: ccp.rip ?? "" },
      baridimob: { enabled: !!set.baridimob?.enabled, rip: set.baridimob?.rip ?? "" },
      card: { enabled: false, url: "" },
    },
  };

  const stores = storeRows.map((s) => {
    const phones: string[] = JSON.parse(s.phones || "[]");
    return {
      id: s.id,
      kind: s.kind === "wholesale" ? "wholesale" : "retail",
      wilaya: s.wilaya,
      city: { en: s.w_fr ?? "", fr: s.w_fr ?? "", ar: s.w_ar ?? "" },
      name: { en: s.name_en || s.name_fr, fr: s.name_fr, ar: s.name_ar },
      address: { en: s.address_fr, fr: s.address_fr, ar: s.address_ar },
      phone: phones[0] ? fmtPhone(phones[0]) : "",
      phones: phones.map(fmtPhone),
      // Social pages and opening hours (columns added by migration 0008; blank until staff fill them in)
      instagram: s.instagram ?? "",
      facebook: s.facebook ?? "",
      hours: { en: s.hours_fr ?? "", fr: s.hours_fr ?? "", ar: s.hours_ar ?? "" },
      brand: s.brand ?? "",
      lat: s.lat, lng: s.lng, sample: false, sellsOnline: !!s.sells_online,
    };
  });

  const products = await loadProducts(db);
  const wilayas = wilayaRows.map((w) => [w.code, w.name_fr, w.name_ar, w.fee_home, w.fee_desk]);
  const body = `window.ABDELLIS = ${JSON.stringify({ config, products, stores, wilayas })};\n`;
  return new Response(body, {
    headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=60" },
  });
});
