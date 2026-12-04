// Admin walkthrough (Playwright, 390x844, Arabic then French) against a running `npx wrangler dev` with local D1.
// Usage: node scripts/check-admin.mjs <baseUrl> <ownerEmail> <ownerPass> <uploaderEmail> <uploaderPass> [shotsDir]
// Prepare: apply migrations locally, create the owner (scripts/create-owner.mjs --file into local D1), upload the seed photos
// (scripts/upload-seed-photos.mjs --local). The uploader is created (or reactivated) here through the users API as the owner,
// and deactivated again at the end.
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const [base0, OWNER_EMAIL, OWNER_PASS, UP_EMAIL, UP_PASS, shots = ""] = process.argv.slice(2);
if (!base0 || !OWNER_EMAIL || !OWNER_PASS || !UP_EMAIL || !UP_PASS) {
  console.error("Usage: node scripts/check-admin.mjs <baseUrl> <ownerEmail> <ownerPass> <uploaderEmail> <uploaderPass> [shotsDir]");
  process.exit(2);
}
const base = base0.replace(/\/$/, "");
if (shots) mkdirSync(shots, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), "check-admin-"));
let failed = 0;
const ok = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) failed++; };

const browser = await chromium.launch();
const errors = [];
let expectedLoginError = false;
async function newCtx(lang) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: lang === "ar" ? "ar-DZ" : "fr-FR" });
  await ctx.addInitScript((l) => { try { if (!localStorage.getItem("abdellis-admin-lang")) localStorage.setItem("abdellis-admin-lang", l); } catch (e) {} }, lang);
  ctx.on("page", (p) => {
    p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    p.on("console", (m) => {
      if (m.type() !== "error") return;
      const u = m.location().url || "";
      if (/fonts\.(googleapis|gstatic)\.com|google\.com\/maps/.test(u)) return; // third party, may be blocked offline
      if (expectedLoginError && /\/admin\/api\/login/.test(u)) return; // the deliberate wrong-password attempt
      errors.push("console: " + m.text() + " " + u);
    });
  });
  return ctx;
}

// ---- generic per-screen audits
async function audit(page, name, lang) {
  await page.waitForTimeout(250);
  const r = await page.evaluate(() => {
    const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== "hidden" && !el.closest("[hidden]"); };
    const small = [];
    const sel = "a[href], button, select, textarea, input:not([type=hidden]):not([type=file]):not([type=checkbox]), label.btn, label.switch";
    for (const el of document.querySelectorAll(sel)) {
      if (!vis(el)) continue;
      const b = el.getBoundingClientRect();
      if (b.width < 43.5 || b.height < 43.5) small.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 20)}" ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, small, dir: document.documentElement.dir, lang: document.documentElement.lang };
  });
  ok(r.sw <= r.iw, `${lang}/${name}: no horizontal scroll (${r.sw} <= ${r.iw})`);
  ok(r.small.length === 0, `${lang}/${name}: tap targets >= 44px` + (r.small.length ? " -> " + r.small.slice(0, 5).join("; ") : ""));
  if (shots) await page.screenshot({ path: `${shots}/t10-${lang}-${name}.png` });
}
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(150); };
const tabsOf = (page) => page.$$eval(".tabs a", (as) => as.map((a) => a.getAttribute("href")));

async function login(page, email, pass) {
  await page.goto(base + "/admin/");
  await page.waitForSelector("#loginForm");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", pass);
  await page.click("#loginForm button[type=submit]");
  await page.waitForSelector(".tabs");
}
async function logout(page) { await page.click("#logoutBtn"); await page.waitForSelector("#loginForm"); }

// A real 3000x2000 JPEG (made in the browser) so the resize path is exercised.
async function makeBigJpeg(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 3000; c.height = 2000;
    const g = c.getContext("2d"); const gr = g.createLinearGradient(0, 0, 3000, 2000); gr.addColorStop(0, "#c8102e"); gr.addColorStop(1, "#141414");
    g.fillStyle = gr; g.fillRect(0, 0, 3000, 2000); g.fillStyle = "#fff"; g.font = "200px sans-serif"; g.fillText("TEST SHOE", 600, 1100);
    return c.toDataURL("image/jpeg", 0.95).split(",")[1];
  });
  const f = join(tmp, "big.jpg"); writeFileSync(f, Buffer.from(b64, "base64")); return f;
}

