// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

// Product pack images, keyed by product id.
//
// Rules for adding an image:
// - Plain, unbranded pack photos only: no trademarks, logos or real brand names.
// - No AI-generated images.
// - The pack must show the same name, strength and pack size as the catalogue entry.
// - Store the file in site/assets/products/ (the CSP only allows same-origin images).
// - Square, at least 600x600, WebP or JPEG, under ~150 KB.
//
// Products without an entry (or whose file fails to load) show a text pack tile
// with name, strength and pack size, so look-alike variants stay distinguishable.
//
// Example:
//   "hum-amlodipine-5-30": {
//     src: "/assets/products/hum-amlodipine-5-30.webp",
//     alt: "Plain box labelled Amlodipine 5 mg, 30 tablets",
//   },

export const PRODUCT_IMAGES = Object.freeze({});
