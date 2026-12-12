CREATE TABLE IF NOT EXISTS products (
  product_id VARCHAR(100) PRIMARY KEY,
  sku VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  active_ingredients JSON NULL,
  strength VARCHAR(100) NULL,
  dosage_form VARCHAR(100) NULL,
  pack_size VARCHAR(100) NOT NULL,
  category VARCHAR(80) NOT NULL,
  regulatory_class VARCHAR(40) NOT NULL,
  legacy_classification VARCHAR(40) NOT NULL,
  price_kes INT UNSIGNED NOT NULL,
  synthetic BOOLEAN NOT NULL DEFAULT TRUE,
  summary TEXT NOT NULL,
  details TEXT NOT NULL,
  handover_note TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory (
  product_id VARCHAR(100) PRIMARY KEY,
  available INT UNSIGNED NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT inventory_product_fk FOREIGN KEY (product_id) REFERENCES products(product_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_reservations (
  reservation_id VARCHAR(100) NOT NULL,
  product_id VARCHAR(100) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  status VARCHAR(20) NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (reservation_id, product_id),
  CONSTRAINT reservation_product_fk FOREIGN KEY (product_id) REFERENCES products(product_id)
) ENGINE=InnoDB;
