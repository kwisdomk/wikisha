import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createPool, databaseConfig, migrate } from "./database.mjs";
import { seed } from "./seed.mjs";
import { MockPos } from "./pos.mjs";
import { createBusinessApi } from "./api.mjs";

test("InnoDB catalogue and POS preserve data and enforce atomic reservations", async () => {
  const pool = createPool(databaseConfig());
  const api = createBusinessApi(pool);
  const pos = new MockPos(pool);
  try {
    await migrate(pool);
    await seed(pool);
    const [engines] = await pool.query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('products','inventory','stock_reservations')");
    assert.equal(engines.length, 3);
    assert.ok(engines.every((row) => row.ENGINE === "InnoDB"));
    const [rows] = await pool.query("SELECT COUNT(*) AS count FROM products");
    assert.equal(rows[0].count, 34);
    const faith = await api.inject({ method: "GET", url: "/api/catalogue?query=Losartan%2FHCTZ" });
    const found = faith.json();
    assert.equal(found.count, 3);
    const exact = found.products.find((p) => p.id === "hum-losartan-hctz-50-125-30");
    assert.deepEqual(exact.activeIngredients, ["losartan", "hydrochlorothiazide"]);
    assert.equal(exact.strength, "50/12.5mg");
    assert.equal(exact.packSize, "30 tablets");
    assert.equal(exact.regulatoryClass, "RX");
    assert.equal(exact.sku, "MED1328");
    assert.equal(exact.synthetic, true);
    assert.ok(exact.stockAsOf);
    for (const id of ["hum-amlodipine-5-30", "hum-ors-sachets", "ref-highland-water-1l", "ref-plain-crackers", "controlled-placeholder"]) {
      const result = await api.inject({ method: "GET", url: `/api/catalogue/product?id=${id}` });
      assert.equal(result.statusCode, 200);
      assert.equal(result.json().product.id, id);
    }
    const [classes] = await pool.query("SELECT regulatory_class, count(*) AS count FROM products GROUP BY regulatory_class");
    for (const name of ["GEN", "PHS", "RX", "CTL"]) {
      assert.ok(classes.some((row) => row.regulatory_class === name));
    }

    const productId = "ref-plain-crackers";
    const initial = await pos.getStock(productId);
    const id = randomUUID();
    const items = [{ productId, quantity: 2 }];
    const attempts = await Promise.all([pos.reserve(id, items), pos.reserve(id, items)]);
    assert.equal(attempts.filter((entry) => entry.replayed).length, 1);
    assert.equal((await pos.getStock(productId)).stock, initial.stock - 2);
    await assert.rejects(pos.reserve(id, [{ productId, quantity: 3 }]), { code: "RESERVATION_CONFLICT" });
    await pos.release(id);
    await pos.release(id);
    assert.equal((await pos.getStock(productId)).stock, initial.stock);
    await assert.rejects(pos.commit(id), { code: "RESERVATION_FINALIZED" });
    const atomicId = randomUUID();
    await assert.rejects(pos.reserve(atomicId, [
      { productId, quantity: 1 }, { productId: "controlled-placeholder", quantity: 1 },
    ]), { code: "STOCK_UNAVAILABLE" });
    assert.equal((await pos.getStock(productId)).stock, initial.stock);
    const commitId = randomUUID();
    await pos.reserve(commitId, [{ productId, quantity: 1 }]);
    await pos.commit(commitId);
    await pos.commit(commitId);
    assert.equal((await pos.getStock(productId)).stock, initial.stock - 1);
    await seed(pool);
    assert.equal((await pos.getStock(productId)).stock, initial.stock - 1);
    await assert.rejects(pos.release(commitId), { code: "RESERVATION_FINALIZED" });
  } finally {
    await api.close();
    await pool.end();
  }
});
