// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

import { createPool, migrate } from "./database.mjs";
import { seed } from "./seed.mjs";
import { createBusinessApi } from "./api.mjs";

const pool = createPool();
try {
  await migrate(pool);
  await seed(pool);
  const server = createBusinessApi(pool);
  server.addHook("onClose", async () => pool.end());
  const address = await server.listen({ host: "127.0.0.1", port: Number(process.env.WIKISHA_BUSINESS_PORT || 8086) });
  console.log(`Wikisha Business API listening at ${address}`);
} catch (error) {
  await pool.end();
  console.error("Failed to start Wikisha Business API:", error.message);
  process.exitCode = 1;
}
