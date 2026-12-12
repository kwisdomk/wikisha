// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const cookieName = "wikisha_staff";
const sessionTimeMs = 8 * 60 * 60 * 1000;
const approvalTimeMs = 24 * 60 * 60 * 1000;

export function createStaffAuth(password, reviewer) {
  const sessions = new Map();
  const failures = new Map();
  const digest = (value) => createHash("sha256").update(value).digest();
  const configured = typeof password === "string" && password.length >= 12 &&
    typeof reviewer === "string" && reviewer.trim().length > 0 && reviewer.trim().length <= 80;
  const expected = configured ? digest(password) : null;
  return {
    login(candidate, address) {
      const now = Date.now();
      const record = failures.get(address);
      if (record?.until > now) return { ok: false, code: "LOGIN_RATE_LIMITED", reason: "Try again later." };
      if (!configured) return { ok: false, code: "STAFF_AUTH_UNCONFIGURED", reason: "Staff access is not configured." };
      const valid = typeof candidate === "string" && candidate.length <= 256 &&
        timingSafeEqual(digest(candidate), expected);
      if (!valid) {
        const count = (record?.count ?? 0) + 1;
        failures.set(address, { count: count >= 5 ? 0 : count, until: count >= 5 ? now + 60000 : 0 });
        return { ok: false, code: "INVALID_CREDENTIALS", reason: "Sign-in failed." };
      }
      failures.delete(address);
      const token = randomBytes(32).toString("hex");
      sessions.set(digest(token).toString("hex"), { reviewer: reviewer.trim(), expires: now + sessionTimeMs });
      return { ok: true, reviewer: reviewer.trim(), cookie: `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800` };
    },
    lookup(request) {
      const token = request.headers.cookie?.split(/;\s*/).find((part) => part.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
      if (!/^[0-9a-f]{64}$/.test(token ?? "")) return null;
      const key = digest(token).toString("hex");
      const session = sessions.get(key);
      if (!session || session.expires <= Date.now()) {
        sessions.delete(key);
        return null;
      }
      return session;
    },
    logout(request) {
      const token = request.headers.cookie?.split(/;\s*/).find((part) => part.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
      if (token) sessions.delete(digest(token).toString("hex"));
      return `${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
    },
  };
}

export function createReviewService(db) {
  const queue = db.prepare("SELECT id, data, stock_reserved FROM orders ORDER BY rowid DESC");
  const find = db.prepare("SELECT id, data, stock_reserved FROM orders WHERE id = ?");
  const save = db.prepare("UPDATE orders SET data = ?, stock_reserved = ? WHERE id = ?");
  const reserve = db.prepare("UPDATE inventory SET stock = stock - ? WHERE product_id = ? AND stock >= ?");
  const release = db.prepare("UPDATE inventory SET stock = stock + ? WHERE product_id = ?");
  const audit = db.prepare("INSERT INTO review_audit (order_id, reviewer, decision, note, recorded_at) VALUES (?, ?, ?, ?, ?)");

  function expire() {
    const now = new Date().toISOString();
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const row of queue.all()) {
        const order = JSON.parse(row.data);
        if (order.reviewStatus !== "approved" || !order.reviewExpiresAt ||
            order.reviewExpiresAt > now || order.paymentStatus !== "not_initiated") continue;
        if (row.stock_reserved) {
          for (const item of order.items) release.run(item.quantity, item.id);
        }
        order.reviewStatus = "expired";
        order.status = "review_expired";
        save.run(JSON.stringify(order), 0, row.id);
        audit.run(row.id, "system", "expired", "Approval expired before payment.", now);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function list() {
    expire();
    return queue.all().map(({ data }) => JSON.parse(data))
      .filter((order) => order.requiresProfessionalReview && order.status === "pending_review");
  }

  function decide(id, decision, note, reviewer) {
    if (typeof id !== "string" || typeof note !== "string" || note.trim().length < 1 ||
        note.trim().length > 500 || !["approve", "reject"].includes(decision)) {
      return { ok: false, code: "INVALID_INPUT", reason: "Choose a decision and enter a note of up to 500 characters." };
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      const row = find.get(id);
      if (!row) {
        db.exec("ROLLBACK");
        return { ok: false, code: "ORDER_NOT_FOUND", reason: "Order not found." };
      }
      const order = JSON.parse(row.data);
      if (!order.requiresProfessionalReview || order.status !== "pending_review") {
        db.exec("ROLLBACK");
        return { ok: false, code: "REVIEW_ALREADY_DECIDED", reason: "This order is no longer awaiting review." };
      }
      let reserved = row.stock_reserved;
      if (decision === "approve" && !reserved) {
        for (const item of order.items) {
          if (reserve.run(item.quantity, item.id, item.quantity).changes !== 1) {
            db.exec("ROLLBACK");
            return { ok: false, code: "STOCK_UNAVAILABLE", reason: "Stock is no longer sufficient for this order." };
          }
        }
        reserved = 1;
      }
      if (decision === "reject" && reserved) {
        for (const item of order.items) release.run(item.quantity, item.id);
        reserved = 0;
      }
      const now = new Date();
      order.reviewStatus = decision === "approve" ? "approved" : "rejected";
      order.status = decision === "approve" ? "awaiting_payment" : "rejected";
      order.reviewDecision = { reviewer, decision, note: note.trim(), recordedAt: now.toISOString() };
      if (decision === "approve") order.reviewExpiresAt = new Date(now.getTime() + approvalTimeMs).toISOString();
      save.run(JSON.stringify(order), reserved, id);
      audit.run(id, reviewer, decision, note.trim(), now.toISOString());
      db.exec("COMMIT");
      return { ok: true, order };
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  return { list, decide, expire };
}
