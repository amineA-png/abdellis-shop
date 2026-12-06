// Builds the ABDELLI'S logo files in public/logo from public/brand.js (millipede + ladybug) and the site fonts.
//
//   npm i --no-save harfbuzzjs playwright      (playwright only for the PNG icons; skip with --no-png)
//   FONT_DIR=/path/to/ttf node scripts/build-logos.mjs [--no-png]
//
// FONT_DIR must hold static TTF instances from Google Fonts (any curl user agent gets TTF):
//   archivo-125-800.ttf  (Archivo, wdth 125, wght 800)   archivo-125-600.ttf  (wdth 125, wght 600)
//   cairo-800.ttf        (Cairo, wght 800)               cairo-600.ttf        (Cairo, wght 600)
// e.g. curl -s -A curl "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,800" | grep -o 'https://[^)]*ttf'
//
// Outputs (same names the site already uses, plus Arabic and "no bug" variants for the live header ladybug):
//   abdellis-mark.svg, abdellis-mark-micro.svg, abdellis-app-icon.svg            the millipede symbol
//   abdellis-logo-horizontal(-reversed).svg, abdellis-logo-stacked(-reversed).svg  ABDELLI'S lockups
//   abdellis-logo-ar(-reversed).svg                                                عبدلي'ز lockup
//   header-{fr,ar}-{ink,cream}.svg + header-slots.json                              header art without the ladybug
//   favicon-48.png, apple-touch-icon.png, icon-192.png, icon-512.png, og-image.png
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { loadHb, shape, translate } from "./textpath.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "logo");
const FD = process.env.FONT_DIR || join(ROOT, ".fonts");
const ctx = { window: {}, Math };
vm.runInNewContext(readFileSync(join(ROOT, "public", "brand.js"), "utf8"), ctx);
const B = ctx.window.AbdBrand;
const { C } = B;
await loadHb();

const F = { lat: join(FD, "archivo-125-800.ttf"), latS: join(FD, "archivo-125-600.ttf"), ar: join(FD, "cairo-800.ttf"), arS: join(FD, "cairo-600.ttf") };
const r = (n) => Math.round(n * 100) / 100;
const svgDoc = (vb, body, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label || "Abdelli's"}" viewBox="${vb.map(r).join(" ")}">${body}</svg>\n`;
const write = (name, s) => { writeFileSync(join(OUT, name), s); console.log("wrote", name, s.length, "bytes"); };

// Symbol: the millipede on its rising sweep.
const MARK = B.millipede({});
const MB0 = B.bounds(MARK, 2);
// Lockups use a steeper, more compact sweep so the millipede still reads at header size.
const LOCK_CURVE = [[6, 50], [26, 72], [60, 66], [84, 20]];
const lockMp = (o) => B.millipede(Object.assign({ curve: LOCK_CURVE, s0: 0.5, s1: 0.72, hr: 5.6 }, o || {}));
const MB = B.bounds(lockMp(), 2);
// Compact symbol for small squares: five bigger footprints on a steeper sweep.
const MICRO_CURVE = [[6, 50], [20, 66], [46, 56], [58, 16]];
const micro = (o) => B.millipede(Object.assign({ curve: MICRO_CURVE, n: 5, s0: 0.62, s1: 0.82, hr: 6.4, headTilt: 0.3 }, o || {}));

function bugAt(x, y, rot, s, o) {
  return `<g transform="translate(${r(x)} ${r(y)}) rotate(${r(rot)}) scale(${r(s)})">${B.ladybug(Object.assign({ wings: false, legs: false }, o || {}))}</g>`;
}

/**
 * Wordmark with a ladybug slot. Latin: ABDELLI [bug] S. Arabic: عبدلي [bug] ز (laid out right to left).
 * Returns { d, width, slot: {x, y, rot, s}, cap } with the baseline at y = 0.
 */
function wordmark(lang, size) {
  if (lang === "ar") {
    const a = shape(F.ar, "عبدلي", size, 0), z = shape(F.ar, "ز", size, 0);
    const gap = size * 0.4;
    // Visual order left -> right: ز, bug, عبدلي
    const d = z.d + translate(a.d, z.width + gap, 0);
    return { d, width: z.width + gap + a.width, slot: { x: z.width + gap / 2, y: -size * 0.52, rot: 112, s: size / 52 }, cap: size * 0.62 };
  }
  const tr = 0.045, a = shape(F.lat, "ABDELLI", size, tr), s = shape(F.lat, "S", size, 0);
  const gap = size * 0.42;
  const d = a.d + translate(s.d, a.width + gap, 0);
  return { d, width: a.width + gap + s.width, slot: { x: a.width + gap / 2 + size * 0.01, y: -size * 0.56, rot: 106, s: size / 54 }, cap: size * 0.715 };
}