// ======================================================================== Arabic
const ctx = await newCtx("ar");
const page = await ctx.newPage();
const NAME_AR = "حذاء تجريبي " + Date.now() % 100000, NAME_FR = "Test Shoe " + Date.now() % 100000;

// owner session through the API only to make sure the uploader exists
await page.goto(base + "/admin/");
await page.waitForSelector("#loginForm");
ok((await page.getAttribute("html", "dir")) === "rtl" && (await page.getAttribute("html", "lang")) === "ar", "ar: <html lang=ar dir=rtl> by default");
await audit(page, "login", "ar");

// wrong password -> message in Arabic
expectedLoginError = true;
await page.fill("[name=email]", OWNER_EMAIL); await page.fill("[name=password]", "definitely-wrong-pw");
await page.click("#loginForm button[type=submit]");
await page.waitForSelector("#loginErr:not([hidden])");
ok((await page.textContent("#loginErr")).includes("غير صحيحة"), "ar: wrong password shows the Arabic error");
expectedLoginError = false;

// make sure the uploader exists (owner via API in the same context)
await page.fill("[name=password]", OWNER_PASS);
await page.click("#loginForm button[type=submit]");
await page.waitForSelector(".tabs");
const made = await page.evaluate(async ([e, p]) => {
  const have = (await (await fetch("/admin/api/users")).json()).find((u) => u.email === e.toLowerCase());
  if (have) { // re-run: this script deactivated it at the end of the last run
    const r = await fetch("/admin/api/users/" + have.id, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ active: true, password: p }) });
    return r.status;
  }
  const r = await fetch("/admin/api/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: e, name: "Uploader Test", password: p, role: "uploader" }) });
  return r.status;
}, [UP_EMAIL, UP_PASS]);
ok(made === 201 || made === 200, `uploader exists (users API ${made})`);
await logout(page);

// ---- uploader: create a product with a photo -> draft
await login(page, UP_EMAIL, UP_PASS);
ok(page.url().endsWith("#/products"), "uploader lands on products");
const upTabs = await tabsOf(page);
ok(JSON.stringify(upTabs) === JSON.stringify(["#/products", "#/stock"]), "uploader menu: products + stock only " + upTabs);
await go(page, "#/orders"); await page.waitForTimeout(300);
ok(page.url().endsWith("#/products"), "uploader cannot open #/orders (redirected)");
await go(page, "#/settings"); await page.waitForTimeout(300);
ok(page.url().endsWith("#/products"), "uploader cannot open #/settings (redirected)");
await audit(page, "products", "ar");

