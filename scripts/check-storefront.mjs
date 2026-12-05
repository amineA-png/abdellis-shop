// Storefront check (Playwright, 390x844, Arabic). Usage:
//   node scripts/check-storefront.mjs http://localhost:8799 [shotsDir]
// Needs some stock > 0 on at least one published product (local D1: UPDATE stock SET qty=2 ...).
// The custom-colour / colour-photo section adds a "light_blue" variant and two tagged photos to product 27 in the LOCAL
// D1 (npx wrangler d1 execute abdellis --local) and removes them again at the end; it is skipped when the URL is not local.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = (process.argv[2] || "http://localhost:8787").replace(/\/$/, "");
const shots = process.argv[3] || "";
let failed = 0;
const ok = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) failed++; };
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const d1 = (sql) => execSync(`npx wrangler d1 execute abdellis --local --command "${sql}"`, { stdio: "ignore" });
const CUSTOM_CLEANUP = "DELETE FROM photos WHERE product_id = 27 AND sort >= 100; DELETE FROM stock WHERE variant_id IN (SELECT id FROM variants WHERE sku = '27-light_blue-38'); DELETE FROM variants WHERE sku = '27-light_blue-38'";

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
  if (/\/no\/such\/page$/.test(u)) return; // the 404 check below requests it on purpose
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

// ---- track my order: menu + footer link on every page, lookup form on order.html (number + phone)
for (const path of ["/", "/collection.html", "/stores.html", "/mamlakat-asaka", "/checkout.html", "/order.html"]) {
  await page.goto(base + path);
  await page.waitForSelector("#ftr .foot");
  const nav = await page.locator('#nav a[href="order.html"]').count(), foot = await page.locator('#ftr a[href="order.html"]').count();
  if (!(nav === 1 && foot === 1)) ok(false, `track-my-order link in menu (${nav}) and footer (${foot}) on ${path}`);
}
ok(true, "track-my-order link in the menu and the footer of every page");
await page.goto(base + "/");
await page.waitForSelector("#ftr .foot");
ok((await page.textContent('#ftr a[href="order.html"]')).trim() === "تتبّع طلبي", "track link reads «تتبّع طلبي»");
await page.evaluate(() => sessionStorage.clear());
await page.click('#ftr a[href="order.html"]');
await page.waitForSelector("#orForm");
ok((await page.locator("#orForm #orn").count()) === 1 && (await page.locator("#orForm #orp").count()) === 1, "order page offers the number + phone form");
await page.click("#burger");
await page.waitForTimeout(400);
ok(await page.locator('#nav a[href="order.html"]').isVisible(), "track link visible in the open mobile menu");
await shot(page, "fix-track-menu-ar");
await page.keyboard.press("Escape");

// ---- FAQ: no WhatsApp-only / 2-hour promise
for (const l of ["ar", "fr", "en"]) {
  await page.evaluate((x) => localStorage.setItem("abdellis-lang", x), l);
  await page.goto(base + "/");
  await page.waitForSelector('[data-i="a1"]', { state: "attached" });
  await page.waitForTimeout(150);
  const a1 = await page.evaluate(() => document.querySelector('[data-i="a1"]').textContent);
  ok(!/2 ?h|ساعتين|heures|hours/.test(a1) && /CCP/.test(a1) && /BaridiMob/.test(a1), `FAQ "how do I order" (${l}) names the site checkout, no time promise`);
}
await page.evaluate(() => localStorage.setItem("abdellis-lang", "ar"));

// ---- custom 404 page: status 404, styled, header/footer rendered, from any depth
{
  const r = await page.goto(base + "/no/such/page");
  ok(r.status() === 404, `unknown path answers 404 (${r.status()})`);
  await page.waitForSelector("#ftr .foot");
  const styled = await page.evaluate(() => getComputedStyle(document.querySelector(".foot")).backgroundColor !== "rgba(0, 0, 0, 0)" || document.styleSheets.length > 1);
  ok(styled && (await page.locator(".nf h1").count()) === 1, "404 page loads its styles and scripts from a nested path");
  await shot(page, "fix-404-ar");
}

