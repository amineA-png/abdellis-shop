# Abdellis Shop — Pilot (retail) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the existing static abdellis.com site into a real shop on Cloudflare: products, stock per store and orders in a database, with a phone-friendly admin page for staff in Algeria.

**Architecture:** One Cloudflare Worker serves the existing site's static files (kept almost as-is) plus a JSON API (Hono) backed by D1 (SQLite) and R2 (photos). The current front end reads `window.ABDELLIS` from `data.js`; the Worker now *generates* `data.js` from the database in the same shape, so `app.js` needs only small changes (stock per size, posting orders to the API, new payment options). The admin page at `/admin/` is plain JS modules with no build step, like the current site.

**Tech Stack:** Cloudflare Workers + Static Assets, Hono 4, D1, R2, TypeScript, Zod, Vitest with `@cloudflare/vitest-pool-workers`, Wrangler 4. Front end: existing vanilla JS; SheetJS (`xlsx`) loaded in the admin page for Excel import.

**Spec:** `docs/superpowers/specs/2026-12-03-abdellis-shop-design.md`

**Scope of this plan:** the retail pilot. A second plan follows for **wholesale (séries)**, **Chargily Edahabia/CIB live payments**, and **AI product descriptions**. This plan leaves hooks for them (payment method `edahabia` exists but is shown as "coming soon" until Plan 2; products have a `wholesale_price` column, unused here).

## Global Constraints

- Currency DZD, integers only (no decimals). Prices shown with the site's existing `money()`.
- Phone numbers: accepted as Algerian mobiles matching `^0[567]\d{8}$` after removing spaces/dashes/`+213`→`0`; stored as `+213XXXXXXXXX`.
- WhatsApp orders and all enquiries: `213772997527`; phones shown: `0772 99 75 27` and `0559 86 07 05`. Replace every use of `213560462615` / `+213 560 46 26 15`.
- 69 wilayas, codes 1–69. Codes 59–69 come from the official decree (see Task 2); keep a `courier_code` column per wilaya.
- Languages AR (default, RTL), FR, EN — every new customer-facing or admin string exists in all three (admin: AR and FR required, EN optional).
- Payment methods: `cod`, `ccp`, `baridimob`, `whatsapp` work in this plan; `edahabia` (Edahabia/CIB) and `card` (international) are visible but disabled, labelled "coming soon" / « bientôt » / «قريبًا».
- Delivery methods: `home`, `desk` (stop-desk), `pickup` (free, in a pilot store).
- Never sell stock that is not recorded: order creation fails if any line exceeds available stock in the chosen store.
- Hosting must stay on Cloudflare's free tier: no paid products (no Queues, no Durable Objects).
- Mamlakat Asaka is a sub-brand of Abdellis; its page is `/mamlakat-asaka`. Map pin 36.66955, 3.09508 (inside Bazar Boukhari mall, Algiers, wilaya 16). Instagram: `https://www.instagram.com/mamelakate_asaka_16/`.
- Remove the Netlify HUD script (`/.netlify/scripts/hud`) from every page.

## Review Focus

1. **Two customers buy the last pair at the same moment** → exactly one order succeeds; the other gets "this size just sold out" and stock never goes negative. Test in Task 5.
2. **Customer edits the cart in the browser (price or quantity)** → the server ignores client prices and totals and recomputes from the database. Test in Task 5.
3. **An order is cancelled or returned after stock was reserved** → stock comes back exactly once, even if staff press the button twice. Test in Task 7.
4. **Store manager opens another store's order or stock by changing the URL** → 403. Test in Task 6.
5. **Excel import with a code that doesn't exist, a blank row or a negative number** → the row is reported as skipped with its line number, other rows still import, nothing is half-written. Test in Task 9.

---

## File Structure

