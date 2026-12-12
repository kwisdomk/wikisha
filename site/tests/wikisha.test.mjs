// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.
//
// Week 1 Open Agentic Web conformance & deterministic storefront tests for Wikisha.
// Run with: node --test "site/tests/*.test.mjs"

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { App, WikishaStore } from "../app.js";
import { registerActions as registerSiteActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";
import { AssistantMount } from "../site.js";
import { PRODUCTS, CATEGORIES, SERVICES } from "../data/catalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, "..");

function collectRegistry(registerFn) {
  const registered = new Map();
  registerFn({
    register(def) {
      registered.set(def.name, def);
    },
  });
  return registered;
}

test("manifest, compiled network JSON, and discovery files exist and have no placeholders", () => {
  const requiredFiles = [
    "agent-manifest.json",
    "wikisha.network.json",
    "agent-mcp.json",
    "links.json",
    ".well-known/nsdeploy.json",
    ".well-known/nsdeploy-agent.json",
    "bridge/action-bridge.html",
    "bridge/agent-manifest.json",
    "_headers",
  ];
  for (const rel of requiredFiles) {
    const full = path.join(SITE_DIR, rel);
    assert.ok(fs.existsSync(full), `Missing generated or required file: ${rel}`);
    const content = fs.readFileSync(full, "utf8");
    assert.ok(!content.includes("TODO"), `Leftover TODO in ${rel}`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(SITE_DIR, "agent-manifest.json"), "utf8"));
  const network = JSON.parse(fs.readFileSync(path.join(SITE_DIR, "wikisha.network.json"), "utf8"));

  assert.equal(manifest.networks[0].name, "wikisha");
  assert.equal(manifest.networks[0].front_man, "wikisha_assistant");
  assert.equal(manifest.deployment.mode, "static");
  assert.equal(network.demo_mode, undefined);
  assert.equal(network.tools[0].name, "wikisha_assistant");
});

test("all manifest agentTools are registered in site-actions and only confirm_order is irreversible", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(SITE_DIR, "agent-manifest.json"), "utf8"));
  const siteTools = collectRegistry(registerSiteActions);

  for (const toolName of manifest.actions.agentTools) {
    assert.ok(siteTools.has(toolName), `Manifest agentTool "${toolName}" is missing from site-actions.js`);
  }
  assert.equal(siteTools.get("confirm_order").effect, "irreversible");
  for (const [name, def] of siteTools.entries()) {
    if (name !== "confirm_order") {
      assert.notEqual(def.effect, "irreversible");
    }
  }
});

test("bridge-actions exposes strictly public read-only actions and never cart, orders, or review writes", () => {
  const bridgeTools = collectRegistry(registerBridgeActions);
  assert.ok(bridgeTools.size >= 4);
  for (const [name, def] of bridgeTools.entries()) {
    assert.equal(def.effect, "read", `Bridge tool "${name}" must be read-only`);
    assert.equal(def.availability, "bridge");
    assert.deepEqual(def.callerOrigins, ["*"]);
  }
  for (const forbidden of ["manage_cart", "confirm_order", "get_order_status", "request_professional_review", "request_support"]) {
    assert.equal(bridgeTools.has(forbidden), false, `Bridge must never expose "${forbidden}"`);
  }
});

test("synthetic Nairobi catalogue has 30 items across all 5 categories, PPB/VMD regulated items, and services", () => {
  assert.equal(PRODUCTS.length, 33);
  assert.equal(CATEGORIES.length, 5);
  assert.ok(SERVICES.length >= 4);

  const ppb = PRODUCTS.filter((p) => p.classification === "regulated_human_ppb");
  const vmd = PRODUCTS.filter((p) => p.classification === "regulated_vet_vmd");
  const outOfStock = PRODUCTS.filter((p) => p.stock === 0);
  assert.ok(ppb.length >= 2, "Expected at least 2 PPB regulated human items");
  assert.ok(vmd.length >= 2, "Expected at least 2 VMD regulated veterinary items");
  assert.ok(outOfStock.length >= 1, "Expected at least 1 out-of-stock item for safeguard testing");
});

test("cart enforces authoritative stock, pricing, and version increments", () => {
  const store = App.resetForTests();

  const oos = store.manageCart({ operation: "add", productId: "vet-oxytet-20-la", quantity: 1 });
  assert.equal(oos.ok, false);
  assert.equal(oos.code, "STOCK_UNAVAILABLE");
  assert.equal(store.getCartState().itemCount, 0);

  const add = store.manageCart({ operation: "add", productId: "hum-paracetamol-500", quantity: 2 });
  assert.equal(add.ok, true);
  assert.equal(add.cart.subtotalKes, 360);
  assert.equal(add.cart.version, 1);

  const over = store.manageCart({ operation: "set", productId: "hum-paracetamol-500", quantity: 99 });
  assert.equal(over.ok, false);
  assert.equal(over.code, "STOCK_UNAVAILABLE");
  assert.equal(store.getCartState().version, 1);

  const unknown = store.manageCart({ operation: "add", productId: "fake-sku", quantity: 1 });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.code, "PRODUCT_NOT_FOUND");
});

