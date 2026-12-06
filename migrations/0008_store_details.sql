-- Store details edited from the admin "Stores" screen (src/routes/admin/stores.ts).
-- instagram / facebook: '' or a full https URL on instagram.com / facebook.com / fb.com (validated by the API).
-- hours_fr / hours_ar: opening hours as free text; '' means the storefront shows its default hours.
ALTER TABLE stores ADD COLUMN instagram TEXT NOT NULL DEFAULT '';
ALTER TABLE stores ADD COLUMN facebook TEXT NOT NULL DEFAULT '';
ALTER TABLE stores ADD COLUMN hours_fr TEXT NOT NULL DEFAULT '';
ALTER TABLE stores ADD COLUMN hours_ar TEXT NOT NULL DEFAULT '';

UPDATE stores SET instagram = 'https://www.instagram.com/mamelakate_asaka_16/' WHERE id = 'mamlakat-asaka';

-- The Bordj Bou Arréridj wholesale store is switched on so its manager can be attached to it and its stock kept.
-- sells_online stays 0: checkout only routes orders to stores with active = 1 AND sells_online = 1.
UPDATE stores SET active = 1 WHERE id = 'bba-wholesale';
