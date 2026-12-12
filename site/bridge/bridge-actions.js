// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.
// Adapted from cognizant-ai-labs/agentic-web (Apache-2.0).
//
// Public read-only actions shared with peer agentic websites through
// bridge/action-bridge.html. Strictly exposes public catalogue, availability,
// services, store info, and Nairobi fulfilment checks — never cart, orders, or PII.

import { App } from "../app.js";
import { catalogueActions } from "../catalogue-client.js";

class WikishaBridgeActions {
  static CALLERS = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_store_info",
      description: "Read Wikisha public store info, Nairobi hours, categories, and fulfilment coverage.",
      effect: "read",
      availability: "bridge",
      callerOrigins: WikishaBridgeActions.CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getStoreInfo(),
    });

    actions.register({
      name: "search_catalogue",
      description: "Search Wikisha's public synthetic Nairobi catalogue, KES prices, stock, and PPB/VMD classifications.",
      effect: "read",
      availability: "bridge",
      callerOrigins: WikishaBridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 100 },
          category: {
            type: "string",
            enum: ["human_pharma", "veterinary_agrovet", "personal_care", "supplements", "refreshments"],
          },
          classification: {
            type: "string",
            enum: ["otc", "regulated", "pharmacist_supervised", "controlled", "regulated_human_ppb", "regulated_vet_vmd", "personal_care", "supplement", "refreshment"],
          },
          inStockOnly: { type: "boolean" },
        },
      },
      execute: (args) => catalogueActions.searchCatalogue(args),
    });

    actions.register({
      name: "get_product_details",
      description: "Read public verified details for one Wikisha product ID.",
      effect: "read",
      availability: "bridge",
      callerOrigins: WikishaBridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["productId"],
        properties: {
          productId: { type: "string", maxLength: 100 },
        },
      },
      execute: (args) => catalogueActions.getProductDetails(args.productId),
    });

    actions.register({
      name: "check_availability",
      description: "Check public stock counts and KES prices for one or more Wikisha product IDs.",
      effect: "read",
      availability: "bridge",
      callerOrigins: WikishaBridgeActions.CALLERS,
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
          },
        },
      },
      execute: (args) => catalogueActions.checkAvailability(args.productIds),
    });

    actions.register({
      name: "search_services",
      description: "List Wikisha's public pharmacy and veterinary counter services and fees.",
      effect: "read",
      availability: "bridge",
      callerOrigins: WikishaBridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 100 },
          department: { type: "string", maxLength: 60 },
        },
      },
      execute: (args) => App.page.searchServices(args),
    });

    actions.register({
      name: "get_fulfilment_options",
      description: "Check Wikisha's public Nairobi collection, pickup point, and limited doorstep delivery coverage and fees.",
      effect: "read",
      availability: "bridge",
      callerOrigins: WikishaBridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          method: { type: "string", enum: ["store_collection", "pickup_point", "doorstep_delivery"] },
          location: { type: "string", maxLength: 200 },
          pickupPointId: { type: "string", enum: App.page.pickupPointIds() },
        },
      },
      execute: (args) => App.page.getFulfilmentOptions(args),
    });
  }
}

export const registerActions = WikishaBridgeActions.registerActions;