test("Nairobi fulfilment returns authoritative fees and DELIVERY_OUT_OF_COVERAGE for unsupported locations", () => {
  const store = App.resetForTests();
  store.manageCart({ operation: "add", productId: "hum-paracetamol-500", quantity: 1 });

  const westlands = store.getFulfilmentOptions({ method: "doorstep_delivery", location: "Westlands, Nairobi" });
  assert.equal(westlands.available, true);
  assert.equal(westlands.selected.feeKes, 250);

  const mombasa = store.getFulfilmentOptions({ method: "doorstep_delivery", location: "Nyali, Mombasa" });
  assert.equal(mombasa.available, false);
  assert.equal(mombasa.error.code, "DELIVERY_OUT_OF_COVERAGE");
  assert.deepEqual(mombasa.alternatives, ["store_collection", "pickup_point"]);

  const pickup = store.getFulfilmentOptions({ method: "pickup_point", pickupPointId: "pp-kilimani-yaya" });
  assert.equal(pickup.available, true);
  assert.equal(pickup.selected.feeKes, 150);
  assert.ok(pickup.selected.trusteeDisclosure.length > 0);
});

test("regulated items block doorstep delivery and hold orders in pending_review for /staff/review", () => {
  const store = App.resetForTests();
  store.manageCart({ operation: "add", productId: "hum-amoxicillin-500", quantity: 1 });

  const doorstep = store.getFulfilmentOptions({ method: "doorstep_delivery", location: "Westlands" });
  assert.equal(doorstep.available, false);
  assert.equal(doorstep.error.code, "PROFESSIONAL_REVIEW_REQUIRED");

  const quote = store.getCheckoutQuote({ method: "store_collection" });
  assert.equal(quote.ok, true);
  assert.equal(quote.requiresProfessionalReview, true);
  assert.equal(quote.totalKes, 420);

  // Must refuse regulated order without a reviewNote
  const missingNote = store.confirmOrder({
    customerName: "Grace Wanjiku",
    contactPhone: "+254700112233",
    method: "store_collection",
    expectedVersion: quote.cartVersion,
  });
  assert.equal(missingNote.ok, false);
  assert.equal(missingNote.code, "PROFESSIONAL_REVIEW_REQUIRED");

  // With reviewNote, order is created strictly in pending_review (never approved)
  const submitted = store.confirmOrder({
    customerName: "Grace Wanjiku",
    contactPhone: "+254700112233",
    method: "store_collection",
    reviewNote: "Synthetic Rx ref RX-2026-09",
    expectedVersion: quote.cartVersion,
  });
  assert.equal(submitted.ok, true);
  assert.equal(submitted.order.status, "pending_review");
  assert.equal(submitted.order.reviewStatus, "pending");
  assert.equal(store.getCartState().itemCount, 0);
});

test("confirmation dialog refuses stale cart version or empty cart before opening", () => {
  const store = App.resetForTests();
  const emptyDialog = AssistantMount.dialogContent({
    action: "confirm_order",
    origin: "https://wikisha.kwaix.dev",
    effect: "irreversible",
    arguments: {
      customerName: "Sam",
      contactPhone: "+254700000001",
      method: "store_collection",
      expectedVersion: 0,
    },
  });
  assert.ok(emptyDialog.refusal, "Empty cart must refuse before opening dialog");

  store.manageCart({ operation: "add", productId: "ref-highland-water-500", quantity: 2 });
  const stale = AssistantMount.dialogContent({
    action: "confirm_order",
    origin: "https://wikisha.kwaix.dev",
    effect: "irreversible",
    arguments: {
      customerName: "Sam",
      contactPhone: "+254700000001",
      method: "store_collection",
      expectedVersion: 0,
    },
  });
  assert.ok(stale.refusal && stale.refusal.includes("Cart changed"));

  const valid = AssistantMount.dialogContent({
    action: "confirm_order",
    origin: "https://wikisha.kwaix.dev",
    effect: "irreversible",
    arguments: {
      customerName: "Sam",
      contactPhone: "+254700000001",
      method: "store_collection",
      expectedVersion: store.getCartState().version,
    },
  });
  assert.equal(valid.refusal, undefined);
  assert.equal(valid.details["Authoritative Total"], "KES 140");
});

