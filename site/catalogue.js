// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { SKU_MIGRATION } from "./data/sku-mapping.js";
import { CLASSIFICATIONS, STORE_INFO } from "./data/catalog.js";

export class Catalogue {
  constructor(products) {
    this.setProducts(products);
  }

  setProducts(products) {
    this.products = products;
    this.inventory = new Map(products.map((product) => [product.id, product.stock]));
  }

  catalogIds() {
    return this.products.map((product) => product.id);
  }

  _enrichProduct(product) {
    const stock = this.inventory.get(product.id) ?? 0;
    const cls = CLASSIFICATIONS[product.classification];
    return {
      ...product,
      stock,
      inStock: stock > 0,
      classificationLabel: cls.label,
      regulator: cls.regulator,
      requiresReview: cls.requiresReview,
      reviewRole: cls.reviewRole || null,
      doorstepAllowed: cls.doorstepAllowed,
    };
  }

  searchCatalogue({ query = "", category = "", classification = "", inStockOnly = false } = {}) {
    const normalize = (text) => String(text || "")
      .toLowerCase()
      .replace(/\bhctz\b/g, "hydrochlorothiazide")
      .replace(/\s+/g, " ")
      .trim();
    const q = normalize(query);
    const cat = String(category || "").trim().toLowerCase();
    const cls = String(classification || "").trim().toLowerCase();

    let items = this.products.map((p) => this._enrichProduct(p));
    if (cat) items = items.filter((p) => p.category === cat);
    if (cls) {
      items = cls === "regulated" ? items.filter((p) => p.requiresReview) : items.filter((p) => p.classification === cls);
    }
    if (inStockOnly) items = items.filter((p) => p.inStock);
    if (q) {
      items = items.filter((p) =>
        normalize(`${p.name} ${p.sku} ${SKU_MIGRATION[p.id]?.old || ""} ${SKU_MIGRATION[p.id]?.previous || ""} ${p.summary} ${p.category} ${p.classificationLabel}`).includes(q)
      );
    }

    return {
      ok: true,
      count: items.length,
      currency: STORE_INFO.currency,
      products: items.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        classification: p.classification,
        classificationLabel: p.classificationLabel,
        requiresReview: p.requiresReview,
        regulator: p.regulator,
        priceKes: p.priceKes,
        stock: p.stock,
        inStock: p.inStock,
        packSize: p.packSize,
        summary: p.summary,
      })),
    };
  }

  getProductDetails(productId) {
    const id = String(productId || "").trim();
    const found = this.products.find((p) => p.id === id);
    if (!found) {
      return {
        ok: false,
        code: "PRODUCT_NOT_FOUND",
        reason: `No product found with id "${id}". Use search_catalogue to look up valid IDs.`,
      };
    }
    return {
      ok: true,
      currency: STORE_INFO.currency,
      product: this._enrichProduct(found),
    };
  }

  checkAvailability(productIds) {
    const ids = Array.isArray(productIds) ? productIds : [productIds];
    if (ids.length === 0) {
      return { ok: false, code: "INVALID_INPUT", reason: "Provide at least one product id." };
    }
    const results = ids.map((rawId) => {
      const id = String(rawId || "").trim();
      const found = this.products.find((p) => p.id === id);
      if (!found) return { id, found: false, inStock: false, stock: 0 };
      const stock = this.inventory.get(id) ?? 0;
      return {
        id,
        sku: found.sku,
        name: found.name,
        found: true,
        inStock: stock > 0,
        stock,
        priceKes: found.priceKes,
        requiresReview: CLASSIFICATIONS[found.classification].requiresReview,
      };
    });
    return { ok: true, checkedAt: new Date().toISOString(), items: results };
  }

}
