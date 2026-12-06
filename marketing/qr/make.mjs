// QR codes and print files for the Abdelli’s shop.
// Usage (from this folder):  npm i qrcode@1 @fontsource/cairo@5 @fontsource/archivo@5 playwright  &&  node make.mjs
// Writes raw/*.png + raw/*.svg (plain codes), posters-A4.pdf (one poster per code) and cards-A4.pdf (10 cards per page).
// Optional: node make.mjs <outDir>; KEEP_HTML=1 keeps the intermediate .posters.html / .cards.html for previewing.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(process.cwd(), "package.json"));
const QRCode = require("qrcode");
const { chromium } = require("playwright");
const font = (pkg, file) => pathToFileURL(require.resolve(`@fontsource/${pkg}/files/${file}`)).href;
const logo = readFileSync(join(here, "../../public/logo/abdellis-logo-horizontal.svg"), "utf8");

const C = { bg: "#f7f2eb", ink: "#141414", mut: "#5c544c", red: "#c8102e", green: "#00703c", line: "#e4d9cb" };
const PHONES = "0772 99 75 27 · 0559 86 07 05";

export const CODES = [
  {
    id: "abdellis-shop", url: "https://abdellis.com/", label: "abdellis.com", accent: C.red,
    ar: "تسوّق أحذية عبدلي’ز أونلاين", fr: "Achetez vos chaussures en ligne",
    subAr: "الدفع عند الاستلام · CCP · بريدي موب — توصيل إلى 69 ولاية",
    subFr: "Paiement à la livraison · CCP · BaridiMob — livraison dans les 69 wilayas",
  },
  {
    id: "mamlakat-asaka", url: "https://abdellis.com/mamlakat-asaka", label: "abdellis.com/mamlakat-asaka", accent: C.red,
    brandAr: "مملكة أساكا", brandFr: "Mamlakat Asaka", byAr: "علامة من عبدلي’ز", byFr: "Une marque Abdelli’s",
    ar: "امسح لترى موديلاتنا", fr: "Scannez pour voir nos modèles",
    subAr: "بازار بوخاري، الجزائر العاصمة · واتساب، هاتف، إنستغرام وخريطة",
    subFr: "Bazar Boukhari, Alger · WhatsApp, téléphone, Instagram et itinéraire",
  },
  {
    id: "whatsapp", url: "https://wa.me/213772997527", label: "WhatsApp 0772 99 75 27", accent: C.green,
    ar: "اطلب عبر واتساب", fr: "Commandez sur WhatsApp",
    subAr: "أرسل لنا صورة الموديل والمقاس، ونرد عليك بسرعة",
    subFr: "Envoyez-nous la photo du modèle et la pointure, on vous répond vite",
  },
  {
    id: "track-order", url: "https://abdellis.com/order", label: "abdellis.com/order", accent: C.ink,
    ar: "تتبّع طلبك", fr: "Suivez votre commande",
    subAr: "رقم الطلب + رقم الهاتف · أرسل وصل الدفع CCP / بريدي موب من نفس الصفحة",
    subFr: "N° de commande + téléphone · envoyez votre reçu CCP / BaridiMob sur la même page",
  },
];

const qrSvg = (url, color) =>
  QRCode.toString(url, { type: "svg", errorCorrectionLevel: "Q", margin: 0, color: { dark: color, light: "#0000" } });

const css = `
@font-face { font-family: Cairo; font-weight: 600; src: url(${font("cairo", "cairo-arabic-600-normal.woff2")}); unicode-range: U+0600-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF; }
@font-face { font-family: Cairo; font-weight: 800; src: url(${font("cairo", "cairo-arabic-800-normal.woff2")}); unicode-range: U+0600-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF; }
@font-face { font-family: Cairo; font-weight: 600; src: url(${font("cairo", "cairo-latin-600-normal.woff2")}); }
@font-face { font-family: Cairo; font-weight: 800; src: url(${font("cairo", "cairo-latin-800-normal.woff2")}); }
@font-face { font-family: Archivo; font-weight: 500; src: url(${font("archivo", "archivo-latin-500-normal.woff2")}); }
@font-face { font-family: Archivo; font-weight: 700; src: url(${font("archivo", "archivo-latin-700-normal.woff2")}); }
@font-face { font-family: Archivo; font-weight: 800; src: url(${font("archivo", "archivo-latin-800-normal.woff2")}); }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #fff; color: ${C.ink}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.ar { font-family: Cairo, sans-serif; direction: rtl; }
.fr { font-family: Archivo, sans-serif; }
svg { display: block; }
`;

