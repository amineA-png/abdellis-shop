# QR codes / رموز QR

abdellis.com points to the new shop since 2026-12-05, so all four codes are ready to print.
The Mamlakat Asaka page shows "new models coming soon" until products are assigned to the brand in the admin
(open a product, set Brand to "Mamlakat Asaka" and publish it).

abdellis.com يعمل على المتجر الجديد منذ 2026-12-05: الرموز الأربعة جاهزة للطباعة.

| File | What it opens |
|---|---|
| `raw/abdellis-shop.*` | https://abdellis.com/ (main shop) |
| `raw/mamlakat-asaka.*` | https://abdellis.com/mamlakat-asaka (Bazar Boukhari store page) |
| `raw/whatsapp.*` | https://wa.me/213772997527 (chat on WhatsApp, 0772 99 75 27) |
| `raw/track-order.*` | https://abdellis.com/order (track an order, upload a CCP/BaridiMob receipt) |

- `posters-A4.pdf`: one A4 poster per code, for the counter or the window. Print in colour at 100% ("actual size").
- `cards-A4.pdf`: one page per code, 10 cards of 85 × 55 mm (business-card size) with cut lines. Print on
  thick paper or sticker paper at 100%, then cut along the dashed lines.
- `raw/*.png` (2048 px) and `raw/*.svg`: plain black-on-white codes for a printer or a designer. Keep the white border
  around the code, and print it at least 2 cm wide.

All codes use error correction level Q (they still scan with a small scratch or stain). Scan each one with a phone
before printing many copies.

## Regenerate

Edit the texts or links in `CODES` at the top of `make.mjs`, then, from any empty folder:

```bash
npm i qrcode@1 @fontsource/cairo@5 @fontsource/archivo@5 playwright
```

```bash
npx playwright install chromium
```

```bash
node /path/to/abdellis-shop/marketing/qr/make.mjs /path/to/abdellis-shop/marketing/qr
```
