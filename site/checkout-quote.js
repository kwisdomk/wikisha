// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

export function quoteTerms(quote) {
  return JSON.stringify([
    quote.items.map(({ id, quantity, unitPriceKes }) => [id, quantity, unitPriceKes]).sort(),
    quote.fulfilment,
    quote.totalKes,
    quote.requiresProfessionalReview,
  ]);
}
