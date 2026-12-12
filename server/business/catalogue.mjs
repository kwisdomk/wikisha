// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { Catalogue } from "../../site/catalogue.js";
import { MockPos } from "./pos.mjs";

export class BusinessCatalogue {
  constructor(pool) {
    this.pool = pool;
    this.pos = new MockPos(pool);
  }

  async snapshot(connection = this.pool) {
    const [rows] = await connection.query(`SELECT p.product_id AS id, p.sku, p.name,
      p.active_ingredients AS activeIngredients, p.strength, p.dosage_form AS dosageForm,
      p.pack_size AS packSize, p.category, p.regulatory_class AS regulatoryClass,
      p.legacy_classification AS classification, p.price_kes AS priceKes, p.synthetic,
      p.summary, p.details, p.handover_note AS handoverNote
      FROM products p ORDER BY p.sku`);
    const products = [];
    for (const row of rows) {
      const stock = await this.pos.getStock(row.id, connection);
      if (!stock) throw new Error("Product has no inventory record");
      products.push({
        ...row,
        classification: row.regulatoryClass === "PHS" ? "pharmacist_supervised"
          : row.regulatoryClass === "CTL" ? "controlled" : row.classification,
        activeIngredients: typeof row.activeIngredients === "string"
          ? JSON.parse(row.activeIngredients) : row.activeIngredients,
        synthetic: Boolean(row.synthetic),
        stock: stock.stock,
        stockAsOf: stock.asOf,
      });
    }
    return products;
  }

  async search(filters) {
    const catalogue = new Catalogue(await this.snapshot());
    const result = catalogue.searchCatalogue(filters);
    const records = new Map(catalogue.products.map((product) => [product.id, product]));
    result.products = result.products.map((product) => ({
      ...product,
      regulatoryClass: records.get(product.id).regulatoryClass,
      activeIngredients: records.get(product.id).activeIngredients,
      strength: records.get(product.id).strength,
      dosageForm: records.get(product.id).dosageForm,
      synthetic: records.get(product.id).synthetic,
      stockAsOf: records.get(product.id).stockAsOf,
    }));
    return result;
  }

  async detail(id) {
    return new Catalogue(await this.snapshot()).getProductDetails(id);
  }

  async availability(ids) {
    const catalogue = new Catalogue(await this.snapshot());
    const result = catalogue.checkAvailability(ids);
    if (result.ok) {
      const records = new Map(catalogue.products.map((product) => [product.id, product]));
      result.items = result.items.map((item) => ({
        ...item,
        stockAsOf: records.get(item.id)?.stockAsOf ?? null,
      }));
    }
    return result;
  }
}
