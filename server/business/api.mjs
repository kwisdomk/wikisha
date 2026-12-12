// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import Fastify from "fastify";
import { BusinessCatalogue } from "./catalogue.mjs";
import { BusinessOrders } from "./orders.mjs";
import { orderSession } from "../orders.mjs";
import { createStaffAuth } from "../review.mjs";

export function createBusinessApi(pool, options = {}) {
  const server = Fastify({ logger: false, bodyLimit: 24000 });
  const catalogue = new BusinessCatalogue(pool);
  const orders = new BusinessOrders(pool, options);
  const staff = createStaffAuth(options.staffPassword ?? process.env.WIKISHA_STAFF_PASSWORD,
    options.staffReviewer ?? process.env.WIKISHA_STAFF_REVIEWER);
  const secureWrite = (request) => {
    const host = request.headers.host ?? "";
    return /^(127\.0\.0\.1|localhost)(:[0-9]+)?$/.test(host) &&
      request.headers.origin === `http://${host}`;
  };
  server.setErrorHandler((error, _request, reply) => {
    if (error.statusCode && error.statusCode < 500) {
      reply.code(error.statusCode).send({ ok: false, code: "INVALID_INPUT", reason: "Invalid request." });
      return;
    }
    reply.code(503).send({ ok: false, code: "CATALOGUE_UNAVAILABLE", reason: "The catalogue is temporarily unavailable." });
  });
  server.addHook("onRequest", async (request, reply) => {
    const host = request.headers.host ?? "";
    if (!/^(127\.0\.0\.1|localhost)(:[0-9]+)?$/.test(host)) {
      return reply.code(403).send({ ok: false, code: "INVALID_HOST", reason: "Use the local Wikisha address." });
    }
    if (request.url.startsWith("/api/catalogue")) await orders.expire();
  });
  server.get("/api/session", async (request, reply) => {
    const session = orderSession(request.raw);
    if (session.cookie) reply.header("Set-Cookie", session.cookie);
    reply.header("Cache-Control", "no-store");
    return { ok: true };
  });
  server.post("/api/checkout/quote", async (request, reply) => {
    if (!secureWrite(request) || !orderSession(request.raw).id) {
      return reply.code(403).send({ ok: false, code: "SESSION_REQUIRED", reason: "Open Wikisha and try again." });
    }
    await orders.expire();
    const result = await orders.quote(request.body);
    if (!result.ok) reply.code(422);
    return result;
  });
  server.post("/api/orders", async (request, reply) => {
    const session = orderSession(request.raw);
    if (!secureWrite(request) || !session.id) {
      return reply.code(403).send({ ok: false, code: "SESSION_REQUIRED", reason: "Open Wikisha and try again." });
    }
    await orders.expire();
    const result = await orders.submit(session.id, request.body);
    reply.code(result.ok ? (result.replayed ? 200 : 201) : 422);
    return result;
  });
  server.get("/api/orders", async (request, reply) => {
    const session = orderSession(request.raw);
    if (!session.id) return reply.code(401).send({ ok: false, code: "SESSION_REQUIRED", reason: "Open Wikisha and try again." });
    const result = await orders.read(session.id, request.query.id);
    reply.header("Cache-Control", "no-store");
    if (!result.ok) reply.code(404);
    return result;
  });
  server.post("/api/staff/login", async (request, reply) => {
    if (!secureWrite(request)) return reply.code(403).send({ ok: false, code: "INVALID_ORIGIN", reason: "Open Wikisha and try again." });
    const result = staff.login(request.body?.password, request.ip);
    if (!result.ok) return reply.code(result.code === "STAFF_AUTH_UNCONFIGURED" ? 503 : 401).send(result);
    reply.header("Set-Cookie", result.cookie);
    reply.header("Cache-Control", "no-store");
    return { ok: true, reviewer: result.reviewer };
  });
  server.post("/api/staff/logout", async (request, reply) => {
    if (!secureWrite(request)) return reply.code(403).send({ ok: false, code: "INVALID_ORIGIN", reason: "Open Wikisha and try again." });
    if (!staff.lookup(request.raw)) return reply.code(401).send({ ok: false, code: "STAFF_SIGN_IN_REQUIRED", reason: "Staff sign-in required." });
    reply.header("Set-Cookie", staff.logout(request.raw));
    return { ok: true };
  });
  server.get("/api/staff/reviews", async (request, reply) => {
    const session = staff.lookup(request.raw);
    if (!session) return reply.code(401).send({ ok: false, code: "STAFF_SIGN_IN_REQUIRED", reason: "Staff sign-in required." });
    reply.header("Cache-Control", "no-store");
    return { ok: true, reviewer: session.reviewer, orders: await orders.queue() };
  });
  server.post("/api/staff/reviews/decision", async (request, reply) => {
    if (!secureWrite(request)) return reply.code(403).send({ ok: false, code: "INVALID_ORIGIN", reason: "Open Wikisha and try again." });
    const session = staff.lookup(request.raw);
    if (!session) return reply.code(401).send({ ok: false, code: "STAFF_SIGN_IN_REQUIRED", reason: "Staff sign-in required." });
    const result = await orders.decide(request.body?.orderId, request.body?.decision, request.body?.note, session.reviewer);
    if (!result.ok) reply.code(422);
    return result;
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