await go(page, "#/products/new");
await page.waitForSelector("#pform");
const bigJpeg = await makeBigJpeg(page);
await page.fill("[name=name_ar]", NAME_AR);
await page.fill("[name=name_fr]", NAME_FR);
await page.fill("[name=price]", "4900");
await page.click('#colorChips [data-c="black"]');
await page.fill("[name=smin]", "36"); await page.fill("[name=smax]", "40");
ok((await page.locator("[name=status]").count()) === 0, "uploader: no status selector");
const cam = page.locator('input[capture="environment"]');
ok((await cam.count()) === 1 && (await cam.getAttribute("accept")) === "image/*" && (await cam.getAttribute("multiple")) !== null, "camera input: accept=image/* capture=environment multiple");
ok((await page.locator('input[type=file]:not([capture])').count()) === 1, "gallery input present (no capture)");
await page.setInputFiles('input[type=file]:not([capture])', bigJpeg);
await page.waitForSelector(".photo-row.pending");
await audit(page, "product-new", "ar");
await page.click("#saveBtn");
await page.waitForURL(/#\/products\/\d+$/);
const productId = Number(page.url().split("/").pop());
await page.waitForSelector(".photo-row[data-id]");
ok((await page.locator(".photo-row[data-id]").count()) === 1, "photo uploaded and listed after create");
ok((await page.textContent(".badge.ps-draft")) !== null, "new product by uploader is a draft");
const dims = await page.evaluate(async () => {
  const src = document.querySelector(".photo-row[data-id] img").src;
  const bmp = await createImageBitmap(await (await fetch(src)).blob());
  return [bmp.width, bmp.height];
});
ok(Math.max(...dims) === 1600, `photo resized in the browser to 1600px long side (${dims.join("x")})`);
// reorder + delete (second photo)
await page.setInputFiles('input[type=file]:not([capture])', bigJpeg);
await page.waitForFunction(() => document.querySelectorAll(".photo-row[data-id]").length === 2);
await page.click(".photo-row[data-id]:nth-of-type(2) [data-up]");
await page.waitForTimeout(400);
ok((await page.locator(".photo-row[data-id]").first().locator(".badge").count()) === 1, "reorder: moved photo becomes main");
await page.click(".photo-row[data-id]:nth-of-type(2) [data-del]");
await page.waitForSelector(".modal");
await audit(page, "confirm-dialog", "ar");
await page.click('.modal [data-x="yes"]');
await page.waitForFunction(() => document.querySelectorAll(".photo-row[data-id]").length === 1);
ok(true, "photo delete asks confirmation, then removes");
await page.waitForSelector("#stockGrid .cell");
await audit(page, "product-edit", "ar");
await go(page, "#/stock"); await page.waitForSelector("#sProd");
await page.waitForSelector("#sGrid .cell, #sGrid .empty");
await audit(page, "stock", "ar");
await logout(page);

// ---- owner: orders empty, publish, stock 2 in size 38
await login(page, OWNER_EMAIL, OWNER_PASS);
const ownTabs = await tabsOf(page);
ok(JSON.stringify(ownTabs) === JSON.stringify(["#/orders", "#/products", "#/stock", "#/settings"]), "owner menu: 4 tabs");
await page.waitForSelector("#chips");
await audit(page, "orders", "ar");

// settings: enable CCP (needed for an awaiting_payment order), edit a wilaya fee
await go(page, "#/settings"); await page.waitForSelector("#fWil .wil[data-code]");
ok((await page.locator("#fWil .wil[data-code]").count()) === 69, "settings: 69 wilaya rows");
await page.fill('#fDelivery [name=freeFrom]', "9500"); await page.click("#fDelivery button[type=submit]");
await page.waitForSelector(".toast:not(.err)");
await page.check("#fCcp [name=enabled]", { force: true }).catch(async () => { await page.click("#fCcp .switch"); });
await page.fill("#fCcp [name=holder]", "ABDELLIS TEST"); await page.fill("#fCcp [name=account]", "1234567890"); await page.fill("#fCcp [name=key]", "12"); await page.fill("#fCcp [name=rip]", "00799999123456789012");
await page.click("#fCcp button[type=submit]");
await page.waitForFunction(() => document.querySelector(".toast") && !document.querySelector(".toast").hidden && document.querySelector(".toast").textContent.length > 0);
const wil1 = page.locator('#fWil .wil[data-code="1"] [data-k=home]');
await wil1.fill("1000"); await page.click("#fWil button[type=submit]");
await page.waitForTimeout(500);
await page.reload(); await page.waitForSelector("#fWil .wil[data-code]");
ok((await page.locator('#fWil .wil[data-code="1"] [data-k=home]').inputValue()) === "1000", "settings: wilaya fee persisted after reload");
ok((await page.locator('#fDelivery [name=freeFrom]').inputValue()) === "9500", "settings: free-delivery threshold persisted");
await page.evaluate(() => window.scrollTo(0, 0));
await audit(page, "settings", "ar");
await go(page, "#/users"); await page.waitForSelector("#uForm");
await audit(page, "users", "ar");

// publish + stock
await go(page, "#/products"); await page.waitForSelector(".prod-card");
await audit(page, "products-owner", "ar");
await go(page, "#/products/" + productId); await page.waitForSelector("#pubBtn");
await page.click("#pubBtn");
await page.waitForSelector(".badge.ps-published");
ok(true, "owner publishes the product");
await page.waitForSelector("#stockGrid [data-sku]");
await page.fill('#stockGrid [data-sku$="-black-38"]', "2");
await page.click("#gSave");
await page.waitForSelector(".toast:not(.err)");
await page.reload(); await page.waitForSelector("#stockGrid [data-sku]");
ok((await page.inputValue('#stockGrid [data-sku$="-black-38"]')) === "2", "stock grid: size 38 = 2 persisted");
const skuShown = await page.$$eval("#stockGrid .cell", (cs) => cs.every((c) => c.querySelector(".sku")?.textContent === c.querySelector("input").dataset.sku));
ok(skuShown, "stock grid: every cell shows its SKU");
await audit(page, "product-owner-edit", "ar");

// stock grid must send only the cells the user changed (an untouched cell may have moved on the server meanwhile)
await page.fill('#stockGrid [data-sku$="-black-38"]', "2"); // keep as loaded
await page.evaluate(async (id) => fetch("/admin/api/stock", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ storeId: "mamlakat-asaka", rows: [{ sku: `${id}-black-38`, qty: 9 }] }) }), productId); // "an order" changes it behind the page's back
await page.fill('#stockGrid [data-sku$="-black-39"]', "3");
await page.click("#gSave"); await page.waitForSelector(".toast:not(.err)");
await page.waitForTimeout(500);
const q2 = await page.evaluate(async (id) => { const rows = (await (await fetch(`/admin/api/stock?store=mamlakat-asaka&product=${id}`)).json()).rows; const g = (s) => rows.find((r) => r.sku === `${id}-black-${s}`).qty; return [g(38), g(39)]; }, productId);
ok(q2[0] === 9 && q2[1] === 3, `stock grid: untouched cell keeps the server value (38 -> ${q2[0]}, expected 9; 39 -> ${q2[1]}, expected 3)`);
ok((await page.inputValue('#stockGrid [data-sku$="-black-38"]')) === "9", "stock grid reloads after save");

