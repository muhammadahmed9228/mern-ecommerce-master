import assert from "node:assert/strict";
import test from "node:test";
import { currencies, formatPrice } from "./formatPrice.js";

const rates = { PKR: 1, USD: 0.0036, GBP: 0.0028, AED: 0.0132 };

test("rupees are shown as stored, with decimals only when needed", () => {
  assert.equal(formatPrice(1234567), "Rs. 1,234,567");
  assert.equal(formatPrice(1234.5), "Rs. 1,234.5");
  assert.equal(formatPrice(99.999), "Rs. 100");
  assert.equal(formatPrice(0), "Rs. 0");
  for (const value of [undefined, null, NaN, "x"]) assert.equal(formatPrice(value), "Rs. 0");
});

test("other currencies are converted with the store's rate and always have two decimals", () => {
  assert.equal(formatPrice(5000, "USD", rates), "$18.00");
  assert.equal(formatPrice(5000, "GBP", rates), "£14.00");
  assert.equal(formatPrice(5000, "AED", rates), "AED 66.00");
  assert.equal(formatPrice(1000000, "USD", rates), "$3,600.00");
  assert.equal(formatPrice(1250, "USD", rates), "$4.50");
  assert.equal(formatPrice(5000, "USD", { USD: 0.004 }), "$20.00");
});

test("the sign goes in front of the currency", () => {
  assert.equal(formatPrice(-100), "-Rs. 100");
  assert.equal(formatPrice(-5000, "USD", rates), "-$18.00");
  assert.equal(formatPrice(-0.1, "USD", rates), "$0.00");
});

test("the price stays in rupees without a usable rate", () => {
  assert.equal(formatPrice(5000, "USD"), "Rs. 5,000");
  assert.equal(formatPrice(5000, "EUR", { EUR: 2 }), "Rs. 5,000");
  for (const rate of [0, -1, NaN, null, "0.0036"]) assert.equal(formatPrice(5000, "USD", { USD: rate }), "Rs. 5,000");
  assert.equal(formatPrice(5000, "PKR", { PKR: 3 }), "Rs. 5,000");
});

test("every currency the backend has a rate for can be shown", () => {
  assert.deepEqual(Object.keys(currencies), Object.keys(rates));
});