// ---- custom colour (not one of the 8 known) and colour-tagged photos in the quick view
// Writes test rows to the LOCAL D1, so it only runs against a local server (wrangler dev); skipped for a deployed URL.
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base);
if (!isLocal) console.log("SKIP custom colour / colour photos: needs the local D1 (run against wrangler dev)");
else try {
  d1(CUSTOM_CLEANUP);
  d1("INSERT INTO variants (product_id, color, size, sku) VALUES (27, 'light_blue', 38, '27-light_blue-38'); " +
    "INSERT INTO stock (variant_id, store_id, qty) SELECT id, 'mamlakat-asaka', 2 FROM variants WHERE sku = '27-light_blue-38'; " +
    "INSERT INTO photos (product_id, r2_key, color, sort) VALUES (27, 'seed/clog-noir.jpg', 'light_blue', 100), (27, 'seed/clog-creme.jpg', 'black', 101)");
  // A fresh context: /data.js is cacheable for 60 s, and the page above already holds a copy without these rows.
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "ar-DZ" });
  await ctx2.addInitScript(() => { try { if (!localStorage.getItem("abdellis-lang")) localStorage.setItem("abdellis-lang", "ar"); } catch (e) {} });
  const cp = await ctx2.newPage();
  cp.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await cp.goto(base + "/collection.html#all");
  await cp.waitForSelector("#grid .card");
  const dot = cp.locator('[data-view="27"]').first().locator("xpath=ancestor::article").locator(".dot.unk");
  ok((await dot.count()) === 1 && (await dot.getAttribute("title")) === "light blue", "card: unknown colour gets a neutral dot titled «light blue»");
  await cp.click('[data-view="27"]');
  await cp.waitForSelector(".qv-info");
  ok((await cp.locator(".qv-pics button").count()) === 3, "quick view shows a thumbnail per photo (3)");
  const sw = cp.locator('[data-qv=color][data-v="light_blue"]');
  ok((await sw.getAttribute("class")).includes("unk") && (await sw.getAttribute("aria-label")).startsWith("light blue"), "quick view: unknown colour swatch is neutral and labelled «light blue»");
  await sw.click();
  await cp.waitForTimeout(300);
  ok((await cp.getAttribute(".qv-stage > img.photo", "src")).endsWith("seed/clog-noir.jpg"), "choosing light_blue shows the photo tagged light_blue");
  ok((await cp.textContent("#qvCol")).trim() === "light blue", "selected colour label reads «light blue»");
  ok((await cp.getAttribute("#qvWa", "href")).includes(encodeURIComponent("light blue")), "WhatsApp order message names «light blue»");
  await shot(cp, "fix-custom-colour-qv-ar");
  await cp.click('.qv-pics button[data-i="0"]');
  ok((await cp.getAttribute(".qv-stage > img.photo", "src")).endsWith("seed/women-wave.jpg"), "a photo thumbnail switches the main photo");
  await cp.click('[data-qv=color][data-v="black"]');
  await cp.waitForTimeout(300);
  ok((await cp.getAttribute(".qv-stage > img.photo", "src")).endsWith("seed/clog-creme.jpg"), "choosing black shows the photo tagged black");
  await cp.click('[data-qv=color][data-v="light_blue"]');
  await cp.click('#qvSizes [data-v="38"]');
  await cp.click("[data-qv=add]");
  await cp.waitForSelector("#bag .lines");
  ok((await cp.textContent("#bag .l-meta")).includes("light blue"), "bag line names «light blue»");
  await shot(cp, "fix-custom-colour-bag-ar");
  // a product with a single photo shows no thumbnails
  await cp.evaluate(() => { localStorage.removeItem("abdellis-bag"); });
  await cp.goto(base + "/collection.html#all");
  await cp.waitForSelector("#grid .card");
  const single = await cp.evaluate(() => (window.ABDELLIS.products.find((p) => p.photos.length === 1) || {}).id);
  await cp.click(`[data-view="${single}"]`);
  await cp.waitForSelector(".qv-info");
  ok((await cp.locator(".qv-pics").count()) === 0 && (await cp.locator(".qv-stage > img.photo").count()) === 1, "single-photo product: main photo, no thumbnails");
  await ctx2.close();
} finally {
  d1(CUSTOM_CLEANUP);
}

ok(errors.length === 0, "no console errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