// import: CSV (with a bad line) and an Excel file with a NUMERIC sku cell
await go(page, "#/import"); await page.waitForSelector("#iFile", { state: "attached" });
const csv = join(tmp, "stock.csv");
writeFileSync(csv, `sku,qty\n${productId}-black-38,5\nNOPE-1,3\n${productId}-black-39,abc\n`);
await page.setInputFiles("#iFile", csv);
await page.waitForSelector("#iGo");
ok((await page.textContent("#iOut")).includes("NOPE-1"), "import: dry run lists skipped lines");
await audit(page, "import", "ar");
await page.click("#iGo"); await page.waitForSelector("#iOut .card:not(:has(#iGo))");
const qty38 = await page.evaluate(async (id) => (await (await fetch(`/admin/api/stock?store=mamlakat-asaka&product=${id}`)).json()).rows.find((r) => r.size === 38 && r.color === "black").qty, productId);
ok(qty38 === 5, "import: CSV applied (38 -> 5)");
const verb = await page.evaluate(async () => {
  const m = await import("/admin/import.js");
  const f = new File(["sku,qty\n00042,5\n0123456789012,3\n1/2,4\n"], "v.csv", { type: "text/csv" });
  const { aoa, firstRow } = await m.readFile(f);
  return m.extractRows(aoa, firstRow).rows.map((r) => r.sku);
});
ok(JSON.stringify(verb) === JSON.stringify(["00042", "0123456789012", "1/2"]), "import: CSV cell text kept verbatim " + JSON.stringify(verb));
const X = await import(new URL("../public/admin/vendor/xlsx.mjs", import.meta.url));
const ws = X.utils.aoa_to_sheet([["Référence", "Quantité"], [5901234123457, 4], [`${productId}-black-38`, 2]]);
const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, "S");
const xlsx = join(tmp, "stock.xlsx"); writeFileSync(xlsx, X.write(wb, { type: "buffer", bookType: "xlsx" }));
await page.reload(); await page.waitForSelector("#iFile", { state: "attached" });
await page.setInputFiles("#iFile", xlsx);
await page.waitForSelector("#iGo");
const outTxt = await page.textContent("#iOut");
ok(outTxt.includes("5901234123457") && !/خطأ/.test(outTxt), "import: numeric SKU cell in .xlsx is sent as a string (reported as unknown, not rejected)");
ok(await page.evaluate(async () => { const m = await import("/admin/import.js"); const r = m.extractRows([["x"], ["CODE", "الكمية"], [123, 5], ["", ""], [" a ", " 7 "]], 0); return r.rows.length === 2 && r.rows[0].sku === "123" && r.rows[0].qty === "5" && r.rows[0].line === 3 && r.rows[1].line === 5 && typeof r.rows[0].sku === "string"; }), "import: extractRows -> strings, header row found, line = spreadsheet row");

