// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { App } from "./app.js";
import { useCatalogueApi } from "./catalogue-mode.js";

export async function catalogueRequest(resource = "", parameters = {}) {
  const url = new URL(`/api/catalogue${resource ? `/${resource}` : ""}`, import.meta.url);
  for (const [name, value] of Object.entries(parameters)) {
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (entry !== undefined) url.searchParams.append(name, String(entry));
    }
  }

  try {
    const response = await fetch(url, { cache: "no-store" });
    const result = await response.json();
    if (response.ok ? result.ok === true : result.ok === false) return result;
  } catch {
    // Report temporary unavailability without substituting fixture data.
  }
  return { ok: false, code: "CATALOGUE_UNAVAILABLE", reason: "The catalogue is temporarily unavailable." };
}

export const catalogueActions = {
  searchCatalogue(args) {
    return useCatalogueApi ? catalogueRequest("", args) : App.page.searchCatalogue(args);
  },
  getProductDetails(productId) {
    return useCatalogueApi ? catalogueRequest("product", { id: productId }) : App.page.getProductDetails(productId);
  },
  checkAvailability(productIds) {
    return useCatalogueApi ? catalogueRequest("availability", { id: productIds }) : App.page.checkAvailability(productIds);
  },
};