```
abdellis-shop/
  wrangler.jsonc               Worker config: assets dir, D1 + R2 bindings, vars
  package.json, tsconfig.json, vitest.config.ts
  migrations/0001_init.sql     schema
  migrations/0002_seed.sql     stores, wilayas, settings, current products
  public/                      the current site (mirrored from Netlify), edited
    index.html collection.html checkout.html stores.html ... app.js styles.css logo/ img/
    order.html                 NEW: order status + receipt upload
    mamlakat-asaka.html        NEW: sub-brand page
    admin/index.html           NEW: admin shell
    admin/*.js                 NEW: admin modules (api, login, products, stock, orders, settings, import)
  src/
    index.ts                   Hono app: mounts routes, falls through to assets
    env.ts                     Env type (DB, PHOTOS, vars)
    lib/phone.ts               normPhone / isMobile
    lib/money.ts               fee calculation
    lib/auth.ts                password hashing, sessions, role guard
    lib/telegram.ts            new-order alert
    routes/catalog.ts          GET /data.js, GET /api/products
    routes/orders.ts           POST /api/orders, GET /api/orders/:no, POST /api/orders/:no/receipt
    routes/admin/*.ts          admin API (auth, products, stock, orders, settings, import, users)
    routes/photos.ts           GET /photos/:key  (R2)
  test/                        Vitest, one file per route/lib
```

## Data model (Task 1 creates it; every task uses these names)

```
stores(id TEXT PK, name_ar, name_fr, name_en, wilaya INT, address_ar, address_fr, lat REAL, lng REAL,
       phones TEXT /*JSON array*/, kind TEXT CHECK(kind IN ('retail','wholesale')), sells_online INT, brand TEXT, active INT)
brands(id TEXT PK, name_ar, name_fr, name_en, instagram, logo_key)          -- 'abdellis', 'mamlakat-asaka'
products(id INTEGER PK, slug UNIQUE, brand TEXT, name_ar, name_fr, name_en, desc_ar, desc_fr, desc_en,
         cat TEXT /*men|women|kids*/, type TEXT /*sneaker|boot|loafer|sandal|clog*/, origin TEXT /*local|import*/,
         price INT, was INT DEFAULT 0, wholesale_price INT, tag TEXT DEFAULT '', status TEXT /*draft|published|archived*/,
         created_at, updated_at)
photos(id INTEGER PK, product_id, r2_key, color TEXT NULL, sort INT)
variants(id INTEGER PK, product_id, color TEXT, size INT, sku TEXT UNIQUE)   -- sku = `${product_id}-${color}-${size}`, editable to match POS later
stock(variant_id, store_id, qty INT NOT NULL CHECK(qty >= 0), PRIMARY KEY(variant_id, store_id))
wilayas(code INT PK, name_fr, name_ar, courier_code INT, fee_home INT, fee_desk INT)
orders(id INTEGER PK, number TEXT UNIQUE /*AB-YYMMDD-NNNN*/, store_id, status TEXT, source TEXT /*web|whatsapp*/,
       name, phone, wilaya INT, commune, address, delivery TEXT /*home|desk|pickup*/, pickup_store TEXT NULL,
       payment TEXT /*cod|ccp|baridimob|whatsapp*/, subtotal INT, fee INT, total INT, receipt_key TEXT NULL,
       paid INT DEFAULT 0, lang TEXT, note TEXT, created_at, updated_at)
order_items(order_id, variant_id, product_id, name TEXT, color, size, qty INT, unit_price INT)
order_events(id INTEGER PK, order_id, at, user_id NULL, from_status, to_status, note)
users(id INTEGER PK, email UNIQUE, name, pass_hash, role TEXT /*owner|manager|uploader*/, store_id NULL, active INT)
sessions(token TEXT PK, user_id, expires_at)
settings(key TEXT PK, value TEXT /*JSON*/)   -- 'delivery' {freeFrom, exchangeDays}, 'ccp' {holder,account,key,rip},
                                             -- 'baridimob' {rip}, 'whatsapp', 'phones', 'telegram' {chatId}
```

Order statuses: `new → awaiting_payment (ccp/baridimob only) → confirmed → shipped → delivered`, and `cancelled` / `returned` from any state before `delivered` (returned also from `delivered`). Stock is decremented at creation; `cancelled` and `returned` put it back.

---

### Task 1: Project skeleton, current site mirrored, schema

**Files:**
- Create: `package.json`, `tsconfig.json`, `wrangler.jsonc`, `vitest.config.ts`, `src/index.ts`, `src/env.ts`, `migrations/0001_init.sql`, `test/smoke.test.ts`
- Create: `public/**` (mirror of the live site)