test("isolated /staff/review page mounts zero customer AI agent runtime", () => {
  const staffHtml = fs.readFileSync(path.join(SITE_DIR, "staff/review/index.html"), "utf8");
  assert.equal(staffHtml.includes("site.js"), false);
  assert.equal(staffHtml.includes("runtime/"), false);
  assert.equal(staffHtml.includes("agent-app"), false);
  assert.equal(staffHtml.includes("site-actions.js"), false);
});

test("reopening a browser snapshot restores submitted orders and reserves stock once", () => {
  let snapshot;
  const storage = {
    getItem() { return snapshot ?? null; },
    setItem(_key, value) { snapshot = value; },
  };
  const productId = "hum-paracetamol-500";
  const store = new WikishaStore(storage);
  const stock = store.getProductDetails(productId).product.stock;
  const initialOrders = store.orders.length;

  assert.equal(store.manageCart({ operation: "add", productId, quantity: 2 }).ok, true);
  const result = store.confirmOrder({ customerName: "Demo Customer", contactPhone: "+254700000000" });
  assert.equal(result.ok, true);

  const reopened = new WikishaStore(storage);
  assert.equal(reopened.orders.length, initialOrders + 1);
  assert.deepEqual(reopened.getOrderStatus(result.order.orderId).order, result.order);
  assert.equal(reopened.getProductDetails(productId).product.stock, stock - 2);
  assert.equal(reopened.getProductDetails("hum-amoxicillin-500").product.stock,
    store.getProductDetails("hum-amoxicillin-500").product.stock);
});


test("Faith's regulated basket and Daniel's general basket follow fulfilment rules", () => {
  const faith = App.resetForTests();
  for (const productId of ["hum-losartan-hctz-50-125-30", "hum-amlodipine-5-30", "hum-paracetamol-500"]) {
    assert.equal(faith.manageCart({ operation: "add", productId, quantity: 1 }).ok, true);
  }
  assert.equal(faith.getCheckoutQuote({ method: "store_collection" }).requiresProfessionalReview, true);
  assert.equal(faith.getFulfilmentOptions({ method: "pickup_point", location: "Ruiru" }).available, false);
  assert.equal(faith.getFulfilmentOptions({ method: "pickup_point", location: "Roysambu" }).available, true);
  assert.equal(faith.getFulfilmentOptions({ method: "doorstep_delivery", location: "Kilimani" }).available, false);

  const daniel = App.resetForTests();
  for (const productId of ["hum-ors-sachets", "ref-highland-water-1l", "ref-plain-crackers"]) {
    assert.equal(daniel.manageCart({ operation: "add", productId, quantity: 1 }).ok, true);
  }
  const quote = daniel.getCheckoutQuote({ method: "doorstep_delivery", location: "Kilimani" });
  assert.equal(quote.ok, true);
  assert.equal(quote.requiresProfessionalReview, false);
  assert.equal(quote.fulfilmentFeeKes, 350);
  assert.equal(quote.totalKes, 850);
});


test("synthetic supervised and controlled classifications enforce their fulfilment and review rules", () => {
  const store = App.resetForTests();
  const products = store.products.map((p) =>
    p.id === "hum-cetirizine-10" ? { ...p, classification: "pharmacist_supervised" }
      : p.id === "hum-amoxicillin-500" ? { ...p, classification: "controlled" }
        : p
  );
  store.setProducts(products);
  store.manageCart({ operation: "add", productId: "hum-cetirizine-10", quantity: 1 });
  assert.equal(store.getCartState().requiresProfessionalReview, true);
  assert.equal(store.getCartState().requiresPrescription, false);
  assert.equal(store.validateOrderDraft({ customerName: "Demo", contactPhone: "+254700000000" }).ok, true);
  assert.equal(store.getFulfilmentOptions({ method: "doorstep_delivery", location: "Kilimani" }).available, false);
  store.manageCart({ operation: "clear" });
  store.manageCart({ operation: "add", productId: "hum-amoxicillin-500", quantity: 1 });
  const pickup = store.getFulfilmentOptions({ method: "pickup_point", pickupPointId: "pp-thika-rd-trm" });
  assert.equal(pickup.error.code, "COUNTER_COLLECTION_ONLY");
  assert.deepEqual(pickup.alternatives, ["store_collection"]);
  assert.equal(store.getFulfilmentOptions({ method: "doorstep_delivery", location: "Kilimani" }).error.code, "COUNTER_COLLECTION_ONLY");
  assert.deepEqual(store.getFulfilmentOptions().options.pickupPoints, []);
  assert.equal(store.getCartState().requiresPrescription, true);
});
