// Checkout + order page check (Playwright, 390x844, French) against a running `npx wrangler dev --local`.
// Usage: node scripts/check-checkout.mjs http://localhost:8799 [shotsDir]
// Needs: product 26 published, ccp + baridimob enabled in settings, mamlakat-asaka selling online. It resets stock of 26/white/38,39 itself,
// clears the local order_attempts and lookup_attempts tables (the 20-orders-per-IP-per-hour and 30-lookups-per-10-minutes
// limits would otherwise trip on repeated runs from localhost)
// and uses a fresh random phone number per run (at most 3 open orders per phone).
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = (process.argv[2] || "http://localhost:8787").replace(/\/$/, "");
const shots = process.argv[3] || "";
let failed = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const shot = async (page, n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png`, fullPage: true }); };
const setStock = (white38) => execSync(
  `npx wrangler d1 execute abdellis --local --command "UPDATE stock SET qty=${white38} WHERE store_id='mamlakat-asaka' AND variant_id IN (SELECT id FROM variants WHERE product_id=26 AND color='white' AND size=38)"`, { stdio: "ignore" });
const d1 = (sql) => execSync(`npx wrangler d1 execute abdellis --local --command "${sql}"`, { stdio: "ignore" });
const rnd6 = () => String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const P0 = "0559" + rnd6(); // this run's main phone; each other order gets its own
const fmt = (p) => p.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4");
const intl = (p) => "+213 " + p.slice(1, 4) + " " + p.slice(4, 6) + " " + p.slice(6, 8) + " " + p.slice(8);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-DZ" });
await ctx.addInitScript(() => { try { if (!localStorage.getItem("abdellis-lang")) localStorage.setItem("abdellis-lang", "fr"); } catch (e) {} });
const opened = [];
await ctx.route("https://wa.me/**", (r) => { opened.push(r.request().url()); r.fulfill({ status: 200, contentType: "text/html", body: "wa" }); });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/fonts\.|google\.com\/maps|status of (4(00|09|04|29)|500)/.test(m.text() + (m.location().url || ""))) errors.push("console: " + m.text()); });

const fillBag = (q) => page.evaluate((q) => localStorage.setItem("abdellis-bag", JSON.stringify([{ id: 26, c: "white", s: 38, q }])), q);
async function fillForm({ method = "home", pay = "cod", name = "Amine Test", phone = fmt("0661" + rnd6()) } = {}) {
  await page.waitForSelector("#coForm");
  await page.fill("#name", name); await page.fill("#phone", phone);
  await page.fill("#wil", "Alger"); await page.click('#wlist [data-w="16"]');
  await page.fill("#commune", "Bab Ezzouar");
  await page.check(`input[name=method][value=${method}]`, { force: true });
  if (method === "home") await page.fill("#addr", "12 rue des Oliviers");
  await page.check(`input[name=pay][value=${pay}]`, { force: true });
  await page.check("#terms");
}
const phoneInUrl = () => page.url().includes(P0.slice(4)) || /phone|[?&]p=/.test(page.url());

d1("DELETE FROM order_attempts; DELETE FROM lookup_attempts");
// ---- layout of the cards
setStock(6);
await page.goto(base + "/checkout.html");
await fillBag(1); await page.reload();
await page.waitForSelector("#coForm");
const payTitles = await page.locator('input[name=pay]').evaluateAll((a) => a.map((i) => i.value + (i.disabled ? ":off" : "")));
ok(JSON.stringify(payTitles) === JSON.stringify(["cod", "ccp", "baridimob", "edahabia:off", "card:off"]), "payment cards in order COD, CCP, BaridiMob, Edahabia (off), Carte (off): " + payTitles);
ok((await page.locator(".rc.off .pill").allTextContents()).every((x) => /Bientôt/.test(x)), "disabled cards say Bientôt");
ok((await page.locator("#coWa").textContent()).includes("Commander via WhatsApp"), "secondary WhatsApp button");
ok((await page.locator('input[name=method]').count()) === 3, "three delivery cards (home, desk, pickup)");
await page.check('input[name=method][value=pickup]', { force: true });
ok(await page.locator("#f_addr").isHidden(), "pickup hides the address");
ok((await page.locator('input[name=store]').count()) >= 1, "pickup lists a store");
ok(/Gratuit|Offerte/.test(await page.textContent("#feePick")) , "pickup is free");
await page.fill("#wil", "Adrar"); await page.click('#wlist [data-w="1"]');
await page.check('input[name=method][value=home]', { force: true });
ok(/1\s?000/.test(await page.textContent("#feeHome")), "per-wilaya fee: Adrar home 1 000 (" + (await page.textContent("#feeHome")) + ")");
await shot(page, "t11-checkout-fr");

// ---- COD
await page.evaluate(() => localStorage.removeItem("abdellis-co"));
await page.reload(); await fillForm({ phone: fmt(P0) });
await page.click("#coPlace");
await page.waitForURL(/order\.html\?n=AB-/);
await page.waitForSelector(".or h1");
ok((await page.textContent(".or h1")).trim() === "Nouvelle", "COD: order page status Nouvelle");
ok(!phoneInUrl() && /order\.html\?n=AB-\d{6}-\d{4}$/.test(page.url()), "COD: URL has only the number: " + page.url());
ok(await page.evaluate(() => JSON.parse(localStorage.getItem("abdellis-bag") || "[]").length === 0), "COD: bag cleared");
ok((await page.locator(".tl li").count()) === 4 && (await page.locator(".tl li").first().textContent()).includes("Nouvelle"), "COD: timeline starts with Nouvelle");
ok(/6\s?500/.test(await page.textContent(".or .sumrow.total")), "COD: server total shown 6 500");
await shot(page, "t11-order-cod-fr");
const codUrl = page.url();
await page.reload();
await page.waitForSelector(".or h1");
ok((await page.textContent(".or h1")).trim() === "Nouvelle", "COD: order page survives reload (phone kept in sessionStorage)");

// ---- lookup form, wrong then right phone
await page.goto(base + "/order.html");
await page.waitForSelector("#orForm");
ok(true, "lookup form shown without params");
const no = codUrl.split("n=")[1];
await page.fill("#orn", no); await page.fill("#orp", "0661 00 00 00"); await page.click("#orForm button");
await page.waitForSelector("#orForm .co-err");
ok(/introuvable/.test(await page.textContent("#orForm .co-err")), "lookup: wrong phone gives 'introuvable'");
await page.fill("#orn", no); await page.fill("#orp", intl(P0)); await page.click("#orForm button");
await page.waitForSelector(".or h1:not(:has(form))");
ok((await page.textContent(".or h1")).trim() === "Nouvelle" && !phoneInUrl(), "lookup: right phone shows the order, URL without phone");

// ---- CCP + receipt
await page.goto(base + "/checkout.html"); await fillBag(1); await page.reload();
await fillForm({ pay: "ccp" });
await page.click("#coPlace");
await page.waitForURL(/order\.html\?n=AB-/);
await page.waitForSelector(".or-pay");
ok((await page.textContent(".or h1")).includes("attente de paiement"), "CCP: status En attente de paiement");
ok((await page.locator(".tl li").first().textContent()).includes("attente"), "CCP: awaiting_payment is the first timeline step");
const txt = await page.textContent(".or-pay");
ok(txt.includes("1234567890") && txt.includes("ABDELLIS"), "CCP: holder and account shown");
ok((await page.locator(".or-pay [data-copy]").count()) >= 4, "CCP: copy buttons");
await shot(page, "t11-order-ccp-fr");
await page.setInputFiles("#orFile", { name: "recu.png", mimeType: "image/png", buffer: PNG });
await page.waitForSelector(".or-sent");
ok(/Reçu envoyé/.test(await page.textContent(".or-up")), "CCP: 'Reçu envoyé' after upload");
const ccpNo = page.url().split("n=")[1];
const rec = await page.evaluate(async (n) => { const j = { p: sessionStorage.getItem("abdellis-op-" + n) }; const r = await fetch(`/api/orders/${n}?phone=${j.p}`); return r.status; }, ccpNo);
ok(rec === 200, "CCP: order still readable");
await shot(page, "t11-order-ccp-sent-fr");
// wrong type
await page.setInputFiles("#orFile", { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 hi") });
await page.waitForSelector("#orUpErr:not(:empty)");
ok(/non accepté/.test(await page.textContent("#orUpErr")), "CCP: pdf refused with a message");

// ---- BaridiMob
await page.goto(base + "/checkout.html"); await fillBag(1); await page.reload();
await fillForm({ pay: "baridimob" });
await page.click("#coPlace");
await page.waitForURL(/order\.html\?n=AB-/);
await page.waitForSelector(".or-pay");
ok((await page.textContent(".or-pay")).includes("00799999000111222333"), "BaridiMob: RIP shown");

// ---- WhatsApp
await page.goto(base + "/checkout.html"); await fillBag(1); await page.reload();
await fillForm({ method: "pickup" });
const popup = ctx.waitForEvent("page", { timeout: 8000 }).catch(() => null);
await page.click("#coWa");
await page.waitForURL(/order\.html\?n=AB-/);
const waNo = page.url().split("n=")[1];
await popup;
await page.waitForTimeout(500);
ok(opened.some((u) => u.startsWith("https://wa.me/213772997527?text=") && decodeURIComponent(u).includes(waNo)), "WhatsApp: wa.me/213772997527 opened with the order number " + waNo);
const waText = decodeURIComponent((opened.find((u) => decodeURIComponent(u).includes(waNo)) || "").split("?text=")[1] || "");
const trackLine = waText.split("\n").filter((l) => l.includes("order.html"));
ok(trackLine.length === 1 && trackLine[0].endsWith("https://abdellis.com/order.html?n=" + waNo), "WhatsApp message ends with the order page link (number only): " + trackLine.join(" | "));
await page.waitForSelector(".or h1");
ok(await page.locator("#orWa").count() === 1, "WhatsApp: order page offers the WhatsApp button (popup-blocker fallback)");
ok(/Retrait/.test(await page.textContent(".or-meta")), "WhatsApp/pickup: delivery shows Retrait");
await shot(page, "t11-order-wa-fr");

// ---- WhatsApp failure does not open WhatsApp
opened.length = 0;
await page.goto(base + "/checkout.html"); await fillBag(1); await page.reload();
await fillForm();
await page.route("**/api/orders", (r) => r.request().method() === "POST" ? r.fulfill({ status: 500, contentType: "application/json", body: '{"error":"server_error"}' }) : r.continue());
await page.click("#coWa");
await page.waitForSelector("#coErr:not(:empty)");
ok(/Impossible/.test(await page.textContent("#coErr")) && opened.length === 0, "failed order: error shown, WhatsApp not opened");
await page.unroute("**/api/orders");

// ---- at most 3 open orders per phone: the 4th is refused, with the shop's phones and WhatsApp
setStock(6);
const P1 = "0770" + rnd6();
const placed = await page.evaluate(async (ph) => {
  const out = [];
  for (let i = 0; i < 3; i++) {
    const r = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      items: [{ productId: 26, color: "white", size: 38, qty: 1 }], name: "Limite Test", phone: ph, wilaya: 16, commune: "Bab Ezzouar",
      address: "12 rue des Oliviers", delivery: "home", payment: "cod", lang: "fr" }) });
    out.push(r.status);
  }
  return out;
}, P1);
ok(placed.join() === "201,201,201", "three open orders for one phone are accepted (" + placed + ")");
await page.goto(base + "/checkout.html"); await fillBag(1); await page.reload();
await fillForm({ phone: fmt(P1) });
await page.click("#coPlace");
await page.waitForSelector("#coErr:not(:empty)");
const many = await page.textContent("#coErr");
ok(/trop de commandes récentes/.test(many) && /Appelez-nous/.test(many), "4th open order: too-many message: " + many.replace(/\s+/g, " ").slice(0, 140));
ok((await page.locator('#coErr a[href="tel:0772997527"]').count()) === 1 && (await page.locator('#coErr a[href^="https://wa.me/213772997527"]').count()) === 1, "too-many message links the shop phone and WhatsApp");
ok(/\/checkout/.test(page.url()) && (await page.evaluate(() => JSON.parse(localStorage.getItem("abdellis-bag") || "[]").length)) === 1, "too-many: stays on checkout, bag kept");
await shot(page, "fix-too-many-fr");

// ---- a payment method switched off after the page loaded: refused, card removed, back to COD
await page.goto(base + "/checkout.html"); await fillBag(1); await page.reload();
await fillForm({ pay: "ccp" });
d1("UPDATE settings SET value = json_set(value, '$.enabled', json('false')) WHERE key = 'ccp'");
try {
  await page.click("#coPlace");
  await page.waitForSelector("#coErr:not(:empty)");
  ok(/plus disponible/.test(await page.textContent("#coErr")), "disabled CCP: 'plus disponible' message");
  ok((await page.locator("input[name=pay][value=ccp]").count()) === 0 && (await page.isChecked("input[name=pay][value=cod]")), "disabled CCP: card removed, COD selected");
  ok(await page.isChecked("#terms"), "disabled CCP: terms box stays ticked");
  await shot(page, "fix-pay-off-fr");
} finally {
  d1("UPDATE settings SET value = json_set(value, '$.enabled', json('true')) WHERE key = 'ccp'");
}

// ---- sold-out race: bag has 2, someone else takes all but one
setStock(2);
await page.goto(base + "/checkout.html"); await fillBag(2); await page.reload();
await fillForm();
setStock(1);
await page.click("#coPlace");
await page.waitForSelector("#coErr:not(:empty)");
const err = await page.textContent("#coErr");
ok(/il en reste 1/.test(err), "sold-out: shows 'il en reste 1': " + err.replace(/\s+/g, " ").slice(0, 120));
ok(await page.evaluate(() => JSON.parse(localStorage.getItem("abdellis-bag"))[0].q === 1), "sold-out: bag quantity reduced to 1");
await shot(page, "t11-soldout-fr");
setStock(0);
await page.click("#coPlace");
await page.waitForSelector("#coErr:not(:empty)");
ok(await page.evaluate(() => JSON.parse(localStorage.getItem("abdellis-bag")).length === 0), "sold-out: line removed at 0");
ok(/épuisé/.test(await page.textContent("#coErr")), "sold-out: shows épuisé");

// ---- Arabic order page renders RTL
setStock(6);
await page.evaluate(() => localStorage.setItem("abdellis-lang", "ar"));
await page.goto(base + codUrl.replace(base, ""));
await page.waitForSelector(".or h1");
ok((await page.textContent(".or h1")).trim() === "جديد" && (await page.evaluate(() => document.documentElement.dir)) === "rtl", "AR: order page in Arabic RTL");
await shot(page, "t11-order-ar");
ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, "no horizontal scroll on the order page");

ok(errors.length === 0, "no console errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