**Interfaces:**
- Produces: `type Env = { DB: D1Database; PHOTOS: R2Bucket; ASSETS: Fetcher; TELEGRAM_TOKEN?: string; SESSION_SECRET: string }`; `app: Hono<{ Bindings: Env }>` exported default from `src/index.ts`; unknown routes fall through to `c.env.ASSETS.fetch(c.req.raw)`.

- [ ] **Step 1:** Mirror the live site into `public/`: `wget --mirror --no-host-directories --page-requisites --adjust-extension -P public https://abdellis.com/` then also fetch any file referenced by `app.js`/HTML that wget missed (check `grep -oE '"(img|logo)/[^"]+"' public/*.js public/*.html`). Commit as-is first (`chore: import current site`), so later diffs show only our edits.
- [ ] **Step 2:** Remove the Netlify HUD `<script>` from every HTML file; in `public/data.js` replace the WhatsApp number and phones with the Global Constraints values. Commit.
- [ ] **Step 3:** `npm init`, install `hono zod` and dev `wrangler typescript vitest @cloudflare/vitest-pool-workers @cloudflare/workers-types`. `wrangler.jsonc`: `main: src/index.ts`, `assets: { directory: "public", binding: "ASSETS", run_worker_first: ["/api/*", "/data.js", "/photos/*", "/admin/api/*"] }`, D1 binding `DB` (database `abdellis`), R2 binding `PHOTOS` (bucket `abdellis-photos`), `compatibility_date` today.
- [ ] **Step 4:** Write `migrations/0001_init.sql` exactly from the Data model above, plus indexes on `orders(status, created_at)`, `orders(phone)`, `variants(product_id)`, `stock(store_id)`.
- [ ] **Step 5: Write the failing test** `test/smoke.test.ts`: `GET /` returns 200 and body contains `Abdellis`; `GET /api/health` returns `{ ok: true, db: true }` (runs `SELECT 1`).
- [ ] **Step 6:** Run `npx vitest run` → FAIL (no health route). Implement `GET /api/health` in `src/index.ts`. Run → PASS. Configure vitest pool to apply migrations (`readD1Migrations` + `applyD1Migrations` in a setup file).
- [ ] **Step 7:** Commit `feat: worker skeleton serving current site with D1 schema`.

### Task 2: Seed data — 69 wilayas, stores, brands, settings, current products

**Files:**
- Create: `migrations/0002_seed.sql`, `scripts/build-seed.mjs`, `data/wilayas-69.json`, `test/seed.test.ts`

**Interfaces:**
- Consumes: schema from Task 1.
- Produces: rows the rest of the plan relies on: store `mamlakat-asaka` (retail, sells_online=1, brand `mamlakat-asaka`, wilaya 16, lat 36.66955, lng 3.09508, phones `["+213772997527","+213559860705"]`, address « Bazar Boukhari, Alger »); store `bba-wholesale` (wholesale, wilaya 34, sells_online=0, active=0 until details arrive); brands `abdellis`, `mamlakat-asaka`; settings `delivery` = `{ "freeFrom": 9000, "exchangeDays": 7 }`, `whatsapp` = `"213772997527"`, `phones` = `["0772 99 75 27","0559 86 07 05"]`, `ccp` with the current placeholder values and `"enabled": false`.

- [ ] **Step 1:** Build `data/wilayas-69.json` (`[{code, fr, ar}]`): codes 1–58 from the current `public/data.js`; codes 59–69 from the `islam-re/Algeria-wilayas` dataset (cites Journal officiel N°25, Law 26-06), cross-checked against the Journal officiel text of presidential decree 26-206 (number assignment). Sources disagree on which name has which code from 60–68: if the gazette can't be read, use the dataset, and add `"verified": false` to 59–69 and list them in the final report for the owner to check. `courier_code` = code for 1–58, and the parent wilaya's code for 59–69 (courier systems still use 58).
- [ ] **Step 2:** Fees: `fee_home`/`fee_desk` = 600/400, except the current `far` list `[1,11,33,37,49,50,52,53,54,56,58]` plus any of 59–69 whose parent is in that list, which take the current `far` values from `public/data.js`.
- [ ] **Step 3:** `scripts/build-seed.mjs` reads `data/wilayas-69.json` and the **real** products in `public/data.js` (the 5 with `img`; skip the drawn samples) and writes `migrations/0002_seed.sql`. Each real product gets variants for every colour × size in its range, stock 0 in `mamlakat-asaka`, status `published`, brand `abdellis`; photo files are uploaded to R2 in Task 10 and referenced by key `seed/<filename>`.
- [ ] **Step 4: Write the failing test** `test/seed.test.ts`: `SELECT COUNT(*) FROM wilayas` = 69; wilaya 34 is « Bordj Bou Arréridj »; store `mamlakat-asaka` exists with `sells_online = 1`; 5 published products; product « Nuage » has 3 colours × 6 sizes = 18 variants.
- [ ] **Step 5:** Run the seed test → FAIL, generate the seed, run → PASS. Commit `feat: seed 69 wilayas, pilot stores and current products`.

