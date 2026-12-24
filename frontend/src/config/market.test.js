import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import { test } from "node:test";
import { createMarket } from "./market.js";

test("a store is in Pakistan and uses rupees unless it says otherwise", () => {
  const market = createMarket({ VITE_STORE_COUNTRY: " ", VITE_STORE_CURRENCY: "" });
  assert.equal(market.country, "Pakistan");
  assert.equal(market.currency, "PKR");
  assert.equal(market.currencySymbol, "Rs.");
  assert.ok(market.couriers.length);
});

test("another country gets none of Pakistan's cities or couriers", () => {
  const market = createMarket({ VITE_STORE_COUNTRY: "United Kingdom", VITE_STORE_CURRENCY: "gbp", VITE_STORE_CITIES: "London, Leeds," });
  assert.equal(market.currency, "GBP");
  assert.equal(market.currencySymbol, "£");
  assert.deepEqual(market.majorCities, ["London", "Leeds"]);
  assert.deepEqual(market.couriers, []);
  assert.throws(() => createMarket({ VITE_STORE_CURRENCY: "pounds" }), /three-letter/);
});

// The storefront reads its settings once, so another store needs another process
test("a store in pounds shows pounds, and no rupees or Pakistan, in prices and policies", () => {
  const script = `
    import { formatPrice } from "./src/utils/formatPrice.js";
    import * as policies from "./src/config/policies.js";
    import { getProductJsonLd } from "./src/config/seo.js";
    console.log(JSON.stringify({
      price: formatPrice(1234.5),
      policies: [policies.policies, policies.getShippingPolicy({ shipping: { cost: 4.5, minDays: 1, maxDays: 3 }, freeShippingThreshold: 50 })],
      currency: getProductJsonLd({ _id: "1", name: "Mug", basePrice: 8 }).offers.priceCurrency,
    }));`;
  const output = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf8",
    env: { ...process.env, VITE_STORE_COUNTRY: "United Kingdom", VITE_STORE_CURRENCY: "GBP" },
  });
  const result = JSON.parse(output);
  assert.equal(result.price, "£1,234.50");
  assert.equal(result.currency, "GBP");
  assert.match(JSON.stringify(result.policies), /£4\.50/);
  assert.doesNotMatch(output, /Pakistan|\bRs\.|PKR|[Rr]upee|Karachi|Leopard/);
});
