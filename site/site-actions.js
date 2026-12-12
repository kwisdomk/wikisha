// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.
// Adapted from cognizant-ai-labs/agentic-web (Apache-2.0).
//
// Registers Wikisha's deterministic operations with the Open Agentic Web browser
// runtime. Every tool wraps App.page so manual browsing and AI share one source of truth.

import { App } from "./app.js";
import { checkoutQuote, readOrders, submitCheckout } from "./checkout-client.js";
import { useCatalogueApi } from "./catalogue-mode.js";
import { catalogueActions } from "./catalogue-client.js";

class WikishaSiteActions {
  static registerActions(actions) {
    actions.register(WikishaSiteActions.getStoreInfoAction());
    actions.register(WikishaSiteActions.searchCatalogueAction());
    actions.register(WikishaSiteActions.getProductDetailsAction());
    actions.register(WikishaSiteActions.checkAvailabilityAction());
    actions.register(WikishaSiteActions.searchServicesAction());
    actions.register(WikishaSiteActions.manageCartAction());
    actions.register(WikishaSiteActions.getFulfilmentOptionsAction());
    actions.register(WikishaSiteActions.getCheckoutQuoteAction());
    actions.register(WikishaSiteActions.requestProfessionalReviewAction());
    actions.register(WikishaSiteActions.confirmOrderAction());
    actions.register(WikishaSiteActions.getOrderStatusAction());
    actions.register(WikishaSiteActions.requestSupportAction());
  }

  static getStoreInfoAction() {
    return {
      name: "get_store_info",
      description:
        "Read Wikisha store identity, prototype disclaimer, Nairobi operating hours (EAT), contact details, categories, and supported Nairobi fulfilment zones and pickup points.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getStoreInfo(),
    };
  }

