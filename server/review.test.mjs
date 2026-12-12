import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { quoteTerms } from "../site/checkout-quote.js";
import { openCatalogueDatabase } from "./catalogue-db.mjs";
import { createWikishaServer } from "./local.mjs";

test("staff review authenticates, audits decisions and reserves or releases stock atomically", async () => {
  const db = openCatalogueDatabase(":memory:");
  const server = createWikishaServer(db, { staffPassword: "staff-password-123", staffReviewer: "Demo Pharmacist" });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const id = "hum-amoxicillin-500";
  const stock = () => db.prepare("SELECT stock FROM inventory WHERE product_id=?").get(id).stock;
  const api = async (path, { method = "GET", body, cookie, origin = base } = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json", Origin: origin } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, cookie: response.headers.get("set-cookie")?.split(";")[0], body: await response.json() };
  };
  try {
    const homepage = await fetch(base);
    const customer = homepage.headers.get("set-cookie").split(";")[0];
    const items = [{ id, quantity: 2 }];
    const draft = { customerName: "Demo", contactPhone: "+254700000000", reviewNote: "Synthetic reference" };
    const quote = (await api("/api/checkout/quote", { method: "POST", cookie: customer, body: { items, draft } })).body;
    const submitted = (await api("/api/orders", {
      method: "POST", cookie: customer, body: { items, draft, terms: quoteTerms(quote), attempt: randomUUID() },
    })).body.order;
    assert.equal(stock(), 18);
    assert.equal((await api("/api/staff/reviews", { cookie: customer })).status, 401);
    assert.equal((await api("/api/staff/login", { method: "POST", body: { password: "wrong" } })).status, 401);
    assert.equal((await api("/api/staff/login", { method: "POST", origin: "http://evil.example", body: { password: "staff-password-123" } })).status, 403);
    const login = await api("/api/staff/login", { method: "POST", body: { password: "staff-password-123" } });
    assert.equal(login.body.reviewer, "Demo Pharmacist");
    const staff = login.cookie;
    assert.equal((await api("/api/staff/reviews", { cookie: staff })).body.orders[0].orderId, submitted.orderId);
    const decision = { orderId: submitted.orderId, decision: "approve", note: "Reviewed synthetic record" };
    assert.equal((await api("/api/staff/reviews/decision", { method: "POST", cookie: customer, body: decision })).status, 401);
    const approved = await api("/api/staff/reviews/decision", { method: "POST", cookie: staff, body: decision });
    assert.equal(approved.body.order.reviewStatus, "approved");
    assert.equal(stock(), 16);
    assert.equal((await api("/api/staff/reviews/decision", { method: "POST", cookie: staff, body: decision })).body.code, "REVIEW_ALREADY_DECIDED");
    assert.equal(stock(), 16);
    assert.equal(db.prepare("SELECT count(*) AS count FROM review_audit").get().count, 1);
    const saved = JSON.parse(db.prepare("SELECT data FROM orders WHERE id=?").get(submitted.orderId).data);
    saved.reviewExpiresAt = "2000-01-01T00:00:00.000Z";
    db.prepare("UPDATE orders SET data=? WHERE id=?").run(JSON.stringify(saved), submitted.orderId);
    const expired = await api(`/api/orders?id=${submitted.orderId}`, { cookie: customer });
    assert.equal(expired.body.order.reviewStatus, "expired");
    assert.equal(stock(), 18);
    await api("/api/orders", { cookie: customer });
    assert.equal(stock(), 18);
    assert.equal(db.prepare("SELECT count(*) AS count FROM review_audit").get().count, 2);
    const second = (await api("/api/orders", {
      method: "POST", cookie: customer, body: { items, draft, terms: quoteTerms(quote), attempt: randomUUID() },
    })).body.order;
    const denied = await api("/api/staff/reviews/decision", {
      method: "POST", cookie: staff, body: { orderId: second.orderId, decision: "reject", note: "Incomplete reference" },
    });
    assert.equal(denied.body.order.status, "rejected");
    assert.equal(stock(), 18);

    const third = (await api("/api/orders", {
      method: "POST", cookie: customer, body: { items, draft, terms: quoteTerms(quote), attempt: randomUUID() },
    })).body.order;
    db.prepare("UPDATE inventory SET stock=1 WHERE product_id=?").run(id);
    const unavailable = await api("/api/staff/reviews/decision", {
      method: "POST", cookie: staff, body: { orderId: third.orderId, decision: "approve", note: "Reviewed" },
    });
    assert.equal(unavailable.body.code, "STOCK_UNAVAILABLE");
    assert.equal(stock(), 1);
    assert.equal((await api("/api/staff/reviews", { cookie: staff })).body.orders[0].orderId, third.orderId);
    await api("/api/staff/logout", { method: "POST", cookie: staff, body: {} });
    assert.equal((await api("/api/staff/reviews", { cookie: staff })).status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
