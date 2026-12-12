// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.
//
// Pure deterministic storefront domain engine (zero DOM/UI layout coupling).
// Both Mode 01 (site/ui.js) and Modes 02-04 (site/site-actions.js & bridge)
// execute through the exact same App.page methods.

import {
  STORE_INFO,
  CATEGORIES,
  CLASSIFICATIONS,
  PRODUCTS,
  SERVICES,
  FULFILMENT_CONFIG,
} from "./data/catalog.js";

import { Catalogue } from "./catalogue.js";
import { useCatalogueApi } from "./catalogue-mode.js";

const STORAGE_KEY = "wikisha_demo_state_v1";

function nowEatIso() {
  return new Date().toISOString();
}

function makeCode(prefix) {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-2026-${rand}`;
}

export class WikishaStore extends Catalogue {
  constructor(storage, sharedStock = false) {
    super(sharedStock ? [] : PRODUCTS);
    this.sharedStock = sharedStock;
    this.snapshotKey = sharedStock ? "wikisha_session_state_v1" : STORAGE_KEY;
    try {
      this.storage = storage === undefined ? globalThis.localStorage : storage;
    } catch {
      this.storage = null;
    }
    this.cart = new Map();
    this.cartVersion = 0;
    this.orders = [];
    this.reviewRequests = [];
    this.supportTickets = [];
    this.listeners = new Set();
    if (!this.sharedStock) this._hydrateDemoSeed();
    this._restoreSnapshot();
  }

  _hydrateDemoSeed() {
    this.orders = [
      {
        orderId: "ORD-2026-4108",
        createdAt: "2026-12-08T08:15:00+03:00",
        customerName: "Amina Ochieng (Demo)",
        contactPhone: "+254 700 000 101",
        items: [
          {
            id: "hum-amoxicillin-500",
            sku: "WK-HUM-005",
            name: "Amoxicillin 500mg Capsules (15s)",
            classification: "regulated_human_ppb",
            unitPriceKes: 420,
            quantity: 1,
            lineTotalKes: 420,
          },
        ],
        subtotalKes: 420,
        fulfilment: {
          method: "store_collection",
          label: FULFILMENT_CONFIG.storeCollection.label,
          feeKes: 0,
          eta: FULFILMENT_CONFIG.storeCollection.eta,
        },
        totalKes: 420,
        requiresProfessionalReview: true,
        reviewStatus: "pending",
        reviewNote: "Prescription ref RX-NBO-882 (synthetic demo note)",
        status: "pending_review",
        paymentStatus: "not_initiated",
        handoverCode: "WK-4108",
        simulatedNotice: "Week 1 static prototype order (no real medicine dispensed or payment taken).",
      },
    ];
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    this._persistSnapshot();
    for (const fn of this.listeners) {
      try {
        fn();
      } catch (err) {
        console.error("WikishaStore listener failed", err);
      }
    }
  }

  _restoreSnapshot() {
    let saved;
    try {
      saved = JSON.parse(this.storage?.getItem(this.snapshotKey) ?? "null");
    } catch {
      return;
    }
    if (!saved) return;

    if (!this.sharedStock && Array.isArray(saved.orders)) {
      const seed = this.orders[0];
      this.orders = saved.orders.filter((order) =>
        typeof order?.orderId === "string" &&
        Array.isArray(order.items) &&
        typeof order.fulfilment?.method === "string"
      );
      // Only the standalone demo derives stock from browser-local orders.
      for (const order of this.orders) {
        if (order.orderId === seed.orderId && order.createdAt === seed.createdAt) continue;
        for (const item of order.items) {
          const stock = this.inventory.get(item?.id);
          if (stock !== undefined && Number.isSafeInteger(item.quantity) && item.quantity > 0) {
            this.inventory.set(item.id, Math.max(0, stock - item.quantity));
          }
        }
      }
    }
    if (Array.isArray(saved.reviewRequests)) this.reviewRequests = saved.reviewRequests;
    if (Array.isArray(saved.supportTickets)) this.supportTickets = saved.supportTickets;
  }

  _persistSnapshot() {
    try {
      this.storage?.setItem(
        this.snapshotKey,
        JSON.stringify({
          ...(this.sharedStock ? {} : { orders: this.orders }),
          reviewRequests: this.reviewRequests,
          supportTickets: this.supportTickets,
        })
      );
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }

  pickupPointIds() {
    return FULFILMENT_CONFIG.pickupPoints.map((p) => p.id);
  }

  getStoreInfo() {
    return {
      store: STORE_INFO,
      categories: CATEGORIES,
      fulfilmentSummary: {
        storeCollection: FULFILMENT_CONFIG.storeCollection,
        pickupPoints: FULFILMENT_CONFIG.pickupPoints,
        deliveryZones: FULFILMENT_CONFIG.deliveryZones.map(({ id, name, feeKes, eta }) => ({
          id,
          name,
          feeKes,
          eta,
        })),
      },
      today: nowEatIso(),
    };
  }

  searchServices({ query = "", department = "" } = {}) {
    const q = String(query || "").trim().toLowerCase();
    const dept = String(department || "").trim().toLowerCase();
    let list = [...SERVICES];
    if (dept) list = list.filter((s) => s.department.toLowerCase().includes(dept));
    if (q) list = list.filter((s) => `${s.name} ${s.department} ${s.summary}`.toLowerCase().includes(q));
    return { ok: true, count: list.length, currency: STORE_INFO.currency, services: list };
  }

  getCartState() {
    const items = [];
    let subtotalKes = 0;
    let totalCount = 0;
    const regulatedItems = [];

    for (const [id, quantity] of this.cart.entries()) {
      const product = this.products.find((p) => p.id === id);
      if (!product) continue;
      const cls = CLASSIFICATIONS[product.classification];
      const lineTotalKes = product.priceKes * quantity;
      subtotalKes += lineTotalKes;
      totalCount += quantity;
      items.push({
        id: product.id,
        sku: product.sku,
        name: product.name,
        classification: product.classification,
        classificationLabel: cls.label,
        requiresReview: cls.requiresReview,
        requiresPrescription: Boolean(cls.requiresPrescription),
        pickupPointAllowed: cls.pickupPointAllowed,
        reviewRole: cls.reviewRole || null,
        unitPriceKes: product.priceKes,
        quantity,
        lineTotalKes,
      });
      if (cls.requiresReview) {
        regulatedItems.push({
          id: product.id,
          name: product.name,
          regulator: cls.regulator,
          reviewRole: cls.reviewRole,
        });
      }
    }

    return {
      version: this.cartVersion,
      currency: STORE_INFO.currency,
      itemCount: totalCount,
      subtotalKes,
      requiresProfessionalReview: regulatedItems.length > 0,
      requiresPrescription: items.some((item) => item.requiresPrescription),
      regulatedItems,
      items,
    };
  }

  manageCart({ operation, productId, quantity } = {}) {
    const op = String(operation || "").trim().toLowerCase();
    if (op === "clear") {
      this.cart.clear();
      this.cartVersion += 1;
      this._emit();
      return { ok: true, cart: this.getCartState() };
    }

    const id = String(productId || "").trim();
    const product = this.products.find((p) => p.id === id);
    if (!product) {
      return { ok: false, code: "PRODUCT_NOT_FOUND", reason: `Unknown product id "${id}".`, field: "productId" };
    }

    const available = this.inventory.get(id) ?? 0;
    const current = this.cart.get(id) ?? 0;

    if (op === "remove") {
      if (this.cart.has(id)) {
        this.cart.delete(id);
        this.cartVersion += 1;
        this._emit();
      }
      return { ok: true, cart: this.getCartState() };
    }

    if (!Number.isInteger(quantity)) {
      return { ok: false, code: "INVALID_QUANTITY", reason: "Quantity must be a whole number.", field: "quantity" };
    }

    if (op === "add") {
      if (quantity < 1) {
        return { ok: false, code: "INVALID_QUANTITY", reason: "Quantity to add must be at least 1.", field: "quantity" };
      }
      const next = current + quantity;
      if (available <= 0 || next > available) {
        return {
          ok: false,
          code: "STOCK_UNAVAILABLE",
          reason:
            available <= 0
              ? `${product.name} is currently out of stock.`
              : `Only ${available} unit(s) of ${product.name} are in stock (requested ${next}).`,
          field: "quantity",
        };
      }
      this.cart.set(id, next);
      this.cartVersion += 1;
      this._emit();
      return { ok: true, cart: this.getCartState() };
    }

    if (op === "set") {
      if (quantity < 0) {
        return { ok: false, code: "INVALID_QUANTITY", reason: "Quantity cannot be negative.", field: "quantity" };
      }
      if (quantity === 0) {
        this.cart.delete(id);
      } else {
        if (available <= 0 || quantity > available) {
          return {
            ok: false,
            code: "STOCK_UNAVAILABLE",
            reason:
              available <= 0
                ? `${product.name} is currently out of stock.`
                : `Only ${available} unit(s) of ${product.name} are in stock (requested ${quantity}).`,
            field: "quantity",
          };
        }
        this.cart.set(id, quantity);
      }
      this.cartVersion += 1;
      this._emit();
      return { ok: true, cart: this.getCartState() };
    }

    return {
      ok: false,
      code: "INVALID_OPERATION",
      reason: 'Operation must be one of "add", "set", "remove", or "clear".',
      field: "operation",
    };
  }

  getFulfilmentOptions({ method = "", location = "", pickupPointId = "" } = {}) {
    const cart = this.getCartState();
    const hasRegulated = cart.requiresProfessionalReview;
    const counterOnly = cart.items.some((item) => !item.pickupPointAllowed);
    const loc = String(location || "").trim();
    const locLower = loc.toLowerCase();

    const baseOptions = {
      storeCollection: FULFILMENT_CONFIG.storeCollection,
      pickupPoints: counterOnly ? [] : FULFILMENT_CONFIG.pickupPoints,
      deliveryZones: FULFILMENT_CONFIG.deliveryZones.map(({ id, name, feeKes, eta }) => ({
        id,
        name,
        feeKes,
        eta,
      })),
    };

    if (!method && !loc && !pickupPointId) {
      return {
        ok: true,
        available: true,
        requiresProfessionalReview: hasRegulated,
        regulatedDeliveryRestriction: counterOnly
          ? "Cart contains an item requiring counter collection after staff review."
          : hasRegulated
            ? "Cart contains item(s) requiring staff review; doorstep delivery is unavailable."
            : null,
        options: baseOptions,
      };
    }

    const normalizedMethod = String(
      method || (pickupPointId ? "pickup_point" : loc ? "doorstep_delivery" : "store_collection")
    )
      .trim()
      .toLowerCase();

    if (normalizedMethod === "store_collection") {
      return {
        ok: true,
        available: true,
        selected: { ...FULFILMENT_CONFIG.storeCollection },
        requiresProfessionalReview: hasRegulated,
      };
    }

    if (normalizedMethod === "pickup_point") {
      if (counterOnly) {
        return {
          ok: false,
          available: false,
          error: { code: "COUNTER_COLLECTION_ONLY", message: "This item must be collected at the counter." },
          alternatives: ["store_collection"],
        };
      }
      const point =
        FULFILMENT_CONFIG.pickupPoints.find((p) => p.id === pickupPointId) ||
        (locLower
          ? FULFILMENT_CONFIG.pickupPoints.find((p) => `${p.name} ${p.zone}`.toLowerCase().includes(locLower))
          : null);

      if (!point) {
        return {
          ok: false,
          available: false,
          error: {
            code: "DELIVERY_OUT_OF_COVERAGE",
            message: "Selected pickup point was not recognized within Nairobi coverage.",
          },
          alternatives: ["store_collection"],
          supportedPickupPoints: FULFILMENT_CONFIG.pickupPoints,
        };
      }
      return {
        ok: true,
        available: true,
        selected: {
          method: "pickup_point",
          pickupPointId: point.id,
          label: point.name,
          zone: point.zone,
          feeKes: point.feeKes,
          eta: point.eta,
          trusteeDisclosure: point.trusteeDisclosure,
        },
        requiresProfessionalReview: hasRegulated,
      };
    }

    if (normalizedMethod === "doorstep_delivery") {
      if (counterOnly) {
        return {
          ok: false,
          available: false,
          error: { code: "COUNTER_COLLECTION_ONLY", message: "This item must be collected at the counter." },
          alternatives: ["store_collection"],
        };
      }
      if (hasRegulated) {
        return {
          ok: false,
          available: false,
          error: {
            code: "PROFESSIONAL_REVIEW_REQUIRED",
            message:
              "Doorstep delivery is unavailable for regulated items requiring pharmacist or veterinary review. Choose Store Collection or a Nairobi Pickup Point.",
          },
          alternatives: counterOnly ? ["store_collection"] : ["store_collection", "pickup_point"],
        };
      }
      if (!locLower) {
        return {
          ok: false,
          available: false,
          error: {
            code: "DELIVERY_OUT_OF_COVERAGE",
            message: "Provide a Nairobi neighbourhood or address to check doorstep delivery eligibility.",
          },
          alternatives: ["store_collection", "pickup_point"],
        };
      }
      const matchedZone = FULFILMENT_CONFIG.deliveryZones.find((z) =>
        z.keywords.some((kw) => locLower.includes(kw))
      );
      if (!matchedZone) {
        return {
          ok: false,
          available: false,
          error: {
            code: "DELIVERY_OUT_OF_COVERAGE",
            message: `Delivery is unavailable at "${loc}". Wikisha supports limited Nairobi zones only.`,
          },
          alternatives: ["store_collection", "pickup_point"],
          supportedZones: FULFILMENT_CONFIG.deliveryZones.map((z) => z.name),
        };
      }
      return {
        ok: true,
        available: true,
        selected: {
          method: "doorstep_delivery",
          zoneId: matchedZone.id,
          zone: matchedZone.name,
          label: `Doorstep Delivery — ${matchedZone.name}`,
          address: loc,
          feeKes: matchedZone.feeKes,
          eta: matchedZone.eta,
        },
        requiresProfessionalReview: false,
      };
    }

    return {
      ok: false,
      available: false,
      error: {
        code: "INVALID_FULFILMENT_METHOD",
        message: 'Method must be "store_collection", "pickup_point", or "doorstep_delivery".',
      },
      alternatives: ["store_collection", "pickup_point"],
    };
  }

  getCheckoutQuote({ method = "store_collection", location = "", pickupPointId = "" } = {}) {
    const cart = this.getCartState();
    if (cart.items.length === 0) {
      return {
        ok: false,
        code: "CART_EMPTY",
        reason: "Your cart is empty. Add at least one item before requesting a quote.",
      };
    }

    const fulfilmentCheck = this.getFulfilmentOptions({ method, location, pickupPointId });
    if (!fulfilmentCheck.available) {
      return {
        ok: false,
        available: false,
        code: fulfilmentCheck.error.code,
        reason: fulfilmentCheck.error.message,
        error: fulfilmentCheck.error,
        alternatives: fulfilmentCheck.alternatives,
        cartVersion: cart.version,
      };
    }

    const feeKes = fulfilmentCheck.selected.feeKes;
    const totalKes = cart.subtotalKes + feeKes;
    const blocks = [];
    if (cart.requiresProfessionalReview) {
      blocks.push({
        code: "PROFESSIONAL_REVIEW_REQUIRED",
        message:
          "Regulated item(s) in cart require qualified staff approval on /staff/review before payment and handover.",
        items: cart.regulatedItems,
      });
    }

    return {
      ok: true,
      available: true,
      currency: STORE_INFO.currency,
      cartVersion: cart.version,
      items: cart.items,
      subtotalKes: cart.subtotalKes,
      fulfilment: fulfilmentCheck.selected,
      fulfilmentFeeKes: feeKes,
      totalKes,
      requiresProfessionalReview: cart.requiresProfessionalReview,
      blocks,
      paymentNote:
        "Week 1 conformance slice: M-Pesa Daraja sandbox STK push verification connects in Week 2. No real payment is taken.",
    };
  }

  requestProfessionalReview({ customerName = "", contactPhone = "", note = "" } = {}) {
    const cart = this.getCartState();
    if (!cart.requiresProfessionalReview) {
      return {
        ok: false,
        code: "NO_REGULATED_ITEMS",
        reason: "Your current cart has no regulated items requiring pharmacist or veterinary review.",
      };
    }
    const cleanName = String(customerName || "").trim();
    const cleanNote = String(note || "").trim();
    if (!cleanName || cleanName.length > 80) {
      return { ok: false, code: "INVALID_INPUT", reason: "Provide customer name (1-80 characters).", field: "customerName" };
    }
    if (!cleanNote || cleanNote.length > 500) {
      return {
        ok: false,
        code: "INVALID_INPUT",
        reason: "Provide a brief prescription/veterinary reference note (1-500 characters).",
        field: "note",
      };
    }

    const request = {
      reviewId: makeCode("REV"),
      createdAt: nowEatIso(),
      customerName: cleanName,
      contactPhone: String(contactPhone || "").trim() || "Not provided",
      note: cleanNote,
      regulatedItems: cart.regulatedItems,
      status: "pending_staff_review",
      reviewerDecision: null,
      notice: "Submitted for qualified staff review on /staff/review. AI cannot approve or dispense regulated items.",
    };
    this.reviewRequests.unshift(request);
    this._emit();
    return { ok: true, reviewRequest: request };
  }

  validateOrderDraft({
    customerName = "",
    contactPhone = "",
    method = "store_collection",
    location = "",
    pickupPointId = "",
    reviewNote = "",
    expectedVersion,
  } = {}) {
    const cart = this.getCartState();
    if (cart.items.length === 0) {
      return { ok: false, code: "CART_EMPTY", reason: "Cannot confirm an order with an empty cart." };
    }
    if (typeof expectedVersion === "number" && expectedVersion !== cart.version) {
      return {
        ok: false,
        code: "STALE_CART_VERSION",
        reason: `Cart changed (expected version ${expectedVersion}, current version ${cart.version}). Read the cart quote again before confirming.`,
      };
    }

    const name = String(customerName || "").trim();
    const phone = String(contactPhone || "").trim();
    if (!name || name.length > 80) {
      return { ok: false, code: "INVALID_INPUT", reason: "Provide customer name (1-80 characters).", field: "customerName" };
    }
    if (!phone || phone.length < 7 || phone.length > 24) {
      return {
        ok: false,
        code: "INVALID_INPUT",
        reason: "Provide a contact phone number (e.g., +254700000000).",
        field: "contactPhone",
      };
    }

    const quote = this.getCheckoutQuote({ method, location, pickupPointId });
    if (!quote.ok) return quote;

    const cleanReviewNote = String(reviewNote || "").trim();
    if (cart.requiresPrescription && !cleanReviewNote) {
      return {
        ok: false,
        code: "PROFESSIONAL_REVIEW_REQUIRED",
        reason:
          "Cart contains regulated item(s). Provide a prescription or veterinary reference note so the order can be queued for /staff/review.",
        field: "reviewNote",
      };
    }

    return { ok: true, quote, customerName: name, contactPhone: phone, reviewNote: cleanReviewNote };
  }

  confirmOrder(args = {}) {
    const check = this.validateOrderDraft(args);
    if (!check.ok) return check;

    const { quote, customerName, contactPhone, reviewNote } = check;
    for (const line of quote.items) {
      const current = this.inventory.get(line.id) ?? 0;
      if (line.quantity > current) {
        return { ok: false, code: "STOCK_UNAVAILABLE", reason: `Insufficient stock for ${line.name} (${current} left).` };
      }
    }
    for (const line of this.sharedStock ? [] : quote.items) {
      this.inventory.set(line.id, (this.inventory.get(line.id) ?? 0) - line.quantity);
    }

    const orderId = makeCode("ORD");
    const order = {
      orderId,
      createdAt: nowEatIso(),
      customerName,
      contactPhone,
      items: quote.items,
      subtotalKes: quote.subtotalKes,
      fulfilment: quote.fulfilment,
      totalKes: quote.totalKes,
      requiresProfessionalReview: quote.requiresProfessionalReview,
      reviewStatus: quote.requiresProfessionalReview ? "pending" : "not_required",
      reviewNote: reviewNote || null,
      status: quote.requiresProfessionalReview ? "pending_review" : "awaiting_payment",
      paymentStatus: "not_initiated",
      handoverCode: `WK-${orderId.slice(-4)}`,
      simulatedNotice:
        "Simulated prototype order. Regulated orders stay held until qualified staff review on /staff/review. No real medicine dispensed or payment taken.",
    };

    this.orders.unshift(order);
    this.cart.clear();
    this.cartVersion += 1;
    this._emit();

    return { ok: true, order };
  }

  getOrderStatus(orderId = "") {
    const id = String(orderId || "").trim();
    if (!id) {
      return {
        ok: true,
        count: this.orders.length,
        orders: this.orders.map((o) => ({
          orderId: o.orderId,
          createdAt: o.createdAt,
          status: o.status,
          reviewStatus: o.reviewStatus,
          paymentStatus: o.paymentStatus,
          totalKes: o.totalKes,
          fulfilmentMethod: o.fulfilment.method,
          handoverCode: o.handoverCode,
        })),
      };
    }
    const found = this.orders.find((o) => o.orderId.toLowerCase() === id.toLowerCase());
    if (!found) {
      return { ok: false, code: "ORDER_NOT_FOUND", reason: `No order found with id "${id}".` };
    }
    return { ok: true, order: found };
  }

  requestSupport({ topic = "order_issue", orderId = "", message = "", contact = "" } = {}) {
    const allowedTopics = ["order_issue", "fulfilment", "pharmacist_enquiry", "veterinary_enquiry", "general"];
    const cleanTopic = String(topic || "").trim().toLowerCase();
    const cleanMessage = String(message || "").trim();

    if (!allowedTopics.includes(cleanTopic)) {
      return { ok: false, code: "INVALID_INPUT", reason: `Topic must be one of: ${allowedTopics.join(", ")}.`, field: "topic" };
    }
    if (!cleanMessage || cleanMessage.length < 5 || cleanMessage.length > 1000) {
      return { ok: false, code: "INVALID_INPUT", reason: "Provide a support message between 5 and 1000 characters.", field: "message" };
    }

    const ticket = {
      ticketId: makeCode("SUP"),
      createdAt: nowEatIso(),
      topic: cleanTopic,
      orderId: String(orderId || "").trim() || null,
      contact: String(contact || "").trim() || "Session visitor",
      message: cleanMessage,
      status: "queued_for_human_staff",
      escalationNote: "Recorded for human staff follow-up. AI does not provide clinical diagnosis or prescribing.",
    };
    this.supportTickets.unshift(ticket);
    this._emit();
    return { ok: true, ticket };
  }
}

export class App {
  static store = new WikishaStore(undefined, useCatalogueApi);
  static page = App.store;

  static resetForTests() {
    App.store = new WikishaStore();
    App.page = App.store;
    return App.store;
  }
}
