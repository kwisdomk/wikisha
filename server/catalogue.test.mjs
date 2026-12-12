import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openCatalogueDatabase } from "./catalogue-db.mjs";
import { createWikishaServer } from "./local.mjs";

test("catalogue API reads saved prices and stock after seeding again", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "wikisha-catalogue-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filename = join(directory, "catalogue.sqlite");
  const id = "hum-paracetamol-500";
  const initial = openCatalogueDatabase(filename);
  initial.prepare("UPDATE products SET price_kes = 234 WHERE id = ?").run(id);
  initial.prepare("UPDATE inventory SET stock = 0 WHERE product_id = ?").run(id);
  // Simulate a database created before the new journey fixtures existed.
  initial.prepare("DELETE FROM inventory WHERE product_id = ?").run("hum-amlodipine-5-30");
  initial.prepare("DELETE FROM products WHERE id = ?").run("hum-amlodipine-5-30");
  initial.prepare("UPDATE products SET sku = ? WHERE id = ?").run("WK-HUM-001", id);
  initial.close();

  const db = openCatalogueDatabase(filename);
  const server = createWikishaServer(db).listen(0, "127.0.0.1");
  t.after(async () => {
    if (server.listening) await new Promise((done) => server.close(done));
    db.close();
  });
  if (!server.listening) await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (path) => fetch(base + path);

  const all = await (await get("/api/catalogue")).json();
  assert.equal(all.count, 33);
  assert.equal(all.products.find((product) => product.id === id).sku, "MED1546");
  assert.equal((await (await get("/api/catalogue?query=WK-HUM-001")).json()).products[0].sku, "MED1546");
  assert.equal((await (await get("/api/catalogue?query=MED0001")).json()).products[0].sku, "MED1546");
  const faith = await (await get("/api/catalogue?query=Losartan%2FHCTZ")).json();
  assert.equal(faith.count, 3);
  const exact = faith.products.find((product) => product.id === "hum-losartan-hctz-50-125-30");
  assert.equal(exact.packSize, "30 tablets");
  assert.equal(exact.requiresReview, true);
  assert.ok(faith.products.some((product) => product.name.includes("100/25mg")));
  assert.ok(faith.products.some((product) => product.packSize === "14 tablets"));
  const amlodipine = await (await get("/api/catalogue?query=amlodipine")).json();
  assert.equal(amlodipine.count, 3);
  assert.ok(amlodipine.products.some((product) => product.id === "hum-amlodipine-5-30"));
  assert.ok(all.products.some((product) => product.id === "ref-highland-water-1l"));
  assert.ok(all.products.some((product) => product.id === "ref-plain-crackers"));
  const search = await (await get("/api/catalogue?query=paracetamol")).json();
  const detail = await (await get(`/api/catalogue/product?id=${id}`)).json();
  const availability = await (await get(`/api/catalogue/availability?id=${id}&id=missing`)).json();
  for (const result of [search.products[0], detail.product, availability.items[0]]) {
    assert.equal(result.id, id);
    assert.equal(result.priceKes, 234);
    assert.equal(result.stock, 0);
    assert.equal(result.inStock, false);
  }
  assert.equal(availability.items[1].found, false);
  assert.equal((await (await get("/api/catalogue?query=paracetamol&inStockOnly=true")).json()).count, 0);
  const missing = await get("/api/catalogue/product?id=missing");
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).code, "PRODUCT_NOT_FOUND");
  assert.equal((await get("/api/catalogue/availability")).status, 400);
  const regulated = await (await get("/api/catalogue?classification=regulated")).json();
  assert.ok(regulated.count >= 4);
  assert.ok(regulated.products.every((product) => product.requiresReview));

  assert.match(await (await get(`/product/${id}`)).text(), /src="\/ui.js"/);
  assert.match(await (await get("/catalogue-mode.js")).text(), /useCatalogueApi = true/);
  assert.doesNotMatch(await (await get("/staff/review")).text(), /src="\/ui.js"/);
  assert.equal((await get("/runtime/sandbox-worker.js")).headers.get("content-security-policy"),
    "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'");
});
