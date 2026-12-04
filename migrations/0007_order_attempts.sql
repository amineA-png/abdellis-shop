-- One row per order successfully placed, inserted inside the order's own batch (src/routes/orders.ts reserve()).
-- The two named CHECKs make the batch fail, and roll back the stock reservation with it, when the IP bucket
-- (IPv4 address, or IPv6 /64) already placed 20 orders in the past hour, or the phone already has 3 open orders.
-- ip_n / phone_n are the counts seen at insert time (computed by subqueries in the same INSERT).
CREATE TABLE order_attempts (
  id INTEGER PRIMARY KEY,
  ip TEXT NOT NULL,
  at INTEGER NOT NULL,  -- epoch milliseconds
  ip_n INTEGER NOT NULL CONSTRAINT ip_limit CHECK (ip_n < 20),
  phone_n INTEGER NOT NULL CONSTRAINT phone_limit CHECK (phone_n < 3)
);
CREATE INDEX idx_order_attempts_ip_at ON order_attempts(ip, at);
