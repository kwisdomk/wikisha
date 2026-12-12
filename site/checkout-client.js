// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { useCatalogueApi } from "./catalogue-mode.js";
import { quoteTerms } from "./checkout-quote.js";

let retry;

function itemQuantities(store) {
  return store.getCartState().items.map(({ id, quantity }) => ({ id, quantity }));
}

async function request(path, body) {
  try {
    const response = await fetch(path, body === undefined ? undefined : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.status < 500) return await response.json();
  } catch {
    // A lost response may follow a successful commit.
  }
  return { ok: false, code: "CHECKOUT_UNAVAILABLE", reason: "No response from Wikisha. Try again or check Orders." };
}

export async function checkoutQuote(store, draft) {
  if (!useCatalogueApi) return store.getCheckoutQuote(draft);
  const cartVersion = store.cartVersion;
  const result = await request("/api/checkout/quote", { items: itemQuantities(store), draft });
  if (!result.ok) return result;
  if (store.cartVersion !== cartVersion) {
    return { ok: false, code: "STALE_CART_VERSION", reason: "The cart changed. Request a new quote." };
  }
  return { ...result, cartVersion };
}

export async function submitCheckout(store, draft) {
  if (!useCatalogueApi) return store.confirmOrder(draft);
  const check = store.validateOrderDraft(draft);
  if (!check.ok) return check;

  const cartVersion = store.cartVersion;
  const pending = { items: itemQuantities(store), draft, terms: quoteTerms(check.quote) };
  const key = JSON.stringify(pending);
  if (retry?.key !== key) retry = { key, id: crypto.randomUUID() };
  const attempt = retry;
  const result = await request("/api/orders", { ...pending, attempt: attempt.id });
  if (result.code !== "CHECKOUT_UNAVAILABLE" && retry === attempt) retry = undefined;
  if (result.ok && store.cartVersion === cartVersion) store.manageCart({ operation: "clear" });
  return result;
}

export function readOrders(orderId = "") {
  const query = new URLSearchParams({ id: orderId });
  return request(`/api/orders?${query}`);
}