  static searchCatalogueAction() {
    return {
      name: "search_catalogue",
      description:
        "Search Wikisha's authoritative synthetic Nairobi catalogue by keyword, category, regulatory classification, or in-stock status. Returns product IDs, SKUs, KES prices, stock counts, and review flags.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 100, description: "Optional search keyword or SKU." },
          category: {
            type: "string",
            enum: ["human_pharma", "veterinary_agrovet", "personal_care", "supplements", "refreshments"],
            description: "Optional department category filter.",
          },
          classification: {
            type: "string",
            enum: ["otc", "regulated", "pharmacist_supervised", "controlled", "regulated_human_ppb", "regulated_vet_vmd", "personal_care", "supplement", "refreshment"],
            description: "Optional regulatory classification filter.",
          },
          inStockOnly: { type: "boolean", description: "When true, return only items with stock > 0." },
        },
      },
      execute: (args) => catalogueActions.searchCatalogue(args),
    };
  }

  static getProductDetailsAction() {
    return {
      name: "get_product_details",
      description:
        "Read verified details for one product ID from search_catalogue, including authoritative KES price, stock count, PPB/VMD regulatory classification, and handover rules.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["productId"],
        properties: {
          productId: {
            type: "string",
            maxLength: 100,
            description: "Product ID returned by search_catalogue.",
          },
        },
      },
      execute: (args) => catalogueActions.getProductDetails(args.productId),
    };
  }

  static checkAvailabilityAction() {
    return {
      name: "check_availability",
      description: "Check authoritative live stock counts and prices for one or more product IDs.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["productIds"],
        properties: {
          productIds: {
            type: "array",
            minItems: 1,
            maxItems: 20,
            items: { type: "string", maxLength: 100 },
            description: "List of product IDs to check.",
          },
        },
      },
      execute: (args) => catalogueActions.checkAvailability(args.productIds),
    };
  }

  static searchServicesAction() {
    return {
      name: "search_services",
      description: "List defined pharmacy and veterinary counter services offered at Wikisha with KES fees and hours.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 100, description: "Optional service keyword." },
          department: { type: "string", maxLength: 60, description: "Optional department filter (Human Pharmacy or Veterinary)." },
        },
      },
      execute: (args) => App.page.searchServices(args),
    };
  }

  static manageCartAction() {
    return {
      name: "manage_cart",
      description:
        "Modify the visitor's shared cart only when requested. Supports add, set (exact quantity; 0 removes), remove, or clear. Enforces authoritative stock limits and returns the updated cart and cart version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["operation"],
        properties: {
          operation: {
            type: "string",
            enum: ["add", "set", "remove", "clear"],
            description: "Cart operation to perform.",
          },
          productId: {
            type: "string",
            maxLength: 100,
            description: "Required for add, set, and remove.",
          },
          quantity: {
            type: "integer",
            minimum: 0,
            maximum: 99,
            description: "Whole number quantity (required for add and set).",
          },
        },
      },
      execute: (args) => App.page.manageCart(args),
    };
  }

  static getFulfilmentOptionsAction() {
    return {
      name: "get_fulfilment_options",
      description:
        "Evaluate Nairobi fulfilment eligibility (store_collection, pickup_point, or doorstep_delivery) against the current cart and location. Returns authoritative KES fees or structured DELIVERY_OUT_OF_COVERAGE / PROFESSIONAL_REVIEW_REQUIRED errors with alternatives.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          method: {
            type: "string",
            enum: ["store_collection", "pickup_point", "doorstep_delivery"],
            description: "Optional fulfilment method to validate.",
          },
          location: {
            type: "string",
            maxLength: 200,
            description: "Nairobi neighbourhood or address when checking doorstep_delivery.",
          },
          pickupPointId: {
            type: "string",
            enum: App.page.pickupPointIds(),
            description: "Supported Nairobi pickup point ID when checking pickup_point.",
          },
        },
      },
      execute: (args) => App.page.getFulfilmentOptions(args),
    };
  }

  static getCheckoutQuoteAction() {
    return {
      name: "get_checkout_quote",
      description:
        "Calculate the authoritative KES subtotal, fulfilment fee, total, regulated-item review blocks, and current cartVersion for the current cart.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          method: {
            type: "string",
            enum: ["store_collection", "pickup_point", "doorstep_delivery"],
            description: "Fulfilment method to quote (defaults to store_collection).",
          },
          location: { type: "string", maxLength: 200, description: "Delivery location if method is doorstep_delivery." },
          pickupPointId: {
            type: "string",
            enum: App.page.pickupPointIds(),
            description: "Pickup point ID if method is pickup_point.",
          },
        },
      },
      execute: (args) => checkoutQuote(App.page, args),
    };
  }

  static requestProfessionalReviewAction() {
    return {
      name: "request_professional_review",
      description:
        "Submit regulated item(s) in the current cart for qualified pharmacist (PPB) or veterinary (VMD) review on /staff/review. Cannot approve or dispense regulated items.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["customerName", "note"],
        properties: {
          customerName: { type: "string", maxLength: 80, description: "Customer full name." },
          contactPhone: { type: "string", maxLength: 24, description: "Optional Kenya contact phone." },
          note: { type: "string", maxLength: 500, description: "Prescription reference or veterinary note." },
        },
      },
      execute: (args) => useCatalogueApi
        ? { ok: false, code: "CHECKOUT_REQUIRED", reason: "Submit the order through checkout to put regulated items in staff review." }
        : App.page.requestProfessionalReview(args),
    };
  }

  static confirmOrderAction() {
    return {
      name: "confirm_order",
      description:
        "Confirm and submit a prototype order for the current cart. Always call get_checkout_quote in the same turn first to get the current cartVersion and verify fulfilment eligibility. The browser asks the visitor to confirm before this runs. Regulated carts are held in pending_review for /staff/review.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["customerName", "contactPhone", "method", "expectedVersion"],
        properties: {
          customerName: { type: "string", maxLength: 80, description: "Customer full name." },
          contactPhone: { type: "string", maxLength: 24, description: "Customer contact phone number." },
          method: {
            type: "string",
            enum: ["store_collection", "pickup_point", "doorstep_delivery"],
            description: "Validated Nairobi fulfilment method.",
          },
          location: { type: "string", maxLength: 200, description: "Delivery location when method is doorstep_delivery." },
          pickupPointId: {
            type: "string",
            enum: App.page.pickupPointIds(),
            description: "Pickup point ID when method is pickup_point.",
          },
          reviewNote: {
            type: "string",
            maxLength: 500,
            description: "Required when cart includes regulated PPB or VMD items.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Current cartVersion returned by get_checkout_quote or manage_cart in this turn.",
          },
        },
      },
      execute: (args) => submitCheckout(App.page, args),
    };
  }

  static getOrderStatusAction() {
    return {
      name: "get_order_status",
      description: "Read the status, review state, fulfilment details, and handover code for a specific order ID or list session orders.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          orderId: { type: "string", maxLength: 40, description: "Optional order ID (e.g., ORD-2026-4108)." },
        },
      },
      execute: async ({ orderId = "" } = {}) => {
        if (!useCatalogueApi) return App.page.getOrderStatus(orderId);
        const result = await readOrders(orderId);
        if (!result.ok || orderId) return result;
        return { ...result, orders: result.orders.map(({ orderId, status, reviewStatus, paymentStatus, totalKes }) =>
          ({ orderId, status, reviewStatus, paymentStatus, totalKes }))
        };
      },
    };
  }

  static requestSupportAction() {
    return {
      name: "request_support",
      description:
        "Escalate a customer question, order issue, or pharmacist/veterinary enquiry to human staff. Use when a visitor asks for clinical advice or human assistance.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic", "message"],
        properties: {
          topic: {
            type: "string",
            enum: ["order_issue", "fulfilment", "pharmacist_enquiry", "veterinary_enquiry", "general"],
            description: "Support escalation topic.",
          },
          orderId: { type: "string", maxLength: 40, description: "Optional related order ID." },
          contact: { type: "string", maxLength: 80, description: "Optional customer contact info." },
          message: { type: "string", maxLength: 1000, description: "Customer message for human staff." },
        },
      },
      execute: (args) => App.page.requestSupport(args),
    };
  }
}

export const registerActions = WikishaSiteActions.registerActions;