// public site shows the product with 38 available
const pub = await ctx.newPage();
await pub.goto(base + "/collection.html#all");
await pub.waitForSelector("#grid .card");
const seen = await pub.evaluate(([n]) => { const p = window.ABDELLIS.products.find((x) => JSON.stringify(x).includes(n)); return p ? { colors: p.colors, s38: (p.stock.black || {})[38] } : null; }, [NAME_FR]);
ok(seen && seen.s38 === 5, `public /collection.html lists the product with size 38 available (${JSON.stringify(seen)})`);
await pub.close();

// orders: a CCP order from the public API, then the owner's detail flow (a fresh phone each run: at most 3 open orders per phone)
const PH = "0559" + String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const ord = await page.evaluate(async ([id, PH]) => {
  const r = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
    items: [{ productId: id, color: "black", size: 38, qty: 1 }], name: "Karim Test", phone: PH, wilaya: 16, commune: "Alger", address: "Rue 1",
    delivery: "home", payment: "ccp", lang: "fr" }) });
  return { s: r.status, j: await r.json() };
}, [productId, PH]);
ok(ord.s === 201 && ord.j.status === "awaiting_payment", "public order (ccp) created -> awaiting_payment " + ord.s);

// shelf semantics: the grid shows shelf = online + reserved, with the hint, while the order is open
await go(page, "#/products/" + productId); await page.waitForSelector("#stockGrid [data-sku]");
ok((await page.inputValue('#stockGrid [data-sku$="-black-38"]')) === "5", "stock grid: shows the shelf count (5) while 1 pair is reserved");
const hint = await page.textContent('#stockGrid .cell:has([data-sku$="-black-38"]) .cell-hint');
ok(/4/.test(hint || "") && /1/.test(hint || ""), "stock grid: hint online 4 / reserved 1 -> " + hint);

// import template: download for the store, re-import unchanged -> nothing changes
const stockNow = () => page.evaluate(async () => (await (await fetch("/admin/api/stock?store=mamlakat-asaka")).json()).rows.map((r) => [r.sku, r.qty, r.reserved]));
const before = await stockNow();
await go(page, "#/import"); await page.waitForSelector("#iTpl");
const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#iTpl")]);
const tplPath = join(tmp, dl.suggestedFilename());
await dl.saveAs(tplPath);
const tpl = readFileSync(tplPath, "utf8");
ok(tpl.charCodeAt(0) === 0xfeff, "template: starts with a UTF-8 BOM");
ok(/^\uFEFFsku;المنتج;اللون;المقاس;الكمية\r\n/.test(tpl), "template: Arabic headers the importer accepts");
ok(tpl.includes(`${productId}-black-38;`) && new RegExp(`${productId}-black-38;[^\\r]*;38;5\\r`).test(tpl), "template: product row with the shelf count (5)");
ok(/^stock-mamlakat-asaka-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()), "template: file name " + dl.suggestedFilename());
await page.setInputFiles("#iFile", tplPath);
await page.waitForSelector("#iGo");
await page.click("#iGo"); await page.waitForSelector("#iOut .card:not(:has(#iGo))");
ok(JSON.stringify(await stockNow()) === JSON.stringify(before), "template re-imported unchanged: no stock value changed");
await go(page, "#/orders"); await page.waitForSelector(".row-card");
await page.fill("#q", "0559"); await page.waitForTimeout(700);
ok((await page.locator(".row-card").count()) >= 1, "orders: search by phone finds the order");
await page.fill("#q", ""); await page.waitForTimeout(600);
await page.click('#chips [data-s="awaiting_payment"]'); await page.waitForTimeout(500);
ok((await page.locator(".row-card").count()) >= 1, "orders: status chip filters");
await page.click(".row-card");
await page.waitForSelector("#actions");
const waHref = await page.getAttribute("a.btn-wa", "href");
ok(waHref.startsWith("https://wa.me/213" + PH.slice(1) + "?text=") && decodeURIComponent(waHref).includes("Bonjour Karim Test"), "order detail: WhatsApp link wa.me/<digits> with recap in the order's language (fr)");
ok((await page.getAttribute('a[href^="tel:"]', "href")) === "tel:+213" + PH.slice(1), "order detail: call button");
ok((await page.locator("[data-to]").allTextContents()).length === 1, "awaiting_payment: only 'cancel' + 'payment received' offered");
await audit(page, "order-detail", "ar");
await page.click("[data-paid]");
await page.waitForFunction(() => document.querySelector(".badge.st-confirmed"));
ok(true, "'payment received' -> confirmed");
ok((await page.locator("[data-to]").count()) === 2, "confirmed: ship + cancel offered");
await page.click('[data-to="cancelled"]');
await page.waitForSelector(".modal");
await page.click('.modal [data-x="no"]');
ok((await page.locator(".badge.st-confirmed").count()) >= 1, "cancel confirmation can be dismissed");
await page.click('[data-to="shipped"]');
await page.waitForFunction(() => document.querySelector(".badge.st-shipped"));
await page.click('[data-to="cancelled"]'); await page.waitForSelector(".modal"); await page.click('.modal [data-x="yes"]');
await page.waitForFunction(() => document.querySelector(".badge.st-cancelled"));
ok(true, "ship, then cancel (after confirmation) -> cancelled");
// a slow previous screen must not overwrite the current one
await page.route(`**/admin/api/products/${productId}`, async (route) => { await new Promise((r) => setTimeout(r, 1500)); route.continue(); });
await go(page, "#/products/" + productId);
await page.waitForTimeout(200);
await go(page, "#/orders");
await page.waitForSelector("#chips");
await page.waitForTimeout(2200);
ok((await page.locator("#pform").count()) === 0 && (await page.locator("#chips").count()) === 1 && page.url().endsWith("#/orders"), "slow product screen does not overwrite #/orders");
await page.unroute(`**/admin/api/products/${productId}`);
await logout(page);
await ctx.close();