function poster(c) {
  const head = c.brandAr
    ? `<div class="brand"><div class="ar bn">${c.brandAr}</div><div class="fr bf">${c.brandFr}</div><div class="by"><span class="ar">${c.byAr}</span> · <span class="fr">${c.byFr}</span></div></div>`
    : `<div class="logo">${logo}</div>`;
  return `<section class="poster" style="--accent:${c.accent}">
  <div class="panel">
    <div class="bar"></div>
    ${head}
    <h1 class="ar">${c.ar}</h1>
    <h2 class="fr">${c.fr}</h2>
    <div class="qrbox"><div class="qr">${c._svg}</div></div>
    <div class="scan"><span class="ar">امسح الرمز بكاميرا هاتفك</span><span class="dot">·</span><span class="fr">Scannez avec l'appareil photo</span></div>
    <div class="url fr">${c.label}</div>
    <p class="ar sub">${c.subAr}</p>
    <p class="fr sub">${c.subFr}</p>
    <footer>${c.brandAr ? `<div class="logo small">${logo}</div>` : ""}<div class="fr ph">${PHONES}</div></footer>
  </div>
</section>`;
}

const posterCss = `
@page { size: A4; margin: 0; }
.poster { width: 210mm; height: 297mm; padding: 9mm; page-break-after: always; }
.panel { position: relative; height: 100%; background: ${C.bg}; border-radius: 6mm; padding: 14mm 14mm 10mm; display: flex; flex-direction: column; align-items: center; text-align: center; overflow: hidden; }
.bar { position: absolute; inset: 0 0 auto 0; height: 5mm; background: var(--accent); }
.logo { width: 92mm; margin-top: 2mm; }
.logo.small { width: 42mm; margin: 0; }
.brand { margin-top: 1mm; }
.bn { font-weight: 800; font-size: 30pt; line-height: 1.1; }
.bf { font-weight: 800; font-size: 17pt; letter-spacing: .08em; text-transform: uppercase; margin-top: 1mm; }
.by { font-size: 10pt; color: ${C.mut}; margin-top: 1.5mm; }
.by .ar { font-weight: 600; } .by .fr { font-weight: 500; }
h1 { font-weight: 800; font-size: 34pt; line-height: 1.15; margin-top: 9mm; }
h2 { font-weight: 700; font-size: 19pt; line-height: 1.2; margin-top: 2mm; color: var(--accent); }
.qrbox { margin-top: 8mm; background: #fff; border-radius: 5mm; padding: 8mm; border: .6mm solid ${C.line}; }
.qr { width: 100mm; height: 100mm; }
.qr svg { width: 100%; height: 100%; }
.scan { margin-top: 5mm; font-size: 11pt; color: ${C.mut}; display: flex; gap: 2.5mm; align-items: baseline; direction: rtl; }
.scan .ar { font-weight: 600; } .scan .fr { font-weight: 500; }
.url { margin-top: 2mm; font-weight: 800; font-size: 18pt; letter-spacing: .01em; }
.sub { font-size: 11.5pt; color: ${C.mut}; line-height: 1.45; max-width: 160mm; }
.ar.sub { margin-top: 5mm; font-weight: 600; } .fr.sub { margin-top: 1mm; font-weight: 500; }
footer { margin-top: auto; display: flex; align-items: center; justify-content: center; gap: 6mm; padding-top: 4mm; border-top: .4mm solid ${C.line}; width: 100%; }
.ph { font-weight: 700; font-size: 13pt; }
`;

