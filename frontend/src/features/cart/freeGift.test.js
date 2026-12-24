import assert from "node:assert/strict";
import test from "node:test";
import { getFreeGift } from "./freeGift.js";

const rule = { minCartAmount: 2000, maxQuantityPerOrder: 2, product: { name: "Candle", available: 5 } };

test("no gift without a rule or with an empty cart", () => {
  assert.equal(getFreeGift(5000, null).enabled, false);
  assert.equal(getFreeGift(0, rule).enabled, false);
});

test("the gift appears at the threshold and goes away below it", () => {
  assert.deepEqual([getFreeGift(1999, rule).quantity, getFreeGift(1999, rule).remaining], [0, 1]);
  assert.deepEqual([getFreeGift(2000, rule).quantity, getFreeGift(2000, rule).unlocked], [1, true]);
});

test("quantity follows the spend, up to the limit and the stock", () => {
  assert.equal(getFreeGift(4000, rule).quantity, 2);
  assert.equal(getFreeGift(9000, rule).quantity, 2);
  assert.equal(getFreeGift(9000, { ...rule, product: { available: 1 } }).quantity, 1);
});
