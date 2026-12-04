# Abdellis online shop — design

Date: 2026-12-03 · Status: draft for owner approval

## 1. Intent and the why

Abdellis (أحذية عبدليس) is a three-generation Algerian family shoe business with
5 stores and wholesale partners. Today **abdellis.com** is a brochure site on
Netlify (home, /collection, /stores, WhatsApp button that links nowhere, no cart,
no prices). Netlify now wants a paid plan to remove its badge.

The owner lives abroad and wants:

- a real online shop customers in Algeria can buy from, with the payment methods
  Algerians actually use;
- staff in Algeria to add new merchandise and photos from a phone, without
  touching the website code and without the owner being involved;
- stock to be connected to the stores' POS so everything runs automatically,
  with AI doing the repetitive work;
- free (or near-free) hosting with no third-party badge.

It starts as a **pilot in 2 stores**, then rolls out to the whole company once
it runs smoothly.

## 2. Goals

1. Shop on abdellis.com: browse by Men / Women / Kids, product page with photos,
   sizes, colours, price in DZD, stock per size.
2. Checkout with:
   - **Cash on delivery** (paiement à la livraison) — the default.
   - **CCP** and **BaridiMob** transfer: customer sees the Abdellis CCP / RIP
     account, pays, uploads a photo of the receipt; staff confirm.
   - **Edahabia / CIB** online card payment through a licensed Algerian gateway
     (Chargily Pay). Built and tested in test mode; goes live when the company's
     merchant account is approved.
   - **International credit cards** — visible section marked "coming soon".
   - **Order on WhatsApp** — on every product and in the cart; opens WhatsApp
     with the product, size and colour already written.
3. Delivery to all **69 wilayas**: home delivery or courier stop-desk, with a fee
   per wilaya, plus free **pickup in store**.
4. **Admin page** (works on a phone) where staff log in to: add/edit products and
   photos, set stock per store and size, see and confirm orders, confirm CCP /
   BaridiMob receipts, mark orders shipped / delivered / cancelled.
5. **Stock per store**, so each store's stock is tracked separately and an order
   is assigned to the store that ships it.
6. **Wholesale** (tested by the Bordj Bou Arréridj store): wholesale customers
   apply for an account, the owner approves, then they see wholesale prices and
   order by size run (série).
7. **AI help**: from a product photo, generate the product name suggestion and
   description in Arabic, French and English for staff to review.
8. **POS ready**: a stock import from an Excel/CSV file now (almost every POS can
   export one), and a documented connection point for a live POS link later.
9. Hosted free on Cloudflare, no badge.

## 3. Non-goals (for the pilot)

- Live link to the stores' POS software — unknown for now; added later.
- International shipping.
- Customer accounts for retail buyers (they check out as guests with name +
  phone; Algerian shoppers expect this).
- Automatic courier booking via courier API (fees table only in the pilot).
- Mobile app.

## 4. Anti-goals (would make this a failure even if it "works")

- Staff in Algeria needing technical skills, a computer, or the owner's help to
  add a product.
- Checkout that asks for more than an Algerian shopper expects (no forced
  account, no email required — phone number is the key).
- Selling shoes that are not in stock.
- Any monthly platform bill or badge for the hosting itself.
- The site looking like a generic template instead of the current Abdellis look.

## 5. Constraints and facts

