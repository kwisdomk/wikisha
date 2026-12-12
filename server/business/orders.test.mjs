import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { quoteTerms } from "../../site/checkout-quote.js";
import { createPool, databaseConfig, migrate } from "./database.mjs";
import { seed } from "./seed.mjs";
import { createBusinessApi } from "./api.mjs";

test("InnoDB order and staff review share prices, stock, ownership and audit", async () => {
  const pool = createPool(databaseConfig());
  await migrate(pool);
  await seed(pool);
  let clock = new Date("2026-12-12T12:00:00.000Z");
  const app = createBusinessApi(pool, {
    staffPassword: "staff-password-123", staffReviewer: "Demo Pharmacist", now: () => clock,
  });
  const host = "127.0.0.1:8086";
  const origin = `http://${host}`;
  const req = async (method, url, payload, cookie, requestOrigin = origin) => {
    const response = await app.inject({
      method, url, headers: { host, ...(cookie ? { cookie } : {}), ...(payload ? { origin: requestOrigin } : {}) }, payload,
    });
    return { status: response.statusCode, body: response.json(), cookie: response.headers["set-cookie"]?.split(";")[0] };
  };
  const getStock = async (id) => {
    const [rows] = await pool.execute("SELECT available FROM inventory WHERE product_id = ?", [id]);
    return rows[0].available;
  };
  try {
    const customer = (await req("GET", "/api/session")).cookie;
    const stranger = (await req("GET", "/api/session")).cookie;
    const supervisedId = "hum-cetirizine-10";
    const product = await req("GET", `/api/catalogue/product?id=${supervisedId}`);
    assert.equal(product.body.product.regulatoryClass, "PHS");
    assert.equal(product.body.product.requiresReview, true);
    assert.equal(product.body.product.classification, "pharmacist_supervised");
    const supervisedItems = [{ id: supervisedId, quantity: 1 }];
    const supervisedDraft = { customerName: "Demo Customer", contactPhone: "+254700000000" };
    const supervisedQuote = (await req("POST", "/api/checkout/quote", {
      items: supervisedItems, draft: supervisedDraft,
    }, customer)).body;
    assert.equal(supervisedQuote.requiresProfessionalReview, true);
    const supervised = await req("POST", "/api/orders", {
      items: supervisedItems, draft: supervisedDraft, terms: quoteTerms(supervisedQuote), attempt: randomUUID(),
    }, customer);
    assert.equal(supervised.body.order.status, "pending_review");

    const items = [{ id: "hum-amoxicillin-500", quantity: 1 }];
    const draft = { customerName: "Demo Customer", contactPhone: "+254700000000", reviewNote: "Synthetic reference" };
    const initialStock = await getStock(items[0].id);
    const quote = (await req("POST", "/api/checkout/quote", { items, draft }, customer)).body;
    assert.equal(quote.requiresProfessionalReview, true);
    const body = { items, draft, terms: quoteTerms(quote), attempt: randomUUID() };
    assert.equal((await req("POST", "/api/orders", body, customer, "http://untrusted.example")).status, 403);
    const attempts = await Promise.all([
      req("POST", "/api/orders", body, customer), req("POST", "/api/orders", body, customer),
    ]);
    assert.deepEqual(attempts.map((item) => item.status).sort(), [200, 201]);
    const order = attempts[0].body.order;
    assert.equal(order.orderId, attempts[1].body.order.orderId);
    assert.equal(order.status, "pending_review");
    assert.equal(await getStock(items[0].id), initialStock);
    assert.equal((await req("GET", `/api/orders?id=${order.orderId}`, undefined, stranger)).status, 404);
    assert.equal((await req("GET", "/api/staff/reviews", undefined, customer)).status, 401);

    const staff = (await req("POST", "/api/staff/login", { password: "staff-password-123" })).cookie;
    const queue = (await req("GET", "/api/staff/reviews", undefined, staff)).body;
    assert.ok(queue.orders.some((entry) => entry.orderId === order.orderId));
    const input = { orderId: order.orderId, decision: "approve", note: "Reviewed" };
    assert.equal((await req("POST", "/api/staff/reviews/decision", input, customer)).status, 401);
    const decisions = await Promise.all([
      req("POST", "/api/staff/reviews/decision", input, staff),
      req("POST", "/api/staff/reviews/decision", input, staff),
    ]);
    assert.deepEqual(decisions.map((item) => item.status).sort(), [200, 422]);
    assert.equal(await getStock(items[0].id), initialStock - 1);
    const [audit] = await pool.execute("SELECT decision FROM review_audit WHERE order_id = ?", [order.orderId]);
    assert.deepEqual(audit.map((row) => row.decision), ["approve"]);

    clock = new Date("2026-12-14T12:00:00.000Z");
    const expired = await req("GET", `/api/orders?id=${order.orderId}`, undefined, customer);
    assert.equal(expired.body.order.reviewStatus, "expired");
    assert.equal(await getStock(items[0].id), initialStock);

    const controlledDetails = await req("GET", "/api/catalogue/product?id=controlled-placeholder");
    assert.equal(controlledDetails.body.product.classification, "controlled");
    assert.equal(controlledDetails.body.product.requiresReview, true);
    const id = "controlled-placeholder";
    const [prior] = await pool.execute("SELECT available FROM inventory WHERE product_id = ?", [id]);
    await pool.execute("UPDATE inventory SET available = 1 WHERE product_id = ?", [id]);
    try {
      const blocked = await req("POST", "/api/checkout/quote", {
        items: [{ id, quantity: 1 }], draft: { ...draft, method: "pickup_point", pickupPointId: "pp-thika-rd-trm" },
      }, customer);
      assert.equal(blocked.body.code, "COUNTER_COLLECTION_ONLY");
      const controlledDraft = { ...draft, method: "store_collection" };
      const controlledQuote = (await req("POST", "/api/checkout/quote", {
        items: [{ id, quantity: 1 }], draft: controlledDraft,
      }, customer)).body;
      const controlledOrder = (await req("POST", "/api/orders", {
        items: [{ id, quantity: 1 }], draft: controlledDraft, terms: quoteTerms(controlledQuote), attempt: randomUUID(),
      }, customer)).body.order;
      const review = await req("POST", "/api/staff/reviews/decision", {
        orderId: controlledOrder.orderId, decision: "approve", note: "First review",
      }, staff);
      assert.equal(review.body.order.status, "pending_second_check");
      assert.equal(review.body.order.paymentStatus, "not_initiated");
    } finally {
      await pool.execute("UPDATE inventory SET available = ? WHERE product_id = ?", [prior[0].available, id]);
    }
  } finally {
    await app.close();
    await pool.end();
  }
});