function tagline(lang, size) {
  return lang === "ar" ? shape(F.arS, "أحذية · الجزائر", size, 0) : shape(F.latS, "SHOES · ALGERIA", size, 0.42);
}

/** Horizontal lockup. ink = letters colour, cream = millipede eye. bug = draw the ladybug apostrophe. */
function horizontal(lang, ink, eye, bug, noTag) {
  const size = 60, wm = wordmark(lang, size), tg0 = tagline(lang, lang === "ar" ? 15 : 11), tg = noTag ? { d: "", width: 0 } : tg0;
  // Mark scaled so its height is ~1.45x the cap height
  const mh = wm.cap * 1.5, ms = mh / MB[3], mw = MB[2] * ms;
  const gap = 16, tgY = lang === "ar" ? 30 : 24;
  const m = lockMp({ ink, eye });
  let body = "", slot;
  if (lang === "ar") {
    // [wordmark][gap][mirrored millipede]; tagline right-aligned under the wordmark
    const mx = wm.width + gap;
    body += `<g transform="translate(${r(mx + mw)} ${r(-wm.cap / 2 - mh / 2 + 4)}) scale(${r(-ms)} ${r(ms)}) translate(${r(-MB[0])} ${r(-MB[1])})">${m.svg}</g>`;
    body += `<path d="${wm.d}" fill="${ink}"/>`;
    if (!noTag) body += `<path d="${translate(tg.d, wm.width - tg.width - 18, tgY)}" fill="${ink}" fill-opacity=".72"/>` +
      `<path d="M${r(wm.width - 12)} ${r(tgY - 5)}H${r(wm.width)}" stroke="${C.red}" stroke-width="2" stroke-linecap="round"/>`;
    slot = wm.slot;
    if (bug) body += bugAt(slot.x, slot.y, slot.rot, slot.s);
    const vb = noTag ? [-4, -wm.cap - 24, mx + mw + 8, wm.cap + 24 + 26] : [-4, -wm.cap - 30, mx + mw + 8, wm.cap + 30 + tgY + 16];
    return { svg: body, vb, slot };
  }
  const wx = mw + gap;
  body += `<g transform="translate(0 ${r(-wm.cap / 2 - mh / 2 + 6)}) scale(${r(ms)}) translate(${r(-MB[0])} ${r(-MB[1])})">${m.svg}</g>`;
  body += `<path d="${translate(wm.d, wx, 0)}" fill="${ink}"/>`;
  if (!noTag) body += `<path d="M${r(wx + 2)} ${r(tgY - 4)}H${r(wx + 14)}" stroke="${C.red}" stroke-width="2" stroke-linecap="round"/>` +
    `<path d="${translate(tg.d, wx + 22, tgY)}" fill="${ink}" fill-opacity=".72"/>`;
  slot = { x: wx + wm.slot.x, y: wm.slot.y, rot: wm.slot.rot, s: wm.slot.s };
  if (bug) body += bugAt(slot.x, slot.y, slot.rot, slot.s);
  const vb = noTag ? [-2, -wm.cap - 22, wx + wm.width + 6, wm.cap + 22 + 14] : [-2, -wm.cap - 22, wx + wm.width + 6, wm.cap + 22 + tgY + 10];
  return { svg: body, vb, slot };
}

function stacked(ink, eye) {
  const size = 60, wm = wordmark("fr", size), tg = tagline("fr", 11);
  const mw = wm.width * 0.62, ms = mw / MB[2], mh = MB[3] * ms;
  const m = lockMp({ ink, eye });
  const top = -wm.cap - 14 - mh;
  let body = `<g transform="translate(${r((wm.width - mw) / 2)} ${r(top)}) scale(${r(ms)}) translate(${r(-MB[0])} ${r(-MB[1])})">${m.svg}</g>`;
  body += `<path d="${wm.d}" fill="${ink}"/>`;
  const ty = 30, tx = (wm.width - tg.width) / 2;
  body += `<path d="${translate(tg.d, tx, ty)}" fill="${ink}" fill-opacity=".72"/>`;
  body += `<path d="M${r(tx - 26)} ${r(ty - 4)}H${r(tx - 12)}" stroke="${C.red}" stroke-width="2" stroke-linecap="round"/>`;
  body += `<path d="M${r(tx + tg.width + 12)} ${r(ty - 4)}H${r(tx + tg.width + 26)}" stroke="${C.green}" stroke-width="2" stroke-linecap="round"/>`;
  body += bugAt(wm.slot.x, wm.slot.y, wm.slot.rot, wm.slot.s);
  return { svg: body, vb: [-6, top - 4, wm.width + 12, -top + ty + 12] };
}

