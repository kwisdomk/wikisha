// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { createHash, randomUUID } from "node:crypto";
import { WikishaStore } from "../../site/app.js";
import { quoteTerms } from "../../site/checkout-quote.js";
import { draftFrom } from "../orders.mjs";
import { BusinessCatalogue } from "./catalogue.mjs";
import { MockPos, StockError } from "./pos.mjs";

const fail = (code, reason) => ({ ok: false, code, reason });
const decode = (data) => typeof data === "string" ? JSON.parse(data) : data;
const fingerprintFor = (input, terms) =>
  createHash("sha256").update(JSON.stringify([input, terms])).digest("hex");

export class BusinessOrders {
  constructor(pool, { now = () => new Date(), approvalMs = 24 * 60 * 60 * 1000 } = {}) {
    this.pool = pool;
    this.catalogue = new BusinessCatalogue(pool);
    this.pos = new MockPos(pool);
    this.now = now;
    this.approvalMs = approvalMs;
  }

  async loadCart(items, connection) {
    const store = new WikishaStore(null);
    const products = await this.catalogue.snapshot(connection);
    // Map the new supervision class onto the existing review rule in the shared domain engine.
    store.setProducts(products.map((product) =>
      product.regulatoryClass === "PHS" && product.classification === "otc"
        ? { ...product, classification: "regulated_human_ppb" } : product
    ));
    for (const item of items) {
      const result = store.manageCart({ operation: "add", productId: item.id, quantity: item.quantity });
      if (!result.ok) return result;
    }
    return { ok: true, store, products };
  }

  async quote(body, connection = this.pool) {
    const input = draftFrom(body);
    if (!input) return fail("INVALID_INPUT", "Check the items and fulfilment details.");
    const cart = await this.loadCart(input.items, connection);
    if (!cart.ok) return cart;
    if (cart.products.some((p) => p.regulatoryClass === "CTL" && input.items.some((item) => item.id === p.id)) &&
        input.draft.method !== "store_collection") {
      return fail("COUNTER_COLLECTION_ONLY", "This item must be collected at the counter.");
    }
    return cart.store.getCheckoutQuote(input.draft);
  }

