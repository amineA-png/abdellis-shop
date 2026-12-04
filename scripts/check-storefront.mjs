// Storefront check (Playwright, 390x844, Arabic). Usage:
//   node scripts/check-storefront.mjs http://localhost:8799 [shotsDir]
// Needs some stock > 0 on at least one published product (local D1: UPDATE stock SET qty=2 ...).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = (process.argv[2] || "http://localhost:8787").replace(/\/$/, "");
const shots = process.argv[3] || "";
let failed = 0;
const ok = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) failed++; };
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "ar-DZ" });
await ctx.addInitScript(() => { try { if (!localStorage.getItem("abdellis-lang")) localStorage.setItem("abdellis-lang", "ar"); } catch (e) {} });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const u = m.location().url || "";
  if (/fonts\.(googleapis|gstatic)\.com|google\.com\/maps/.test(u)) return; // third-party, may be blocked offline
  errors.push("console: " + m.text() + " " + u);
});

// ---- collection: quick view sizes
await page.goto(base + "/collection.html#all");
await page.waitForSelector("#grid .card");
const pick = await page.evaluate(() => {
  const ps = window.ABDELLIS.products;
  for (const p of ps) for (const c of p.colors) {
    const m = p.stock[c] || {}, sizes = Object.keys(m).map(Number).sort((a, b) => a - b);
    const gone = sizes.filter((s) => m[s] === 0), have = sizes.filter((s) => m[s] > 0);
    if (gone.length && have.length) return { id: p.id, color: c, gone: gone[0], have: have[0], qty: m[have[0]], firstInStockColor: p.colors.find((k) => Object.values(p.stock[k] || {}).some((q) => q > 0)) };
  }
  return null;
});
ok(!!pick, "found a product with both sold-out and in-stock sizes");
if (pick) {
  ok(await page.evaluate(() => window.ABDELLIS.products.every((p) => p.colors.length > 0)), "no product without colours is rendered");
  await page.click(`[data-view="${pick.id}"]`);
  await page.waitForSelector("#qvSizes .chip");
  if (pick.firstInStockColor !== pick.color) await page.click(`[data-qv=color][data-v="${pick.color}"]`);
  const soldBtn = page.locator(`#qvSizes [data-v="${pick.gone}"]`);
  const haveBtn = page.locator(`#qvSizes [data-v="${pick.have}"]`);
  ok(await soldBtn.isDisabled(), `sold-out size ${pick.gone} is disabled`);
  ok((await soldBtn.getAttribute("aria-label")).includes("نفدت"), "sold-out size labelled نفدت");
  ok(await haveBtn.isEnabled(), `in-stock size ${pick.have} is enabled`);
  await page.waitForTimeout(700);
  await page.locator("#qvSizes").scrollIntoViewIfNeeded();
  await shot(page, "t4-qv-sizes-ar");

  // ---- bag cap: add qty+1 times, the bag must hold at most qty
  const target = Math.min(9, pick.qty);
  for (let i = 0; i < target + 1; i++) {
    if (i > 0) {
      await page.evaluate(() => { document.querySelector("#bag [data-bag=close]")?.click(); });
      await page.waitForTimeout(350);
      await page.click(`[data-view="${pick.id}"]`);
      await page.waitForSelector("#qvSizes .chip");
      if (pick.firstInStockColor !== pick.color) await page.click(`[data-qv=color][data-v="${pick.color}"]`);
    }
    await page.click(`#qvSizes [data-v="${pick.have}"]`);
    await page.click("[data-qv=add]");
    if (i === target) {
      const err = await page.textContent("#qvErr");
      ok(err.trim().length > 0, "adding beyond stock shows a max-stock message");
      await page.click("[data-qv=close]");
    } else await page.waitForSelector("#bag .lines");
  }
  const bag = await page.evaluate(() => JSON.parse(localStorage.getItem("abdellis-bag") || "[]"));
  const line = bag.find((x) => x.id === pick.id && x.s === pick.have);
  ok(line && line.q === target, `bag quantity capped at stock (${line && line.q} of ${pick.qty})`);
  await page.click("#bagBtn");
  await page.waitForSelector("#bag .lines");
  ok(await page.locator('#bag [data-bag=plus]').first().isDisabled(), "bag + button disabled at stock limit");
  await shot(page, "t4-bag-ar");

  // oversized bag line in localStorage is capped on load
  await page.evaluate((x) => localStorage.setItem("abdellis-bag", JSON.stringify([{ id: x.id, c: x.color, s: x.have, q: 9 }])), pick);
  await page.reload();
  await page.click("#bagBtn");
  await page.waitForSelector("#bag .lines");
  const shown = await page.textContent("#bag .qty span");
  ok(+shown === target, `stale bag line of 9 loads capped at stock (${shown})`);
}