// ======================================================================== French
const ctxFr = await newCtx("fr");
const fr = await ctxFr.newPage();
await fr.goto(base + "/admin/");
await fr.evaluate(() => localStorage.setItem("abdellis-admin-lang", "fr")); await fr.reload();
await fr.waitForSelector("#loginForm");
ok((await fr.getAttribute("html", "dir")) === "ltr" && (await fr.getAttribute("html", "lang")) === "fr", "fr: <html lang=fr dir=ltr>");
await audit(fr, "login", "fr");
await login(fr, OWNER_EMAIL, OWNER_PASS);
ok(JSON.stringify(await fr.$$eval(".tabs a span", (s) => s.map((x) => x.textContent))) === JSON.stringify(["Commandes", "Produits", "Stock", "Réglages"]), "fr: tab bar Commandes / Produits / Stock / Réglages");
await fr.waitForSelector("#chips"); await audit(fr, "orders", "fr");
await fr.click(".row-card"); await fr.waitForSelector("#actions"); await audit(fr, "order-detail", "fr");
await go(fr, "#/products"); await fr.waitForSelector(".prod-card"); await audit(fr, "products", "fr");
await go(fr, "#/products/" + productId); await fr.waitForSelector("#stockGrid [data-sku]"); await audit(fr, "product-edit", "fr");
await go(fr, "#/stock"); await fr.waitForSelector("#sGrid .cell"); await audit(fr, "stock", "fr");
await go(fr, "#/import"); await fr.waitForSelector("#iFile", { state: "attached" }); await audit(fr, "import", "fr");
await go(fr, "#/settings"); await fr.waitForSelector("#fWil .wil[data-code]"); await audit(fr, "settings", "fr");
await go(fr, "#/users"); await fr.waitForSelector("#uForm"); await audit(fr, "users", "fr");
// language switch is remembered
await fr.click("#langBtn"); await fr.waitForTimeout(300);
ok((await fr.getAttribute("html", "dir")) === "rtl" && (await fr.evaluate(() => localStorage.getItem("abdellis-admin-lang"))) === "ar", "language switch -> Arabic, stored in localStorage");
// leave no usable test account behind: deactivate the uploader this script created (re-runs reactivate it)
const off = await fr.evaluate(async (e) => {
  const u = (await (await fetch("/admin/api/users")).json()).find((x) => x.email === e.toLowerCase());
  return u ? (await fetch("/admin/api/users/" + u.id, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ active: false }) })).status : 0;
}, UP_EMAIL);
ok(off === 200, "test uploader deactivated at the end");
await ctxFr.close();

await browser.close();
ok(errors.length === 0, "no console errors / page errors" + (errors.length ? "\n  " + errors.slice(0, 8).join("\n  ") : ""));
console.log(failed ? `\n${failed} check(s) FAILED` : "\nall checks passed");
process.exit(failed ? 1 : 0);