  async submit(owner, body) {
    const input = draftFrom(body);
    if (!input || typeof body.terms !== "string" || body.terms.length > 15000 ||
        typeof body.attempt !== "string" || !/^[0-9a-f-]{36}$/.test(body.attempt)) {
      return fail("INVALID_INPUT", "Check the checkout details and try again.");
    }
    const fingerprint = fingerprintFor(input, body.terms);
    const connection = await this.pool.getConnection();
    const lockName = `wk-order-${createHash("sha256").update(owner + body.attempt).digest("hex").slice(0, 48)}`;
    let locked = false;
    try {
      const [[lock]] = await connection.execute("SELECT GET_LOCK(?, 10) AS acquired", [lockName]);
      if (lock.acquired !== 1) return fail("ORDER_BUSY", "Please try again.");
      locked = true;
      await connection.beginTransaction();
      const [prior] = await connection.execute(
        "SELECT fingerprint, data FROM orders WHERE owner = ? AND attempt = ? FOR UPDATE", [owner, body.attempt],
      );
      if (prior.length) {
        await connection.commit();
        return prior[0].fingerprint === fingerprint
          ? { ok: true, order: decode(prior[0].data), replayed: true }
          : fail("ATTEMPT_CONFLICT", "This checkout attempt was already used for a different order.");
      }
      // Keep prices stable through quote validation and order insertion.
      for (const item of [...input.items].sort((a, b) => a.id.localeCompare(b.id))) {
        await connection.execute("SELECT product_id FROM products WHERE product_id = ? FOR UPDATE", [item.id]);
      }
      const cart = await this.loadCart(input.items, connection);
      if (!cart.ok) { await connection.rollback(); return cart; }
      if (cart.products.some((p) => p.regulatoryClass === "CTL" && input.items.some((item) => item.id === p.id)) &&
          input.draft.method !== "store_collection") {
        await connection.rollback();
        return fail("COUNTER_COLLECTION_ONLY", "This item must be collected at the counter.");
      }
      const quote = cart.store.getCheckoutQuote(input.draft);
      if (!quote.ok) { await connection.rollback(); return quote; }
      if (quoteTerms(quote) !== body.terms) {
        await connection.rollback();
        return fail("QUOTE_CHANGED", "Your quote changed. Review the updated order total and try again.");
      }
      const result = cart.store.confirmOrder(input.draft);
      if (!result.ok) { await connection.rollback(); return result; }
      const order = result.order;
      order.orderId = `ORD-${randomUUID().toUpperCase()}`;
      order.createdAt = this.now().toISOString();
      order.handoverCode = null;
      order.containsControlled = cart.products.some((p) =>
        p.regulatoryClass === "CTL" && input.items.some((item) => item.id === p.id));
      await connection.execute(
        "INSERT INTO orders (id, owner, attempt, fingerprint, data, review_status, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [order.orderId, owner, body.attempt, fingerprint, JSON.stringify(order),
          order.reviewStatus, order.status, new Date(order.createdAt)],
      );
      await connection.commit();
      return { ok: true, order };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      if (locked) await connection.execute("SELECT RELEASE_LOCK(?)", [lockName]);
      connection.release();
    }
  }

  async expire() {
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        "SELECT id, data FROM orders WHERE review_status = 'approved' AND review_expires_at <= ? FOR UPDATE",
        [this.now()],
      );
      for (const row of rows) {
        const order = decode(row.data);
        if (order.paymentStatus !== "not_initiated") continue;
        await this.pos.release(order.orderId, connection);
        order.reviewStatus = "expired";
        order.status = "review_expired";
        await connection.execute(
          "UPDATE orders SET data = ?, review_status = ?, status = ?, review_expires_at = NULL WHERE id = ?",
          [JSON.stringify(order), order.reviewStatus, order.status, row.id],
        );
        await connection.execute(
          "INSERT INTO review_audit (order_id, reviewer, decision, note, recorded_at) VALUES (?, ?, ?, ?, ?)",
          [row.id, "system", "expired", "Approval expired before payment.", this.now()],
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async read(owner, id) {
    await this.expire();
    const [rows] = id
      ? await this.pool.execute("SELECT data FROM orders WHERE owner = ? AND id = ?", [owner, id.toUpperCase()])
      : await this.pool.execute("SELECT data FROM orders WHERE owner = ? ORDER BY created_at DESC", [owner]);
    const orders = rows.map((row) => decode(row.data));
    if (!id) return { ok: true, count: orders.length, orders };
    return orders.length ? { ok: true, order: orders[0] } :
      fail("ORDER_NOT_FOUND", "No order with this ID was found in your session.");
  }

  async queue() {
    await this.expire();
    const [rows] = await this.pool.query("SELECT data FROM orders WHERE status = 'pending_review' ORDER BY created_at");
    return rows.map((row) => decode(row.data));
  }

  async decide(id, decision, note, reviewer) {
    if (typeof id !== "string" || typeof note !== "string" || !note.trim() ||
        note.trim().length > 500 || !["approve", "reject"].includes(decision)) {
      return fail("INVALID_INPUT", "Choose a decision and enter a note of up to 500 characters.");
    }
    await this.expire();
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute("SELECT data FROM orders WHERE id = ? FOR UPDATE", [id]);
      if (!rows.length) { await connection.rollback(); return fail("ORDER_NOT_FOUND", "Order not found."); }
      const order = decode(rows[0].data);
      if (!order.requiresProfessionalReview || order.status !== "pending_review") {
        await connection.rollback();
        return fail("REVIEW_ALREADY_DECIDED", "This order is no longer awaiting review.");
      }
      if (decision === "approve") {
        await this.pos.reserve(order.orderId, order.items.map(({ id: productId, quantity }) => ({ productId, quantity })), connection);
      } else {
        const [reservations] = await connection.execute(
          "SELECT status FROM stock_reservations WHERE reservation_id = ? FOR UPDATE", [order.orderId],
        );
        if (reservations.length && reservations[0].status === "reserved") {
          await this.pos.release(order.orderId, connection);
        } else if (reservations.some((row) => row.status === "committed")) {
          await connection.rollback();
          return fail("RESERVATION_FINALIZED", "The order's stock reservation is already committed.");
        }
      }
      const now = this.now();
      order.reviewStatus = decision === "approve" ? "approved" : "rejected";
      order.status = decision === "reject" ? "rejected" :
        order.containsControlled ? "pending_second_check" : "awaiting_payment";
      order.reviewDecision = { reviewer, decision, note: note.trim(), recordedAt: now.toISOString() };
      if (decision === "approve") order.reviewExpiresAt = new Date(now.getTime() + this.approvalMs).toISOString();
      await connection.execute(
        "UPDATE orders SET data = ?, review_status = ?, status = ?, review_expires_at = ? WHERE id = ?",
        [JSON.stringify(order), order.reviewStatus, order.status,
          order.reviewExpiresAt ? new Date(order.reviewExpiresAt) : null, id],
      );
      await connection.execute(
        "INSERT INTO review_audit (order_id, reviewer, decision, note, recorded_at) VALUES (?, ?, ?, ?, ?)",
        [id, reviewer, decision, note.trim(), now],
      );
      await connection.commit();
      return { ok: true, order };
    } catch (error) {
      await connection.rollback();
      if (error instanceof StockError && error.code === "STOCK_UNAVAILABLE") return fail(error.code, error.message);
      throw error;
    } finally {
      connection.release();
    }
  }
}
