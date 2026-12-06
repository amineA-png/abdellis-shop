# Abdelli’s shop

Online shop and phone-first admin for Abdelli’s, an Algerian family shoe business (sub-brand Mamlakat Asaka, store in Bazar Boukhari mall, Algiers). The storefront is Arabic / French / English; the admin (`/admin/`) is Arabic / French.

## Stack

- Cloudflare Worker written in TypeScript with [Hono](https://hono.dev) and zod
- D1 (SQLite) database `abdellis`, migrations in `migrations/`
- R2 bucket `abdellis-photos` for product photos
- Static storefront and admin served from `public/`
- Tests: Vitest with `@cloudflare/vitest-pool-workers`

## Local development

```
npm ci
npx wrangler d1 migrations apply abdellis --local
node scripts/upload-seed-photos.mjs --local
npx wrangler dev
```

Create a local owner login:

```
node scripts/create-owner.mjs --email you@example.com --name "You" --password "at-least-10-chars" > owner.sql
npx wrangler d1 execute abdellis --local --file owner.sql
rm owner.sql
```

Use `--file`, never `--command` (the hash contains `$`). Tests: `npm test` (or `npx vitest run`); types: `npm run typecheck`.

## Check scripts

Playwright walkthroughs against a running server (see the header of each script for prerequisites):

- `node scripts/check-storefront.mjs <baseUrl> [shotsDir]`
- `node scripts/check-admin.mjs <baseUrl> <ownerEmail> <ownerPass> <uploaderEmail> <uploaderPass> [shotsDir]`
- `node scripts/check-checkout.mjs <baseUrl> [shotsDir]` (local dev server only)

## Logos

`public/brand.js` draws the millipede mark and the ladybug; the site and the build share it. `node scripts/build-logos.mjs` regenerates every file in `public/logo/`: SVG lockups, header art with an empty ladybug slot, `header-slots.json`, PNG icons and the OG image. It needs:

- the Archivo and Cairo TTFs in `FONT_DIR` (default `.fonts/`);
- `harfbuzzjs` (`HB_MODULE`);
- Playwright (`PW_MODULE`), or `--no-png` to skip the PNGs.

If the lockup changes, copy the new slot numbers from `header-slots.json` into `LB_SLOT` in `public/app.js`.



## Docs

- [docs/DEPLOY.md](docs/DEPLOY.md): deploying to Cloudflare, Telegram alerts, domain, go-live checklist (French and English)
- [docs/STAFF-GUIDE.md](docs/STAFF-GUIDE.md): guide for store staff (Arabic and French)
- `docs/superpowers/`: design spec and implementation plans
