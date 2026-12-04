-- Variants dropped from a product's colours/sizes but still holding stock or order history are hidden, not deleted.
ALTER TABLE variants ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
