// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

export class StockError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export class MockPos {
  constructor(pool) {
    this.pool = pool;
  }

  async getStock(productId, connection = this.pool) {
    const [rows] = await connection.execute(
      "SELECT available AS stock, updated_at AS asOf FROM inventory WHERE product_id = ?", [productId],
    );
    return rows.length ? { productId, stock: rows[0].stock, asOf: new Date(rows[0].asOf).toISOString() } : null;
  }

  async reserve(reservationId, items, transaction = null) {
    if (typeof reservationId !== "string" || !/^[A-Za-z0-9-]{1,50}$/.test(reservationId) ||
        !Array.isArray(items) || items.length === 0 || items.length > 50) {
      throw new StockError("RESERVATION_INVALID", "A reservation ID and items are required.");
    }
    const normalized = items.map(({ productId, quantity }) => {
      if (typeof productId !== "string" || !/^[a-z0-9-]{1,100}$/.test(productId) ||
          !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) {
        throw new StockError("RESERVATION_INVALID", "Invalid item or quantity.");
      }
      return { productId, quantity };
    }).sort((a, b) => a.productId.localeCompare(b.productId));
    if (new Set(normalized.map((item) => item.productId)).size !== normalized.length) {
      throw new StockError("RESERVATION_INVALID", "Product IDs must be unique.");
    }
    const connection = transaction || await this.pool.getConnection();
    try {
      if (!transaction) await connection.beginTransaction();
      // Serialize callers using the same reservation ID, including the empty-row case.
      const [[lock]] = await connection.execute("SELECT GET_LOCK(?, 10) AS acquired", [`wk-res-${reservationId}`]);
      if (lock.acquired !== 1) throw new StockError("RESERVATION_BUSY", "Reservation is busy.");
      try {
        const [existing] = await connection.execute(
          "SELECT product_id AS productId, quantity, status FROM stock_reservations WHERE reservation_id = ? ORDER BY product_id FOR UPDATE",
          [reservationId],
        );
        if (existing.length) {
          if (existing.length !== normalized.length || existing.some((item, i) =>
            item.productId !== normalized[i].productId || item.quantity !== normalized[i].quantity)) {
            throw new StockError("RESERVATION_CONFLICT", "Reservation ID already used for different items.");
          }
          if (!transaction) await connection.commit();
          return { reservationId, status: existing[0].status, replayed: true };
        }
        for (const item of normalized) {
          const [update] = await connection.execute(
            "UPDATE inventory SET available = available - ? WHERE product_id = ? AND available >= ?",
            [item.quantity, item.productId, item.quantity],
          );
          if (update.affectedRows !== 1) throw new StockError("STOCK_UNAVAILABLE", "Stock is insufficient.");
          await connection.execute(
            "INSERT INTO stock_reservations (reservation_id, product_id, quantity, status) VALUES (?, ?, ?, 'reserved')",
            [reservationId, item.productId, item.quantity],
          );
        }
        if (!transaction) await connection.commit();
        return { reservationId, status: "reserved", replayed: false };
      } finally {
        await connection.execute("SELECT RELEASE_LOCK(?)", [`wk-res-${reservationId}`]);
      }
    } catch (error) {
      if (!transaction) await connection.rollback();
      throw error;
    } finally {
      if (!transaction) connection.release();
    }
  }

  async transition(reservationId, target, transaction = null) {
    if (typeof reservationId !== "string" || !/^[A-Za-z0-9-]{1,50}$/.test(reservationId)) {
      throw new StockError("RESERVATION_INVALID", "Invalid reservation ID.");
    }
    const connection = transaction || await this.pool.getConnection();
    try {
      if (!transaction) await connection.beginTransaction();
      const [rows] = await connection.execute(
        "SELECT product_id AS productId, quantity, status FROM stock_reservations WHERE reservation_id = ? ORDER BY product_id FOR UPDATE",
        [reservationId],
      );
      if (!rows.length) throw new StockError("RESERVATION_NOT_FOUND", "Reservation not found.");
      if (rows[0].status === target) {
        if (!transaction) await connection.commit();
        return { reservationId, status: target, replayed: true };
      }
      if (rows.some((row) => row.status !== "reserved")) {
        throw new StockError("RESERVATION_FINALIZED", "Reservation has already been finalized.");
      }
      if (target === "released") {
        for (const row of rows) {
          await connection.execute("UPDATE inventory SET available = available + ? WHERE product_id = ?", [row.quantity, row.productId]);
        }
      }
      await connection.execute("UPDATE stock_reservations SET status = ? WHERE reservation_id = ?", [target, reservationId]);
      if (!transaction) await connection.commit();
      return { reservationId, status: target, replayed: false };
    } catch (error) {
      if (!transaction) await connection.rollback();
      throw error;
    } finally {
      if (!transaction) connection.release();
    }
  }

  release(reservationId, transaction) { return this.transition(reservationId, "released", transaction); }
  commit(reservationId, transaction) { return this.transition(reservationId, "committed", transaction); }
}
