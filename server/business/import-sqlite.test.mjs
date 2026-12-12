import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openCatalogueDatabase } from "../catalogue-db.mjs";
import { createPool, databaseConfig, migrate } from "./database.mjs";
import { importSqliteOrders } from "./import-sqlite.mjs";
import { seed } from "./seed.mjs";
import { BusinessOrders } from "./orders.mjs";

test("SQLite import preserves existing orders and reserved stock, rejects differences and replays safely", async () => {
  const directory = await mkdtemp(join(tmpdir(), "wikisha-import-"));
  const filename = join(directory, "source.sqlite");
  const db = openCatalogueDatabase(filename);
  const id = "hum-amoxicillin-500";
  const orderId = "ORD-LEGACY-1";
  const order = {
    orderId, createdAt: "2026-12-12T12:00:00.000Z", status: "pending_review",
    reviewStatus: "pending", paymentStatus: "not_initiated", requiresProfessionalReview: true,
    items: [{ id, quantity: 2 }], totalKes: 840,
  };
  db.prepare("UPDATE inventory SET stock = stock - 2 WHERE product_id = ?").run(id);
  db.prepare("INSERT INTO orders (id, owner, attempt, fingerprint, data, stock_reserved) VALUES (?, ?, ?, ?, ?, 1)")
    .run(orderId, "legacy-owner", "legacy-attempt", "legacy-fingerprint", JSON.stringify(order));
  db.prepare("INSERT INTO review_audit (order_id, reviewer, decision, note, recorded_at) VALUES (?, ?, ?, ?, ?)")
    .run(orderId, "Demo", "submitted", "Synthetic note", "2026-12-12T12:00:00.000Z");
  db.close();

  const admin = createPool(databaseConfig());
  const name = `wikisha_test_${randomBytes(6).toString("hex")}`;
  let pool;
  try {
    await admin.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    pool = createPool({ ...databaseConfig(), database: name });
    await migrate(pool);
    await seed(pool);
    await assert.rejects(importSqliteOrders(pool, filename), /Catalogue or stock differs/);
    assert.equal((await pool.query("SELECT COUNT(*) AS n FROM orders"))[0][0].n, 0);
    await pool.execute("UPDATE inventory SET available = available - 2 WHERE product_id = ?", [id]);
    assert.deepEqual(await importSqliteOrders(pool, filename), { sourceOrders: 1, imported: 1 });
    assert.deepEqual(await importSqliteOrders(pool, filename), { sourceOrders: 1, imported: 0 });
    const business = new BusinessOrders(pool);
    const decision = await business.decide(orderId, "reject", "Unable to approve", "Demo");
    assert.equal(decision.order.status, "rejected");
    assert.equal((await pool.execute("SELECT available FROM inventory WHERE product_id = ?", [id]))[0][0].available, 18);
    assert.equal((await pool.query("SELECT COUNT(*) AS n FROM review_audit"))[0][0].n, 2);
  } finally {
    if (pool) await pool.end();
    await admin.query(`DROP DATABASE IF EXISTS \`${name}\``);
    await admin.end();
    await rm(directory, { recursive: true, force: true });
  }
});
