// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import Fastify from "fastify";
import { BusinessCatalogue } from "./catalogue.mjs";

export function createBusinessApi(pool) {
  const server = Fastify({ logger: false, bodyLimit: 24000 });
  const catalogue = new BusinessCatalogue(pool);
  server.setErrorHandler((error, _request, reply) => {
    if (error.statusCode && error.statusCode < 500) {
      reply.code(error.statusCode).send({ ok: false, code: "INVALID_INPUT", reason: "Invalid request." });
      return;
    }
    reply.code(503).send({ ok: false, code: "CATALOGUE_UNAVAILABLE", reason: "The catalogue is temporarily unavailable." });
  });
  server.get("/api/catalogue", async (request) => catalogue.search({
    query: request.query.query,
    category: request.query.category,
    classification: request.query.classification,
    inStockOnly: request.query.inStockOnly === "true",
  }));
  server.get("/api/catalogue/snapshot", async () => ({ ok: true, products: await catalogue.snapshot() }));
  server.get("/api/catalogue/product", async (request, reply) => {
    const result = await catalogue.detail(request.query.id);
    if (!result.ok) reply.code(404);
    return result;
  });
  server.get("/api/catalogue/availability", async (request, reply) => {
    const ids = request.query.id === undefined ? [] :
      Array.isArray(request.query.id) ? request.query.id : [request.query.id];
    if (!ids.length || ids.length > 20 || ids.some((id) => typeof id !== "string" || !id.trim() || id.length > 100)) {
      return reply.code(400).send({ ok: false, code: "INVALID_INPUT", reason: "Provide 1–20 product IDs." });
    }
    return catalogue.availability(ids);
  });
  return server;
}
