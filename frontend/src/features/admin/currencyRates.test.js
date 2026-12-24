import assert from "node:assert/strict";
import test from "node:test";
import { areRatesValid, getChangedRates, toRateForm } from "./currencyRates.js";

const saved = { PKR: 1, USD: 0.0036, GBP: 0.0028 };

test("only changed rates are sent, and never the base currency", () => {
  const form = toRateForm(saved);
  assert.deepEqual(form, { USD: "0.0036", GBP: "0.0028" });
  assert.deepEqual(getChangedRates(form, saved), {});
  assert.deepEqual(getChangedRates({ ...form, USD: "0.004" }, saved), { USD: 0.004 });
  assert.deepEqual(getChangedRates({ ...form, USD: "0.00360" }, saved), {});
});

test("empty, zero and negative rates are invalid", () => {
  assert.equal(areRatesValid(toRateForm(saved)), true);
  for (const USD of ["", " ", "0", "-1", "x"]) assert.equal(areRatesValid({ USD }), false, USD);
});
