-- Per-IP counter for public order lookup / receipt upload (brute-force guard on number + phone).
CREATE TABLE lookup_attempts (
  id INTEGER PRIMARY KEY,
  ip TEXT NOT NULL,
  at INTEGER NOT NULL  -- epoch milliseconds
);
CREATE INDEX idx_lookup_attempts_ip_at ON lookup_attempts(ip, at);
