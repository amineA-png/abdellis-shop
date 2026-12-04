-- Hot-path indexes. Without them the admin order list read every order_items row once per listed order
-- (13M rows for one unfiltered page at 3,600 orders) and D1's free daily read budget would run out.
-- Each index is checked with EXPLAIN QUERY PLAN and rows_read in test/indexes.test.ts.

-- Order lines and history by order: admin list item count, order detail, public lookup, cancel/return restores.
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_events_order ON order_events(order_id);
-- Order lines by variant: open-order reservations on stock writes, variant clean-up (NOT EXISTS) on product edits.
CREATE INDEX idx_order_items_variant ON order_items(variant_id);

-- Photos of a product in display order: admin product list, product detail, /data.js.
CREATE INDEX idx_photos_product_sort ON photos(product_id, sort);

-- Admin order list, newest first: unfiltered, by store (managers always), by store + status chip.
-- (Status alone already has idx_orders_status_created; the rowid tie-break comes with every index.)
CREATE INDEX idx_orders_created ON orders(created_at, id);
CREATE INDEX idx_orders_store_created ON orders(store_id, created_at);
CREATE INDEX idx_orders_store_status_created ON orders(store_id, status, created_at);

-- Case-insensitive SKU match used by the stock import (lower(sku) = lower(?)).
CREATE INDEX idx_variants_sku_lower ON variants(lower(sku));
