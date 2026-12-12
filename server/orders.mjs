// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { WikishaStore } from "../site/app.js";
import { quoteTerms } from "../site/checkout-quote.js";

const cookieName = "wikisha_checkout";
const validToken = /^[0-9a-f]{64}$/;
const draftFields = {
  method: 40,
  pickupPointId: 100,
  location: 200,
  customerName: 80,
  contactPhone: 24,
  reviewNote: 500,
};

export function orderSession(request) {
  const session = request.headers.cookie?.split(/;\s*/).find((cookie) =>
    cookie.startsWith(cookieName + "=")
  )?.slice(cookieName.length + 1);
  if (validToken.test(session ?? "")) {
    return { id: createHash("sha256").update(session).digest("hex") };
  }
  const token = randomBytes(32).toString("hex");
  return { cookie: `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000` };
}

function fail(code, reason) {
  return { ok: false, code, reason };
}

export function draftFrom(body) {
  if (!body || !Array.isArray(body.items) || body.items.length > 50 || !body.draft) return null;
  const draft = {};
  for (const [name, limit] of Object.entries(draftFields)) {
    const value = body.draft[name] ?? "";
    if (typeof value !== "string" || value.length > limit) return null;
    draft[name] = value.trim();
  }
  if (!draft.method) draft.method = "store_collection";

  const items = [];
  const seen = new Set();
  for (const item of body.items) {
    if (typeof item?.id !== "string" || !/^[a-z0-9-]{1,100}$/.test(item.id) ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 ||
        seen.has(item.id)) return null;
    seen.add(item.id);
    items.push({ id: item.id, quantity: item.quantity });
  }
  return { draft, items };
}

export function createOrders(db, readProducts) {
  const findAttempt = db.prepare("SELECT * FROM orders WHERE owner = ? AND attempt = ?");
  const list = db.prepare("SELECT data FROM orders WHERE owner = ? ORDER BY rowid DESC");
  const get = db.prepare("SELECT data FROM orders WHERE owner = ? AND id = ?");
  const insert = db.prepare("INSERT INTO orders (id, owner, attempt, fingerprint, data, stock_reserved) VALUES (?, ?, ?, ?, ?, 0)");

  function loadCart(items) {
    const store = new WikishaStore(null);
    store.setProducts(readProducts.all());
    for (const item of items) {
      const result = store.manageCart({ operation: "add", productId: item.id, quantity: item.quantity });
      if (!result.ok) return result;
    }
    return { ok: true, store };
  }

  return {
    quote(body) {
      const input = draftFrom(body);
      if (!input) return fail("INVALID_INPUT", "Check the items and fulfilment details.");
      const cart = loadCart(input.items);
      return cart.ok ? cart.store.getCheckoutQuote(input.draft) : cart;
    },
    submit(owner, body) {
      const input = draftFrom(body);
      if (!input || typeof body.terms !== "string" || body.terms.length > 15000 ||
          typeof body.attempt !== "string" || !/^[0-9a-f-]{36}$/.test(body.attempt)) {
        return fail("INVALID_INPUT", "Check the checkout details and try again.");
      }
      const fingerprint = createHash("sha256").update(JSON.stringify([input, body.terms])).digest("hex");
      db.exec("BEGIN IMMEDIATE");
      try {
        const prior = findAttempt.get(owner, body.attempt);
        let result;
        if (prior) {
          result = prior.fingerprint === fingerprint
            ? { ok: true, order: JSON.parse(prior.data), replayed: true }
            : fail("ATTEMPT_CONFLICT", "This checkout attempt was already used for a different order.");
        } else {
          result = submitNew(owner, body, input, fingerprint);
        }
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    read(owner, id) {
      if (!id) {
        const orders = list.all(owner).map(({ data }) => JSON.parse(data));
        return { ok: true, count: orders.length, orders };
      }
      const order = get.get(owner, id.toUpperCase());
      return order ? { ok: true, order: JSON.parse(order.data) }
        : fail("ORDER_NOT_FOUND", "No order with this ID was found in your session.");
    },
  };

  function submitNew(owner, body, { items, draft }, fingerprint) {
    const cart = loadCart(items);
    if (!cart.ok) return cart;
    const quote = cart.store.getCheckoutQuote(draft);
    if (!quote.ok) return quote;
    if (quoteTerms(quote) !== body.terms) {
      return fail("QUOTE_CHANGED", "Your quote changed. Review the updated order total and try again.");
    }

    const result = cart.store.confirmOrder(draft);
    if (!result.ok) return result;
    result.order.orderId = `ORD-${randomUUID().toUpperCase()}`;
    result.order.handoverCode = null;
    insert.run(result.order.orderId, owner, body.attempt, fingerprint, JSON.stringify(result.order));
    return result;
  }
}

export async function readCheckoutBody(request) {
  if (request.headers["content-type"]?.split(";")[0].trim() !== "application/json") return null;
  const parts = [];
  let size = 0;
  for await (const part of request.iterator({ destroyOnReturn: false })) {
    size += part.length;
    if (size > 24000) {
      request.resume();
      return null;
    }
    parts.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString());
  } catch {
    return null;
  }
}
