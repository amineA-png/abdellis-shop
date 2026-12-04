-- Failed-login counter for rate limiting (per normalised email).
CREATE TABLE login_attempts (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL,
  at INTEGER NOT NULL  -- epoch milliseconds
);
CREATE INDEX idx_login_attempts_email_at ON login_attempts(email, at);