// zero-stock product -> WhatsApp ask button instead of add to bag
const zero = await page.evaluate(() => {
  const p = window.ABDELLIS.products.find((p) => p.colors.every((c) => Object.values(p.stock[c] || {}).every((q) => q === 0)));
  return p ? p.id : null;
});
if (zero) {
  await page.evaluate(() => localStorage.removeItem("abdellis-bag"));
  await page.reload(); await page.waitForSelector("#grid .card");
  await page.click(`[data-view="${zero}"]`);
  await page.waitForSelector(".qv-info");
  ok((await page.locator("[data-qv=add]").count()) === 0, "zero-stock product has no add-to-bag button");
  ok((await page.locator(".qv-info a.btn-wa[href*='wa.me/213772997527']").count()) === 1, "zero-stock product shows the WhatsApp ask button");
  await page.waitForTimeout(700);
  await page.locator(".qv-info a.btn-wa").scrollIntoViewIfNeeded();
  await shot(page, "t4-soldout-ar");
}

// ---- sub-brand page
await page.goto(base + "/mamlakat-asaka");
await page.waitForSelector("h1");
ok((await page.textContent("h1")).includes("مملكة أساكا"), "brand page hero shows Arabic brand name");
const tel = await page.locator('a[href^="tel:"]').evaluateAll((a) => a.map((x) => x.getAttribute("href")));
ok(tel.includes("tel:0772997527") && tel.includes("tel:0559860705"), "brand page has both phone links");
ok((await page.locator('a[href="https://www.instagram.com/mamelakate_asaka_16/"]').count()) === 1, "brand page has Instagram link");
ok((await page.locator('a[href="https://www.google.com/maps/search/?api=1&query=36.66955,3.09508"]').count()) === 1, "brand page has Google Maps link");
ok((await page.locator('a[href^="https://wa.me/213772997527"]').count()) >= 1, "brand page has WhatsApp link");
const nBrand = await page.evaluate(() => window.ABDELLIS.products.filter((p) => p.brand === "mamlakat-asaka").length);
ok((await page.locator("#grid .card").count()) === nBrand, `brand grid shows only mamlakat-asaka products (${nBrand})`);
ok((await page.locator('a[href="collection.html#all"]').count()) >= 1, "brand page links to all Abdellis shoes");
await shot(page, "t4-brand-ar");

// ---- no "58 wilayas" anywhere
for (const path of ["/", "/collection.html", "/stores.html", "/mamlakat-asaka", "/checkout.html"]) {
  for (const lang of ["ar", "fr", "en"]) {
    await page.evaluate((l) => localStorage.setItem("abdellis-lang", l), lang).catch(() => {});
    await page.goto(base + path);
    await page.waitForTimeout(150);
    const txt = await page.evaluate(() => document.body.innerText + " " + document.title + " " + document.querySelector('meta[name=description]')?.content);
    const active = await page.evaluate(() => document.documentElement.lang);
    console.log(`  sweep ${path} lang=${active}`);
    if (active !== lang) ok(false, `page ${path} rendered in ${active}, expected ${lang}`);
    if (/\b58\b|٥٨/.test(txt)) ok(false, `"58" text on ${path} (${lang})`);
  }
}
ok(true, "no '58' text on main pages in ar/fr/en");
await page.evaluate(() => localStorage.setItem("abdellis-lang", "ar"));
await page.goto(base + "/");
await page.waitForSelector("#featured");
await shot(page, "t4-home-ar");

ok(errors.length === 0, "no console errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