### Task 3: Catalogue — `/data.js` generated from the database

**Files:**
- Create: `src/routes/catalog.ts`, `test/catalog.test.ts`
- Modify: `src/index.ts` (mount), `public/data.js` → delete it (now generated); keep the static file's `config` keys as the generated object's shape.

**Interfaces:**
- Produces: `GET /data.js` → `text/javascript`, body `window.ABDELLIS = {...};` with **the same shape the current app.js reads**: `config` (all current keys, values from `settings`), `products[]` (`id, name{en,ar,fr}, cat, type, origin, colors[], price, was, size[min,max], tag, img, sample:false, brand, photos[], stock: { [color]: { [size]: qty } }`), `stores[]` (current shape, from active stores), `wilayas[]` (`[code, fr, ar]`, 69 rows). `stock` sums `qty` over stores with `sells_online = 1`. `img` = first photo URL `/photos/<key>`. Cache-Control `public, max-age=60`.
- Produces: `GET /api/products?cat=&brand=` → JSON array of the same product objects.

- [ ] **Step 1: Write the failing tests:** `/data.js` evaluates (`new Function` with a fake `window`) to an object whose `wilayas.length === 69`, `config.whatsapp === "213772997527"`, product « Nuage » has `stock.white["38"] === 0`, draft products are absent; after `UPDATE stock SET qty=3` for one variant, `stock` shows 3; a store with `sells_online = 0` does not count.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Load the site in a browser (`npx wrangler dev`, Playwright screenshot of `/` and `/collection.html` in `ar` and `fr`) and confirm the 5 real products render with their photos. Commit `feat: generate data.js from database`.

### Task 4: Front end — stock per size, new contact details, sub-brand page

**Files:**
- Modify: `public/app.js` (quick-view size picker, `canBuy`, product cards), `public/stores.html` content via data, `public/*.html` JSON-LD telephone
- Create: `public/mamlakat-asaka.html`

**Interfaces:**
- Consumes: `product.stock`, `product.brand`, `config.phones`, `config.whatsapp` from Task 3.

- [ ] **Step 1:** In the quick view (`qvRender`/`qvSize`), a size with `stock[color][size] === 0` is shown struck through and disabled, with the label "Épuisé / نفدت / Sold out"; a product with zero stock in every size shows "Order on WhatsApp to ask" instead of "Add to bag". `bagAdd` refuses a quantity above stock.
- [ ] **Step 2:** JSON-LD `telephone` → `+213772997527` on every page; `paymentAccepted` → `"Cash, CCP, BaridiMob"`; meta descriptions and `site.webmanifest`: « 58 wilayas » → « 69 wilayas ».
- [ ] **Step 3:** `mamlakat-asaka.html`: same header/footer (app.js `chrome()`), hero with brand name in AR/FR/EN, address « Bazar Boukhari, Alger », buttons: WhatsApp (`wa.me/213772997527`), call 0772 99 75 27, call 0559 86 07 05, Instagram, Google Maps (`https://www.google.com/maps/search/?api=1&query=36.66955,3.09508`); below, the product grid filtered to `brand === "mamlakat-asaka"` plus a "See all Abdellis shoes" link. Add `/mamlakat-asaka` → `mamlakat-asaka.html` (assets `html_handling: "auto-trailing-slash"` handles it; verify).
- [ ] **Step 4:** Playwright check at 390×844 in AR: sold-out size disabled, sub-brand page renders, no console errors. Commit `feat: stock-aware sizes, real contacts, Mamlakat Asaka page`.