- Currency DZD. Phone numbers in Algerian format (05/06/07…), stored as +213.
- **69 wilayas** (owner's correction: not 58). The builder must use the current
  official list with codes. Couriers may still use the old 58 codes; keep a
  mapping column.
- Edahabia/CIB online payment requires a licensed gateway and the company's
  commercial register (RC) and tax number (NIF). The owner sets up the merchant
  account; the site ships with the gateway in test mode.
- Owner is abroad; contact with Algeria is intermittent. Everything staff do must
  be self-explanatory, in Arabic and French.
- Hosting: Cloudflare (free tier) — Pages for the site, Workers for the server
  logic, D1 database, R2 for photos. The owner must create a Cloudflare account
  and point abdellis.com at it.
- Contact for WhatsApp orders and all enquiries: **0772 99 75 27** and
  **0559 86 07 05**. WhatsApp links use 213772997527.

## 6. Pilot stores

| Store | Wilaya | Type | Details |
|---|---|---|---|
| Mamlakat Asaka (Instagram mamelakate_asaka_16) | 16 Algiers | Retail | Inside Bazar Boukhari mall, Algiers. Map pin 36.66955, 3.09508. Tel 0772 99 75 27 / 0559 86 07 05 |
| To be named | 34 Bordj Bou Arréridj (probably) | Wholesale (+ retail?) | Details to come |

The other 3 stores stay listed on /stores as they are now, without online stock.

## 7. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Custom shop on Cloudflare** | Free hosting, no badge, keeps current design, built around Algerian payments. We build and maintain it. | **Chosen by the owner** |
| B. WooCommerce / WordPress | Ready plugins for Chargily and Yalidine, but paid hosting (€5–10/mo), updates and security upkeep, harder to keep the current look. | Rejected |
| C. Shopify | Easiest to run but paid, and no native Edahabia / CCP / Algerian cash-on-delivery couriers — workarounds everywhere. | Rejected |

## 8. How it works

### Public site (abdellis.com)
- Keeps the current look and sections; the existing English text becomes
  **Arabic (right-to-left), French and English** with a language switch.
  Arabic/French first for Algerian visitors (builder's call on default language;
  proposal: French, switch remembered).
- Pages: Home, Collection (filters: category, size, price, colour), Product,
  Cart, Checkout, Order confirmation / tracking (by order number + phone),
  Stores (with map links and WhatsApp/phone buttons), Wholesale (apply / log in),
  Contact.
- Fix the dead WhatsApp and wholesale links.

### Checkout
1. Cart → name, phone, wilaya, commune, address (or choose pickup store).
2. Delivery fee is calculated from the wilaya and delivery type.
3. Choose payment: Cash on delivery · CCP · BaridiMob · Edahabia/CIB ·
   Credit card (greyed out, "coming soon") · or "Send this order on WhatsApp".
4. Order is saved with status *new*; stock is reserved.
5. CCP/BaridiMob: confirmation page shows the account details and an upload for
   the receipt photo; order waits as *awaiting payment check*.
6. Edahabia/CIB: redirect to Chargily; the payment result updates the order
   automatically.

### Order statuses
new → confirmed (staff called the customer) → shipped → delivered, or cancelled /
returned. Cancelled or returned orders put stock back.

### Admin page (/admin)
- Roles:
  - **Owner** — everything, all stores, prices, users, settings.
  - **Store manager** — orders and stock for their store.
  - **Content uploader** (the person in Algeria) — add/edit products and photos,
    stock entry; cannot change settings or prices once published *(proposal; the
    owner may want them to set prices too)*.
- Add product from a phone: take photos → AI suggests name and AR/FR/EN
  description → staff fill price, sizes, colours, stock per store → publish.
- Stock import: upload an Excel/CSV (product code, size, store, quantity).
- New-order alert to staff: **Telegram bot** message (free) and email.
  *(WhatsApp Business API costs money per conversation, so not used for alerts;
  staff reply to customers with a one-tap WhatsApp button from the order.)*
- Settings: delivery fees per wilaya, CCP/RIP account details, WhatsApp numbers,
  store list.

### Wholesale
- A wholesale customer applies (business name, RC number, wilaya, phone);
  the owner approves in /admin.
- Once logged in they see wholesale prices and order by **série** (a size run,
  e.g. a pack of 12 pairs in sizes 40–45), with a minimum order.
- Payment: transfer (CCP/BaridiMob/bank) or cash; orders go to the wholesale
  store.
- *(Série contents, minimum order and price tiers are set per product in /admin
  — see open questions.)*

### AI
- Claude API, called only from the admin page when staff press "Generate".
  Costs a few cents per product. Needs an Anthropic API key from the owner.
  Staff always review before publishing.

### POS later
- Phase 1: Excel/CSV stock import (manual, but works with almost any POS).
- Later: depending on the POS — its export on a schedule, its API, or a small
  sync program on the store PC that sends stock changes to the shop.

## 9. Decisions made by the owner
- Approach A (custom on Cloudflare).
- Payments: COD, CCP, BaridiMob, Edahabia/CIB, credit card "coming soon", WhatsApp.
- POS link postponed; system must be ready for it.
- Pilot: Mamlakat Asaka (Algiers) + a second store, probably wholesale, in
  Bordj Bou Arréridj.
- Contact numbers above for WhatsApp and all enquiries.

## 10. Left to the builder
- Tech stack within Cloudflare (framework, ORM, image resizing).
- Database schema, URL structure, design details that stay true to the
  current site.
- Default language and translation wording (to be reviewed by the owner).
- Getting the current site's files from the Netlify deploy.
- Courier fee table defaults (owner edits real values later).

## 11. Needs from the owner before going live
- Cloudflare account; access to abdellis.com's domain settings.
- CCP number / RIP for transfers.
- Chargily merchant account (needs RC + NIF) for Edahabia/CIB.
- Anthropic API key (for AI descriptions).
- Real products, prices and photos (or staff add them in /admin).
- Second store details.

## 12. Calls made after the builder check (owner can correct)

- **Stock before the POS link:** an Excel/CSV import *replaces* the online count
  for that store (it is a stock count, not a list of changes). Store managers can
  also change stock directly in /admin. Because counter sales happen between
  imports, **every order goes through the "confirmed" step**: staff check the
  shelf and call the customer before shipping (this call is already normal for
  cash on delivery in Algeria). Each size/colour gets its own product code; we
  match it to POS codes once the POS is known.
- **Which store ships:** the system suggests the pilot store that has every item
  in stock; staff can reassign. No splitting one cart across stores in the pilot.
- **Bordj Bou Arréridj stock:** wholesale only during the pilot, unless the owner
  says it also sells retail.
- **"Send on WhatsApp"** creates a real order (source: WhatsApp), reserves stock,
  and alerts staff, then opens WhatsApp with the order number.
- **Courier:** start with one editable fee table (home delivery and stop-desk per
  wilaya), Yalidine-style fees as placeholders. Stop-desk asks for the commune;
  staff pick the courier office. Courier API later.

## 12b. Domains and sub-brands (owner decision, 2026-12-04)

- Mamlakat Asaka is a **sub-brand of Abdellis** (same company and RC).
- Everything runs on **abdellis.com**. No separate mamelakateasaka.com for now.
- Each sub-brand/store gets its own branded page, e.g. **/mamlakat-asaka**:
  its logo and colours, photos, Instagram link, map, phones and WhatsApp
  numbers, and its products (products carry a sub-brand tag and can be filtered
  by it).
- **abdellis.com.dz** to be registered later with the company RC (legal Algerian
  address), pointing to the same shop.

## 13. Open questions for the owner

1. **Série (wholesale size run):** which sizes and how many pairs per pack,
   minimum order (in packs or in DZD), and are wholesale prices the same for all
   approved buyers or tiered by quantity? Proposal until answered: série defined
   per product (e.g. 40–45, 2 pairs each = 12), taken out of the same per-size
   stock, minimum 1 série, one wholesale price per product.
2. **Algerian e-commerce law (18-05):** it asks for the e-commerce activity on
   the commercial register and, as written, a website ending in **.com.dz**
   hosted in Algeria. Chargily's approval also depends on the RC. The owner should
   check with the company's accountant. The pilot can be built on Cloudflare
   either way; a .com.dz domain can point to the same shop.
