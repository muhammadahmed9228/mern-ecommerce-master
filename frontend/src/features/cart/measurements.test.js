import assert from "node:assert/strict";
import test from "node:test";
import { toOrderItems } from "../checkout/orderItems.js";
import { applyCurrentPrices, normalizeCartItem } from "./cartPricing.js";
import { toMeasurementList } from "./measurements.js";

const LIST = [{ name: "Sleeve (approx.)", value: "24" }, { name: "Chest", value: "40" }];
const OBJECT = { "Sleeve (approx.)": "24", Chest: "40" };

test("measurements are read in both forms", () => {
  assert.deepEqual(toMeasurementList(OBJECT), LIST);
  assert.deepEqual(toMeasurementList(LIST), LIST);
  assert.deepEqual(toMeasurementList(null), []);
});

test("both forms count as the same cart line", () => {
  const line = { sku: "CUSTOM-OAK", size: "CUSTOM", quantity: 1 };
  const ids = [OBJECT, LIST, [...LIST].reverse()].map((customMeasurements) => normalizeCartItem({ ...line, customMeasurements }).cartItemId);
  assert.equal(new Set(ids).size, 1);
  assert.notEqual(normalizeCartItem({ ...line, customMeasurements: [{ name: "Chest", value: "41" }] }).cartItemId, ids[0]);
});

test("orders send a list, and only for custom sizes", () => {
  const [custom, standard] = toOrderItems([{ sku: "A", size: "CUSTOM", customMeasurements: OBJECT }, { sku: "B", size: "M", customMeasurements: null }]);
  assert.deepEqual(custom.customMeasurements, LIST);
  assert.equal(standard.customMeasurements, undefined);
});

test("prices from the server replace the cart's, line by line", () => {
  const line = (productId, sku, extra) => normalizeCartItem({ productId, sku, basePrice: 1000, discount: 0, quantity: 2, ...extra });
  const items = [
    line("p1", "A"),
    line("p2", "A"),
    line("p1", "A", { bundle: { ruleId: "r", groupId: "g", title: "Pair", discountType: "percent", discountValue: 20 } }),
  ];
  const updated = applyCurrentPrices(items, [
    { productId: "p1", sku: "A", basePrice: 1200, priceVariation: 0, discount: 10 },
    { productId: "p1", sku: "A", basePrice: 1200, priceVariation: 0, discount: 10, bundle: { groupId: "g", discountType: "fixedPrice", discountValue: 1500 } },
  ]);
  assert.deepEqual(updated.map(({ price }) => price), [1080, 1000, 1080]);
  assert.deepEqual(updated[2].bundle, { ruleId: "r", groupId: "g", title: "Pair", discountType: "fixedPrice", discountValue: 1500 });
  assert.deepEqual(updated.map(({ cartItemId, quantity }) => [cartItemId, quantity]), items.map(({ cartItemId, quantity }) => [cartItemId, quantity]));
});