### Task 5: Orders API — create order with stock reservation

**Files:**
- Create: `src/lib/phone.ts`, `src/lib/money.ts`, `src/routes/orders.ts`, `test/orders.test.ts`, `test/phone.test.ts`

**Interfaces:**
- Produces: `normPhone(s: string): string` (digits, `+213`/`00213`/`213` → leading `0`); `isMobile(s: string): boolean`; `toE164(s: string): string`.
- Produces: `deliveryFee(db: D1Database, wilaya: number, delivery: 'home'|'desk'|'pickup', subtotal: number): Promise<number>` — 0 for pickup or `subtotal >= freeFrom`.
- Produces: `POST /api/orders` body `{ items: [{ productId: number, color: string, size: number, qty: number }], name, phone, wilaya, commune, address?, delivery, pickupStore?, payment, lang, source?: 'web'|'whatsapp', note? }` → `201 { number, total, status, payment }` or `409 { error: 'out_of_stock', items: [{productId,color,size,available}] }` or `400 { error: 'invalid', fields: string[] }`.
- Store assignment: `pickupStore` if delivery is pickup; otherwise the first active `sells_online` store that has every line in stock; if none has all lines → 409.

- [ ] **Step 1: Write failing tests** (`phone.test.ts`): `normPhone("+213 772 99 75 27") === "0772997527"`; `isMobile("0559860705")`; `!isMobile("021123456")`.
- [ ] **Step 2: Write failing tests** (`orders.test.ts`):
  - valid COD order of 1 × Nuage white 38 (stock 3), wilaya 16, home → 201, stock now 2, `orders.status = 'new'`, `fee = 600`, `total = 6500`.
  - 2 × Nuage (subtotal 11800 ≥ freeFrom 9000) → `fee = 0`, `total = 11800`.
  - client sends `unit_price: 1` / `total: 1` → ignored; total still 6500.
  - qty 4 with stock 3 → 409 with `available: 3`, stock unchanged, no order row.
  - **concurrency:** stock 1, two orders sent with `Promise.all` → exactly one 201 and one 409; final qty 0.
  - payment `ccp` → status `awaiting_payment`; payment `edahabia` or `card` → 400 (`payment` in fields).
  - delivery `pickup` with `pickupStore: 'mamlakat-asaka'` → fee 0; with an inactive store → 400.
  - invalid phone `"12345"` → 400 with `fields` containing `phone`; wilaya 70 → 400.
- [ ] **Step 3:** Run → FAIL. Implement. Reservation must be atomic: one `db.batch()` containing, per line, `UPDATE stock SET qty = qty - ? WHERE variant_id = ? AND store_id = ? AND qty >= ?`, then check every result's `meta.changes === 1`; if any is 0, run a compensating batch that adds back the lines that did succeed and return 409. Order number `AB-YYMMDD-NNNN` (random 4 digits, retry on UNIQUE conflict). Insert `order_events` row `null → new`.
- [ ] **Step 4:** Run → PASS. Commit `feat: order creation with atomic stock reservation`.

### Task 6: Staff login, roles and store scoping

**Files:**
- Create: `src/lib/auth.ts`, `src/routes/admin/auth.ts`, `src/routes/admin/users.ts`, `scripts/create-owner.mjs`, `test/auth.test.ts`

**Interfaces:**
- Produces: `hashPassword(pw: string): Promise<string>` (PBKDF2-SHA256 via WebCrypto, 100 000 iterations, random 16-byte salt, stored `pbkdf2$100000$<salt b64>$<hash b64>`); `verifyPassword(pw, stored): Promise<boolean>`.
- Produces: middleware `requireUser(...roles: Role[])` setting `c.var.user: { id, role, storeId: string|null }`; helper `canSeeStore(user, storeId): boolean` (owner: all; manager: own store; uploader: all, read-only for orders = no access).
- Produces: `POST /admin/api/login {email, password}` → sets cookie `ab_session` (HttpOnly, Secure, SameSite=Strict, 30 days) ; `POST /admin/api/logout`; `GET /admin/api/me`. Owner-only `GET/POST/PATCH /admin/api/users`.
- Permissions table:

| | owner | manager | uploader |
|---|---|---|---|
| products (create/edit/photos) | ✔ | ✔ | ✔ (new products saved as `draft`; can't change price of a `published` product) |
| publish product | ✔ | ✔ | ✗ |
| stock | all stores | own store | all stores |
| orders | all | own store | ✗ |
| settings, users | ✔ | ✗ | ✗ |

- [ ] **Step 1: Write failing tests:** wrong password → 401 and no cookie; 5 failed logins for one email within 15 minutes → 429; manager of store A `GET /admin/api/orders/<order of store B>` → 403; uploader `GET /admin/api/orders` → 403; uploader `PATCH` price of a published product → 403; expired session → 401.
- [ ] **Step 2:** Run → FAIL. Implement (failed-login counter in a `login_attempts` table; add it to a new migration `0003_auth.sql`). `scripts/create-owner.mjs` prints the SQL to insert the first owner from `--email --name --password`. Run → PASS. Commit `feat: staff login with roles and store scoping`.

### Task 7: Admin API — orders and status changes

**Files:**
- Create: `src/routes/admin/orders.ts`, `test/admin-orders.test.ts`

**Interfaces:**
- Produces: `GET /admin/api/orders?status=&store=&q=` (q matches number or phone; newest first, 50 per page, `?cursor=`); `GET /admin/api/orders/:number` (with items, events, receipt URL); `POST /admin/api/orders/:number/status { to, note? }`; `POST /admin/api/orders/:number/store { storeId }` (reassign: moves reservation from old store to new in one batch, 409 if new store lacks stock); `POST /admin/api/orders/:number/paid` (marks CCP/BaridiMob receipt checked → status `confirmed`).
- Allowed transitions exactly as in "Order statuses" above; any other → 400.

- [ ] **Step 1: Write failing tests:** `new → confirmed → shipped → delivered` succeeds and writes 3 events; `delivered → new` → 400; `confirmed → cancelled` puts stock back; **sending `cancelled` twice** → second is 400 and stock is added back only once; `returned` after `delivered` restores stock; reassign to a store without stock → 409, nothing changed.
- [ ] **Step 2:** Run → FAIL. Implement: status change and stock restore in one `db.batch()` guarded by `UPDATE orders SET status=? WHERE number=? AND status=?` (`changes === 1` else 400 before restoring — run the guard first, then the restore only if it changed). Run → PASS. Commit `feat: admin order management`.

### Task 8: Admin API — products, photos, stock, settings

**Files:**
- Create: `src/routes/admin/products.ts`, `src/routes/admin/stock.ts`, `src/routes/admin/settings.ts`, `src/routes/photos.ts`, `test/admin-products.test.ts`

**Interfaces:**
- Produces: `GET/POST /admin/api/products`, `GET/PATCH /admin/api/products/:id` (body: names, descs, cat, type, origin, price, was, tag, status, brand, `colors: string[]`, `sizes: [min,max]` — PATCH creates missing variants; never deletes a variant that has stock or order lines, it is hidden instead); `POST /admin/api/products/:id/photos` (multipart `file`, optional `color`; accepts jpeg/png/webp ≤ 5 MB, stored as `products/<id>/<uuid>.<ext>`); `DELETE /admin/api/photos/:id`; `PATCH /admin/api/photos/order`.
- Produces: `GET /admin/api/stock?store=&product=` → rows `{ sku, productId, name, color, size, qty }`; `PUT /admin/api/stock { storeId, rows: [{ sku, qty }] }` (sets absolute qty).
- Produces: `GET/PUT /admin/api/settings/:key` for keys `delivery`, `ccp`, `baridimob`, `whatsapp`, `phones`, `telegram`; `GET/PUT /admin/api/wilayas` (fees).
- Produces: `GET /photos/:key+` streams from R2 with `Cache-Control: public, max-age=31536000, immutable`.

- [ ] **Step 1: Write failing tests:** uploader creates a product → status `draft`, not in `/data.js`; owner publishes → appears; PATCH sizes 36–41 → 40–43 keeps variants with stock and adds 42–43; photo upload of a 6 MB file → 413, of `text/html` → 415; `PUT stock` with qty −1 → 400; `PUT /settings/ccp` by manager → 403.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat: admin products, photos, stock and settings API`.

### Task 9: Stock import from Excel/CSV

**Files:**
- Create: `src/routes/admin/import.ts`, `test/import.test.ts`

**Interfaces:**
- Produces: `POST /admin/api/import/stock { storeId, rows: [{ line: number, sku: string, qty: number|string }], dryRun: boolean }` → `{ updated: number, skipped: [{ line, sku, reason: 'unknown_sku'|'bad_qty'|'blank' }] }`. The browser parses the file (SheetJS) and sends rows; the server never parses Excel. Absolute quantities (a stock count, per spec §12). Applied in one `db.batch()` only when `dryRun` is false.

- [ ] **Step 1: Write failing tests:** 3 good rows + 1 unknown SKU + 1 blank + 1 qty `-2` + 1 qty `"abc"` → `updated: 3`, 4 skipped with the right line numbers and reasons; `dryRun: true` changes nothing; manager importing into another store → 403.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat: stock import`.

### Task 10: Admin web page (phone-first)

**Files:**
- Create: `public/admin/index.html`, `public/admin/admin.css`, `public/admin/api.js`, `public/admin/i18n.js`, `public/admin/login.js`, `public/admin/orders.js`, `public/admin/products.js`, `public/admin/stock.js`, `public/admin/import.js`, `public/admin/settings.js`, `scripts/upload-seed-photos.mjs`

**Interfaces:**
- Consumes: every `/admin/api/*` endpoint from Tasks 6–9.
- Produces: hash routes `#/orders`, `#/orders/<number>`, `#/products`, `#/products/new`, `#/products/<id>`, `#/stock`, `#/import`, `#/settings`, `#/users`; menu items hidden by role (table in Task 6). Uses the site's `styles.css` tokens (colours, fonts Archivo/Cairo) and AR (RTL) by default with an FR switch.

- [ ] **Step 1:** Login screen and shell with bottom tab bar (Commandes / Produits / Stock / Réglages), large touch targets (≥ 44 px).
- [ ] **Step 2:** Orders: list with status filter chips and search; detail with items, customer, one-tap buttons "Appeler", "WhatsApp" (`wa.me/<phone>?text=` order recap in the order's language), receipt photo for CCP/BaridiMob with "Paiement reçu", and next-status buttons only for allowed transitions; cancel asks for confirmation.
- [ ] **Step 3:** Products: list with photo, status, total stock; editor with camera/gallery upload (`<input type=file accept="image/*" capture="environment" multiple>`), images resized in the browser to max 1600 px JPEG q=0.82 before upload; colour chips; size range; price; descriptions in 3 tabs AR/FR/EN; stock grid per store (colour × size) saved with `PUT /admin/api/stock`.
- [ ] **Step 4:** Import: pick file (.xlsx/.csv), choose store, preview the first 20 rows, dry run result (skipped lines listed), then "Importer". Column names accepted: `sku|code|référence|barcode` and `qty|quantité|stock|الكمية` (case-insensitive).
- [ ] **Step 5:** Settings (owner): delivery fees per wilaya table (69 rows, editable), free-delivery threshold, CCP and BaridiMob account details with "enabled" switches, WhatsApp number, Telegram chat id; Users: add staff with role and store.
- [ ] **Step 6:** `scripts/upload-seed-photos.mjs` uploads `public/img/*.jpg` of the 5 seed products to R2 as `seed/<file>` via `wrangler r2 object put`.
- [ ] **Step 7:** Playwright walkthrough at 390×844 (AR then FR) against `wrangler dev`: log in as uploader → create product with photo → saved as draft; log in as owner → publish, set stock 2 in size 38; the product shows on `/collection.html` with 38 available; screenshot each screen; no console errors. Commit `feat: phone-first admin page`.

### Task 11: Checkout changes and order page

**Files:**
- Modify: `public/app.js` (`checkout`, `placeOrder`, payment `radioCard`s, delivery options, i18n strings), `public/checkout.html` if needed
- Create: `public/order.html`, `src/routes/orders.ts` (add receipt + lookup), `test/order-lookup.test.ts`

**Interfaces:**
- Consumes: `POST /api/orders` (Task 5).
- Produces: `GET /api/orders/:number?phone=` → `{ number, status, items, total, payment, delivery, ccp?: {...}, createdAt }` only when `phone` matches (else 404, same response as unknown number); `POST /api/orders/:number/receipt?phone=` multipart `file` (image ≤ 5 MB) → stores `receipts/<number>/<uuid>`, sets `receipt_key`, returns 204; only while status is `awaiting_payment`.

- [ ] **Step 1: Write failing tests:** lookup with wrong phone → 404; right phone → 200 without other customers' data; receipt upload when status `confirmed` → 409; receipt upload twice → second replaces first.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Checkout UI: delivery cards Home / Stop-desk / **Retrait en magasin** (pickup lists active `sells_online` stores; hides address); payment cards in this order: Paiement à la livraison · CCP · BaridiMob · Edahabia / CIB (*bientôt*, disabled) · Carte bancaire internationale (*bientôt*, disabled) · plus a secondary button "Commander via WhatsApp". CCP/BaridiMob cards are shown only when their setting is `enabled`.
- [ ] **Step 4:** `placeOrder()`: keep the existing validation, then `POST /api/orders`. On 201: clear bag, go to `order.html?n=<number>&p=<phone>`; for WhatsApp source, also open `wa.me/213772997527` with the existing message text plus the order number. On 409: show which items sold out (name, colour, size, "il en reste N") and update the bag. Remove the Google Sheets `orderEndpoint` call.
- [ ] **Step 5:** `order.html`: status timeline, items, total; for `awaiting_payment` shows the CCP (holder, account, key) or BaridiMob RIP with copy buttons, the amount, and a receipt photo upload. Lookup form (number + phone) when opened without params.
- [ ] **Step 6:** Playwright: full checkout in FR for COD (lands on order page, status "Nouvelle"), CCP (receipt upload works), WhatsApp (order created and wa.me link opened with number), sold-out race shown nicely. Commit `feat: checkout with database orders, pickup, CCP/BaridiMob receipts`.

### Task 12: New-order alerts on Telegram

**Files:**
- Create: `src/lib/telegram.ts`, `test/telegram.test.ts`
- Modify: `src/routes/orders.ts`

**Interfaces:**
- Produces: `notifyNewOrder(env: Env, order: { number, total, name, phone, wilaya, payment, delivery, storeId, items }): Promise<void>` — sends one message to `settings.telegram.chatId` via `https://api.telegram.org/bot<TELEGRAM_TOKEN>/sendMessage`; does nothing if token or chat id is missing; never throws (logs). Called with `c.executionCtx.waitUntil(...)` so it never delays or fails the order.

- [ ] **Step 1: Write failing tests** (mock `fetch`): message contains number, total in DA, wilaya name, payment label in French and a link `https://abdellis.com/admin/#/orders/<number>`; missing token → no fetch; fetch rejecting → order still 201.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat: telegram new-order alert`.

### Task 13: Deploy to Cloudflare

**Files:**
- Create: `docs/DEPLOY.md` (owner-facing, in French and English), `docs/STAFF-GUIDE.md` (Arabic + French, with screenshots from Task 10)

- [ ] **Step 1:** Needs the owner: a Cloudflare account and an API token (Workers, D1, R2 edit). Request the token with the session's credential tool for host `api.cloudflare.com`; never ask for it in chat.
- [ ] **Step 2:** `wrangler d1 create abdellis`, `wrangler r2 bucket create abdellis-photos`, put the ids in `wrangler.jsonc`, `wrangler d1 migrations apply abdellis --remote`, run `scripts/upload-seed-photos.mjs`, `wrangler secret put SESSION_SECRET` (random 32 bytes), `wrangler deploy`.
- [ ] **Step 3:** Smoke test on the `*.workers.dev` URL: `/`, `/collection.html`, `/mamlakat-asaka`, `/api/health`, admin login, a COD test order (then cancel it, stock restored).
- [ ] **Step 4:** `docs/DEPLOY.md` explains how the owner points abdellis.com at the Worker (add the domain to Cloudflare, change nameservers at the registrar, add a Custom Domain on the Worker) and how to later add abdellis.com.dz the same way. Netlify site is left running until the domain has moved, then can be deleted.
- [ ] **Step 5:** Commit `docs: deploy and staff guides`. Report: live URL, owner login creation command, list of `verified: false` wilayas, and what's still needed from the owner (spec §11).