// ---- Symbol files ----
write("abdellis-mark.svg", svgDoc(MB0, MARK.svg, "Abdelli's"));
const MI = micro(), MIB = B.bounds(MI, 2);
write("abdellis-mark-micro.svg", svgDoc(MIB, MI.svg, "Abdelli's"));
function appIcon(px) {
  const pad = 14, side = Math.max(MIB[2], MIB[3]) + pad * 2;
  const ox = (side - MIB[2]) / 2 - MIB[0], oy = (side - MIB[3]) / 2 - MIB[1];
  return { side, body: `<rect width="${r(side)}" height="${r(side)}" rx="${r(side * 0.22)}" fill="${C.cream}"/><g transform="translate(${r(ox)} ${r(oy)})">${MI.svg}</g>` };
}
const ai = appIcon();
write("abdellis-app-icon.svg", svgDoc([0, 0, ai.side, ai.side], ai.body, "Abdelli's"));

// ---- Lockups ----
const slots = {};
for (const [lang, file] of [["fr", "abdellis-logo-horizontal"], ["ar", "abdellis-logo-ar"]]) {
  const ink = horizontal(lang, C.ink, C.cream, true), rev = horizontal(lang, C.cream, C.ink, true);
  write(file + ".svg", svgDoc(ink.vb, ink.svg, lang === "ar" ? "عبدلي'ز" : "Abdelli's"));
  write(file + "-reversed.svg", svgDoc(rev.vb, rev.svg, lang === "ar" ? "عبدلي'ز" : "Abdelli's"));
  // Header art: same lockup without the ladybug (the site draws a live one in the slot)
  const hi = horizontal(lang, C.ink, C.cream, false, true), hc = horizontal(lang, C.cream, C.ink, false, true);
  write(`header-${lang}-ink.svg`, svgDoc(hi.vb, hi.svg, ""));
  write(`header-${lang}-cream.svg`, svgDoc(hc.vb, hc.svg, ""));
  const [x0, y0, w, h] = hi.vb, sl = hi.slot;
  // Slot as fractions of the image box; size = ladybug length (about 22 units) as a fraction of the width
  slots[lang] = { x: r(((sl.x - x0) / w) * 1000) / 1000, y: r(((sl.y - y0) / h) * 1000) / 1000, w: r(((22 * sl.s) / w) * 1000) / 1000, rot: sl.rot, ratio: r(w / h) };
}
writeFileSync(join(OUT, "header-slots.json"), JSON.stringify(slots, null, 1) + "\n");
console.log("slots", JSON.stringify(slots));
const st = stacked(C.ink, C.cream), str = stacked(C.cream, C.ink);
write("abdellis-logo-stacked.svg", svgDoc(st.vb, st.svg));
write("abdellis-logo-stacked-reversed.svg", svgDoc(str.vb, str.svg));

// ---- PNG icons and the social image ----
if (!process.argv.includes("--no-png")) {
  const pw = await import(process.env.PW_MODULE || "playwright");
  const chromium = pw.chromium || pw.default.chromium;
  const b = await chromium.launch();
  const shot = async (html, w, h, file) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await p.setContent(`<html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden">${html}</body></html>`);
    await p.screenshot({ path: join(OUT, file), omitBackground: false });
    await p.close();
    console.log("wrote", file);
  };
  const icon = (px) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${r(ai.side)} ${r(ai.side)}">${ai.body.replace(/rx="[^"]*"/, 'rx="0"')}</svg>`;
  await shot(icon(48), 48, 48, "favicon-48.png");
  await shot(icon(180), 180, 180, "apple-touch-icon.png");
  await shot(icon(192), 192, 192, "icon-192.png");
  await shot(icon(512), 512, 512, "icon-512.png");
  const lg = horizontal("fr", C.ink, C.cream, true), la = horizontal("ar", C.ink, C.cream, true);
  const big = B.millipede({}), bb = B.bounds(big, 2);
  await shot(
    `<div style="width:1200px;height:630px;background:${C.cream};position:relative;font-family:sans-serif">` +
      `<svg style="position:absolute;right:-60px;top:250px;opacity:.14" width="760" viewBox="${bb.map(r).join(" ")}">${big.svg}</svg>` +
      `<svg style="position:absolute;left:90px;top:150px" width="820" viewBox="${lg.vb.map(r).join(" ")}">${lg.svg}</svg>` +
      `<svg style="position:absolute;left:90px;top:400px" width="420" viewBox="${la.vb.map(r).join(" ")}">${la.svg}</svg>` +
      `<div style="position:absolute;left:0;right:0;bottom:0;height:14px;background:linear-gradient(90deg,${C.green} 0 50%,${C.red} 50%)"></div></div>`,
    1200, 630, "og-image.png",
  );
  await b.close();
}
