// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPool, migrate } from "./database.mjs";

// Import runs only when the shared catalogues and inventory already agree.
export async function importSqliteOrders(pool, filename) {
  const source = new DatabaseSync(filename, { readOnly: true });
  const connection = await pool.getConnection();
  let locked = false;
  try {
    const [[lock]] = await connection.query("SELECT GET_LOCK('wikisha_sqlite_import', 30) AS acquired");
    if (lock.acquired !== 1) throw new Error("Could not acquire import lock");
    locked = true;
    source.exec("BEGIN");
    const sourceProducts = source.prepare(`
      SELECT p.id, p.sku, p.price_kes, i.stock
      FROM products p JOIN inventory i ON i.product_id = p.id ORDER BY p.id`).all();
    const sourceOrders = source.prepare("SELECT id, owner, attempt, fingerprint, data, stock_reserved FROM orders ORDER BY rowid").all();
    const audits = source.prepare("SELECT order_id, reviewer, decision, note, recorded_at FROM review_audit ORDER BY id").all();
    await connection.beginTransaction();

    for (const product of sourceProducts) {
      const [rows] = await connection.execute(
        `SELECT p.sku, p.price_kes, i.available FROM products p
         JOIN inventory i ON i.product_id = p.product_id WHERE p.product_id = ? FOR UPDATE`, [product.id],
      );
      const target = rows[0];
      if (!target || target.sku !== product.sku || target.price_kes !== product.price_kes ||
          target.available !== product.stock) {
        throw new Error(`Catalogue or stock differs for ${product.id}; reconcile before import`);
      }
    }

    let imported = 0;
    for (const row of sourceOrders) {
      const [existing] = await connection.execute("SELECT fingerprint, data FROM orders WHERE id = ? FOR UPDATE", [row.id]);
      if (existing.length) {
        const target = typeof existing[0].data === "string" ? JSON.parse(existing[0].data) : existing[0].data;
        const original = JSON.parse(row.data);
        if (existing[0].fingerprint !== row.fingerprint || JSON.stringify(target) !== JSON.stringify(original)) {
          throw new Error(`Order ${row.id} already exists with different data`);
        }
        continue;
      }
      const order = JSON.parse(row.data);
      const createdAt = new Date(order.createdAt);
      const expiresAt = order.reviewExpiresAt ? new Date(order.reviewExpiresAt) : null;
      if (Number.isNaN(createdAt.getTime()) || (expiresAt && Number.isNaN(expiresAt.getTime()))) {
        throw new Error(`Invalid timestamps in order ${row.id}`);
      }
      if (row.stock_reserved && (!Array.isArray(order.items) ||
          order.items.some((item) => typeof item.id !== "string" || !Number.isInteger(item.quantity) || item.quantity < 1) ||
          ["rejected", "review_expired"].includes(order.status))) {
        throw new Error(`Invalid stock reservation in order ${row.id}`);
      }
      await connection.execute(
        "INSERT INTO orders (id, owner, attempt, fingerprint, data, review_status, status, review_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [row.id, row.owner, row.attempt, row.fingerprint, row.data, order.reviewStatus, order.status, expiresAt, createdAt],
      );
      if (row.stock_reserved) {
        for (const item of order.items) {
          // Source inventory has already been reduced by this reservation.
          await connection.execute(
            "INSERT INTO stock_reservations (reservation_id, product_id, quantity, status) VALUES (?, ?, ?, 'reserved')",
            [row.id, item.id, item.quantity],
          );
        }
      }
      for (const audit of audits.filter((entry) => entry.order_id === row.id)) {
        const recordedAt = new Date(audit.recorded_at);
        if (Number.isNaN(recordedAt.getTime())) throw new Error(`Invalid audit timestamp for ${row.id}`);
        await connection.execute(
          "INSERT INTO review_audit (order_id, reviewer, decision, note, recorded_at) VALUES (?, ?, ?, ?, ?)",
          [audit.order_id, audit.reviewer, audit.decision, audit.note, recordedAt],
        );
      }
      imported += 1;
    }
    await connection.commit();
    source.exec("COMMIT");
    return { sourceOrders: sourceOrders.length, imported };
  } catch (error) {
    await connection.rollback();
    try { source.exec("ROLLBACK"); } catch { /* No source transaction was started. */ }
    throw error;
  } finally {
    if (locked) await connection.query("SELECT RELEASE_LOCK('wikisha_sqlite_import')");
    connection.release();
    source.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const source = process.argv[2];
  if (!source) {
    console.error("Provide a SQLite source file path.");
    process.exitCode = 1;
  } else {
    const pool = createPool();
    try {
      await migrate(pool);
      const result = await importSqliteOrders(pool, source);
      console.log(`Imported ${result.imported} of ${result.sourceOrders} source orders.`);
    } catch (error) {
      console.error("Import failed:", error.message);
      process.exitCode = 1;
    } finally {
      await pool.end();
    }
  }
}
