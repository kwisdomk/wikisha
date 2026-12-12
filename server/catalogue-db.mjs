// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { DatabaseSync } from "node:sqlite";
import { SKU_MIGRATION } from "../site/data/sku-mapping.js";
import { PRODUCTS } from "../site/data/catalog.js";

export function openCatalogueDatabase(filename) {
  const db = new DatabaseSync(filename);
  try {
    db.exec(`
      PRAGMA busy_timeout = 5000;
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY NOT NULL,
        sku TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        classification TEXT NOT NULL,
        price_kes INTEGER NOT NULL CHECK (price_kes >= 0),
        pack_size TEXT NOT NULL,
        summary TEXT NOT NULL,
        details TEXT NOT NULL,
        handover_note TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS inventory (
        product_id TEXT PRIMARY KEY NOT NULL REFERENCES products(id),
        stock INTEGER NOT NULL CHECK (stock >= 0)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY NOT NULL,
        owner TEXT NOT NULL,
        attempt TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        data TEXT NOT NULL,
        UNIQUE (owner, attempt)
      ) STRICT;
    `);
    const columns = db.prepare("PRAGMA table_info(orders)").all();
    if (!columns.some((column) => column.name === "stock_reserved")) {
      db.exec("ALTER TABLE orders ADD COLUMN stock_reserved INTEGER NOT NULL DEFAULT 1");
    }
    db.exec(`
      CREATE TABLE IF NOT EXISTS review_audit (
        id INTEGER PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id),
        reviewer TEXT NOT NULL,
        decision TEXT NOT NULL,
        note TEXT NOT NULL,
        recorded_at TEXT NOT NULL
      ) STRICT
    `);
    const productInsert = db.prepare(`
      INSERT INTO products (id, sku, name, category, classification, price_kes, pack_size, summary, details, handover_note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING
    `);
    const stockInsert = db.prepare("INSERT INTO inventory VALUES (?, ?) ON CONFLICT(product_id) DO NOTHING");
    const migrateSku = db.prepare("UPDATE products SET sku = ? WHERE id = ? AND sku = ?");
    for (const [id, { old, previous, sku }] of Object.entries(SKU_MIGRATION)) {
      migrateSku.run(sku, id, old);
      migrateSku.run(sku, id, previous);
    }
    for (const item of PRODUCTS) {
      productInsert.run(item.id, item.sku, item.name, item.category, item.classification, item.priceKes,
        item.packSize, item.summary, item.details, item.handoverNote);
      stockInsert.run(item.id, item.stock);
    }
    db.exec("COMMIT");
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function prepareCatalogueReader(db) {
  return db.prepare(`
    SELECT p.id, p.sku, p.name, p.category, p.classification, p.price_kes AS priceKes,
      p.pack_size AS packSize, p.summary, p.details, p.handover_note AS handoverNote, i.stock
    FROM products p JOIN inventory i ON p.id = i.product_id
    ORDER BY p.rowid
  `);
}