function card(c) {
  const name = c.brandAr
    ? `<div class="ar cbn">${c.brandAr}</div><div class="fr cbf">${c.brandFr}</div>`
    : `<div class="clogo">${logo}</div>`;
  return `<div class="card" style="--accent:${c.accent}"><div class="cqr">${c._svg}</div><div class="ctext">${name}<div class="ar ch">${c.ar}</div><div class="fr cf">${c.fr}</div><div class="fr cu">${c.label}</div></div></div>`;
}

const cardCss = `
@page { size: A4; margin: 0; }
.sheet { width: 210mm; height: 297mm; padding: 11mm 20mm; display: grid; grid-template-columns: 85mm 85mm; grid-auto-rows: 55mm; justify-content: center; page-break-after: always; }
.card { position: relative; direction: rtl; width: 85mm; height: 55mm; background: ${C.bg}; display: flex; align-items: center; gap: 4mm; padding: 4.5mm; outline: .2mm dashed #b9ab99; outline-offset: -0.1mm; overflow: hidden; }
.card::before { content: ""; position: absolute; inset: 0 0 0 auto; width: 1.6mm; background: var(--accent); }
.cqr { flex: none; width: 40mm; height: 40mm; background: #fff; padding: 2.6mm; border-radius: 1.6mm; }
.cqr svg { width: 100%; height: 100%; }
.ctext { min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: .6mm; text-align: right; }
.ctext .fr { direction: ltr; }
.clogo { width: 30mm; margin-bottom: 1mm; }
.cbn { font-weight: 800; font-size: 12pt; line-height: 1.1; }
.cbf { font-weight: 800; font-size: 7pt; letter-spacing: .08em; text-transform: uppercase; margin-bottom: .8mm; }
.ch { font-weight: 800; font-size: 10.5pt; line-height: 1.25; }
.cf { font-weight: 700; font-size: 7.6pt; line-height: 1.2; color: var(--accent); }
.cu { font-weight: 800; font-size: 6.6pt; margin-top: 1.2mm; overflow-wrap: anywhere; }
`;

const page = (body, extra) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}${extra}</style></head><body>${body}</body></html>`;

export async function build(out = here) {
  mkdirSync(join(out, "raw"), { recursive: true });
  for (const c of CODES) {
    c._svg = await qrSvg(c.url, C.ink);
    await QRCode.toFile(join(out, "raw", `${c.id}.png`), c.url, { width: 2048, margin: 4, errorCorrectionLevel: "Q", color: { dark: "#000000", light: "#ffffff" } });
    writeFileSync(join(out, "raw", `${c.id}.svg`), await QRCode.toString(c.url, { type: "svg", margin: 4, errorCorrectionLevel: "Q", color: { dark: "#000000", light: "#ffffff" } }));
  }
  const browser = await chromium.launch();
  const p = await browser.newPage();
  const render = async (html, file, name) => {
    const tmp = join(out, `.${name}.html`);
    writeFileSync(tmp, html);
    await p.goto(pathToFileURL(tmp).href);
    await p.evaluate(() => document.fonts.ready);
    await p.pdf({ path: join(out, file), format: "A4", printBackground: true, preferCSSPageSize: true });
    return tmp;
  };
  const tmps = [];
  tmps.push(await render(page(CODES.map(poster).join(""), posterCss), "posters-A4.pdf", "posters"));
  tmps.push(await render(page(CODES.map((c) => `<section class="sheet">${card(c).repeat(10)}</section>`).join(""), cardCss), "cards-A4.pdf", "cards"));
  await browser.close();
  if (!process.env.KEEP_HTML) for (const t of tmps) rmSync(t);
  return tmps;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tmps = await build(process.argv[2] || here);
  console.log("done:", CODES.map((c) => c.id).join(", "), process.env.KEEP_HTML ? `| html kept: ${tmps.join(", ")}` : "");
}
