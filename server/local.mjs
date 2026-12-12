// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { readFile, realpath } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Catalogue } from "../site/catalogue.js";
import { openCatalogueDatabase, prepareCatalogueReader } from "./catalogue-db.mjs";

import { createOrders, orderSession, readCheckoutBody } from "./orders.mjs";
import { createReviewService, createStaffAuth } from "./review.mjs";

const site = await realpath(new URL("../site/", import.meta.url));
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};
const routes = new Set(["/", "/shop", "/services", "/cart", "/checkout", "/orders",
  "/account", "/ai-settings", "/about", "/support", "/authorize"]);
const assetHeaders = new Map();
let assetPath;
for (const line of (await readFile(resolve(site, "_headers"), "utf8")).split("\n")) {
  if (line.startsWith("/")) {
    assetPath = line.trim();
    assetHeaders.set(assetPath, {});
  } else if (line.trim() && assetPath) {
    const colon = line.indexOf(":");
    assetHeaders.get(assetPath)[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
}

export function createWikishaServer(db, options = {}) {
  const products = prepareCatalogueReader(db);
  const orders = createOrders(db, products);
  const reviews = createReviewService(db);
  const staff = createStaffAuth(options.staffPassword ?? process.env.WIKISHA_STAFF_PASSWORD,
    options.staffReviewer ?? process.env.WIKISHA_STAFF_REVIEWER);
  return createServer(async (request, response) => {
    function send(status, body, headers = {}) {
      response.writeHead(status, { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers });
      response.end(request.method === "HEAD" ? undefined : body);
    }
    function json(status, result, headers) {
      send(status, JSON.stringify(result), { "Content-Type": mimeTypes[".json"], ...headers });
    }

    try {
      const url = new URL(request.url, "http://localhost");
      const path = url.pathname;
      const host = request.headers.host ?? "";
      if (!/^(127\.0\.0\.1|localhost)(:[0-9]+)?$/.test(host)) {
        json(403, { ok: false, code: "INVALID_HOST", reason: "Use the local Wikisha address." });
        return;
      }
      if (path.startsWith("/api/staff/")) {
        if (request.method === "POST" && request.headers.origin !== `http://${host}`) {
          json(403, { ok: false, code: "INVALID_ORIGIN", reason: "Open Wikisha and try again." });
          return;
        }
        if (path === "/api/staff/login" && request.method === "POST") {
          const input = await readCheckoutBody(request);
          const result = staff.login(input?.password, request.socket.remoteAddress ?? "local");
          if (!result.ok) {
            json(result.code === "STAFF_AUTH_UNCONFIGURED" ? 503 : 401, result);
            return;
          }
          json(200, { ok: true, reviewer: result.reviewer }, { "Set-Cookie": result.cookie });
          return;
        }
        const session = staff.lookup(request);
        if (!session) {
          json(401, { ok: false, code: "STAFF_SIGN_IN_REQUIRED", reason: "Staff sign-in required." });
          return;
        }
        if (path === "/api/staff/logout" && request.method === "POST") {
          json(200, { ok: true }, { "Set-Cookie": staff.logout(request) });
          return;
        }
        if (path === "/api/staff/reviews" && request.method === "GET") {
          json(200, { ok: true, reviewer: session.reviewer, orders: reviews.list() });
          return;
        }
        if (path === "/api/staff/reviews/decision" && request.method === "POST") {
          const body = await readCheckoutBody(request);
          reviews.expire();
          const result = reviews.decide(body?.orderId, body?.decision, body?.note, session.reviewer);
          json(result.ok ? 200 : 422, result);
          return;
        }
        json(404, { ok: false, code: "NOT_FOUND", reason: "Staff route not found." });
        return;
      }
      if (path === "/api/orders" || path === "/api/checkout/quote") {
        const session = orderSession(request);
        reviews.expire();
        if (path === "/api/orders" && request.method === "GET") {
          const result = orders.read(session.id ?? "", url.searchParams.get("id"));
          json(result.ok ? 200 : 404, result);
          return;
        }
        if (request.method === "POST") {
          if (request.headers.origin !== `http://${host}` || !session.id) {
            json(403, { ok: false, code: "SESSION_REQUIRED", reason: "Open Wikisha and try again." });
            return;
          }
          const body = await readCheckoutBody(request);
          const result = path === "/api/orders" ? orders.submit(session.id, body) : orders.quote(body);
          json(result.ok ? (path === "/api/orders" && !result.replayed ? 201 : 200) : 422, result);
          return;
        }
        const allow = path === "/api/orders" ? "GET, POST" : "POST";
        json(405, { ok: false, code: "METHOD_NOT_ALLOWED", reason: `Use ${allow}.` }, { Allow: allow });
        return;
      }
      if (request.method !== "GET" && request.method !== "HEAD") {
        json(405, { ok: false, code: "METHOD_NOT_ALLOWED", reason: "Use GET or HEAD." }, { Allow: "GET, HEAD" });
        return;
      }
      if (path.startsWith("/api/")) {
        reviews.expire();
        const params = url.searchParams;
        const catalogue = new Catalogue(products.all());
        switch (path) {
          case "/api/catalogue":
            json(200, catalogue.searchCatalogue({
              query: params.get("query"),
              category: params.get("category"),
              classification: params.get("classification"),
              inStockOnly: params.get("inStockOnly") === "true",
            }));
            return;
          case "/api/catalogue/snapshot":
            json(200, { ok: true, products: catalogue.products });
            return;
          case "/api/catalogue/product": {
            const result = catalogue.getProductDetails(params.get("id"));
            json(result.ok ? 200 : 404, result);
            return;
          }
          case "/api/catalogue/availability": {
            const ids = params.getAll("id");
            if (ids.length > 20 || ids.some((id) => !id.trim() || id.length > 100)) {
              json(400, { ok: false, code: "INVALID_INPUT", reason: "Provide up to 20 nonempty product IDs." });
              return;
            }
            const result = catalogue.checkAvailability(ids);
            json(result.ok ? 200 : 400, result);
            return;
          }
          default:
            json(404, { ok: false, code: "NOT_FOUND", reason: "API route not found." });
            return;
        }
      }

      if (path === "/catalogue-mode.js") {
        send(200, "export const useCatalogueApi = true;\n", { "Content-Type": mimeTypes[".js"] });
        return;
      }

      const route = path.replace(/\/+$/, "") || "/";
      let asset = path;
      if (routes.has(route) || /^\/product\/[^/]+$/.test(route)) asset = "/index.html";
      if (route === "/staff/review") asset = "/staff/review/index.html";
      const decoded = decodeURIComponent(asset);
      const segments = decoded.split("/").slice(1);
      const type = mimeTypes[extname(decoded)];
      if (!type || segments.some((segment, index) =>
        segment.startsWith(".") && !(segment === ".well-known" && index === 0)
      ) || decoded.startsWith("/tests/")) {
        send(404, "Not found");
        return;
      }
      const target = await realpath(resolve(site, "." + decoded));
      if (!target.startsWith(site + sep)) {
        send(404, "Not found");
        return;
      }
      const body = await readFile(target);
      const headers = { "Content-Type": type, ...assetHeaders.get(asset) };
      if (asset === "/index.html" && request.method === "GET") {
        const { cookie } = orderSession(request);
        if (cookie) headers["Set-Cookie"] = cookie;
      }
      send(200, body, headers);
    } catch (error) {
      if (error instanceof URIError) {
        send(400, "Invalid request path");
      } else if (error.code === "ENOENT" || error.code === "ENOTDIR" || error.code === "EISDIR") {
        send(404, "Not found");
      } else {
        console.error(error);
        json(500, { ok: false, code: "SERVICE_UNAVAILABLE", reason: "The service is temporarily unavailable." });
      }
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.WIKISHA_PORT ?? 8085);
  const db = openCatalogueDatabase(process.env.WIKISHA_DB ?? "wikisha.sqlite");
  const server = createWikishaServer(db);
  server.on("close", () => db.close());
  server.listen(port, "127.0.0.1", () => {
    console.log(`Wikisha server at http://127.0.0.1:${server.address().port}/`);
  });
}
