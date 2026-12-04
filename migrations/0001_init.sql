-- Abdellis shop schema. Money is integer DZD. Timestamps are ISO-8601 text (UTC).

CREATE TABLE stores (
  id TEXT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  wilaya INTEGER NOT NULL,
  address_ar TEXT NOT NULL DEFAULT '',
  address_fr TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  phones TEXT NOT NULL DEFAULT '[]',
  kind TEXT NOT NULL CHECK (kind IN ('retail','wholesale')),
  sells_online INTEGER NOT NULL DEFAULT 0,
  brand TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE brands (
  id TEXT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  instagram TEXT,
  logo_key TEXT
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  brand TEXT NOT NULL DEFAULT 'abdellis',
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  desc_ar TEXT NOT NULL DEFAULT '',
  desc_fr TEXT NOT NULL DEFAULT '',
  desc_en TEXT NOT NULL DEFAULT '',
  cat TEXT NOT NULL CHECK (cat IN ('men','women','kids')),
  type TEXT NOT NULL CHECK (type IN ('sneaker','boot','loafer','sandal','clog')),
  origin TEXT NOT NULL CHECK (origin IN ('local','import')),
  price INTEGER NOT NULL,
  was INTEGER NOT NULL DEFAULT 0,
  wholesale_price INTEGER,
  tag TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE photos (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  color TEXT,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE variants (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  color TEXT NOT NULL,
  size INTEGER NOT NULL,
  sku TEXT NOT NULL UNIQUE  -- `${product_id}-${color}-${size}`, editable to match POS later
);

CREATE TABLE stock (
  variant_id INTEGER NOT NULL REFERENCES variants(id) ON DELETE CASCADE,
  store_id TEXT NOT NULL REFERENCES stores(id),
  qty INTEGER NOT NULL CHECK (qty >= 0),
  PRIMARY KEY (variant_id, store_id)
);

CREATE TABLE wilayas (
  code INTEGER PRIMARY KEY,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  courier_code INTEGER,
  fee_home INTEGER NOT NULL DEFAULT 0,
  fee_desk INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,  -- AB-YYMMDD-NNNN
  store_id TEXT NOT NULL REFERENCES stores(id),
  status TEXT NOT NULL DEFAULT 'new',
  source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web','whatsapp')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  wilaya INTEGER NOT NULL,
  commune TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  delivery TEXT NOT NULL CHECK (delivery IN ('home','desk','pickup')),
  pickup_store TEXT,
  payment TEXT NOT NULL CHECK (payment IN ('cod','ccp','baridimob','whatsapp')),
  subtotal INTEGER NOT NULL,
  fee INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  receipt_key TEXT,
  paid INTEGER NOT NULL DEFAULT 0,
  lang TEXT NOT NULL DEFAULT 'ar',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE order_items (
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id INTEGER NOT NULL REFERENCES variants(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  size INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price INTEGER NOT NULL
);

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','manager','uploader')),
  store_id TEXT REFERENCES stores(id),
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE order_events (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  user_id INTEGER REFERENCES users(id),
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL  -- JSON
);

CREATE INDEX idx_orders_status_created ON orders(status, created_at);
CREATE INDEX idx_orders_phone ON orders(phone);
CREATE INDEX idx_variants_product ON variants(product_id);
CREATE INDEX idx_stock_store ON stock(store_id);
