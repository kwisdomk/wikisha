// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { quoteTerms } from "../site/checkout-quote.js";
import { openCatalogueDatabase } from "./catalogue-db.mjs";
import { createWikishaServer } from "./local.mjs";

test("checkout verifies terms, defers stock reservation, scopes orders, and survives reopening", async () => {
  const directory = await mkdtemp(join(tmpdir(), "wikisha-orders-test-"));
  const file = join(directory, "checkout.sqlite");
  let db;
  let server;
  let base;
  const start = async () => {
    db = openCatalogueDatabase(file);
    server = createWikishaServer(db).listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${server.address().port}`;
  };
  const stop = async () => {
    if (server?.listening) await new Promise((done) => server.close(done));
    db?.close();
    db = undefined;
  };

  try {
    await start();
    const getCookie = async () => (await fetch(base)).headers.get("set-cookie").split(";")[0];
    const cookie = await getCookie();
    const stranger = await getCookie();
    const post = async (path, body, owner = cookie, origin = base) => {
      const res = await fetch(base + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin, Cookie: owner },
        body: JSON.stringify(body),
      });
      return { status: res.status, ...await res.json() };
    };
    const id = "hum-paracetamol-500";
    const items = [{ id, quantity: 2 }];
    const draft = { customerName: "Fictional Customer", contactPhone: "+254700000000" };
    const originalQuote = await post("/api/checkout/quote", { items, draft });
    assert.equal(originalQuote.totalKes, 360);

    db.prepare("UPDATE products SET price_kes = 234 WHERE id = ?").run(id);
    const body = { items, draft, terms: quoteTerms(originalQuote), attempt: randomUUID() };
    assert.equal((await post("/api/orders", body)).code, "QUOTE_CHANGED");
    assert.equal(db.prepare("SELECT stock FROM inventory WHERE product_id = ?").get(id).stock, 48);
    const updated = await post("/api/checkout/quote", { items, draft });
    body.terms = quoteTerms(updated);
    body.draft.totalKes = 1;
    assert.equal((await post("/api/orders", body, cookie, "http://another.example")).status, 403);
    assert.equal((await post("/api/orders", body, "")).status, 403);
    const attempts = await Promise.all([post("/api/orders", body), post("/api/orders", body)]);
    assert.deepEqual(attempts.map((entry) => entry.status).sort(), [200, 201]);
    const order = attempts[0].order;
    assert.equal(order.totalKes, 468);
    assert.equal(order.handoverCode, null);
    assert.equal(order.orderId, attempts[1].order.orderId);
    assert.equal(db.prepare("SELECT stock FROM inventory WHERE product_id = ?").get(id).stock, 48);
    assert.equal((await post("/api/orders", { ...body, draft: { ...draft, customerName: "Different Customer" } })).code, "ATTEMPT_CONFLICT");

    const regulatedItems = [{ id: "hum-amoxicillin-500", quantity: 1 }];
    const regulatedQuote = await post("/api/checkout/quote", { items: regulatedItems, draft });
    const regulated = { items: regulatedItems, draft, terms: quoteTerms(regulatedQuote), attempt: randomUUID() };
    assert.equal((await post("/api/orders", regulated)).code, "PROFESSIONAL_REVIEW_REQUIRED");
    const held = await post("/api/orders", { ...regulated, draft: { ...draft, reviewNote: "Fictional test reference" } });
    assert.equal(held.order.status, "pending_review");
    assert.equal(held.order.paymentStatus, "not_initiated");

    const read = (owner, path) => fetch(base + path, { headers: { Cookie: owner } });
    assert.equal((await read(stranger, `/api/orders?id=${order.orderId}`)).status, 404);
    assert.equal((await (await read(stranger, "/api/orders")).json()).count, 0);
    await stop();
    await start();
    assert.equal((await (await read(cookie, `/api/orders?id=${order.orderId}`)).json()).order.totalKes, 468);
    assert.equal((await (await read(cookie, "/api/orders")).json()).count, 2);
    assert.equal(db.prepare("SELECT stock FROM inventory WHERE product_id = ?").get(id).stock, 48);
  } finally {
    await stop();
    await rm(directory, { recursive: true, force: true });
  }
});
