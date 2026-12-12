CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(40) PRIMARY KEY,
  owner CHAR(64) NOT NULL,
  attempt CHAR(36) NOT NULL,
  fingerprint CHAR(64) NOT NULL,
  data JSON NOT NULL,
  review_status VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  review_expires_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY order_attempt (owner, attempt),
  KEY order_owner (owner, created_at),
  KEY review_queue (status, review_expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS review_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(40) NOT NULL,
  reviewer VARCHAR(80) NOT NULL,
  decision VARCHAR(32) NOT NULL,
  note VARCHAR(500) NOT NULL,
  recorded_at DATETIME(3) NOT NULL,
  CONSTRAINT review_order_fk FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
