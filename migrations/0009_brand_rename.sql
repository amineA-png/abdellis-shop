-- The brand is now written Abdelli’s / عبدلي’ز (ي in its final form, set apart by the apostrophe).
-- Renames the Bordj Bou Arréridj wholesale store only where it still has the seeded name, so a name the owner
-- already changed in the admin "Stores" screen is kept.
UPDATE stores SET name_fr = 'Abdelli’s Gros - Bordj Bou Arréridj' WHERE id = 'bba-wholesale' AND name_fr = 'Abdellis Gros - Bordj Bou Arréridj';
UPDATE stores SET name_en = 'Abdelli’s Wholesale - Bordj Bou Arréridj' WHERE id = 'bba-wholesale' AND name_en = 'Abdellis Wholesale - Bordj Bou Arréridj';
UPDATE stores SET name_ar = 'عبدلي’ز للجملة - برج بوعريريج' WHERE id = 'bba-wholesale' AND name_ar = 'عبدليس للجملة - برج بوعريريج';
