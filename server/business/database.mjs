// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";
import { SKU_MIGRATION } from "../../site/data/sku-mapping.js";

export function databaseConfig(env = process.env) {
  return {
    ...(env.WIKISHA_MYSQL_SOCKET ? { socketPath: env.WIKISHA_MYSQL_SOCKET } : {
      host: env.WIKISHA_MYSQL_HOST || "127.0.0.1",
      port: Number(env.WIKISHA_MYSQL_PORT || 3306),
    }),
    user: env.WIKISHA_MYSQL_USER || "wikisha",
    password: env.WIKISHA_MYSQL_PASSWORD || "",
    database: env.WIKISHA_MYSQL_DATABASE || "wikisha",
    connectionLimit: 5,
    timezone: "Z",
  };
}

export function createPool(config = databaseConfig()) {
  return mysql.createPool(config);
}

export async function migrate(pool) {
  const connection = await pool.getConnection();
  try {
    const [[lock]] = await connection.query("SELECT GET_LOCK('wikisha_migrations', 30) AS acquired");
    if (lock.acquired !== 1) throw new Error("Could not acquire migration lock");
    try {
      await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(100) PRIMARY KEY,
        applied_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      ) ENGINE=InnoDB`);
      const [existing] = await connection.execute("SELECT version FROM schema_migrations WHERE version = ?", ["001_catalogue"]);
      if (!existing.length) {
        const migration = await readFile(new URL("./migrations/001_catalogue.sql", import.meta.url), "utf8");
        for (const statement of migration.split(";").map((part) => part.trim()).filter(Boolean)) {
          await connection.query(statement);
        }
        await connection.execute("INSERT INTO schema_migrations (version) VALUES (?)", ["001_catalogue"]);
      }
      const [skuVersion] = await connection.execute("SELECT version FROM schema_migrations WHERE version = ?", ["002_sku_convention"]);
      if (!skuVersion.length) {
        await connection.beginTransaction();
        try {
          for (const [id, { old, sku }] of Object.entries(SKU_MIGRATION)) {
            await connection.execute("UPDATE products SET sku = ? WHERE product_id = ? AND sku = ?", [sku, id, old]);
          }
          for (const [old, code] of [
            ["general", "GEN"], ["pharmacist_supervised", "PHS"],
            ["prescription_only", "RX"], ["controlled", "CTL"],
          ]) {
            await connection.execute("UPDATE products SET regulatory_class = ? WHERE regulatory_class = ?", [code, old]);
          }
          await connection.execute("INSERT INTO schema_migrations (version) VALUES (?)", ["002_sku_convention"]);
          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        }
      }
      const [skuRevision] = await connection.execute("SELECT version FROM schema_migrations WHERE version = ?", ["003_spaced_skus"]);
      if (!skuRevision.length) {
        await connection.beginTransaction();
        try {
          for (const [id, { old, previous, sku }] of Object.entries(SKU_MIGRATION)) {
            await connection.execute(
              "UPDATE products SET sku = ? WHERE product_id = ? AND sku IN (?, ?)",
              [sku, id, old, previous],
            );
          }
          await connection.execute("INSERT INTO schema_migrations (version) VALUES (?)", ["003_spaced_skus"]);
          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        }
      }
      const [ordersVersion] = await connection.execute("SELECT version FROM schema_migrations WHERE version = ?", ["004_orders"]);
      if (!ordersVersion.length) {
        const migration = await readFile(new URL("./migrations/004_orders.sql", import.meta.url), "utf8");
        for (const statement of migration.split(";").map((part) => part.trim()).filter(Boolean)) {
          await connection.query(statement);
        }
        await connection.execute("INSERT INTO schema_migrations (version) VALUES (?)", ["004_orders"]);
      }
    } finally {
      await connection.query("SELECT RELEASE_LOCK('wikisha_migrations')");
    }
  } finally {
    connection.release();
  }
}
