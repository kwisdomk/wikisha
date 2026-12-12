// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { PRODUCTS } from "../../site/data/catalog.js";

const ingredients = {
  "hum-losartan-hctz-50-125-30": ["losartan", "hydrochlorothiazide"],
  "hum-losartan-hctz-100-25-30": ["losartan", "hydrochlorothiazide"],
  "hum-losartan-hctz-50-125-14": ["losartan", "hydrochlorothiazide"],
  "hum-losartan-50-30": ["losartan"],
  "hum-losartan-100-30": ["losartan"],
  "hum-amlodipine-5-30": ["amlodipine"],
  "hum-amlodipine-10-30": ["amlodipine"],
  "hum-amlodipine-5-14": ["amlodipine"],
  "hum-paracetamol-500": ["paracetamol"],
};

export function fixtures() {
  return [...PRODUCTS, {
    id: "controlled-placeholder",
    sku: "MED1804",
    name: "Controlled medicine — synthetic placeholder",
    category: "human_pharma",
    classification: "regulated_human_ppb",
    priceKes: 0,
    stock: 0,
    packSize: "Illustrative only",
    summary: "Synthetic placeholder requiring special controls.",
    details: "Placeholder for controlled-product workflow testing.",
    handoverNote: "Counter collection only after required review and checks.",
    regulatoryClass: "CTL",
  }].map((product) => {
    const strength = product.name.match(/\b\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?\s*(?:mg|mcg|iu|%)/i)?.[0] ?? null;
    const form = product.name.match(/\b(tablets?|caplets?|capsules?|softgels?|inhaler|injection|sachets?)\b/i)?.[0]?.toLowerCase() ?? null;
    const regulatoryClass = product.regulatoryClass ??
      (product.classification.startsWith("regulated_") ? "RX" :
        product.id === "hum-cetirizine-10" ? "PHS" : "GEN");
    return { ...product, activeIngredients: ingredients[product.id] ?? null, strength, dosageForm: form, regulatoryClass };
  });
}

export async function seed(pool) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (const p of fixtures()) {
      await connection.execute(`INSERT INTO products
        (product_id, sku, name, active_ingredients, strength, dosage_form, pack_size, category,
         regulatory_class, legacy_classification, price_kes, synthetic, summary, details, handover_note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE product_id = product_id`, [
        p.id, p.sku, p.name, p.activeIngredients ? JSON.stringify(p.activeIngredients) : null,
        p.strength, p.dosageForm, p.packSize, p.category, p.regulatoryClass,
        p.classification, p.priceKes, true, p.summary, p.details, p.handoverNote,
      ]);
      await connection.execute(`INSERT INTO inventory (product_id, available) VALUES (?, ?)
        ON DUPLICATE KEY UPDATE product_id = product_id`, [p.id, p.stock]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
